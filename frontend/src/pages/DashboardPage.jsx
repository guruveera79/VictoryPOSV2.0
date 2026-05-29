import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { useAuth } from "../state/AuthContext.jsx";

export default function DashboardPage() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [metadata, setMetadata] = useState(null);
  const [prefs, setPrefs] = useState({
    language: user?.language || "en",
    theme: "corporate",
    currency: user?.currency || "AED",
  });

  useEffect(() => {
    Promise.all([apiRequest("/platform/dashboard"), apiRequest("/platform/metadata")])
      .then(([dashboardData, metadataData]) => {
        setDashboard(dashboardData);
        setMetadata(metadataData);
      })
      .catch(() => {});
  }, []);

  const revenue = Number(dashboard?.invoices?.revenue || 0);
  const tax = Number(dashboard?.invoices?.tax_collected || 0);
  const invoiceCount = Number(dashboard?.invoices?.invoice_count || 0);
  const averageTicket = invoiceCount ? revenue / invoiceCount : 0;
  const paymentVolume = Number(dashboard?.payments?.payment_volume || 0);

  return (
    <div className="content">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">International SME SaaS</p>
          <h2>VictoryPOS command center</h2>
          <p className="muted">
            Operating console for {user?.companyName}: POS checkout, billing,
            CRM, stock, tax, payment readiness, and mobile-friendly reporting.
          </p>
          <p className="muted">
            Dashboard scope: <strong>{dashboard?.scope?.branchName || user?.branchName || "All company branches"}</strong>
          </p>
        </div>
        <div className="preference-grid">
          <label>
            Language
            <select value={prefs.language} onChange={(event) => setPrefs((current) => ({ ...current, language: event.target.value }))}>
              {(metadata?.languages || []).map((language) => (
                <option key={language.code} value={language.code}>{language.label}</option>
              ))}
            </select>
          </label>
          <label>
            Currency
            <select value={prefs.currency} onChange={(event) => setPrefs((current) => ({ ...current, currency: event.target.value }))}>
              {(metadata?.currencies || []).map((currency) => (
                <option key={currency} value={currency}>{currency}</option>
              ))}
            </select>
          </label>
          <label>
            Theme
            <select value={prefs.theme} onChange={(event) => setPrefs((current) => ({ ...current, theme: event.target.value }))}>
              {(metadata?.themes || []).map((theme) => (
                <option key={theme} value={theme}>{theme}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="stats-grid">
        <div className="stat-card accent">
          <span>Today revenue</span>
          <strong>{prefs.currency} {revenue.toFixed(2)}</strong>
          <small>Scope: {dashboard?.scope?.branchName || "Company-wide"}</small>
        </div>
        <div className="stat-card">
          <span>Invoices</span>
          <strong>{invoiceCount}</strong>
          <small>Issued and POS sales</small>
        </div>
        <div className="stat-card">
          <span>Low stock</span>
          <strong>{dashboard?.inventory?.low_stock || 0}</strong>
          <small>Needs reorder review</small>
        </div>
        <div className="stat-card">
          <span>Customers</span>
          <strong>{dashboard?.customers?.customer_count || 0}</strong>
          <small>CRM records</small>
        </div>
        <div className="stat-card">
          <span>Average ticket</span>
          <strong>{prefs.currency} {averageTicket.toFixed(2)}</strong>
          <small>Revenue per invoice</small>
        </div>
        <div className="stat-card">
          <span>Tax collected</span>
          <strong>{prefs.currency} {tax.toFixed(2)}</strong>
          <small>VAT-ready reporting</small>
        </div>
      </section>

      <section className="dashboard-grid">
        <div className="panel chart-panel">
          <p className="eyebrow">Sales Trend</p>
          <h2>Trading pulse</h2>
          <div className="bar-chart" aria-label="Sales trend preview">
            {[42, 58, 36, 72, 65, 88, 54].map((height, index) => (
              <span key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
        </div>

        <div className="panel">
          <p className="eyebrow">AI Insights</p>
          <h2>Recommended actions</h2>
          <div className="insight-list">
            <div>
              <strong>Reorder watch</strong>
              <p className="muted">Review low-stock products before the next peak shift.</p>
            </div>
            <div>
              <strong>Payment mix</strong>
              <p className="muted">{prefs.currency} {paymentVolume.toFixed(2)} recorded in payment volume.</p>
            </div>
            <div>
              <strong>Branch view</strong>
              <p className="muted">{dashboard?.scope?.branchName || "Owner dashboard is showing all branches."}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="module-grid">
        {[
          ["POS", "Fast checkout, shifts, receipts, and branch registers."],
          ["Inventory", "SKU, GTIN, low stock, and movement tracking."],
          ["CRM", "Customer ledger, contacts, and loyalty foundation."],
          ["Accounting", "VAT, sales journal, exports, and reconciliation."],
          ["Approvals", "Maker-checker workflows for sensitive actions."],
          ["Notifications", "In-app, SMS, WhatsApp, email, and webhook queues."],
        ].map(([module, detail]) => (
          <div className="module-card" key={module}>
            <span>{module.slice(0, 2).toUpperCase()}</span>
            <strong>{module}</strong>
            <p className="muted">{detail}</p>
          </div>
        ))}
      </section>

      <section className="panel">
        <p className="eyebrow">Compliance Controls</p>
        <h2>Security and standards posture</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Framework</th>
                <th>Control</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(dashboard?.compliance || []).slice(0, 6).map((control) => (
                <tr key={`${control.framework}-${control.control_key}`}>
                  <td>{control.framework}</td>
                  <td>{control.title}</td>
                  <td>{control.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
