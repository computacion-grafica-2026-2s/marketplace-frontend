"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { IconName } from "@/components/ui/Icon";
import { Icon } from "@/components/ui/Icon";

const ITEMS: ReadonlyArray<{ href: string; label: string; icon: IconName }> = [
  { href: "/admin", label: "Overview", icon: "grid" },
  { href: "/admin/materials", label: "Materials & stock", icon: "box" },
  { href: "/admin/pricing", label: "Rates & pricing", icon: "quote" },
  { href: "/admin/products", label: "Products", icon: "orders" },
  { href: "/admin/quotations", label: "Quotations", icon: "quote" },
  { href: "/admin/orders", label: "Orders", icon: "orders" },
  { href: "/admin/operations", label: "Jobs & audit", icon: "settings" },
];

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
            <Icon name={item.icon} size={17} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
