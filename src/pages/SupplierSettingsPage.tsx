import { useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import { useSupplier } from "../supplier/SupplierContext";

const DAY_PRESETS = [7, 10, 15, 30];

export function SupplierSettingsPage() {
  const { t } = useI18n();
  const { settings, updateSettings } = useSupplier();
  const [dairyName, setDairyName] = useState(settings.dairyName);
  const [operatorName1, setOperatorName1] = useState(settings.operatorName1);
  const [operatorName2, setOperatorName2] = useState(settings.operatorName2);
  const [billDays, setBillDays] = useState(String(settings.billDurationDays));
  const [ok, setOk] = useState(false);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseInt(billDays, 10);
    updateSettings({
      dairyName,
      operatorName1,
      operatorName2,
      billDurationDays: Number.isFinite(n) ? n : settings.billDurationDays,
    });
    setOk(true);
    window.setTimeout(() => setOk(false), 2500);
  }

  return (
    <div className="space-y-5 max-w-xl">
      <header>
        <h1 className="font-display text-xl md:text-2xl font-semibold text-slate-900 leading-tight">
          {t("supplierPageTitle")}
        </h1>
        <p className="text-slate-600 mt-0.5 text-sm leading-snug">{t("supplierPageSubtitle")}</p>
      </header>

      {ok && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-900 px-3 py-2 text-sm">
          {t("supplierSaved")}
        </div>
      )}

      <form
        onSubmit={onSubmit}
        className="rounded-xl bg-white border border-slate-200/80 p-4 md:p-5 shadow-sm space-y-4"
      >
        <label className="block text-sm">
          <span className="text-slate-600">{t("supplierDairyName")}</span>
          <input
            value={dairyName}
            onChange={(e) => setDairyName(e.target.value)}
            placeholder={t("brandTitle")}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
          />
          <span className="text-[11px] text-slate-500 mt-0.5 block">{t("supplierDairyHint")}</span>
        </label>

        <fieldset className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
          <legend className="text-xs font-semibold text-slate-500 px-1">
            {t("supplierOperatorLegend")}
          </legend>
          <label className="block text-sm">
            <span className="text-slate-600">{t("supplierOperator1")}</span>
            <input
              value={operatorName1}
              onChange={(e) => setOperatorName1(e.target.value)}
              autoComplete="off"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-dairy/40"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">{t("supplierOperator2")}</span>
            <input
              value={operatorName2}
              onChange={(e) => setOperatorName2(e.target.value)}
              autoComplete="off"
              placeholder={t("supplierOperator2Placeholder")}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-dairy/40"
            />
          </label>
        </fieldset>
        <p className="text-xs text-slate-500 leading-snug">{t("supplierOperatorHint")}</p>

        <div>
          <label className="block text-sm">
            <span className="text-slate-600">{t("supplierBillDays")}</span>
            <input
              type="number"
              min={1}
              max={120}
              value={billDays}
              onChange={(e) => setBillDays(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
            />
          </label>
          <div className="flex flex-wrap gap-2 mt-2">
            {DAY_PRESETS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setBillDays(String(d))}
                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-cream-dark"
              >
                {d} {t("supplierDaysSuffix")}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-2 leading-snug">{t("supplierBillHint")}</p>
        </div>

        <button
          type="submit"
          className="rounded-lg bg-dairy text-white text-sm font-semibold px-4 py-2.5 hover:bg-dairy-light"
        >
          {t("supplierSave")}
        </button>
      </form>
    </div>
  );
}
