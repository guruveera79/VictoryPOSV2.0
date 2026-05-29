import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";

const initialForm = {
  supplierCode: "",
  name: "",
  contactPerson: "",
  phone: "",
  email: "",
  taxRegistrationNumber: "",
  address: "",
  city: "",
  country: "",
  creditLimit: "0",
  paymentTerms: "",
  openingBalance: "0",
  currentBalance: "0",
  bankName: "",
  bankAccountNumber: "",
  status: "active",
};

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const pageSize = 10;

  async function loadSuppliers(nextPage = page) {
    try {
      const params = new URLSearchParams({ page: String(nextPage), limit: String(pageSize) });
      if (search) params.set("search", search);
      const data = await apiRequest(`/suppliers?${params.toString()}`);
      setSuppliers(data.data || []);
      setTotal(data.total || 0);
      setPage(nextPage);
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  useEffect(() => {
    loadSuppliers(1);
  }, []);

  const pages = useMemo(() => Math.max(Math.ceil(total / pageSize), 1), [total]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const payload = {
        ...form,
        creditLimit: Number(form.creditLimit || 0),
        openingBalance: Number(form.openingBalance || 0),
        currentBalance: Number(form.currentBalance || 0),
      };
      await apiRequest(editingId ? `/suppliers/${editingId}` : "/suppliers", {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      setMessage(editingId ? "Supplier updated." : "Supplier created.");
      setEditingId(null);
      setForm(initialForm);
      await loadSuppliers(1);
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  function editSupplier(supplier) {
    setEditingId(supplier.id);
    setForm({
      supplierCode: supplier.supplier_code || "",
      name: supplier.name || "",
      contactPerson: supplier.contact_person || "",
      phone: supplier.phone || "",
      email: supplier.email || "",
      taxRegistrationNumber: supplier.tax_registration_number || "",
      address: supplier.address || "",
      city: supplier.city || "",
      country: supplier.country || "",
      creditLimit: supplier.credit_limit || "0",
      paymentTerms: supplier.payment_terms || "",
      openingBalance: supplier.opening_balance || "0",
      currentBalance: supplier.current_balance || "0",
      bankName: supplier.bank_name || "",
      bankAccountNumber: supplier.bank_account_number || "",
      status: supplier.status || "active",
    });
  }

  async function deleteSupplier(supplierId) {
    if (!window.confirm("Delete this supplier?")) return;
    try {
      await apiRequest(`/suppliers/${supplierId}`, { method: "DELETE" });
      setMessage("Supplier deleted.");
      await loadSuppliers(page);
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  return (
    <div className="content">
      <section className="panel">
        <p className="eyebrow">Supplier Master</p>
        <h2>{editingId ? "Edit supplier" : "Create supplier"}</h2>
        <form className="master-form" onSubmit={handleSubmit}>
          <label>Supplier code *<input value={form.supplierCode} onChange={(event) => update("supplierCode", event.target.value)} /></label>
          <label>Supplier name *<input value={form.name} onChange={(event) => update("name", event.target.value)} /></label>
          <label>Contact person<input value={form.contactPerson} onChange={(event) => update("contactPerson", event.target.value)} /></label>
          <label>Mobile number<input value={form.phone} onChange={(event) => update("phone", event.target.value)} /></label>
          <label>Email<input type="email" value={form.email} onChange={(event) => update("email", event.target.value)} /></label>
          <label>Tax/VAT/TIN<input value={form.taxRegistrationNumber} onChange={(event) => update("taxRegistrationNumber", event.target.value)} /></label>
          <label>Address<input value={form.address} onChange={(event) => update("address", event.target.value)} /></label>
          <label>City<input value={form.city} onChange={(event) => update("city", event.target.value)} /></label>
          <label>Country<input value={form.country} onChange={(event) => update("country", event.target.value)} /></label>
          <label>Credit limit<input type="number" min="0" step="0.01" value={form.creditLimit} onChange={(event) => update("creditLimit", event.target.value)} /></label>
          <label>Payment terms<input value={form.paymentTerms} onChange={(event) => update("paymentTerms", event.target.value)} /></label>
          <label>Opening balance<input type="number" step="0.01" value={form.openingBalance} onChange={(event) => update("openingBalance", event.target.value)} /></label>
          <label>Current balance<input type="number" step="0.01" value={form.currentBalance} onChange={(event) => update("currentBalance", event.target.value)} /></label>
          <label>Bank name<input value={form.bankName} onChange={(event) => update("bankName", event.target.value)} /></label>
          <label>Bank account number<input value={form.bankAccountNumber} onChange={(event) => update("bankAccountNumber", event.target.value)} /></label>
          <label>Status<select value={form.status} onChange={(event) => update("status", event.target.value)}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
          {error && <p className="error-text">{error}</p>}
          {message && <p className="status-pill">{message}</p>}
          <div className="button-row">
            <button type="submit">{editingId ? "Update supplier" : "Save supplier"}</button>
            {editingId && <button type="button" className="secondary-button" onClick={() => { setEditingId(null); setForm(initialForm); }}>Cancel edit</button>}
          </div>
        </form>
      </section>

      <section className="panel">
        <p className="eyebrow">Suppliers</p>
        <h2>Supplier list</h2>
        <div className="list-toolbar">
          <input placeholder="Search code, supplier, mobile, email" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button type="button" onClick={() => loadSuppliers(1)}>Search</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Code</th><th>Name</th><th>Contact</th><th>Credit</th><th>Balance</th><th>Bank</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {suppliers.map((supplier) => (
                <tr key={supplier.id}>
                  <td>{supplier.supplier_code}</td>
                  <td>{supplier.name}<br /><span className="muted">{supplier.contact_person || "-"}</span></td>
                  <td>{supplier.phone || supplier.email || "-"}</td>
                  <td>{Number(supplier.credit_limit).toFixed(2)}</td>
                  <td>{Number(supplier.current_balance).toFixed(2)}</td>
                  <td>{supplier.bank_name || "-"}</td>
                  <td>{supplier.status}</td>
                  <td><button className="secondary-button" onClick={() => editSupplier(supplier)}>Edit</button> <button className="danger-button" onClick={() => deleteSupplier(supplier.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination-row"><button className="secondary-button" disabled={page <= 1} onClick={() => loadSuppliers(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button className="secondary-button" disabled={page >= pages} onClick={() => loadSuppliers(page + 1)}>Next</button></div>
      </section>
    </div>
  );
}
