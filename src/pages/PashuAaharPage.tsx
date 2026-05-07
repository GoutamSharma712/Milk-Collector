import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGet, apiSend, formatInr, todayIso } from "../api";
import { RecordedByField } from "../components/RecordedByField";
import { formatCalendarDate } from "../lib/dates";
import { useI18n } from "../i18n/I18nContext";
import { useSupplier } from "../supplier/SupplierContext";

type Money = { rupees: number };

type FarmerOpt = {
  id: number;
  name: string;
  village: string;
};

type PaEntry = {
  id: number;
  farmer_id: number;
  farmer_name: string;
  village: string;
  entry_date: string;
  pashu_aahar_name: string;
  price: Money;
  paid: Money;
  due: Money;
  remark: string | null;
  recorded_by: string | null;
  created_at: string;
};

export function PashuAaharPage() {
  const { t, lang } = useI18n();
  const { activeOperator } = useSupplier();
  const [farmers, setFarmers] = useState<FarmerOpt[]>([]);
  const [entries, setEntries] = useState<PaEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const [farmerId, setFarmerId] = useState("");
  const [entryDate, setEntryDate] = useState(todayIso);
  const [feedName, setFeedName] = useState("");
  const [price, setPrice] = useState("");
  const [paymentDone, setPaymentDone] = useState("");
  const [remark, setRemark] = useState("");

  const duePreview = useMemo(() => {
    const p = parseFloat(price) || 0;
    const paid = Math.min(parseFloat(paymentDone) || 0, p);
    return Math.max(0, p - paid);
  }, [price, paymentDone]);

  const loadEntries = useCallback(async () => {
    const j = await apiGet<{ entries: PaEntry[] }>("/api/pashu-aahar");
    setEntries(j.entries);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setErr(null);
        const f = await apiGet<{ farmers: FarmerOpt[] }>("/api/farmers");
        if (!cancelled) setFarmers(f.farmers);
        await loadEntries();
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : t("errLoadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadEntries, t]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setOk(null);
    if (!farmerId) {
      setErr(t("paErrFarmer"));
      return;
    }
    const priceN = parseFloat(price);
    if (Number.isNaN(priceN) || priceN < 0) {
      setErr(t("paErrPrice"));
      return;
    }
    try {
      await apiSend("/api/pashu-aahar", "POST", {
        farmer_id: Number(farmerId),
        entry_date: entryDate,
        pashu_aahar_name: feedName,
        price_rupees: priceN,
        payment_done_rupees: parseFloat(paymentDone) || 0,
        remark: remark.trim() || null,
        recorded_by: activeOperator,
      });
      setFeedName("");
      setPrice("");
      setPaymentDone("");
      setRemark("");
      setOk(t("paSaved"));
      await loadEntries();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errSaveFailed"));
    }
  }

  async function removeEntry(id: number) {
    if (!confirm(t("paConfirmDelete"))) return;
    setErr(null);
    setOk(null);
    try {
      await apiSend(`/api/pashu-aahar/${id}`, "DELETE");
      setOk(t("paDeleted"));
      await loadEntries();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errDeleteFailed"));
    }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <header>
        <h1 className="font-display text-xl md:text-2xl font-semibold text-slate-900 leading-tight">
          {t("paTitle")}
        </h1>
        <p className="text-slate-600 mt-0.5 text-sm leading-snug">{t("paSubtitle")}</p>
      </header>

      {err && (
        <div className="rounded-lg bg-red-50 border border-red-100 text-red-800 px-3 py-2 text-sm">{err}</div>
      )}
      {ok && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-900 px-3 py-2 text-sm">{ok}</div>
      )}

      <div className="rounded-xl bg-cream-dark/40 border border-slate-200/80 px-3 py-2 flex flex-wrap items-end gap-3">
        <RecordedByField className="block text-sm min-w-[12rem]" />
      </div>

      <form
        onSubmit={(e) => void onSubmit(e)}
        className="rounded-xl bg-white border border-slate-200/80 p-4 md:p-5 shadow-sm space-y-4"
      >
        <h2 className="font-display font-semibold text-slate-900">{t("paAddSection")}</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-sm text-slate-600">
            {t("date")}
            <input
              type="date"
              required
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
            />
          </label>
          <label className="block text-sm text-slate-600">
            {t("paFarmer")}
            <select
              required
              value={farmerId}
              onChange={(e) => setFarmerId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">{t("paSelectFarmer")}</option>
              {farmers.map((f) => (
                <option key={f.id} value={String(f.id)}>
                  {f.name} · {f.village}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-slate-600 sm:col-span-2">
            {t("paFeedName")}
            <input
              required
              value={feedName}
              onChange={(e) => setFeedName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm text-slate-600">
            {t("paPrice")}
            <input
              type="number"
              required
              min={0}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm text-slate-600">
            {t("paPaymentDone")}
            <input
              type="number"
              min={0}
              step="0.01"
              value={paymentDone}
              onChange={(e) => setPaymentDone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <div className="sm:col-span-2 rounded-lg border border-dairy/25 bg-dairy/5 px-3 py-2 text-sm">
            <span className="text-slate-600">{t("paDue")}: </span>
            <span className="font-semibold text-dairy tabular-nums">
              {formatInr({ rupees: duePreview })}
            </span>
            <span className="text-xs text-slate-500 ml-2">{t("paDueHint")}</span>
          </div>
          <label className="block text-sm text-slate-600 sm:col-span-2">
            {t("paRemark")}
            <input
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-dairy text-white text-sm font-semibold px-4 py-2.5 hover:bg-dairy-light"
        >
          {t("paSave")}
        </button>
      </form>

      <section className="rounded-xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-3 border-b border-slate-100 font-display font-semibold text-slate-900 text-sm">
          {t("paListTitle")}
        </div>
        <div className="overflow-x-auto">
          {loading ? (
            <p className="p-5 text-slate-500 text-sm">{t("loading")}</p>
          ) : entries.length === 0 ? (
            <p className="p-5 text-slate-500 text-sm">{t("paEmpty")}</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-cream-dark/50 text-left text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">{t("date")}</th>
                  <th className="px-3 py-2 font-medium">{t("farmer")}</th>
                  <th className="px-3 py-2 font-medium">{t("paFeedName")}</th>
                  <th className="px-3 py-2 font-medium text-right">{t("paPrice")}</th>
                  <th className="px-3 py-2 font-medium text-right">{t("paPaymentDone")}</th>
                  <th className="px-3 py-2 font-medium text-right">{t("paDue")}</th>
                  <th className="px-3 py-2 font-medium hidden md:table-cell">{t("note")}</th>
                  <th className="px-3 py-2 font-medium hidden lg:table-cell">{t("supplierRecordedBy")}</th>
                  <th className="px-3 py-2 font-medium text-right">{t("actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((row) => (
                  <tr key={row.id} className="hover:bg-cream/50">
                    <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                      {formatCalendarDate(row.entry_date, lang)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-slate-900">{row.farmer_name}</div>
                      <div className="text-[11px] text-slate-500">{row.village}</div>
                    </td>
                    <td className="px-3 py-2 text-slate-800">{row.pashu_aahar_name}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(row.price)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(row.paid)}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-medium text-dairy">
                      {formatInr(row.due)}
                    </td>
                    <td className="px-3 py-2 text-slate-600 hidden md:table-cell max-w-[12rem] truncate">
                      {row.remark ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-slate-600 hidden lg:table-cell text-xs">
                      {row.recorded_by ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void removeEntry(row.id)}
                        className="text-red-600 font-semibold text-xs hover:underline"
                      >
                        {t("delete")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
