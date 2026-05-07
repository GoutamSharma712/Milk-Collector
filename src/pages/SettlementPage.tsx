import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

export function SettlementPage() {
  const { t, tp, lang } = useI18n();
  const { settings, activeOperator } = useSupplier();
  const [tab, setTab] = useState<TabId>("due");

  const [billedLines, setBilledLines] = useState<BilledHistoryLine[]>([]);
  const [billedLoading, setBilledLoading] = useState(false);
  const newBillRangeDefaultsDone = useRef(false);

  const [expandPaymentKey, setExpandPaymentKey] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"cash" | "upi" | "bank" | "other" | "">("");
  const [payNote, setPayNote] = useState("");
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
    if (!line.paid_at) {
      setPayAmount(String(line.net_payable.rupees));
    } else {
      const cum = line.effective_paid_amount?.rupees ?? line.net_payable.rupees;
      setPayAmount(String(cum));
    }
    setPayMethod((line.payment_method as typeof payMethod) || "");
    setPayNote(line.payment_note ?? "");
  }

  async function savePayment(line: BilledHistoryLine, paid: boolean) {
    setPayBusy(true);
    setErr(null);
    setOk(null);
    try {
      const body: {
        paid: boolean;
        paid_amount_rupees?: number;
        payment_method?: string | null;
        payment_note?: string | null;
        recorded_by?: string;
      } = { paid };
      if (paid) {
        body.paid_amount_rupees = parseFloat(payAmount);
        if (Number.isNaN(body.paid_amount_rupees) || body.paid_amount_rupees < 0) {
          throw new Error(t("errValidPaidAmount"));
        }
        body.payment_method = payMethod || null;
        body.payment_note = payNote.trim() || null;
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

  async function runPreview() {
    setErr(null);
    setBusy(true);
    try {
      const q = new URLSearchParams({ start, end });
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

  async function confirmSettlement() {
    setErr(null);
    setBusy(true);
    try {
      await apiSend("/api/settlements", "POST", {
        start_date: start,
        end_date: end,
        notes: notes.trim() || null,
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

  async function saveComment(line: BilledHistoryLine) {
    setPayBusy(true);
    setErr(null);
    setOk(null);
    try {
      await apiSend(
        `/api/settlements/${line.settlement_id}/lines/${line.farmer_id}/paid`,
        "PATCH",
        {
          paid: true,
          payment_note: payNote.trim() || null,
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
        <div className="mt-3 rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-3">
          <p className="text-xs text-slate-600 leading-snug">{t("payPaidLockedHint")}</p>
          <dl className="text-sm grid gap-1.5 text-slate-700 border border-slate-100 rounded-lg p-2 bg-white">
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
          <label className="text-xs text-slate-600 block">
            {t("payCommentLabel")}
            <textarea
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[4.5rem] resize-y"
            />
          </label>
          <button
            type="button"
            disabled={payBusy}
            onClick={() => void saveComment(ln)}
            className="w-full rounded-lg bg-dairy text-white px-3 py-2 text-sm font-semibold disabled:opacity-50 min-h-10"
          >
            {payBusy ? t("saving") : t("paySaveComment")}
          </button>
        </div>
      );
    }

    return (
      <div className="mt-3 rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-3">
        <div className="grid gap-3">
          <label className="text-xs text-slate-600 block">
            {t("payTotalPaidSoFar")}
            <input
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              inputMode="decimal"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-10"
            />
          </label>
          <label className="text-xs text-slate-600 block">
            {t("method")}
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-10 bg-white"
            >
              <option value="">—</option>
              <option value="cash">{t("cash")}</option>
              <option value="upi">{t("upi")}</option>
              <option value="bank">{t("bank")}</option>
              <option value="other">{t("other")}</option>
            </select>
          </label>
          <label className="text-xs text-slate-600 block">
            {t("note")}
            <input
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-10"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={payBusy}
            onClick={() => void savePayment(ln, true)}
            className="flex-1 min-w-[8rem] rounded-lg bg-dairy text-white px-3 py-2 text-sm font-semibold disabled:opacity-50 min-h-10"
          >
            {t("paySavePayment")}
          </button>
          <button
            type="button"
            disabled={payBusy}
            onClick={() => void savePayment(ln, false)}
            className="flex-1 min-w-[8rem] rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50 min-h-10"
          >
            {t("payMarkUnpaid")}
          </button>
        </div>
      </div>
    );
  }

  function renderDueCard(ln: BilledHistoryLine) {
    const key = `${ln.settlement_id}-${ln.farmer_id}`;
    const expanded = expandPaymentKey === key;
    return (
      <article
        key={key}
        className="rounded-xl border border-slate-200/90 bg-white shadow-sm p-3 space-y-1.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-900 text-sm">{ln.farmer_name}</p>
            <p className="text-sm text-slate-500">{ln.village}</p>
          </div>
          <span className="text-xs font-medium text-slate-500 shrink-0">
            {t("payBillNum")} {ln.settlement_id}
          </span>
        </div>
        <p className="text-sm text-slate-600">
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
        <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
          <span className="text-sm text-slate-600">{t("payAmountDue")}</span>
          <span className="text-xl font-bold text-dairy tabular-nums">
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
          className="w-full rounded-lg border border-dairy text-dairy py-2 text-sm font-semibold min-h-10 mt-1 hover:bg-dairy/10"
        >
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
        className="rounded-xl border border-slate-200/90 bg-white shadow-sm p-3 space-y-1.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-900 text-sm">{ln.farmer_name}</p>
            <p className="text-sm text-slate-500">{ln.village}</p>
          </div>
          <span className="text-xs font-medium text-slate-500 shrink-0">
            {t("payBillNum")} {ln.settlement_id}
          </span>
        </div>
        <p className="text-sm text-slate-600">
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
        <p className="text-sm text-emerald-800 font-medium">{paidLabel}</p>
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
          <p className="text-xs text-slate-600 border-l-2 border-slate-200 pl-2 py-0.5">
            {ln.payment_note}
          </p>
        )}
        <button
          type="button"
          onClick={() => openPaymentForm(ln)}
          className="w-full rounded-lg border border-slate-200 py-2 text-sm font-semibold text-slate-800 min-h-10 hover:bg-slate-50"
        >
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
    <div className="space-y-4 max-w-lg md:max-w-3xl mx-auto px-0.5">
      <header>
        <h1 className="font-display text-xl font-semibold text-slate-900 leading-tight">{t("payTitle")}</h1>
        <p className="text-slate-600 mt-0.5 text-sm leading-snug">{t("payIntro")}</p>
      </header>

      {err && (
        <div className="rounded-lg bg-red-50 border border-red-100 text-red-800 px-3 py-2 text-sm">{err}</div>
      )}
      {ok && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-900 px-3 py-2 text-sm">
          {ok}
        </div>
      )}

      <div className="rounded-xl bg-cream-dark/40 border border-slate-200/80 px-3 py-2 flex flex-wrap items-end gap-3">
        <RecordedByField className="block text-sm min-w-[12rem]" />
      </div>

      <div className="flex gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80 w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            setOk(null);
            setTab("due");
          }}
          className={`flex-1 min-w-[5.5rem] shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition-colors min-h-10 ${
            tab === "due" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {t("payTabDue")}
        </button>
        <button
          type="button"
          onClick={() => {
            setOk(null);
            setTab("paid");
          }}
          className={`flex-1 min-w-[5.5rem] shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition-colors min-h-10 ${
            tab === "paid" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {t("payTabPaid")}
        </button>
        <button
          type="button"
          onClick={() => {
            setOk(null);
            setTab("newBill");
          }}
          className={`flex-1 min-w-[5.5rem] shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition-colors min-h-10 ${
            tab === "newBill" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {t("payTabNewBill")}
        </button>
      </div>

      {tab === "due" && (
        <section className="rounded-xl bg-white border border-slate-200/80 shadow-sm p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-slate-600 leading-snug">{t("payHintDue")}</p>
            <button
              type="button"
              disabled={billedLoading}
              onClick={() => void loadBilledHistory()}
              className="text-sm font-semibold text-dairy shrink-0 hover:underline disabled:opacity-50"
            >
              {t("refresh")}
            </button>
          </div>
          {billedLoading ? (
            <p className="text-center text-slate-500 py-7">{t("loading")}</p>
          ) : dueLines.length === 0 ? (
            <p className="text-center text-slate-600 py-7 text-sm">
              {billedLines.length === 0 ? t("payNoBills") : t("payEmptyDue")}
            </p>
          ) : (
            <div className="space-y-2">{dueLines.map(renderDueCard)}</div>
          )}
        </section>
      )}

      {tab === "paid" && (
        <section className="rounded-xl bg-white border border-slate-200/80 shadow-sm p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-slate-600 leading-snug">{t("payHintPaid")}</p>
            <button
              type="button"
              disabled={billedLoading}
              onClick={() => void loadBilledHistory()}
              className="text-sm font-semibold text-dairy shrink-0 hover:underline disabled:opacity-50"
            >
              {t("refresh")}
            </button>
          </div>
          {billedLoading ? (
            <p className="text-center text-slate-500 py-7">{t("loading")}</p>
          ) : paidLines.length === 0 ? (
            <p className="text-center text-slate-600 py-7 text-sm">
              {billedLines.length === 0 ? t("payNoBills") : t("payEmptyPaid")}
            </p>
          ) : (
            <div className="space-y-2">{paidLines.map(renderPaidCard)}</div>
          )}
        </section>
      )}

      {tab === "newBill" && (
        <section className="rounded-xl bg-white border border-slate-200/80 shadow-sm p-3 space-y-3">
          <p className="text-sm text-slate-600 leading-snug">{t("payHintNewBill")}</p>
          <p className="text-xs text-slate-500 leading-snug">
            {tp("payBillDurationHint", { days: String(settings.billDurationDays) })}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-sm text-slate-600">
              {t("start")}
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-10"
              />
            </label>
            <label className="block text-sm text-slate-600">
              {t("end")}
              <input
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-10"
              />
            </label>
          </div>
          <p className="text-sm text-slate-700 font-medium">
            {formatCalendarRange(start, end, lang)}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runPreview()}
            className="w-full rounded-lg bg-slate-800 text-white px-3 py-2 text-sm font-semibold disabled:opacity-50 min-h-10"
          >
            {t("payPreviewNewBill")}
          </button>
          <label className="block text-sm text-slate-600">
            {t("payNotesOnBill")}
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-10"
            />
          </label>

          {preview && previewMeta && (
            <>
              <p className="text-sm text-slate-700">
                <span className="text-slate-500">{t("payPreviewPeriod")}: </span>
                {formatCalendarRange(previewMeta.start, previewMeta.end, lang)} ·{" "}
                {tp("payPreviewSummary", { count: String(preview.length) })}
              </p>
              <div className="space-y-2 max-h-[min(24rem,50vh)] overflow-y-auto pr-1">
                {preview.map((ln) => {
                  const open = breakdownFarmerId === ln.farmer_id;
                  return (
                    <div
                      key={ln.farmer_id}
                      className="rounded-xl border border-slate-200 bg-cream/30 p-3 space-y-1.5"
                    >
                      <div className="flex justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">{ln.farmer_name}</p>
                          <p className="text-xs text-slate-500">{ln.village}</p>
                        </div>
                      </div>
                      <div className="flex items-baseline justify-between gap-2 pt-1">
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
                        className="text-xs font-semibold text-dairy hover:underline"
                      >
                        {open ? t("payHideBreakdown") : t("payShowBreakdown")}
                      </button>
                      {open && (
                        <dl className="grid grid-cols-2 gap-2 text-sm border-t border-slate-100 pt-2">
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
                  onClick={() => void confirmSettlement()}
                  className="w-full rounded-lg border-2 border-dairy bg-dairy/10 text-dairy px-3 py-2 text-sm font-semibold hover:bg-dairy/15 disabled:opacity-50 min-h-10"
                >
                  {t("payConfirmSettlement")}
                </button>
              ) : (
                <p className="text-sm text-slate-500">{t("payNothingToBill")}</p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
