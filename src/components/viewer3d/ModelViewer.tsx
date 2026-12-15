"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { DEFAULT_VIEW, VIEW_PRESETS, viewAnnouncement, type ViewId } from "./viewPresets";
import { safeHttpUrl } from "./urlSafety";
import { ViewerLoadError } from "./viewerErrors";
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
  /** Fallback image shown when the model cannot be displayed. `null` for a GLB-only model. */
  posterUrl?: string | null;
  parts?: ModelViewerPart[];
  /** Name of the product, used in the accessible description. */
  title: string;
  onError?: (error: Error) => void;
  /** Largest GLB accepted, in bytes. Default 20 MB. */
  maxBytes?: number;
  /** Most triangles accepted. Default 500,000. */
  maxTriangles?: number;
  /** Test only: keeps the WebGL drawing buffer so e2e tests can read pixels. */
  debugPreserveBuffer?: boolean;
  /**
   * Short status text for screen readers (for example "the 3D view is being updated"). It is read
   * through the live region of the viewer, the only one, so messages never double up.
   */
  notice?: string | null;
}

type Status = { phase: "loading" } | { phase: "ready" } | { phase: "error"; message: string };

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

const KEYBOARD_HELP =
  "Visor 3D enfocado. Flechas para girar, más y menos para acercar o alejar, Inicio o 0 para restablecer la vista, del 1 al 4 para cambiar de vista.";

function Viewer({
  url,
  posterUrl,
  parts,
  title,
  onError,
  maxBytes,
  maxTriangles,
  debugPreserveBuffer,
  notice,
}: ModelViewerProps & { url: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ViewerEngine | null>(null);
  const onErrorRef = useRef(onError);
  const [status, setStatus] = useState<Status>({ phase: "loading" });
  const [activeView, setActiveView] = useState<ViewId>(DEFAULT_VIEW);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [announcement, setAnnouncement] = useState("");
  // When the notice ends, drop the older announcement so it is not read again.
  const [hadNotice, setHadNotice] = useState(false);
  if (hadNotice !== Boolean(notice)) {
    setHadNotice(Boolean(notice));
    if (!notice) setAnnouncement("");
  }
  const helpId = useId();

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const controller = new AbortController();
    let engine: ViewerEngine | null = null;

    const fail = (message: string, error: Error) => {
      engine?.dispose();
      engineRef.current = null;
      setStatus({ phase: "error", message });
      onErrorRef.current?.(error);
    };

    (async () => {
      if (!isWebGLAvailable()) {
        fail(MESSAGES.webgl, new Error("WebGL is not available"));
        return;
      }
      try {
        const { createViewerEngine } = await import("./viewerEngine");
        if (controller.signal.aborted) return;
        try {
          engine = createViewerEngine({
            container,
            prefersReducedMotion: reducedMotion,
            maxBytes,
            maxTriangles,
            debugPreserveBuffer,
          });
        } catch (error) {
          // The renderer could not create its WebGL context: same message as "no WebGL".
          fail(MESSAGES.webgl, error instanceof Error ? error : new Error(String(error)));
          return;
        }
        engineRef.current = engine;
        await engine.load(url, controller.signal);
        if (controller.signal.aborted) return;
        setStatus({ phase: "ready" });
      } catch (error) {
        if (controller.signal.aborted) return;
        const failure = error instanceof Error ? error : new Error(String(error));
        fail(failure instanceof ViewerLoadError ? failure.userMessage : MESSAGES.load, failure);
      }
    })();

    return () => {
      controller.abort();
      engine?.dispose();
      engineRef.current = null;
    };
    // The limits are read when the viewer mounts; a different model remounts it (key={url}).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const ready = status.phase === "ready";
  const safePoster = posterUrl ? safeHttpUrl(posterUrl) : null;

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

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!ready || event.target !== event.currentTarget) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const engine = engineRef.current;
    if (!engine) return;
    const { key } = event;
    const preset = VIEW_PRESETS["1234".indexOf(key)];
    if (key === "ArrowLeft" || key === "ArrowRight") {
      engine.orbit(key === "ArrowLeft" ? -1 : 1, 0);
      setAnnouncement("Modelo girado");
    } else if (key === "ArrowUp" || key === "ArrowDown") {
      engine.orbit(0, key === "ArrowUp" ? -1 : 1);
      setAnnouncement("Modelo inclinado");
    } else if (key === "+" || key === "=") {
      engine.zoom(1);
      setAnnouncement("Acercando");
    } else if (key === "-" || key === "_") {
      engine.zoom(-1);
      setAnnouncement("Alejando");
    } else if (key === "Home" || key === "0") {
      resetView();
    } else if (key.length === 1 && preset) {
      selectView(preset.id);
    } else {
      return;
    }
    event.preventDefault();
  }

  if (status.phase === "error") {
    return (
      <section className="viewer3d" aria-label={`Visor 3D: ${title}`}>
        <Alert variant="error">{status.message}</Alert>
        {safePoster ? (
          <div className="viewer3d-poster">
            {/* Presigned URL of another origin: next/image would need its host configured. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={safePoster} alt={`Vista previa de ${title}`} />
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
          role="group"
          aria-roledescription="visor 3D"
          aria-label={`Modelo 3D de ${title}`}
          aria-describedby={helpId}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onFocus={(event) => {
            if (event.target === event.currentTarget && ready) setAnnouncement(KEYBOARD_HELP);
          }}
        />
        {status.phase === "loading" ? (
          <div className="viewer3d-overlay">
            <Spinner label="Cargando modelo 3D…" />
          </div>
        ) : null}
      </div>
      <p id={helpId} className="viewer3d-help">
        Arrastra para girar, usa la rueda para acercar o alejar y mueve dos dedos para acercar y
        desplazar. Con el ratón, el botón derecho desplaza el modelo. Con el teclado, enfoca el
        visor: las flechas giran, + y - acercan y alejan, Inicio o 0 restablece la vista y del 1 al
        4 cambian de vista.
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
        {notice || announcement}
      </div>
    </section>
  );
}
