"use client";
import { useMemo } from "react";
import { Card } from "@/components/ui/Card";
import { useModelPreview } from "@/lib/catalog/useModelPreview";
import type { Configuration } from "@/lib/configurator/model";
import { ModelPreview } from "./ModelPreview";

/** Keeps the string and boolean values of a stored configuration. Numbers stay decimal strings. */
function toScalarConfiguration(value: Record<string, unknown> | null | undefined) {
  if (!value) return null;
  const out: Configuration = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string" || typeof item === "boolean") out[key] = item;
  }
  return out;
}

/**
 * The 3D model of the configuration stored in a quotation. It renders nothing while loading and
 * when the product has no model for that configuration. `enabled` is false when the caller has no
 * session (the model endpoint needs one).
 */
export function QuotationModel({
  productId,
  configuration,
  title,
  enabled = true,
}: {
  productId: string | null | undefined;
  configuration: Record<string, unknown> | null | undefined;
  title: string;
  enabled?: boolean;
}) {
  const key = JSON.stringify(configuration ?? null);
  const scalars = useMemo(
    () => toScalarConfiguration(JSON.parse(key) as Record<string, unknown> | null),
    [key],
  );
  const preview = useModelPreview(productId ?? "", scalars, {
    enabled: enabled && Boolean(productId),
    delayMs: 0,
  });
  if (preview.status !== "ready" && preview.status !== "error") return null;
  return (
    <Card title="Modelo 3D">
      <ModelPreview preview={preview} title={title} />
    </Card>
  );
}
