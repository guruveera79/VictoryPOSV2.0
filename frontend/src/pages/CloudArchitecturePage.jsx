const architectureLayers = [
  {
    title: "Tenant Access",
    items: ["Custom domain", "Company workspace", "Branch routing", "Role-based access"],
  },
  {
    title: "Application Edge",
    items: ["CDN", "TLS termination", "WAF", "API gateway"],
  },
  {
    title: "Core Services",
    items: ["Auth", "POS", "Inventory", "Invoices", "CRM", "Payments", "Reports"],
  },
  {
    title: "Async Platform",
    items: ["Sync queue", "Notifications", "Webhooks", "Report jobs"],
  },
  {
    title: "Data Layer",
    items: ["PostgreSQL", "Redis", "Object storage", "Analytics warehouse"],
  },
  {
    title: "Operations",
    items: ["Monitoring", "Audit logs", "Backups", "CI/CD", "Incident response"],
  },
];

const rolloutSteps = [
  "Separate dev, staging, and production environments",
  "Use managed PostgreSQL with automated backups and point-in-time recovery",
  "Add Redis for sessions, rate limits, cache, and offline sync coordination",
  "Route all traffic through TLS, WAF, and API gateway policies",
  "Store secrets in a cloud secret manager, never in images or source code",
  "Ship structured logs, metrics, traces, and audit events to central monitoring",
  "Run database migrations as a controlled deployment step",
  "Add tenant isolation tests before every release",
];

export default function CloudArchitecturePage() {
  return (
    <div className="content">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">Cloud SaaS Architecture</p>
          <h2>VictoryPOS deployment blueprint</h2>
          <p className="muted">
            A multi-tenant cloud architecture for SME POS operations across retail,
            restaurants, pharmacies, supermarkets, distributors, and multi-branch businesses.
          </p>
        </div>
        <div className="stat-card accent">
          <span>Target model</span>
          <strong>Shared SaaS with enterprise isolation options</strong>
        </div>
      </section>

      <section className="architecture-flow">
        {architectureLayers.map((layer) => (
          <div className="architecture-layer" key={layer.title}>
            <strong>{layer.title}</strong>
            <div className="pill-list">
              {layer.items.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="page-grid">
        <div className="panel">
          <p className="eyebrow">Tenancy</p>
          <h2>Multi-company design</h2>
          <p className="muted">
            Each company owns branches, registers, users, inventory, invoices,
            receipts, customers, and audit records. Every operational query is scoped
            by company and, where needed, branch/register.
          </p>
          <div className="module-grid compact">
            {["company_id", "branch_id", "register_id", "role", "audit_event"].map((item) => (
              <div className="module-card" key={item}>
                <span>DB</span>
                <strong>{item}</strong>
                <p className="muted">Required tenant isolation and operational context.</p>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <p className="eyebrow">Deployment Checklist</p>
          <h2>Production readiness</h2>
          <ul className="check-list">
            {rolloutSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="panel">
        <p className="eyebrow">Cloud Expansion</p>
        <h2>Regional deployment options</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Region</th>
                <th>Use case</th>
                <th>Recommended posture</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>UAE / GCC</td>
                <td>Retail, restaurants, salons, SMEs</td>
                <td>Primary cloud region, VAT-ready, payment-provider integrations</td>
              </tr>
              <tr>
                <td>Ethiopia</td>
                <td>Retail, pharmacies, distributors, supermarkets</td>
                <td>Offline-first POS, local tax profile, SMS and mobile money readiness</td>
              </tr>
              <tr>
                <td>Africa expansion</td>
                <td>Multi-branch retail and distribution</td>
                <td>Regional edge/CDN, reseller tenants, white-label partner model</td>
              </tr>
              <tr>
                <td>Enterprise</td>
                <td>Large chains and regulated customers</td>
                <td>Dedicated database or dedicated environment with custom retention</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
