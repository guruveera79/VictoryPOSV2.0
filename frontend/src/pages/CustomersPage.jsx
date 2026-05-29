import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";

const initialForm = {
  customerCode: "",
  name: "",
  phone: "",
  email: "",
  customerType: "Retail",
  taxRegistrationNumber: "",
  address: "",
  city: "",
  country: "",
  creditLimit: "0",
  openingBalance: "0",
  currentBalance: "0",
  loyaltyPoints: "0",
  discountPercentage: "0",
  status: "active",
};

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const pageSize = 10;

  async function loadCustomers(nextPage = page) {
    try {
      const params = new URLSearchParams({ page: String(nextPage), limit: String(pageSize) });
      if (search) params.set("search", search);
      if (type) params.set("type", type);
      const data = await apiRequest(`/customers?${params.toString()}`);
      setCustomers(data.data || []);
      setTotal(data.total || 0);
      setPage(nextPage);
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  useEffect(() => {
    loadCustomers(1);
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
        loyaltyPoints: Number(form.loyaltyPoints || 0),
        discountPercentage: Number(form.discountPercentage || 0),
      };
      await apiRequest(editingId ? `/customers/${editingId}` : "/customers", {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      setMessage(editingId ? "Customer updated." : "Customer created.");
      setEditingId(null);
      setForm(initialForm);
      await loadCustomers(1);
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  function editCustomer(customer) {
    setEditingId(customer.id);
    setForm({
      customerCode: customer.customer_code || "",
      name: customer.name || "",
      phone: customer.phone || "",
      email: customer.email || "",
      customerType: customer.customer_type || "Retail",
      taxRegistrationNumber: customer.tax_registration_number || "",
      address: customer.address || "",
      city: customer.city || "",
      country: customer.country || "",
      creditLimit: customer.credit_limit || "0",
      openingBalance: customer.opening_balance || "0",
      currentBalance: customer.balance || "0",
      loyaltyPoints: customer.loyalty_points || "0",
      discountPercentage: customer.discount_percentage || "0",
      status: customer.status || "active",
    });
  }

  async function deleteCustomer(customerId) {
    if (!window.confirm("Delete this customer?")) return;
    try {
      await apiRequest(`/customers/${customerId}`, { method: "DELETE" });
      setMessage("Customer deleted.");
      await loadCustomers(page);
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  return (
    <div className="content">
      <section className="panel">
        <p className="eyebrow">Customer Master</p>
        <h2>{editingId ? "Edit customer" : "Create customer"}</h2>
        <form className="master-form" onSubmit={handleSubmit}>
          <label>Customer code *<input value={form.customerCode} onChange={(event) => update("customerCode", event.target.value)} /></label>
          <label>Customer name *<input value={form.name} onChange={(event) => update("name", event.target.value)} /></label>
          <label>Mobile number<input value={form.phone} onChange={(event) => update("phone", event.target.value)} /></label>
          <label>Email<input type="email" value={form.email} onChange={(event) => update("email", event.target.value)} /></label>
          <label>Customer type<select value={form.customerType} onChange={(event) => update("customerType", event.target.value)}><option>Retail</option><option>Wholesale</option><option>Credit</option></select></label>
          <label>Tax/VAT/TIN<input value={form.taxRegistrationNumber} onChange={(event) => update("taxRegistrationNumber", event.target.value)} /></label>
          <label>Address<input value={form.address} onChange={(event) => update("address", event.target.value)} /></label>
          <label>City<input value={form.city} onChange={(event) => update("city", event.target.value)} /></label>
          <label>Country<input value={form.country} onChange={(event) => update("country", event.target.value)} /></label>
          <label>Credit limit<input type="number" min="0" step="0.01" value={form.creditLimit} onChange={(event) => update("creditLimit", event.target.value)} /></label>
          <label>Opening balance<input type="number" step="0.01" value={form.openingBalance} onChange={(event) => update("openingBalance", event.target.value)} /></label>
          <label>Current balance<input type="number" step="0.01" value={form.currentBalance} onChange={(event) => update("currentBalance", event.target.value)} /></label>
          <label>Loyalty points<input type="number" min="0" value={form.loyaltyPoints} onChange={(event) => update("loyaltyPoints", event.target.value)} /></label>
          <label>Discount %<input type="number" min="0" max="100" step="0.01" value={form.discountPercentage} onChange={(event) => update("discountPercentage", event.target.value)} /></label>
          <label>Status<select value={form.status} onChange={(event) => update("status", event.target.value)}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
          {error && <p className="error-text">{error}</p>}
          {message && <p className="status-pill">{message}</p>}
          <div className="button-row">
            <button type="submit">{editingId ? "Update customer" : "Save customer"}</button>
            {editingId && <button type="button" className="secondary-button" onClick={() => { setEditingId(null); setForm(initialForm); }}>Cancel edit</button>}
          </div>
        </form>
      </section>

      <section className="panel">
        <p className="eyebrow">Customers</p>
        <h2>Customer list</h2>
        <div className="list-toolbar">
          <input placeholder="Search code, name, mobile, email" value={search} onChange={(event) => setSearch(event.target.value)} />
          <select value={type} onChange={(event) => setType(event.target.value)}><option value="">All types</option><option value="Retail">Retail</option><option value="Wholesale">Wholesale</option><option value="Credit">Credit</option></select>
          <button type="button" onClick={() => loadCustomers(1)}>Search</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Code</th><th>Name</th><th>Type</th><th>Contact</th><th>Credit</th><th>Balance</th><th>Loyalty</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <td>{customer.customer_code}</td>
                  <td>{customer.name}</td>
                  <td>{customer.customer_type}</td>
                  <td>{customer.phone || customer.email || "-"}</td>
                  <td>{Number(customer.credit_limit).toFixed(2)}</td>
                  <td>{Number(customer.balance).toFixed(2)}</td>
                  <td>{customer.loyalty_points}</td>
                  <td>{customer.status}</td>
                  <td><button className="secondary-button" onClick={() => editCustomer(customer)}>Edit</button> <button className="danger-button" onClick={() => deleteCustomer(customer.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination-row"><button className="secondary-button" disabled={page <= 1} onClick={() => loadCustomers(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button className="secondary-button" disabled={page >= pages} onClick={() => loadCustomers(page + 1)}>Next</button></div>
      </section>
    </div>
  );
}
