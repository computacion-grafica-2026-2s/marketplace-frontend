import {
  Box3,
  Color,
  Group,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { disposeObject } from "./disposeObject";
import { frameCamera } from "./frameCamera";
import { setPartVisible } from "./partVisibility";
import { DEFAULT_VIEW, getViewPreset, type ViewId } from "./viewPresets";

/** Everything that touches WebGL lives here, so the rest of the viewer loads without Three.js. */
export interface ViewerEngine {
  /** Downloads and shows the GLB. Rejects with an AbortError when `signal` aborts. */
  load(url: string, signal: AbortSignal): Promise<void>;
  setView(id: ViewId): void;
  resetView(): void;
  setPartVisible(name: string, visible: boolean): void;
  /** Re-reads the CSS variables (called when the theme changes). */
  applyTheme(): void;
  dispose(): void;
}

export interface EngineOptions {
  container: HTMLElement;
  /** Read on every view change, so the OS setting can change while the viewer is open. */
  prefersReducedMotion: () => boolean;
}

const FOV_DEG = 35;
const TRANSITION_MS = 350;
const FALLBACK_BACKGROUND = "#dfdfdc";

function abortError(): Error {
  const error = new Error("Model load aborted");
  error.name = "AbortError";
  return error;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function createViewerEngine({
  container,
  prefersReducedMotion,
}: EngineOptions): ViewerEngine {
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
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
  scene.add(camera, hemisphere);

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
      const response = await fetch(url, { signal, mode: "cors", credentials: "omit" });
      if (!response.ok) throw new Error(`Model download failed with HTTP ${response.status}`);
      const data = await response.arrayBuffer();
      if (signal.aborted || disposed) throw abortError();
      const gltf = await new GLTFLoader().parseAsync(data, "");
      if (signal.aborted || disposed) {
        disposeObject(gltf.scene);
        throw abortError();
      }
      model = gltf.scene;
      scene.add(model);
      modelBox = new Box3().setFromObject(model);
      goToView(DEFAULT_VIEW, false);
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
