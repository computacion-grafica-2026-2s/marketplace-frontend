"use client";
import Link from "next/link";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { listProductParameters, listProducts } from "@/lib/api/catalog";
import type { Product, ProductParameter } from "@/lib/api/types";
import { categoryLabel, slugToCategory } from "@/lib/catalog/categories";
import { measuresLine } from "@/lib/catalog/defaults";
import { useResource } from "@/lib/useResource";
interface Row {
  product: Product;
  parameters: ProductParameter[];
}
/**
 * Level 2 of the catalog: the products of one category as a list of rows. Each row shows a tile
 * (letter), the product name, its description and a short line with the default measures (the
 * numeric parameters). Choosing a product opens its page (level 3).
 */
export function CategoryProductList({ slug }: { slug: string }) {
  const category = slugToCategory(slug);
  const label = categoryLabel(category);
  const state = useResource(`category:${category}`, async (signal) => {
    const all = await listProducts(signal);
    const inCategory = all.filter((p) => p.category === category);
    const rows = await Promise.all(
      inCategory.map(async (product) => ({
        product,
        parameters: product.id ? await listProductParameters(product.id, signal) : [],
      })),
    );
    return rows;
  });
  const back = (
    <p>
      <Link href="/">&larr; Todas las categorías</Link>
    </p>
  );
  if (state.status === "loading") {
    return (
      <div className="stack">
        {back}
        <Spinner label="Cargando productos" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="stack">
        {back}
        <ErrorAlert error={state.error} />
        <div>
          <Button variant="secondary" onClick={state.reload}>
            Reintentar
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="stack">
      {back}
      <h1>{label}</h1>
      {state.data.length === 0 ? (
        <Alert variant="info">No hay productos en esta categoría.</Alert>
      ) : (
        <ul className="product-list" aria-label={`Productos de ${label}`}>
          {state.data.map(({ product, parameters }) => (
            <ProductRow key={product.id} product={product} parameters={parameters} />
          ))}
        </ul>
      )}
    </div>
  );
}
function ProductRow({ product, parameters }: Row) {
  const name = product.name ?? "Producto";
  const measures = measuresLine(parameters);
  return (
    <li className="product-row">
      <div className="product-row-tile" aria-hidden="true">
        <span>{name.trim().charAt(0).toUpperCase() || "?"}</span>
      </div>
      <div className="product-row-body">
        <h2 className="product-row-title">
          <Link href={`/products/${encodeURIComponent(product.id ?? "")}`} className="card-link">
            {name}
          </Link>
        </h2>
        {product.description ? <p className="muted">{product.description}</p> : null}
        {measures ? <p className="product-row-measures">{measures}</p> : null}
      </div>
    </li>
  );
}
