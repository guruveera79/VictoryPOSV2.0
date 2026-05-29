import { NavLink } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../state/AuthContext.jsx";

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const [theme, setTheme] = useState(() => localStorage.getItem("victorypos_theme") || "light");

  useEffect(() => {
    localStorage.setItem("victorypos_theme", theme);
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <p className="eyebrow">VictoryPOS</p>
          <h1>Business OS</h1>
          <p className="muted">
            Multi-company POS, invoices, inventory, CRM, reports, and payments for SMEs.
          </p>
        </div>

        <nav className="nav-links">
          <NavLink to="/">Dashboard</NavLink>
          {["owner", "admin"].includes(user?.role) && <NavLink to="/companies">Companies</NavLink>}
          <NavLink to="/branches">Branches</NavLink>
          <NavLink to="/pos">POS</NavLink>
          <NavLink to="/invoices">Invoices</NavLink>
          <NavLink to="/customers">CRM</NavLink>
          <NavLink to="/items">Items</NavLink>
          <NavLink to="/suppliers">Suppliers</NavLink>
          <NavLink to="/stock-operations">Stock Ops</NavLink>
          <NavLink to="/capabilities">Capabilities</NavLink>
          <NavLink to="/platform">Platform</NavLink>
          <NavLink to="/cloud">Cloud</NavLink>
          {["owner", "admin"].includes(user?.role) && <NavLink to="/users">Users</NavLink>}
        </nav>

        <div className="profile-card">
          <strong>{user?.name}</strong>
          <span>{user?.companyName}</span>
          <small>{user?.role} / {user?.currency}</small>
          <small>{user?.branchName || "All branches"}</small>
          <button className="secondary-button" onClick={logout}>
            Log out
          </button>
        </div>
      </aside>

      <main className="content">
        <header className="topbar">
          <div>
            <strong>{user?.companyName}</strong>
            <span>{user?.branchName || "All branches"} / {user?.role}</span>
          </div>
          <div className="topbar-actions">
            <span className="sync-badge">Online sync</span>
            <label className="theme-toggle">
              Theme
              <select value={theme} onChange={(event) => setTheme(event.target.value)}>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="retail">Retail</option>
                <option value="restaurant">Restaurant</option>
                <option value="corporate">Corporate</option>
              </select>
            </label>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
