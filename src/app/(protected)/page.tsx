"use client";
import { CategoryGrid } from "@/components/catalog/CategoryGrid";
import { useAuth } from "@/lib/auth/AuthProvider";
export default function HomePage() {
  const { user } = useAuth();
  return (
    <div className="stack">
      <div className="stack-sm">
        <h1>Bienvenido, {user?.name}</h1>
        <p className="muted">Elige una categoría para ver los productos y pedir una cotización.</p>
      </div>
      <CategoryGrid />
    </div>
  );
}
