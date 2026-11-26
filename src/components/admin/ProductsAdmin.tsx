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
      <h1>Products &amp; parameters</h1>

      <Card title="Create product (inactive by default)">
        <form onSubmit={handleCreate} className="form-grid" noValidate>
          <Input
            label="Code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="NEW_DESK"
            required
            error={fieldErrors.code}
          />
          <Input
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Study desk"
            required
            error={fieldErrors.name}
          />
          <div className="field">
            <label className="field-label" htmlFor="prod-type">
              Product type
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
            label="Inventor template ID (optional)"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            error={fieldErrors.inventor_template_id}
          />
          <Input
            label="Inventor template version (optional)"
            value={templateVersion}
            onChange={(e) => setTemplateVersion(e.target.value)}
            error={fieldErrors.inventor_template_version}
          />
          <div className="row-actions">
            <Button type="submit" loading={busy}>
              Create product
            </Button>
          </div>
        </form>
        {error ? <ErrorAlert error={error} /> : null}
      </Card>

      {products.status === "loading" ? (
        <Spinner label="Loading products" />
      ) : products.status === "error" ? (
        <ErrorAlert error={products.error} />
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Template</th>
                  <th>Status</th>
                  <th>Manage</th>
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
                    <td>{prod.is_active ? "Active" : "Inactive"}</td>
                    <td>
                      <Link href={`/admin/products/${encodeURIComponent(prod.id)}`}>
                        Parameters &amp; structure
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <Button variant="secondary" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
              Previous
            </Button>
            <span>
              Page {products.data.page} ({products.data.total} products)
            </span>
            <Button
              variant="secondary"
              onClick={() => setPage((p) => p + 1)}
              disabled={page * products.data.page_size >= products.data.total}
            >
              Next
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
