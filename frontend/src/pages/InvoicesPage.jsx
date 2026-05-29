import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";

const emptyLine = {
  itemId: "",
  quantity: 1,
};

export default function InvoicesPage() {
  const [inventory, setInventory] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    customerName: "",
    customerEmail: "",
    status: "issued",
    currency: "AED",
    taxRate: "5",
    paymentMethod: "",
    items: [{ ...emptyLine }],
  });

  async function loadData() {
    try {
      const [itemsData, invoicesData] = await Promise.all([
        apiRequest("/items"),
        apiRequest("/invoices"),
      ]);
      setInventory(Array.isArray(itemsData) ? itemsData : itemsData.data || []);
      setInvoices(invoicesData);
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const estimatedTotal = useMemo(() => {
    return form.items.reduce((sum, line) => {
      const selected = inventory.find((item) => String(item.id) === String(line.itemId));
      if (!selected) {
        return sum;
      }

      return sum + Number(selected.price) * Number(line.quantity || 0);
    }, 0);
  }, [form.items, inventory]);

  const selectedLines = useMemo(() => {
    return form.items.map((line, index) => {
      const item = inventory.find((entry) => String(entry.id) === String(line.itemId));
      const quantity = Number(line.quantity || 0);
      const unitPrice = Number(item?.price || 0);

      return {
        index,
        item,
        quantity,
        unitPrice,
        lineTotal: quantity * unitPrice,
      };
    });
  }, [form.items, inventory]);

  function updateLine(index, field, value) {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      ),
    }));
  }

  function addLine() {
    setForm((current) => ({
      ...current,
      items: [...current.items, { ...emptyLine }],
    }));
  }

  function removeLine(index) {
    setForm((current) => ({
      ...current,
      items:
        current.items.length === 1
          ? [{ ...emptyLine }]
          : current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await apiRequest("/invoices", {
        method: "POST",
        body: JSON.stringify({
          customerName: form.customerName,
          customerEmail: form.customerEmail,
          status: form.status,
          currency: form.currency,
          taxRate: Number(form.taxRate || 0),
          paymentMethod: form.paymentMethod || undefined,
          items: form.items.map((item) => ({
            itemId: Number(item.itemId),
            quantity: Number(item.quantity),
          })),
        }),
      });

      setForm({
        customerName: "",
        customerEmail: "",
        status: "issued",
        currency: "AED",
        taxRate: "5",
        paymentMethod: "",
        items: [{ ...emptyLine }],
      });
      await loadData();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-grid">
      <section className="panel">
        <p className="eyebrow">Billing</p>
        <h2>Create invoice</h2>
        <form className="form-card" onSubmit={handleSubmit}>
          <label>
            Customer name
            <input
              value={form.customerName}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  customerName: event.target.value,
                }))
              }
            />
          </label>

          <label>
            Customer email
            <input
              type="email"
              value={form.customerEmail}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  customerEmail: event.target.value,
                }))
              }
            />
          </label>

          <label>
            Status
            <select
              value={form.status}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  status: event.target.value,
                }))
              }
            >
              <option value="draft">Draft</option>
              <option value="issued">Issued</option>
              <option value="paid">Paid</option>
            </select>
          </label>

          <label>
            Currency
            <select
              value={form.currency}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  currency: event.target.value,
                }))
              }
            >
              {["AED", "SAR", "ETB", "USD", "EUR", "INR"].map((currency) => (
                <option key={currency} value={currency}>{currency}</option>
              ))}
            </select>
          </label>

          <label>
            Tax rate
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.taxRate}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  taxRate: event.target.value,
                }))
              }
            />
          </label>

          <label>
            Payment method
            <select
              value={form.paymentMethod}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  paymentMethod: event.target.value,
                }))
              }
            >
              <option value="">Record later</option>
              <option value="cash">Cash</option>
              <option value="card">Tokenized card</option>
              <option value="wallet">Wallet</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="mobile_money">Mobile money</option>
            </select>
          </label>

          <div className="line-items">
            {form.items.map((line, index) => (
              <div className="line-item-card" key={index}>
                <label>
                  Item
                  <select
                    value={line.itemId}
                    onChange={(event) => updateLine(index, "itemId", event.target.value)}
                  >
                    <option value="">Select item</option>
                    {inventory.map((item) => (
                      <option key={item.id} value={item.id}>
                          {item.name} ({item.sku}) - {item.currency} {Number(item.price).toFixed(2)}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Quantity
                  <input
                    type="number"
                    min="1"
                    value={line.quantity}
                    onChange={(event) => updateLine(index, "quantity", event.target.value)}
                  />
                </label>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => removeLine(index)}
                >
                  Remove line
                </button>
              </div>
            ))}
          </div>

          <button type="button" className="secondary-button" onClick={addLine}>
            Add line item
          </button>

          <div className="invoice-lines-preview">
            <div>
              <p className="eyebrow">Selected Items</p>
              <h3>Invoice line details</h3>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>SKU / GTIN</th>
                    <th>Category</th>
                    <th>Stock</th>
                    <th>Qty</th>
                    <th>Unit</th>
                    <th>Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedLines.map((line) => (
                    <tr key={line.index}>
                      <td>{line.item?.name || "Select item"}</td>
                      <td>
                        {line.item ? (
                          <>
                            <strong>{line.item.sku}</strong>
                            <br />
                            <span className="muted">{line.item.gtin || "No GTIN"}</span>
                          </>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td>{line.item?.category || "-"}</td>
                      <td>{line.item ? `${line.item.stock_quantity} available` : "-"}</td>
                      <td>{line.quantity || "-"}</td>
                      <td>{line.item ? `${line.item.currency} ${line.unitPrice.toFixed(2)}` : "-"}</td>
                      <td>{line.item ? `${line.item.currency} ${line.lineTotal.toFixed(2)}` : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="muted">
            Estimated total: {form.currency} {(estimatedTotal * (1 + Number(form.taxRate || 0) / 100)).toFixed(2)}
          </p>
          {error && <p className="error-text">{error}</p>}

          <button type="submit" disabled={submitting}>
            {submitting ? "Saving invoice..." : "Create invoice"}
          </button>
        </form>
      </section>

      <section className="panel">
        <p className="eyebrow">Invoices</p>
        <h2>Recent bills</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Status</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td>{invoice.invoice_number}</td>
                  <td>{invoice.customer_name}</td>
                  <td>{invoice.status}</td>
                  <td>{invoice.currency} {Number(invoice.total_amount).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
