import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import { useAuth } from "../state/AuthContext.jsx";

const paymentMethods = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "wallet", label: "Wallet" },
  { value: "mobile_money", label: "Mobile money" },
  { value: "bank_transfer", label: "Bank transfer" },
];

export default function PosPage() {
  const { user } = useAuth();
  const [setup, setSetup] = useState({ locations: [], registers: [], openShift: null, recentReceipts: [] });
  const [items, setItems] = useState([]);
  const [selectedLocationId, setSelectedLocationId] = useState("");
  const [selectedRegisterId, setSelectedRegisterId] = useState("");
  const [openingFloat, setOpeningFloat] = useState("0");
  const [closingCash, setClosingCash] = useState("0");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState("Walk-in Customer");
  const [currency, setCurrency] = useState(user?.currency || "AED");
  const [taxRate, setTaxRate] = useState("5");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [tenderedAmount, setTenderedAmount] = useState("");
  const [saleMode, setSaleMode] = useState("retail");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const searchRef = useRef(null);

  async function loadPosData() {
    const [setupData, itemData] = await Promise.all([
      apiRequest("/pos/setup"),
      apiRequest("/items"),
    ]);

    setSetup(setupData);
    setItems(Array.isArray(itemData) ? itemData : itemData.data || []);
    setSelectedLocationId((current) => current || setupData.openShift?.location_id || setupData.locations[0]?.id || "");
    setSelectedRegisterId((current) => current || setupData.openShift?.register_id || setupData.registers[0]?.id || "");
  }

  useEffect(() => {
    loadPosData().catch((loadError) => setError(loadError.message));
  }, []);

  useEffect(() => {
    function handleShortcuts(event) {
      if (event.key === "F2") {
        event.preventDefault();
        searchRef.current?.focus();
      }

      if (event.key === "F6") {
        event.preventDefault();
        setDiscountAmount("5");
      }

      if (event.key === "F9") {
        event.preventDefault();
        setPaymentMethod("cash");
      }

      if (event.key === "F10") {
        event.preventDefault();
        setPaymentMethod("card");
      }

      if (event.ctrlKey && event.key === "Enter") {
        event.preventDefault();
        checkout();
      }
    }

    window.addEventListener("keydown", handleShortcuts);
    return () => window.removeEventListener("keydown", handleShortcuts);
  }, [cart, setup.openShift, taxRate, discountAmount, paymentMethod]);

  const activeRegisters = useMemo(() => {
    return setup.registers.filter((register) => String(register.location_id) === String(selectedLocationId));
  }, [setup.registers, selectedLocationId]);

  useEffect(() => {
    if (!activeRegisters.length) {
      setSelectedRegisterId("");
      return;
    }

    const registerStillAvailable = activeRegisters.some(
      (register) => String(register.id) === String(selectedRegisterId)
    );

    if (!registerStillAvailable) {
      setSelectedRegisterId(activeRegisters[0].id);
    }
  }, [activeRegisters, selectedRegisterId]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const visibleItems = normalizedQuery
      ? items.filter((item) =>
          [item.name, item.sku, item.gtin, item.category]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(normalizedQuery))
        )
      : items;

    return visibleItems.slice(0, 18);
  }, [items, query]);

  const totals = useMemo(() => {
    const subtotal = cart.reduce((sum, line) => sum + Number(line.price) * Number(line.quantity), 0);
    const discount = Number(discountAmount || 0);
    const taxable = Math.max(subtotal - discount, 0);
    const tax = taxable * (Number(taxRate || 0) / 100);

    return {
      subtotal,
      discount,
      tax,
      total: taxable + tax,
    };
  }, [cart, discountAmount, taxRate]);

  function addToCart(item) {
    setCart((current) => {
      const existing = current.find((line) => line.itemId === item.id);
      if (existing) {
        return current.map((line) =>
          line.itemId === item.id ? { ...line, quantity: line.quantity + 1 } : line
        );
      }

      return [
        ...current,
        {
          itemId: item.id,
          name: item.name,
          sku: item.sku,
          price: Number(item.price),
          currency: item.currency,
          quantity: 1,
        },
      ];
    });
    setCurrency(item.currency || currency);
  }

  function updateQuantity(itemId, quantity) {
    const nextQuantity = Number(quantity);
    setCart((current) =>
      current
        .map((line) =>
          line.itemId === itemId ? { ...line, quantity: Math.max(nextQuantity || 1, 1) } : line
        )
        .filter((line) => line.quantity > 0)
    );
  }

  function removeFromCart(itemId) {
    setCart((current) => current.filter((line) => line.itemId !== itemId));
  }

  function applyQuickCash(amount) {
    setPaymentMethod("cash");
    setTenderedAmount(String(amount.toFixed(2)));
  }

  async function openShift() {
    setError("");

    try {
      await apiRequest("/pos/shifts/open", {
        method: "POST",
        body: JSON.stringify({
          locationId: Number(selectedLocationId),
          registerId: Number(selectedRegisterId),
          openingFloat: Number(openingFloat || 0),
        }),
      });
      await loadPosData();
    } catch (shiftError) {
      setError(shiftError.message);
    }
  }

  async function closeShift() {
    setError("");

    try {
      await apiRequest(`/pos/shifts/${setup.openShift.id}/close`, {
        method: "POST",
        body: JSON.stringify({
          closingCash: Number(closingCash || 0),
        }),
      });
      setCart([]);
      await loadPosData();
    } catch (shiftError) {
      setError(shiftError.message);
    }
  }

  async function checkout(event) {
    event?.preventDefault();
    setError("");
    setReceipt(null);
    setSubmitting(true);

    try {
      if (!setup.openShift) {
        throw new Error("Open a cashier shift before checkout.");
      }

      if (cart.length === 0) {
        throw new Error("Add at least one item to the cart.");
      }

      const idempotencyKey =
        globalThis.crypto?.randomUUID?.() ||
        `pos-${Date.now()}-${Math.random().toString(16).slice(2)}`;

      const result = await apiRequest("/pos/checkout", {
        method: "POST",
        body: JSON.stringify({
          shiftId: setup.openShift.id,
          locationId: Number(setup.openShift.location_id),
          registerId: Number(setup.openShift.register_id),
          customerName,
          currency,
          taxRate: Number(taxRate || 0),
          discountAmount: Number(discountAmount || 0),
          paymentMethod,
          idempotencyKey,
          items: cart.map((line) => ({
            itemId: line.itemId,
            quantity: line.quantity,
          })),
        }),
      });

      setReceipt(result);
      setCart([]);
      setDiscountAmount("0");
      await loadPosData();
    } catch (checkoutError) {
      setError(checkoutError.message);
    } finally {
      setSubmitting(false);
    }
  }

  const hasOpenShift = Boolean(setup.openShift);

  return (
    <div className="pos-workspace">
      <section className="pos-toolbar">
        <div>
          <p className="eyebrow">Cashier POS</p>
          <h2>Sales register</h2>
          <p className="muted">
            {hasOpenShift
              ? `${setup.openShift.location_name} / ${setup.openShift.register_name}`
              : "Select a branch and register to open a shift."}
          </p>
        </div>

        <div className="shift-controls">
          {!hasOpenShift ? (
            <>
              <label>
                Branch
                <select value={selectedLocationId} onChange={(event) => setSelectedLocationId(event.target.value)}>
                  {setup.locations.map((location) => (
                    <option key={location.id} value={location.id}>{location.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Register
                <select value={selectedRegisterId} onChange={(event) => setSelectedRegisterId(event.target.value)}>
                  {activeRegisters.map((register) => (
                    <option key={register.id} value={register.id}>{register.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Opening cash
                <input type="number" min="0" step="0.01" value={openingFloat} onChange={(event) => setOpeningFloat(event.target.value)} />
              </label>
              <button type="button" onClick={openShift}>Open shift</button>
            </>
          ) : (
            <>
              <label>
                Closing cash
                <input type="number" min="0" step="0.01" value={closingCash} onChange={(event) => setClosingCash(event.target.value)} />
              </label>
              <button type="button" className="secondary-button" onClick={closeShift}>Close shift</button>
            </>
          )}
        </div>
      </section>

      {error && <p className="error-text">{error}</p>}

      <section className="pos-mode-bar">
        {[
          ["retail", "Retail", "Product grid and quick checkout"],
          ["restaurant", "Restaurant", "Tables, modifiers, kitchen flow"],
          ["supermarket", "Supermarket", "Scanner-first bulk billing"],
        ].map(([mode, label, detail]) => (
          <button
            type="button"
            key={mode}
            className={saleMode === mode ? "mode-button active" : "mode-button"}
            onClick={() => setSaleMode(mode)}
          >
            <strong>{label}</strong>
            <span>{detail}</span>
          </button>
        ))}
      </section>

      <section className="pos-grid">
        <div className="panel product-browser">
          <div className="scanner-strip">
            <label>
              Barcode, SKU, or product search
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Scan or type to search"
                autoFocus
              />
            </label>
            <div className="shortcut-row">
              <span>F2 Search</span>
              <span>F6 Discount</span>
              <span>F9 Cash</span>
              <span>Ctrl+Enter Pay</span>
            </div>
          </div>

          {saleMode === "restaurant" && (
            <div className="workflow-strip">
              {["Floor", "Table", "Order", "Kitchen", "Payment"].map((step) => (
                <span key={step}>{step}</span>
              ))}
            </div>
          )}

          <div className="product-grid">
            {filteredItems.map((item) => (
              <button type="button" className="product-tile" key={item.id} onClick={() => addToCart(item)}>
                <strong>{item.name}</strong>
                <span>{item.sku}</span>
                <small>{item.currency} {Number(item.price).toFixed(2)} / Stock {item.stock_quantity}</small>
              </button>
            ))}
          </div>
        </div>

        <form className="panel cart-panel" onSubmit={checkout}>
          <div className="customer-display">
            <p className="eyebrow">Current Sale</p>
            <h2>{currency} {totals.total.toFixed(2)}</h2>
            <span>{cart.length} items / {customerName}</span>
          </div>

          <label>
            Customer
            <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} />
          </label>

          <div className="cart-lines">
            {cart.map((line) => (
              <div className="cart-line" key={line.itemId}>
                <div>
                  <strong>{line.name}</strong>
                  <span>{line.sku}</span>
                </div>
                <input type="number" min="1" value={line.quantity} onChange={(event) => updateQuantity(line.itemId, event.target.value)} />
                <button type="button" className="danger-button" onClick={() => removeFromCart(line.itemId)}>Remove</button>
              </div>
            ))}
          </div>

          <div className="checkout-settings">
            <label>
              Tax %
              <input type="number" min="0" step="0.01" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} />
            </label>
            <label>
              Discount
              <input type="number" min="0" step="0.01" value={discountAmount} onChange={(event) => setDiscountAmount(event.target.value)} />
            </label>
            <label>
              Payment
              <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                {paymentMethods.map((method) => (
                  <option key={method.value} value={method.value}>{method.label}</option>
                ))}
              </select>
            </label>
            <label>
              Tendered
              <input type="number" min="0" step="0.01" value={tenderedAmount} onChange={(event) => setTenderedAmount(event.target.value)} />
            </label>
          </div>

          <div className="quick-actions">
            {[5, 10, 15].map((discount) => (
              <button type="button" key={discount} className="secondary-button" onClick={() => setDiscountAmount(String(discount))}>
                Discount {discount}
              </button>
            ))}
            {[totals.total, Math.ceil(totals.total / 50) * 50, Math.ceil(totals.total / 100) * 100]
              .filter((amount, index, list) => amount > 0 && list.indexOf(amount) === index)
              .map((amount) => (
                <button type="button" key={amount} className="secondary-button" onClick={() => applyQuickCash(amount)}>
                  Cash {currency} {amount.toFixed(0)}
                </button>
              ))}
          </div>

          <div className="totals-list">
            <span>Subtotal <strong>{currency} {totals.subtotal.toFixed(2)}</strong></span>
            <span>Discount <strong>{currency} {totals.discount.toFixed(2)}</strong></span>
            <span>Tax <strong>{currency} {totals.tax.toFixed(2)}</strong></span>
            <span>Change <strong>{currency} {Math.max(Number(tenderedAmount || 0) - totals.total, 0).toFixed(2)}</strong></span>
          </div>

          {!hasOpenShift && <p className="error-text">Open a cashier shift before completing a sale.</p>}
          <button type="submit" disabled={submitting || !hasOpenShift}>
            {submitting ? "Completing sale..." : "Complete sale"}
          </button>

          {receipt && (
            <div className="receipt-success">
              <strong>{receipt.receipt_number}</strong>
              <span>{receipt.currency} {Number(receipt.total_amount).toFixed(2)}</span>
            </div>
          )}
        </form>
      </section>

      <section className="panel">
        <p className="eyebrow">Recent Receipts</p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Receipt</th>
                <th>Customer</th>
                <th>Payment</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {setup.recentReceipts.map((recent) => (
                <tr key={recent.id}>
                  <td>{recent.receipt_number}</td>
                  <td>{recent.customer_name}</td>
                  <td>{recent.payment_method}</td>
                  <td>{recent.currency} {Number(recent.total_amount).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
