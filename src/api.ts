import { dispatchApiGet, dispatchApiSend } from "./local/engine";

export type Money = { paise: number; rupees: number };

export async function apiGet<T>(path: string): Promise<T> {
  await Promise.resolve();
  return dispatchApiGet(path) as T;
}

export async function apiSend<T>(
  path: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown
): Promise<T> {
  await Promise.resolve();
  return dispatchApiSend(method, path, body) as T;
}

export function formatInr(m: number | { rupees: number; paise?: number }): string {
  const rupees = typeof m === "number" ? m : m.rupees;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
