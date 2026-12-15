# Commercial model and service boundaries

CookieShield-Backend is an open-source companion API for PixelCoda Shield. The code in this repository remains available under the MIT License.

## What is open source

The MIT License permits use, modification, redistribution, sublicensing, and commercial use, subject to its notice requirements.

- Self-hosting and commercial use of this repository's code are permitted under MIT.
- Third parties may run or adapt their own deployments under the same license terms.
- PixelCoda does not claim exclusive commercial rights over this MIT-licensed code.
- The companion frontend, [CookieShield](https://github.com/CasianBlanaru/CookieShield), is also MIT-licensed.

## Potential paid PixelCoda services

These are possible managed-service offerings, not features or plans promised by this repository:

- Managed API hosting and operational maintenance.
- Managed database/storage operations, backups, and recovery.
- Monitoring, support, onboarding, and documented service levels.
- Organization-level administration or integrations, where implemented and tested.
- Separately developed add-ons under clearly stated terms.

A paid service may charge for infrastructure, operations, support, and separately supplied services. It must not imply that customers need a paid license to exercise rights already granted by the MIT License.

## Production-readiness requirements

The current repository structure identifies src/store.ts as an in-memory store. An in-memory implementation is not durable storage and must not be presented as production-grade consent-record persistence across process restarts or horizontally scaled instances.

Before operating a customer-facing managed service, implement and test an appropriate durable storage adapter and verify:

- Durable persistence, migrations, backup/restore, retention, and deletion.
- Strict tenant/site isolation and authorization for every endpoint.
- API-key creation, rotation, revocation, and scope restrictions.
- Authentication, CSRF, CORS, rate limits, and abuse protection.
- Audit-log integrity, access controls, and safe handling of personal data.
- Secret management, monitoring, incident response, and recovery procedures.
- Data-processing roles, hosting regions, subprocessors, contracts, and privacy notices.

The presence of consent or GDPR-related endpoints does not by itself establish legal compliance. Do not market the API as legally certified or guarantee that a customer is compliant without appropriate independent legal and technical assessment.

## Licensing and third-party components

Keep the MIT LICENSE file and copyright notice intact. Review dependency and platform terms before distributing or operating a service. The repository's MIT license does not override third-party license obligations.

## Status

This document describes intended commercial positioning only. It does not announce an available hosted plan, change the repository license, or claim that the production-readiness requirements above have been completed. Publish availability, limits, pricing, and service terms only after implementation and verification.