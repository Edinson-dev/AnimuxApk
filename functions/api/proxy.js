function isAllowedTargetUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return null;
  }
  return parsed;
}

function resolveM3U8Url(raw, baseUrlObj, basePath) {
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  if (raw.startsWith('//')) {
    return `${baseUrlObj.protocol}${raw}`;
  }
  if (raw.startsWith('/')) {
    return baseUrlObj.origin + raw;
  }
  return basePath + raw;
}

export async function onRequest(context) {
  const { request } = context;
  const urlParams = new URL(request.url);
  const target = urlParams.searchParams.get('url');

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS, HEAD',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': '*',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders, status: 200 });
  }

  if (!target) {
    return new Response(JSON.stringify({ error: 'Falta url' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  const parsedTarget = isAllowedTargetUrl(target);
  if (!parsedTarget) {
    return new Response(JSON.stringify({ error: 'URL no permitida' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  try {
    const targetLower = target.toLowerCase();
    const targetHost = parsedTarget.hostname.toLowerCase();
    const isVideoSegment = targetLower.includes('.ts') || targetLower.includes('.mp4') || targetLower.includes('.m4s') || targetLower.includes('.aac');
    const isM3U8 = targetLower.includes('.m3u8') || targetLower.includes('/play/');

    // ── Servidores de Relevo (Render con IP Colombiana) ──
    const RELAY_SERVERS = [
      'https://animux-relay-w3of.onrender.com',
    ];
    // Bloqueo de Cloudflare en rangos de IPs colombianas (181.x, 190.x) o dominios protegidos
    const needsRelay = targetHost.startsWith('181.') ||
                       targetHost.startsWith('190.') ||
                       /:\d{4,5}\/play\//.test(target) ||
                       targetHost.includes('fubo18.com') ||
                       targetHost.includes('latamvidzfy.org') ||
                       targetHost.includes('vivolatamz.org');

    // Timeout 12s — evita que Cloudflare se cuelgue con IPs inaccesibles
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    let response;
    try {
      // Headers idénticos al proxy de Vercel que funcionaba — sin extras
      const fetchHeaders = {
        'User-Agent': 'VLC/3.0.18 LibVLC/3.0.18',
        'Accept': '*/*',
      };

      if (targetLower.includes('fubo18.com') || targetLower.includes('latamvidzfy.org') || targetLower.includes('vivolatamz.org')) {
        fetchHeaders['Referer'] = 'https://futbol-libres.su/';
        fetchHeaders['Origin'] = 'https://futbol-libres.su/';
      }

      // Solo enviar Range si el browser lo envía (range requests de video)
      const rangeHeader = request.headers.get('Range');
      if (rangeHeader) fetchHeaders['Range'] = rangeHeader;

      const fetchViaRelay = async () => {
        for (let i = 0; i < RELAY_SERVERS.length; i++) {
          const relay = RELAY_SERVERS[i];
          try {
            const fetchUrl = `${relay}/proxy?url=${encodeURIComponent(target)}`;
            const res = await fetch(fetchUrl, {
              headers: fetchHeaders,
              redirect: 'follow',
              signal: controller.signal
            });
            if (res.ok || i === RELAY_SERVERS.length - 1) return res;
          } catch (e) {
            if (i === RELAY_SERVERS.length - 1) throw e;
          }
        }
      };

      if (needsRelay) {
        response = await fetchViaRelay();
      } else {
        try {
          // Petición directa si no necesita Relay
          response = await fetch(target, {
            headers: fetchHeaders,
            redirect: 'follow',
            signal: controller.signal
          });
          // Si el servidor IPTV bloquea a Cloudflare (403 Forbidden o 401 Unauthorized), reintentar automáticamente con Relay
          if ((response.status === 403 || response.status === 401 || response.status === 502) && RELAY_SERVERS.length > 0) {
            console.warn(`[Proxy] Direct fetch retornó ${response.status}. Reintentando mediante Relay...`);
            response = await fetchViaRelay();
          }
        } catch (err) {
          if (RELAY_SERVERS.length > 0) {
            console.warn(`[Proxy] Direct fetch falló (${err.message}). Reintentando mediante Relay...`);
            response = await fetchViaRelay();
          } else {
            throw err;
          }
        }
      }
    } finally {
      clearTimeout(timeoutId);
    }

    // ── Determinar Content-Type correcto ──
    // Forzar el Content-Type basado en extensión si el servidor no lo envía bien
    let contentType = response.headers.get('content-type') || '';
    if (isVideoSegment) {
      if (targetLower.includes('.ts'))  contentType = 'video/mp2t';
      else if (targetLower.includes('.mp4') || targetLower.includes('.m4s')) contentType = 'video/mp4';
      else if (targetLower.includes('.aac')) contentType = 'audio/aac';
    } else if (isM3U8 && !contentType.includes('mpegurl') && !contentType.includes('m3u')) {
      contentType = 'application/x-mpegURL';
    }

    const headers = new Headers();
    headers.set('Content-Type', contentType);

    // Soporte para streaming y rangos
    const contentRange = response.headers.get('Content-Range');
    const acceptRanges = response.headers.get('Accept-Ranges');
    const contentLength = response.headers.get('Content-Length');
    if (contentRange)  headers.set('Content-Range', contentRange);
    if (acceptRanges)  headers.set('Accept-Ranges', acceptRanges);
    if (contentLength && isVideoSegment) headers.set('Content-Length', contentLength);

    // CORS abierto
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, HEAD');
    headers.set('Access-Control-Allow-Headers', '*');
    headers.set('Access-Control-Expose-Headers', '*');

    // Cache: segmentos cortos (vivo), playlists nunca
    if (isVideoSegment) {
      headers.set('Cache-Control', 'public, max-age=30');
    } else {
      headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
      headers.set('Pragma', 'no-cache');
      headers.set('Expires', '0');
    }

    // Si el servidor IPTV devuelve error, lo pasamos directamente
    if (!response.ok) {
      return new Response(response.body, {
        status: response.status,
        headers: headers
      });
    }

    // ── REESCRIBIR M3U8 ──
    // CRÍTICO: verificar isVideoSegment PRIMERO — nunca reescribir binarios .ts como texto
    if (!isVideoSegment && (contentType.includes('mpegurl') || contentType.includes('m3u') || isM3U8)) {
      const text = await response.text();

      // Base para resolver URLs relativas — usar URL final tras redirects
      const baseForResolution = response.url && response.url !== target ? response.url : target;
      const baseUrlObj = new URL(baseForResolution);
      const basePath = baseForResolution.substring(0, baseForResolution.lastIndexOf('/') + 1);
      const proxyBase = `${urlParams.origin}/api/proxy?url=`;

      const lines = text.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();

        // Segmentos y sub-playlists (líneas sin #)
        if (line && !line.startsWith('#')) {
          const abs = resolveM3U8Url(line, baseUrlObj, basePath);
          lines[i] = proxyBase + encodeURIComponent(abs);
        }
        // EXT-X-MEDIA, EXT-X-KEY, EXT-X-MAP (URIs en tags HLS)
        else if (
          line.startsWith('#EXT-X-MEDIA') ||
          line.startsWith('#EXT-X-KEY') ||
          line.startsWith('#EXT-X-MAP')
        ) {
          const m = line.match(/URI="([^"]+)"/);
          if (m) {
            const abs = resolveM3U8Url(m[1], baseUrlObj, basePath);
            lines[i] = line.replace(`URI="${m[1]}"`, `URI="${proxyBase + encodeURIComponent(abs)}"`);
          }
        }
      }

      return new Response(lines.join('\n'), { status: 200, headers });
    }

    // ── BINARIOS: .ts, .mp4, etc. ──
    return new Response(response.body, { status: response.status, headers });

  } catch (error) {
    const isTimeout = error.name === 'AbortError';
    return new Response(JSON.stringify({
      error: isTimeout ? 'Timeout: servidor no respondió en 12s' : `Proxy error: ${error.message}`,
      url: target
    }), {
      status: isTimeout ? 504 : 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
}
