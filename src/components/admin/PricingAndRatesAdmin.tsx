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
      <h1>Rates &amp; pricing parameters</h1>

      {hasPlaceholderZeros ? (
        <Alert variant="info" title="Placeholder zero pricing parameters active">
          <p>
            One or more pricing parameters are currently 0 or unconfigured. Quotations calculated
            with zero/missing parameters are flagged as unconfigured.
          </p>
        </Alert>
      ) : null}

      <Card title="Pricing parameters (append-only)">
        {pricing.status === "loading" ? (
          <Spinner label="Loading pricing parameters" />
        ) : pricing.status === "error" ? (
          <ErrorAlert error={pricing.error} />
        ) : (
          <div className="stack">
            <form onSubmit={handleAddParam} className="form-grid" noValidate>
              <div className="field">
                <label className="field-label" htmlFor="pricing-key">
                  Parameter key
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
                label="Value"
                value={paramValue}
                onChange={(e) => setParamValue(e.target.value)}
                placeholder="25.00"
                required
                error={paramErrors.value}
              />
              <Input
                label="Effective from (optional ISO-8601 UTC)"
                value={paramEffective}
                onChange={(e) => setParamEffective(e.target.value)}
                error={paramErrors.effective_from}
              />
              <div className="row-actions">
                <Button type="submit" loading={paramBusy} disabled={!selectedKey}>
                  Append parameter value
                </Button>
              </div>
            </form>
            {paramError ? <ErrorAlert error={paramError} /> : null}

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>Current value</th>
                    <th>Effective from</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pricing.data.items.map((item) => (
                    <tr key={item.key}>
                      <td className="mono">{item.key}</td>
                      <td className="num">{item.current ? item.current.value : "Unset"}</td>
                      <td>{item.current ? formatDateTime(item.current.effective_from) : "—"}</td>
                      <td>
                        {item.current === null || item.current.value === "0"
                          ? "Placeholder zero"
                          : "Configured"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      <Card title="Transport rates">
        <div className="stack">
          <form onSubmit={handleUpsertRate} className="form-grid" noValidate>
            <Input
              label="Country code (ISO-2)"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              maxLength={2}
              required
              error={rateErrors.country_code}
            />
            <Input
              label="Region code (blank for country default)"
              value={regionCode}
              onChange={(e) => setRegionCode(e.target.value)}
              error={rateErrors.region_code}
            />
            <Input
              label="Duration (working days, blank if unknown)"
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              error={rateErrors.duration_days}
            />
            <Input
              label="Price (blank if unconfigured)"
              value={ratePrice}
              onChange={(e) => setRatePrice(e.target.value)}
              error={rateErrors.price}
            />
            <Input
              label="Currency"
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
              <span>Active</span>
            </label>
            <div className="row-actions">
              <Button type="submit" loading={rateBusy}>
                Save transport rate
              </Button>
            </div>
          </form>
          {rateError ? <ErrorAlert error={rateError} /> : null}

          {rates.status === "loading" ? (
            <Spinner label="Loading transport rates" />
          ) : rates.status === "error" ? (
            <ErrorAlert error={rates.error} />
          ) : rates.data.length === 0 ? (
            <p className="muted">No transport rates configured.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Country</th>
                    <th>Region</th>
                    <th>Duration (days)</th>
                    <th>Price</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rates.data.map((rate) => (
                    <tr key={rate.id}>
                      <td className="mono">{rate.country_code}</td>
                      <td>{rate.region_code ?? "Default"}</td>
                      <td className="num">{rate.duration_days ?? "Unknown"}</td>
                      <td className="num">
                        {rate.price !== null ? formatMoney(rate.price, rate.currency) : "Unset"}
                      </td>
                      <td>{rate.is_active ? "Active" : "Inactive"}</td>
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
