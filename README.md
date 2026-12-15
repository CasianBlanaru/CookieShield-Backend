
## Commercial Use and PixelCoda Services

CookieShield-Backend is open source under the MIT License. The license applies to the code in this repository and permits self-hosting and commercial use by anyone, subject to its notice requirements. PixelCoda does not claim exclusive rights over the MIT-licensed code.

PixelCoda may offer separately priced managed API hosting, operations, monitoring, backups, onboarding, and professional support. These are service directions, not an announcement that a paid hosted plan is currently available. A paid service does not revoke or restrict the MIT rights granted for this repository.

The companion [CookieShield frontend](https://github.com/CasianBlanaru/CookieShield) is also MIT-licensed. See [docs/COMMERCIAL-MODEL.md](./docs/COMMERCIAL-MODEL.md) for the intended service boundaries and production-readiness checklist.

Important: the current project structure identifies src/store.ts as an in-memory store. Durable consent-record persistence must be implemented and verified before this API is used as a production managed service. GDPR-related endpoints do not by themselves establish legal compliance.