"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "./AuthProvider";

/**
 * Client-side route guard for administrator pages.
 * Never renders admin content unless the authenticated user has role "ADMIN".
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();

  if (status !== "authenticated") {
    return (
      <div className="page-center">
        <Spinner label="Checking permissions" />
      </div>
    );
  }

  if (user?.role !== "ADMIN") {
    return (
      <div className="stack">
        <Alert variant="error" title="Access denied">
          <p>Administrator permissions are required to view this page.</p>
          <p>
            <Link href="/">Return to catalog</Link>
          </p>
        </Alert>
      </div>
    );
  }

  return <>{children}</>;
}
