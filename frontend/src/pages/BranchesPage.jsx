import { useEffect, useState } from "react";
import { apiRequest } from "../api";

const initialForm = {
  name: "",
  channel: "store",
  city: "",
  countryCode: "AE",
  registerName: "Register 1",
  registerCode: "",
};

export default function BranchesPage() {
  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");

  async function loadBranches() {
    try {
      setBranches(await apiRequest("/branches"));
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  useEffect(() => {
    loadBranches();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      await apiRequest("/branches", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setForm(initialForm);
      await loadBranches();
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  return (
    <div className="page-grid">
      <section className="panel">
        <p className="eyebrow">Branch Setup</p>
        <h2>Create branch</h2>
        <form className="form-card" onSubmit={handleSubmit}>
          <label>
            Branch name
            <input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
          </label>

          <label>
            Business channel
            <select value={form.channel} onChange={(event) => setForm((current) => ({ ...current, channel: event.target.value }))}>
              <option value="store">Store</option>
              <option value="restaurant">Restaurant</option>
              <option value="warehouse">Warehouse</option>
              <option value="clinic">Clinic</option>
              <option value="salon">Salon</option>
              <option value="mobile">Mobile sales</option>
            </select>
          </label>

          <label>
            City
            <input value={form.city} onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))} />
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
            First register name
            <input value={form.registerName} onChange={(event) => setForm((current) => ({ ...current, registerName: event.target.value }))} />
          </label>

          <label>
            Register code
            <input placeholder="Auto generated if blank" value={form.registerCode} onChange={(event) => setForm((current) => ({ ...current, registerCode: event.target.value }))} />
          </label>

          {error && <p className="error-text">{error}</p>}
          <button type="submit">Create branch</button>
        </form>
      </section>

      <section className="panel">
        <p className="eyebrow">Branches</p>
        <h2>Company locations</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Channel</th>
                <th>City</th>
                <th>Country</th>
                <th>Registers</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((branch) => (
                <tr key={branch.id}>
                  <td>{branch.name}</td>
                  <td>{branch.channel}</td>
                  <td>{branch.city || "-"}</td>
                  <td>{branch.country_code}</td>
                  <td>{branch.register_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
