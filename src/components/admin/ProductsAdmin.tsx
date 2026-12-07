"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { createAdminProduct, listAdminProducts } from "@/lib/api/admin";
import { useResource } from "@/lib/useResource";
import { extractFieldErrors } from "./adminErrors";

export function ProductsAdmin() {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const products = useResource(`admin:products:${page}:${reloadKey}`, (signal) =>
    listAdminProducts({ page, pageSize: 20 }, signal),
  );

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [productType, setProductType] = useState<"SELLABLE" | "COMPONENT">("SELLABLE");
  const [templateId, setTemplateId] = useState("");
  const [templateVersion, setTemplateVersion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const fieldErrors = extractFieldErrors(error);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createAdminProduct({
        code: code.trim(),
        name: name.trim(),
        product_type: productType,
        inventor_template_id: templateId.trim() || null,
        inventor_template_version: templateVersion.trim() || null,
        is_active: false,
      });
      setCode("");
      setName("");
      setTemplateId("");
      setTemplateVersion("");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>Productos y parámetros</h1>

      <Card title="Crear producto (inactivo por defecto)">
        <form onSubmit={handleCreate} className="form-grid" noValidate>
          <Input
            label="Código"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="NEW_DESK"
            required
            error={fieldErrors.code}
          />
          <Input
            label="Nombre"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Escritorio de estudio"
            required
            error={fieldErrors.name}
          />
          <div className="field">
            <label className="field-label" htmlFor="prod-type">
              Tipo de producto
            </label>
            <select
              id="prod-type"
              className="input"
              value={productType}
              onChange={(e) => setProductType(e.target.value as "SELLABLE" | "COMPONENT")}
            >
              <option value="SELLABLE">SELLABLE</option>
              <option value="COMPONENT">COMPONENT</option>
            </select>
          </div>
          <Input
            label="ID de plantilla de Inventor (opcional)"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            error={fieldErrors.inventor_template_id}
          />
          <Input
            label="Versión de plantilla de Inventor (opcional)"
            value={templateVersion}
            onChange={(e) => setTemplateVersion(e.target.value)}
            error={fieldErrors.inventor_template_version}
          />
          <div className="row-actions">
            <Button type="submit" loading={busy}>
              Crear producto
            </Button>
          </div>
        </form>
        {error ? <ErrorAlert error={error} /> : null}
      </Card>

      {products.status === "loading" ? (
        <Spinner label="Cargando productos" />
      ) : products.status === "error" ? (
        <ErrorAlert error={products.error} />
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Nombre</th>
                  <th>Tipo</th>
                  <th>Plantilla</th>
                  <th>Estado</th>
                  <th>Gestionar</th>
                </tr>
              </thead>
              <tbody>
                {products.data.items.map((prod) => (
                  <tr key={prod.id}>
                    <td className="mono">{prod.code}</td>
                    <td>{prod.name}</td>
                    <td>{prod.product_type}</td>
                    <td className="mono">
                      {prod.inventor_template_id
                        ? `${prod.inventor_template_id}@${prod.inventor_template_version ?? "?"}`
                        : "—"}
                    </td>
                    <td>{prod.is_active ? "Activo" : "Inactivo"}</td>
                    <td>
                      <Link href={`/admin/products/${encodeURIComponent(prod.id)}`}>
                        Parámetros y estructura
                      </Link>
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
              Página {products.data.page} ({products.data.total} productos)
            </span>
            <Button
              variant="secondary"
              onClick={() => setPage((p) => p + 1)}
              disabled={page * products.data.page_size >= products.data.total}
            >
              Siguiente
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
