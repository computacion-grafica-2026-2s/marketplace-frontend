"use client";
import Link from "next/link";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { listProducts } from "@/lib/api/catalog";
import type { Product } from "@/lib/api/types";
import { useResource } from "@/lib/useResource";
import { ProductImage } from "./ProductImage";
export function ProductCard({ product }: { product: Product }) {
  const name = product.name ?? "Product";
  return (
    <li className="product-card">
      <ProductImage reference={product.image_reference} name={name} />
      <div className="product-card-body">
        <h2 className="product-card-title">
          <Link href={`/products/${encodeURIComponent(product.id ?? "")}`} className="card-link">
            {name}
          </Link>
        </h2>
        {product.description ? <p className="muted">{product.description}</p> : null}
        <span className="product-card-action" aria-hidden="true">
          Configure product <Icon name="arrow" size={18} />
        </span>
      </div>
    </li>
  );
}
/** Exactly the products returned by GET /products, one card each. */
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
  return (
    <ul className="product-grid" aria-label="Products">
      {state.data.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </ul>
  );
}
