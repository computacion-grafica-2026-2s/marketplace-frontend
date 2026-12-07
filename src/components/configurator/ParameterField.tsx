"use client";
import type { ReactNode } from "react";
import type { ProductParameter } from "@/lib/api/types";
import { isNumeric } from "@/lib/configurator/model";
import type { FormValue } from "@/lib/configurator/model";
import { isDecimalString } from "@/lib/decimal";
import { formatDecimal } from "@/lib/money";
export interface ParameterFieldProps {
  definition: ProductParameter;
  value: FormValue | undefined;
  /** Error text shown under the control and tied to it with aria-describedby. */
  error?: string;
  /** Unique prefix for element ids. */
  idPrefix: string;
  onChange: (value: FormValue) => void;
  onBlur?: () => void;
}
function rangeHint(def: ProductParameter): string | undefined {
  const parts: string[] = [];
  const unit = def.unit ? ` ${def.unit}` : "";
  if (def.min_value != null && def.max_value != null) {
    parts.push(`${formatDecimal(def.min_value)} a ${formatDecimal(def.max_value)}${unit}`);
  } else if (def.min_value != null) parts.push(`mín. ${formatDecimal(def.min_value)}${unit}`);
  else if (def.max_value != null) parts.push(`máx. ${formatDecimal(def.max_value)}${unit}`);
  if (def.step_value != null) parts.push(`paso ${formatDecimal(def.step_value)}${unit}`);
  return parts.length ? parts.join(", ") : undefined;
}
function Shell({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
/** One control generated from a parameter definition. Nothing here is product specific. */
export function ParameterField({
  definition: def,
  value,
  error,
  idPrefix,
  onChange,
  onBlur,
}: ParameterFieldProps) {
  const id = `${idPrefix}-${def.name}`;
  const hint = isNumeric(def) ? rangeHint(def) : undefined;
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") ||
    undefined;
  const a11y = {
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": describedBy,
    "aria-required": def.is_required || undefined,
  };
  if (def.data_type === "BOOLEAN") {
    return (
      <div className="field field-switch">
        <label htmlFor={id} className="switch">
          <input
            id={id}
            type="checkbox"
            role="switch"
            className="switch-input"
            checked={value === true}
            onChange={(event) => onChange(event.target.checked)}
            onBlur={onBlur}
            {...a11y}
          />
          <span className="switch-track" aria-hidden="true" />
          <span className="field-label">{def.display_name}</span>
        </label>
        {error ? (
          <p id={`${id}-error`} className="field-error">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
  if (def.data_type === "ENUM") {
    return (
      <Shell id={id} label={def.display_name} error={error}>
        <select
          id={id}
          className="input"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          {...a11y}
        >
          {def.is_required && typeof value === "string" && value !== "" ? null : (
            <option value="">{def.is_required ? "Selecciona una opción" : "Sin definir"}</option>
          )}
          {typeof value === "string" &&
          value !== "" &&
          !(def.options ?? []).some((option) => option.value === value) ? (
            <option value={value}>{value}</option>
          ) : null}
          {(def.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label ?? option.value}
            </option>
          ))}
        </select>
      </Shell>
    );
  }
  // NUMBER and INTEGER. The value is a string and is never converted to a JS number.
  const text = typeof value === "string" ? value : "";
  const step = def.step_value ?? (def.data_type === "INTEGER" ? "1" : "any");
  const showSlider =
    def.min_value != null &&
    def.max_value != null &&
    def.step_value != null &&
    isDecimalString(def.min_value) &&
    isDecimalString(def.max_value) &&
    isDecimalString(def.step_value);
  const label = def.unit ? `${def.display_name} (${def.unit})` : def.display_name;
  return (
    <Shell id={id} label={label} hint={hint} error={error}>
      <div className="number-control">
        <input
          id={id}
          type="number"
          className="input"
          inputMode="decimal"
          value={text}
          min={def.min_value ?? undefined}
          max={def.max_value ?? undefined}
          step={step}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          {...a11y}
        />
        {def.unit ? (
          <span className="unit" aria-hidden="true">
            {def.unit}
          </span>
        ) : null}
      </div>
      {showSlider ? (
        <input
          type="range"
          className="slider"
          aria-label={`Control deslizante de ${def.display_name}`}
          min={def.min_value ?? undefined}
          max={def.max_value ?? undefined}
          step={def.step_value ?? undefined}
          value={isDecimalString(text) ? text : (def.min_value ?? "")}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          aria-describedby={describedBy}
        />
      ) : null}
    </Shell>
  );
}
