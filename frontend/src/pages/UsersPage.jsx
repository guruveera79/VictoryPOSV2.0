import { useEffect, useState } from "react";
import { apiRequest } from "../api";

const initialForm = {
  name: "",
  email: "",
  password: "",
  role: "cashier",
  branchId: "",
};

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");

  async function loadUsers() {
    try {
      const [usersData, branchesData] = await Promise.all([
        apiRequest("/users"),
        apiRequest("/branches"),
      ]);
      setUsers(usersData);
      setBranches(branchesData);
      setForm((current) => ({
        ...current,
        branchId: current.branchId || branchesData[0]?.id || "",
      }));
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      await apiRequest("/users", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          branchId: form.branchId ? Number(form.branchId) : null,
        }),
      });
      setForm({ ...initialForm, branchId: branches[0]?.id || "" });
      await loadUsers();
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function handleDelete(userId) {
    try {
      await apiRequest(`/users/${userId}`, { method: "DELETE" });
      await loadUsers();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  return (
    <div className="page-grid">
      <section className="panel">
        <p className="eyebrow">User Management</p>
        <h2>Create user</h2>
        <form className="form-card" onSubmit={handleSubmit}>
          <label>
            Full name
            <input
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
            />
          </label>

          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm((current) => ({ ...current, email: event.target.value }))
              }
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  password: event.target.value,
                }))
              }
            />
          </label>

          <label>
            Role
            <select
              value={form.role}
              onChange={(event) =>
                setForm((current) => ({ ...current, role: event.target.value }))
              }
            >
              <option value="admin">Admin</option>
              <option value="owner">Owner</option>
              <option value="manager">Manager</option>
              <option value="cashier">Cashier</option>
              <option value="accountant">Accountant</option>
              <option value="support">Support</option>
            </select>
          </label>

          <label>
            Company branch
            <select
              value={form.branchId}
              onChange={(event) =>
                setForm((current) => ({ ...current, branchId: event.target.value }))
              }
            >
              <option value="">Company-wide access</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name} ({branch.country_code})
                </option>
              ))}
            </select>
          </label>

          {error && <p className="error-text">{error}</p>}
          <button type="submit">Create user</button>
        </form>
      </section>

      <section className="panel">
        <p className="eyebrow">Existing Users</p>
        <h2>Team access</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Branch</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email}</td>
                  <td>{user.role}</td>
                  <td>{user.branch_name || "Company-wide"}</td>
                  <td>
                    <button
                      className="danger-button"
                      onClick={() => handleDelete(user.id)}
                    >
                      Delete
                    </button>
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
