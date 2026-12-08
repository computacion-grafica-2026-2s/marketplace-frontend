import type { Object3D } from "three";

/**
 * Shows or hides every node whose name is exactly `name`. Hiding a node hides its children too.
 * Returns how many nodes matched, so callers can tell a typo from a real change.
 */
export function setPartVisible(root: Object3D, name: string, visible: boolean): number {
  let matched = 0;
  root.traverse((node) => {
    if (node.name === name) {
      node.visible = visible;
      matched += 1;
    }
  });
  return matched;
}

/** True if at least one node has this exact name. */
export function hasPart(root: Object3D, name: string): boolean {
  let found = false;
  root.traverse((node) => {
    if (node.name === name) found = true;
  });
  return found;
}

/** Applies a full visibility state: the nodes named in `hidden` are hidden. */
export function applyHiddenParts(root: Object3D, hidden: ReadonlySet<string>): void {
  hidden.forEach((name) => setPartVisible(root, name, false));
}
