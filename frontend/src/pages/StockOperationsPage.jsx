import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { useAuth } from "../state/AuthContext.jsx";

const line = { itemId: "", quantity: 1, unitCost: "" };

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function monthStart() {
  const now = new Date();
  return isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
}

function formatNumber(value) {
  return Number(value || 0).toFixed(2);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export default function StockOperationsPage() {
  const { user } = useAuth();
  const [setup, setSetup] = useState({ locations: [], items: [], suppliers: [] });
  const [pendingOrders, setPendingOrders] = useState([]);
  const [purchaseRequests, setPurchaseRequests] = useState([]);
  const [stockCard, setStockCard] = useState(null);
  const [mode, setMode] = useState("pr");
  const [grnMode, setGrnMode] = useState("po");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    locationId: "",
    toLocationId: "",
    supplierId: "",
    purchaseRequestId: "",
    purchaseOrderId: "",
    reason: "",
    supplierReference: "",
    currency: user?.currency || "AED",
    taxRate: "0",
    autoApprove: false,
    fromDate: monthStart(),
    toDate: isoDate(new Date()),
    items: [{ ...line }],
  });

  async function loadData() {
    const [setupData, pendingData, requestData] = await Promise.all([
      apiRequest("/procurement/setup"),
      apiRequest("/procurement/purchase-orders/pending"),
      apiRequest("/procurement/purchase-requests"),
    ]);
    setSetup(setupData);
    setPendingOrders(pendingData);
    setPurchaseRequests(requestData);
    setForm((current) => ({
      ...current,
      locationId: current.locationId || setupData.locations[0]?.id || "",
      toLocationId: current.toLocationId || setupData.locations[1]?.id || setupData.locations[0]?.id || "",
      supplierId: current.supplierId || setupData.suppliers[0]?.id || "",
      purchaseRequestId: current.purchaseRequestId || requestData.find((entry) => entry.status === "approved")?.id || "",
      purchaseOrderId: current.purchaseOrderId || pendingData[0]?.id || "",
      items: current.items.map((entry) => ({
        ...entry,
        itemId: entry.itemId || setupData.items[0]?.id || "",
      })),
    }));
  }

  useEffect(() => {
    loadData().catch((loadError) => setError(loadError.message));
  }, []);

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateLine(index, field, value) {
    setForm((current) => ({
      ...current,
      items: current.items.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [field]: value } : entry
      ),
    }));
  }

  function addLine() {
    setForm((current) => ({
      ...current,
      items: [...current.items, { ...line, itemId: setup.items[0]?.id || "" }],
    }));
  }

  function removeLine(index) {
    setForm((current) => ({
      ...current,
      items: current.items.length === 1
        ? [{ ...line, itemId: setup.items[0]?.id || "" }]
        : current.items.filter((_, entryIndex) => entryIndex !== index),
    }));
  }

  function payloadItems() {
    return form.items
      .filter((entry) => entry.itemId && Number(entry.quantity || 0) !== 0)
      .map((entry) => ({
        itemId: Number(entry.itemId),
        quantity: Number(entry.quantity || 0),
        quantityDelta: Number(entry.quantity || 0),
        unitCost: Number(entry.unitCost || 0),
      }));
  }

  function setGridItems(items) {
    return items.length
      ? items.map((entry) => ({
          itemId: entry.itemId,
          quantity: entry.quantity,
          unitCost: entry.unitCost,
        }))
      : [{ ...line, itemId: setup.items[0]?.id || "" }];
  }

  async function loadRequestIntoPo(request) {
    setError("");
    const requestDetails = request.items ? request : await apiRequest(`/procurement/purchase-requests/${request.id || request}`);
    setMode("po");
    setForm((current) => ({
      ...current,
      purchaseRequestId: requestDetails.id,
      locationId: requestDetails.location_id || setup.locations.find((location) => location.name === requestDetails.branch_name)?.id || current.locationId,
      items: setGridItems(requestDetails.items || []),
    }));
  }

  async function selectPurchaseRequest(requestId) {
    setField("purchaseRequestId", requestId);
    if (!requestId) return;
    try {
      await loadRequestIntoPo(requestId);
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  async function loadOrderIntoGrn(orderId) {
    setError("");
    setField("purchaseOrderId", orderId);
    if (!orderId) return;
    try {
      const order = await apiRequest(`/procurement/purchase-orders/${orderId}`);
      setForm((current) => ({
        ...current,
        purchaseOrderId: order.id,
        locationId: order.location_id || current.locationId,
        supplierId: order.supplier_id || current.supplierId,
        items: setGridItems((order.items || []).filter((entry) => Number(entry.quantity) > 0)),
      }));
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  async function loadStockCard() {
    setError("");
    setMessage("");
    if (!form.items[0]?.itemId) {
      setError("Select an item to view stock card.");
      return;
    }

    const params = new URLSearchParams({
      itemId: form.items[0].itemId,
      locationId: form.locationId,
    });
    if (form.fromDate) params.set("fromDate", form.fromDate);
    if (form.toDate) params.set("toDate", form.toDate);

    try {
      const card = await apiRequest(`/procurement/stock-card?${params.toString()}`);
      setStockCard(card);
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  function stockCardExportRows() {
    if (!stockCard) return [];

    return [
      {
        date: stockCard.fromDate || "",
        reference: "Opening",
        particulars: "Balance brought forward",
        received: 0,
        issued: 0,
        balance: stockCard.openingBalance,
        costPrice: stockCard.item.purchase_price || 0,
        total: Number(stockCard.openingBalance || 0) * Number(stockCard.item.purchase_price || 0),
      },
      ...stockCardRows.map((movement) => ({
        date: new Date(movement.created_at).toLocaleDateString(),
        reference: movement.reference_number,
        particulars: movement.notes || movement.movement_type.replace("_", " "),
        received: movement.received_qty,
        issued: movement.issued_qty,
        balance: movement.balance_after,
        costPrice: movement.cost_price,
        total: movement.total_cost,
      })),
    ];
  }

  function stockCardFileName(extension) {
    const code = stockCard?.item?.item_code || stockCard?.item?.sku || "item";
    return `stock-card-${code}-${stockCard?.fromDate || "start"}-${stockCard?.toDate || "today"}.${extension}`;
  }

  function exportStockCardExcel() {
    if (!stockCard) return;

    const rows = stockCardExportRows();
    const tableRows = rows.map((row) => `
      <tr>
        <td>${escapeHtml(row.date)}</td>
        <td>${escapeHtml(row.reference)}</td>
        <td>${escapeHtml(row.particulars)}</td>
        <td>${formatNumber(row.received)}</td>
        <td>${formatNumber(row.issued)}</td>
        <td>${formatNumber(row.balance)}</td>
        <td>${formatNumber(row.costPrice)}</td>
        <td>${formatNumber(row.total)}</td>
      </tr>
    `).join("");

    const workbook = `
      <html>
        <head><meta charset="utf-8" /></head>
        <body>
          <h2>VictoryPOS Stock Card</h2>
          <p>${escapeHtml(stockCard.item.name)} / ${escapeHtml(stockCard.location.name)}</p>
          <p>${escapeHtml(stockCard.fromDate || "Start")} to ${escapeHtml(stockCard.toDate || "Today")}</p>
          <table border="1">
            <thead>
              <tr><th>Date</th><th>Reference</th><th>Particulars</th><th>Received Qty</th><th>Issued Qty</th><th>Balance Qty</th><th>Cost Price</th><th>Total</th></tr>
            </thead>
            <tbody>${tableRows}</tbody>
          </table>
        </body>
      </html>
    `;

    const blob = new Blob([workbook], { type: "application/vnd.ms-excel" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = stockCardFileName("xls");
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportStockCardPdf() {
    if (!stockCard) return;

    const rows = stockCardExportRows();
    const tableRows = rows.map((row) => `
      <tr>
        <td>${escapeHtml(row.date)}</td>
        <td>${escapeHtml(row.reference)}</td>
        <td>${escapeHtml(row.particulars)}</td>
        <td>${formatNumber(row.received)}</td>
        <td>${formatNumber(row.issued)}</td>
        <td>${formatNumber(row.balance)}</td>
        <td>${formatNumber(row.costPrice)}</td>
        <td>${formatNumber(row.total)}</td>
      </tr>
    `).join("");

    const printWindow = window.open("", "_blank", "width=1100,height=800");
    if (!printWindow) {
      setError("Allow popups to export the stock card PDF.");
      return;
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>${escapeHtml(stockCardFileName("pdf"))}</title>
          <style>
            body { font-family: Arial, sans-serif; color: #172033; margin: 24px; }
            h1, h2, p { margin: 0 0 8px; }
            .meta { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 18px; }
            .summary { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 14px 0; }
            .box { border: 1px solid #cbd5e1; padding: 8px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #cbd5e1; padding: 6px; text-align: left; }
            th { background: #f1f5f9; }
            td:nth-child(4), td:nth-child(5), td:nth-child(6), td:nth-child(7), td:nth-child(8) { text-align: right; }
          </style>
        </head>
        <body>
          <div class="meta">
            <div>
              <h1>VictoryPOS Stock Card</h1>
              <h2>${escapeHtml(stockCard.item.name)}</h2>
              <p>Code: ${escapeHtml(stockCard.item.item_code || stockCard.item.sku)} / Unit: ${escapeHtml(stockCard.item.unit || "-")}</p>
            </div>
            <div>
              <p><strong>Branch:</strong> ${escapeHtml(stockCard.location.name)}</p>
              <p><strong>Period:</strong> ${escapeHtml(stockCard.fromDate || "Start")} to ${escapeHtml(stockCard.toDate || "Today")}</p>
            </div>
          </div>
          <div class="summary">
            <div class="box">Opening<br><strong>${formatNumber(stockCard.openingBalance)}</strong></div>
            <div class="box">Received<br><strong>${formatNumber(stockCard.totals.received)}</strong></div>
            <div class="box">Issues<br><strong>${formatNumber(stockCard.totals.issued)}</strong></div>
            <div class="box">Balance<br><strong>${formatNumber(stockCard.closingBalance)}</strong></div>
            <div class="box">Value<br><strong>${formatNumber(stockCard.totals.costValue)}</strong></div>
          </div>
          <table>
            <thead>
              <tr><th>Date</th><th>Reference</th><th>Particulars</th><th>Received Qty</th><th>Issued Qty</th><th>Balance Qty</th><th>Cost Price</th><th>Total</th></tr>
            </thead>
            <tbody>${tableRows}</tbody>
          </table>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  async function approveRequest(requestId) {
    try {
      await apiRequest(`/procurement/purchase-requests/${requestId}/approve`, { method: "POST" });
      setMessage("Purchase request approved.");
      await loadData();
    } catch (approvalError) {
      setError(approvalError.message);
    }
  }

  async function approveOrder(orderId) {
    try {
      await apiRequest(`/procurement/purchase-orders/${orderId}/approve`, { method: "POST" });
      setMessage("Purchase order approved.");
      await loadData();
    } catch (approvalError) {
      setError(approvalError.message);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (mode === "stockCard") {
      await loadStockCard();
      return;
    }

    const base = { locationId: Number(form.locationId), items: payloadItems() };
    const endpoints = {
      pr: ["/procurement/purchase-requests", { ...base, reason: form.reason }],
      po: [
        "/procurement/purchase-orders",
        {
          ...base,
          supplierId: form.supplierId ? Number(form.supplierId) : null,
          purchaseRequestId: form.purchaseRequestId ? Number(form.purchaseRequestId) : null,
          currency: form.currency,
          taxRate: Number(form.taxRate || 0),
          autoApprove: Boolean(form.autoApprove),
        },
      ],
      grn: [
        "/procurement/grn",
        {
          locationId: Number(form.locationId),
          items: payloadItems(),
          purchaseOrderId: grnMode === "po" && form.purchaseOrderId ? Number(form.purchaseOrderId) : null,
          supplierReference: form.supplierReference,
        },
      ],
      transfer: [
        "/procurement/stock-transfers",
        {
          fromLocationId: Number(form.locationId),
          toLocationId: Number(form.toLocationId),
          notes: form.reason,
          items: payloadItems(),
        },
      ],
      adjustment: [
        "/procurement/stock-adjustments",
        {
          locationId: Number(form.locationId),
          reason: form.reason || "Manual stock adjustment",
          items: payloadItems(),
        },
      ],
    };

    try {
      const [path, body] = endpoints[mode];
      const result = await apiRequest(path, { method: "POST", body: JSON.stringify(body) });
      setMessage(`Saved ${result.order_number || result.request_number || result.grn_number || result.transfer_number || result.adjustment_number}`);
      await loadData();
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  const approvedRequests = purchaseRequests.filter((entry) => entry.status === "approved");
  const receivableOrders = pendingOrders.filter((order) => order.status !== "draft");
  const stockCardRows = stockCard?.movements || [];

  return (
    <div className="content">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">Stock Operations</p>
          <h2>Purchase, approval, GRN, and branch transfer</h2>
          <p className="muted">PR approval, PO generation, PO approval, GRN from PO/direct, and grid item entry.</p>
        </div>
        <div className="stats-grid">
          <div className="stat-card accent"><span>Pending POs</span><strong>{pendingOrders.length}</strong></div>
          <div className="stat-card"><span>Pending PRs</span><strong>{purchaseRequests.filter((entry) => entry.status === "pending").length}</strong></div>
        </div>
      </section>

      <section className="pos-mode-bar">
        {[["pr", "Purchase Request"], ["po", "Purchase Order"], ["grn", "GRN Entry"], ["transfer", "Branch Transfer"], ["adjustment", "Adjustment"], ["stockCard", "Stock Card"]].map(([value, label]) => (
          <button key={value} type="button" className={mode === value ? "mode-button active" : "mode-button"} onClick={() => setMode(value)}>
            <strong>{label}</strong><span>{value === "grn" ? "PO or direct receipt" : value === "stockCard" ? "Received / issues / balance" : "Grid entry"}</span>
          </button>
        ))}
      </section>

      <section className="page-grid">
        <form className="panel" onSubmit={submit}>
          <p className="eyebrow">Entry Grid</p>
          <h2>{mode.toUpperCase()}</h2>

          <div className="master-form">
            <label>Branch<select value={form.locationId} onChange={(event) => setField("locationId", event.target.value)}>{setup.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></label>

            {mode === "transfer" && <label>Destination branch<select value={form.toLocationId} onChange={(event) => setField("toLocationId", event.target.value)}>{setup.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></label>}

            {mode === "po" && (
              <>
                <label>From approved PR<select value={form.purchaseRequestId} onChange={(event) => selectPurchaseRequest(event.target.value)}><option value="">Manual PO</option>{approvedRequests.map((request) => <option key={request.id} value={request.id}>{request.request_number} / {request.branch_name}</option>)}</select></label>
                <label>Supplier<select value={form.supplierId} onChange={(event) => setField("supplierId", event.target.value)}><option value="">No supplier</option>{setup.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
                <label>Tax rate<input type="number" min="0" step="0.01" value={form.taxRate} onChange={(event) => setField("taxRate", event.target.value)} /></label>
                <label className="checkbox-row"><input type="checkbox" checked={form.autoApprove} onChange={(event) => setField("autoApprove", event.target.checked)} /> Approve PO immediately</label>
              </>
            )}

            {mode === "grn" && (
              <>
                <label>GRN option<select value={grnMode} onChange={(event) => setGrnMode(event.target.value)}><option value="po">From purchase order</option><option value="direct">Direct GRN</option></select></label>
                {grnMode === "po" && <label>Purchase order<select value={form.purchaseOrderId} onChange={(event) => loadOrderIntoGrn(event.target.value)}><option value="">Select PO</option>{receivableOrders.map((order) => <option key={order.id} value={order.id}>{order.order_number} / {order.branch_name}</option>)}</select></label>}
                <label>Supplier reference<input value={form.supplierReference} onChange={(event) => setField("supplierReference", event.target.value)} /></label>
              </>
            )}

            {(mode === "pr" || mode === "transfer" || mode === "adjustment") && <label>Reason / notes<input value={form.reason} onChange={(event) => setField("reason", event.target.value)} /></label>}

            {mode === "stockCard" && (
              <>
                <label>Item<select value={form.items[0]?.itemId || ""} onChange={(event) => updateLine(0, "itemId", event.target.value)}>{setup.items.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.sku})</option>)}</select></label>
                <label>From date<input type="date" value={form.fromDate} onChange={(event) => setField("fromDate", event.target.value)} /></label>
                <label>To date<input type="date" value={form.toDate} onChange={(event) => setField("toDate", event.target.value)} /></label>
              </>
            )}
          </div>

          {mode !== "stockCard" && <div className="table-wrap">
            <table className="entry-grid">
              <thead>
                <tr><th>Item</th><th>{mode === "adjustment" ? "Qty delta" : "Qty"}</th>{["pr", "po", "grn"].includes(mode) && <th>Unit cost</th>}<th>Action</th></tr>
              </thead>
              <tbody>
                {form.items.map((entry, index) => (
                  <tr key={index}>
                    <td><select value={entry.itemId} onChange={(event) => updateLine(index, "itemId", event.target.value)}>{setup.items.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.sku})</option>)}</select></td>
                    <td><input type="number" value={entry.quantity} onChange={(event) => updateLine(index, "quantity", event.target.value)} /></td>
                    {["pr", "po", "grn"].includes(mode) && <td><input type="number" min="0" step="0.01" value={entry.unitCost} onChange={(event) => updateLine(index, "unitCost", event.target.value)} /></td>}
                    <td><button type="button" className="danger-button" onClick={() => removeLine(index)}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}

          {mode === "stockCard" && stockCard && (
            <div className="stock-card-report">
              <div className="stock-card-header">
                <div>
                  <p className="eyebrow">Stock Card</p>
                  <h3>{stockCard.item.name}</h3>
                  <p className="muted">Code: {stockCard.item.item_code || stockCard.item.sku} / Unit: {stockCard.item.unit || "-"}</p>
                </div>
                <div>
                  <strong>{stockCard.location.name}</strong>
                  <p className="muted">{stockCard.fromDate || "Start"} to {stockCard.toDate || "Today"}</p>
                </div>
              </div>
              <div className="stats-grid">
                <div className="stat-card"><span>Opening</span><strong>{stockCard.openingBalance}</strong></div>
                <div className="stat-card accent"><span>Received</span><strong>{stockCard.totals.received}</strong></div>
                <div className="stat-card"><span>Issues</span><strong>{stockCard.totals.issued}</strong></div>
                <div className="stat-card"><span>Balance</span><strong>{stockCard.closingBalance}</strong></div>
                <div className="stat-card"><span>Cost Value</span><strong>{formatNumber(stockCard.totals.costValue)}</strong></div>
              </div>
              <div className="button-row">
                <button type="button" className="secondary-button" onClick={exportStockCardExcel}>Export Excel</button>
                <button type="button" className="secondary-button" onClick={exportStockCardPdf}>Export PDF</button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Date</th><th>Reference</th><th>Particulars</th><th>Received Qty</th><th>Issued Qty</th><th>Balance Qty</th><th>Cost Price</th><th>Total</th></tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{stockCard.fromDate || "-"}</td>
                      <td>Opening</td>
                      <td>Balance brought forward</td>
                      <td>0</td>
                      <td>0</td>
                      <td>{stockCard.openingBalance}</td>
                      <td>{formatNumber(stockCard.item.purchase_price)}</td>
                      <td>{formatNumber(Number(stockCard.openingBalance || 0) * Number(stockCard.item.purchase_price || 0))}</td>
                    </tr>
                    {stockCardRows.map((movement) => (
                      <tr key={movement.id}>
                        <td>{new Date(movement.created_at).toLocaleDateString()}</td>
                        <td>{movement.reference_number}</td>
                        <td>{movement.notes || movement.movement_type.replace("_", " ")}</td>
                        <td>{movement.received_qty}</td>
                        <td>{movement.issued_qty}</td>
                        <td>{movement.balance_after}</td>
                        <td>{formatNumber(movement.cost_price)}</td>
                        <td>{formatNumber(movement.total_cost)}</td>
                      </tr>
                    ))}
                    {!stockCardRows.length && <tr><td colSpan="8">No stock movement found for this item and branch.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="button-row">
            {mode !== "stockCard" && <button type="button" className="secondary-button" onClick={addLine}>Add item</button>}
            <button type="submit">{mode === "stockCard" ? "View Stock Card" : `Post ${mode.toUpperCase()}`}</button>
          </div>
          {error && <p className="error-text">{error}</p>}
          {message && <p className="status-pill">{message}</p>}
        </form>

        <section className="panel">
          <p className="eyebrow">Purchase Requests</p>
          <h2>Supervisor approval grid</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>PR</th><th>Branch</th><th>Status</th><th>Items</th><th>Actions</th></tr></thead>
              <tbody>
                {purchaseRequests.map((request) => (
                  <tr key={request.id}>
                    <td>{request.request_number}</td><td>{request.branch_name}</td><td>{request.status}</td><td>{request.items.length}</td>
                    <td>
                      {request.status === "pending" && <button className="secondary-button" onClick={() => approveRequest(request.id)}>Approve</button>}
                      {request.status === "approved" && <button className="secondary-button" onClick={() => loadRequestIntoPo(request)}>Create PO</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </section>

      <section className="panel">
        <p className="eyebrow">Purchase Orders</p>
        <h2>Pending / awaiting GRN</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>PO</th><th>Branch</th><th>Supplier</th><th>Status</th><th>Total</th><th>Actions</th></tr></thead>
            <tbody>
              {pendingOrders.map((order) => (
                <tr key={order.id}>
                  <td>{order.order_number}</td><td>{order.branch_name || "-"}</td><td>{order.supplier_name || "-"}</td><td>{order.status}</td><td>{order.currency} {Number(order.total_amount).toFixed(2)}</td>
                  <td>{order.status === "draft" && <button className="secondary-button" onClick={() => approveOrder(order.id)}>Approve PO</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
