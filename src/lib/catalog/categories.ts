/**
 * Display labels for product categories. The API returns an internal code (for example
 * "MUEBLE_EXTERIOR"); the UI shows a human label. An unknown code is shown "prettified"
 * (underscores to spaces, first letter capitalised) so a new category still reads well
 * without a code change.
 */
const CATEGORY_LABELS: Record<string, string> = {
  MUEBLE_INTERIOR: "Mueble interior",
  MUEBLE_EXTERIOR: "Mueble exterior",
  CAJA_MUSICAL: "Caja musical",
  CHASIS_DRON: "Chasis dron",
};

/** Products with no category fall here, shown last. */
export const UNCATEGORISED_KEY = "__sin_categoria__";
const UNCATEGORISED_LABEL = "Otros productos";

export function categoryLabel(code: string | null | undefined): string {
  if (!code || code === UNCATEGORISED_KEY) return UNCATEGORISED_LABEL;
  const known = CATEGORY_LABELS[code];
  if (known) return known;
  const pretty = code.replace(/_/g, " ").toLowerCase();
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
}

/** Order in which known categories are shown. Unknown ones follow in first-seen order. */
const CATEGORY_ORDER = ["MUEBLE_INTERIOR", "MUEBLE_EXTERIOR", "CAJA_MUSICAL", "CHASIS_DRON"];

/**
 * Image shown on a category card, by category code. Files live in `public/categorias/`.
 * A category without an entry falls back to the letter tile. Add a code->path line here when a
 * new image is uploaded (for example MUEBLE_INTERIOR and MUEBLE_EXTERIOR once their files exist).
 */
const CATEGORY_IMAGES: Record<string, string> = {
  CAJA_MUSICAL: "/categorias/caja-musical.jpeg",
  CHASIS_DRON: "/categorias/chasis-dron.png",
  MUEBLE_EXTERIOR: "/categorias/mueble-exterior.png",
  MUEBLE_INTERIOR: "/categorias/mueble-interior.png",
};


export function categoryImage(code: string): string | null {
  return CATEGORY_IMAGES[code] ?? null;
}

/** URL slug for a category code: lowercase with hyphens (MUEBLE_EXTERIOR -> "mueble-exterior"). */
export function categorySlug(code: string): string {
  return code.toLowerCase().replace(/_/g, "-");
}

/** Inverse of categorySlug: a URL slug back to the category code ("mueble-exterior" -> "MUEBLE_EXTERIOR"). */
export function slugToCategory(slug: string): string {
  return slug.toUpperCase().replace(/-/g, "_");
}

export interface CategoryGroup<T> {
  key: string;
  label: string;
  products: T[];
}

/**
 * Groups products by their `category` code, preserving a stable, readable order: the known
 * categories first in CATEGORY_ORDER, then any other category in the order it first appears,
 * and uncategorised products last.
 */
export function groupByCategory<T extends { category?: string | null }>(
  products: readonly T[],
): CategoryGroup<T>[] {
  const buckets = new Map<string, T[]>();
  for (const product of products) {
    const key = product.category ?? UNCATEGORISED_KEY;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(product);
    else buckets.set(key, [product]);
  }
  const rank = (key: string): number => {
    const known = CATEGORY_ORDER.indexOf(key);
    if (known !== -1) return known;
    if (key === UNCATEGORISED_KEY) return Number.MAX_SAFE_INTEGER;
    return CATEGORY_ORDER.length; // unknown categories after the known ones
  };
  return [...buckets.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]))
    .map(([key, items]) => ({ key, label: categoryLabel(key), products: items }));
}
