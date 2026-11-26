"use client";

import { Card } from "@/components/ui/Card";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function AccountPage() {
  const { user } = useAuth();
  return (
    <div className="stack">
      <h1>Account</h1>
      <Card>
        <dl className="definition-list">
          <dt>Name</dt>
          <dd>{user?.name}</dd>
          <dt>Email</dt>
          <dd>{user?.email}</dd>
          <dt>Role</dt>
          <dd>{user?.role}</dd>
        </dl>
      </Card>
    </div>
  );
}
