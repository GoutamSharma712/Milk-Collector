import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Formik } from "formik";
import { Loader2, Pencil, Trash2 } from "lucide-react";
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

type EditFormValues = {
  farmerId: string;
  entryDate: string;
  feedName: string;
  price: string;
  paymentDone: string;
  remark: string;
};

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-dairy/25 focus:border-dairy/50";

function PaDeleteDialog({
  entry,
  t,
  busy,
  onClose,
  onConfirm,
}: {
  entry: PaEntry;
  t: ReturnType<typeof useI18n>["t"];
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pa-delete-title"
        className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="p-6 flex gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <Trash2 className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="pa-delete-title" className="font-display text-lg font-semibold text-slate-900">
              {t("delete")}
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">{t("paConfirmDelete")}</p>
            <p className="text-sm font-medium text-slate-800 mt-2">
              {entry.farmer_name} · {formatInr(entry.price)}
            </p>
          </div>
        </div>
        <div className="px-6 pb-6 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="sm:min-w-[7rem] rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 min-h-11 disabled:opacity-50"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={busy}
            className="sm:min-w-[7rem] rounded-xl bg-red-600 text-white px-4 py-3 text-sm font-semibold hover:bg-red-700 min-h-11 inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {t("delete")}
          </button>
        </div>
      </div>
    </div>
  );
}

function PaEditDialog({
  entry,
  farmers,
  t,
  activeOperator,
  lang,
  submittingRef,
  onClose,
  onSaved,
}: {
  entry: PaEntry;
  farmers: FarmerOpt[];
  t: ReturnType<typeof useI18n>["t"];
  activeOperator: string;
  lang: ReturnType<typeof useI18n>["lang"];
  submittingRef: React.MutableRefObject<boolean>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const initialValues: EditFormValues = useMemo(
    () => ({
      farmerId: String(entry.farmer_id),
      entryDate: entry.entry_date,
      feedName: entry.pashu_aahar_name,
      price: String(entry.price.rupees),
      paymentDone: String(entry.paid.rupees),
      remark: entry.remark ?? "",
    }),
    [entry]
  );

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submittingRef.current) onClose();
      }}
    >
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pa-edit-title"
        className="relative w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 max-h-[min(92vh,36rem)] flex flex-col"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 shrink-0">
          <h2 id="pa-edit-title" className="font-display text-lg font-semibold text-slate-900">
            {t("paEditEntry")}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {formatCalendarDate(entry.entry_date, lang)} · {entry.farmer_name}
          </p>
        </div>
        <Formik
          key={entry.id}
          initialValues={initialValues}
          validate={(values) => {
            const errors: Partial<Record<keyof EditFormValues, string>> = {};
            if (!values.farmerId) errors.farmerId = t("paErrFarmer");
            const priceN = parseFloat(values.price);
            if (Number.isNaN(priceN) || priceN < 0) errors.price = t("paErrPrice");
            return errors;
          }}
          onSubmit={async (values, actions) => {
            const priceN = parseFloat(values.price);
            if (Number.isNaN(priceN) || priceN < 0) {
              actions.setFieldError("price", t("paErrPrice"));
              actions.setSubmitting(false);
              return;
            }
            submittingRef.current = true;
            try {
              await apiSend(`/api/pashu-aahar/${entry.id}`, "PATCH", {
                farmer_id: Number(values.farmerId),
                entry_date: values.entryDate,
                pashu_aahar_name: values.feedName,
                price_rupees: priceN,
                payment_done_rupees: parseFloat(values.paymentDone) || 0,
                remark: values.remark.trim() || null,
                recorded_by: activeOperator,
              });
              await onSaved();
            } catch (ex) {
              actions.setStatus(
                ex instanceof Error ? ex.message : t("errSaveFailed")
              );
            } finally {
              submittingRef.current = false;
              actions.setSubmitting(false);
            }
          }}
        >
          {(formik) => {
            const p = parseFloat(formik.values.price) || 0;
            const paid = Math.min(parseFloat(formik.values.paymentDone) || 0, p);
            const duePreview = Math.max(0, p - paid);
            return (
              <form
                onSubmit={formik.handleSubmit}
                className="p-5 flex flex-col gap-3 overflow-y-auto flex-1"
              >
                {formik.status && (
                  <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
                    {formik.status}
                  </p>
                )}
                <label className="block text-sm text-slate-600">
                  {t("date")}
                  <input
                    type="date"
                    name="entryDate"
                    required
                    value={formik.values.entryDate}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm text-slate-600">
                  {t("paFarmer")}
                  <select
                    name="farmerId"
                    required
                    value={formik.values.farmerId}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    className={inputClass}
                  >
                    <option value="">{t("paSelectFarmer")}</option>
                    {farmers.map((f) => (
                      <option key={f.id} value={String(f.id)}>
                        {f.name} · {f.village}
                      </option>
                    ))}
                  </select>
                  {formik.touched.farmerId && formik.errors.farmerId && (
                    <span className="text-xs text-red-600 mt-1 block">{formik.errors.farmerId}</span>
                  )}
                </label>
                <label className="block text-sm text-slate-600">
                  {t("paFeedName")}
                  <input
                    name="feedName"
                    required
                    value={formik.values.feedName}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    className={inputClass}
                  />
                </label>
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="block text-sm text-slate-600">
                    {t("paPrice")}
                    <input
                      type="number"
                      name="price"
                      required
                      min={0}
                      step="0.01"
                      value={formik.values.price}
                      onChange={formik.handleChange}
                      onBlur={formik.handleBlur}
                      className={inputClass}
                    />
                    {formik.touched.price && formik.errors.price && (
                      <span className="text-xs text-red-600 mt-1 block">{formik.errors.price}</span>
                    )}
                  </label>
                  <label className="block text-sm text-slate-600">
                    {t("paPaymentDone")}
                    <input
                      type="number"
                      name="paymentDone"
                      min={0}
                      step="0.01"
                      value={formik.values.paymentDone}
                      onChange={formik.handleChange}
                      onBlur={formik.handleBlur}
                      className={inputClass}
                    />
                  </label>
                </div>
                <div className="rounded-xl border border-dairy/25 bg-dairy/5 px-3 py-2 text-sm">
                  <span className="text-slate-600">{t("paDue")}: </span>
                  <span className="font-semibold text-dairy tabular-nums">
                    {formatInr({ rupees: duePreview })}
                  </span>
                  <span className="text-xs text-slate-500 ml-2">{t("paDueHint")}</span>
                </div>
                <label className="block text-sm text-slate-600">
                  {t("paRemark")}
                  <input
                    name="remark"
                    value={formik.values.remark}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    className={inputClass}
                  />
                </label>
                <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2 border-t border-slate-100 mt-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={formik.isSubmitting}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 min-h-11"
                  >
                    {t("cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={formik.isSubmitting}
                    className="flex-1 rounded-xl bg-dairy text-white px-4 py-3 text-sm font-semibold hover:brightness-105 disabled:opacity-50 min-h-11 inline-flex items-center justify-center gap-2"
                  >
                    {formik.isSubmitting ? (
                      <>
                        <Loader2 className="size-4 animate-spin shrink-0" aria-hidden />
                        {t("saving")}
                      </>
                    ) : (
                      t("save")
                    )}
                  </button>
                </div>
              </form>
            );
          }}
        </Formik>
      </div>
    </div>
  );
}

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

  const [deleteTarget, setDeleteTarget] = useState<PaEntry | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [editTarget, setEditTarget] = useState<PaEntry | null>(null);
  const editSubmittingRef = useRef(false);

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

  const modalOpen = deleteTarget !== null || editTarget !== null;
  useEffect(() => {
    if (!modalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [modalOpen]);

  useEffect(() => {
    if (!modalOpen) return;
    function onEsc(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (deleteBusy || editSubmittingRef.current) return;
      setDeleteTarget(null);
      setEditTarget(null);
    }
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [modalOpen, deleteBusy]);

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

  async function confirmRemove(entry: PaEntry) {
    setDeleteBusy(true);
    setErr(null);
    setOk(null);
    try {
      await apiSend(`/api/pashu-aahar/${entry.id}`, "DELETE");
      setDeleteTarget(null);
      setOk(t("paDeleted"));
      await loadEntries();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errDeleteFailed"));
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="space-y-5 max-w-4xl pb-10">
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
            <p className="p-5 text-slate-500 text-sm flex items-center gap-2">
              <Loader2 className="size-4 animate-spin text-dairy" aria-hidden />
              {t("loading")}
            </p>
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
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setErr(null);
                            setOk(null);
                            setEditTarget(row);
                          }}
                          className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-dairy/10 hover:border-dairy/30 hover:text-dairy focus:outline-none focus-visible:ring-2 focus-visible:ring-dairy/40 transition-colors"
                          title={t("edit")}
                          aria-label={`${t("edit")}: ${row.farmer_name}`}
                        >
                          <Pencil className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setErr(null);
                            setOk(null);
                            setDeleteTarget(row);
                          }}
                          className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-red-600 shadow-sm hover:bg-red-50 hover:border-red-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300/50 transition-colors"
                          title={t("delete")}
                          aria-label={`${t("delete")}: ${row.farmer_name}`}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {deleteTarget && (
        <PaDeleteDialog
          entry={deleteTarget}
          t={t}
          busy={deleteBusy}
          onClose={() => {
            if (!deleteBusy) setDeleteTarget(null);
          }}
          onConfirm={() => confirmRemove(deleteTarget)}
        />
      )}

      {editTarget && (
        <PaEditDialog
          entry={editTarget}
          farmers={farmers}
          t={t}
          activeOperator={activeOperator}
          lang={lang}
          submittingRef={editSubmittingRef}
          onClose={() => setEditTarget(null)}
          onSaved={async () => {
            setEditTarget(null);
            setOk(t("paUpdated"));
            await loadEntries();
          }}
        />
      )}
    </div>
  );
}
