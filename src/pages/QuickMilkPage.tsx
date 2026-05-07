import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGet, apiSend, formatInr, todayIso } from "../api";
import { RecordedByField } from "../components/RecordedByField";
import { useI18n } from "../i18n/I18nContext";
import { useSupplier } from "../supplier/SupplierContext";

type Farmer = {
  id: number;
  name: string;
  village: string;
  fat_rate_kind?: "advance" | "regular";
};
type ShiftEntry = {
  farmer_id: number;
  liters: number;
  fat_reading: number;
  milk_amount?: { rupees: number; paise: number } | null;
  recorded_by?: string | null;
};
type RateRes = {
  date: string;
  farmer_id: number;
  fat_rate_kind: "advance" | "regular";
  rule_id: number;
  effective_from: string;
  effective_to: string | null;
  rupees_per_fat_point_per_liter: { paise: number; rupees: number };
};

function calcPaise(liters: number, fat: number, ratePaise: number): number {
  return Math.round(liters * fat * ratePaise);
}

export function QuickMilkPage() {
  const { t, tp } = useI18n();
  const { activeOperator } = useSupplier();
  const [date, setDate] = useState(todayIso);
  const [shift, setShift] = useState<"morning" | "evening">("morning");
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [shiftEntries, setShiftEntries] = useState<ShiftEntry[]>([]);
  const [farmerId, setFarmerId] = useState<string>("");
  const [liters, setLiters] = useState("");
  const [fat, setFat] = useState("");
  const [rate, setRate] = useState<RateRes | null>(null);
  const [rateErr, setRateErr] = useState<string | null>(null);
  const [loadingFarmers, setLoadingFarmers] = useState(true);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const refreshShiftEntries = useCallback(async () => {
    try {
      const j = await apiGet<{ entries: ShiftEntry[] }>(
        `/api/collections/shift-values?date=${encodeURIComponent(date)}&shift=${shift}`
      );
      setShiftEntries(j.entries);
    } catch {
      setShiftEntries([]);
    }
  }, [date, shift]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingFarmers(true);
        const j = await apiGet<{ farmers: Farmer[] }>("/api/farmers?activeOnly=true");
        if (!cancelled) setFarmers(j.farmers);
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : t("errLoadFailed"));
      } finally {
        if (!cancelled) setLoadingFarmers(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!farmerId) {
        setRate(null);
        setRateErr(null);
        return;
      }
      try {
        setRateErr(null);
        const r = await apiGet<RateRes>(
          `/api/collections/rate-for-date?date=${encodeURIComponent(date)}&farmer_id=${encodeURIComponent(farmerId)}`
        );
        if (!cancelled) setRate(r);
      } catch (e) {
        if (!cancelled) {
          setRate(null);
          setRateErr(e instanceof Error ? e.message : t("errNoRateDate"));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [date, farmerId, t]);

  useEffect(() => {
    setFarmerId("");
    setLiters("");
    setFat("");
    setOk(null);
    setErr(null);
  }, [date, shift]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingEntries(true);
      try {
        const j = await apiGet<{ entries: ShiftEntry[] }>(
          `/api/collections/shift-values?date=${encodeURIComponent(date)}&shift=${shift}`
        );
        if (!cancelled) setShiftEntries(j.entries);
      } catch {
        if (!cancelled) setShiftEntries([]);
      } finally {
        if (!cancelled) setLoadingEntries(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [date, shift]);

  useEffect(() => {
    if (!farmerId) {
      setLiters("");
      setFat("");
      return;
    }
    const row = shiftEntries.find((e) => e.farmer_id === Number(farmerId));
    if (row) {
      setLiters(row.liters ? String(row.liters) : "");
      setFat(row.fat_reading ? String(row.fat_reading) : "");
    } else {
      setLiters("");
      setFat("");
    }
  }, [farmerId, shiftEntries]);

  const farmerById = useMemo(() => new Map(farmers.map((f) => [f.id, f])), [farmers]);

  const enteredFarmerIds = useMemo(() => new Set(shiftEntries.map((e) => e.farmer_id)), [shiftEntries]);

  /** Same date+shift cannot be picked twice; current selection stays visible while editing that row. */
  const selectableFarmers = useMemo(
    () =>
      farmers.filter((f) => !enteredFarmerIds.has(f.id) || farmerId === String(f.id)),
    [farmers, enteredFarmerIds, farmerId]
  );

  const ratePaise = rate?.rupees_per_fat_point_per_liter.paise ?? 0;
  const litersNum = parseFloat(liters) || 0;
  const fatNum = parseFloat(fat) || 0;
  const linePaise = useMemo(
    () => calcPaise(litersNum, fatNum, ratePaise),
    [litersNum, fatNum, ratePaise]
  );

  async function save() {
    if (!farmerId) {
      setErr(t("errChooseFarmer"));
      return;
    }
    setSaving(true);
    setErr(null);
    setOk(null);
    try {
      await apiSend("/api/collections/shift", "PUT", {
        date,
        shift,
        recorded_by: activeOperator,
        entries: [{ farmer_id: Number(farmerId), liters: litersNum, fat_reading: fatNum }],
      });
      await refreshShiftEntries();
      setFarmerId("");
      setLiters("");
      setFat("");
      setOk(t("quickMilkOkSaved"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("errSaveFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function clearCurrentEntry() {
    if (!farmerId) return;
    setSaving(true);
    setErr(null);
    setOk(null);
    try {
      await apiSend("/api/collections/shift", "PUT", {
        date,
        shift,
        recorded_by: activeOperator,
        entries: [{ farmer_id: Number(farmerId), liters: 0, fat_reading: 0 }],
      });
      await refreshShiftEntries();
      setFarmerId("");
      setLiters("");
      setFat("");
      setOk(t("quickMilkOkRemoved"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("errClearFailed"));
    } finally {
      setSaving(false);
    }
  }

  function startEdit(entry: ShiftEntry) {
    setErr(null);
    setOk(null);
    setFarmerId(String(entry.farmer_id));
    setLiters(entry.liters ? String(entry.liters) : "");
    setFat(entry.fat_reading ? String(entry.fat_reading) : "");
  }

  const listRows = useMemo(() => {
    return shiftEntries.map((e) => {
      const f = farmerById.get(e.farmer_id);
      return {
        ...e,
        name: f?.name ?? `#${e.farmer_id}`,
        village: f?.village ?? "",
      };
    });
  }, [shiftEntries, farmerById]);

  return (
    <div className="w-full space-y-5">
      <header className="w-full border-b border-slate-200/80 pb-3">
        <h1 className="font-display text-xl md:text-2xl font-semibold leading-tight">{t("quickMilkTitle")}</h1>
        <p className="text-slate-600 mt-1 text-sm leading-snug">{t("quickMilkIntro")}</p>
      </header>

      {/* Full-width form band */}
      <div className="w-full rounded-xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="border-b border-slate-100 bg-cream-dark/30 px-3 py-2 md:px-5">
          <h2 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-600">
            {t("quickMilkNewEntry")}
          </h2>
        </div>

        <div className="p-3 md:p-5 lg:p-6">
          {/* Single full-width column — no side column so the form uses the whole content area */}
          <div className="w-full max-w-none space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <RecordedByField className="block text-sm min-w-[12rem]" />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 md:gap-5 w-full lg:items-end">
              <label className="block text-sm text-slate-600 min-w-0 lg:col-span-1">
                {t("date")}
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm bg-white"
                />
              </label>
              <div className="min-w-0 lg:col-span-1">
                <span className="text-sm text-slate-600 block mb-1">{t("quickMilkShift")}</span>
                <div className="flex rounded-lg border border-slate-200 bg-white p-1 w-full sm:w-fit">
                  {(["morning", "evening"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setShift(s)}
                      className={`flex-1 sm:flex-none px-4 py-2 rounded-md text-sm font-medium ${
                        shift === s ? "bg-dairy text-white shadow-sm" : "text-slate-600 hover:bg-cream"
                      }`}
                    >
                      {t(s)}
                    </button>
                  ))}
                </div>
              </div>
              <label className="block text-sm text-slate-600 w-full min-w-0 lg:col-span-2">
                {t("farmer")}
                <select
                  value={farmerId}
                  onChange={(e) => setFarmerId(e.target.value)}
                  disabled={loadingFarmers}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm bg-white"
                >
                  <option value="">{loadingFarmers ? t("loading") : t("quickMilkSelectFarmer")}</option>
                  {selectableFarmers.map((f) => (
                    <option key={f.id} value={String(f.id)}>
                      {f.name} · {f.village} · {f.fat_rate_kind === "advance" ? t("advance") : t("regular")}
                    </option>
                  ))}
                </select>
                {!loadingFarmers && selectableFarmers.length === 0 && farmers.length > 0 && (
                  <p className="text-xs text-amber-700 mt-1">{t("quickMilkDupFarmerHint")}</p>
                )}
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-5 w-full">
              <label className="block text-sm text-slate-600 min-w-0">
                {t("quickMilkMilkLiters")}
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={liters}
                  onChange={(e) => setLiters(e.target.value)}
                  disabled={!farmerId}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm bg-white"
                />
              </label>
              <label className="block text-sm text-slate-600 min-w-0">
                {t("quickMilkFatReading")}
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={fat}
                  onChange={(e) => setFat(e.target.value)}
                  disabled={!farmerId}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm bg-white"
                />
              </label>
            </div>

            {/* Full-width amount strip */}
            <div className="w-full rounded-lg bg-dairy/10 border border-dairy/20 px-3 py-4 md:px-5 md:py-4">
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3 w-full">
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-dairy/80 font-semibold">{t("quickMilkThisEntry")}</div>
                  <div className="font-display text-2xl md:text-3xl font-semibold text-dairy mt-0.5 tabular-nums">
                    {!farmerId || !rate || rateErr
                      ? "—"
                      : formatInr({ rupees: linePaise / 100 })}
                  </div>
                </div>
                <div className="lg:max-w-xl lg:text-right">
                  {rate && !rateErr && farmerId && (
                    <p className="text-sm text-slate-600 leading-snug">
                      {tp("quickMilkRateLine", {
                        kind: t(rate.fat_rate_kind),
                        rate: formatInr(rate.rupees_per_fat_point_per_liter),
                      })}
                    </p>
                  )}
                  {!farmerId && !rateErr && (
                    <p className="text-sm text-slate-500">{t("quickMilkPickFarmerForRate")}</p>
                  )}
                  {rateErr && <p className="text-sm text-red-700">{rateErr}</p>}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 w-full">
              <button
                type="button"
                disabled={saving || !farmerId || !!rateErr || !rate}
                onClick={() => void save()}
                className="rounded-lg bg-dairy text-white px-4 py-2 text-sm font-semibold hover:bg-dairy-light disabled:opacity-40"
              >
                {saving ? t("saving") : t("quickMilkSaveEntry")}
              </button>
              <button
                type="button"
                disabled={saving || !farmerId}
                onClick={() => void clearCurrentEntry()}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                {t("quickMilkRemoveRow")}
              </button>
            </div>

            {err && (
              <div className="rounded-lg bg-red-50 border border-red-100 text-red-800 px-3 py-2 text-sm w-full">{err}</div>
            )}
            {ok && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-900 px-3 py-2 text-sm w-full">
                {ok}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-width list below the form */}
      <section className="w-full rounded-xl bg-white border border-slate-200/80 shadow-sm overflow-hidden scroll-mt-4">
        <div className="px-3 md:px-5 py-3 border-b border-slate-100 bg-cream-dark/20 flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:justify-between sm:items-center">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">{t("quickMilkSavedTitle")}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{t("quickMilkSavedHint")}</p>
          </div>
          {loadingEntries && <span className="text-xs text-slate-500">{t("refreshing")}</span>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-cream-dark/70 text-left text-[11px] uppercase text-slate-600">
              <tr>
                <th className="px-3 md:px-5 py-2 font-semibold">{t("farmer")}</th>
                <th className="px-3 py-2 font-semibold text-right">{t("liters")}</th>
                <th className="px-3 py-2 font-semibold text-right">{t("fat")}</th>
                <th className="px-3 md:px-5 py-2 font-semibold text-right">{t("amount")}</th>
                <th className="px-3 md:px-5 py-2 font-semibold hidden sm:table-cell">{t("supplierRecordedBy")}</th>
                <th className="px-3 md:px-5 py-2 font-semibold text-right">{t("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 md:px-5 py-8 text-center text-slate-500 text-sm">
                    {t("quickMilkNoEntries")}
                  </td>
                </tr>
              ) : (
                listRows.map((row) => (
                  <tr key={row.farmer_id} className="hover:bg-cream/40">
                    <td className="px-3 md:px-5 py-2">
                      <div className="font-medium text-slate-900 text-sm">{row.name}</div>
                      <div className="text-[11px] text-slate-500">{row.village}</div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-sm">{row.liters}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-sm">{row.fat_reading}</td>
                    <td className="px-3 md:px-5 py-2 text-right tabular-nums font-medium text-dairy text-sm">
                      {row.milk_amount ? formatInr(row.milk_amount) : "—"}
                    </td>
                    <td className="px-3 md:px-5 py-2 text-sm text-slate-600 hidden sm:table-cell">
                      {row.recorded_by ?? "—"}
                    </td>
                    <td className="px-3 md:px-5 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          startEdit({
                            farmer_id: row.farmer_id,
                            liters: row.liters,
                            fat_reading: row.fat_reading,
                          })
                        }
                        className="text-dairy text-xs font-semibold hover:underline"
                      >
                        {t("edit")}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
