import { useEffect, useState } from "react";
import { apiRequest } from "../api";

export default function PlatformPage() {
  const [metadata, setMetadata] = useState(null);
  const [integrations, setIntegrations] = useState(null);

  useEffect(() => {
    Promise.all([apiRequest("/platform/metadata"), apiRequest("/platform/integrations")])
      .then(([metadataData, integrationsData]) => {
        setMetadata(metadataData);
        setIntegrations(integrationsData);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="content">
      <section className="panel">
        <p className="eyebrow">SaaS Architecture</p>
        <h2>VictoryPOS platform readiness</h2>
        <div className="module-grid compact">
          {(metadata?.standards || []).map((standard) => (
            <div className="module-card" key={standard}>
              <span>OK</span>
              <strong>{standard}</strong>
              <p className="muted">Mapped into the data model, API boundaries, and evidence backlog.</p>
            </div>
          ))}
        </div>
      </section>

      <section className="page-grid">
        <div className="panel">
          <p className="eyebrow">Localization</p>
          <h2>Languages and markets</h2>
          <div className="pill-list">
            {(metadata?.languages || []).map((language) => (
              <span key={language.code}>{language.label} / {language.direction}</span>
            ))}
          </div>
          <div className="pill-list">
            {(metadata?.currencies || []).map((currency) => (
              <span key={currency}>{currency}</span>
            ))}
          </div>
        </div>

        <div className="panel">
          <p className="eyebrow">External APIs</p>
          <h2>Integration catalog</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Category</th>
                  <th>Readiness</th>
                </tr>
              </thead>
              <tbody>
                {(integrations?.catalog || []).map((item) => (
                  <tr key={item.provider}>
                    <td>{item.provider}</td>
                    <td>{item.category}</td>
                    <td>{item.readiness}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
