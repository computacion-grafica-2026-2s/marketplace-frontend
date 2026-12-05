"use client";
import Link from "next/link";
import { ProductImage } from "@/components/catalog/ProductImage";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { getProduct, listProductParameters } from "@/lib/api/catalog";
import { isApiError } from "@/lib/api/errors";
import { categorySlug } from "@/lib/catalog/categories";
import { useResource } from "@/lib/useResource";
import { Configurator } from "./Configurator";
/** Product page (level 3): loads the product and its parameters, then renders the configurator. */
export function ProductView({
  productId,
  validationDelayMs,
}: {
  productId: string;
  validationDelayMs?: number;
}) {
  const state = useResource(productId, async (signal) => {
    const [product, parameters] = await Promise.all([
      getProduct(productId, signal),
      listProductParameters(productId, signal),
    ]);
    return { product, parameters };
  });
  if (state.status === "loading") return <Spinner label="Cargando producto" />;
  if (state.status === "error") {
    const notFound = isApiError(state.error) && state.error.status === 404;
    return (
      <div className="stack">
        {notFound ? (
          <Alert variant="error" title="Producto no encontrado">
            Este producto no existe o no está disponible.
          </Alert>
        ) : (
          <>
            <ErrorAlert error={state.error} />
            <div>
              <Button variant="secondary" onClick={state.reload}>
                Reintentar
              </Button>
            </div>
          </>
        )}
        <p>
          <Link href="/">Volver a las categorías</Link>
        </p>
      </div>
    );
  }
  const { product, parameters } = state.data;
  const backHref = product.category ? `/categorias/${categorySlug(product.category)}` : "/";
  return (
    <div className="stack">
      <p>
        <Link href={backHref}>&larr; Volver</Link>
      </p>
      <div className="product-header">
        <ProductImage reference={product.image_reference} name={product.name ?? "Producto"} />
        <div className="stack-sm">
          <h1>{product.name}</h1>
          {product.description ? <p className="muted">{product.description}</p> : null}
        </div>
      </div>
      <Configurator
        productId={productId}
        parameters={parameters}
        validationDelayMs={validationDelayMs}
      />
    </div>
  );
}
