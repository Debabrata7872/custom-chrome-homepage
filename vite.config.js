import fs from 'fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { formatDisplayVersion } from './scripts/version-utils.mjs'

function getAppDisplayVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
    return formatDisplayVersion(pkg.version);
  } catch {
    return '1.0';
  }
}

const LOCAL_API_ROUTES = {
  '/api/send-otp': () => import('./api/send-otp.js'),
  '/api/verify-otp': () => import('./api/verify-otp.js'),
  '/api/reset-password': () => import('./api/reset-password.js'),
  '/api/send-magic-link': () => import('./api/send-magic-link.js')
};

function localVercelApiPlugin(mode) {
  return {
    name: 'local-vercel-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        const loader = LOCAL_API_ROUTES[pathname];
        if (!loader) return next();

        // Reload .env on each dev API call so credential edits take effect without server restart
        const latestEnv = loadEnv(mode, process.cwd(), '');
        Object.entries(latestEnv).forEach(([key, value]) => {
          if (value !== undefined) process.env[key] = value;
        });

        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const raw = Buffer.concat(chunks).toString('utf8');
        try {
          req.body = raw ? JSON.parse(raw) : {};
        } catch {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Invalid JSON request body' }));
          return;
        }

        const adaptedRes = {
          setHeader: (k, v) => res.setHeader(k, v),
          status(code) {
            res.statusCode = code;
            return this;
          },
          json(data) {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(data));
          },
          end(data) {
            res.end(data);
          }
        };

        try {
          const mod = await loader();
          await mod.default(req, adaptedRes);
        } catch (err) {
          console.error(`Local API error on ${pathname}:`, err);
          if (!res.writableEnded) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err?.message || 'Internal server error' }));
          }
        }
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(getAppDisplayVersion()),
  },
  plugins: [
    localVercelApiPlugin(mode),
    react(),
    VitePWA({
      registerType: 'prompt', // Prompt user when new content is available
      injectRegister: 'auto',
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,jpeg,webp}'],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/images\.unsplash\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'unsplash-images',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24 * 30 // 30 Days
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /^https:\/\/api\.openweathermap\.org\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'weather-api',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 15 // 15 Minutes
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      },
      manifest: {
        name: 'Custom Chrome Homepage',
        short_name: 'Homepage',
        description: 'Instant loading customized chrome homepage dashboard',
        theme_color: '#0a0a0a',
        background_color: '#0a0a0a',
        display: 'standalone',
        orientation: 'any',
        icons: [
          {
            src: 'favicon.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any'
          },
          {
            src: 'favicon.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any'
          }
        ]
      }
    })
  ]
}))
