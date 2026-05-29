import { useEffect, useState } from "react";
import { apiRequest } from "../api";

const fallbackGroups = [
  {
    title: "Commercial POS Platform",
    capabilities: [
      { name: "Mobile responsive design", status: "enabled", detail: "Responsive app shell and operational pages." },
      { name: "Inventory management", status: "enabled", detail: "SKU, GTIN, stock, reorder level, and movements." },
      { name: "REST APIs", status: "enabled", detail: "API-first SaaS modules." },
    ],
  },
];

function statusLabel(status) {
  if (status === "enabled") return "Enabled";
  if (status === "foundation") return "Foundation";
  return "Planned";
}

export default function CapabilitiesPage() {
  const [groups, setGroups] = useState(fallbackGroups);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/platform/capabilities")
      .then((data) => setGroups(data.groups || fallbackGroups))
      .catch((loadError) => setError(loadError.message));
  }, []);

  return (
    <div className="content">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">Product Readiness</p>
          <h2>Commercial SaaS capabilities</h2>
          <p className="muted">
            Feature matrix for mobile POS, offline sync, inventory, accounting,
            loyalty, tax compliance, AI analytics, APIs, approvals, and regional expansion.
          </p>
        </div>
        <div className="stat-card accent">
          <span>Coverage</span>
          <strong>{groups.reduce((total, group) => total + group.capabilities.length, 0)} capabilities</strong>
        </div>
      </section>

      {error && <p className="error-text">{error}</p>}

      <section className="capability-grid">
        {groups.map((group) => (
          <div className="panel" key={group.title}>
            <p className="eyebrow">{group.title}</p>
            <div className="capability-list">
              {group.capabilities.map((capability) => (
                <article className="capability-item" key={capability.name}>
                  <div>
                    <strong>{capability.name}</strong>
                    <p className="muted">{capability.detail}</p>
                  </div>
                  <span className={`status-pill status-${capability.status}`}>
                    {statusLabel(capability.status)}
                  </span>
                </article>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="panel">
        <p className="eyebrow">Next Build Priorities</p>
        <h2>From foundation to sellable modules</h2>
        <div className="module-grid compact">
          {[
            "Offline IndexedDB queue",
            "Provider adapters for SMS and WhatsApp",
            "VAT invoice templates for Ethiopia and UAE",
            "Loyalty earning and redemption rules",
            "Approval inbox and review actions",
            "AI sales forecasting service",
          ].map((item) => (
            <div className="module-card" key={item}>
              <span>NX</span>
              <strong>{item}</strong>
              <p className="muted">Recommended next implementation step.</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
