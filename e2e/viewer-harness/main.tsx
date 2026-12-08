// Test-only page for e2e/viewer3d.spec.ts. It is bundled by serve.mjs and is not part of the app.
import { createRoot } from "react-dom/client";
import "../../src/app/globals.css";
import { ModelViewer } from "../../src/components/viewer3d/ModelViewer";

const params = new URLSearchParams(window.location.search);
const theme = params.get("theme");
if (theme) document.documentElement.dataset.theme = theme;

const PARTS = [
  { name: "Base_Mesa", label: "Base de la mesa" },
  { name: "Banca_Frontal", label: "Banca delantera" },
  { name: "Banca_Trasera", label: "Banca trasera" },
];

createRoot(document.getElementById("root")!).render(
  <main style={{ maxWidth: "48rem", margin: "1rem auto" }}>
    <ModelViewer url={params.get("glb")} parts={PARTS} title="Mesa de prueba" debugPreserveBuffer />
  </main>,
);
