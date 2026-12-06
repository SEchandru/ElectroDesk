import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest, getToken, setToken } from "../lib/api";

export interface UserInfo {
  id: number;
  email: string;
  full_name: string;
  role: string;
}

export interface UserSettings {
  theme: "dark" | "light";
  unit_system: "SI" | "Imperial";
  default_currency: string;
  llm_provider: string;
  llm_model: string;
  llm_api_key_configured: boolean;
  llm_api_key_masked: string;
  mouser_configured: boolean;
  mouser_masked: string;
  digikey_configured: boolean;
  preferred_distributors: string[];
}

interface AuthContextValue {
  user: UserInfo | null;
  settings: UserSettings | null;
  loading: boolean;
  theme: "dark" | "light";
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, fullName: string, password: string) => Promise<void>;
  logout: () => void;
  refreshSettings: () => Promise<void>;
  setThemeLocal: (t: "dark" | "light") => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const FALLBACK_USER: UserInfo = {
  id: 1,
  email: "workspace@electrodesk.local",
  full_name: "Engineering Workspace",
  role: "engineer",
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserInfo | null>(FALLBACK_USER);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">(
    () => (localStorage.getItem("electrodesk_theme") as "dark" | "light") || "dark"
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("electrodesk_theme", theme);
  }, [theme]);

  const refreshSettings = async () => {
    try {
      const s = await apiRequest<UserSettings>("/api/settings");
      setSettings(s);
      if (s.theme === "dark" || s.theme === "light") {
        setTheme(s.theme);
      }
    } catch {
      // ignore if backend temporarily unreachable
    }
  };

  useEffect(() => {
    const init = async () => {
      try {
        const me = await apiRequest<UserInfo>("/api/auth/me");
        setUser(me);
        await refreshSettings();
      } catch {
        if (getToken()) {
          setToken(null);
        }
        setUser(FALLBACK_USER);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ access_token: string; user: UserInfo }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setToken(res.access_token);
    setUser(res.user);
    await refreshSettings();
  };

  const register = async (email: string, fullName: string, password: string) => {
    const res = await apiRequest<{ access_token: string; user: UserInfo }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, full_name: fullName, password }),
    });
    setToken(res.access_token);
    setUser(res.user);
    await refreshSettings();
  };

  const logout = () => {
    setToken(null);
    apiRequest<UserInfo>("/api/auth/me")
      .then((me) => setUser(me))
      .catch(() => setUser(FALLBACK_USER));
    refreshSettings();
  };

  const setThemeLocal = (t: "dark" | "light") => {
    setTheme(t);
    apiRequest("/api/settings", {
      method: "PUT",
      body: JSON.stringify({ theme: t }),
    }).catch(() => {});
  };

  return (
    <AuthContext.Provider
      value={{ user, settings, loading, theme, login, register, logout, refreshSettings, setThemeLocal }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
