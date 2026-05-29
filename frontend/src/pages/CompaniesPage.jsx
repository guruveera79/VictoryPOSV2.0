import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { useAuth } from "../state/AuthContext.jsx";

const initialForm = {
  name: "",
  legalName: "",
  countryCode: "AE",
  defaultCurrency: "AED",
  defaultLanguage: "en",
  industry: "retail",
  subscriptionPlan: "growth",
};

export default function CompaniesPage() {
  const { user, switchCompany } = useAuth();
  const [companies, setCompanies] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");

  async function loadCompanies() {
    try {
      setCompanies(await apiRequest("/companies"));
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  useEffect(() => {
    loadCompanies();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      await apiRequest("/companies", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setForm(initialForm);
      await loadCompanies();
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function handleSwitch(companyId) {
    setError("");

    try {
      await switchCompany(companyId);
      window.location.assign("/");
    } catch (switchError) {
      setError(switchError.message);
    }
  }

  return (
    <div className="page-grid">
      <section className="panel">
        <p className="eyebrow">Multi-company SaaS</p>
        <h2>Create company</h2>
        <form className="form-card" onSubmit={handleSubmit}>
          <label>
            Company name
            <input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
          </label>

          <label>
            Legal name
            <input value={form.legalName} onChange={(event) => setForm((current) => ({ ...current, legalName: event.target.value }))} />
          </label>

          <label>
            Country
            <select value={form.countryCode} onChange={(event) => setForm((current) => ({ ...current, countryCode: event.target.value }))}>
              <option value="AE">United Arab Emirates</option>
              <option value="ET">Ethiopia</option>
              <option value="SA">Saudi Arabia</option>
              <option value="KE">Kenya</option>
              <option value="UG">Uganda</option>
              <option value="TZ">Tanzania</option>
            </select>
          </label>

          <label>
            Currency
            <select value={form.defaultCurrency} onChange={(event) => setForm((current) => ({ ...current, defaultCurrency: event.target.value }))}>
              {["AED", "ETB", "SAR", "KES", "UGX", "TZS", "USD", "EUR", "INR"].map((currency) => (
                <option key={currency} value={currency}>{currency}</option>
              ))}
            </select>
          </label>

          <label>
            Language
            <select value={form.defaultLanguage} onChange={(event) => setForm((current) => ({ ...current, defaultLanguage: event.target.value }))}>
              <option value="en">English</option>
              <option value="am">Amharic</option>
              <option value="ar">Arabic</option>
              <option value="hi">Hindi</option>
              <option value="ta">Tamil</option>
              <option value="fr">French</option>
            </select>
          </label>

          <label>
            Industry
            <select value={form.industry} onChange={(event) => setForm((current) => ({ ...current, industry: event.target.value }))}>
              <option value="retail">Retail</option>
              <option value="restaurant">Restaurant</option>
              <option value="supermarket">Supermarket</option>
              <option value="pharmacy">Pharmacy</option>
              <option value="distribution">Distribution</option>
              <option value="services">Services</option>
            </select>
          </label>

          <label>
            Plan
            <select value={form.subscriptionPlan} onChange={(event) => setForm((current) => ({ ...current, subscriptionPlan: event.target.value }))}>
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="business">Business</option>
              <option value="enterprise">Enterprise</option>
            </select>
          </label>

          {error && <p className="error-text">{error}</p>}
          <button type="submit">Create company</button>
        </form>
      </section>

      <section className="panel">
        <p className="eyebrow">Tenant Workspaces</p>
        <h2>Companies</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Company</th>
                <th>Country</th>
                <th>Currency</th>
                <th>Industry</th>
                <th>Plan</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {companies.map((company) => (
                <tr key={company.id}>
                  <td>{company.name}</td>
                  <td>{company.country_code}</td>
                  <td>{company.default_currency}</td>
                  <td>{company.industry}</td>
                  <td>{company.subscription_plan}</td>
                  <td>
                    {Number(company.id) === Number(user?.companyId) ? (
                      <span className="status-pill">Active</span>
                    ) : (
                      <button className="secondary-button" onClick={() => handleSwitch(company.id)}>
                        Switch
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
