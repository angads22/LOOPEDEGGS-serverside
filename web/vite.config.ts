import { fileURLToPath, URL } from "node:url"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

// The landing page is built into web/.stage, never straight into the folder the Express
// server is serving. The last step of `npm run build` (scripts/publish.mjs) puts the
// finished build into ../public, so a build that fails leaves the live site as it was.
// In ../public the build owns the seven .html pages, llms.txt, llms-full.txt, sitemap.xml
// and assets/. hub.html, img/, proof/ and the server's other files are left alone.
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
  // The site's images, icons and robots.txt, served as they are at /img, /proof, /favicon.ico
  // and /robots.txt (copied into the build, then published next to the pages)
  publicDir: "static",
  build: {
    outDir: fileURLToPath(new URL("./.stage", import.meta.url)),
    // npm run build clears the stage itself. Vite must never empty a folder for us: an
    // --outDir pointed at ../public would take the server's own files with it.
    emptyOutDir: false,
    assetsDir: "assets",
    // Four inputs: the app shell (scripts/prerender.mjs turns it into the home, product,
    // story and contact pages), the two static legal pages and the 404 page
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
    // `npm run dev` proxies the API (and the optional hero frames) to the running Express server
    proxy: {
      "/api": "http://127.0.0.1:3000",
      "/seq": "http://127.0.0.1:3000",
    },
  },
})
