"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import * as authApi from "@/lib/api/auth";
import { setSessionExpiredHandler } from "@/lib/api/client";
import type { LoginRequest, RegisterRequest, User } from "@/lib/api/types";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login: (request: LoginRequest) => Promise<void>;
  register: (request: RegisterRequest) => Promise<User>;
  logout: () => Promise<void>;
  /** True after an explicit logout, so guards go to plain /login without a `next` target. */
  loggedOut: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [loggedOut, setLoggedOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSessionExpiredHandler(() => {
      setUser(null);
      setStatus("anonymous");
    });
    authApi.restoreSession().then((restored) => {
      if (cancelled) return;
      setUser(restored);
      setStatus(restored ? "authenticated" : "anonymous");
    });
    return () => {
      cancelled = true;
      setSessionExpiredHandler(null);
    };
  }, []);

  const login = useCallback(async (request: LoginRequest) => {
    const current = await authApi.login(request);
    setUser(current);
    setLoggedOut(false);
    setStatus("authenticated");
  }, []);

  const register = useCallback((request: RegisterRequest) => authApi.register(request), []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setLoggedOut(true);
      setUser(null);
      setStatus("anonymous");
    }
  }, []);

  const value = useMemo(
    () => ({ status, user, login, register, logout, loggedOut }),
    [status, user, login, register, logout, loggedOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
