"use client";
import Link from "next/link";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { listProducts } from "@/lib/api/catalog";
import type { Product } from "@/lib/api/types";
import { groupByCategory } from "@/lib/catalog/categories";
import { useResource } from "@/lib/useResource";
import { ProductImage } from "./ProductImage";
export function ProductCard({ product }: { product: Product }) {
  const name = product.name ?? "Product";
  return (
    <li className="product-card">
      <ProductImage reference={product.image_reference} name={name} />
      <div className="product-card-body">
        <h3 className="product-card-title">
          <Link href={`/products/${encodeURIComponent(product.id ?? "")}`} className="card-link">
            {name}
          </Link>
        </h3>
        {product.description ? <p className="muted">{product.description}</p> : null}
      </div>
    </li>
  );
}
/**
 * The products returned by GET /products, grouped by category. Each category is a section with
 * its own heading and list, so the default models are browsed by category before any
 * customisation.
 */
export function ProductGrid() {
  const state = useResource("products", (signal) => listProducts(signal));
  if (state.status === "loading") return <Spinner label="Loading products" />;
  if (state.status === "error") {
    return (
      <div className="stack">
        <ErrorAlert error={state.error} />
        <div>
          <Button variant="secondary" onClick={state.reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
  if (state.data.length === 0) {
    return (
      <Alert variant="info">No products are available right now. Please check back later.</Alert>
    );
  }
  const groups = groupByCategory(state.data);
  return (
    <div className="stack" aria-label="Products">
      {groups.map((group) => (
        <section key={group.key} className="stack-sm" aria-labelledby={`cat-${group.key}`}>
          <h2 id={`cat-${group.key}`} className="category-title">
            {group.label}
          </h2>
          <ul className="product-grid" aria-label={group.label}>
            {group.products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
