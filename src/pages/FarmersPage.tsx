import { useEffect, useState } from "react";
import { Formik } from "formik";
import { Loader2, Pencil, Search, Trash2 } from "lucide-react";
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

type KindFormValues = { effectiveFrom: string; kindNext: FatKind };

function FatKindModal({
  farmer,
  formDefaults,
  formKey,
  t,
  err,
  onClose,
  onSave,
  busy,
}: {
  farmer: Farmer;
  formDefaults: KindFormValues;
  formKey: string;
  t: ReturnType<typeof useI18n>["t"];
  err: string | null;
  onClose: () => void;
  onSave: (values: KindFormValues) => Promise<void>;
  busy: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fat-kind-dialog-title"
        className="relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 max-h-[min(90vh,32rem)] flex flex-col"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100">
          <h2 id="fat-kind-dialog-title" className="font-display text-lg font-semibold text-slate-900">
            {t("farmersChangeType")}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            <span className="font-medium text-slate-800">{farmer.name}</span>
            {farmer.village ? (
              <>
                {" "}
                · {farmer.village}
              </>
            ) : null}
          </p>
          {err && (
            <p className="mt-2 text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
              {err}
            </p>
          )}
        </div>
        <Formik key={formKey} initialValues={formDefaults} onSubmit={(v) => onSave(v)}>
          {(formik) => (
            <form
              className="p-5 flex flex-col gap-4 flex-1 overflow-y-auto"
              onSubmit={formik.handleSubmit}
            >
              <label className="block text-sm text-slate-600">
                <span className="font-medium text-slate-700">{t("farmersKindFromDate")}</span>
                <input
                  type="date"
                  name="effectiveFrom"
                  value={formik.values.effectiveFrom}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-dairy/30"
                />
              </label>
              <label className="block text-sm text-slate-600">
                <span className="font-medium text-slate-700">{t("farmersKindNewType")}</span>
                <select
                  name="kindNext"
                  value={formik.values.kindNext}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-dairy/30"
                >
                  <option value="regular">{t("regular")}</option>
                  <option value="advance">{t("advance")}</option>
                </select>
              </label>
              <p className="text-xs text-slate-500 leading-relaxed">{t("farmersKindHint")}</p>
              <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 min-h-11"
                  disabled={busy}
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={busy || formik.isSubmitting}
                  className="flex-1 rounded-xl bg-dairy text-white px-4 py-3 text-sm font-semibold hover:brightness-105 disabled:opacity-50 min-h-11 inline-flex items-center justify-center gap-2"
                >
                  {busy || formik.isSubmitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin shrink-0" aria-hidden />
                      {t("saving")}
                    </>
                  ) : (
                    t("farmersKindSave")
                  )}
                </button>
              </div>
            </form>
          )}
        </Formik>
      </div>
    </div>
  );
}

function DeleteConfirmModal({
  farmer,
  t,
  tp,
  busy,
  onClose,
  onConfirm,
}: {
  farmer: Farmer;
  t: ReturnType<typeof useI18n>["t"];
  tp: ReturnType<typeof useI18n>["tp"];
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-farmer-dialog-title"
        className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="p-6 flex gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <Trash2 className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="delete-farmer-dialog-title" className="font-display text-lg font-semibold text-slate-900">
              {t("delete")}
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {tp("farmersConfirmRemove", { name: farmer.name })}
            </p>
          </div>
        </div>
        <div className="px-6 pb-6 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="sm:min-w-[7rem] rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 min-h-11 disabled:opacity-50"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={busy}
            className="sm:min-w-[7rem] rounded-xl bg-red-600 text-white px-4 py-3 text-sm font-semibold hover:bg-red-700 min-h-11 inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {t("delete")}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusToggle({
  active,
  disabled,
  onToggle,
  label,
}: {
  active: boolean;
  disabled: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-busy={disabled}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={[
        "relative inline-flex h-8 w-[3.125rem] shrink-0 rounded-full border-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-dairy/50 focus-visible:ring-offset-2",
        active ? "cursor-pointer border-emerald-700/35 bg-emerald-500" : "cursor-pointer border-transparent bg-slate-200",
        disabled ? "!cursor-wait opacity-50" : "",
      ].join(" ")}
    >
      <span
        className={[
          "pointer-events-none absolute left-0 top-1/2 size-[1.3125rem] -translate-y-1/2 rounded-full bg-white shadow-md transition-transform duration-200 ease-out",
          active ? "translate-x-[1.5625rem]" : "translate-x-1",
        ].join(" ")}
        aria-hidden
      />
    </button>
  );
}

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

  const [kindDialogFarmer, setKindDialogFarmer] = useState<Farmer | null>(null);
  const [kindFormDefaults, setKindFormDefaults] = useState<KindFormValues>({
    effectiveFrom: todayIso(),
    kindNext: "regular",
  });
  const [kindDialogKey, setKindDialogKey] = useState("");
  const [kindModalErr, setKindModalErr] = useState<string | null>(null);
  const [kindBusy, setKindBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Farmer | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [toggleBusyId, setToggleBusyId] = useState<number | null>(null);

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

  useEffect(() => {
    const open = kindDialogFarmer !== null || deleteTarget !== null;
    const prev = document.body.style.overflow;
    if (open) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [kindDialogFarmer, deleteTarget]);

  useEffect(() => {
    if (!kindDialogFarmer && !deleteTarget) return;
    function onEsc(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (deleteBusy || kindBusy) return;
      setKindDialogFarmer(null);
      setKindModalErr(null);
      setDeleteTarget(null);
    }
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [kindDialogFarmer, deleteTarget, deleteBusy, kindBusy]);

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

  function openKindDialog(f: Farmer) {
    const cur = f.fat_rate_kind ?? "regular";
    setKindFormDefaults({
      effectiveFrom: todayIso(),
      kindNext: cur === "advance" ? "regular" : "advance",
    });
    setKindDialogKey(`${f.id}-${Date.now()}`);
    setKindModalErr(null);
    setKindDialogFarmer(f);
  }

  async function saveKindSegment(farmerId: number, values: KindFormValues) {
    setKindBusy(true);
    setKindModalErr(null);
    try {
      await apiSend(`/api/farmers/${farmerId}`, "PATCH", {
        fat_rate_kind_segment: { kind: values.kindNext, effective_from: values.effectiveFrom },
        recorded_by: activeOperator,
      });
      setKindDialogFarmer(null);
      await load();
    } catch (ex) {
      setKindModalErr(ex instanceof Error ? ex.message : t("errUpdateFailed"));
    } finally {
      setKindBusy(false);
    }
  }

  async function toggleActive(f: Farmer) {
    if (toggleBusyId !== null) return;
    setToggleBusyId(f.id);
    setErr(null);
    try {
      await apiSend(`/api/farmers/${f.id}`, "PATCH", {
        is_active: !(f.is_active === 1),
        recorded_by: activeOperator,
      });
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errUpdateFailed"));
    } finally {
      setToggleBusyId(null);
    }
  }

  async function confirmDeleteFarmer(f: Farmer) {
    setDeleteBusy(true);
    setErr(null);
    try {
      await apiSend(`/api/farmers/${f.id}`, "DELETE");
      setDeleteTarget(null);
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("errDeleteFailed"));
    } finally {
      setDeleteBusy(false);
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
        <div className="rounded-xl bg-red-50 border border-red-100 text-red-800 px-3 py-2 text-sm">{err}</div>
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
          <label className="relative w-full sm:w-72 block">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none"
              aria-hidden
            />
            <input
              placeholder={t("searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 pl-10 pr-3 py-2.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-dairy/40"
            />
          </label>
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
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin text-dairy" aria-hidden />
                      {t("loading")}
                    </span>
                  </td>
                </tr>
              ) : farmers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-5 text-slate-500 text-sm">
                    {t("farmersNoFarmers")}
                  </td>
                </tr>
              ) : (
                farmers.map((f) => {
                  const active = f.is_active === 1;
                  return (
                    <tr key={f.id} className="hover:bg-cream/80 transition-colors">
                      <td className="sticky left-0 bg-white px-3 py-2 text-sm font-medium text-slate-900 whitespace-nowrap shadow-[2px_0_8px_-4px_rgba(0,0,0,0.08)]">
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
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusToggle
                            active={active}
                            disabled={toggleBusyId === f.id}
                            onToggle={() => void toggleActive(f)}
                            label={`${f.name}: ${active ? t("active") : t("inactive")}`}
                          />
                          <span
                            className={
                              active
                                ? "inline-flex rounded-full bg-emerald-50 text-emerald-800 px-2 py-0.5 text-xs font-medium"
                                : "inline-flex rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-xs font-medium"
                            }
                          >
                            {active ? t("active") : t("inactive")}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center justify-end gap-1 sm:gap-2">
                          <button
                            type="button"
                            onClick={() => openKindDialog(f)}
                            className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-dairy/10 hover:border-dairy/30 hover:text-dairy focus:outline-none focus-visible:ring-2 focus-visible:ring-dairy/40 transition-colors"
                            title={t("farmersChangeType")}
                            aria-label={`${t("farmersChangeType")}: ${f.name}`}
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setErr(null);
                              setDeleteTarget(f);
                            }}
                            className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-red-600 shadow-sm hover:bg-red-50 hover:border-red-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300/50 transition-colors"
                            title={t("delete")}
                            aria-label={`${t("delete")}: ${f.name}`}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {kindDialogFarmer && (
        <FatKindModal
          farmer={kindDialogFarmer}
          formDefaults={kindFormDefaults}
          formKey={kindDialogKey}
          t={t}
          err={kindModalErr}
          busy={kindBusy}
          onClose={() => {
            if (kindBusy) return;
            setKindDialogFarmer(null);
            setKindModalErr(null);
          }}
          onSave={async (values) => {
            await saveKindSegment(kindDialogFarmer.id, values);
          }}
        />
      )}

      {deleteTarget && (
        <DeleteConfirmModal
          farmer={deleteTarget}
          t={t}
          tp={tp}
          busy={deleteBusy}
          onClose={() => {
            if (deleteBusy) return;
            setDeleteTarget(null);
          }}
          onConfirm={async () => confirmDeleteFarmer(deleteTarget)}
        />
      )}
    </div>
  );
}
