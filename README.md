<div align="center">

<img src="public/logo.svg" alt="PixelCoda Shield Logo" width="240" />

# PixelCoda Shield — CookieShield Backend & Consent API

**High-performance, GDPR/DSGVO, TDDDG, and BITV 2.0 compliant consent management API.**  
Built by **Casian Blanaru** ([PixelCoda](mailto:casian@me.com)) · Open Source under the **MIT License**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![BITV 2.0 / WCAG 2.1 AA+](https://img.shields.io/badge/Accessibility-BITV%202.0%20%2F%20WCAG%20AA%2B-10b981.svg)](#core-features)
[![GDPR & TDDDG](https://img.shields.io/badge/Privacy-GDPR%20%26%20TDDDG-0f172a.svg)](#api-endpoints)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6.svg)](#project-structure)
[![Cloudflare Workers & Vercel](https://img.shields.io/badge/Deploy-Cloudflare%20Workers%20%26%20Vercel-f38020.svg)](#deployment)

</div>

---

**CookieShield-Backend** is the companion REST API and edge-ready consent backend for **[PixelCoda Shield (`CasianBlanaru/CookieShield`)](https://github.com/CasianBlanaru/CookieShield)** and **[CookieShield Studio](https://cookie-shield-nine.vercel.app/)**. Built on a pure Web-Standard TypeScript core (`Request` / `Response` + Web Crypto API), it runs identically on **Cloudflare Workers**, **Vercel Functions**, and **Node.js / Express** with zero Node-only dependencies in the API core.

> **Frontend Studio:** Looking for the visual consent banner designer, Shadow DOM runtime (`pixelcoda-shield.js`), and WCAG contrast auditor? Visit **[CookieShield Studio](https://cookie-shield-nine.vercel.app/)** or explore [`CasianBlanaru/CookieShield`](https://github.com/CasianBlanaru/CookieShield).

---

## Table of Contents

1. [Visual Preview & Architecture](#visual-preview--architecture)
2. [Core Features](#core-features)
3. [API Endpoints](#api-endpoints)
4. [Connecting CookieShield Studio](#connecting-cookieshield-studio)
5. [Local Development & Environment](#local-development--environment)
6. [Deployment (Cloudflare Workers & Vercel)](#deployment)
7. [Project Structure](#project-structure)
8. [Open Source, Licenses & Community](#open-source-licenses--community)
9. [Author & Maintainer](#author--maintainer)

---

## Visual Preview & Architecture

### 1. Bilingual Backend Landing Page & Live API Console (`/`)

Interactive dark/light landing page (`EN` / `DE`) featuring the PixelCoda Shield emblem, animated theme toggle, endpoint documentation, and a live API console against `test-api-key`.

![PixelCoda Shield Backend Landing Page](docs/images/hero-backend.svg)

### 2. Multi-Runtime Architecture (`Studio ↔ Backend ↔ Edge`)

A single Web-Standard router (`src/apiRouter.ts`) powers Cloudflare Workers, Vercel Serverless Functions, and Express on Node.js.

![PixelCoda Shield System Architecture](docs/images/api-architecture.svg)

---

## Core Features

- **100% Compatible with `CasianBlanaru/CookieShield`**: Implements every production, consent, geo-location, admin, authentication, and proxy route expected by CookieShield Studio and `pixelcoda-shield.js`.
- **Dynamic Configuration Sync (`ConfigController`)**: Serve versioned site configs via `GET /api/prod/config.json` (auto-provisions defaults if needed) and push updates from CookieShield Studio via `POST /api/prod/config`.
- **Verifiable GDPR Art. 7 Consent Proof & Art. 17 Erasure (`ConsentController`)**: Log `accept_all`, `deny`, `update`, and `withdraw` events with `visitor_id`, `preferences`, `config_version`, `url`, `consent_policy`, and timestamps—plus instant deletion via `DELETE /api/prod/consent/:visitorId`.
- **Geo-Location & Jurisdiction Detection**: Reads edge country headers (`cf-ipcountry`) via `GET /api/location` (defaults to `DE` / `EU` when running locally).
- **Admin Audit & CRUD Endpoints (`/api/admin/*`)**: Inspect all registered site configs and query paginated visitor consent logs filtered by `apiKey`.
- **Web Crypto Auth & Signing**: PBKDF2-SHA256 password hashing and HMAC-SHA256 token/CSRF signing using optional `APP_KEY` (zero hardcoded secrets).
- **Bilingual Landing UI (`EN` / `DE`) + Light/Dark Theme**: Accessible landing page with keyboard focus states, skip link, animated Light/Dark mode switch, and interactive API console.

---

## API Endpoints

### Health, Geo-Location & CSRF
- `GET /up` — Service health check (`{"status": "ok"}`)
- `GET /api/test` — Connectivity & version check (`{"message": "API funktioniert!", "status": "ok", "version": "2.1.0"}`)
- `GET /api/location` (and `GET /api/prod/location`) — Returns visitor `country` and `region`
- `GET /api/csrf-token` — Issues an HMAC-signed CSRF token

### Production Banner Configuration
- `GET /api/prod/config.json?apiKey=test-api-key&v=2.1.0` (and `GET /api/config`) — Fetches or auto-creates site config
- `POST /api/prod/config` (and `POST /api/config`) — Upserts banner config (`api_key`, `version`, `consent_type`, `consent_lifetime`, `google_consent_mode_enabled`, `microsoft_consent_mode_enabled`, `categories`, `scripts`, `translations`)

### Consent Proof & GDPR Art. 17 Erasure
- `POST /api/prod/consent` (and `POST /api/consent`) — Records visitor consent (`accept_all`, `deny`, `update`, `withdraw`)
- `GET /api/prod/consent/:visitorId?apiKey=...` — Returns latest stored consent decision for a visitor
- `DELETE /api/prod/consent/:visitorId?apiKey=...` — Deletes all stored consent records for a visitor (Art. 17 GDPR)

### Admin & Audit Logs
- `GET /api/admin/configs` — List all site configurations
- `GET /api/admin/configs/:id` · `PUT` · `DELETE` — Inspect, update, or remove a configuration
- `GET /api/admin/consents?page=1` — Paginated consent audit log
- `GET /api/admin/consents/:id` — Single consent record by ID
- `GET /api/admin/consents/api-key/:apiKey?page=1` — Paginated audit log filtered by site `apiKey`

### Auth, Cookie Settings & Proxy Compatibility
- `POST /api/register` · `POST /api/login` — Bearer token authentication
- `GET /api/cookie-settings` · `POST /api/cookie-settings` — Account-level cookie banner settings (Bearer protected)
- `ALL /api/proxy/*` — Proxy compatibility routes for frontend integrations

---

## Connecting CookieShield Studio

1. Open **[CookieShield Studio](https://cookie-shield-nine.vercel.app/)**.
2. Go to **Export -> Backend API Sync** (or set `BACKEND_URL` in your frontend deployment environment).
3. Enter your deployed backend URL (e.g., `https://cookie-shield-backend-six.vercel.app` or your `*.workers.dev` URL) and site API key (pre-seeded key: `test-api-key`).
4. Run **Check Connection (`/api/test`)**, push your banner configuration to `/api/prod/config`, and inspect live visitor consent logs.

---

## Local Development & Environment

### Prerequisites
- **Node.js 20+** (Node.js 22 recommended)
- **npm**

### Install & Run

```bash
git clone https://github.com/CasianBlanaru/CookieShield-Backend.git
cd CookieShield-Backend
npm install
npm run dev
```

Open [`http://localhost:3000`](http://localhost:3000) in your browser.

### Quality Checks & Build

```bash
npm run lint
npm run build
npm start
```

### Read-only Deployment Smoke Test

Run the non-mutating checks against the deployed API:

```bash
npm run test:smoke
```

The script checks `/up`, `/api/test`, `/api/location`, the seeded production config, the demo visitor consent lookup, and the consent audit endpoint. It uses GET requests only and does not create, update, or delete records.

Override the target when needed:

```bash
API_BASE_URL=https://your-backend.example API_KEY=your-test-key VISITOR_ID=your-demo-visitor npm run test:smoke
```

### Environment Variables (`.env.example`)

```env
PORT=3000
APP_NAME="PixelCoda Shield Backend"
APP_ENV=production
APP_KEY=
APP_URL=
```

> If `APP_KEY` is omitted, an ephemeral cryptographic key is generated automatically per runtime instance. For persistent token signing across restarts, generate a 64-character hex secret:
> ```bash
> node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
> ```

---

## Deployment

### Cloudflare Workers (with Static Assets)
Configured via `wrangler.toml` (`main = "src/worker.ts"`, `[assets] directory = "./public"`, `run_worker_first = true`):

```bash
npm run build
npx wrangler deploy
```

### Vercel
Configured via `vercel.json` and `api/index.ts`:
- Build Command: `npm run build`
- Output Directory: `public` (automatically picked up from `vercel.json`)
- All `/api/*` and `/up` requests rewrite to `/api/index`.

---

## Project Structure

```text
├── api/
│   └── index.ts                  # Vercel serverless entrypoint
├── docs/
│   └── images/
│       ├── hero-backend.svg      # Landing page preview graphic
│       └── api-architecture.svg  # System architecture diagram
├── functions/                    # Cloudflare Pages Functions compatibility handlers
│   ├── api/[[path]].ts
│   └── up.ts
├── public/
│   ├── index.html                # Bilingual EN/DE landing page + Live API Console
│   ├── logo.svg                  # PixelCoda Shield vector emblem & wordmark
│   ├── favicon.svg               # Vector favicon
│   ├── favicon.ico               # 32x32 multi-platform icon
│   ├── favicon-96x96.png         # 96x96 PNG favicon
│   ├── apple-touch-icon.png      # 180x180 Apple Touch icon
│   ├── _routes.json              # Cloudflare Pages routing rules
│   └── robots.txt
├── src/
│   ├── apiRouter.ts              # Web-Standard REST API router & CORS handling
│   ├── store.ts                  # In-memory store & Web Crypto token/password helpers
│   └── worker.ts                 # Cloudflare Workers entrypoint
├── server.ts                     # Node.js / Express server (port 3000)
├── vercel.json                   # Vercel rewrites & output config
├── wrangler.toml                 # Cloudflare Workers & Static Assets config
├── LICENSE                       # MIT License
├── CONTRIBUTING.md               # Contribution guidelines
├── CODE_OF_CONDUCT.md            # Contributor Covenant v2.1
└── SECURITY.md                   # Security architecture & vulnerability disclosure
```

---

## Open Source, Licenses & Community

This repository is released as open-source software following the same standards as [`CasianBlanaru/CookieShield`](https://github.com/CasianBlanaru/CookieShield):

- **[`LICENSE`](./LICENSE)** — **MIT License** (`Copyright (c) 2026 Casian Blanaru (PixelCoda)`).
- **[`CONTRIBUTING.md`](./CONTRIBUTING.md)** — Pull request workflow and development checklist.
- **[`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md)** — Contributor Covenant v2.1 community standards.
- **[`SECURITY.md`](./SECURITY.md)** — Security architecture and private vulnerability reporting.

---

## Author & Maintainer

Built and maintained by **[@CasianBlanaru](https://github.com/CasianBlanaru)** (**Casian Blanaru · PixelCoda**)  
Email: [`casian@me.com`](mailto:casian@me.com)  
Frontend Studio: [`CasianBlanaru/CookieShield`](https://github.com/CasianBlanaru/CookieShield) · [Live Studio](https://cookie-shield-nine.vercel.app/)


## Commercial Use and PixelCoda Services

CookieShield-Backend is open source under the MIT License. The license applies to the code in this repository and permits self-hosting and commercial use by anyone, subject to its notice requirements. PixelCoda does not claim exclusive rights over the MIT-licensed code.

PixelCoda may offer separately priced managed API hosting, operations, monitoring, backups, onboarding, and professional support. These are service directions, not an announcement that a paid hosted plan is currently available. A paid service does not revoke or restrict the MIT rights granted for this repository.

The companion [CookieShield frontend](https://github.com/CasianBlanaru/CookieShield) is also MIT-licensed. See [docs/COMMERCIAL-MODEL.md](./docs/COMMERCIAL-MODEL.md) for the intended service boundaries and production-readiness checklist.

Important: the current project structure identifies src/store.ts as an in-memory store. Durable consent-record persistence must be implemented and verified before this API is used as a production managed service. GDPR-related endpoints do not by themselves establish legal compliance.
