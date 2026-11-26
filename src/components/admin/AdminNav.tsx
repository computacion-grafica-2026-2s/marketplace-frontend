"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/materials", label: "Materials & stock" },
  { href: "/admin/pricing", label: "Rates & pricing" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/quotations", label: "Quotations" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/operations", label: "Jobs & audit" },
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin sections" className="admin-nav">
      {ITEMS.map((item) => {
        const active =
          item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className="nav-link"
            aria-current={active ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
