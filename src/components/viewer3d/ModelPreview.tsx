"use client";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import type { ModelPreview as ModelPreviewState } from "@/lib/catalog/useModelPreview";
import { ModelViewer } from "./ModelViewer";

export const PDF_VIEWER_NOTE =
  "El PDF 3D del correo se abre mejor con Adobe Acrobat Reader en un computador.";

/** Shown while the model on screen belongs to the previous configuration. */
export const UPDATING_NOTICE = "Actualizando la vista 3D…";

/** Shown while the first on-demand model for a configuration is being generated. */
export const GENERATING_NOTICE = "Generando la vista 3D…";

/**
 * Shows the 3D viewer for the result of `useModelPreview`. With no model (a product without 3D
 * files, or a model still loading) it renders `fallback` unchanged, so those products keep their
 * current page. A failing model service shows a recoverable message above the fallback.
 */
export function ModelPreview({
  preview,
  title,
  fallback = null,
}: {
  preview: ModelPreviewState;
  title: string;
  fallback?: ReactNode;
}) {
  const { status, model } = preview;
  if (status === "ready" && model) {
    return (
      <div className="model-preview" aria-busy={preview.refreshing}>
        <ModelViewer
          url={model.glb_url}
          posterUrl={model.poster_url}
          parts={model.parts}
          title={title}
          onError={preview.reportViewerError}
          notice={preview.refreshing ? UPDATING_NOTICE : null}
        />
        {preview.refreshing ? (
          // Read once through the live region of `ModelViewer`, so this copy is hidden from it.
          <p className="model-preview-note" aria-hidden="true">
            {UPDATING_NOTICE}
          </p>
        ) : null}
        <p className="model-preview-note">{PDF_VIEWER_NOTE}</p>
      </div>
    );
  }
  if (status === "loading") {
    // The first on-demand model is still being generated, which can take several seconds. Show a
    // clear status (announced to screen readers) while keeping the fallback image on screen.
    return (
      <div className="model-preview">
        {/* `Spinner` renders a role="status" region, so screen readers announce this copy. */}
        <div className="model-preview-generating">
          <Spinner label={GENERATING_NOTICE} />
        </div>
        {fallback}
      </div>
    );
  }
  if (status === "error") {
    return (
      <>
        <Alert variant="error" title="No se pudo cargar la vista 3D">
          <div className="stack-sm">
            <p>El visor 3D no está disponible por ahora. Inténtalo de nuevo en unos minutos.</p>
            <div>
              <Button variant="secondary" onClick={preview.retry}>
                Reintentar
              </Button>
            </div>
          </div>
        </Alert>
        {fallback}
      </>
    );
  }
  return <>{fallback}</>;
}
