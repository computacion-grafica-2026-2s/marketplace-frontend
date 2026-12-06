"use client";
import Link from "next/link";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { listProducts } from "@/lib/api/catalog";
import { categoryImage, categorySlug, groupByCategory } from "@/lib/catalog/categories";
import { useResource } from "@/lib/useResource";
import { ProductImage } from "./ProductImage";
function CategoryCard({
  code,
  label,
  slug,
  count,
}: {
  code: string;
  label: string;
  slug: string;
  count: number;
}) {
  return (
    <li className="product-card">
      {/* Shows the category image when there is one, otherwise the first letter of the label. */}
      <ProductImage reference={categoryImage(code)} name={label} />
      <div className="product-card-body">
        <h2 className="product-card-title">
          <Link href={`/categorias/${slug}`} className="card-link">
            {label}
          </Link>
        </h2>
        <p className="muted">
          {count} {count === 1 ? "producto" : "productos"}
        </p>
      </div>
    </li>
  );
}
/**
 * Level 1 of the catalog: one card per product category. Choosing a category opens its product
 * list. Categories come from the products returned by GET /products, grouped by their `category`.
 */
export function CategoryGrid() {
  const state = useResource("products", (signal) => listProducts(signal));
  if (state.status === "loading") return <Spinner label="Cargando categorías" />;
  if (state.status === "error") {
    return (
      <div className="stack">
        <ErrorAlert error={state.error} />
        <div>
          <Button variant="secondary" onClick={state.reload}>
            Reintentar
          </Button>
        </div>
      </div>
    );
  }
  if (state.data.length === 0) {
    return (
      <Alert variant="info">
        No hay productos disponibles por ahora. Vuelve a intentarlo más tarde.
      </Alert>
    );
  }
  const groups = groupByCategory(state.data);
  return (
    <ul className="product-grid" aria-label="Categorías">
      {groups.map((group) => (
        <CategoryCard
          key={group.key}
          code={group.key}
          label={group.label}
          slug={categorySlug(group.key)}
          count={group.products.length}
        />
      ))}
    </ul>
  );
}
