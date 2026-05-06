import { useCallback, useEffect, useState } from "react";
import { apiGet, apiSend, formatInr, todayIso } from "../api";
import { useI18n } from "../i18n/I18nContext";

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
};

function addDaysIso(iso: string, delta: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

type TabId = "billed" | "unbilled";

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

export function SettlementPage() {
  const { t, tp } = useI18n();
  const [tab, setTab] = useState<TabId>("billed");

  const [billedLines, setBilledLines] = useState<BilledHistoryLine[]>([]);
  const [billedLoading, setBilledLoading] = useState(false);

  const [expandPaymentKey, setExpandPaymentKey] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"cash" | "upi" | "bank" | "other" | "">("");
  const [payNote, setPayNote] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  const [start, setStart] = useState(() => addDaysIso(todayIso(), -14));
  const [end, setEnd] = useState(() => todayIso());
  const [preview, setPreview] = useState<PreviewLine[] | null>(null);
  const [previewMeta, setPreviewMeta] = useState<{ start: string; end: string } | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const loadBilledHistory = useCallback(async () => {
    setBilledLoading(true);
    setErr(null);
    try {
      const j = await apiGet<{ lines: BilledHistoryLine[] }>("/api/settlements/billed-lines");
      setBilledLines(j.lines);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("errLoadBilled"));
      setBilledLines([]);
    } finally {
      setBilledLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (tab === "billed") void loadBilledHistory();
  }, [tab, loadBilledHistory]);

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
      } = { paid };
      if (paid) {
        body.paid_amount_rupees = parseFloat(payAmount);
        if (Number.isNaN(body.paid_amount_rupees) || body.paid_amount_rupees < 0) {
          throw new Error(t("errValidPaidAmount"));
        }
        body.payment_method = payMethod || null;
        body.payment_note = payNote.trim() || null;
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
      setErr(e instanceof Error ? e.message : t("errPaymentFailed"));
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
      });
      setNotes("");
      setPreview(null);
      setPreviewMeta(null);
      setOk(t("paySettlementRecorded"));
      setTab("billed");
      await loadBilledHistory();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("errSettlementCreate"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-2xl md:text-3xl font-semibold">{t("payTitle")}</h1>
        <p className="text-slate-600 mt-1 text-sm max-w-2xl">{t("payIntro")}</p>
      </header>

      {err && (
        <div className="rounded-xl bg-red-50 border border-red-100 text-red-800 px-4 py-3 text-sm">{err}</div>
      )}
      {ok && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-900 px-4 py-3 text-sm">
          {ok}
        </div>
      )}

      <div className="flex gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80 w-fit">
        <button
          type="button"
          onClick={() => {
            setOk(null);
            setTab("billed");
          }}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            tab === "billed"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {t("payTabBilled")}
        </button>
        <button
          type="button"
          onClick={() => {
            setOk(null);
            setTab("unbilled");
          }}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            tab === "unbilled"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {t("payTabUnbilled")}
        </button>
      </div>

      {tab === "billed" && (
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display font-semibold text-lg text-slate-900">{t("payBillHistory")}</h2>
            <button
              type="button"
              disabled={billedLoading}
              onClick={() => void loadBilledHistory()}
              className="text-sm font-semibold text-dairy hover:underline disabled:opacity-50"
            >
              {t("refresh")}
            </button>
          </div>
          <p className="text-sm text-slate-600">{t("payBillHistoryHint")}</p>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-[1100px] w-full text-sm">
              <thead className="bg-cream-dark/70 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-3 font-semibold whitespace-nowrap">{t("payBillNum")}</th>
                  <th className="px-3 py-3 font-semibold whitespace-nowrap">{t("payPreviewPeriod")}</th>
                  <th className="px-3 py-3 font-semibold">{t("note")}</th>
                  <th className="px-3 py-3 font-semibold">{t("farmer")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("payMilkRupee")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("payLedgerRupee")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("payBillRupee")}</th>
                  <th className="px-3 py-3 font-semibold text-center">{t("payPaidQuestion")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("payPaidRupee")}</th>
                  <th className="px-3 py-3 font-semibold">{t("payHowCol")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("payLeftRupee")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("payActionCol")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {billedLoading ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-10 text-center text-slate-500">
                      {t("loading")}
                    </td>
                  </tr>
                ) : billedLines.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-10 text-center text-slate-500">
                      {t("payNoBills")}
                    </td>
                  </tr>
                ) : (
                  billedLines.flatMap((ln) => {
                    const key = `${ln.settlement_id}-${ln.farmer_id}`;
                    const expanded = expandPaymentKey === key;
                    const noteShort =
                      ln.settlement_notes && ln.settlement_notes.length > 40
                        ? `${ln.settlement_notes.slice(0, 37)}…`
                        : (ln.settlement_notes ?? "—");
                    const mainRow = (
                      <tr key={key} className="hover:bg-cream/40 align-top">
                        <td className="px-3 py-2 whitespace-nowrap font-medium tabular-nums">
                          #{ln.settlement_id}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-xs">
                          {ln.settlement_start_date}
                          <span className="text-slate-400"> → </span>
                          {ln.settlement_end_date}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-600 max-w-[140px]" title={ln.settlement_notes ?? undefined}>
                          {noteShort}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium">{ln.farmer_name}</div>
                          <div className="text-xs text-slate-500">{ln.village}</div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatInr(ln.milk_amount)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatInr(ln.ledger_net)}</td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums">
                          {formatInr(ln.net_payable)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {ln.paid_at ? (
                            <span className="text-emerald-700 font-medium text-xs">{t("yes")}</span>
                          ) : (
                            <span className="text-slate-500 text-xs">{t("no")}</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {ln.paid_at && ln.effective_paid_amount
                            ? formatInr(ln.effective_paid_amount)
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-600">
                          {paymentMethodLabel(ln.payment_method, t)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold text-dairy">
                          {formatInr(ln.remainder)}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openPaymentForm(ln)}
                            className="text-dairy text-xs font-semibold hover:underline"
                          >
                            {expanded ? t("close") : ln.paid_at ? t("adjust") : t("pay")}
                          </button>
                        </td>
                      </tr>
                    );
                    if (!expanded) return [mainRow];
                    const formRow = (
                      <tr key={`${key}-form`} className="bg-slate-50">
                        <td colSpan={12} className="px-4 py-4">
                          <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3 max-w-4xl">
                            <label className="text-xs text-slate-600 block sm:col-span-2">
                              {t("payTotalPaidSoFar")}
                              <input
                                value={payAmount}
                                onChange={(e) => setPayAmount(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                              />
                            </label>
                            <label className="text-xs text-slate-600 block">
                              {t("method")}
                              <select
                                value={payMethod}
                                onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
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
                                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                              />
                            </label>
                            <div className="flex flex-wrap gap-2 items-end sm:col-span-2 md:col-span-4">
                              <button
                                type="button"
                                disabled={payBusy}
                                onClick={() => void savePayment(ln, true)}
                                className="rounded-lg bg-dairy text-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
                              >
                                {t("paySavePayment")}
                              </button>
                              <button
                                type="button"
                                disabled={payBusy}
                                onClick={() => void savePayment(ln, false)}
                                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
                              >
                                {t("payMarkUnpaid")}
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                    return [mainRow, formRow];
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "unbilled" && (
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 md:p-6 space-y-4">
          <h2 className="font-display font-semibold text-lg text-slate-900">{t("payUnbilledTitle")}</h2>
          <p className="text-sm text-slate-600">{t("payUnbilledHint")}</p>
          <div className="flex flex-wrap gap-3 items-end">
            <label className="text-sm text-slate-600">
              {t("start")}
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm text-slate-600">
              {t("end")}
              <input
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runPreview()}
              className="rounded-lg bg-slate-800 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              {t("payPreviewUnbilled")}
            </button>
          </div>
          <label className="block text-sm text-slate-600 max-w-xl">
            {t("payNotesOnBill")}
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>

          {preview && previewMeta && (
            <>
              <p className="text-sm text-slate-700">
                {t("payPreviewPeriod")}{" "}
                <strong>{previewMeta.start}</strong> → <strong>{previewMeta.end}</strong> ·{" "}
                {tp("payPreviewSummary", { count: String(preview.length) })}
              </p>
              <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-[min(28rem,55vh)] overflow-y-auto">
                <table className="min-w-[640px] w-full text-sm">
                  <thead className="bg-cream-dark/60 sticky top-0 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold">{t("farmer")}</th>
                      <th className="px-3 py-2 text-right font-semibold">{t("payMilkRupee")}</th>
                      <th className="px-3 py-2 text-right font-semibold">{t("payLedgerRupee")}</th>
                      <th className="px-3 py-2 text-right font-semibold">{t("payNetBillRupee")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {preview.map((ln) => (
                      <tr key={ln.farmer_id}>
                        <td className="px-3 py-2">
                          <div className="font-medium">{ln.farmer_name}</div>
                          <div className="text-xs text-slate-500">{ln.village}</div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatInr(ln.milk_amount)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatInr(ln.ledger_net)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {formatInr(ln.net_payable)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {preview.length > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void confirmSettlement()}
                  className="rounded-lg border border-dairy text-dairy px-4 py-2 text-sm font-semibold hover:bg-dairy/10 disabled:opacity-50"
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
