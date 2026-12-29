import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { X, Scale, Shield, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import Header from './components/layout/Header';
import Hero from './components/ui/Hero';
import Sidebar from './components/layout/Sidebar';
import CategoryBar from './components/layout/CategoryBar';
import BottomNav from './components/layout/BottomNav';
import ChannelCard from './components/ui/ChannelCard';
import LazyRow from './components/ui/LazyRow';
import Skeleton from './components/ui/Skeleton';
import Toast, { toast } from './components/ui/Toast';
import NewsBanner from './components/ui/NewsBanner';
import CommunityCard from './components/ui/CommunityCard';
import { MaintenanceModal, MaintenanceBanner } from './components/ui/MaintenanceNotice';
import FilterControls from './components/ui/FilterControls';
import NativeAdCard from './components/ui/NativeAdCard';
import PrerollAd from './components/ui/PrerollAd';
import { ADS_CONFIG, shouldShowPreroll } from './config/ads';

import { db } from './config/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { sendTelegramMessage } from './config/telegram';
import { translateCat, matchesCat } from './utils/categories';
import { matchesYear, matchesGenre, applySorting } from './utils/filters';
import { initTvNavigation } from './utils/tvNavigation';
import { getActiveTheme, applyTheme } from './utils/theme';
import SplashScreen from './components/ui/SplashScreen';
import PlatformUpdateModal from './components/ui/PlatformUpdateModal';
import { usePlatformUpdate } from './hooks/usePlatformUpdate';
import { version } from '../package.json';
import { useTranslation } from './utils/i18n.jsx';

// Carga diferida de módulos pesados que solo se necesitan bajo demanda
const Player = lazy(() => import('./components/core/Player'));
const DetailsModal = lazy(() => import('./components/ui/DetailsModal'));
const AdminPanel = lazy(() => import('./components/core/AdminPanel'));
const LegalModal = lazy(() => import('./components/ui/LegalModal'));
const InstallGuide = lazy(() => import('./components/ui/InstallGuide'));
const TvGuideModal = lazy(() => import('./components/ui/TvGuideModal'));
const DonateModal = lazy(() => import('./components/ui/DonateModal'));

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const APP_VERSION = version;
const CURRENT_BUILD_TIME = typeof __APP_BUILD_TIME__ !== 'undefined' ? Number(__APP_BUILD_TIME__) : 0;

export default function App() {
  const { t, translateCategory } = useTranslation();
  const pendingAutoReloadRef = useRef(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      if (!r) return;
      // Chequeo periódico cada 5 minutos (focus/visibilitychange ya revisan al instante)
      setInterval(() => { try { r.update(); } catch(_) {} }, 5 * 60 * 1000);
      // Chequeo inmediato al reenfocar la ventana o volver a la app
      window.addEventListener('focus', () => { try { r.update(); } catch(_) {} });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          try { r.update(); } catch(_) {}
        }
      });
    },
  });

  const [channelData, setChannelData] = useState({ channels: [] });
  const [localMovies, setLocalMovies] = useState([]);
  const [cloudCategories, setCloudCategories] = useState([]);

  const [favorites, setFavorites] = useState(() => safeReadJson('animux_favs', []));
  const [recentlyWatched, setRecentlyWatched] = useState(() => safeReadJson('animux_recent', []));
  const [activeCategory, setActiveCategory] = useState('Inicio');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChannel, setActiveChannel] = useState(null);
  const [pendingChannel, setPendingChannel] = useState(null);
  const [showPreroll, setShowPreroll] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [isAppLoading, setIsAppLoading] = useState(true);
  const [showSplash, setShowSplash] = useState(true);
  const [brokenChannels, setBrokenChannels] = useState(() => safeReadJson('animux_broken', []));
  const [showAdmin, setShowAdmin] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Estados de Filtros: Año, Género y Popularidad
  const [selectedYear, setSelectedYear] = useState('all');
  const [selectedGenre, setSelectedGenre] = useState('all');
  const [selectedPopularity, setSelectedPopularity] = useState('default');

  const handleResetFilters = useCallback(() => {
    setSelectedYear('all');
    setSelectedGenre('all');
    setSelectedPopularity('default');
  }, []);

  const isCustomFiltering = selectedYear !== 'all' || selectedGenre !== 'all' || selectedPopularity !== 'default';

  // Sistema Inteligente de Notificación de Actualización de Plataforma
  const {
    showNotice: showPlatformUpdate,
    noticeData: platformUpdateData,
    applyUpdate: handleApplyPlatformUpdate,
    dismissNotice: handleDismissPlatformUpdate
  } = usePlatformUpdate({ needRefresh, updateServiceWorker });
  const [isKidsMode, setIsKidsMode] = useState(false);
  const [logoClicks, setLogoClicks] = useState(0);
  const [visibleCount, setVisibleCount] = useState(48);
  const [lastSyncTime, setLastSyncTime] = useState(() => localStorage.getItem('animux_last_fetch'));
  const [showInstall, setShowInstall] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showLegal, setShowLegal] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showTvGuide, setShowTvGuide] = useState(false);
  const [showDonate, setShowDonate] = useState(false);

  // Actualización silenciosa automática (sin pop-ups) para evitar CSS/JS desincronizados en la PWA
  const applySilentUpdate = useCallback(async (targetBuildTime = null) => {
    const marker = String(targetBuildTime || 'sw');
    const guardKey = `animux_auto_reloaded_${marker}`;
    try {
      if (sessionStorage.getItem(guardKey)) return;
      sessionStorage.setItem(guardKey, '1');
    } catch {}

    try {
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.filter((n) => n.includes('precache') || n.includes('html')).map((n) => caches.delete(n)));
      }
      if (updateServiceWorker) {
        await updateServiceWorker(true);
      }
    } catch {}
    window.location.reload();
  }, [updateServiceWorker]);

  useEffect(() => {
    if (!needRefresh) return;
    if (activeChannel) {
      pendingAutoReloadRef.current = true;
      return;
    }
    applySilentUpdate('sw');
  }, [needRefresh, activeChannel, applySilentUpdate]);

  useEffect(() => {
    if (!activeChannel && pendingAutoReloadRef.current) {
      pendingAutoReloadRef.current = false;
      applySilentUpdate('sw');
    }
  }, [activeChannel, applySilentUpdate]);

  useEffect(() => {
    if (!CURRENT_BUILD_TIME) return;
    let isChecking = false;

    const checkVersion = async () => {
      if (isChecking) return;
      isChecking = true;
      try {
        const res = await fetch(`/version.json?_t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
        });
        if (!res.ok) return;
        const data = await res.json();
        const remoteBuildTime = Number(data?.buildTime);
        if (remoteBuildTime && remoteBuildTime > CURRENT_BUILD_TIME) {
          if (activeChannel) {
            pendingAutoReloadRef.current = true;
          } else {
            await applySilentUpdate(remoteBuildTime);
          }
        }
      } catch {
        // Sin conexión o error de red: ignorar silenciosamente
      } finally {
        isChecking = false;
      }
    };

    checkVersion();
    const timer = setInterval(checkVersion, 5 * 60 * 1000);
    const onFocus = () => checkVersion();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkVersion();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeChannel, applySilentUpdate]);

  useEffect(() => {
    applyTheme(getActiveTheme().id);
    loadData();
    const handler = (e) => { e.preventDefault(); setDeferredPrompt(e); setShowInstall(true); };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Smart TV Spatial D-Pad navigation engine
  useEffect(() => {
    const cleanup = initTvNavigation({
      onBack: () => {
        if (activeChannel) {
          setActiveChannel(null);
          return true;
        }
        if (selectedDetail) {
          setSelectedDetail(null);
          return true;
        }
        if (showTvGuide || showLegal || showInstallGuide || showDonate || showAdmin || isSearchOpen) {
          setShowTvGuide(false);
          setShowLegal(false);
          setShowInstallGuide(false);
          setShowDonate(false);
          setShowAdmin(false);
          setIsSearchOpen(false);
          return true;
        }
        if (activeCategory !== 'Inicio') {
          setActiveCategory('Inicio');
          return true;
        }
        return false;
      }
    });
    return cleanup;
  }, [activeChannel, selectedDetail, showTvGuide, showLegal, showInstallGuide, showDonate, showAdmin, isSearchOpen, activeCategory]);

  const loadData = async (force = false) => {
    try {
      const now = Date.now();
      const lastFetch = Number(localStorage.getItem('animux_last_fetch')) || 0;
      const CACHE_TIME = 15 * 60 * 1000;

      const cachedCats = localStorage.getItem('animux_cache_cats');
      const cachedChans = localStorage.getItem('animux_cache_chans');
      const cachedMovs = localStorage.getItem('animux_cache_movs');

      // 1. Restaurar datos en memoria de inmediato desde caché para arranque instantáneo (0ms)
      if (cachedCats || cachedChans || cachedMovs) {
        try {
          if (cachedCats) setCloudCategories(JSON.parse(cachedCats));
          if (cachedChans) setChannelData({ channels: JSON.parse(cachedChans) });
          if (cachedMovs) setLocalMovies(JSON.parse(cachedMovs));
        } catch (e) {
          console.warn('Error al restaurar caché local:', e);
        }
      }

      // Si el caché está fresco (<15min) y no es recarga forzada, desbloquear de inmediato
      if (!force && cachedCats && cachedChans && cachedMovs && (now - lastFetch < CACHE_TIME)) {
        setTimeout(() => setIsAppLoading(false), 500);
        return;
      }

      if (!force && (!cachedCats || !cachedChans)) setIsAppLoading(true);

      // Wrapper con timeout extendido a 7 segundos para conexiones móviles lentas
      const withTimeout = (promise, ms = 7000, fallback = null) => {
        return Promise.race([
          promise,
          new Promise((resolve) => setTimeout(() => resolve(fallback), ms))
        ]).catch(() => fallback);
      };

      const [catSnapshot, chanSnapshot, movSnapshot, m3uRes, localRes] = await Promise.all([
        withTimeout(getDocs(collection(db, 'categories')), 7000, { docs: [] }),
        withTimeout(getDocs(collection(db, 'channels')), 7000, { docs: [] }),
        withTimeout(getDocs(collection(db, 'movies')), 7000, { docs: [] }),
        fetch('/m3u_channels.json').then(r => r.ok ? r.json() : { channels: [] }).catch(() => ({ channels: [] })),
        fetch('/channels.json').then(r => r.ok ? r.json() : { channels: [] }).catch(() => ({ channels: [] }))
      ]);

      const cats = (catSnapshot?.docs || []).map(doc => doc.data?.()?.name).filter(Boolean);
      const firebaseChans = (chanSnapshot?.docs || []).map(doc => ({ ...doc.data(), id: doc.id, fromCloud: true }));
      const firebaseMovs = (movSnapshot?.docs || []).map(doc => ({ ...doc.data(), id: doc.id, isVOD: true, fromCloud: true }));

      // Protección contra vaciado: si Firestore tardó o devolvió vacío, retener caché previo
      let finalMovs = firebaseMovs;
      if (finalMovs.length === 0 && cachedMovs) {
        try {
          const parsed = JSON.parse(cachedMovs);
          if (Array.isArray(parsed) && parsed.length > 0) finalMovs = parsed;
        } catch (_) {}
      }

      const allChans = [
        ...(m3uRes?.channels || []).map(c => ({ ...c, isExternal: true })),
        ...firebaseChans,
        ...(localRes?.channels || []).map(c => ({ ...c, isLocal: true }))
      ];

      let finalChans = allChans;
      if (finalChans.length === 0 && cachedChans) {
        try {
          const parsed = JSON.parse(cachedChans);
          if (Array.isArray(parsed) && parsed.length > 0) finalChans = parsed;
        } catch (_) {}
      }

      let finalCats = cats;
      if (finalCats.length === 0 && cachedCats) {
        try {
          const parsed = JSON.parse(cachedCats);
          if (Array.isArray(parsed) && parsed.length > 0) finalCats = parsed;
        } catch (_) {}
      }

      if (finalCats.length > 0) {
        setCloudCategories(finalCats);
        localStorage.setItem('animux_cache_cats', JSON.stringify(finalCats));
      }
      if (finalChans.length > 0) {
        setChannelData({ channels: finalChans });
        localStorage.setItem('animux_cache_chans', JSON.stringify(finalChans));
      }
      if (finalMovs.length > 0) {
        setLocalMovies(finalMovs);
        localStorage.setItem('animux_cache_movs', JSON.stringify(finalMovs));
      }

      localStorage.setItem('animux_last_fetch', now.toString());
      setLastSyncTime(now.toString());

      if (force) toast.success('Canales y películas sincronizados');

    } catch (err) {
      console.error('Error loading app data:', err);
      // Fallback robusto a caché si la red falla totalmente
      try {
        const cachedCats = localStorage.getItem('animux_cache_cats');
        const cachedChans = localStorage.getItem('animux_cache_chans');
        const cachedMovs = localStorage.getItem('animux_cache_movs');
        if (cachedCats) setCloudCategories(JSON.parse(cachedCats));
        if (cachedChans) setChannelData({ channels: JSON.parse(cachedChans) });
        if (cachedMovs) setLocalMovies(JSON.parse(cachedMovs));
      } catch (_) {}
      toast.error('Error al sincronizar contenidos');
    }
    finally {
      setTimeout(() => setIsAppLoading(false), 500);
    }
  };

  const forceRefresh = () => loadData(true);

  const allCategories = useMemo(() => {
    const baseCats = [
      'Cine (VOD)', 'Series (VOD)', 'Favoritos',
      'Deportes', 'TV Abierta', 'Entretenimiento', 'Noticias', 'Infantil', 'Anime', 'Documentales', 'Música',
      'Maratones 24/7', 'Podcasts'
    ];
    const translatedCloud = cloudCategories.map(translateCat).filter(Boolean);

    // Solo agregar categorías de la nube que no estén ya en nuestras baseCats lógicas
    const finalCats = new Set(baseCats);
    translatedCloud.forEach(cat => {
      const normalized = cat.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      if (!normalized.includes('cine') && !normalized.includes('pelicula') && !normalized.includes('serie') && !normalized.includes('podcast')) {
        finalCats.add(cat);
      }
    });
    return Array.from(finalCats);
  }, [cloudCategories]);

  const allUnique = useMemo(() => {
    let base = [...localMovies, ...channelData.channels].filter(c => !brokenChannels.includes(String(c.id)));
    const deleted = JSON.parse(localStorage.getItem('animux_deleted') || '[]');

    // Deduplicación por nombre para evitar repetidos entre Local y Firebase
    const unique = new Map();
    base.forEach(item => {
      const name = (item.name || item.title || '').toLowerCase().trim();
      if (!deleted.includes(name) && !unique.has(name)) {
        // Traducir categoría al español
        const translated = translateCat(item.category);
        unique.set(name, translated ? { ...item, category: translated } : item);
      }
    });

    return Array.from(unique.values());
  }, [localMovies, channelData, brokenChannels]);

  const groupedChannels = useMemo(() => {
    const grouped = [];
    const seenGroups = new Set();

    for (const item of allUnique) {
      if (item.groupId && item.isVOD) {
        if (!seenGroups.has(item.groupId)) {
          seenGroups.add(item.groupId);
          // Eliminar el sufijo " - Cap X" o similar del nombre para la portada
          const seriesName = (item.name || item.title || '').split('-')[0].trim();
          grouped.push({ ...item, isGroupRepresentative: true, displayName: seriesName });
        }
      } else {
        grouped.push(item);
      }
    }
    return grouped;
  }, [allUnique]);

  const handleReportBroken = (channel) => {
    const updated = [...brokenChannels, String(channel.id)];
    setBrokenChannels(updated);
    localStorage.setItem('animux_broken', JSON.stringify(updated));
    toast.error('Canal reportado. Se ocultará de la lista.');

    // Notificar al administrador vía Telegram
    const message = `🚨 <b>REPORTE DE FALLO</b>\n\n` +
      `📺 <b>Canal:</b> ${channel.name || channel.title}\n` +
      `📂 <b>Categoría:</b> ${channel.category}\n` +
      `🔗 <b>URL:</b> ${channel.url}\n` +
      `🆔 <b>ID:</b> ${channel.id}\n\n` +
      `<i>El usuario ha reportado que este enlace no funciona.</i>`;

    sendTelegramMessage(message);
    setActiveChannel(null);
  };

  const filteredChannels = useMemo(() => {
    let result = [...groupedChannels];

    // 1. Filtro maestro de Modo Kids
    if (isKidsMode) {
      const kidsKeywords = ['infantil', 'kids', 'muñeco', 'disney', 'nickelodeon', 'cartoon', 'dibujo', 'niño', 'junior', 'boing', 'clan'];
      result = result.filter(c => {
        const cat = (c.category || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const name = (c.name || c.title || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return kidsKeywords.some(kw => cat.includes(kw) || name.includes(kw));
      });
    }

    // 2. Búsqueda por texto (Search Query)
    if (searchQuery) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(c => 
        (c.name || c.title || '').toLowerCase().includes(q) ||
        (c.category || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
      );
    }

    // 3. Categoría activa
    if (activeCategory === 'Favoritos') {
      result = result.filter(c => favorites.includes(String(c.id)));
    } else if (activeCategory !== 'Inicio') {
      const target = activeCategory.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      if (target === 'nuevos' || target === 'nuevo') {
        result = result.filter(c => c.isNew === true);
      } else {
        result = result.filter(c => matchesCat(c, target));
      }
    }

    // 4. Filtro por Género (Genre)
    if (selectedGenre && selectedGenre !== 'all') {
      result = result.filter(c => matchesGenre(c, selectedGenre));
    }

    // 5. Filtro por Año (Year)
    if (selectedYear && selectedYear !== 'all') {
      result = result.filter(c => matchesYear(c, selectedYear));
    }

    // 6. Popularidad / Ordenamiento (Popularity & Sorting)
    if (selectedPopularity && selectedPopularity !== 'default') {
      result = applySorting(result, selectedPopularity);
    }

    return result;
  }, [groupedChannels, isKidsMode, searchQuery, activeCategory, favorites, selectedGenre, selectedYear, selectedPopularity]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    allCategories.forEach(cat => {
      const target = cat.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

      if (cat === 'Favoritos') {
        counts[cat] = favorites.length;
      } else if (target === 'nuevos' || target === 'nuevo') {
        counts[cat] = groupedChannels.filter(c => c.isNew === true).length;
      } else {
        counts[cat] = groupedChannels.filter(c => matchesCat(c, target)).length;
      }
    });
    return counts;
  }, [allCategories, allUnique, favorites]);

  const recentChannels = useMemo(() => {
    return recentlyWatched.map(id => allUnique.find(c => String(c.id) === String(id))).filter(Boolean).slice(0, 12);
  }, [recentlyWatched, allUnique]);

  // ── Memoized callbacks for ChannelCard (prevents re-renders) ──
  const handlePlay = useCallback((ch) => {
    // Si es una serie (representante de grupo), buscamos el último episodio visto
    let resolvedChannel = ch;
    if (ch.isGroupRepresentative && ch.groupId) {
      const lastEpisodeId = localStorage.getItem(`animux_last_episode_${ch.groupId}`);
      if (lastEpisodeId) {
        const lastEpisode = allUnique.find(item => String(item.id) === String(lastEpisodeId));
        if (lastEpisode) resolvedChannel = lastEpisode;
      }
    }

    // Actualizar lista de recientemente vistos para "Continuar Viendo"
    if (resolvedChannel?.id) {
      setRecentlyWatched(prev => {
        const filtered = prev.filter(id => String(id) !== String(resolvedChannel.id));
        const next = [String(resolvedChannel.id), ...filtered].slice(0, 20);
        localStorage.setItem('animux_recent', JSON.stringify(next));
        return next;
      });
    }

    // Pre-roll ad: mostrar antes de reproducir si aplica
    if (shouldShowPreroll()) {
      setPendingChannel(resolvedChannel);
      setShowPreroll(true);
    } else {
      setActiveChannel(resolvedChannel);
    }
  }, [allUnique]);
  const handleToggleFavorite = useCallback((id) => {
    setFavorites(prev => {
      const next = prev.includes(String(id)) ? prev.filter(f => f !== String(id)) : [...prev, String(id)];
      localStorage.setItem('animux_favs', JSON.stringify(next));
      return next;
    });
  }, []);

  // ── Infinite scroll observer ──────────────────────────────────
  const loadMoreRef = useRef(null);
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisibleCount(prev => prev + 24);
      }
    }, { rootMargin: '400px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeCategory, searchQuery, selectedYear, selectedGenre, selectedPopularity]);

  // Reset visible count when category or filters change
  useEffect(() => { setVisibleCount(48); }, [activeCategory, selectedYear, selectedGenre, selectedPopularity, searchQuery]);

  // ── Lógica de SEO Dinámico (Debe ir antes de cualquier return condicional) ────
  const seoData = useMemo(() => {
    const defaultTitle = "Animux - Streaming Premium de Películas, Series y TV en Vivo";
    const defaultDesc = "Disfruta de las mejores películas, series y canales de TV en vivo totalmente gratis en Animux. Calidad premium, sin anuncios intrusivos y actualizaciones diarias.";

    const active = activeChannel || selectedDetail;
    if (active) {
      const name = active.name || active.title;
      const type = active.isVOD ? (active.groupId ? 'Serie' : 'Película') : 'Canal';
      return {
        title: `Ver ${name} Online Gratis (${active.year || '2024'}) - Animux`,
        description: active.description || `Mira ${name} en calidad premium. ${type} disponible ahora en Animux Streaming.`,
        image: active.logo,
        url: window.location.href
      };
    }

    if (activeCategory !== 'Inicio') {
      return {
        title: `${activeCategory} Online - Catálogo Completo Animux`,
        description: `Explora nuestra sección de ${activeCategory}. Los mejores títulos de ${activeCategory} seleccionados para ti.`,
        image: "/icon-512.png",
        url: window.location.href
      };
    }

    return {
      title: defaultTitle,
      description: defaultDesc,
      image: "/icon-512.png",
      url: window.location.origin
    };
  }, [activeChannel, selectedDetail, activeCategory]);

  useEffect(() => {
    if (seoData?.title) {
      document.title = seoData.title;
    }
  }, [seoData?.title]);

  // Cerrar el player: el Player mismo maneja el fade-out y el exitFullscreen via triggerClose
  const handleClosePlayer = useCallback(() => {
    setActiveChannel(null);
  }, []);

  return (
    <div className="flex flex-col h-[100dvh] bg-black text-white overflow-hidden w-full relative">
      {/* SplashScreen Cinemático con Desvanecimiento Suave (Fade Out) */}
      {showSplash && (
        <SplashScreen 
          isLoading={isAppLoading} 
          appVersion={APP_VERSION} 
          onFinish={() => setShowSplash(false)} 
        />
      )}

      {/* Thematic Spotlights Background (Mundial / Deportes) */}
      {/* Ambient glow — estático para no consumir GPU con animate-pulse constante */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-20%] left-[10%] w-[40%] h-[50%] bg-blue-600/8 rounded-full blur-[150px]" />
        <div className="absolute top-[-10%] right-[10%] w-[40%] h-[50%] bg-emerald-600/6 rounded-full blur-[150px]" />
        <div className="absolute bottom-[20%] left-[30%] w-[50%] h-[50%] bg-rose-600/4 rounded-full blur-[150px]" />
      </div>

      <Header
        searchQuery={searchQuery} setSearchQuery={setSearchQuery}
        onGoHome={() => {
          setActiveCategory('Inicio');
          setSearchQuery('');
          setLogoClicks(p => {
            if (p + 1 === 5) {
              const pwd = window.prompt('🔒 Acceso Restringido. Introduce la clave de administrador:');
              const correctPwd = import.meta.env.VITE_ADMIN_PASSWORD || 'animux2024';
              if (pwd === correctPwd) {
                setShowAdmin(true);
              } else if (pwd !== null) {
                alert('❌ Clave incorrecta. Acceso denegado.');
              }
              return 0;
            }
            return p + 1;
          });
        }}
        onForceRefresh={() => loadData(true)}
        onInstall={() => setShowInstallGuide(true)}
        showInstall={showInstall}
        lastSync={lastSyncTime}
        appVersion={APP_VERSION}
        needRefresh={needRefresh}
        updateServiceWorker={updateServiceWorker}
        isSearchOpen={isSearchOpen}
        setIsSearchOpen={setIsSearchOpen}
        isKidsMode={isKidsMode}
        setIsKidsMode={setIsKidsMode}
        onShowLegal={() => setShowLegal(true)}
        onShowTvGuide={() => setShowTvGuide(true)}
      />

      <div className="flex flex-1 overflow-hidden pt-[calc(3.5rem+env(safe-area-inset-top,0px))] md:pt-16">
        <Sidebar
          categories={['Inicio', ...allCategories]} activeCategory={activeCategory}
          setActiveCategory={setActiveCategory} counts={categoryCounts} version={APP_VERSION}
          isKidsMode={isKidsMode} setIsKidsMode={setIsKidsMode}
          onShowLegal={() => setShowLegal(true)}
          onShowTvGuide={() => setShowTvGuide(true)}
        />

        <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <CategoryBar
            categories={allCategories} activeCategory={activeCategory}
            setActiveCategory={(cat) => { setActiveCategory(cat); setSearchQuery(''); }}
            onRefresh={forceRefresh}
          />

          <main id="main-content" className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar bg-transparent px-3.5 sm:px-6 md:px-8 py-3.5 md:py-6 pb-32 md:pb-12 safe-area-bottom z-10 relative scroll-smooth">
            <div className="max-w-[1800px] mx-auto space-y-5 md:space-y-8">

            {activeCategory === 'Inicio' && !searchQuery && !isCustomFiltering ? (
              <div className="space-y-6 md:space-y-8 animate-fade-in">
                <Hero
                  featuredItems={
                    isKidsMode
                      ? allUnique.filter(c => (c.category || '').toLowerCase().includes('infantil') && c.featured).slice(0, 5).length > 0
                        ? allUnique.filter(c => (c.category || '').toLowerCase().includes('infantil') && c.featured).slice(0, 5)
                        : allUnique.filter(c => (c.category || '').toLowerCase().includes('infantil')).slice(0, 5)
                      : allUnique.filter(m => m.featured).slice(0, 5).length > 0
                        ? allUnique.filter(m => m.featured).slice(0, 5)
                        : allUnique.slice(0, 5)
                  }
                  onPlay={handlePlay}
                  onDetails={setSelectedDetail}
                />

                {/* Filtros rápidos en Inicio */}
                <FilterControls
                  selectedYear={selectedYear}
                  setSelectedYear={setSelectedYear}
                  selectedGenre={selectedGenre}
                  setSelectedGenre={setSelectedGenre}
                  selectedPopularity={selectedPopularity}
                  setSelectedPopularity={setSelectedPopularity}
                  totalResults={groupedChannels.length}
                  onResetFilters={handleResetFilters}
                />

                <MaintenanceBanner onGoToLiveTv={setActiveCategory} />

                <CommunityCard />

                {isKidsMode ? (
                  <div className="space-y-6 md:space-y-8">
                    {/* Fila 1: Top Infantiles */}
                    <div className="space-y-4 md:space-y-5">
                      <div className="flex items-center gap-3">
                        <div className="w-1.5 h-6 bg-yellow-400 rounded-full" />
                        <h3 className="text-lg md:text-2xl font-black uppercase tracking-tighter">{t('top_kids')}</h3>
                      </div>
                      <div className="flex gap-3 md:gap-4 overflow-x-auto no-scrollbar pb-3 md:pb-4 -mx-3.5 sm:-mx-6 md:-mx-8 px-3.5 sm:px-6 md:px-8 scroll-smooth">
                        {allUnique.filter(c => (c.category || '').toLowerCase().includes('infantil')).slice(0, 15).map(c => (
                          <div key={c.id} className="w-[125px] min-[420px]:w-[145px] sm:w-[170px] md:w-[200px] lg:w-[220px] shrink-0">
                            <ChannelCard channel={c} onPlay={handlePlay} isFavorite={favorites.includes(String(c.id))} />
                          </div>
                        ))}
                      </div>
                    </div>
                    {/* Fila 2: Anime y Dibujos */}
                    <LazyRow>
                      <div className="space-y-4 md:space-y-5">
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-6 bg-blue-400 rounded-full" />
                          <h3 className="text-lg md:text-2xl font-black uppercase tracking-tighter">{t('anime_cartoons')}</h3>
                        </div>
                        <div className="flex gap-3 md:gap-4 overflow-x-auto no-scrollbar pb-3 md:pb-4 -mx-3.5 sm:-mx-6 md:-mx-8 px-3.5 sm:px-6 md:px-8 scroll-smooth">
                          {groupedChannels.filter(c => (c.category || '').toLowerCase().includes('anime') || (c.category || '').toLowerCase().includes('muñeco')).slice(0, 15).map(c => (
                            <div key={c.id} className="w-[125px] min-[420px]:w-[145px] sm:w-[170px] md:w-[200px] lg:w-[220px] shrink-0">
                              <ChannelCard channel={c} onPlay={handlePlay} isFavorite={favorites.includes(String(c.id))} />
                            </div>
                          ))}
                        </div>
                      </div>
                    </LazyRow>

                    {/* Fila 3: Canales Disney & Nick */}
                    <LazyRow>
                      <div className="space-y-4 md:space-y-5">
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-6 bg-purple-400 rounded-full" />
                          <h3 className="text-lg md:text-2xl font-black uppercase tracking-tighter">{t('disney_nick')}</h3>
                        </div>
                        <div className="flex gap-3 md:gap-4 overflow-x-auto no-scrollbar pb-3 md:pb-4 -mx-3.5 sm:-mx-6 md:-mx-8 px-3.5 sm:px-6 md:px-8 scroll-smooth">
                          {groupedChannels.filter(c => {
                            const name = (c.name || '').toLowerCase();
                            return name.includes('disney') || name.includes('nick') || name.includes('cartoon');
                          }).slice(0, 15).map(c => (
                            <div key={c.id} className="w-[125px] min-[420px]:w-[145px] sm:w-[170px] md:w-[200px] lg:w-[220px] shrink-0">
                              <ChannelCard channel={c} onPlay={handlePlay} isFavorite={favorites.includes(String(c.id))} />
                            </div>
                          ))}
                        </div>
                      </div>
                    </LazyRow>
                  </div>
                ) : (
                  <div className="space-y-6 md:space-y-8">
                    {/* Fila: Películas (VOD) */}
                    {allUnique.filter(c => matchesCat(c, 'cine (vod)')).length > 0 && (
                      <LazyRow aspect="poster" placeholderHeight={320}>
                        <div className="space-y-4 md:space-y-5">
                          <div className="flex items-center gap-3">
                            <div className="w-1.5 h-6 bg-rose-600 rounded-full" />
                            <h3 className="text-lg md:text-2xl font-black uppercase tracking-tighter">{t('movies_vod')}</h3>
                          </div>
                          <div className="flex gap-3 md:gap-4 overflow-x-auto no-scrollbar pb-3 md:pb-4 -mx-3.5 sm:-mx-6 md:-mx-8 px-3.5 sm:px-6 md:px-8 scroll-smooth">
                            {allUnique.filter(c => matchesCat(c, 'cine (vod)')).slice(0, 15).map(c => (
                              <div key={c.id} className="w-[125px] min-[420px]:w-[145px] sm:w-[170px] md:w-[200px] lg:w-[220px] shrink-0">
                                <ChannelCard channel={c} onPlay={handlePlay} isFavorite={favorites.includes(String(c.id))} />
                              </div>
                            ))}
                          </div>
                        </div>
                      </LazyRow>
                    )}

                    {/* Fila: Series (VOD) */}
                    {groupedChannels.filter(c => matchesCat(c, 'series (vod)')).length > 0 && (
                      <LazyRow aspect="poster" placeholderHeight={320}>
                        <div className="space-y-4 md:space-y-5">
                          <div className="flex items-center gap-3">
                            <div className="w-1.5 h-6 bg-rose-600 rounded-full" />
                            <h3 className="text-lg md:text-2xl font-black uppercase tracking-tighter">{t('series_vod')}</h3>
                          </div>
                          <div className="flex gap-3 md:gap-4 overflow-x-auto no-scrollbar pb-3 md:pb-4 -mx-3.5 sm:-mx-6 md:-mx-8 px-3.5 sm:px-6 md:px-8 scroll-smooth">
                            {groupedChannels.filter(c => matchesCat(c, 'series (vod)')).slice(0, 15).map(c => (
                              <div key={c.id} className="w-[125px] min-[420px]:w-[145px] sm:w-[170px] md:w-[200px] lg:w-[220px] shrink-0">
                                <ChannelCard channel={c} onPlay={handlePlay} isFavorite={favorites.includes(String(c.id))} />
                              </div>
                            ))}
                          </div>
                        </div>
                      </LazyRow>
                    )}

                    {/* Fila: Deportes */}
                    {allUnique.filter(c => matchesCat(c, 'deportes')).length > 0 && (
                      <LazyRow>
                        <div className="space-y-4 md:space-y-5">
                          <div className="flex items-center gap-3">
                            <div className="w-1.5 h-6 bg-rose-600 rounded-full" />
                            <h3 className="text-lg md:text-2xl font-black uppercase tracking-tighter">{t('live_sports')}</h3>
                          </div>
                          <div className="flex gap-3 md:gap-4 overflow-x-auto no-scrollbar pb-3 md:pb-4 -mx-3.5 sm:-mx-6 md:-mx-8 px-3.5 sm:px-6 md:px-8 scroll-smooth">
                            {allUnique.filter(c => matchesCat(c, 'deportes')).slice(0, 15).map((c, idx) => (
                              <div key={c.id} className="w-[125px] min-[420px]:w-[145px] sm:w-[170px] md:w-[200px] lg:w-[220px] shrink-0">
                                <ChannelCard channel={c} channelNumber={idx + 1} onPlay={handlePlay} isFavorite={favorites.includes(String(c.id))} />
                              </div>
                            ))}
                          </div>
                        </div>
                      </LazyRow>
                    )}

                    {/* Fila 4: Continuar Viendo */}
                    {recentChannels.length > 0 && (
                      <div className="space-y-4 md:space-y-5">
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-6 bg-rose-600 rounded-full" />
                          <h3 className="text-lg md:text-2xl font-black uppercase tracking-tighter">{t('continue_watching')}</h3>
                        </div>
                        <div className="flex gap-3 md:gap-4 overflow-x-auto no-scrollbar pb-3 md:pb-4 -mx-3.5 sm:-mx-6 md:-mx-8 px-3.5 sm:px-6 md:px-8 scroll-smooth">
                          {recentChannels.map(c => (
                            <div key={c.id} className="w-[125px] min-[420px]:w-[145px] sm:w-[170px] md:w-[200px] lg:w-[220px] shrink-0">
                              <ChannelCard channel={c} onPlay={handlePlay} isFavorite={favorites.includes(String(c.id))} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Resto de Categorías dinámicas */}
                    {allCategories.filter(c => {
                      const baseFilter = !['Favoritos', 'Nuevos', 'Inicio', 'Deportes', 'Cine (VOD)', 'Series (VOD)'].includes(c);
                      if (isKidsMode) {
                        const lowCat = c.toLowerCase();
                        return baseFilter && (lowCat.includes('infantil') || lowCat.includes('kids') || lowCat.includes('muñeco') || lowCat.includes('anime') || lowCat.includes('dibujo'));
                      }
                      return baseFilter;
                    }).map(cat => {
                      const target = cat.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
                      const items = groupedChannels.filter(c => matchesCat(c, target));
                      if (!items.length) return null;
                      return (
                        <LazyRow key={cat}>
                          <div className="space-y-4 md:space-y-5">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div className="w-1.5 h-6 bg-white/20 rounded-full" />
                                <h3 className="text-lg md:text-2xl font-black uppercase tracking-tighter">{translateCategory(cat)}</h3>
                              </div>
                              <button onClick={() => setActiveCategory(cat)} className="text-[10px] font-black text-rose-500 hover:text-rose-400 uppercase tracking-widest bg-rose-500/10 px-4 py-2 rounded-full transition-all">{t('explore_all')}</button>
                            </div>
                            <div className="flex gap-3 md:gap-4 overflow-x-auto no-scrollbar pb-3 md:pb-4 -mx-3.5 sm:-mx-6 md:-mx-8 px-3.5 sm:px-6 md:px-8 scroll-smooth">
                              {items.slice(0, 15).map((c, idx) => <div key={c.id} className="w-[125px] min-[420px]:w-[145px] sm:w-[170px] md:w-[200px] lg:w-[220px] shrink-0"><ChannelCard channel={c} channelNumber={idx + 1} onPlay={handlePlay} isFavorite={favorites.includes(String(c.id))} /></div>)}
                            </div>
                          </div>
                        </LazyRow>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="animate-view-enter space-y-6" key={`${activeCategory}-${selectedYear}-${selectedGenre}-${selectedPopularity}-${searchQuery}`}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-8 bg-rose-600 rounded-full" />
                    <h2 className="text-2xl sm:text-3xl md:text-4xl font-black uppercase tracking-tighter">
                      {searchQuery
                        ? `${t('searching_for')}: "${searchQuery}"`
                        : isCustomFiltering && activeCategory === 'Inicio'
                        ? t('explore_catalog')
                        : translateCategory(activeCategory)}
                    </h2>
                  </div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] bg-white/5 px-3.5 py-1.5 rounded-full border border-white/5">
                    {filteredChannels.length} {filteredChannels.length === 1 ? t('result_singular') : t('results_plural')}
                  </p>
                </div>

                {/* Filter Controls Bar */}
                <FilterControls
                  selectedYear={selectedYear}
                  setSelectedYear={setSelectedYear}
                  selectedGenre={selectedGenre}
                  setSelectedGenre={setSelectedGenre}
                  selectedPopularity={selectedPopularity}
                  setSelectedPopularity={setSelectedPopularity}
                  totalResults={filteredChannels.length}
                  onResetFilters={handleResetFilters}
                />

                {filteredChannels.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center bg-white/[0.02] border border-white/5 rounded-3xl p-8 space-y-4">
                    <div className="w-16 h-16 rounded-full bg-rose-600/10 flex items-center justify-center text-rose-500">
                      <SlidersHorizontal className="w-8 h-8" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-xl font-black text-white uppercase tracking-tight">{t('no_results')}</h3>
                      <p className="text-xs text-gray-400 max-w-md mx-auto font-medium">
                        {t('no_results_desc')}
                      </p>
                    </div>
                    <button
                      onClick={handleResetFilters}
                      className="px-6 py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-2xl text-xs font-black uppercase tracking-widest transition-all shadow-lg shadow-rose-600/20 active:scale-95"
                    >
                      {t('clean_filters')}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3 sm:gap-4 md:gap-6 stagger-grid">
                    {filteredChannels.slice(0, visibleCount).map((c, idx) => (
                      <React.Fragment key={c.id}>
                        {/* Insertar anuncio nativo cada N tarjetas */}
                        {ADS_CONFIG.inGridEnabled && idx > 0 && idx % ADS_CONFIG.inGridInterval === 0 && (
                          <NativeAdCard />
                        )}
                        <ChannelCard channel={c} channelNumber={idx + 1} onPlay={handlePlay} isFavorite={favorites.includes(String(c.id))} onToggleFavorite={handleToggleFavorite} />
                      </React.Fragment>
                    ))}
                  </div>
                )}

                {/* Infinite scroll sentinel */}
                {visibleCount < filteredChannels.length && (
                  <div ref={loadMoreRef} className="flex justify-center py-8">
                    <div className="w-6 h-6 border-2 border-rose-600/30 border-t-rose-600 rounded-full animate-spin" />
                  </div>
                )}
              </div>
            )}

            {/* Footer de la Aplicación */}
            <footer className="mt-20 pb-10 pt-10 border-t border-white/5 flex flex-col items-center gap-6 text-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center border border-white/10">
                  <img src="/icon-192.png" alt="Animux" className="w-6 h-6 opacity-50" />
                </div>
                <h2 className="text-sm font-black text-white/30 uppercase tracking-[0.4em]">Animux</h2>
              </div>

              {/* Botón de Apoyo / Donación */}
              <button
                onClick={() => setShowDonate(true)}
                className="flex items-center gap-2.5 px-6 py-3 bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-rose-600/20 group"
              >
                <span className="text-base group-hover:scale-110 transition-transform">💛</span>
                {t('support_project')}
              </button>

              <div className="flex flex-wrap justify-center gap-x-8 gap-y-4">
                <button
                  onClick={() => setShowLegal(true)}
                  className="text-[10px] font-black text-gray-500 hover:text-rose-500 uppercase tracking-widest transition-colors flex items-center gap-2"
                >
                  <Scale className="w-3 h-3" />
                  {t('terms_and_conditions')}
                </button>
                <button
                  onClick={() => setShowLegal(true)}
                  className="text-[10px] font-black text-gray-500 hover:text-rose-500 uppercase tracking-widest transition-colors flex items-center gap-2"
                >
                  <Shield className="w-3 h-3" />
                  {t('privacy_policy')}
                </button>
              </div>

              <div className="space-y-1">
                <p className="text-[9px] text-gray-700 font-bold uppercase tracking-[0.2em]">
                  Versión {APP_VERSION} • © {new Date().getFullYear()}
                </p>
                <p className="text-[8px] text-gray-800 font-medium max-w-[280px] leading-relaxed">
                  Animux es un reproductor de medios independiente. No alojamos contenido en nuestros servidores.
                </p>
              </div>
            </footer>
          </div>
        </main>
        </div>
      </div>

      <BottomNav activeCategory={activeCategory} setActiveCategory={setActiveCategory} onSearchOpen={() => setIsSearchOpen(true)} />

      <Suspense fallback={null}>
        {activeChannel && (
          <Player
            channel={activeChannel}
            playlist={allUnique}
            onPlayNext={(c) => setActiveChannel(c)}
            onReportBroken={handleReportBroken}
            onClose={handleClosePlayer}
            isFavorite={favorites.includes(String(activeChannel.id))}
            onToggleFavorite={() => handleToggleFavorite(activeChannel.id)}
          />
        )}
        {showAdmin && <AdminPanel onClose={() => setShowAdmin(false)} onUpdate={loadData} />}
        {showLegal && <LegalModal onClose={() => setShowLegal(false)} />}
        {showTvGuide && <TvGuideModal onClose={() => setShowTvGuide(false)} />}
        {showDonate && <DonateModal onClose={() => setShowDonate(false)} />}
        {showInstallGuide && (
          <InstallGuide
            onClose={() => setShowInstallGuide(false)}
            onInstall={() => {
              if (deferredPrompt) {
                deferredPrompt.prompt();
                deferredPrompt.userChoice.then(() => {
                  setDeferredPrompt(null);
                  setShowInstall(false);
                });
              }
            }}
          />
        )}
        {selectedDetail && (
          <DetailsModal 
            channel={selectedDetail} 
            onClose={() => setSelectedDetail(null)} 
            onPlay={setActiveChannel} 
            isFavorite={favorites.includes(String(selectedDetail.id))}
            allChannels={allUnique}
          />
        )}
      </Suspense>

      {showPlatformUpdate && (
        <PlatformUpdateModal
          noticeData={platformUpdateData}
          onApply={handleApplyPlatformUpdate}
          onClose={handleDismissPlatformUpdate}
          appVersion={APP_VERSION}
        />
      )}

      <Toast />
      <NewsBanner />
      <MaintenanceModal onGoToLiveTv={setActiveCategory} />

      {/* Pre-roll Ad Overlay */}
      {showPreroll && pendingChannel && (
        <PrerollAd
          channelName={pendingChannel.displayName || pendingChannel.name}
          onComplete={() => {
            setShowPreroll(false);
            setActiveChannel(pendingChannel);
            setPendingChannel(null);
          }}
        />
      )}
    </div>
  );
}
