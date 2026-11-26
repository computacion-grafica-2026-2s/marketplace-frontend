"use client";
import { useState } from "react";
/**
 * The API returns `image_reference`, which may be null or an opaque key. It is rendered as an
 * image only when it is an absolute http(s) URL or an absolute path. Anything else, and any
 * image that fails to load, becomes a neutral placeholder tile. No image URL is invented.
 */
export function usableImageSrc(reference: string | null | undefined): string | null {
  if (!reference) return null;
  const value = reference.trim();
  if (/^https?:\/\/[^\s]+$/i.test(value)) return value;
  if (/^\/(?!\/)[^\s]*$/.test(value)) return value;
  return null;
}
export function ProductImage({
  reference,
  name,
}: {
  reference: string | null | undefined;
  name: string;
}) {
  const src = usableImageSrc(reference);
  const [failed, setFailed] = useState<string | null>(null);
  if (src && failed !== src) {
    return (
      <div className="product-image">
        {/* The product name is shown next to the image, so the image itself is decorative. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} />
      </div>
    );
  }
  return (
    <div className="product-image product-image-placeholder" data-testid="image-placeholder">
      <span aria-hidden="true">{name.trim().charAt(0).toUpperCase() || "?"}</span>
    </div>
  );
}
