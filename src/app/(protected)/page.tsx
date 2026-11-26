"use client";

import { Card } from "@/components/ui/Card";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function HomePage() {
  const { user } = useAuth();
  return (
    <div className="stack">
      <h1>Welcome, {user?.name}</h1>
      <Card title="Your products">
        <p className="muted">The product catalog will appear here.</p>
      </Card>
    </div>
  );
}
