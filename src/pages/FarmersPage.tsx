import { useEffect, useState } from "react";
import { apiGet, apiSend, todayIso } from "../api";
import { RecordedByField } from "../components/RecordedByField";
import { useI18n } from "../i18n/I18nContext";
import { useSupplier } from "../supplier/SupplierContext";

type FatKind = "advance" | "regular";

type Farmer = {
  id: number;
  name: string;
  village: string;
  phone: string | null;
  is_active: number;
  fat_rate_kind?: FatKind;
  recorded_by?: string | null;
};

export function FarmersPage() {
  const { t, tp } = useI18n();
  const { activeOperator } = useSupplier();
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [village, setVillage] = useState("");
  const [phone, setPhone] = useState("");
  const [createFatKind, setCreateFatKind] = useState<FatKind>("regular");

  const [expandKindId, setExpandKindId] = useState<number | null>(null);
  const [kindEffectiveFrom, setKindEffectiveFrom] = useState(() => todayIso());
  const [kindNext, setKindNext] = useState<FatKind>("regular");
  const [kindBusy, setKindBusy] = useState(false);

  const load = async () => {
    const q = new URLSearchParams();
    if (search.trim()) q.set("search", search.trim());
    const path = `/api/farmers${q.toString() ? `?${q}` : ""}`;
    const data = await apiGet<{ farmers: Farmer[] }>(path);
    setFarmers(data.farmers);
  };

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function addFarmer(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await apiSend("/api/farmers", "POST", {
        name,
        village,
        phone: phone.trim() || null,
        fat_rate_kind: createFatKind,
        recorded_by: activeOperator,
      });
      setName("");
      setVillage("");
      setPhone("");
      setCreateFatKind("regular");
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errSaveFailed"));
    }
  }

  async function toggleActive(f: Farmer) {
    setErr(null);
    try {
      await apiSend(`/api/farmers/${f.id}`, "PATCH", {
        is_active: !(f.is_active === 1),
        recorded_by: activeOperator,
      });
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errUpdateFailed"));
    }
  }

  async function removeFarmer(f: Farmer) {
    if (!confirm(tp("farmersConfirmRemove", { name: f.name }))) return;
    setErr(null);
    try {
      await apiSend(`/api/farmers/${f.id}`, "DELETE");
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errDeleteFailed"));
    }
  }

  function toggleKindPanel(f: Farmer) {
    setErr(null);
    if (expandKindId === f.id) {
      setExpandKindId(null);
      return;
    }
    setExpandKindId(f.id);
    setKindEffectiveFrom(todayIso());
    const cur = f.fat_rate_kind ?? "regular";
    setKindNext(cur === "advance" ? "regular" : "advance");
  }

  async function saveKindSegment(f: Farmer) {
    setKindBusy(true);
    setErr(null);
    try {
      await apiSend(`/api/farmers/${f.id}`, "PATCH", {
        fat_rate_kind_segment: { kind: kindNext, effective_from: kindEffectiveFrom },
        recorded_by: activeOperator,
      });
      setExpandKindId(null);
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errUpdateFailed"));
    } finally {
      setKindBusy(false);
    }
  }

  function fatKindLabel(k?: FatKind) {
    if (k === "advance") return t("advance");
    return t("regular");
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-xl md:text-2xl font-semibold leading-tight">{t("farmersTitle")}</h1>
        <p className="text-slate-600 mt-0.5 text-sm leading-snug">{t("farmersSubtitle")}</p>
      </header>

      {err && (
        <div className="rounded-lg bg-red-50 border border-red-100 text-red-800 px-3 py-2 text-sm">
          {err}
        </div>
      )}

      <div className="rounded-xl bg-cream-dark/40 border border-slate-200/80 px-3 py-2 flex flex-wrap items-end gap-3">
        <RecordedByField className="block text-sm min-w-[12rem] flex-1" />
      </div>

      <form
        onSubmit={addFarmer}
        className="rounded-xl bg-white border border-slate-200/80 p-3 md:p-4 shadow-sm space-y-3"
      >
        <h2 className="font-display font-semibold text-slate-900 text-base">{t("farmersAddTitle")}</h2>
        <div className="grid md:grid-cols-4 gap-2 md:gap-3">
          <label className="block text-sm">
            <span className="text-slate-600">{t("name")}</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">{t("village")}</span>
            <input
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">{t("phoneOptional")}</span>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">{t("farmersFatRateType")}</span>
            <select
              value={createFatKind}
              onChange={(e) => setCreateFatKind(e.target.value as FatKind)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-dairy/40"
            >
              <option value="regular">{t("regular")}</option>
              <option value="advance">{t("advance")}</option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-dairy text-white text-sm font-medium px-4 py-2 hover:bg-dairy-light transition-colors"
        >
          {t("farmersSave")}
        </button>
      </form>

      <div className="rounded-xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-3 border-b border-slate-100 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
          <h2 className="font-display font-semibold text-slate-900">{t("directory")}</h2>
          <input
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-dairy/40"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-cream-dark/50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="sticky left-0 bg-cream-dark/50 px-3 py-2 font-medium text-[11px]">{t("name")}</th>
                <th className="px-3 py-2 font-medium text-[11px]">{t("village")}</th>
                <th className="px-3 py-2 font-medium hidden sm:table-cell text-[11px]">{t("phone")}</th>
                <th className="px-3 py-2 font-medium text-[11px]">{t("farmersFatType")}</th>
                <th className="px-3 py-2 font-medium text-[11px]">{t("status")}</th>
                <th className="px-3 py-2 font-medium text-right text-[11px]">{t("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-3 py-5 text-slate-500 text-sm">
                    {t("loading")}
                  </td>
                </tr>
              ) : farmers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-5 text-slate-500 text-sm">
                    {t("farmersNoFarmers")}
                  </td>
                </tr>
              ) : (
                farmers.flatMap((f) => {
                  const main = (
                    <tr key={f.id} className="hover:bg-cream/80">
                      <td className="sticky left-0 bg-white px-3 py-2 text-sm font-medium text-slate-900 whitespace-nowrap">
                        <div>{f.name}</div>
                        {f.recorded_by ? (
                          <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                            {t("supplierBy")}: {f.recorded_by}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-slate-600 text-sm">{f.village}</td>
                      <td className="px-3 py-2 text-slate-600 hidden sm:table-cell text-sm">{f.phone ?? "—"}</td>
                      <td className="px-3 py-2 text-slate-700 text-sm">{fatKindLabel(f.fat_rate_kind)}</td>
                      <td className="px-3 py-2">
                        <span
                          className={
                            f.is_active === 1
                              ? "inline-flex rounded-full bg-emerald-50 text-emerald-800 px-2 py-0.5 text-xs font-medium"
                              : "inline-flex rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-xs font-medium"
                          }
                        >
                          {f.is_active === 1 ? t("active") : t("inactive")}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleKindPanel(f)}
                          className="text-slate-700 font-medium hover:underline text-xs sm:text-sm"
                        >
                          {expandKindId === f.id ? t("close") : t("farmersChangeType")}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(f)}
                          className="text-dairy font-medium hover:underline text-xs sm:text-sm"
                        >
                          {t("toggle")}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFarmer(f)}
                          className="text-red-600 font-medium hover:underline text-xs sm:text-sm"
                        >
                          {t("delete")}
                        </button>
                      </td>
                    </tr>
                  );
                  if (expandKindId !== f.id) return [main];
                  const panel = (
                    <tr key={`${f.id}-kind`} className="bg-slate-50">
                      <td colSpan={6} className="px-3 py-3">
                        <div className="flex flex-wrap gap-2 items-end max-w-3xl">
                          <label className="text-xs text-slate-600 block">
                            {t("farmersKindFromDate")}
                            <input
                              type="date"
                              value={kindEffectiveFrom}
                              onChange={(e) => setKindEffectiveFrom(e.target.value)}
                              className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                          </label>
                          <label className="text-xs text-slate-600 block">
                            {t("farmersKindNewType")}
                            <select
                              value={kindNext}
                              onChange={(e) => setKindNext(e.target.value as FatKind)}
                              className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                            >
                              <option value="regular">{t("regular")}</option>
                              <option value="advance">{t("advance")}</option>
                            </select>
                          </label>
                          <button
                            type="button"
                            disabled={kindBusy}
                            onClick={() => void saveKindSegment(f)}
                            className="rounded-lg bg-dairy text-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
                          >
                            {t("farmersKindSave")}
                          </button>
                          <p className="text-xs text-slate-500 w-full sm:w-auto">
                            {t("farmersKindHint")}
                          </p>
                        </div>
                      </td>
                    </tr>
                  );
                  return [main, panel];
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
