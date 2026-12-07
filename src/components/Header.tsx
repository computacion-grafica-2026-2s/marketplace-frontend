"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { IconName } from "@/components/ui/Icon";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/lib/auth/AuthProvider";
import { applyTheme, useAppliedTheme } from "@/lib/theme";

function NavLink({ href, children, icon }: { href: string; children: string; icon: IconName }) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
  return (
    <Link href={href} className="nav-link" aria-current={active ? "page" : undefined}>
      <Icon name={icon} size={17} />
      <span>{children}</span>
    </Link>
  );
}

export function Header() {
  const { status, user, logout } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [logoutError, setLogoutError] = useState<unknown>(null);
  // The init script in layout.tsx may have switched the page to the saved or system theme.
  const darkTheme = useAppliedTheme() === "dark";

  async function handleLogout() {
    setBusy(true);
    setLogoutError(null);
    try {
      await logout();
      router.push("/login");
    } catch (error) {
      setLogoutError(error);
    } finally {
      setBusy(false);
    }
  }

  function toggleTheme() {
    applyTheme(darkTheme ? "light" : "dark");
  }

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand" aria-label="Ir al catálogo">
          <svg
            className="brand-mark"
            viewBox="0 0 40 40"
            width="40"
            height="40"
            aria-hidden="true"
            focusable="false"
          >
            <rect width="40" height="40" rx="10" fill="currentColor" />
            <path
              d="M20 9 30 14.5v11L20 31 10 25.5v-11Z"
              fill="none"
              stroke="var(--color-bg)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M10 14.5 20 20 30 14.5M20 20v11"
              fill="none"
              stroke="var(--color-bg)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <nav aria-label="Principal" className="nav">
          {status === "authenticated" ? (
            <>
              <NavLink href="/" icon="home">
                Inicio
              </NavLink>
              <NavLink href="/quotations" icon="quote">
                Mis cotizaciones
              </NavLink>
              <NavLink href="/orders" icon="orders">
                Mis pedidos
              </NavLink>
              {user?.role === "ADMIN" ? (
                <NavLink href="/admin" icon="admin">
                  Administración
                </NavLink>
              ) : null}
              <NavLink href="/account" icon="account">
                Cuenta
              </NavLink>
              <span className="nav-user" title={user?.email}>
                <span className="user-avatar" aria-hidden="true">
                  {user?.name?.trim().charAt(0).toUpperCase() || "U"}
                </span>
                <span>{user?.name}</span>
              </span>
              <Button
                variant="secondary"
                onClick={handleLogout}
                loading={busy}
                className="header-button"
              >
                <Icon name="logout" size={17} />
                Cerrar sesión
              </Button>
            </>
          ) : status === "anonymous" ? (
            <>
              <NavLink href="/login" icon="account">
                Iniciar sesión
              </NavLink>
              <NavLink href="/register" icon="box">
                Registrarse
              </NavLink>
            </>
          ) : null}
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={darkTheme ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
            title={darkTheme ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
          >
            <Icon name={darkTheme ? "sun" : "moon"} size={18} />
          </button>
        </nav>
      </div>
      {logoutError && status === "authenticated" ? (
        <div className="container header-alert">
          <Alert variant="error" title="Tu sesión sigue abierta">
            <p>El servidor no pudo cerrar tu sesión. Revisa tu conexión e inténtalo de nuevo.</p>
          </Alert>
        </div>
      ) : null}
    </header>
  );
}
