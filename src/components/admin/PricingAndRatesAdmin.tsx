"use client";

import { useState, type FormEvent } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import {
  createPricingParameter,
  listPricingParameters,
  listTransportRates,
  upsertTransportRate,
} from "@/lib/api/admin";
import { formatDateTime } from "@/lib/datetime";
import { formatMoney } from "@/lib/money";
import { useResource } from "@/lib/useResource";
import { extractFieldErrors } from "./adminErrors";

export function PricingAndRatesAdmin() {
  const [pricingReloadKey, setPricingReloadKey] = useState(0);
  const [ratesReloadKey, setRatesReloadKey] = useState(0);
  const pricing = useResource(`admin:pricing-parameters:${pricingReloadKey}`, (signal) =>
    listPricingParameters(signal),
  );
  const rates = useResource(`admin:transport-rates:${ratesReloadKey}`, (signal) =>
    listTransportRates(signal),
  );

  // Pricing parameter form
  const [paramKey, setParamKey] = useState("");
  const [paramValue, setParamValue] = useState("");
  const [paramEffective, setParamEffective] = useState("");
  const [paramBusy, setParamBusy] = useState(false);
  const [paramError, setParamError] = useState<unknown>(null);

  // Transport rate form
  const [countryCode, setCountryCode] = useState("CO");
  const [regionCode, setRegionCode] = useState("");
  const [durationDays, setDurationDays] = useState("");
  const [ratePrice, setRatePrice] = useState("");
  const [rateCurrency, setRateCurrency] = useState("USD");
  const [rateActive, setRateActive] = useState(true);
  const [rateBusy, setRateBusy] = useState(false);
  const [rateError, setRateError] = useState<unknown>(null);

  const paramErrors = extractFieldErrors(paramError);
  const rateErrors = extractFieldErrors(rateError);

  const hasPlaceholderZeros =
    pricing.status === "ready" &&
    pricing.data.items.some((item) => item.current === null || item.current.value === "0");

  // The keys come from the API. Until the admin picks one, the first listed key is selected,
  // so the submitted key always matches what the select shows.
  const pricingKeys = pricing.status === "ready" ? pricing.data.items.map((item) => item.key) : [];
  const selectedKey = pricingKeys.includes(paramKey) ? paramKey : (pricingKeys[0] ?? "");

  async function handleAddParam(event: FormEvent) {
    event.preventDefault();
    if (!selectedKey) return;
    setParamBusy(true);
    setParamError(null);
    try {
      await createPricingParameter({
        key: selectedKey,
        value: paramValue.trim(),
        effective_from: paramEffective.trim() || undefined,
      });
      setParamValue("");
      setParamEffective("");
      setPricingReloadKey((k) => k + 1);
    } catch (err) {
      setParamError(err);
    } finally {
      setParamBusy(false);
    }
  }

  async function handleUpsertRate(event: FormEvent) {
    event.preventDefault();
    setRateBusy(true);
    setRateError(null);
    try {
      await upsertTransportRate({
        country_code: countryCode.trim().toUpperCase(),
        region_code: regionCode.trim() ? regionCode.trim() : null,
        duration_days: durationDays.trim() ? durationDays.trim() : null,
        price: ratePrice.trim() ? ratePrice.trim() : null,
        currency: rateCurrency.trim().toUpperCase(),
        is_active: rateActive,
      });
      setRatesReloadKey((k) => k + 1);
    } catch (err) {
      setRateError(err);
    } finally {
      setRateBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>Tarifas y parámetros de precios</h1>

      {hasPlaceholderZeros ? (
        <Alert variant="info" title="Hay parámetros de precios con valor cero provisional">
          <p>
            Uno o más parámetros de precios están en 0 o sin configurar. Las cotizaciones calculadas
            con parámetros en cero o faltantes se marcan como no configuradas.
          </p>
        </Alert>
      ) : null}

      <Card title="Parámetros de precios (solo se agregan valores)">
        {pricing.status === "loading" ? (
          <Spinner label="Cargando parámetros de precios" />
        ) : pricing.status === "error" ? (
          <ErrorAlert error={pricing.error} />
        ) : (
          <div className="stack">
            <form onSubmit={handleAddParam} className="form-grid" noValidate>
              <div className="field">
                <label className="field-label" htmlFor="pricing-key">
                  Clave del parámetro
                </label>
                <select
                  id="pricing-key"
                  className="input"
                  value={selectedKey}
                  onChange={(e) => setParamKey(e.target.value)}
                >
                  {pricing.data.items.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.key}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="Valor"
                value={paramValue}
                onChange={(e) => setParamValue(e.target.value)}
                placeholder="25.00"
                required
                error={paramErrors.value}
              />
              <Input
                label="Vigente desde (opcional, ISO-8601 UTC)"
                value={paramEffective}
                onChange={(e) => setParamEffective(e.target.value)}
                error={paramErrors.effective_from}
              />
              <div className="row-actions">
                <Button type="submit" loading={paramBusy} disabled={!selectedKey}>
                  Agregar valor del parámetro
                </Button>
              </div>
            </form>
            {paramError ? <ErrorAlert error={paramError} /> : null}

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Clave</th>
                    <th>Valor actual</th>
                    <th>Vigente desde</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {pricing.data.items.map((item) => (
                    <tr key={item.key}>
                      <td className="mono">{item.key}</td>
                      <td className="num">{item.current ? item.current.value : "Sin definir"}</td>
                      <td>{item.current ? formatDateTime(item.current.effective_from) : "—"}</td>
                      <td>
                        {item.current === null || item.current.value === "0"
                          ? "Cero provisional"
                          : "Configurado"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      <Card title="Tarifas de transporte">
        <div className="stack">
          <form onSubmit={handleUpsertRate} className="form-grid" noValidate>
            <Input
              label="Código de país (ISO-2)"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              maxLength={2}
              required
              error={rateErrors.country_code}
            />
            <Input
              label="Código de región (vacío para el valor predeterminado del país)"
              value={regionCode}
              onChange={(e) => setRegionCode(e.target.value)}
              error={rateErrors.region_code}
            />
            <Input
              label="Duración (días hábiles, vacío si se desconoce)"
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              error={rateErrors.duration_days}
            />
            <Input
              label="Precio (vacío si no está configurado)"
              value={ratePrice}
              onChange={(e) => setRatePrice(e.target.value)}
              error={rateErrors.price}
            />
            <Input
              label="Moneda"
              value={rateCurrency}
              onChange={(e) => setRateCurrency(e.target.value)}
              maxLength={3}
              required
              error={rateErrors.currency}
            />
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={rateActive}
                onChange={(e) => setRateActive(e.target.checked)}
              />
              <span>Activo</span>
            </label>
            <div className="row-actions">
              <Button type="submit" loading={rateBusy}>
                Guardar tarifa de transporte
              </Button>
            </div>
          </form>
          {rateError ? <ErrorAlert error={rateError} /> : null}

          {rates.status === "loading" ? (
            <Spinner label="Cargando tarifas de transporte" />
          ) : rates.status === "error" ? (
            <ErrorAlert error={rates.error} />
          ) : rates.data.length === 0 ? (
            <p className="muted">No hay tarifas de transporte configuradas.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>País</th>
                    <th>Región</th>
                    <th>Duración (días)</th>
                    <th>Precio</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {rates.data.map((rate) => (
                    <tr key={rate.id}>
                      <td className="mono">{rate.country_code}</td>
                      <td>{rate.region_code ?? "Predeterminada"}</td>
                      <td className="num">{rate.duration_days ?? "Desconocida"}</td>
                      <td className="num">
                        {rate.price !== null
                          ? formatMoney(rate.price, rate.currency)
                          : "Sin definir"}
                      </td>
                      <td>{rate.is_active ? "Activo" : "Inactivo"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
