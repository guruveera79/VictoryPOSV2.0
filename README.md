# VictoryPOS

VictoryPOS is a multi-tenant SME business platform inspired by Square POS, Square Invoices, Clover, and Vyapar, designed for international SaaS use with a focus on the Middle East and Ethiopia.

## What Is Included

- React browser app with responsive dashboard, invoices, CRM, inventory, platform readiness, and user management.
- Express API with JWT authentication, role-based authorization, company tenancy, invoices, items, customers, integrations, and dashboard metrics.
- PostgreSQL schema for companies, memberships, locations, items, customers, invoices, payments, audit events, integrations, and compliance controls.
- Multi-language metadata: English, Amharic, Arabic, Hindi, Tamil, and French.
- Multi-currency metadata for GCC, ETB, USD, EUR, and INR workflows.
- Standards-ready design notes for PCI DSS v4.0.1, ISO/IEC 27001:2022, ISO 20022, and GS1.

## Project Structure

```text
backend/   Express API and PostgreSQL access
frontend/  React and Vite application
docs/      Product architecture and security/compliance notes
```

## Docker Setup

```bash
docker compose up --build
```

Open:

- Frontend: `http://localhost:8080`
- Backend API: `http://localhost:4000`
- PostgreSQL: `localhost:5432`

Default demo login:

- Email: `admin@example.com`
- Password: `admin123`

## Local Development

Backend:

```bash
cd backend
npm install
npm run dev
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

## Core API Endpoints

- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/platform/metadata`
- `GET /api/platform/dashboard`
- `GET /api/platform/integrations`
- `GET /api/platform/capabilities`
- `GET /api/companies`
- `POST /api/companies`
- `POST /api/companies/:id/switch`
- `GET /api/branches`
- `POST /api/branches`
- `GET /api/pos/setup`
- `POST /api/pos/shifts/open`
- `POST /api/pos/shifts/:id/close`
- `POST /api/pos/checkout`
- `GET /api/procurement/setup`
- `GET /api/procurement/purchase-orders/pending`
- `POST /api/procurement/purchase-requests`
- `POST /api/procurement/purchase-orders`
- `POST /api/procurement/grn`
- `POST /api/procurement/stock-transfers`
- `POST /api/procurement/stock-adjustments`
- `GET /api/customers`
- `POST /api/customers`
- `PUT /api/customers/:id`
- `DELETE /api/customers/:id`
- `PATCH /api/customers/:id/status`
- `GET /api/items`
- `POST /api/items`
- `PUT /api/items/:id`
- `DELETE /api/items/:id`
- `PATCH /api/items/:id/status`
- `GET /api/suppliers`
- `POST /api/suppliers`
- `PUT /api/suppliers/:id`
- `DELETE /api/suppliers/:id`
- `PATCH /api/suppliers/:id/status`
- `GET /api/invoices`
- `POST /api/invoices`
- `GET /api/users`
- `POST /api/users`
- User creation supports branch assignment through `branchId`; login sessions include active company and primary branch claims.

## Reference Docs

- [Architecture](docs/ARCHITECTURE.md)
- [Security and Compliance](docs/SECURITY-COMPLIANCE.md)
- [Database Scaling](docs/DATABASE-SCALING.md)
