"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import {
  createDependency,
  createOperation,
  createParameter,
  deleteDependency,
  deleteOperation,
  deleteParameter,
  getAdminProduct,
  getProductionStructure,
  updateAdminProduct,
} from "@/lib/api/admin";
import { useResource } from "@/lib/useResource";
import { extractFieldErrors } from "./adminErrors";
import { ConfirmDialog } from "./ConfirmDialog";

const DELETE_KIND_LABELS = {
  parameter: "el parámetro",
  operation: "la operación",
  dependency: "la dependencia",
} as const;

export function ProductDetailAdmin({ productId }: { productId: string }) {
  const [prodReloadKey, setProdReloadKey] = useState(0);
  const [structReloadKey, setStructReloadKey] = useState(0);
  const product = useResource(`admin:product:${productId}:${prodReloadKey}`, (signal) =>
    getAdminProduct(productId, signal),
  );
  const structure = useResource(`admin:production:${productId}:${structReloadKey}`, (signal) =>
    getProductionStructure(productId, signal),
  );

  // Agregar parámetro state
  const [pName, setPName] = useState("");
  const [pDisplay, setPDisplay] = useState("");
  const [pInventor, setPInventor] = useState("");
  const [pType, setPType] = useState<"NUMBER" | "INTEGER" | "ENUM" | "BOOLEAN">("NUMBER");
  const [pMin, setPMin] = useState("");
  const [pMax, setPMax] = useState("");
  const [pStep, setPStep] = useState("");
  const [pDefault, setPDefault] = useState("");
  const [pUnit, setPUnit] = useState("");
  const [pOptions, setPOptions] = useState("");
  const [pBusy, setPBusy] = useState(false);
  const [pError, setPError] = useState<unknown>(null);

  // Agregar operación state
  const [opName, setOpName] = useState("");
  const [opType, setOpType] = useState<"FABRICATION" | "ASSEMBLY" | "PACKAGING" | "TRANSPORTATION">(
    "ASSEMBLY",
  );
  const [opSource, setOpSource] = useState<"FIXED" | "TRANSPORT_RATE">("FIXED");
  const [opDuration, setOpDuration] = useState("1");
  const [opBusy, setOpBusy] = useState(false);
  const [opError, setOpError] = useState<unknown>(null);

  // Agregar dependencia state
  const [predId, setPredId] = useState("");
  const [succId, setSuccId] = useState("");
  const [depBusy, setDepBusy] = useState(false);
  const [depError, setDepError] = useState<unknown>(null);

  // Activation toggle
  const [toggleBusy, setToggleBusy] = useState(false);
  const [toggleError, setToggleError] = useState<unknown>(null);

  // Destructive confirm dialog
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "parameter"; id: string; label: string }
    | { kind: "operation"; id: string; label: string }
    | { kind: "dependency"; id: string; label: string }
    | null
  >(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<unknown>(null);

  const pErrors = extractFieldErrors(pError);
  const opErrors = extractFieldErrors(opError);

  async function handleToggleActive() {
    if (product.status !== "ready") return;
    setToggleBusy(true);
    setToggleError(null);
    try {
      await updateAdminProduct(productId, { is_active: !product.data.is_active });
      setProdReloadKey((k) => k + 1);
    } catch (err) {
      setToggleError(err);
    } finally {
      setToggleBusy(false);
    }
  }

  async function handleAddParameter(event: FormEvent) {
    event.preventDefault();
    setPBusy(true);
    setPError(null);
    const numeric = pType === "NUMBER" || pType === "INTEGER";
    const defaultText = pDefault.trim();
    try {
      await createParameter(productId, {
        name: pName.trim(),
        display_name: pDisplay.trim(),
        inventor_parameter_name: pInventor.trim() || null,
        data_type: pType,
        min_value: numeric ? pMin.trim() || null : null,
        max_value: numeric ? pMax.trim() || null : null,
        step_value: numeric ? pStep.trim() || null : null,
        // The API expects a real boolean for BOOLEAN defaults, not the text "true".
        default_value:
          pType === "BOOLEAN"
            ? defaultText === ""
              ? null
              : defaultText === "true"
            : defaultText || null,
        unit: numeric ? pUnit.trim() || null : null,
        options: pType === "ENUM" ? parseEnumOptions(pOptions) : null,
        is_required: true,
        display_order: 0,
      });
      setPName("");
      setPDisplay("");
      setPInventor("");
      setPMin("");
      setPMax("");
      setPStep("");
      setPDefault("");
      setPUnit("");
      setPOptions("");
      setProdReloadKey((k) => k + 1);
    } catch (err) {
      setPError(err);
    } finally {
      setPBusy(false);
    }
  }

  async function handleAddOperation(event: FormEvent) {
    event.preventDefault();
    setOpBusy(true);
    setOpError(null);
    try {
      await createOperation(productId, {
        name: opName.trim(),
        operation_type: opType,
        duration_source: opSource,
        duration_days: opSource === "FIXED" ? opDuration.trim() || null : null,
        sequence_hint: 0,
        is_active: true,
      });
      setOpName("");
      setStructReloadKey((k) => k + 1);
    } catch (err) {
      setOpError(err);
    } finally {
      setOpBusy(false);
    }
  }

  async function handleAddDependency(event: FormEvent) {
    event.preventDefault();
    if (!predId || !succId) return;
    setDepBusy(true);
    setDepError(null);
    try {
      await createDependency({
        predecessor_operation_id: predId,
        successor_operation_id: succId,
      });
      setPredId("");
      setSuccId("");
      setStructReloadKey((k) => k + 1);
    } catch (err) {
      setDepError(err);
    } finally {
      setDepBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      if (deleteTarget.kind === "parameter") {
        await deleteParameter(productId, deleteTarget.id);
        setProdReloadKey((k) => k + 1);
      } else if (deleteTarget.kind === "operation") {
        await deleteOperation(deleteTarget.id);
        setStructReloadKey((k) => k + 1);
      } else {
        await deleteDependency(deleteTarget.id);
        setStructReloadKey((k) => k + 1);
      }
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err);
      setDeleteTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  if (product.status === "error") return <ErrorAlert error={product.error} />;
  // After a change the product reloads. Keep the previous data on screen so the forms and the
  // focused button are not replaced by a spinner.
  const prod =
    product.status === "ready"
      ? product.data
      : product.previous?.id === productId
        ? product.previous
        : undefined;
  if (!prod) return <Spinner label="Cargando producto" />;

  return (
    <div className="stack">
      <div className="row-actions">
        <Link href="/admin/products">← Todos los productos</Link>
      </div>
      <div className="row-actions">
        <h1>
          {prod.name} (<span className="mono">{prod.code}</span>)
        </h1>
        <Button variant="secondary" onClick={handleToggleActive} loading={toggleBusy}>
          {prod.is_active ? "Desactivar" : "Activar"}
        </Button>
      </div>
      {toggleError ? <ErrorAlert error={toggleError} /> : null}
      {deleteError ? <ErrorAlert error={deleteError} /> : null}

      <Card title="Parámetros">
        <div className="stack">
          {prod.parameters.length === 0 ? (
            <p className="muted">Aún no hay parámetros definidos.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Nombre visible</th>
                    <th>Tipo</th>
                    <th>Límites</th>
                    <th>Predeterminado</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {prod.parameters.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.name}</td>
                      <td>{p.display_name}</td>
                      <td>{p.data_type}</td>
                      <td className="num">
                        {p.min_value ?? "—"} .. {p.max_value ?? "—"} (paso {p.step_value ?? "—"})
                      </td>
                      <td className="num">
                        {p.default_value !== null && p.default_value !== undefined
                          ? String(p.default_value)
                          : "—"}
                      </td>
                      <td>
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setDeleteTarget({ kind: "parameter", id: p.id, label: p.name })
                          }
                        >
                          Eliminar
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <form onSubmit={handleAddParameter} className="form-grid" noValidate>
            <Input
              label="Nombre del parámetro"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              required
              error={pErrors.name}
            />
            <Input
              label="Nombre visible"
              value={pDisplay}
              onChange={(e) => setPDisplay(e.target.value)}
              required
              error={pErrors.display_name}
            />
            <div className="field">
              <label className="field-label" htmlFor="new-param-type">
                Tipo de dato
              </label>
              <select
                id="new-param-type"
                className="input"
                value={pType}
                onChange={(e) => {
                  setPType(e.target.value as "NUMBER" | "INTEGER" | "ENUM" | "BOOLEAN");
                  setPDefault("");
                }}
              >
                <option value="NUMBER">NUMBER</option>
                <option value="INTEGER">INTEGER</option>
                <option value="ENUM">ENUM</option>
                <option value="BOOLEAN">BOOLEAN</option>
              </select>
            </div>
            {pType === "NUMBER" || pType === "INTEGER" ? (
              <>
                <Input
                  label="Mínimo"
                  value={pMin}
                  onChange={(e) => setPMin(e.target.value)}
                  inputMode="decimal"
                  error={pErrors.min_value}
                />
                <Input
                  label="Máximo"
                  value={pMax}
                  onChange={(e) => setPMax(e.target.value)}
                  inputMode="decimal"
                  error={pErrors.max_value}
                />
                <Input
                  label="Paso"
                  value={pStep}
                  onChange={(e) => setPStep(e.target.value)}
                  inputMode="decimal"
                  error={pErrors.step_value}
                />
                <Input
                  label="Unidad"
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value)}
                  error={pErrors.unit}
                />
              </>
            ) : null}
            {pType === "ENUM" ? (
              <Input
                label="Opciones"
                value={pOptions}
                onChange={(e) => setPOptions(e.target.value)}
                placeholder="roble=Roble, pino=Pino"
                hint="Pares valor=Etiqueta separados por comas. La etiqueta usa el valor si se omite."
                required
                error={pErrors.options}
              />
            ) : null}
            {pType === "BOOLEAN" ? (
              <div className="field">
                <label className="field-label" htmlFor="new-param-default">
                  Predeterminado
                </label>
                <select
                  id="new-param-default"
                  className="input"
                  value={pDefault}
                  onChange={(e) => setPDefault(e.target.value)}
                  aria-invalid={pErrors.default_value ? true : undefined}
                >
                  <option value="">Sin valor predeterminado</option>
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
                {pErrors.default_value ? (
                  <p className="field-error">{pErrors.default_value}</p>
                ) : null}
              </div>
            ) : (
              <Input
                label="Predeterminado"
                value={pDefault}
                onChange={(e) => setPDefault(e.target.value)}
                hint={pType === "ENUM" ? "Uno de los valores de las opciones." : undefined}
                error={pErrors.default_value}
              />
            )}
            <Input
              label="Parámetro de Inventor"
              value={pInventor}
              onChange={(e) => setPInventor(e.target.value)}
              error={pErrors.inventor_parameter_name}
            />
            <div className="row-actions">
              <Button type="submit" loading={pBusy}>
                Agregar parámetro
              </Button>
            </div>
          </form>
          {pError ? <ErrorAlert error={pError} /> : null}
        </div>
      </Card>

      <Card title="Estructura de producción (DAG y operaciones)">
        {structure.status === "loading" ? (
          <Spinner label="Cargando estructura de producción" />
        ) : structure.status === "error" ? (
          <ErrorAlert error={structure.error} />
        ) : (
          <div className="stack">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Operación</th>
                    <th>Tipo</th>
                    <th>Origen</th>
                    <th>Duración (días)</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {structure.data.operations.map((op) => (
                    <tr key={op.id}>
                      <td>{op.name}</td>
                      <td>{op.operation_type}</td>
                      <td>{op.duration_source}</td>
                      <td className="num">{op.duration_days ?? "—"}</td>
                      <td>
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setDeleteTarget({ kind: "operation", id: op.id, label: op.name })
                          }
                        >
                          Eliminar
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={handleAddOperation} className="form-grid" noValidate>
              <Input
                label="Nombre de la operación"
                value={opName}
                onChange={(e) => setOpName(e.target.value)}
                required
                error={opErrors.name}
              />
              <div className="field">
                <label className="field-label" htmlFor="op-type">
                  Tipo de operación
                </label>
                <select
                  id="op-type"
                  className="input"
                  value={opType}
                  onChange={(e) =>
                    setOpType(
                      e.target.value as "FABRICATION" | "ASSEMBLY" | "PACKAGING" | "TRANSPORTATION",
                    )
                  }
                >
                  <option value="FABRICATION">FABRICATION</option>
                  <option value="ASSEMBLY">ASSEMBLY</option>
                  <option value="PACKAGING">PACKAGING</option>
                  <option value="TRANSPORTATION">TRANSPORTATION</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="op-source">
                  Origen de la duración
                </label>
                <select
                  id="op-source"
                  className="input"
                  value={opSource}
                  onChange={(e) => setOpSource(e.target.value as "FIXED" | "TRANSPORT_RATE")}
                >
                  <option value="FIXED">FIXED</option>
                  <option value="TRANSPORT_RATE">TRANSPORT_RATE</option>
                </select>
              </div>
              {opSource === "FIXED" ? (
                <Input
                  label="Duración (días)"
                  value={opDuration}
                  onChange={(e) => setOpDuration(e.target.value)}
                  error={opErrors.duration_days}
                />
              ) : null}
              <div className="row-actions">
                <Button type="submit" loading={opBusy}>
                  Agregar operación
                </Button>
              </div>
            </form>
            {opError ? <ErrorAlert error={opError} /> : null}

            <h3>Dependencias</h3>
            {structure.data.dependencies.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Predecesora</th>
                      <th>Sucesora</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {structure.data.dependencies.map((dep) => {
                      const pred = structure.data.operations.find(
                        (o) => o.id === dep.predecessor_operation_id,
                      );
                      const succ = structure.data.operations.find(
                        (o) => o.id === dep.successor_operation_id,
                      );
                      return (
                        <tr key={dep.id}>
                          <td>{pred?.name ?? dep.predecessor_operation_id}</td>
                          <td>{succ?.name ?? dep.successor_operation_id}</td>
                          <td>
                            <Button
                              variant="ghost"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: "dependency",
                                  id: dep.id,
                                  label: `${pred?.name ?? "op"} -> ${succ?.name ?? "op"}`,
                                })
                              }
                            >
                              Eliminar
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">Aún no hay dependencias.</p>
            )}

            <form onSubmit={handleAddDependency} className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="pred-op">
                  Predecesora
                </label>
                <select
                  id="pred-op"
                  className="input"
                  value={predId}
                  onChange={(e) => setPredId(e.target.value)}
                >
                  <option value="">Selecciona una operación</option>
                  {structure.data.operations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="succ-op">
                  Sucesora
                </label>
                <select
                  id="succ-op"
                  className="input"
                  value={succId}
                  onChange={(e) => setSuccId(e.target.value)}
                >
                  <option value="">Selecciona una operación</option>
                  {structure.data.operations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="row-actions">
                <Button type="submit" loading={depBusy} disabled={!predId || !succId}>
                  Agregar dependencia
                </Button>
              </div>
            </form>
            {depError ? <ErrorAlert error={depError} /> : null}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Confirmar eliminación"
        message={
          deleteTarget
            ? `¿Seguro que quieres eliminar ${DELETE_KIND_LABELS[deleteTarget.kind]} "${deleteTarget.label}"? Esta acción queda registrada en la auditoría y no se puede deshacer.`
            : ""
        }
        confirmLabel="Eliminar"
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/** Parses "oak=Oak, pine=Pine" into enum options. Empty entries are dropped. */
export function parseEnumOptions(text: string): { value: string; label: string }[] {
  return text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const index = part.indexOf("=");
      const value = (index === -1 ? part : part.slice(0, index)).trim();
      const label = index === -1 ? "" : part.slice(index + 1).trim();
      return { value, label: label || value };
    });
}
