"use client";
import { CategoryGrid } from "@/components/catalog/CategoryGrid";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function HomePage() {
  const { user } = useAuth();
  return (
    <div className="stack dashboard-page">
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div className="dashboard-intro">
          <p className="eyebrow">
            <Icon name="grid" size={16} /> Espacio de productos
          </p>
          <h1 id="dashboard-title">Bienvenido, {user?.name}</h1>
          <p className="hero-copy">
            Elige una categoría para ver los productos, define sus parámetros y pide una cotización
            detallada desde un solo lugar.
          </p>
        </div>
        <ol className="process-list" aria-label="Proceso de cotización">
          <li>
            <span className="process-number">01</span>
            <span>Elegir</span>
          </li>
          <li>
            <span className="process-number">02</span>
            <span>Configurar</span>
          </li>
          <li>
            <span className="process-number">03</span>
            <span>Pedir cotización</span>
          </li>
        </ol>
      </section>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Catálogo</p>
          <h2>Categorías de productos</h2>
        </div>
        <span className="section-rule" aria-hidden="true" />
      </div>
      <CategoryGrid />
    </div>
  );
}
