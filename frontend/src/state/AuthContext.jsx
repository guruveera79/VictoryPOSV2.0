import { createContext, useContext, useEffect, useState } from "react";
import { apiRequest } from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("victorypos_token");
    if (!token) {
      setLoading(false);
      return;
    }

    apiRequest("/auth/me")
      .then((data) => setUser(data))
      .catch(() => {
        localStorage.removeItem("victorypos_token");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });

    localStorage.setItem("victorypos_token", data.token);
    setUser(data.user);
    return data.user;
  }

  async function switchCompany(companyId) {
    const data = await apiRequest(`/companies/${companyId}/switch`, {
      method: "POST",
    });

    localStorage.setItem("victorypos_token", data.token);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem("victorypos_token");
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, switchCompany, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
