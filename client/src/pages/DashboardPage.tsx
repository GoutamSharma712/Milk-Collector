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
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-2xl md:text-3xl font-semibold text-slate-900">
          {t("dashTitle")}
        </h1>
        <p className="text-slate-600 mt-1 text-sm md:text-base">{t("dashSubtitle")}</p>
      </header>

      {loading && (
        <div className="rounded-2xl bg-white border border-slate-200/80 p-8 text-slate-500 animate-pulse">
          {t("dashLoadingToday")}
        </div>
      )}
      {err && (
        <div className="rounded-xl bg-red-50 border border-red-100 text-red-800 px-4 py-3 text-sm">
          {err}
        </div>
      )}
      {data && !loading && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-sm">
            <p className="text-xs uppercase tracking-wide text-slate-500 font-medium">
              {t("dashTodayLiters")}
            </p>
            <p className="font-display text-3xl font-semibold text-dairy mt-2">
              {data.total_liters.toLocaleString("en-IN", { maximumFractionDigits: 2 })} L
            </p>
            <p className="text-xs text-slate-500 mt-2">
              {t("dashDate")} {data.date}
            </p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-dairy to-dairy-light text-white p-6 shadow-md">
            <p className="text-xs uppercase tracking-wide text-white/80 font-medium">
              {t("dashEstimatedValue")}
            </p>
            <p className="font-display text-3xl font-semibold mt-2">
              {formatInr(data.milk_amount)}
            </p>
            <p className="text-xs text-white/80 mt-2 leading-relaxed">
              {t("dashEstimatedHint")}
            </p>
          </div>
        </div>
      )}

      <section>
        <h2 className="font-display text-lg font-semibold text-slate-900 mb-3">{t("dashQuickActions")}</h2>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <Link
            to="/milk"
            className="rounded-xl bg-white border border-slate-200/80 p-4 hover:border-dairy/40 hover:shadow-md transition-shadow"
          >
            <span className="font-medium text-slate-900">{t("dashQuickMilkCard")}</span>
            <p className="text-xs text-slate-500 mt-1">{t("dashQuickMilkDesc")}</p>
          </Link>
          <Link
            to="/payments"
            className="rounded-xl bg-white border border-slate-200/80 p-4 hover:border-dairy/40 hover:shadow-md transition-shadow"
          >
            <span className="font-medium text-slate-900">{t("dashPaymentsCard")}</span>
            <p className="text-xs text-slate-500 mt-1">{t("dashPaymentsDesc")}</p>
          </Link>
          <Link
            to="/farmers"
            className="rounded-xl bg-white border border-slate-200/80 p-4 hover:border-dairy/40 hover:shadow-md transition-shadow"
          >
            <span className="font-medium text-slate-900">{t("dashFarmersCard")}</span>
            <p className="text-xs text-slate-500 mt-1">{t("dashFarmersDesc")}</p>
          </Link>
          <Link
            to="/rates"
            className="rounded-xl bg-white border border-slate-200/80 p-4 hover:border-dairy/40 hover:shadow-md transition-shadow"
          >
            <span className="font-medium text-slate-900">{t("dashRatesCard")}</span>
            <p className="text-xs text-slate-500 mt-1">{t("dashRatesDesc")}</p>
          </Link>
        </div>
      </section>
    </div>
  );
}
