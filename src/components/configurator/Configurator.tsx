"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { createQuotation } from "@/lib/api/quotations";
import type { ProductParameter } from "@/lib/api/types";
import { useOptionalAuth } from "@/lib/auth/AuthProvider";
import {
  clearPendingConfiguration,
  peekPendingConfiguration,
  savePendingConfiguration,
} from "@/lib/auth/pending-configuration";
import { loginUrlFor } from "@/lib/auth/redirect";
import {
  DESTINATION_FIELD_ORDER,
  EMPTY_DESTINATION,
  toDestination,
  validateDestination,
} from "@/lib/configurator/destination";
import type { DestinationField, DestinationValues } from "@/lib/configurator/destination";
import {
  buildConfiguration,
  messageForCode,
  reconcileValues,
  sortParameters,
  validateAll,
} from "@/lib/configurator/model";
import type { Configuration, FieldError, FormValue, FormValues } from "@/lib/configurator/model";
import {
  DEFAULT_VALIDATION_DELAY_MS,
  useServerValidation,
} from "@/lib/configurator/useServerValidation";
import { DefaultModelSummary } from "./DefaultModelSummary";
import { DestinationForm } from "./DestinationForm";
import { ParameterField } from "./ParameterField";
/** "summary": default values shown read-only, only the destination is asked. "custom": full editor. */
export type ConfiguratorMode = "summary" | "custom";
export interface ConfiguratorProps {
  productId: string;
  parameters: readonly ProductParameter[];
  /** The step the page starts on. Defaults to the default-model summary. */
  initialMode?: ConfiguratorMode;
  /** Debounce before the server validation request. Tests pass a small value. */
  validationDelayMs?: number;
  /**
   * Called with the server-normalized configuration once the server says it is valid, and with
   * `null` while a change is being checked or when it is invalid. Used by the page to request the
   * 3D preview of exactly the configuration the server accepted.
   */
  onValidConfiguration?: (configuration: Configuration | null) => void;
  /** Called with `true` while the server is checking the current values and `false` otherwise. */
  onValidatingChange?: (validating: boolean) => void;
}
function onlyScalars(value: Record<string, unknown> | null | undefined): Configuration | null {
  if (!value) return null;
  const out: Configuration = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string" || typeof item === "boolean") out[key] = item;
  }
  return out;
}
export function Configurator({
  productId,
  parameters,
  initialMode = "summary",
  validationDelayMs = DEFAULT_VALIDATION_DELAY_MS,
  onValidConfiguration,
  onValidatingChange,
}: ConfiguratorProps) {
  const router = useRouter();
  const anonymous = useOptionalAuth()?.status === "anonymous";
  const idPrefix = useId();
  const definitions = useMemo(() => sortParameters(parameters), [parameters]);
  // A visitor who logged in to quote comes back here: restore the values they had chosen. The
  // Configurator only renders on the client (after the product loads), so reading storage is safe.
  const [pending] = useState(() => peekPendingConfiguration(productId));
  const [mode, setMode] = useState<ConfiguratorMode>(pending ? "custom" : initialMode);
  const [entered, setEntered] = useState<FormValues>(pending ?? {});
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [destination, setDestination] = useState<DestinationValues>(EMPTY_DESTINATION);
  const [destinationTouched, setDestinationTouched] = useState<ReadonlySet<DestinationField>>(
    new Set(),
  );
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const customising = mode === "custom";
  useEffect(() => {
    if (pending) clearPendingConfiguration();
  }, [pending]);
  // Defaults for parameters the user has not touched, so parameters added later appear. In summary
  // mode nothing is entered, so every parameter keeps its API default.
  const values = useMemo(
    () => reconcileValues(definitions, customising ? entered : {}),
    [definitions, customising, entered],
  );
  const configuration = useMemo(
    () => buildConfiguration(definitions, values),
    [definitions, values],
  );
  const validation = useServerValidation(productId, configuration, validationDelayMs);
  const clientErrors = useMemo(() => validateAll(definitions, values), [definitions, values]);
  // The server result is authoritative once it exists for the current values.
  const serverErrors: FieldError[] | null =
    validation.status === "done"
      ? (validation.result.errors ?? []).map((error) => ({
          parameter: error.parameter ?? "",
          code: error.code ?? "",
          message: error.message || messageForCode(error.code ?? ""),
        }))
      : null;
  const errorFor = new Map<string, string>();
  const names = new Set(definitions.map((def) => def.name));
  const general: FieldError[] = [];
  if (serverErrors) {
    for (const error of serverErrors) {
      if (names.has(error.parameter)) {
        if (!errorFor.has(error.parameter)) errorFor.set(error.parameter, error.message);
      } else general.push(error);
    }
  } else {
    for (const error of clientErrors) {
      if (touched.has(error.parameter)) errorFor.set(error.parameter, error.message);
    }
  }
  const serverValid = validation.status === "done" && validation.result.valid === true;
  const destinationErrors = validateDestination(destination);
  const validKey = serverValid
    ? JSON.stringify(onlyScalars(validation.result.normalized_configuration) ?? configuration)
    : null;
  useEffect(() => {
    onValidConfiguration?.(validKey === null ? null : (JSON.parse(validKey) as Configuration));
  }, [validKey, onValidConfiguration]);
  const checking = validation.status === "checking";
  useEffect(() => {
    onValidatingChange?.(checking);
  }, [checking, onValidatingChange]);
  function setValue(name: string, value: FormValue) {
    setEntered((current) => ({ ...current, [name]: value }));
    setTouched((current) => new Set(current).add(name));
  }
  function setDestinationValue(field: DestinationField, value: string) {
    setDestination((current) => ({ ...current, [field]: value }));
  }
  function touchDestination(field: DestinationField) {
    setDestinationTouched((current) => new Set(current).add(field));
  }
  const visibleDestinationErrors = Object.fromEntries(
    Object.entries(destinationErrors).filter(([field]) =>
      submitted ? true : destinationTouched.has(field as DestinationField),
    ),
  );
  // One Idempotency-Key per distinct request body: a retry of the same body reuses it, so a
  // lost 202 response does not create a second quotation. Any change gets a new key.
  const lastAttempt = useRef<{ body: string; key: string } | null>(null);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!serverValid || submitting || validation.status !== "done") return;
    if (anonymous) {
      // Quoting needs a session: log in and come back to this product with the same values.
      if (customising) savePendingConfiguration(productId, entered);
      router.push(loginUrlFor(`/products/${encodeURIComponent(productId)}`));
      return;
    }
    setSubmitted(true);
    const firstInvalid = DESTINATION_FIELD_ORDER.find((field) => destinationErrors[field]);
    if (firstInvalid) {
      document.getElementById(`${idPrefix}-dest-${firstInvalid}`)?.focus();
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      // The server's normalized configuration (canonical decimal strings) is what gets sent.
      const normalized = onlyScalars(validation.result.normalized_configuration) ?? configuration;
      const request = {
        product_id: productId,
        configuration: normalized,
        destination: toDestination(destination),
      };
      const body = JSON.stringify(request);
      if (lastAttempt.current?.body !== body) {
        lastAttempt.current = { body, key: newIdempotencyKey() };
      }
      const created = await createQuotation(request, lastAttempt.current.key);
      router.push(`/quotations/${encodeURIComponent(created.id)}/progress`);
    } catch (error) {
      setSubmitError(error);
      setSubmitting(false);
    }
  }
  let status: React.ReactNode;
  if (validation.status === "checking") {
    status = <p className="status-line">Comprobando la configuración…</p>;
  } else if (validation.status === "error") {
    status = (
      <Alert variant="error">
        <p>No se pudo comprobar la configuración.</p>
        <Button variant="secondary" onClick={validation.retry}>
          Reintentar
        </Button>
      </Alert>
    );
  } else if (validation.result.valid) {
    status = <p className="status-line status-valid">La configuración es válida.</p>;
  } else {
    status = <p className="status-line">Corrige los valores marcados para continuar.</p>;
  }
  const submitLabel = customising ? "Pedir cotización" : "Pedir este modelo";
  return (
    <form
      className="stack"
      noValidate
      onSubmit={handleSubmit}
      aria-label="Configuración del producto"
    >
      {customising ? (
        <Card title="Configuración">
          {definitions.length === 0 ? (
            <p className="muted">Este producto no tiene opciones para personalizar.</p>
          ) : (
            <div className="form-grid">
              {definitions.map((def) => (
                <ParameterField
                  key={def.name}
                  definition={def}
                  value={values[def.name]}
                  error={errorFor.get(def.name)}
                  idPrefix={`${idPrefix}-param`}
                  onChange={(value) => setValue(def.name, value)}
                  onBlur={() => setTouched((current) => new Set(current).add(def.name))}
                />
              ))}
            </div>
          )}
          {general.length > 0 ? (
            <Alert variant="error">
              <ul className="alert-list">
                {general.map((error, index) => (
                  <li key={`${error.parameter}-${index}`}>
                    {error.parameter ? <strong>{error.parameter}: </strong> : null}
                    {error.message}
                  </li>
                ))}
              </ul>
            </Alert>
          ) : null}
          <div role="status" aria-live="polite">
            {status}
          </div>
        </Card>
      ) : (
        <Card title="Modelo por defecto">
          <p className="muted">
            Este es el modelo estándar. Pídelo tal cual, o personaliza los valores.
          </p>
          <DefaultModelSummary definitions={definitions} />
          <div className="actions">
            <Button type="button" variant="secondary" onClick={() => setMode("custom")}>
              Personalizar
            </Button>
          </div>
        </Card>
      )}
      <Card>
        <DestinationForm
          values={destination}
          errors={visibleDestinationErrors}
          idPrefix={`${idPrefix}-dest`}
          onChange={setDestinationValue}
          onBlur={touchDestination}
        />
      </Card>
      {submitError ? <ErrorAlert error={submitError} /> : null}
      <div className="actions">
        <Button type="submit" disabled={!serverValid} loading={submitting}>
          {submitLabel}
        </Button>
        {!serverValid ? (
          <p className="field-hint">Disponible cuando la configuración sea válida.</p>
        ) : anonymous ? (
          <p className="field-hint">
            Para pedir la cotización te pedimos iniciar sesión. Conservamos tu configuración.
          </p>
        ) : null}
      </div>
    </form>
  );
}

/** Random key for the Idempotency-Key header. randomUUID needs a secure context, so fall back. */
function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
