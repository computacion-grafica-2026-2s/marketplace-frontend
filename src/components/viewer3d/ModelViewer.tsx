"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { DEFAULT_VIEW, VIEW_PRESETS, viewAnnouncement, type ViewId } from "./viewPresets";
import { isWebGLAvailable } from "./webgl";
import type { ViewerEngine } from "./viewerEngine";

export interface ModelViewerPart {
  /** Exact node name in the GLB. */
  name: string;
  /** Spanish label shown in the parts panel. Falls back to the name when empty. */
  label: string;
}

export interface ModelViewerProps {
  /** Presigned GLB URL (any origin, must allow CORS). `null` renders nothing. */
  url: string | null;
  /** Fallback image shown when the model cannot be displayed. */
  posterUrl?: string;
  parts?: ModelViewerPart[];
  /** Name of the product, used in the accessible description. */
  title: string;
  onError?: (error: Error) => void;
}

type Status =
  { phase: "loading" } | { phase: "ready" } | { phase: "error"; reason: "webgl" | "load" };

const MESSAGES = {
  webgl:
    "Tu navegador o tu dispositivo no puede mostrar el modelo 3D porque WebGL no está disponible.",
  load: "No se pudo cargar el modelo 3D. Inténtalo de nuevo más tarde.",
} as const;

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Interactive 3D viewer for a GLB. Three.js is loaded on demand (`import("./viewerEngine")`), so
 * pages that never show a model do not download it. A new `url` remounts the viewer, which
 * cancels the previous download and releases its WebGL resources.
 */
export function ModelViewer(props: ModelViewerProps) {
  if (props.url === null) return null;
  return <Viewer key={props.url} {...props} url={props.url} />;
}

function Viewer({ url, posterUrl, parts, title, onError }: ModelViewerProps & { url: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ViewerEngine | null>(null);
  const onErrorRef = useRef(onError);
  const [status, setStatus] = useState<Status>({ phase: "loading" });
  const [activeView, setActiveView] = useState<ViewId>(DEFAULT_VIEW);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [announcement, setAnnouncement] = useState("");
  const helpId = useId();

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const controller = new AbortController();
    let engine: ViewerEngine | null = null;

    const fail = (reason: "webgl" | "load", error: Error) => {
      engine?.dispose();
      engineRef.current = null;
      setStatus({ phase: "error", reason });
      onErrorRef.current?.(error);
    };

    (async () => {
      if (!isWebGLAvailable()) {
        fail("webgl", new Error("WebGL is not available"));
        return;
      }
      try {
        const { createViewerEngine } = await import("./viewerEngine");
        if (controller.signal.aborted) return;
        engine = createViewerEngine({ container, prefersReducedMotion: reducedMotion });
        engineRef.current = engine;
        await engine.load(url, controller.signal);
        if (controller.signal.aborted) return;
        setStatus({ phase: "ready" });
      } catch (error) {
        if (controller.signal.aborted) return;
        fail("load", error instanceof Error ? error : new Error(String(error)));
      }
    })();

    return () => {
      controller.abort();
      engine?.dispose();
      engineRef.current = null;
    };
  }, [url]);

  const ready = status.phase === "ready";

  function selectView(id: ViewId) {
    engineRef.current?.setView(id);
    setActiveView(id);
    setAnnouncement(viewAnnouncement(id));
  }

  function resetView() {
    engineRef.current?.resetView();
    setActiveView(DEFAULT_VIEW);
    setAnnouncement("Vista restablecida");
  }

  function togglePart(part: ModelViewerPart, visible: boolean) {
    engineRef.current?.setPartVisible(part.name, visible);
    setHidden((current) => {
      const next = new Set(current);
      if (visible) next.delete(part.name);
      else next.add(part.name);
      return next;
    });
    const label = part.label.trim() || part.name;
    setAnnouncement(visible ? `${label}: visible` : `${label}: oculta`);
  }

  if (status.phase === "error") {
    return (
      <section className="viewer3d" aria-label={`Visor 3D: ${title}`}>
        <Alert variant="error">{MESSAGES[status.reason]}</Alert>
        {posterUrl ? (
          <div className="viewer3d-poster">
            {/* Presigned URL of another origin: next/image would need its host configured. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={posterUrl} alt={`Vista previa de ${title}`} />
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className="viewer3d" aria-label={`Visor 3D: ${title}`}>
      <div className="viewer3d-stage">
        <div
          ref={containerRef}
          className="viewer3d-canvas"
          role="img"
          aria-label={`Modelo 3D de ${title}`}
          aria-describedby={helpId}
        />
        {status.phase === "loading" ? (
          <div className="viewer3d-overlay">
            <Spinner label="Cargando modelo 3D…" />
          </div>
        ) : null}
      </div>
      <p id={helpId} className="viewer3d-help">
        Arrastra para girar, usa la rueda para acercar o alejar y mueve dos dedos para acercar y
        desplazar. Con el ratón, el botón derecho desplaza el modelo.
      </p>
      <div className="viewer3d-toolbar" role="group" aria-label="Vistas del modelo">
        {VIEW_PRESETS.map((preset) => (
          <Button
            key={preset.id}
            variant="secondary"
            className="viewer3d-btn"
            disabled={!ready}
            aria-pressed={activeView === preset.id}
            onClick={() => selectView(preset.id)}
          >
            {preset.label}
          </Button>
        ))}
        <Button variant="ghost" className="viewer3d-btn" disabled={!ready} onClick={resetView}>
          Restablecer vista
        </Button>
      </div>
      {parts && parts.length > 0 ? (
        <fieldset className="viewer3d-parts">
          <legend>Piezas</legend>
          {parts.map((part) => {
            const label = part.label.trim() || part.name;
            return (
              <label key={part.name} className="viewer3d-part">
                <input
                  type="checkbox"
                  checked={!hidden.has(part.name)}
                  disabled={!ready}
                  onChange={(event) => togglePart(part, event.target.checked)}
                />
                <span>{label}</span>
              </label>
            );
          })}
        </fieldset>
      ) : null}
      <div className="sr-only" aria-live="polite" role="status">
        {announcement}
      </div>
    </section>
  );
}
