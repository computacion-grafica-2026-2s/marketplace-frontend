"use client";

import { useState, type FormEvent } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import {
  adjustInventory,
  createMaterial,
  createMaterialPrice,
  listAdminMaterials,
  listMaterialPrices,
  updateMaterial,
} from "@/lib/api/admin";
import type { MaterialAdminResponse } from "@/lib/api/types";
import { formatDateTime } from "@/lib/datetime";
import { formatMoney } from "@/lib/money";
import { useResource } from "@/lib/useResource";
import { extractFieldErrors } from "./adminErrors";

const PAGE_SIZE = 20;

export function MaterialPricesPanel({
  material,
  onChanged,
}: {
  material: MaterialAdminResponse;
  onChanged: () => void;
}) {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const prices = useResource(`admin:prices:${material.id}:${page}:${reloadKey}`, (signal) =>
    listMaterialPrices(material.id, { page, pageSize: 10 }, signal),
  );

  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState(material.current_price?.currency ?? "USD");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  const fieldErrors = extractFieldErrors(error);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await createMaterialPrice({
        material_id: material.id,
        unit_price: price.trim(),
        currency: currency.trim().toUpperCase(),
        effective_from: effectiveFrom.trim() || undefined,
      });
      setPrice("");
      setEffectiveFrom("");
      setSaved(true);
      setReloadKey((k) => k + 1);
      onChanged();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={`Historial de precios — ${material.code} (${material.name})`}>
      <div className="stack">
        <p className="muted">
          Los precios solo se agregan. Añadir un nuevo precio registra una nueva fila con fecha de
          vigencia y nunca modifica las filas existentes.
        </p>

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <Input
            label="Nuevo precio unitario"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="3.25"
            required
            error={fieldErrors.unit_price ?? fieldErrors.price}
          />
          <Input
            label="Moneda"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            maxLength={3}
            required
            error={fieldErrors.currency}
          />
          <Input
            label="Vigente desde (opcional, ISO-8601 UTC)"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
            placeholder="2026-12-01T00:00:00Z"
            error={fieldErrors.effective_from}
          />
          <div className="row-actions">
            <Button type="submit" loading={busy}>
              Agregar nuevo precio
            </Button>
          </div>
        </form>

        {saved ? (
          <Alert variant="success" title="Precio registrado">
            <p>Se agregó la nueva entrada de precio.</p>
          </Alert>
        ) : null}
        {error ? <ErrorAlert error={error} /> : null}

        {prices.status === "loading" ? (
          <Spinner label="Cargando historial de precios" />
        ) : prices.status === "error" ? (
          <ErrorAlert error={prices.error} />
        ) : prices.data.items.length === 0 ? (
          <p className="muted">Aún no hay precios registrados para este material.</p>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Precio</th>
                    <th>Vigente desde</th>
                    <th>Creado el</th>
                  </tr>
                </thead>
                <tbody>
                  {prices.data.items.map((item) => (
                    <tr key={item.id}>
                      <td className="num">{formatMoney(item.unit_price, item.currency)}</td>
                      <td>{formatDateTime(item.effective_from)}</td>
                      <td>{formatDateTime(item.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <Button
                variant="secondary"
                onClick={() => setPage((p) => p - 1)}
                disabled={page <= 1}
              >
                Anterior
              </Button>
              <span>
                Página {prices.data.page} ({prices.data.total})
              </span>
              <Button
                variant="secondary"
                onClick={() => setPage((p) => p + 1)}
                disabled={page * prices.data.page_size >= prices.data.total}
              >
                Siguiente
              </Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

export function InventoryAdjustForm({
  material,
  onAdjusted,
}: {
  material: MaterialAdminResponse;
  onAdjusted: () => void;
}) {
  const [onHand, setOnHand] = useState(material.on_hand_quantity);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  const fieldErrors = extractFieldErrors(error);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await adjustInventory(material.id, {
        new_on_hand_quantity: onHand.trim(),
        reason: reason.trim(),
      });
      setReason("");
      setSaved(true);
      onAdjusted();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={`Ajustar inventario — ${material.code}`}>
      <div className="stack">
        <p>
          Mínimo reservado: <strong className="num">{material.reserved_quantity}</strong>{" "}
          {material.unit} (la cantidad en existencia no puede ser menor que la reservada).
          Disponible actual: <strong className="num">{material.available_quantity}</strong>{" "}
          {material.unit}.
        </p>
        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <Input
            label={`Nueva cantidad en existencia (${material.unit})`}
            value={onHand}
            onChange={(e) => setOnHand(e.target.value)}
            required
            error={fieldErrors.new_on_hand_quantity ?? fieldErrors.on_hand_quantity}
          />
          <Input
            label="Motivo (obligatorio)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            error={fieldErrors.reason}
          />
          <div className="row-actions">
            <Button type="submit" loading={busy}>
              Guardar inventario
            </Button>
          </div>
        </form>
        {saved ? (
          <Alert variant="success" title="Inventario actualizado">
            <p>La cantidad en existencia se actualizó y quedó registrada en la auditoría.</p>
          </Alert>
        ) : null}
        {error ? <ErrorAlert error={error} /> : null}
      </div>
    </Card>
  );
}

export function MaterialsAdmin() {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const reloadMaterials = () => setReloadKey((k) => k + 1);
  const materials = useResource(`admin:materials:${page}:${reloadKey}`, (signal) =>
    listAdminMaterials({ page, pageSize: PAGE_SIZE }, signal),
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panelMode, setPanelMode] = useState<"prices" | "inventory" | "edit" | null>(null);

  // Create form
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("kg");
  const [leadTime, setLeadTime] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);

  // Edit form
  const [editName, setEditName] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [editLeadTime, setEditLeadTime] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<unknown>(null);

  const createFieldErrors = extractFieldErrors(createError);
  const editFieldErrors = extractFieldErrors(editError);

  // Keep the open panel mounted while the list reloads after a save, so its success message
  // and its own pagination survive. The previous page's data is used until the reload ends.
  const materialItems =
    materials.status === "ready"
      ? materials.data.items
      : materials.status === "loading"
        ? (materials.previous?.items ?? [])
        : [];
  const selectedMaterial = materialItems.find((m) => m.id === selectedId) ?? null;

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setCreateBusy(true);
    setCreateError(null);
    try {
      await createMaterial({
        code: code.trim(),
        name: name.trim(),
        unit: unit.trim(),
        procurement_lead_time_days: leadTime.trim() ? leadTime.trim() : null,
        is_active: true,
      });
      setCode("");
      setName("");
      setLeadTime("");
      reloadMaterials();
    } catch (err) {
      setCreateError(err);
    } finally {
      setCreateBusy(false);
    }
  }

  function openEdit(material: MaterialAdminResponse) {
    setSelectedId(material.id);
    setPanelMode("edit");
    setEditName(material.name);
    setEditUnit(material.unit);
    setEditLeadTime(material.procurement_lead_time_days ?? "");
    setEditActive(material.is_active);
    setEditError(null);
  }

  async function handleEdit(event: FormEvent) {
    event.preventDefault();
    if (!selectedMaterial) return;
    setEditBusy(true);
    setEditError(null);
    try {
      await updateMaterial(selectedMaterial.id, {
        name: editName.trim(),
        unit: editUnit.trim(),
        procurement_lead_time_days: editLeadTime.trim() ? editLeadTime.trim() : null,
        is_active: editActive,
      });
      setPanelMode(null);
      reloadMaterials();
    } catch (err) {
      setEditError(err);
    } finally {
      setEditBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>Materiales e inventario</h1>

      <Card title="Crear material">
        <form onSubmit={handleCreate} className="form-grid" noValidate>
          <Input
            label="Código"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="STEEL_SHEET"
            required
            error={createFieldErrors.code}
          />
          <Input
            label="Nombre"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Lámina de acero"
            required
            error={createFieldErrors.name}
          />
          <Input
            label="Unidad"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            required
            error={createFieldErrors.unit}
          />
          <Input
            label="Plazo de aprovisionamiento (días, opcional)"
            value={leadTime}
            onChange={(e) => setLeadTime(e.target.value)}
            placeholder="3"
            error={createFieldErrors.procurement_lead_time_days}
          />
          <div className="row-actions">
            <Button type="submit" loading={createBusy}>
              Crear material
            </Button>
          </div>
        </form>
        {createError ? <ErrorAlert error={createError} /> : null}
      </Card>

      {materials.status === "loading" ? (
        <Spinner label="Cargando materiales" />
      ) : materials.status === "error" ? (
        <ErrorAlert error={materials.error} />
      ) : materials.data.items.length === 0 ? (
        <div className="row-actions">
          <p className="muted">No se encontraron materiales.</p>
          {page > 1 ? (
            <Button variant="secondary" onClick={() => setPage(1)}>
              Volver a la primera página
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Nombre</th>
                  <th>En existencia</th>
                  <th>Reservado</th>
                  <th>Disponible</th>
                  <th>Plazo (días)</th>
                  <th>Precio actual</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {materials.data.items.map((mat) => (
                  <tr key={mat.id}>
                    <td className="mono">{mat.code}</td>
                    <td>{mat.name}</td>
                    <td className="num">
                      {mat.on_hand_quantity} {mat.unit}
                    </td>
                    <td className="num">{mat.reserved_quantity}</td>
                    <td className="num">{mat.available_quantity}</td>
                    <td className="num">{mat.procurement_lead_time_days ?? "Desconocido"}</td>
                    <td className="num">
                      {mat.current_price
                        ? formatMoney(mat.current_price.unit_price, mat.current_price.currency)
                        : "Falta"}
                    </td>
                    <td>{mat.is_active ? "Activo" : "Inactivo"}</td>
                    <td>
                      <div className="row-actions">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setSelectedId(mat.id);
                            setPanelMode("prices");
                          }}
                        >
                          Precios
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setSelectedId(mat.id);
                            setPanelMode("inventory");
                          }}
                        >
                          Ajustar inventario
                        </Button>
                        <Button variant="ghost" onClick={() => openEdit(mat)}>
                          Editar
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <Button variant="secondary" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
              Anterior
            </Button>
            <span>
              Página {materials.data.page} ({materials.data.total} materiales)
            </span>
            <Button
              variant="secondary"
              onClick={() => setPage((p) => p + 1)}
              disabled={page * materials.data.page_size >= materials.data.total}
            >
              Siguiente
            </Button>
          </div>
        </>
      )}

      {selectedMaterial && panelMode === "prices" ? (
        <MaterialPricesPanel
          key={`prices-${selectedMaterial.id}`}
          material={selectedMaterial}
          onChanged={reloadMaterials}
        />
      ) : null}

      {selectedMaterial && panelMode === "inventory" ? (
        <InventoryAdjustForm
          key={`inv-${selectedMaterial.id}`}
          material={selectedMaterial}
          onAdjusted={reloadMaterials}
        />
      ) : null}

      {selectedMaterial && panelMode === "edit" ? (
        <Card title={`Editar material — ${selectedMaterial.code}`}>
          <form onSubmit={handleEdit} className="form-grid" noValidate>
            <Input
              label="Nombre"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              error={editFieldErrors.name}
            />
            <Input
              label="Unidad"
              value={editUnit}
              onChange={(e) => setEditUnit(e.target.value)}
              required
              error={editFieldErrors.unit}
            />
            <Input
              label="Plazo (días)"
              value={editLeadTime}
              onChange={(e) => setEditLeadTime(e.target.value)}
              error={editFieldErrors.procurement_lead_time_days}
            />
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
              />
              <span>Activo</span>
            </label>
            <div className="row-actions">
              <Button type="submit" loading={editBusy}>
                Guardar cambios
              </Button>
              <Button variant="secondary" onClick={() => setPanelMode(null)}>
                Cancelar
              </Button>
            </div>
          </form>
          {editError ? <ErrorAlert error={editError} /> : null}
        </Card>
      ) : null}
    </div>
  );
}
