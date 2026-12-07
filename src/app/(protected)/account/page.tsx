"use client";

import { Card } from "@/components/ui/Card";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function AccountPage() {
  const { user } = useAuth();
  return (
    <div className="stack">
      <h1>Cuenta</h1>
      <Card>
        <dl className="definition-list">
          <dt>Nombre</dt>
          <dd>{user?.name}</dd>
          <dt>Correo electrónico</dt>
          <dd>{user?.email}</dd>
          <dt>Rol</dt>
          <dd>{user?.role}</dd>
        </dl>
      </Card>
    </div>
  );
}
