import { fileURLToPath, URL } from "node:url"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

// The landing page is built straight into the Express server's static dir.
// We own only ../public/index.html and ../public/assets/ — hub.html, img/, proof/
// and the server's other files are left alone (emptyOutDir: false).
// Day the site was built, shown in the footer ("Updated …") and used for the sitemap.
// npm run build sets BUILD_DATE once, so the client bundle, the server render and
// scripts/prerender.mjs agree even when a build crosses midnight UTC.
declare const process: { env: Record<string, string | undefined> }
const BUILD_DATE = process.env.BUILD_DATE ?? new Date().toISOString().slice(0, 10)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __BUILD_DATE__: JSON.stringify(BUILD_DATE) },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  publicDir: false,
  build: {
    outDir: fileURLToPath(new URL("../public", import.meta.url)),
    emptyOutDir: false,
    assetsDir: "assets",
    // Three pages: the landing page plus static legal pages
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        privacy: fileURLToPath(new URL("./privacy.html", import.meta.url)),
        terms: fileURLToPath(new URL("./terms.html", import.meta.url)),
        notFound: fileURLToPath(new URL("./404.html", import.meta.url)),
      },
    },
    // Never inline fonts as data: URLs (the server CSP only allows fonts from 'self'), nor
    // photos: a small one would ride in the main bundle that every page downloads
    assetsInlineLimit: (filePath: string) => (/\.(woff2?|ttf|otf|webp)$/.test(filePath) ? false : undefined),
    target: "es2020",
  },
  server: {
    // `npm run dev` proxies data + legacy static paths to the running Express server
    proxy: {
      "/api": "http://127.0.0.1:3000",
      "/img": "http://127.0.0.1:3000",
      "/proof": "http://127.0.0.1:3000",
      "/seq": "http://127.0.0.1:3000",
      "/theme.js": "http://127.0.0.1:3000",
    },
  },
})
