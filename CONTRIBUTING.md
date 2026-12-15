# Contributing to CookieShield Backend

Thank you for your interest in contributing to **PixelCoda Shield / CookieShield Backend**!

## Development Setup

```bash
git clone https://github.com/CasianBlanaru/CookieShield-Backend.git
cd CookieShield-Backend
npm install
npm run dev
```

## Pull Request Checklist

1. Run TypeScript checks and verify the production build:
   ```bash
   npm run lint
   npm run build
   ```
2. Keep the Web-Standard API core (`src/apiRouter.ts`, `src/store.ts`, `src/worker.ts`) free of Node-only imports so Vercel, Cloudflare Workers, and Node.js remain 100% compatible.
3. Ensure new or modified endpoints remain compatible with [`CasianBlanaru/CookieShield`](https://github.com/CasianBlanaru/CookieShield).
4. Never commit `.env` files, secrets, or personal credentials.

## Code of Conduct

All contributors are expected to follow our [Code of Conduct](./CODE_OF_CONDUCT.md).
