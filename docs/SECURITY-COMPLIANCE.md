# VictoryPOS Security and Compliance Notes

## Payment Security

- Do not store PAN, CVV, magnetic stripe data, or raw cardholder data in VictoryPOS.
- Use hosted payment pages, terminal SDKs, or tokenized PSP APIs for card acceptance.
- Persist only provider name, payment status, token reference, masked display data when needed, and reconciliation identifiers.
- Segment payment integrations from core business APIs and keep PSP secrets in managed secret storage.

## Access Control

- Every protected route requires JWT authentication.
- Every operational route must be tenant scoped by `company_id`.
- Roles are modeled as `owner`, `admin`, `manager`, `cashier`, `accountant`, and `support`.
- Administrative user management is limited to `owner` and `admin`.

## ISO/IEC 27001:2022 Readiness

- Maintain an asset register for code, infrastructure, data stores, integrations, and secrets.
- Record access-control evidence through user memberships and audit events.
- Add operational controls for backup restore tests, incident response, vendor risk, secure development, and vulnerability management.
- Route audit events and security logs to immutable centralized storage in production.

## Data Protection

- Encrypt traffic with TLS 1.2+ in production.
- Use managed PostgreSQL encryption at rest.
- Apply tenant-aware backups and retention schedules.
- Define data residency options for UAE/GCC and Ethiopia deployments where required by customers.

## DevOps Controls

- Use CI checks for linting, unit tests, dependency audit, container scans, and migration validation.
- Rotate JWT and integration secrets through a secret manager.
- Gate production releases with security review for payment, authentication, authorization, and tenant isolation changes.
