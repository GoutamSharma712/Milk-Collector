import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiGet, formatInr } from "../api";
import { useI18n } from "../i18n/I18nContext";

type Dash = {
  date: string;
  total_liters: number;
  milk_amount: { rupees: number };
};

export function DashboardPage() {
  const { t } = useI18n();
  const [data, setData] = useState<Dash | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const j = await apiGet<Dash>("/api/collections/dashboard-today");
        if (!cancelled) setData(j);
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

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-xl md:text-2xl font-semibold text-slate-900 leading-tight">
          {t("dashTitle")}
        </h1>
        <p className="text-slate-600 mt-0.5 text-sm leading-snug">{t("dashSubtitle")}</p>
      </header>

      {loading && (
        <div className="rounded-xl bg-white border border-slate-200/80 p-5 text-slate-500 animate-pulse text-sm">
          {t("dashLoadingToday")}
        </div>
      )}
      {err && (
        <div className="rounded-lg bg-red-50 border border-red-100 text-red-800 px-3 py-2 text-sm">
          {err}
        </div>
      )}
      {data && !loading && (
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-xl bg-white border border-slate-200/80 p-4 shadow-sm">
            <p className="text-[11px] uppercase tracking-wide text-slate-500 font-medium">
              {t("dashTodayLiters")}
            </p>
            <p className="font-display text-2xl font-semibold text-dairy mt-1">
              {data.total_liters.toLocaleString("en-IN", { maximumFractionDigits: 2 })} L
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {t("dashDate")} {data.date}
            </p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-dairy to-dairy-light text-white p-4 shadow-md">
            <p className="text-[11px] uppercase tracking-wide text-white/80 font-medium">
              {t("dashEstimatedValue")}
            </p>
            <p className="font-display text-2xl font-semibold mt-1">
              {formatInr(data.milk_amount)}
            </p>
            <p className="text-xs text-white/80 mt-1 leading-snug">
              {t("dashEstimatedHint")}
            </p>
          </div>
        </div>
      )}

      <section>
        <h2 className="font-display text-base font-semibold text-slate-900 mb-2">{t("dashQuickActions")}</h2>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
          <Link
            to="/milk"
            className="rounded-lg bg-white border border-slate-200/80 p-3 hover:border-dairy/40 hover:shadow-sm transition-shadow"
          >
            <span className="font-medium text-slate-900 text-sm">{t("dashQuickMilkCard")}</span>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{t("dashQuickMilkDesc")}</p>
          </Link>
          <Link
            to="/payments"
            className="rounded-lg bg-white border border-slate-200/80 p-3 hover:border-dairy/40 hover:shadow-sm transition-shadow"
          >
            <span className="font-medium text-slate-900 text-sm">{t("dashPaymentsCard")}</span>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{t("dashPaymentsDesc")}</p>
          </Link>
          <Link
            to="/farmers"
            className="rounded-lg bg-white border border-slate-200/80 p-3 hover:border-dairy/40 hover:shadow-sm transition-shadow"
          >
            <span className="font-medium text-slate-900 text-sm">{t("dashFarmersCard")}</span>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{t("dashFarmersDesc")}</p>
          </Link>
          <Link
            to="/rates"
            className="rounded-lg bg-white border border-slate-200/80 p-3 hover:border-dairy/40 hover:shadow-sm transition-shadow"
          >
            <span className="font-medium text-slate-900 text-sm">{t("dashRatesCard")}</span>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{t("dashRatesDesc")}</p>
          </Link>
        </div>
      </section>
    </div>
  );
}
