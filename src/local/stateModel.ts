export type FatRateKind = "advance" | "regular";
export type Shift = "morning" | "evening";

export type FarmerRow = {
  id: number;
  name: string;
  village: string;
  phone: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
  /** Last user who created or updated this farmer (from supplier / sub-admin list). */
  recorded_by: string | null;
};

export type FarmerFatKindSeg = {
  id: number;
  farmer_id: number;
  effective_from: string;
  kind: FatRateKind;
};

export type FatRateRuleRow = {
  id: number;
  effective_from: string;
  effective_to: string | null;
  rupees_per_fat_point_per_liter_paise: number;
  note: string | null;
  created_at: string;
  rate_kind: FatRateKind;
  recorded_by: string | null;
};

export type CollectionRow = {
  id: number;
  farmer_id: number;
  collection_date: string;
  shift: Shift;
  liters: number;
  fat_reading: number;
  created_at: string;
  updated_at: string;
  recorded_by: string | null;
};

export type LedgerKind = "advance" | "borrow" | "adjustment";

export type LedgerRow = {
  id: number;
  farmer_id: number;
  entry_date: string;
  kind: LedgerKind;
  amount_paise: number;
  note: string | null;
  settlement_id: number | null;
  created_at: string;
};

export type SettlementRow = {
  id: number;
  start_date: string;
  end_date: string;
  notes: string | null;
  created_at: string;
  recorded_by: string | null;
};

export type SettlementLineRow = {
  id: number;
  settlement_id: number;
  farmer_id: number;
  milk_amount_paise: number;
  ledger_net_paise: number;
  net_payable_paise: number;
  paid_at: string | null;
  paid_amount_paise: number | null;
  payment_method: string | null;
  payment_note: string | null;
  payment_recorded_by: string | null;
};

/** Livestock feed (Pashu Aahar) sale / supply line per farmer. */
export type PashuAaharRow = {
  id: number;
  farmer_id: number;
  entry_date: string;
  pashu_aahar_name: string;
  price_paise: number;
  paid_paise: number;
  remark: string | null;
  created_at: string;
  updated_at: string;
  recorded_by: string | null;
};

export type AppState = {
  farmers: FarmerRow[];
  farmerFatKind: FarmerFatKindSeg[];
  fatRateRules: FatRateRuleRow[];
  collections: CollectionRow[];
  ledgerEntries: LedgerRow[];
  settlements: SettlementRow[];
  settlementLines: SettlementLineRow[];
  pashuAahar: PashuAaharRow[];
};

const STORAGE_KEY = "milk-collector-local-v1";

export function nowIso(): string {
  return new Date().toISOString();
}

export function emptyState(): AppState {
  return {
    farmers: [],
    farmerFatKind: [],
    fatRateRules: [],
    collections: [],
    ledgerEntries: [],
    settlements: [],
    settlementLines: [],
    pashuAahar: [],
  };
}

export function sortFarmersByName(fs: FarmerRow[]): FarmerRow[] {
  return [...fs].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedDefaults(emptyState());
    const parsed = JSON.parse(raw) as AppState;
    const merged: AppState = {
      ...emptyState(),
      ...parsed,
      farmers: (parsed.farmers ?? []).map((f) => ({
        ...f,
        recorded_by: (f as FarmerRow).recorded_by ?? null,
      })),
      farmerFatKind: parsed.farmerFatKind ?? [],
      fatRateRules: (parsed.fatRateRules ?? []).map((r) => ({
        ...r,
        recorded_by: (r as FatRateRuleRow).recorded_by ?? null,
      })),
      collections: (parsed.collections ?? []).map((c) => ({
        ...c,
        recorded_by: (c as CollectionRow).recorded_by ?? null,
      })),
      ledgerEntries: parsed.ledgerEntries ?? [],
      settlements: (parsed.settlements ?? []).map((x) => ({
        ...x,
        recorded_by: (x as SettlementRow).recorded_by ?? null,
      })),
      settlementLines: (parsed.settlementLines ?? []).map((ln) => ({
        ...ln,
        payment_recorded_by: (ln as SettlementLineRow).payment_recorded_by ?? null,
      })),
      pashuAahar: (parsed.pashuAahar ?? []).map((row) => {
        const r = row as Partial<PashuAaharRow>;
        return {
          id: Number(r.id),
          farmer_id: Number(r.farmer_id),
          entry_date: String(r.entry_date ?? ""),
          pashu_aahar_name: String(r.pashu_aahar_name ?? ""),
          price_paise: Number(r.price_paise ?? 0),
          paid_paise: Number(r.paid_paise ?? 0),
          remark: r.remark ?? null,
          created_at: String(r.created_at ?? ""),
          updated_at: String(r.updated_at ?? ""),
          recorded_by: r.recorded_by ?? null,
        };
      }),
    };
    return seedDefaults(merged);
  } catch {
    return seedDefaults(emptyState());
  }
}

export function saveState(s: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

/** Ensure demo works without prior seed: open-ended Regular + Advance rates. */
function seedDefaults(s: AppState): AppState {
  if (s.fatRateRules.length > 0) return s;
  const t = nowIso();
  const rp = (r: number) => Math.round(r * 100);
  s.fatRateRules.push(
    {
      id: 1,
      effective_from: "2000-01-01",
      effective_to: null,
      rupees_per_fat_point_per_liter_paise: rp(9.5),
      note: "Default regular (local demo)",
      created_at: t,
      rate_kind: "regular",
      recorded_by: null,
    },
    {
      id: 2,
      effective_from: "2000-01-01",
      effective_to: null,
      rupees_per_fat_point_per_liter_paise: rp(9),
      note: "Default advance (local demo)",
      created_at: t,
      rate_kind: "advance",
      recorded_by: null,
    }
  );
  saveState(s);
  return s;
}

export function nextId(rows: { id: number }[]): number {
  return rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
}
