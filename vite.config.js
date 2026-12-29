import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const buildTimestamp = Date.now()

function versionTrackerPlugin() {
  return {
    name: 'version-tracker-plugin',
    buildStart() {
      try {
        const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8'))
        const versionData = {
          version: pkg.version || '1.6',
          buildTime: buildTimestamp,
          buildDate: new Date(buildTimestamp).toISOString(),
          title: 'Aviso Importante de la Plataforma',
          message: 'Todo el contenido (TV en vivo, Películas VOD y Series) se encuentra funcionando al 100% con normalidad.',
          highlights: [
            '🛡️ TV Abierta y canales en vivo funcionando al 100%',
            '🎬 Películas (VOD) y Series funcionando al 100%',
            '⚡ Anuncios deshabilitados para mayor fluidez y rendimiento'
          ]
        }
        const pubDir = path.resolve(__dirname, 'public')
        if (!fs.existsSync(pubDir)) fs.mkdirSync(pubDir, { recursive: true })
        fs.writeFileSync(path.resolve(pubDir, 'version.json'), JSON.stringify(versionData, null, 2))
      } catch (e) {
        console.error('Error generando version.json:', e)
      }
    }
  }
}

export default defineConfig({
  define: {
    __APP_BUILD_TIME__: JSON.stringify(buildTimestamp),
  },
  plugins: [
    versionTrackerPlugin(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',

      // Assets to precache (in /public)
      includeAssets: [
        'favicon.svg',
        'icon-192.png',
        'icon-512.png',
        'apple-touch-icon.png',
        'channels.json',
        'movies.json',
      ],

      // Web App Manifest
      manifest: {
        name: 'Animux Streaming',
        short_name: 'Animux',
        description: 'Tu plataforma de TV, Cine y Streaming en alta definición',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone', 'minimal-ui', 'browser'],
        orientation: 'any',
        scope: '/',
        start_url: '/?source=pwa',
        lang: 'es',
        dir: 'ltr',
        categories: ['entertainment', 'video'],
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'apple-touch-icon.png',
            sizes: '180x180',
            type: 'image/png',
            purpose: 'any',
          },
        ],
        shortcuts: [
          {
            name: 'Películas',
            short_name: 'Películas',
            description: 'Ver películas',
            url: '/?category=Películas&source=pwa',
            icons: [{ src: 'icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Series',
            short_name: 'Series',
            description: 'Ver series',
            url: '/?category=Series&source=pwa',
            icons: [{ src: 'icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'En Vivo',
            short_name: 'En Vivo',
            description: 'Canales en vivo',
            url: '/?category=Inicio&source=pwa',
            icons: [{ src: 'icon-192.png', sizes: '192x192' }],
          },
        ],
      },

      // Workbox strategies for offline support
      workbox: {
        // Precache all build assets (exclude AdminPanel chunk for regular users)
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        globIgnores: ['**/AdminPanel-*.js'],

        // Clean old caches on SW update
        cleanupOutdatedCaches: true,

        // Skip waiting to activate new SW immediately
        skipWaiting: true,
        clientsClaim: true,

        // Runtime caching strategies
        runtimeCaching: [
          // Platform version.json — NetworkOnly to always get fresh status
          {
            urlPattern: /version\.json.*/i,
            handler: 'NetworkOnly',
          },
          // Google Fonts
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'animux-google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'animux-gstatic-fonts-cache',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // Firebase Firestore — Network first (fresh data preferred)
          {
            urlPattern: /^https:\/\/firestore\.googleapis\.com\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'animux-firestore-cache',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 10 },
              cacheableResponse: { statuses: [0, 200] },
              networkTimeoutSeconds: 5,
            },
          },
          // Images (Unsplash, tmdb, etc.) — StaleWhileRevalidate
          {
            urlPattern: /^https:\/\/(images\.unsplash\.com|image\.tmdb\.org|.*\.(png|jpg|jpeg|gif|webp|svg)(\?.*)?$)/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'animux-images-cache',
              expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // Local JSON data files — StaleWhileRevalidate
          {
            urlPattern: /\/(channels|movies)\.json$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'animux-data-cache',
              expiration: { maxEntries: 5, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],

        // Navigation fallback to index.html (SPA routing)
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/backend\//],
      },

      // Dev mode: keeps SW active during development
      devOptions: {
        enabled: true,
        type: 'module',
        navigateFallback: 'index.html',
      },
    }),
  ],
  server: {
    proxy: {
      '/api/proxy': {
        target: 'https://animux-relay-w3of.onrender.com',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/api\/proxy/, '/proxy'),
        configure: (proxy) => {
          proxy.on('error', (err, req, res) => {
            if (res && !res.headersSent && typeof res.writeHead === 'function') {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Proxy unavailable', message: err.message }));
            }
          });
        }
      },
      '/proxy': {
        target: 'https://animux-relay-w3of.onrender.com',
        changeOrigin: true,
        secure: true,
        configure: (proxy) => {
          proxy.on('error', (err, req, res) => {
            if (res && !res.headersSent && typeof res.writeHead === 'function') {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Proxy unavailable', message: err.message }));
            }
          });
        }
      },
      '/api': {
        target: 'https://animux-relay-w3of.onrender.com',
        changeOrigin: true,
        secure: true,
        configure: (proxy) => {
          proxy.on('error', (err, req, res) => {
            if (res && !res.headersSent && typeof res.writeHead === 'function') {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Proxy unavailable', message: err.message }));
            }
          });
        }
      }
    }
  }
})


