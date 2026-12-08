import {
  Box3,
  Color,
  Group,
  DirectionalLight,
  HemisphereLight,
  type InstancedMesh,
  type Mesh,
  type Object3D,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Spherical,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { disposeObject } from "./disposeObject";
import { frameCamera } from "./frameCamera";
import { setPartVisible } from "./partVisibility";
import { requireModelUrl } from "./urlSafety";
import { ViewerLoadError } from "./viewerErrors";
import { DEFAULT_VIEW, getViewPreset, type ViewId } from "./viewPresets";

/** Everything that touches WebGL lives here, so the rest of the viewer loads without Three.js. */
export interface ViewerEngine {
  /** Downloads and shows the GLB. Rejects with an AbortError when `signal` aborts. */
  load(url: string, signal: AbortSignal): Promise<void>;
  setView(id: ViewId): void;
  resetView(): void;
  /** Keyboard orbit: each step turns the camera around the model by a fixed angle. */
  orbit(horizontalSteps: number, verticalSteps: number): void;
  /** Keyboard zoom: positive steps move closer, negative steps move away. */
  zoom(steps: number): void;
  setPartVisible(name: string, visible: boolean): void;
  /** Re-reads the CSS variables (called when the theme changes). */
  applyTheme(): void;
  dispose(): void;
}

export interface EngineOptions {
  container: HTMLElement;
  /** Read on every view change, so the OS setting can change while the viewer is open. */
  prefersReducedMotion: () => boolean;
  /** Largest GLB accepted, in bytes (checked on `Content-Length` and on the bytes received). */
  maxBytes?: number;
  /** Most triangles accepted after parsing. */
  maxTriangles?: number;
  /** Test only: keeps the drawing buffer so e2e tests can read pixels. Never set in production. */
  debugPreserveBuffer?: boolean;
}

export const DEFAULT_MAX_BYTES = 20 * 1024 * 1024;
export const DEFAULT_MAX_TRIANGLES = 500_000;
const ORBIT_STEP_RAD = Math.PI / 24;
const ZOOM_STEP_FACTOR = 1.2;
const POLE_MARGIN = 0.05;
const FOV_DEG = 35;
const TRANSITION_MS = 350;
const FALLBACK_BACKGROUND = "#dfdfdc";

function abortError(): Error {
  const error = new Error("Model load aborted");
  error.name = "AbortError";
  return error;
}

/** Reads the body, stopping as soon as it exceeds `maxBytes`. */
async function readLimited(response: Response, maxBytes: number): Promise<ArrayBuffer> {
  const declared = Number(response.headers.get("Content-Length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new ViewerLoadError("too-large", `Content-Length ${declared}`);
  }
  if (!response.body) {
    const data = await response.arrayBuffer();
    if (data.byteLength > maxBytes) throw new ViewerLoadError("too-large", `${data.byteLength}`);
    return data;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new ViewerLoadError("too-large", `more than ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
  const data = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return data.buffer;
}

/** Counts the triangles that would be drawn (instances included). */
export function countTriangles(root: Object3D): number {
  let total = 0;
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const { index, attributes } = mesh.geometry;
    const vertices = index ? index.count : (attributes["position"]?.count ?? 0);
    const instances = (node as InstancedMesh).isInstancedMesh ? (node as InstancedMesh).count : 1;
    total += Math.floor(vertices / 3) * instances;
  });
  return total;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function createViewerEngine({
  container,
  prefersReducedMotion,
  maxBytes = DEFAULT_MAX_BYTES,
  maxTriangles = DEFAULT_MAX_TRIANGLES,
  debugPreserveBuffer = false,
}: EngineOptions): ViewerEngine {
  const renderer = new WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: debugPreserveBuffer,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV_DEG, 1, 0.1, 1000);
  const hemisphere = new HemisphereLight(0xffffff, 0x888888, 1);
  const key = new DirectionalLight(0xffffff, 1);
  // The key light travels with the camera, so every view is lit from the viewer's side.
  key.position.set(0.4, 0.8, 1);
  camera.add(key);
  // The light aims at the centre of the model (set after loading), not at the world origin, so a
  // model far from the origin is lit the same way. The target must be in the scene to update.
  scene.add(camera, hemisphere, key.target);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.enablePan = true;
  controls.enableZoom = true;
  controls.enableRotate = true;
  controls.autoRotate = false;
  controls.screenSpacePanning = true;

  let model: Group | null = null;
  let modelBox: Box3 | null = null;
  let renderQueued = 0;
  let animation = 0;
  let disposed = false;

  function aspect(): number {
    const { clientWidth, clientHeight } = container;
    return clientWidth > 0 && clientHeight > 0 ? clientWidth / clientHeight : 1;
  }

  function render(): void {
    renderQueued = 0;
    if (disposed) return;
    renderer.render(scene, camera);
  }

  function requestRender(): void {
    if (disposed || renderQueued) return;
    renderQueued = requestAnimationFrame(render);
  }

  function applyTheme(): void {
    const styles = getComputedStyle(container);
    const background = new Color();
    try {
      background.setStyle(
        styles.getPropertyValue("--color-surface-muted").trim() || FALLBACK_BACKGROUND,
      );
    } catch {
      background.setStyle(FALLBACK_BACKGROUND);
    }
    renderer.setClearColor(background, 1);
    const dark = document.documentElement.dataset.theme === "dark";
    hemisphere.color.set(dark ? 0xdfe3ea : 0xffffff);
    hemisphere.groundColor.copy(background).multiplyScalar(dark ? 2 : 0.6);
    hemisphere.intensity = dark ? 0.9 : 1.3;
    key.intensity = dark ? 1.8 : 2.2;
    requestRender();
  }

  function stopAnimation(): void {
    if (animation) cancelAnimationFrame(animation);
    animation = 0;
  }

  function placeCamera(position: Vector3, target: Vector3): void {
    camera.position.copy(position);
    controls.target.copy(target);
    camera.lookAt(target);
    controls.update();
    requestRender();
  }

  function goToView(id: ViewId, animate: boolean): void {
    if (!modelBox) return;
    const frame = frameCamera({
      box: modelBox,
      fovDeg: FOV_DEG,
      aspect: aspect(),
      direction: getViewPreset(id).direction,
    });
    stopAnimation();
    camera.near = frame.near;
    camera.far = frame.far;
    camera.updateProjectionMatrix();
    controls.minDistance = frame.distance * 0.1;
    controls.maxDistance = frame.distance * 10;

    const endTarget = new Vector3(...frame.target);
    const endPosition = new Vector3(...frame.position);
    if (!animate || prefersReducedMotion()) {
      placeCamera(endPosition, endTarget);
      return;
    }

    const startTarget = controls.target.clone();
    const startOffset = camera.position.clone().sub(startTarget);
    const startDistance = startOffset.length() || frame.distance;
    const startDirection = startOffset.clone().normalize();
    const endOffset = endPosition.clone().sub(endTarget);
    const endDirection = endOffset.clone().normalize();
    const rotation = new Quaternion().setFromUnitVectors(startDirection, endDirection);
    const identity = new Quaternion();
    const startTime = performance.now();

    const step = (): void => {
      animation = 0;
      if (disposed) return;
      const t = Math.min(1, (performance.now() - startTime) / TRANSITION_MS);
      const e = easeInOut(t);
      const direction = startDirection.clone().applyQuaternion(identity.clone().slerp(rotation, e));
      const distance = startDistance + (frame.distance - startDistance) * e;
      const target = startTarget.clone().lerp(endTarget, e);
      placeCamera(target.clone().add(direction.multiplyScalar(distance)), target);
      if (t < 1) animation = requestAnimationFrame(step);
    };
    animation = requestAnimationFrame(step);
  }

  controls.addEventListener("change", requestRender);
  // Grabbing the model cancels a running transition.
  controls.addEventListener("start", stopAnimation);

  const resizeObserver = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = container;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    requestRender();
  });
  resizeObserver.observe(container);

  const themeObserver = new MutationObserver(applyTheme);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  applyTheme();

  return {
    async load(url, signal) {
      const safeUrl = requireModelUrl(url);
      const response = await fetch(safeUrl, { signal, mode: "cors", credentials: "omit" });
      if (!response.ok) throw new ViewerLoadError("http", `HTTP ${response.status}`);
      const data = await readLimited(response, maxBytes);
      if (signal.aborted || disposed) throw abortError();
      let gltf;
      try {
        gltf = await new GLTFLoader().parseAsync(data, "");
      } catch (error) {
        throw new ViewerLoadError("invalid-file", error instanceof Error ? error.message : "");
      }
      if (signal.aborted || disposed) {
        disposeObject(gltf.scene);
        throw abortError();
      }
      const triangles = countTriangles(gltf.scene);
      if (triangles > maxTriangles) {
        disposeObject(gltf.scene);
        throw new ViewerLoadError("too-many-triangles", `${triangles} > ${maxTriangles}`);
      }
      model = gltf.scene;
      scene.add(model);
      modelBox = new Box3().setFromObject(model);
      key.target.position.copy(modelBox.getCenter(new Vector3()));
      key.target.updateMatrixWorld();
      goToView(DEFAULT_VIEW, false);
    },
    orbit(horizontalSteps, verticalSteps) {
      if (!modelBox) return;
      stopAnimation();
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new Spherical().setFromVector3(offset);
      spherical.theta -= horizontalSteps * ORBIT_STEP_RAD;
      spherical.phi = Math.min(
        Math.PI - POLE_MARGIN,
        Math.max(POLE_MARGIN, spherical.phi - verticalSteps * ORBIT_STEP_RAD),
      );
      placeCamera(controls.target.clone().add(offset.setFromSpherical(spherical)), controls.target);
    },
    zoom(steps) {
      if (!modelBox) return;
      stopAnimation();
      const offset = camera.position.clone().sub(controls.target);
      const distance = Math.min(
        controls.maxDistance,
        Math.max(controls.minDistance, offset.length() / Math.pow(ZOOM_STEP_FACTOR, steps)),
      );
      placeCamera(controls.target.clone().add(offset.setLength(distance)), controls.target.clone());
    },
    setView(id) {
      goToView(id, true);
    },
    resetView() {
      goToView(DEFAULT_VIEW, true);
    },
    setPartVisible(name, visible) {
      if (model) setPartVisible(model, name, visible);
      requestRender();
    },
    applyTheme,
    dispose() {
      if (disposed) return;
      disposed = true;
      stopAnimation();
      if (renderQueued) cancelAnimationFrame(renderQueued);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      controls.removeEventListener("change", requestRender);
      controls.removeEventListener("start", stopAnimation);
      controls.dispose();
      if (model) {
        scene.remove(model);
        disposeObject(model);
        model = null;
      }
      key.dispose();
      hemisphere.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
