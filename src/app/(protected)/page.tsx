"use client";
import { ProductGrid } from "@/components/catalog/ProductGrid";
import { useAuth } from "@/lib/auth/AuthProvider";
export default function HomePage() {
  const { user } = useAuth();
  return (
    <div className="stack">
      <div className="stack-sm">
        <h1>Welcome, {user?.name}</h1>
        <p className="muted">Choose a product to configure and request a quotation.</p>
      </div>
      <ProductGrid />
    </div>
  );
}
