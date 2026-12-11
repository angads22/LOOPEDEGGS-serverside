# LifeLoop website

The landing site of [loopedeggs.ca](https://loopedeggs.ca): Home, Product, Story and Contact, the
privacy and terms pages and the 404 page. React 19, Vite 6, Tailwind v4, and a three.js model of the
incubator in the hero (React Three Fiber). Every page is prerendered to HTML at build time and works
without JavaScript.

The server, the incubator hub and eggOS (the admin dashboard) are the rest of this repo. The build
publishes into the server's `public/` folder:

```
server.js, lib/, test/      the server, the hub and their tests
web/                        this folder: the website
public/                     what the server serves: eggOS (tracked) and this build's output (ignored)
```

## Working on it

```
npm ci
npm run dev        # http://localhost:5173, with /api sent to a server on port 3000
npm run build      # check-csp, typecheck, build, brotli, prerender, publish into ../public
```

- `npm run build` builds into `.stage/` and only publishes at the end (`scripts/publish.mjs`), so a
  failed build leaves the live site as it was.
- The server's Content Security Policy allows the pages' few inline blocks by hash. If you change
  one, `scripts/check-csp.mjs` stops the build and prints the hash to add to `server.js`.
- `static/` holds the images, icons and robots.txt served as they are. Photos used by components
  are imported from `src/assets/` so they get hashed names.
- Two pictures are stills of the hero's 3D model and must be remade when it changes: the
  hero poster (`scripts/hero-poster.mjs`) and the labelled figure in the Solution section
  (`scripts/incubator-figure.mjs`). The eggOS screens on the product page are real
  screenshots; `src/components/sections/Hub.tsx` says how they were taken.
- Style rules are in `DESIGN.md`. Third-party code notices are in `THIRD_PARTY_NOTICES.md`.
