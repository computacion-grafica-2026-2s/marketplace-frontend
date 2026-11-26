import type { ProductParameter } from "@/lib/api/types";
import { formatDecimal } from "@/lib/money";
export interface ConfigurationRow {
  name: string;
  label: string;
  value: string;
}
function displayValue(raw: unknown, definition: ProductParameter | undefined): string {
  if (typeof raw === "boolean") return raw ? "Yes" : "No";
  if (raw === null || raw === undefined) return "";
  const text = typeof raw === "string" ? raw : JSON.stringify(raw);
  if (!definition) return text;
  if (definition.data_type === "ENUM") {
    return definition.options?.find((option) => option.value === text)?.label ?? text;
  }
  if (definition.data_type === "NUMBER" || definition.data_type === "INTEGER") {
    try {
      const formatted = formatDecimal(text);
      return definition.unit ? `${formatted} ${definition.unit}` : formatted;
    } catch {
      return text;
    }
  }
  return text;
}
/**
 * Rows for the configuration summary. Display names, option labels and units come from the
 * parameter definitions when they could be loaded. Otherwise the raw parameter name and value
 * are shown. Definitions give the order. Parameters without a definition follow, by name.
 */
export function describeConfiguration(
  configuration: Record<string, unknown>,
  definitions: ProductParameter[] | null,
): ConfigurationRow[] {
  const byName = new Map((definitions ?? []).map((definition) => [definition.name, definition]));
  const order = new Map(
    [...byName.values()]
      .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
      .map((definition, index) => [definition.name, index]),
  );
  return Object.keys(configuration)
    .sort((a, b) => {
      const ia = order.get(a);
      const ib = order.get(b);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return a.localeCompare(b);
    })
    .map((name) => ({
      name,
      label: byName.get(name)?.display_name ?? name,
      value: displayValue(configuration[name], byName.get(name)),
    }));
}
