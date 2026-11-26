import type { ReactNode } from "react";
import { RequireAuth } from "@/lib/auth/RequireAuth";

/** Every page inside this route group requires a logged-in user. */
export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
