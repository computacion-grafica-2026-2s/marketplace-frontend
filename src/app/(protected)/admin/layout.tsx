import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { RequireAdmin } from "@/lib/auth/RequireAdmin";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAdmin>
      <div className="stack">
        <AdminNav />
        {children}
      </div>
    </RequireAdmin>
  );
}
