"use client";
import Link from "next/link";
import { useState } from "react";
import { ProductImage } from "@/components/catalog/ProductImage";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { ModelPreview } from "@/components/viewer3d/ModelPreview";
import { getProduct, listProductParameters } from "@/lib/api/catalog";
import { isApiError } from "@/lib/api/errors";
import { categorySlug } from "@/lib/catalog/categories";
import { useModelPreview } from "@/lib/catalog/useModelPreview";
import type { Configuration } from "@/lib/configurator/model";
import { useResource } from "@/lib/useResource";
import { Configurator } from "./Configurator";

/** Product page (level 3): loads the product and its parameters, then renders the configurator. */
export function ProductView({
  productId,
  validationDelayMs,
  modelDelayMs = 0,
}: {
  productId: string;
  validationDelayMs?: number;
  /**
   * Extra debounce before asking for the 3D model. The configuration only reaches the preview
   * after the (debounced) server validation accepted it, so no further wait is needed by default.
   */
  modelDelayMs?: number;
}) {
  const [validConfiguration, setValidConfiguration] = useState<Configuration | null>(null);
  const [validating, setValidating] = useState(false);
  const preview = useModelPreview(productId, validConfiguration, {
    delayMs: modelDelayMs,
    validating,
  });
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
    <div className="stack product-page">
      <Link href={backHref} className="back-link">
        <span aria-hidden="true">←</span> Volver
      </Link>
      <div className="product-layout">
        <aside
          className={`product-summary${preview.status === "ready" ? " product-summary-3d" : ""}`}
        >
          <div className="product-header">
            <ModelPreview
              preview={preview}
              title={product.name ?? "Producto"}
              fallback={
                <ProductImage
                  reference={product.image_reference}
                  name={product.name ?? "Producto"}
                />
              }
            />
            <div className="product-heading stack-sm">
              <p className="eyebrow">
                <Icon name="box" size={16} /> Configurador de producto
              </p>
              <h1>{product.name}</h1>
              {product.description ? <p className="muted">{product.description}</p> : null}
            </div>
          </div>
          <div className="product-summary-note">
            <Icon name="settings" size={19} />
            <p>Ajusta los parámetros disponibles. Cada valor se valida antes de cotizar.</p>
          </div>
        </aside>
        <div className="configurator-panel">
          <Configurator
            productId={productId}
            parameters={parameters}
            validationDelayMs={validationDelayMs}
            onValidConfiguration={setValidConfiguration}
            onValidatingChange={setValidating}
          />
        </div>
      </div>
    </div>
  );
}
