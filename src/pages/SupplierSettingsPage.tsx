import { useEffect, useMemo, useRef, useState } from "react";
import { Formik } from "formik";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Save,
  Users,
  UserSquare2,
} from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { useSupplier } from "../supplier/SupplierContext";
import { RecordedByField } from "../components/RecordedByField";

const DAY_PRESETS = [7, 10, 15, 30] as const;

type FormValues = {
  dairyName: string;
  operatorName1: string;
  operatorName2: string;
  billDurationDays: string;
};

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm transition-[box-shadow,border-color] focus:outline-none focus:ring-2 focus:ring-dairy/25 focus:border-dairy/50";

const labelClass = "text-xs font-medium text-slate-600 flex items-center gap-1.5";

export function SupplierSettingsPage() {
  const { t } = useI18n();
  const { settings, updateSettings } = useSupplier();
  const [ok, setOk] = useState(false);
  const okTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const initialValues = useMemo<FormValues>(
    () => ({
      dairyName: settings.dairyName,
      operatorName1: settings.operatorName1,
      operatorName2: settings.operatorName2,
      billDurationDays: String(settings.billDurationDays),
    }),
    [
      settings.dairyName,
      settings.operatorName1,
      settings.operatorName2,
      settings.billDurationDays,
    ]
  );

  useEffect(() => {
    if (!ok) return;
    if (okTimer.current) clearTimeout(okTimer.current);
    okTimer.current = setTimeout(() => {
      setOk(false);
      okTimer.current = null;
    }, 2800);
    return () => {
      if (okTimer.current) clearTimeout(okTimer.current);
    };
  }, [ok]);

  return (
    <div className="space-y-6 max-w-2xl mx-auto pb-10 px-0.5 sm:px-0">
      <header className="space-y-1">
        <h1 className="font-display text-2xl sm:text-[1.65rem] font-semibold text-slate-900 leading-tight flex items-center gap-3 flex-wrap">
          <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-dairy/12 text-dairy shadow-sm shrink-0">
            <Building2 className="size-5" strokeWidth={2} aria-hidden />
          </span>
          {t("supplierPageTitle")}
        </h1>
        <p className="text-slate-600 text-sm leading-relaxed md:max-w-xl pl-0 sm:pl-14">
          {t("supplierPageSubtitle")}
        </p>
      </header>

      {ok && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-900 px-4 py-3 text-sm flex gap-3 items-start shadow-sm"
        >
          <CheckCircle2 className="size-5 shrink-0 text-emerald-600 mt-0.5" aria-hidden />
          <span>{t("supplierSaved")}</span>
        </div>
      )}

      <div className="rounded-2xl bg-white/70 backdrop-blur border border-slate-200/80 px-4 py-4 shadow-sm flex flex-col sm:flex-row sm:items-end gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5 mb-0.5">
            <UserSquare2 className="size-3.5 opacity-70" aria-hidden />
            {t("supplierRecordedBy")}
          </p>
          <RecordedByField className="block text-sm w-full sm:max-w-xs" />
        </div>
        <p className="text-xs text-slate-500 leading-snug sm:max-w-[14rem] sm:text-right">
          {t("supplierOperatorHint")}
        </p>
      </div>

      <Formik
        enableReinitialize
        initialValues={initialValues}
        validate={(values) => {
          const errors: Partial<Record<keyof FormValues, string>> = {};
          const n = parseInt(values.billDurationDays, 10);
          if (!Number.isFinite(n) || n < 1 || n > 120) {
            errors.billDurationDays = t("supplierErrBillDays");
          }
          return errors;
        }}
        onSubmit={(values) => {
          const n = parseInt(values.billDurationDays, 10);
          updateSettings({
            dairyName: values.dairyName,
            operatorName1: values.operatorName1,
            operatorName2: values.operatorName2,
            billDurationDays: Number.isFinite(n) ? n : settings.billDurationDays,
          });
          setOk(true);
        }}
      >
        {(formik) => {
          const daysNum = parseInt(formik.values.billDurationDays, 10);
          const daysValid = Number.isFinite(daysNum) && daysNum >= 1 && daysNum <= 120;
          const sidebarPreview = formik.values.dairyName.trim() || t("brandTitle");

          return (
            <form
              onSubmit={formik.handleSubmit}
              className="space-y-5"
              noValidate
            >
              <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4">
                <h2 className="font-display text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <Building2 className="size-4 text-dairy shrink-0" aria-hidden />
                  {t("supplierDairyName")}
                </h2>
                <label className="block">
                  <span className="sr-only">{t("supplierDairyName")}</span>
                  <input
                    name="dairyName"
                    value={formik.values.dairyName}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    placeholder={t("brandTitle")}
                    autoComplete="organization"
                    aria-label={t("supplierDairyName")}
                    className={inputClass}
                  />
                  <span className="text-[11px] text-slate-500 mt-1.5 block leading-snug">
                    {t("supplierDairyHint")}
                  </span>
                </label>
                <div className="rounded-xl border border-dairy/15 bg-gradient-to-br from-dairy/5 to-transparent px-3 py-2.5 text-sm text-slate-700 flex items-center gap-2">
                  <ChevronRight className="size-4 text-dairy shrink-0" aria-hidden />
                  <span className="font-display font-semibold text-dairy leading-snug break-words">
                    {sidebarPreview}
                  </span>
                </div>
              </section>

              <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4">
                <h2 className="font-display text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <Users className="size-4 text-dairy shrink-0" aria-hidden />
                  {t("supplierOperatorLegend")}
                </h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className={labelClass}>{t("supplierOperator1")}</span>
                    <input
                      name="operatorName1"
                      value={formik.values.operatorName1}
                      onChange={formik.handleChange}
                      onBlur={formik.handleBlur}
                      autoComplete="off"
                      className={inputClass}
                    />
                  </label>
                  <label className="block">
                    <span className={labelClass}>{t("supplierOperator2")}</span>
                    <input
                      name="operatorName2"
                      value={formik.values.operatorName2}
                      onChange={formik.handleChange}
                      onBlur={formik.handleBlur}
                      autoComplete="off"
                      placeholder={t("supplierOperator2Placeholder")}
                      className={inputClass}
                    />
                  </label>
                </div>
              </section>

              <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4">
                <h2 className="font-display text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <CalendarDays className="size-4 text-dairy shrink-0" aria-hidden />
                  {t("supplierBillDays")}
                </h2>
                <label className="block max-w-[12rem]">
                  <span className="sr-only">{t("supplierBillDays")}</span>
                  <input
                    type="number"
                    name="billDurationDays"
                    min={1}
                    max={120}
                    inputMode="numeric"
                    value={formik.values.billDurationDays}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    className={inputClass}
                    aria-invalid={!!formik.errors.billDurationDays && formik.touched.billDurationDays}
                    aria-label={t("supplierBillDays")}
                  />
                  {formik.touched.billDurationDays && formik.errors.billDurationDays && (
                    <span className="text-xs text-red-600 mt-1 block">
                      {formik.errors.billDurationDays}
                    </span>
                  )}
                </label>
                <div className="flex flex-wrap gap-2">
                  {DAY_PRESETS.map((d) => {
                    const selected = formik.values.billDurationDays === String(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          formik.setFieldValue("billDurationDays", String(d));
                          formik.setFieldTouched("billDurationDays", true, false);
                        }}
                        className={[
                          "rounded-xl px-3.5 py-2 text-xs font-semibold transition-all min-h-10 border shadow-sm active:scale-[0.98]",
                          selected
                            ? "border-dairy bg-dairy text-white ring-2 ring-dairy/20"
                            : "border-slate-200 bg-white text-slate-700 hover:border-dairy/30 hover:bg-dairy/5",
                        ].join(" ")}
                      >
                        {d} {t("supplierDaysSuffix")}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">{t("supplierBillHint")}</p>
                {daysValid && (
                  <p className="text-xs font-medium text-slate-700 tabular-nums">
                    <span className="text-dairy">{daysNum}</span>{" "}
                    {t("supplierDaysSuffix")} · Payments → {t("payTabNewBill")}
                  </p>
                )}
              </section>

              <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-end pt-1">
                <button
                  type="submit"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-dairy text-white px-6 py-3 text-sm font-semibold shadow-md hover:brightness-105 min-h-11 transition-all active:scale-[0.99]"
                >
                  <Save className="size-4 shrink-0 opacity-90" aria-hidden />
                  {t("supplierSave")}
                </button>
              </div>
            </form>
          );
        }}
      </Formik>
    </div>
  );
}
