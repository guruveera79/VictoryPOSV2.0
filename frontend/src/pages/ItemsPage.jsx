import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";
import { useAuth } from "../state/AuthContext.jsx";

const initialForm = {
  itemCode: "",
  barcode: "",
  name: "",
  category: "general",
  brand: "",
  unit: "pcs",
  purchasePrice: "",
  sellingPrice: "",
  wholesalePrice: "",
  taxRate: "0",
  discountAllowed: true,
  reorderLevel: "5",
  openingStock: "0",
  currentStock: "0",
  batchNumber: "",
  expiryDate: "",
  defaultSupplierId: "",
  imageUrl: "",
  status: "active",
};

export default function ItemsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const canManageItems = ["owner", "admin", "manager"].includes(user?.role);
  const pageSize = 10;

  async function loadItems(nextPage = page) {
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(pageSize),
      });
      if (search) params.set("search", search);
      if (status) params.set("status", status);
      const data = await apiRequest(`/items?${params.toString()}`);
      setItems(Array.isArray(data) ? data : data.data);
      setTotal(Array.isArray(data) ? data.length : data.total);
      setPage(nextPage);
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  async function loadSuppliers() {
    try {
      const data = await apiRequest("/suppliers?status=active&limit=100");
      setSuppliers(data.data || []);
    } catch {
      setSuppliers([]);
    }
  }

  useEffect(() => {
    loadItems(1);
    loadSuppliers();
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
        purchasePrice: Number(form.purchasePrice || 0),
        sellingPrice: Number(form.sellingPrice || 0),
        wholesalePrice: Number(form.wholesalePrice || 0),
        taxRate: Number(form.taxRate || 0),
        reorderLevel: Number(form.reorderLevel || 0),
        openingStock: Number(form.openingStock || 0),
        currentStock: Number(form.currentStock || 0),
        defaultSupplierId: form.defaultSupplierId || null,
      };
      await apiRequest(editingId ? `/items/${editingId}` : "/items", {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      setMessage(editingId ? "Item updated." : "Item created.");
      setEditingId(null);
      setForm(initialForm);
      await loadItems(1);
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  function editItem(item) {
    setEditingId(item.id);
    setForm({
      itemCode: item.item_code || item.sku || "",
      barcode: item.barcode || item.gtin || "",
      name: item.name || "",
      category: item.category || "general",
      brand: item.brand || "",
      unit: item.unit || "pcs",
      purchasePrice: item.purchase_price || "",
      sellingPrice: item.price || "",
      wholesalePrice: item.wholesale_price || "",
      taxRate: item.tax_rate || "0",
      discountAllowed: Boolean(item.discount_allowed),
      reorderLevel: item.reorder_level || "0",
      openingStock: item.opening_stock || "0",
      currentStock: item.stock_quantity || "0",
      batchNumber: item.batch_number || "",
      expiryDate: item.expiry_date?.slice(0, 10) || "",
      defaultSupplierId: item.default_supplier_id || "",
      imageUrl: item.image_url || "",
      status: item.status || "active",
    });
  }

  async function deleteItem(itemId) {
    if (!window.confirm("Delete this item? It will be hidden from active lists.")) return;
    try {
      await apiRequest(`/items/${itemId}`, { method: "DELETE" });
      setMessage("Item deleted.");
      await loadItems(page);
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  return (
    <div className="content">
      {canManageItems && (
        <section className="panel">
          <p className="eyebrow">Item Master</p>
          <h2>{editingId ? "Edit item" : "Add item"}</h2>
          <form className="master-form" onSubmit={handleSubmit}>
            <label>Item code / SKU *<input value={form.itemCode} onChange={(event) => update("itemCode", event.target.value)} /></label>
            <label>Barcode<input value={form.barcode} onChange={(event) => update("barcode", event.target.value)} /></label>
            <label>Item name *<input value={form.name} onChange={(event) => update("name", event.target.value)} /></label>
            <label>Category *<input value={form.category} onChange={(event) => update("category", event.target.value)} /></label>
            <label>Brand<input value={form.brand} onChange={(event) => update("brand", event.target.value)} /></label>
            <label>Unit *<input value={form.unit} onChange={(event) => update("unit", event.target.value)} /></label>
            <label>Purchase price<input type="number" min="0" step="0.01" value={form.purchasePrice} onChange={(event) => update("purchasePrice", event.target.value)} /></label>
            <label>Selling price *<input type="number" min="0" step="0.01" value={form.sellingPrice} onChange={(event) => update("sellingPrice", event.target.value)} /></label>
            <label>Wholesale price<input type="number" min="0" step="0.01" value={form.wholesalePrice} onChange={(event) => update("wholesalePrice", event.target.value)} /></label>
            <label>Tax/VAT %<input type="number" min="0" step="0.01" value={form.taxRate} onChange={(event) => update("taxRate", event.target.value)} /></label>
            <label>Reorder level<input type="number" min="0" value={form.reorderLevel} onChange={(event) => update("reorderLevel", event.target.value)} /></label>
            <label>Opening stock<input type="number" min="0" value={form.openingStock} onChange={(event) => update("openingStock", event.target.value)} /></label>
            <label>Current stock<input type="number" min="0" value={form.currentStock} onChange={(event) => update("currentStock", event.target.value)} /></label>
            <label>Batch number<input value={form.batchNumber} onChange={(event) => update("batchNumber", event.target.value)} /></label>
            <label>Expiry date<input type="date" value={form.expiryDate} onChange={(event) => update("expiryDate", event.target.value)} /></label>
            <label>Default supplier<select value={form.defaultSupplierId} onChange={(event) => update("defaultSupplierId", event.target.value)}><option value="">None</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
            <label>Image URL<input value={form.imageUrl} onChange={(event) => update("imageUrl", event.target.value)} /></label>
            <label>Status<select value={form.status} onChange={(event) => update("status", event.target.value)}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
            <label className="checkbox-row"><input type="checkbox" checked={form.discountAllowed} onChange={(event) => update("discountAllowed", event.target.checked)} /> Discount allowed</label>
            {form.imageUrl && <img className="item-preview" src={form.imageUrl} alt="Item preview" />}
            {error && <p className="error-text">{error}</p>}
            {message && <p className="status-pill">{message}</p>}
            <div className="button-row">
              <button type="submit">{editingId ? "Update item" : "Save item"}</button>
              {editingId && <button type="button" className="secondary-button" onClick={() => { setEditingId(null); setForm(initialForm); }}>Cancel edit</button>}
            </div>
          </form>
        </section>
      )}

      <section className="panel">
        <p className="eyebrow">Inventory</p>
        <h2>Item list</h2>
        <div className="list-toolbar">
          <input placeholder="Search item, code, barcode" value={search} onChange={(event) => setSearch(event.target.value)} />
          <select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All status</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
          <button type="button" onClick={() => loadItems(1)}>Search</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th><th>Name</th><th>Barcode</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th>{canManageItems && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.item_code || item.sku}</td>
                  <td>{item.name}<br /><span className="muted">{item.brand || "-"}</span></td>
                  <td>{item.barcode || item.gtin || "-"}</td>
                  <td>{item.category}</td>
                  <td>{item.currency} {Number(item.price).toFixed(2)}</td>
                  <td>{item.stock_quantity} / {item.reorder_level}</td>
                  <td>{item.status}</td>
                  {canManageItems && <td><button className="secondary-button" onClick={() => editItem(item)}>Edit</button> <button className="danger-button" onClick={() => deleteItem(item.id)}>Delete</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination-row">
          <button className="secondary-button" disabled={page <= 1} onClick={() => loadItems(page - 1)}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button className="secondary-button" disabled={page >= pages} onClick={() => loadItems(page + 1)}>Next</button>
        </div>
      </section>
    </div>
  );
}
