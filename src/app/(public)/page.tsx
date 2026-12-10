"use client";
import Link from "next/link";
import { CategoryGrid } from "@/components/catalog/CategoryGrid";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/lib/auth/AuthProvider";

/** Public home: presents Nexora and the categories. With a session it adds quick links. */
export default function HomePage() {
  const { status, user } = useAuth();
  const signedIn = status === "authenticated";
  return (
    <div className="stack dashboard-page">
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div className="dashboard-intro">
          <p className="eyebrow">
            <Icon name="grid" size={16} /> Nexora
          </p>
          <h1 id="dashboard-title">
            {signedIn && user ? `Bienvenido, ${user.name}` : "Productos a tu medida"}
          </h1>
          <p className="hero-copy">
            Cajas musicales, muebles de exterior e interior y chasis de dron. Elige tu producto,
            personalízalo y recibe una cotización con precio y plazo en minutos.
          </p>
          <div className="actions">
            {signedIn ? (
              <>
                <Link href="/quotations" className="btn btn-primary">
                  Mis cotizaciones
                </Link>
                <Link href="/orders" className="btn btn-secondary">
                  Mis pedidos
                </Link>
              </>
            ) : status === "anonymous" ? (
              <>
                <a href="#categorias" className="btn btn-primary">
                  Ver productos
                </a>
                <Link href="/login" className="btn btn-secondary">
                  Iniciar sesión
                </Link>
                <Link href="/register" className="btn btn-secondary">
                  Registrarse
                </Link>
              </>
            ) : null}
          </div>
        </div>
        <ol className="process-list" aria-label="Proceso de cotización">
          <li>
            <span className="process-number">01</span>
            <span>Elegir</span>
          </li>
          <li>
            <span className="process-number">02</span>
            <span>Personalizar</span>
          </li>
          <li>
            <span className="process-number">03</span>
            <span>Pedir cotización</span>
          </li>
        </ol>
      </section>
      <div className="section-heading" id="categorias">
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
