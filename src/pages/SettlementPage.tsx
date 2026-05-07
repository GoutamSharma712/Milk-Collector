import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Formik, type FormikHelpers } from "formik";
import {
  AlertCircle,
  Banknote,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  FileText,
  Loader2,
  PlusCircle,
  Receipt,
  RefreshCw,
  Sparkles,
  Wallet,
} from "lucide-react";
import { apiGet, apiSend, formatInr, todayIso } from "../api";
import { RecordedByField } from "../components/RecordedByField";
import { formatCalendarDate, formatCalendarRange } from "../lib/dates";
import { loadSupplierSettings } from "../lib/supplierSettings";
import { useI18n } from "../i18n/I18nContext";
import { useSupplier } from "../supplier/SupplierContext";
import type { MessageKey } from "../i18n/messages";

type Money = { rupees: number };

type PreviewLine = {
  farmer_id: number;
  farmer_name: string;
  village: string;
  milk_amount: Money;
  ledger_net: Money;
  net_payable: Money;
};

type BilledHistoryLine = {
  settlement_id: number;
  settlement_start_date: string;
  settlement_end_date: string;
  settlement_notes: string | null;
  settlement_created_at: string;
  settlement_recorded_by?: string | null;
  farmer_id: number;
  farmer_name: string;
  village: string;
  milk_amount: Money;
  ledger_net: Money;
  net_payable: Money;
  paid_at: string | null;
  remainder: Money;
  effective_paid_amount: Money | null;
  paid_amount: Money | null;
  payment_method: string | null;
  payment_note: string | null;
  payment_recorded_by?: string | null;
};

function addDaysIso(iso: string, delta: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

type TabId = "due" | "paid" | "newBill";

type PayMethod = "cash" | "upi" | "bank" | "other" | "";

type PaymentFormValues = {
  amount: string;
  method: PayMethod;
  note: string;
};

function paymentMethodLabel(
  method: string | null,
  translate: ReturnType<typeof useI18n>["t"]
): string {
  if (!method) return "—";
  const m = method.toLowerCase();
  if (m === "cash") return translate("cash");
  if (m === "upi") return translate("upi");
  if (m === "bank") return translate("bank");
  if (m === "other") return translate("other");
  return method;
}

function isDueLine(ln: BilledHistoryLine): boolean {
  return ln.remainder.rupees > 1e-6;
}

/** Recorded payment with nothing left to pay — amount/method cannot be edited; comment only. */
function isCommentOnlyLine(ln: BilledHistoryLine): boolean {
  return ln.paid_at != null && ln.remainder.rupees <= 1e-6;
}

function mapPaymentErr(
  e: unknown,
  t: (key: MessageKey) => string
): string {
  if (!(e instanceof Error)) return t("errPaymentFailed");
  if (e.message.includes("Fully paid bills cannot")) return t("errCannotEditPaidBill");
  return e.message;
}

const inputClass =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm min-h-10 shadow-sm transition-[box-shadow,border-color] focus:outline-none focus:ring-2 focus:ring-dairy/25 focus:border-dairy/50";

const labelClass = "text-xs font-medium text-slate-600 flex items-center gap-1.5";

export function SettlementPage() {
  const { t, tp, lang } = useI18n();
  const { settings, activeOperator } = useSupplier();
  const [tab, setTab] = useState<TabId>("due");

  const [billedLines, setBilledLines] = useState<BilledHistoryLine[]>([]);
  const [billedLoading, setBilledLoading] = useState(false);
  const newBillRangeDefaultsDone = useRef(false);

  const [expandPaymentKey, setExpandPaymentKey] = useState<string | null>(null);
  const [payBusy, setPayBusy] = useState(false);

  const [start, setStart] = useState(() =>
    addDaysIso(todayIso(), -(loadSupplierSettings().billDurationDays - 1))
  );
  const [end, setEnd] = useState(() => todayIso());
  const [preview, setPreview] = useState<PreviewLine[] | null>(null);
  const [previewMeta, setPreviewMeta] = useState<{ start: string; end: string } | null>(null);
  const [breakdownFarmerId, setBreakdownFarmerId] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const dueLines = useMemo(
    () => billedLines.filter(isDueLine),
    [billedLines]
  );
  const paidLines = useMemo(
    () => billedLines.filter((ln) => !isDueLine(ln)),
    [billedLines]
  );

  const loadBilledHistory = useCallback(async () => {
    setBilledLoading(true);
    setErr(null);
    try {
      const j = await apiGet<{ lines: BilledHistoryLine[] }>("/api/settlements/billed-lines");
      setBilledLines(j.lines);
      if (!newBillRangeDefaultsDone.current && j.lines.length > 0) {
        const maxEnd = j.lines.reduce(
          (m, ln) => (ln.settlement_end_date > m ? ln.settlement_end_date : m),
          j.lines[0].settlement_end_date
        );
        const days = loadSupplierSettings().billDurationDays;
        const nextStart = addDaysIso(maxEnd, 1);
        let nextEnd = addDaysIso(nextStart, days - 1);
        const today = todayIso();
        if (nextEnd > today) nextEnd = today;
        if (nextStart > today) {
          setStart(addDaysIso(today, -(days - 1)));
          setEnd(today);
        } else {
          setStart(nextStart);
          setEnd(nextEnd);
        }
        newBillRangeDefaultsDone.current = true;
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("errLoadBilled"));
      setBilledLines([]);
    } finally {
      setBilledLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadBilledHistory();
  }, [loadBilledHistory]);

  function openPaymentForm(line: BilledHistoryLine) {
    const key = `${line.settlement_id}-${line.farmer_id}`;
    if (expandPaymentKey === key) {
      setExpandPaymentKey(null);
      return;
    }
    setExpandPaymentKey(key);
  }

  function paymentInitialValues(line: BilledHistoryLine): PaymentFormValues {
    const amountStr = !line.paid_at
      ? String(line.net_payable.rupees)
      : String(line.effective_paid_amount?.rupees ?? line.net_payable.rupees);
    return {
      amount: amountStr,
      method: (line.payment_method as PayMethod) || "",
      note: line.payment_note ?? "",
    };
  }

  async function savePayment(
    line: BilledHistoryLine,
    paid: boolean,
    values: PaymentFormValues,
    helpers: FormikHelpers<PaymentFormValues>
  ) {
    setPayBusy(true);
    setErr(null);
    setOk(null);
    helpers.setStatus(undefined);
    try {
      const body: {
        paid: boolean;
        paid_amount_rupees?: number;
        payment_method?: string | null;
        payment_note?: string | null;
        recorded_by?: string;
      } = { paid };
      if (paid) {
        body.paid_amount_rupees = parseFloat(values.amount);
        if (Number.isNaN(body.paid_amount_rupees) || body.paid_amount_rupees < 0) {
          helpers.setFieldError("amount", t("errValidPaidAmount"));
          return;
        }
        body.payment_method = values.method || null;
        body.payment_note = values.note.trim() || null;
        body.recorded_by = activeOperator;
      }
      await apiSend(
        `/api/settlements/${line.settlement_id}/lines/${line.farmer_id}/paid`,
        "PATCH",
        body
      );
      setOk(paid ? t("paySaved") : t("payMarkedUnpaid"));
      setExpandPaymentKey(null);
      await loadBilledHistory();
    } catch (e) {
      setErr(mapPaymentErr(e, t));
    } finally {
      setPayBusy(false);
    }
  }

  async function runPreview(periodStart: string, periodEnd: string) {
    setErr(null);
    setBusy(true);
    try {
      const q = new URLSearchParams({ start: periodStart, end: periodEnd });
      const j = await apiGet<{ start: string; end: string; lines: PreviewLine[] }>(
        `/api/settlements/preview?${q}`
      );
      setPreviewMeta({ start: j.start, end: j.end });
      setPreview(j.lines);
      setBreakdownFarmerId(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("errPreviewFailed"));
      setPreview(null);
      setPreviewMeta(null);
    } finally {
      setBusy(false);
    }
  }

  async function confirmSettlement(periodStart: string, periodEnd: string, billNotes: string) {
    setErr(null);
    setBusy(true);
    try {
      await apiSend("/api/settlements", "POST", {
        start_date: periodStart,
        end_date: periodEnd,
        notes: billNotes.trim() || null,
        recorded_by: activeOperator,
      });
      setNotes("");
      setPreview(null);
      setPreviewMeta(null);
      setOk(t("paySettlementRecorded"));
      setTab("due");
      await loadBilledHistory();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("errSettlementCreate"));
    } finally {
      setBusy(false);
    }
  }

  async function saveComment(line: BilledHistoryLine, note: string) {
    setPayBusy(true);
    setErr(null);
    setOk(null);
    try {
      await apiSend(
        `/api/settlements/${line.settlement_id}/lines/${line.farmer_id}/paid`,
        "PATCH",
        {
          paid: true,
          payment_note: note.trim() || null,
        }
      );
      setOk(t("payCommentSaved"));
      setExpandPaymentKey(null);
      await loadBilledHistory();
    } catch (e) {
      setErr(mapPaymentErr(e, t));
    } finally {
      setPayBusy(false);
    }
  }

  function renderPaymentBody(ln: BilledHistoryLine, commentOnly: boolean) {
    const key = `${ln.settlement_id}-${ln.farmer_id}`;
    const expanded = expandPaymentKey === key;
    if (!expanded) return null;
    if (commentOnly) {
      return (
        <div className="mt-3 rounded-2xl bg-gradient-to-b from-slate-50 to-white border border-slate-200/90 p-4 space-y-3 shadow-inner">
          <p className="text-xs text-slate-600 leading-snug flex gap-2">
            <Sparkles className="size-3.5 shrink-0 text-amber-500 mt-0.5" aria-hidden />
            {t("payPaidLockedHint")}
          </p>
          <dl className="text-sm grid gap-2 text-slate-700 border border-slate-100 rounded-xl p-3 bg-white/80">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">{t("payBillRupee")}</dt>
              <dd className="tabular-nums font-medium">{formatInr(ln.net_payable)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">{t("payPaidRupee")}</dt>
              <dd className="tabular-nums font-medium">
                {ln.effective_paid_amount != null
                  ? formatInr(ln.effective_paid_amount)
                  : "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">{t("method")}</dt>
              <dd>{paymentMethodLabel(ln.payment_method, t)}</dd>
            </div>
            {ln.paid_at && (
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">{t("payPaidOn")}</dt>
                <dd>{formatCalendarDate(ln.paid_at, lang)}</dd>
              </div>
            )}
          </dl>
          <Formik
            key={`comment-${key}`}
            initialValues={{ note: ln.payment_note ?? "" }}
            onSubmit={async (values, actions) => {
              actions.setSubmitting(true);
              try {
                await saveComment(ln, values.note);
              } finally {
                actions.setSubmitting(false);
              }
            }}
          >
            {({ values, handleChange, handleBlur, handleSubmit, isSubmitting }) => (
              <form onSubmit={handleSubmit} className="space-y-3">
                <label className={`${labelClass} block`}>
                  <FileText className="size-3.5 text-slate-400" aria-hidden />
                  {t("payCommentLabel")}
                  <textarea
                    name="note"
                    value={values.note}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    rows={3}
                    className={`${inputClass} resize-y min-h-[4.75rem]`}
                  />
                </label>
                <button
                  type="submit"
                  disabled={payBusy || isSubmitting}
                  className="group w-full flex items-center justify-center gap-2 rounded-xl bg-dairy text-white px-3 py-2.5 text-sm font-semibold disabled:opacity-50 min-h-11 shadow-sm hover:brightness-105 active:scale-[0.99] transition-all"
                >
                  {payBusy || isSubmitting ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <CheckCircle2 className="size-4 opacity-90 group-hover:scale-105 transition-transform" aria-hidden />
                  )}
                  {payBusy ? t("saving") : t("paySaveComment")}
                </button>
              </form>
            )}
          </Formik>
        </div>
      );
    }

    return (
      <Formik
        key={`pay-${key}`}
        initialValues={paymentInitialValues(ln)}
        onSubmit={() => {}}
      >
        {(formik) => (
          <div className="mt-3 rounded-2xl bg-gradient-to-b from-slate-50 to-white border border-slate-200/90 p-4 space-y-4 shadow-inner">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={`${labelClass} block sm:col-span-2`}>
                <CircleDollarSign className="size-3.5 text-emerald-600" aria-hidden />
                {t("payTotalPaidSoFar")}
                <input
                  name="amount"
                  value={formik.values.amount}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  inputMode="decimal"
                  className={inputClass}
                />
                {formik.errors.amount && (
                  <span className="text-xs text-red-600 mt-1 block">{formik.errors.amount}</span>
                )}
              </label>
              <label className={`${labelClass} block`}>
                <Wallet className="size-3.5 text-slate-400" aria-hidden />
                {t("method")}
                <select
                  name="method"
                  value={formik.values.method}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  className={inputClass}
                >
                  <option value="">—</option>
                  <option value="cash">{t("cash")}</option>
                  <option value="upi">{t("upi")}</option>
                  <option value="bank">{t("bank")}</option>
                  <option value="other">{t("other")}</option>
                </select>
              </label>
              <label className={`${labelClass} block`}>
                <FileText className="size-3.5 text-slate-400" aria-hidden />
                {t("note")}
                <input
                  name="note"
                  value={formik.values.note}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  className={inputClass}
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={payBusy}
                onClick={() => void savePayment(ln, true, formik.values, formik)}
                className="flex-1 min-w-[10rem] flex items-center justify-center gap-2 rounded-xl bg-dairy text-white px-3 py-2.5 text-sm font-semibold disabled:opacity-50 min-h-11 shadow-sm hover:brightness-105 active:scale-[0.99] transition-all"
              >
                {payBusy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Banknote className="size-4" aria-hidden />
                )}
                {t("paySavePayment")}
              </button>
              <button
                type="button"
                disabled={payBusy}
                onClick={() => void savePayment(ln, false, formik.values, formik)}
                className="flex-1 min-w-[10rem] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 disabled:opacity-50 min-h-11 hover:bg-slate-50 active:scale-[0.99] transition-all"
              >
                {t("payMarkUnpaid")}
              </button>
            </div>
          </div>
        )}
      </Formik>
    );
  }

  function renderDueCard(ln: BilledHistoryLine) {
    const key = `${ln.settlement_id}-${ln.farmer_id}`;
    const expanded = expandPaymentKey === key;
    return (
      <article
        key={key}
        className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-2 shadow-sm hover:shadow-md hover:border-dairy/20 transition-[box-shadow,border-color] duration-200"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 text-sm">{ln.farmer_name}</p>
            <p className="text-sm text-slate-500">{ln.village}</p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-dairy shrink-0 bg-dairy/10 px-2 py-0.5 rounded-md">
            <Receipt className="size-3" aria-hidden />
            {t("payBillNum")} {ln.settlement_id}
          </span>
        </div>
        <p className="text-sm text-slate-600 flex items-start gap-1.5">
          <CalendarRange className="size-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden />
          {formatCalendarRange(ln.settlement_start_date, ln.settlement_end_date, lang)}
        </p>
        {ln.settlement_recorded_by ? (
          <p className="text-xs text-slate-500">
            {t("supplierBillCreatedBy")}: {ln.settlement_recorded_by}
          </p>
        ) : null}
        {ln.payment_recorded_by ? (
          <p className="text-xs text-slate-500">
            {t("supplierPaymentBy")}: {ln.payment_recorded_by}
          </p>
        ) : null}
        <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1 border-t border-slate-100">
          <span className="text-sm text-slate-600">{t("payAmountDue")}</span>
          <span className="text-2xl font-bold text-dairy tabular-nums tracking-tight">
            {formatInr(ln.remainder)}
          </span>
        </div>
        <p className="text-xs text-slate-500">
          {t("payBillRupee")} {formatInr(ln.net_payable)} · {t("payLeftRupee")}{" "}
          {formatInr(ln.remainder)}
        </p>
        <button
          type="button"
          onClick={() => openPaymentForm(ln)}
          className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dairy/40 text-dairy py-2.5 text-sm font-semibold min-h-11 mt-1 hover:bg-dairy/10 active:scale-[0.99] transition-all"
        >
          <Wallet className="size-4" aria-hidden />
          {expanded ? t("close") : t("pay")}
        </button>
        {renderPaymentBody(ln, false)}
      </article>
    );
  }

  function renderPaidCard(ln: BilledHistoryLine) {
    const key = `${ln.settlement_id}-${ln.farmer_id}`;
    const expanded = expandPaymentKey === key;
    const commentOnly = isCommentOnlyLine(ln);
    const paidLabel =
      ln.paid_at != null
        ? `${t("payPaidOn")} ${formatCalendarDate(ln.paid_at, lang)}`
        : t("paid");
    return (
      <article
        key={key}
        className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-2 shadow-sm hover:shadow-md transition-[box-shadow] duration-200"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 text-sm">{ln.farmer_name}</p>
            <p className="text-sm text-slate-500">{ln.village}</p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 shrink-0 bg-slate-100 px-2 py-0.5 rounded-md">
            <Receipt className="size-3" aria-hidden />
            {t("payBillNum")} {ln.settlement_id}
          </span>
        </div>
        <p className="text-sm text-slate-600 flex items-start gap-1.5">
          <CalendarRange className="size-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden />
          {formatCalendarRange(ln.settlement_start_date, ln.settlement_end_date, lang)}
        </p>
        {ln.settlement_recorded_by ? (
          <p className="text-xs text-slate-500">
            {t("supplierBillCreatedBy")}: {ln.settlement_recorded_by}
          </p>
        ) : null}
        {ln.payment_recorded_by ? (
          <p className="text-xs text-slate-500">
            {t("supplierPaymentBy")}: {ln.payment_recorded_by}
          </p>
        ) : null}
        <p className="text-sm text-emerald-800 font-medium flex items-center gap-1.5">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" aria-hidden />
          {paidLabel}
        </p>
        <div className="text-sm text-slate-700">
          {ln.effective_paid_amount != null ? (
            <>
              {t("payPaidRupee")} {formatInr(ln.effective_paid_amount)} ·{" "}
              {paymentMethodLabel(ln.payment_method, t)}
            </>
          ) : (
            paymentMethodLabel(ln.payment_method, t)
          )}
        </div>
        {ln.payment_note && (
          <p className="text-xs text-slate-600 border-l-2 border-emerald-200 pl-3 py-1 bg-emerald-50/50 rounded-r-lg">
            {ln.payment_note}
          </p>
        )}
        <button
          type="button"
          onClick={() => openPaymentForm(ln)}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-800 min-h-11 hover:bg-slate-50 active:scale-[0.99] transition-all"
        >
          <FileText className="size-4 text-slate-500" aria-hidden />
          {expanded
            ? t("close")
            : commentOnly
              ? t("payAddComment")
              : t("pay")}
        </button>
        {renderPaymentBody(ln, commentOnly)}
      </article>
    );
  }

  return (
    <div className="space-y-5 max-w-lg md:max-w-5xl mx-auto px-1 sm:px-0 pb-10">
      <header className="space-y-1">
        <h1 className="font-display text-2xl sm:text-[1.65rem] font-semibold text-slate-900 leading-tight flex items-center gap-2 flex-wrap">
          <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-dairy/15 text-dairy shadow-sm shrink-0">
            <CircleDollarSign className="size-5" aria-hidden />
          </span>
          {t("payTitle")}
        </h1>
        <p className="text-slate-600 text-sm leading-relaxed md:max-w-2xl">{t("payIntro")}</p>
      </header>

      {err && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-100 text-red-800 px-4 py-3 text-sm flex gap-3 items-start shadow-sm"
        >
          <AlertCircle className="size-5 shrink-0 mt-0.5" aria-hidden />
          <span>{err}</span>
        </div>
      )}
      {ok && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-900 px-4 py-3 text-sm flex gap-3 items-start shadow-sm"
        >
          <CheckCircle2 className="size-5 shrink-0 text-emerald-600 mt-0.5" aria-hidden />
          <span>{ok}</span>
        </div>
      )}

      <div className="rounded-2xl bg-white/70 backdrop-blur border border-slate-200/80 px-4 py-3 shadow-sm flex flex-wrap items-center gap-3">
        <RecordedByField className="block text-sm min-w-[12rem] flex-1" />
      </div>

      <div
        role="tablist"
        aria-label={t("payTitle")}
        className="flex gap-1.5 p-1.5 rounded-2xl bg-slate-100/90 border border-slate-200/80 w-full overflow-x-auto snap-x shadow-inner"
      >
        {([
          ["due", t("payTabDue"), Wallet] as const,
          ["paid", t("payTabPaid"), CheckCircle2] as const,
          ["newBill", t("payTabNewBill"), PlusCircle] as const,
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              setOk(null);
              setTab(id);
            }}
            className={[
              "flex-1 min-w-[6.5rem] shrink-0 snap-start rounded-xl px-3 py-2.5 text-sm font-semibold transition-all min-h-11 flex items-center justify-center gap-2",
              tab === id
                ? "bg-white text-slate-900 shadow-md ring-1 ring-slate-200/80"
                : "text-slate-600 hover:text-slate-900 hover:bg-white/60",
            ].join(" ")}
          >
            <Icon className="size-4 opacity-80" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {tab === "due" && (
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-slate-600 leading-snug flex-1">{t("payHintDue")}</p>
            <button
              type="button"
              disabled={billedLoading}
              onClick={() => void loadBilledHistory()}
              className="inline-flex items-center justify-center gap-2 self-start sm:self-auto rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-dairy hover:bg-dairy/5 disabled:opacity-50 min-h-10 transition-colors shadow-sm"
            >
              <RefreshCw
                className={`size-4 ${billedLoading ? "animate-spin" : ""}`}
                aria-hidden
              />
              {t("refresh")}
            </button>
          </div>
          {billedLoading ? (
            <p className="text-center text-slate-500 py-12 flex flex-col items-center gap-2">
              <Loader2 className="size-8 animate-spin text-dairy/70" aria-hidden />
              {t("loading")}
            </p>
          ) : dueLines.length === 0 ? (
            <p className="text-center text-slate-600 py-12 text-sm rounded-xl bg-slate-50 border border-dashed border-slate-200">
              {billedLines.length === 0 ? t("payNoBills") : t("payEmptyDue")}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
              {dueLines.map(renderDueCard)}
            </div>
          )}
        </section>
      )}

      {tab === "paid" && (
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-slate-600 leading-snug flex-1">{t("payHintPaid")}</p>
            <button
              type="button"
              disabled={billedLoading}
              onClick={() => void loadBilledHistory()}
              className="inline-flex items-center justify-center gap-2 self-start sm:self-auto rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-dairy hover:bg-dairy/5 disabled:opacity-50 min-h-10 transition-colors shadow-sm"
            >
              <RefreshCw
                className={`size-4 ${billedLoading ? "animate-spin" : ""}`}
                aria-hidden
              />
              {t("refresh")}
            </button>
          </div>
          {billedLoading ? (
            <p className="text-center text-slate-500 py-12 flex flex-col items-center gap-2">
              <Loader2 className="size-8 animate-spin text-dairy/70" aria-hidden />
              {t("loading")}
            </p>
          ) : paidLines.length === 0 ? (
            <p className="text-center text-slate-600 py-12 text-sm rounded-xl bg-slate-50 border border-dashed border-slate-200">
              {billedLines.length === 0 ? t("payNoBills") : t("payEmptyPaid")}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
              {paidLines.map(renderPaidCard)}
            </div>
          )}
        </section>
      )}

      {tab === "newBill" && (
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4">
          <div>
            <p className="text-sm text-slate-600 leading-snug">{t("payHintNewBill")}</p>
            <p className="text-xs text-slate-500 leading-snug mt-1 flex items-start gap-1">
              <CalendarRange className="size-3.5 shrink-0 mt-0.5 text-slate-400" aria-hidden />
              {tp("payBillDurationHint", { days: String(settings.billDurationDays) })}
            </p>
          </div>
          <Formik
            enableReinitialize
            initialValues={{ start, end, notes }}
            onSubmit={() => {}}
          >
            {(formik) => (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={`${labelClass} block`}>
                    <CalendarRange className="size-3.5 text-dairy shrink-0" aria-hidden />
                    {t("start")}
                    <input
                      type="date"
                      name="start"
                      value={formik.values.start}
                      onChange={formik.handleChange}
                      onBlur={formik.handleBlur}
                      className={inputClass}
                    />
                  </label>
                  <label className={`${labelClass} block`}>
                    <CalendarRange className="size-3.5 text-dairy shrink-0" aria-hidden />
                    {t("end")}
                    <input
                      type="date"
                      name="end"
                      value={formik.values.end}
                      onChange={formik.handleChange}
                      onBlur={formik.handleBlur}
                      className={inputClass}
                    />
                  </label>
                </div>
                <p className="text-sm text-slate-700 font-medium flex flex-wrap items-center gap-2 px-1">
                  <Sparkles className="size-3.5 text-amber-500" aria-hidden />
                  {formatCalendarRange(formik.values.start, formik.values.end, lang)}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setStart(formik.values.start);
                    setEnd(formik.values.end);
                    setNotes(formik.values.notes);
                    void runPreview(formik.values.start, formik.values.end);
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white px-3 py-2.5 text-sm font-semibold disabled:opacity-50 min-h-11 hover:bg-slate-800 shadow-md active:scale-[0.99] transition-all"
                >
                  {busy ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Receipt className="size-4" aria-hidden />
                  )}
                  {t("payPreviewNewBill")}
                </button>
                <label className={`${labelClass} block`}>
                  <FileText className="size-3.5 text-slate-400" aria-hidden />
                  {t("payNotesOnBill")}
                  <input
                    name="notes"
                    value={formik.values.notes}
                    onChange={(e) => {
                      formik.handleChange(e);
                      setNotes(e.target.value);
                    }}
                    onBlur={formik.handleBlur}
                    className={inputClass}
                  />
                </label>

                {preview && previewMeta && (
                  <>
                    <p className="text-sm text-slate-700 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                      <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                        <Receipt className="size-3.5" aria-hidden />
                        {t("payPreviewPeriod")}:
                      </span>
                      <span>
                        {formatCalendarRange(previewMeta.start, previewMeta.end, lang)} ·{" "}
                        {tp("payPreviewSummary", { count: String(preview.length) })}
                      </span>
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2 max-h-[min(26rem,55vh)] overflow-y-auto pr-1 -mr-1">
                      {preview.map((ln) => {
                        const open = breakdownFarmerId === ln.farmer_id;
                        return (
                          <div
                            key={ln.farmer_id}
                            className="rounded-2xl border border-slate-200 bg-gradient-to-b from-cream/40 to-white p-4 space-y-2 shadow-sm hover:border-dairy/25 transition-colors"
                          >
                            <div className="flex justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">{ln.farmer_name}</p>
                                <p className="text-xs text-slate-500">{ln.village}</p>
                              </div>
                            </div>
                            <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-slate-100/80">
                              <span className="text-sm text-slate-600">{t("payNetBillRupee")}</span>
                              <span className="text-xl font-bold text-dairy tabular-nums">
                                {formatInr(ln.net_payable)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setBreakdownFarmerId(open ? null : ln.farmer_id)
                              }
                              className="text-xs font-semibold text-dairy inline-flex items-center gap-1 hover:underline"
                            >
                              {open ? (
                                <ChevronUp className="size-3.5" aria-hidden />
                              ) : (
                                <ChevronDown className="size-3.5" aria-hidden />
                              )}
                              {open ? t("payHideBreakdown") : t("payShowBreakdown")}
                            </button>
                            {open && (
                              <dl className="grid grid-cols-2 gap-2 text-sm border-t border-slate-100 pt-3">
                                <dt className="text-slate-500">{t("payMilkRupee")}</dt>
                                <dd className="text-right tabular-nums">{formatInr(ln.milk_amount)}</dd>
                                <dt className="text-slate-500">{t("payLedgerRupee")}</dt>
                                <dd className="text-right tabular-nums">{formatInr(ln.ledger_net)}</dd>
                              </dl>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {preview.length > 0 ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          void confirmSettlement(
                            formik.values.start,
                            formik.values.end,
                            formik.values.notes
                          );
                        }}
                        className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dairy bg-dairy text-white px-3 py-2.5 text-sm font-semibold hover:brightness-105 disabled:opacity-50 min-h-11 shadow-md active:scale-[0.99] transition-all"
                      >
                        {busy ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden />
                        ) : (
                          <CheckCircle2 className="size-4" aria-hidden />
                        )}
                        {t("payConfirmSettlement")}
                      </button>
                    ) : (
                      <p className="text-sm text-slate-500 text-center py-4">{t("payNothingToBill")}</p>
                    )}
                  </>
                )}
              </>
            )}
          </Formik>
        </section>
      )}
    </div>
  );
}
