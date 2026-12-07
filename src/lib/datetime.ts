"use client";
import { useEffect, useState } from "react";
/**
 * Display helpers for dates from the API. They only format. The delivery date and the
 * expiry instant are decided by the backend and are never calculated here.
 */
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Formats an ISO date ("2026-12-09") in the given locale. Falls back to the raw text. */
export function formatDateOnly(value: string, locale = "es"): string {
  const match = DATE_ONLY.exec(value);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  // A plain date has no time zone: format it as UTC so it never shifts to the previous day.
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(date);
}
/** Formats an ISO timestamp in the browser time zone, including the zone name. */
export function formatDateTimeWithZone(value: string, locale = "es"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    // dateStyle and timeStyle cannot be combined with timeZoneName, so the fields are explicit.
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}
/** Formats an ISO timestamp as a short local date and time (history lists). */
export function formatDateTime(value: string, locale = "es"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}
export interface Countdown {
  expired: boolean;
  /** For example "6 días 23 horas" or "12 minutos". Empty when expired. */
  text: string;
}
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
function unit(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
/** Time left until `expiresAt` according to the browser clock. Display only. */
export function countdownUntil(expiresAt: string, nowMs: number): Countdown {
  const target = Date.parse(expiresAt);
  if (Number.isNaN(target)) return { expired: false, text: "" };
  const left = target - nowMs;
  if (left <= 0) return { expired: true, text: "" };
  const days = Math.floor(left / DAY);
  const hours = Math.floor((left % DAY) / HOUR);
  const minutes = Math.floor((left % HOUR) / MINUTE);
  if (days > 0)
    return { expired: false, text: `${unit(days, "día", "días")} ${unit(hours, "hora", "horas")}` };
  if (hours > 0)
    return {
      expired: false,
      text: `${unit(hours, "hora", "horas")} ${unit(minutes, "minuto", "minutos")}`,
    };
  return { expired: false, text: unit(Math.max(minutes, 1), "minuto", "minutos") };
}
/** Current time in ms, refreshed every `intervalMs`. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
