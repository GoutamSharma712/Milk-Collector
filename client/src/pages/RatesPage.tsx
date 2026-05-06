import { useEffect, useState } from "react";
import { apiGet, apiSend, formatInr } from "../api";
import { useI18n } from "../i18n/I18nContext";

type RateKind = "advance" | "regular";

type Rule = {
  id: number;
  effective_from: string;
  effective_to: string | null;
  rate_kind: RateKind;
  rupees_per_fat_point_per_liter: { rupees: number };
  note: string | null;
};

export function RatesPage() {
  const { t } = useI18n();
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rate, setRate] = useState("9");
  const [note, setNote] = useState("");
  const [ruleKind, setRuleKind] = useState<RateKind>("regular");

  async function load() {
    const data = await apiGet<{ rules: Rule[] }>("/api/fat-rate-rules");
    setRules(data.rules);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        await load();
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : t("errLoadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  const today = new Date().toISOString().slice(0, 10);
  function currentForKind(kind: RateKind): Rule | undefined {
    return rules.find(
      (r) =>
        r.rate_kind === kind &&
        r.effective_from <= today &&
        (!r.effective_to || r.effective_to >= today)
    );
  }
  const currentRegular = currentForKind("regular");
  const currentAdvance = currentForKind("advance");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await apiSend("/api/fat-rate-rules", "POST", {
        effective_from: from,
        effective_to: to.trim() ? to : null,
        rupees_per_fat_point_per_liter: parseFloat(rate),
        note: note.trim() || null,
        rate_kind: ruleKind,
      });
      setFrom("");
      setTo("");
      setRate("9");
      setNote("");
      setRuleKind("regular");
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errSaveFailed"));
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-2xl md:text-3xl font-semibold">{t("ratesTitle")}</h1>
        <p className="text-slate-600 mt-1 text-sm">{t("ratesSubtitle")}</p>
      </header>

      <div className="grid md:grid-cols-2 gap-3">
        {currentRegular && (
          <div className="rounded-2xl bg-dairy/10 border border-dairy/20 px-4 py-3 text-sm text-dairy">
            <span className="font-semibold">{t("ratesRegularCurrent")}</span>{" "}
            {formatInr(currentRegular.rupees_per_fat_point_per_liter)} {t("ratesPerFatPoint")}{" "}
            {currentRegular.effective_from}
            {currentRegular.effective_to ? ` → ${currentRegular.effective_to}` : ` ${t("ratesOpenEnded")}`}
          </div>
        )}
        {currentAdvance && (
          <div className="rounded-2xl bg-amber-50 border border-amber-100 px-4 py-3 text-sm text-amber-950">
            <span className="font-semibold">{t("ratesAdvanceCurrent")}</span>{" "}
            {formatInr(currentAdvance.rupees_per_fat_point_per_liter)} {t("ratesPerFatPoint")}{" "}
            {currentAdvance.effective_from}
            {currentAdvance.effective_to ? ` → ${currentAdvance.effective_to}` : ` ${t("ratesOpenEnded")}`}
          </div>
        )}
      </div>

      {err && (
        <div className="rounded-xl bg-red-50 border border-red-100 text-red-800 px-4 py-3 text-sm">{err}</div>
      )}

      <form
        onSubmit={submit}
        className="rounded-2xl bg-white border border-slate-200/80 p-4 md:p-6 shadow-sm grid md:grid-cols-2 gap-4"
      >
        <h2 className="md:col-span-2 font-display font-semibold">{t("ratesAddRule")}</h2>
        <label className="text-sm block">
          <span className="text-slate-600">{t("ratesEffectiveFrom")}</span>
          <input
            required
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
          />
        </label>
        <label className="text-sm block">
          <span className="text-slate-600">{t("ratesEffectiveTo")}</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
          />
        </label>
        <label className="text-sm block">
          <span className="text-slate-600">{t("ratesRupeePerFatPoint")}</span>
          <input
            required
            type="number"
            min={0.01}
            step="0.01"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
          />
        </label>
        <label className="text-sm block">
          <span className="text-slate-600">{t("ratesRateType")}</span>
          <select
            value={ruleKind}
            onChange={(e) => setRuleKind(e.target.value as RateKind)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-dairy/40"
          >
            <option value="regular">{t("ratesRegularFarmers")}</option>
            <option value="advance">{t("ratesAdvanceFarmers")}</option>
          </select>
        </label>
        <label className="text-sm block md:col-span-2">
          <span className="text-slate-600">{t("note")}</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
          />
        </label>
        <div className="md:col-span-2">
          <button
            type="submit"
            className="rounded-lg bg-dairy text-white text-sm font-medium px-4 py-2 hover:bg-dairy-light"
          >
            {t("ratesSaveRule")}
          </button>
        </div>
      </form>

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 font-display font-semibold">{t("ratesAllRules")}</div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-cream-dark/50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">{t("ratesTypeCol")}</th>
                <th className="px-4 py-3 font-medium">{t("ratesFrom")}</th>
                <th className="px-4 py-3 font-medium">{t("ratesTo")}</th>
                <th className="px-4 py-3 font-medium">{t("ratesRateCol")}</th>
                <th className="px-4 py-3 font-medium hidden md:table-cell">{t("ratesNoteCol")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-slate-500">
                    {t("loading")}
                  </td>
                </tr>
              ) : rules.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-slate-500">
                    {t("ratesNoRules")}
                  </td>
                </tr>
              ) : (
                rules.map((r) => (
                  <tr key={r.id} className="hover:bg-cream/60">
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-700">
                      {r.rate_kind === "advance" ? t("advance") : t("regular")}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.effective_from}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.effective_to ?? "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium">
                      {formatInr(r.rupees_per_fat_point_per_liter)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 hidden md:table-cell">
                      {r.note ?? "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
