# Security Policy

## Security Architecture

- **Web Crypto Signing**: Session tokens and CSRF tokens are signed using HMAC-SHA256 (`APP_KEY` environment variable, or an ephemeral runtime secret if unset).
- **Password Hashing**: Dashboard user passwords are hashed using PBKDF2-SHA256 with per-user random salts.
- **No Embedded Secrets**: Never store production keys in `.env.example`, client code, or repository commits.
- **CORS & Input Validation**: All API endpoints validate payloads strictly and return structured HTTP 422 validation errors.

## Reporting a Vulnerability

If you discover a security vulnerability in **CookieShield Backend**, please report it privately rather than opening a public issue:

- **Email**: [casian@me.com](mailto:casian@me.com)
- **Maintainer**: Casian Blanaru (PixelCoda)

Please include steps to reproduce and potential impact. You will receive a response as quickly as possible.
