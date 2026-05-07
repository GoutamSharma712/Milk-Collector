import { useSupplier } from "../supplier/SupplierContext";
import { useI18n } from "../i18n/I18nContext";
import { operatorOptions } from "../lib/supplierSettings";

type Props = {
  className?: string;
};

/** Sub-admin / operator selector; choice is persisted and sent as `recorded_by` on saves. */
export function RecordedByField({ className }: Props) {
  const { t } = useI18n();
  const { settings, setLastOperator, activeOperator } = useSupplier();
  const opts = operatorOptions(settings);

  return (
    <label className={className ?? "block text-sm min-w-[10rem]"}>
      <span className="text-slate-600">{t("supplierRecordedBy")}</span>
      <select
        value={activeOperator}
        onChange={(e) => setLastOperator(e.target.value)}
        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-dairy/40"
      >
        {opts.map((o, i) => (
          <option key={`${i}:${o}`} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
