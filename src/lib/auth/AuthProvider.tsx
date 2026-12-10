"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import * as authApi from "@/lib/api/auth";
import { isApiError } from "@/lib/api/errors";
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
  // Bumped by login and logout. A session restore that started earlier must not override them.
  const generation = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const started = generation.current;
    setSessionExpiredHandler(() => {
      setUser(null);
      setStatus("anonymous");
    });
    authApi.restoreSession().then((restored) => {
      if (cancelled || generation.current !== started) return;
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
    generation.current += 1;
    setUser(current);
    setLoggedOut(false);
    setStatus("authenticated");
  }, []);

  const register = useCallback((request: RegisterRequest) => authApi.register(request), []);

  /**
   * Rejects when the server could not revoke the refresh cookie (network or server error), so
   * the caller can offer a retry instead of pretending the session is gone. A 401 means the
   * session had already ended, which counts as logged out.
   */
  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      if (!isApiError(error) || error.status !== 401) throw error;
    }
    generation.current += 1;
    setLoggedOut(true);
    setUser(null);
    setStatus("anonymous");
  }, []);

  const value = useMemo(
    () => ({ status, user, login, register, logout, loggedOut }),
    [status, user, login, register, logout, loggedOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** The session, or null outside an AuthProvider. For public components that also render in isolation. */
export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
