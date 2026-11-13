# LifeLoop server

The server behind [loopedeggs.ca](https://loopedeggs.ca), running on a Raspberry Pi 5 behind a
Cloudflare Tunnel. One Node process does three jobs:

- serves the website, which is built from `web/` into `public/`, plus the contact form at
  `/api/contact`;
- is the hub for the incubators: device pairing, telemetry, candling-photo backup and remote
  commands over each device's WebSocket (`/api/hub`, `/ws/device`);
- serves eggOS, the admin dashboard (`public/hub.html`, `public/js/hub.js`, `public/css/hub.css`)
  and its API (`/api/admin`, `/ws`).

Node 20+, Express 4, no database: state is JSON and JSONL files in `data/`, which is never
committed. Secrets come from `.env` (see `.env.example`).

```
server.js        app setup: security headers, CSP, rate limits, static files, WebSockets
lib/             auth and sessions, devices, telemetry, photos, command relay, contacts
public/          eggOS (tracked here) and the website's published build (ignored here)
test/            npm test: starts a private copy of the server and checks the API
web/             the website: its sources, images and build scripts (see web/README.md)
```

## Working on it

```
npm ci
npm test                 # runs on port 3995 with throwaway secrets and a temporary data folder
cp .env.example .env     # then fill in ADMIN_TOKEN and TOKEN_PEPPER
npm run dev
```

The website is in `web/`: `npm ci && npm run build` there publishes it into `public/`.

The Content Security Policy in `server.js` allows the site's few inline blocks by hash; the
website's build checks them against this file before it publishes anything. `CHANGELOG.md` is the
dated history.
