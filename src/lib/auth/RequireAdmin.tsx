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
        <Spinner label="Verificando permisos" />
      </div>
    );
  }

  if (user?.role !== "ADMIN") {
    return (
      <div className="stack">
        <Alert variant="error" title="Acceso denegado">
          <p>Se requieren permisos de administrador para ver esta página.</p>
          <p>
            <Link href="/">Volver al catálogo</Link>
          </p>
        </Alert>
      </div>
    );
  }

  return <>{children}</>;
}
