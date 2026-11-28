"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/auth/AuthProvider";

function NavLink({ href, children }: { href: string; children: string }) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
  return (
    <Link href={href} className="nav-link" aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}

export function Header() {
  const { status, user, logout } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [logoutError, setLogoutError] = useState<unknown>(null);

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

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand" aria-label="Go to catalog">
          <svg
            className="brand-mark"
            viewBox="0 0 40 40"
            width="40"
            height="40"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id="brand-mark-gradient" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#4f46e5" />
                <stop offset="1" stopColor="#7c3aed" />
              </linearGradient>
            </defs>
            <rect width="40" height="40" rx="11" fill="url(#brand-mark-gradient)" />
            <path
              d="M20 9 30 14.5v11L20 31 10 25.5v-11Z"
              fill="#ffffff"
              fillOpacity="0.2"
              stroke="#ffffff"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M10 14.5 20 20 30 14.5M20 20v11"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <nav aria-label="Main" className="nav">
          {status === "authenticated" ? (
            <>
              <NavLink href="/">Home</NavLink>
              <NavLink href="/quotations">My quotations</NavLink>
              <NavLink href="/orders">My orders</NavLink>
              {user?.role === "ADMIN" ? <NavLink href="/admin">Admin</NavLink> : null}
              <NavLink href="/account">Account</NavLink>
              <span className="nav-user" title={user?.email}>
                {user?.name}
              </span>
              <Button variant="secondary" onClick={handleLogout} loading={busy}>
                Log out
              </Button>
            </>
          ) : status === "anonymous" ? (
            <>
              <NavLink href="/login">Log in</NavLink>
              <NavLink href="/register">Register</NavLink>
            </>
          ) : null}
        </nav>
      </div>
      {logoutError && status === "authenticated" ? (
        <div className="container header-alert">
          <Alert variant="error" title="You are still logged in">
            <p>The server could not end your session. Check your connection and try again.</p>
          </Alert>
        </div>
      ) : null}
    </header>
  );
}
