const STORAGE_KEY = "milk-collector-supplier-settings-v1";

export type SupplierSettings = {
  dairyName: string;
  operatorName1: string;
  operatorName2: string;
  billDurationDays: number;
  lastOperator: string;
};

const DEFAULTS: SupplierSettings = {
  dairyName: "",
  operatorName1: "Admin",
  operatorName2: "",
  billDurationDays: 7,
  lastOperator: "Admin",
};

function clampDays(n: number): number {
  if (!Number.isFinite(n)) return DEFAULTS.billDurationDays;
  return Math.max(1, Math.min(120, Math.floor(n)));
}

export function normalizeSupplierSettings(s: Partial<SupplierSettings>): SupplierSettings {
  const op1Raw = s.operatorName1;
  const op1 =
    typeof op1Raw === "string" && op1Raw.trim()
      ? op1Raw.trim()
      : DEFAULTS.operatorName1;
  const op2 = typeof s.operatorName2 === "string" ? s.operatorName2.trim() : "";
  const dairy = typeof s.dairyName === "string" ? s.dairyName.trim() : "";
  const days = clampDays(
    typeof s.billDurationDays === "number"
      ? s.billDurationDays
      : Number(s.billDurationDays)
  );
  const opts = op2 ? [op1, op2] : [op1];
  let last =
    typeof s.lastOperator === "string" ? s.lastOperator.trim() : DEFAULTS.lastOperator;
  if (!last || !opts.includes(last)) last = op1;
  return {
    dairyName: dairy,
    operatorName1: op1,
    operatorName2: op2,
    billDurationDays: days,
    lastOperator: last,
  };
}

export function loadSupplierSettings(): SupplierSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<SupplierSettings>;
    return normalizeSupplierSettings(parsed);
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSupplierSettings(next: SupplierSettings): void {
  const n = normalizeSupplierSettings(next);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(n));
}

export function patchSupplierSettings(partial: Partial<SupplierSettings>): SupplierSettings {
  const cur = loadSupplierSettings();
  const n = normalizeSupplierSettings({ ...cur, ...partial });
  saveSupplierSettings(n);
  return n;
}

/** Names shown in "recorded by" dropdowns (first defaults to Admin; second optional). */
export function operatorOptions(s: SupplierSettings): string[] {
  const op1 = s.operatorName1.trim() || DEFAULTS.operatorName1;
  const op2 = s.operatorName2.trim();
  return op2 ? [op1, op2] : [op1];
}
