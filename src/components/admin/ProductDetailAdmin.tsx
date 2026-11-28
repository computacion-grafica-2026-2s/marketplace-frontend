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

export function ProductDetailAdmin({ productId }: { productId: string }) {
  const [prodReloadKey, setProdReloadKey] = useState(0);
  const [structReloadKey, setStructReloadKey] = useState(0);
  const product = useResource(`admin:product:${productId}:${prodReloadKey}`, (signal) =>
    getAdminProduct(productId, signal),
  );
  const structure = useResource(`admin:production:${productId}:${structReloadKey}`, (signal) =>
    getProductionStructure(productId, signal),
  );

  // Add parameter state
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

  // Add operation state
  const [opName, setOpName] = useState("");
  const [opType, setOpType] = useState<"FABRICATION" | "ASSEMBLY" | "PACKAGING" | "TRANSPORTATION">(
    "ASSEMBLY",
  );
  const [opSource, setOpSource] = useState<"FIXED" | "TRANSPORT_RATE">("FIXED");
  const [opDuration, setOpDuration] = useState("1");
  const [opBusy, setOpBusy] = useState(false);
  const [opError, setOpError] = useState<unknown>(null);

  // Add dependency state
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
  if (!prod) return <Spinner label="Loading product" />;

  return (
    <div className="stack">
      <div className="row-actions">
        <Link href="/admin/products">← All products</Link>
      </div>
      <div className="row-actions">
        <h1>
          {prod.name} (<span className="mono">{prod.code}</span>)
        </h1>
        <Button variant="secondary" onClick={handleToggleActive} loading={toggleBusy}>
          {prod.is_active ? "Deactivate" : "Activate"}
        </Button>
      </div>
      {toggleError ? <ErrorAlert error={toggleError} /> : null}
      {deleteError ? <ErrorAlert error={deleteError} /> : null}

      <Card title="Parameters">
        <div className="stack">
          {prod.parameters.length === 0 ? (
            <p className="muted">No parameters defined yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Display name</th>
                    <th>Type</th>
                    <th>Limits</th>
                    <th>Default</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {prod.parameters.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.name}</td>
                      <td>{p.display_name}</td>
                      <td>{p.data_type}</td>
                      <td className="num">
                        {p.min_value ?? "—"} .. {p.max_value ?? "—"} (step {p.step_value ?? "—"})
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
                          Delete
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
              label="Parameter name"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              required
              error={pErrors.name}
            />
            <Input
              label="Display name"
              value={pDisplay}
              onChange={(e) => setPDisplay(e.target.value)}
              required
              error={pErrors.display_name}
            />
            <div className="field">
              <label className="field-label" htmlFor="new-param-type">
                Data type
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
                  label="Min"
                  value={pMin}
                  onChange={(e) => setPMin(e.target.value)}
                  inputMode="decimal"
                  error={pErrors.min_value}
                />
                <Input
                  label="Max"
                  value={pMax}
                  onChange={(e) => setPMax(e.target.value)}
                  inputMode="decimal"
                  error={pErrors.max_value}
                />
                <Input
                  label="Step"
                  value={pStep}
                  onChange={(e) => setPStep(e.target.value)}
                  inputMode="decimal"
                  error={pErrors.step_value}
                />
                <Input
                  label="Unit"
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value)}
                  error={pErrors.unit}
                />
              </>
            ) : null}
            {pType === "ENUM" ? (
              <Input
                label="Options"
                value={pOptions}
                onChange={(e) => setPOptions(e.target.value)}
                placeholder="oak=Oak, pine=Pine"
                hint="Comma-separated value=Label pairs. The label defaults to the value."
                required
                error={pErrors.options}
              />
            ) : null}
            {pType === "BOOLEAN" ? (
              <div className="field">
                <label className="field-label" htmlFor="new-param-default">
                  Default
                </label>
                <select
                  id="new-param-default"
                  className="input"
                  value={pDefault}
                  onChange={(e) => setPDefault(e.target.value)}
                  aria-invalid={pErrors.default_value ? true : undefined}
                >
                  <option value="">No default</option>
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
                {pErrors.default_value ? (
                  <p className="field-error">{pErrors.default_value}</p>
                ) : null}
              </div>
            ) : (
              <Input
                label="Default"
                value={pDefault}
                onChange={(e) => setPDefault(e.target.value)}
                hint={pType === "ENUM" ? "One of the option values." : undefined}
                error={pErrors.default_value}
              />
            )}
            <Input
              label="Inventor parameter"
              value={pInventor}
              onChange={(e) => setPInventor(e.target.value)}
              error={pErrors.inventor_parameter_name}
            />
            <div className="row-actions">
              <Button type="submit" loading={pBusy}>
                Add parameter
              </Button>
            </div>
          </form>
          {pError ? <ErrorAlert error={pError} /> : null}
        </div>
      </Card>

      <Card title="Production structure (DAG & operations)">
        {structure.status === "loading" ? (
          <Spinner label="Loading production structure" />
        ) : structure.status === "error" ? (
          <ErrorAlert error={structure.error} />
        ) : (
          <div className="stack">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Operation</th>
                    <th>Type</th>
                    <th>Source</th>
                    <th>Duration (days)</th>
                    <th>Action</th>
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
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={handleAddOperation} className="form-grid" noValidate>
              <Input
                label="Operation name"
                value={opName}
                onChange={(e) => setOpName(e.target.value)}
                required
                error={opErrors.name}
              />
              <div className="field">
                <label className="field-label" htmlFor="op-type">
                  Operation type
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
                  Duration source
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
                  label="Duration (days)"
                  value={opDuration}
                  onChange={(e) => setOpDuration(e.target.value)}
                  error={opErrors.duration_days}
                />
              ) : null}
              <div className="row-actions">
                <Button type="submit" loading={opBusy}>
                  Add operation
                </Button>
              </div>
            </form>
            {opError ? <ErrorAlert error={opError} /> : null}

            <h3>Dependencies</h3>
            {structure.data.dependencies.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Predecessor</th>
                      <th>Successor</th>
                      <th>Action</th>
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
                              Delete
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">No dependencies yet.</p>
            )}

            <form onSubmit={handleAddDependency} className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="pred-op">
                  Predecessor
                </label>
                <select
                  id="pred-op"
                  className="input"
                  value={predId}
                  onChange={(e) => setPredId(e.target.value)}
                >
                  <option value="">Select operation</option>
                  {structure.data.operations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="succ-op">
                  Successor
                </label>
                <select
                  id="succ-op"
                  className="input"
                  value={succId}
                  onChange={(e) => setSuccId(e.target.value)}
                >
                  <option value="">Select operation</option>
                  {structure.data.operations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="row-actions">
                <Button type="submit" loading={depBusy} disabled={!predId || !succId}>
                  Add dependency
                </Button>
              </div>
            </form>
            {depError ? <ErrorAlert error={depError} /> : null}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Confirm deletion"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.kind} "${deleteTarget.label}"? This action is audited and cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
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
