"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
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

  async function handleLogout() {
    setBusy(true);
    try {
      await logout();
    } finally {
      setBusy(false);
      router.push("/login");
    }
  }

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          Marketplace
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
    </header>
  );
}
