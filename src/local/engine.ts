import { milkAmountPaise, paiseJson, rupeesToPaise } from "../lib/money";
import type {
  AppState,
  CollectionRow,
  FarmerRow,
  FatRateKind,
  FatRateRuleRow,
  LedgerKind,
  SettlementLineRow,
  Shift,
} from "./stateModel";
import {
  loadState,
  nextId,
  nowIso,
  saveState,
  sortFarmersByName,
} from "./stateModel";

function mutate(fn: (s: AppState) => void): void {
  const s = loadState();
  fn(s);
  saveState(s);
}

function pickRecorded(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const r = (body as { recorded_by?: unknown }).recorded_by;
  if (typeof r !== "string") return null;
  const t = r.trim();
  return t.length ? t : null;
}

function resolveFarmerFatRateKind(
  s: AppState,
  farmerId: number,
  isoDate: string
): FatRateKind {
  const rows = s.farmerFatKind.filter(
    (x) => x.farmer_id === farmerId && x.effective_from <= isoDate
  );
  rows.sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1));
  return rows[0]?.kind ?? "regular";
}

function intervalsOverlap(
  aFrom: string,
  aTo: string | null,
  bFrom: string,
  bTo: string | null
): boolean {
  const end = (x: string | null) => x ?? "9999-12-31";
  return aFrom <= end(bTo) && bFrom <= end(aTo);
}

function assertNoOverlap(
  s: AppState,
  selfId: number | null,
  from: string,
  to: string | null,
  rateKind: FatRateKind
): void {
  for (const o of s.fatRateRules) {
    if (o.rate_kind !== rateKind) continue;
    if (selfId !== null && o.id === selfId) continue;
    if (intervalsOverlap(from, to, o.effective_from, o.effective_to)) {
      throw new Error(
        `Fat rate interval overlaps existing ${rateKind} rule #${o.id} (${o.effective_from} → ${o.effective_to ?? "open"})`
      );
    }
  }
}

function resolveRuleForDate(
  s: AppState,
  isoDate: string,
  rateKind: FatRateKind
): FatRateRuleRow | undefined {
  const rows = s.fatRateRules.filter(
    (r) =>
      r.rate_kind === rateKind &&
      r.effective_from <= isoDate &&
      (r.effective_to == null || r.effective_to >= isoDate)
  );
  rows.sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1));
  return rows[0];
}

function collectionAmountPaise(s: AppState, row: CollectionRow): number {
  const kind = resolveFarmerFatRateKind(s, row.farmer_id, row.collection_date);
  const rule = resolveRuleForDate(s, row.collection_date, kind);
  if (!rule) {
    throw new Error(`No ${kind} fat rate rule covers ${row.collection_date}`);
  }
  return milkAmountPaise(
    row.liters,
    row.fat_reading,
    rule.rupees_per_fat_point_per_liter_paise
  );
}

function ledgerImpactPaise(kind: LedgerKind, amount_paise: number): number {
  if (kind === "adjustment") return amount_paise;
  return Math.abs(amount_paise);
}

function sumLedgerForFarmerInRange(
  s: AppState,
  farmerId: number,
  startDate: string,
  endDate: string
): number {
  let sum = 0;
  for (const r of s.ledgerEntries) {
    if (r.farmer_id !== farmerId) continue;
    if (r.entry_date < startDate || r.entry_date > endDate) continue;
    sum += ledgerImpactPaise(r.kind, r.amount_paise);
  }
  return sum;
}

function listFarmersApi(
  s: AppState,
  opts: {
    activeOnly?: boolean;
    search?: string;
    kindAsOf?: string;
  }
): (FarmerRow & { fat_rate_kind: FatRateKind })[] {
  const kindAsOf = opts.kindAsOf ?? new Date().toISOString().slice(0, 10);
  let rows = s.farmers.filter((f) =>
    opts.activeOnly ? f.is_active === 1 : true
  );
  if (opts.search?.trim()) {
    const q = opts.search.trim().toLowerCase();
    rows = rows.filter((f) => {
      const phone = (f.phone ?? "").toLowerCase();
      return (
        f.name.toLowerCase().includes(q) ||
        f.village.toLowerCase().includes(q) ||
        phone.includes(q)
      );
    });
  }
  return sortFarmersByName(rows).map((f) => ({
    ...f,
    fat_rate_kind: resolveFarmerFatRateKind(s, f.id, kindAsOf),
  }));
}

function upsertFarmerFatRateKind(
  s: AppState,
  farmerId: number,
  effectiveFrom: string,
  kind: FatRateKind
): void {
  const ex = s.farmerFatKind.find(
    (x) => x.farmer_id === farmerId && x.effective_from === effectiveFrom
  );
  if (ex) {
    ex.kind = kind;
    return;
  }
  s.farmerFatKind.push({
    id: nextId(s.farmerFatKind),
    farmer_id: farmerId,
    effective_from: effectiveFrom,
    kind,
  });
}

function upsertShift(
  s: AppState,
  farmer_id: number,
  isoDate: string,
  shift: Shift,
  liters: number,
  fat_reading: number,
  recorded_by: string | null
): void {
  const idx = s.collections.findIndex(
    (c) =>
      c.farmer_id === farmer_id &&
      c.collection_date === isoDate &&
      c.shift === shift
  );

  if (liters === 0 && fat_reading === 0) {
    if (idx >= 0) s.collections.splice(idx, 1);
    return;
  }

  const t = nowIso();
  if (idx >= 0) {
    const row = s.collections[idx];
    row.liters = liters;
    row.fat_reading = fat_reading;
    row.updated_at = t;
    row.recorded_by = recorded_by;
  } else {
    s.collections.push({
      id: nextId(s.collections),
      farmer_id,
      collection_date: isoDate,
      shift,
      liters,
      fat_reading,
      created_at: t,
      updated_at: t,
      recorded_by,
    });
  }
}

function effectivePaidAmountPaise(line: SettlementLineRow): number {
  if (!line.paid_at) return 0;
  if (line.paid_amount_paise != null) return line.paid_amount_paise;
  return line.net_payable_paise;
}

function remainderPaise(line: SettlementLineRow): number {
  return line.net_payable_paise - effectivePaidAmountPaise(line);
}

function listCollectionsInRange(
  s: AppState,
  startDate: string,
  endDate: string
): CollectionRow[] {
  return s.collections.filter(
    (c) => c.collection_date >= startDate && c.collection_date <= endDate
  );
}

function previewSettlementCore(
  s: AppState,
  startDate: string,
  endDate: string
): {
  farmer_id: number;
  farmer_name: string;
  village: string;
  milk_amount_paise: number;
  ledger_net_paise: number;
  net_payable_paise: number;
}[] {
  const farmerById = new Map(s.farmers.map((f) => [f.id, f]));
  const collections = listCollectionsInRange(s, startDate, endDate);
  const milkByFarmer = new Map<number, number>();
  const missingRateDates = new Set<string>();

  for (const row of collections) {
    try {
      const amt = collectionAmountPaise(s, row);
      milkByFarmer.set(row.farmer_id, (milkByFarmer.get(row.farmer_id) ?? 0) + amt);
    } catch {
      missingRateDates.add(row.collection_date);
    }
  }

  if (missingRateDates.size > 0) {
    throw new Error(
      `Missing fat rate rule for date(s): ${[...missingRateDates].sort().join(", ")}`
    );
  }

  const ledgerFarmers = new Set<number>();
  for (const r of s.ledgerEntries) {
    if (r.entry_date >= startDate && r.entry_date <= endDate) {
      ledgerFarmers.add(r.farmer_id);
    }
  }

  const farmerIds = new Set<number>([...milkByFarmer.keys(), ...ledgerFarmers]);
  const lines: {
    farmer_id: number;
    farmer_name: string;
    village: string;
    milk_amount_paise: number;
    ledger_net_paise: number;
    net_payable_paise: number;
  }[] = [];

  for (const fid of farmerIds) {
    const milk = milkByFarmer.get(fid) ?? 0;
    const ledgerNet = sumLedgerForFarmerInRange(s, fid, startDate, endDate);
    const net = milk - ledgerNet;
    const f = farmerById.get(fid);
    lines.push({
      farmer_id: fid,
      farmer_name: f?.name ?? `#${fid}`,
      village: f?.village ?? "",
      milk_amount_paise: milk,
      ledger_net_paise: ledgerNet,
      net_payable_paise: net,
    });
  }

  lines.sort((a, b) =>
    a.farmer_name.localeCompare(b.farmer_name, undefined, { sensitivity: "base" })
  );
  return lines;
}

function mapBilledLine(
  s: AppState,
  ln: SettlementLineRow & {
    settlement_start_date: string;
    settlement_end_date: string;
    settlement_notes: string | null;
    settlement_created_at: string;
  }
) {
  const f = s.farmers.find((x) => x.id === ln.farmer_id);
  const name = f?.name ?? `#${ln.farmer_id}`;
  const village = f?.village ?? "";
  const paid_amount_paise = effectivePaidAmountPaise(ln);
  const remainder_paise = remainderPaise(ln);
  return {
    settlement_id: ln.settlement_id,
    settlement_start_date: ln.settlement_start_date,
    settlement_end_date: ln.settlement_end_date,
    settlement_notes: ln.settlement_notes,
    settlement_created_at: ln.settlement_created_at,
    settlement_recorded_by: s.settlements.find((x) => x.id === ln.settlement_id)?.recorded_by ?? null,
    farmer_id: ln.farmer_id,
    farmer_name: name,
    village,
    milk_amount: paiseJson(ln.milk_amount_paise),
    ledger_net: paiseJson(ln.ledger_net_paise),
    net_payable: paiseJson(ln.net_payable_paise),
    paid_at: ln.paid_at,
    remainder: paiseJson(remainder_paise),
    paid_amount:
      ln.paid_at != null
        ? paiseJson(ln.paid_amount_paise ?? ln.net_payable_paise)
        : null,
    effective_paid_amount:
      ln.paid_at != null ? paiseJson(paid_amount_paise) : null,
    payment_method: ln.payment_method,
    payment_note: ln.payment_note,
    payment_recorded_by: ln.payment_recorded_by,
  };
}

export function dispatchApiGet(pathWithQuery: string): unknown {
  const url = new URL(
    pathWithQuery.startsWith("http")
      ? pathWithQuery
      : `http://local${pathWithQuery.startsWith("/") ? "" : "/"}${pathWithQuery}`
  );
  const p = url.pathname;
  const q = url.searchParams;

  const s = loadState();

  if (p === "/api/farmers") {
    const activeOnly =
      q.get("activeOnly") === "1" || q.get("activeOnly") === "true";
    const search = q.get("search") ?? undefined;
    const farmers = listFarmersApi(s, { activeOnly, search });
    return { farmers };
  }

  if (p === "/api/fat-rate-rules") {
    const rules = sortRulesByKindThenFrom(s.fatRateRules).map((x) => ({
      id: x.id,
      effective_from: x.effective_from,
      effective_to: x.effective_to,
      rate_kind: x.rate_kind,
      note: x.note,
      created_at: x.created_at,
      recorded_by: x.recorded_by,
      rupees_per_fat_point_per_liter: paiseJson(
        x.rupees_per_fat_point_per_liter_paise
      ),
    }));
    return { rules };
  }

  if (p === "/api/collections/shift-values") {
    const date = q.get("date");
    const shift = q.get("shift") as Shift | null;
    if (!date || !shift || (shift !== "morning" && shift !== "evening")) {
      throw new Error("Invalid date or shift");
    }
    const entries = s.collections
      .filter((c) => c.collection_date === date && c.shift === shift)
      .sort((a, b) => a.farmer_id - b.farmer_id)
      .map((e) => {
        let milk_amount_paise: number | null;
        try {
          milk_amount_paise = collectionAmountPaise(s, e);
        } catch {
          milk_amount_paise = null;
        }
        return {
          farmer_id: e.farmer_id,
          liters: e.liters,
          fat_reading: e.fat_reading,
          milk_amount:
            milk_amount_paise != null ? paiseJson(milk_amount_paise) : null,
          recorded_by: e.recorded_by,
        };
      });
    return { date, shift, entries };
  }

  if (p === "/api/collections/rate-for-date") {
    const date = q.get("date");
    const farmerIdRaw = q.get("farmer_id");
    if (!date) throw new Error("date is required");
    if (!farmerIdRaw) {
      throw new Error(
        "farmer_id is required (Advance vs Regular rate is chosen per farmer)."
      );
    }
    const farmerId = Number(farmerIdRaw);
    const farmer = s.farmers.find((f) => f.id === farmerId);
    if (!farmer) throw new Error("Farmer not found");
    const fat_rate_kind = resolveFarmerFatRateKind(s, farmerId, date);
    const rule = resolveRuleForDate(s, date, fat_rate_kind);
    if (!rule) {
      throw new Error(`No ${fat_rate_kind} fat rate rule covers ${date}`);
    }
    return {
      date,
      farmer_id: farmerId,
      fat_rate_kind,
      rule_id: rule.id,
      effective_from: rule.effective_from,
      effective_to: rule.effective_to,
      rupees_per_fat_point_per_liter: paiseJson(
        rule.rupees_per_fat_point_per_liter_paise
      ),
    };
  }

  if (p === "/api/collections/dashboard-today") {
    const date =
      q.get("date") ?? new Date().toISOString().slice(0, 10);
    const rows = s.collections.filter((c) => c.collection_date === date);
    let total_liters = 0;
    let milkAmount = 0;
    for (const row of rows) {
      total_liters += row.liters;
      try {
        milkAmount += collectionAmountPaise(s, row);
      } catch {
        /* skip */
      }
    }
    return {
      date,
      total_liters,
      milk_amount: paiseJson(milkAmount),
    };
  }

  if (p === "/api/settlements/billed-lines") {
    const rows = s.settlementLines
      .map((sl) => {
        const set = s.settlements.find((x) => x.id === sl.settlement_id);
        if (!set) return null;
        return {
          ...sl,
          settlement_start_date: set.start_date,
          settlement_end_date: set.end_date,
          settlement_notes: set.notes,
          settlement_created_at: set.created_at,
        };
      })
      .filter(Boolean) as (SettlementLineRow & {
        settlement_start_date: string;
        settlement_end_date: string;
        settlement_notes: string | null;
        settlement_created_at: string;
      })[];

    rows.sort((a, b) => {
      const sc = b.settlement_created_at.localeCompare(a.settlement_created_at);
      if (sc !== 0) return sc;
      return a.farmer_id - b.farmer_id;
    });

    const lines = rows.map((ln) => mapBilledLine(s, ln));
    return { lines };
  }

  if (p === "/api/settlements/preview") {
    const start = q.get("start");
    const end = q.get("end");
    if (!start || !end) throw new Error("start and end required");
    const raw = previewSettlementCore(s, start, end);
    const lines = raw.map((ln) => ({
      farmer_id: ln.farmer_id,
      farmer_name: ln.farmer_name,
      village: ln.village,
      milk_amount: paiseJson(ln.milk_amount_paise),
      ledger_net: paiseJson(ln.ledger_net_paise),
      net_payable: paiseJson(ln.net_payable_paise),
    }));
    return { start, end, lines };
  }

  if (p === "/api/pashu-aahar") {
    const farmerById = new Map(s.farmers.map((f) => [f.id, f]));
    const rows = [...s.pashuAahar].sort((a, b) => {
      const d = b.entry_date.localeCompare(a.entry_date);
      if (d !== 0) return d;
      return b.created_at.localeCompare(a.created_at);
    });
    const entries = rows.map((row) => {
      const f = farmerById.get(row.farmer_id);
      const due = Math.max(0, row.price_paise - row.paid_paise);
      return {
        id: row.id,
        farmer_id: row.farmer_id,
        farmer_name: f?.name ?? `#${row.farmer_id}`,
        village: f?.village ?? "",
        entry_date: row.entry_date,
        pashu_aahar_name: row.pashu_aahar_name,
        price: paiseJson(row.price_paise),
        paid: paiseJson(row.paid_paise),
        due: paiseJson(due),
        remark: row.remark,
        recorded_by: row.recorded_by,
        created_at: row.created_at,
      };
    });
    return { entries };
  }

  throw new Error(`Unknown GET ${p}`);
}

function sortRulesByKindThenFrom(rules: FatRateRuleRow[]): FatRateRuleRow[] {
  return [...rules].sort((a, b) => {
    const k = a.rate_kind.localeCompare(b.rate_kind);
    if (k !== 0) return k;
    return a.effective_from.localeCompare(b.effective_from);
  });
}

export function dispatchApiSend(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown
): unknown {
  const url = new URL(
    path.startsWith("http")
      ? path
      : `http://local${path.startsWith("/") ? "" : "/"}${path}`
  );
  const p = url.pathname;

  if (method === "POST" && p === "/api/farmers") {
    const b = body as {
      name: string;
      village?: string;
      phone?: string | null;
      fat_rate_kind?: FatRateKind;
      recorded_by?: string | null;
    };
    if (!b.name?.trim()) throw new Error("Validation error");
    const recorded = pickRecorded(b);
    let newId = 0;
    mutate((s) => {
      const t = nowIso();
      const id = nextId(s.farmers);
      newId = id;
      s.farmers.push({
        id,
        name: b.name.trim(),
        village: (b.village ?? "").trim(),
        phone: b.phone ?? null,
        is_active: 1,
        created_at: t,
        updated_at: t,
        recorded_by: recorded,
      });
      const effectiveFrom = t.slice(0, 10);
      upsertFarmerFatRateKind(
        s,
        id,
        effectiveFrom,
        b.fat_rate_kind ?? "regular"
      );
    });
    return { id: newId };
  }

  const farmerPatch = p.match(/^\/api\/farmers\/(\d+)$/);
  if (farmerPatch) {
    const id = Number(farmerPatch[1]);
    if (method === "PATCH") {
      const patch = body as Partial<{
        name: string;
        village: string;
        phone: string | null;
        is_active: boolean;
        recorded_by: string | null;
        fat_rate_kind_segment: {
          kind: FatRateKind;
          effective_from: string;
        };
      }>;
      const recorded = pickRecorded(patch);
      mutate((s) => {
        const row = s.farmers.find((f) => f.id === id);
        if (!row) throw new Error("Farmer not found");
        if (patch.name != null) row.name = patch.name;
        if (patch.village != null) row.village = patch.village;
        if (patch.phone !== undefined) row.phone = patch.phone;
        if (patch.is_active !== undefined)
          row.is_active = patch.is_active ? 1 : 0;
        row.updated_at = nowIso();
        if (recorded) row.recorded_by = recorded;
        if (patch.fat_rate_kind_segment) {
          upsertFarmerFatRateKind(
            s,
            id,
            patch.fat_rate_kind_segment.effective_from,
            patch.fat_rate_kind_segment.kind
          );
        }
      });
      return { ok: true };
    }
    if (method === "DELETE") {
      mutate((s) => {
        const idx = s.farmers.findIndex((f) => f.id === id);
        if (idx < 0) throw new Error("Farmer not found");
        s.farmers.splice(idx, 1);
        s.farmerFatKind = s.farmerFatKind.filter((x) => x.farmer_id !== id);
        s.collections = s.collections.filter((c) => c.farmer_id !== id);
        s.ledgerEntries = s.ledgerEntries.filter((e) => e.farmer_id !== id);
        s.settlementLines = s.settlementLines.filter((l) => l.farmer_id !== id);
        s.pashuAahar = s.pashuAahar.filter((x) => x.farmer_id !== id);
      });
      return { ok: true };
    }
  }

  if (method === "POST" && p === "/api/fat-rate-rules") {
    const b = body as {
      effective_from: string;
      effective_to?: string | null;
      rupees_per_fat_point_per_liter: number;
      note?: string | null;
      rate_kind?: FatRateKind;
      recorded_by?: string | null;
    };
    const rate_kind = b.rate_kind ?? "regular";
    const recorded = pickRecorded(b);
    let newId = 0;
    mutate((s) => {
      assertNoOverlap(s, null, b.effective_from, b.effective_to ?? null, rate_kind);
      const id = nextId(s.fatRateRules);
      newId = id;
      s.fatRateRules.push({
        id,
        effective_from: b.effective_from,
        effective_to: b.effective_to ?? null,
        rupees_per_fat_point_per_liter_paise: rupeesToPaise(
          b.rupees_per_fat_point_per_liter
        ),
        note: b.note ?? null,
        created_at: nowIso(),
        rate_kind,
        recorded_by: recorded,
      });
    });
    return { id: newId };
  }

  if (method === "PUT" && p === "/api/collections/shift") {
    const b = body as {
      date: string;
      shift: Shift;
      recorded_by?: string | null;
      entries: {
        farmer_id: number;
        liters: number;
        fat_reading: number;
      }[];
    };
    const recorded = pickRecorded(b);
    mutate((s) => {
      for (const e of b.entries) {
        upsertShift(s, e.farmer_id, b.date, b.shift, e.liters, e.fat_reading, recorded);
      }
    });
    return { ok: true };
  }

  if (method === "POST" && p === "/api/settlements") {
    const b = body as {
      start_date: string;
      end_date: string;
      notes?: string | null;
      recorded_by?: string | null;
    };
    const recorded = pickRecorded(b);
    let settlementId = 0;
    mutate((s) => {
      const lines = previewSettlementCore(s, b.start_date, b.end_date);
      const sid = nextId(s.settlements);
      settlementId = sid;
      const t = nowIso();
      s.settlements.push({
        id: sid,
        start_date: b.start_date,
        end_date: b.end_date,
        notes: b.notes ?? null,
        created_at: t,
        recorded_by: recorded,
      });
      for (const ln of lines) {
        if (ln.milk_amount_paise === 0 && ln.ledger_net_paise === 0) continue;
        s.settlementLines.push({
          id: nextId(s.settlementLines),
          settlement_id: sid,
          farmer_id: ln.farmer_id,
          milk_amount_paise: ln.milk_amount_paise,
          ledger_net_paise: ln.ledger_net_paise,
          net_payable_paise: ln.net_payable_paise,
          paid_at: null,
          paid_amount_paise: null,
          payment_method: null,
          payment_note: null,
          payment_recorded_by: null,
        });
      }
    });
    return { settlement_id: settlementId };
  }

  const paidPatch = p.match(/^\/api\/settlements\/(\d+)\/lines\/(\d+)\/paid$/);
  if (paidPatch && method === "PATCH") {
    const settlementId = Number(paidPatch[1]);
    const farmerId = Number(paidPatch[2]);
    const b = body as {
      paid: boolean;
      paid_amount_rupees?: number;
      payment_method?: string | null;
      payment_note?: string | null;
      recorded_by?: string | null;
    };
    const payer = pickRecorded(b);
    mutate((s) => {
      const row = s.settlementLines.find(
        (x) => x.settlement_id === settlementId && x.farmer_id === farmerId
      );
      if (!row) throw new Error("Settlement line not found");

      const fullyPaid = row.paid_at != null && remainderPaise(row) === 0;

      if (!b.paid) {
        if (fullyPaid) {
          throw new Error(
            "Fully paid bills cannot be marked unpaid or edited."
          );
        }
        row.paid_at = null;
        row.paid_amount_paise = null;
        row.payment_method = null;
        row.payment_note = null;
        row.payment_recorded_by = null;
        return;
      }

      if (fullyPaid) {
        const note =
          b.payment_note != null && String(b.payment_note).trim() !== ""
            ? String(b.payment_note).trim()
            : null;
        row.payment_note = note;
        return;
      }

      let paidPaise: number;
      if (b.paid_amount_rupees !== undefined) {
        const rupees = Number(b.paid_amount_rupees);
        if (Number.isNaN(rupees) || rupees < 0) {
          throw new Error("Enter a valid paid amount");
        }
        paidPaise = rupeesToPaise(rupees);
      } else {
        paidPaise = row.net_payable_paise;
      }
      if (paidPaise < 0) throw new Error("Paid amount cannot be negative");

      row.paid_at = nowIso();
      row.paid_amount_paise = paidPaise;
      row.payment_method = b.payment_method ?? null;
      row.payment_note =
        b.payment_note != null && String(b.payment_note).trim() !== ""
          ? String(b.payment_note).trim()
          : null;
      if (payer) row.payment_recorded_by = payer;
    });
    return { ok: true };
  }

  if (method === "POST" && p === "/api/pashu-aahar") {
    const b = body as {
      farmer_id: number;
      entry_date: string;
      pashu_aahar_name: string;
      price_rupees: number;
      payment_done_rupees?: number;
      remark?: string | null;
      recorded_by?: string | null;
    };
    const farmerId = Number(b.farmer_id);
    if (!Number.isFinite(farmerId)) throw new Error("Farmer not found");
    const name = String(b.pashu_aahar_name ?? "").trim();
    if (!name) throw new Error("Pashu Aahar name is required");
    if (!b.entry_date) throw new Error("Date is required");
    const priceR = Number(b.price_rupees);
    if (Number.isNaN(priceR) || priceR < 0) throw new Error("Enter a valid price");
    let paidR = Number(b.payment_done_rupees ?? 0);
    if (Number.isNaN(paidR) || paidR < 0) paidR = 0;
    if (paidR > priceR) paidR = priceR;
    const pricePaise = rupeesToPaise(priceR);
    const paidPaise = rupeesToPaise(paidR);
    const recorded = pickRecorded(b);
    let newId = 0;
    mutate((s) => {
      const farmer = s.farmers.find((f) => f.id === farmerId);
      if (!farmer) throw new Error("Farmer not found");
      const t = nowIso();
      const id = nextId(s.pashuAahar);
      newId = id;
      s.pashuAahar.push({
        id,
        farmer_id: farmerId,
        entry_date: b.entry_date,
        pashu_aahar_name: name,
        price_paise: pricePaise,
        paid_paise: paidPaise,
        remark:
          b.remark != null && String(b.remark).trim() !== ""
            ? String(b.remark).trim()
            : null,
        created_at: t,
        updated_at: t,
        recorded_by: recorded,
      });
    });
    return { id: newId };
  }

  const paItem = p.match(/^\/api\/pashu-aahar\/(\d+)$/);
  if (paItem) {
    const id = Number(paItem[1]);
    if (method === "PATCH") {
      const b = body as {
        farmer_id: number;
        entry_date: string;
        pashu_aahar_name: string;
        price_rupees: number;
        payment_done_rupees?: number;
        remark?: string | null;
        recorded_by?: string | null;
      };
      const farmerId = Number(b.farmer_id);
      if (!Number.isFinite(farmerId)) throw new Error("Farmer not found");
      const name = String(b.pashu_aahar_name ?? "").trim();
      if (!name) throw new Error("Pashu Aahar name is required");
      if (!b.entry_date) throw new Error("Date is required");
      const priceR = Number(b.price_rupees);
      if (Number.isNaN(priceR) || priceR < 0) throw new Error("Enter a valid price");
      let paidR = Number(b.payment_done_rupees ?? 0);
      if (Number.isNaN(paidR) || paidR < 0) paidR = 0;
      if (paidR > priceR) paidR = priceR;
      const pricePaise = rupeesToPaise(priceR);
      const paidPaise = rupeesToPaise(paidR);
      const recorded = pickRecorded(b);
      mutate((s) => {
        const row = s.pashuAahar.find((x) => x.id === id);
        if (!row) throw new Error("Entry not found");
        const farmer = s.farmers.find((f) => f.id === farmerId);
        if (!farmer) throw new Error("Farmer not found");
        row.farmer_id = farmerId;
        row.entry_date = b.entry_date;
        row.pashu_aahar_name = name;
        row.price_paise = pricePaise;
        row.paid_paise = paidPaise;
        row.remark =
          b.remark != null && String(b.remark).trim() !== ""
            ? String(b.remark).trim()
            : null;
        row.updated_at = nowIso();
        if (recorded) row.recorded_by = recorded;
      });
      return { ok: true };
    }
    if (method === "DELETE") {
      mutate((s) => {
        const idx = s.pashuAahar.findIndex((x) => x.id === id);
        if (idx < 0) throw new Error("Entry not found");
        s.pashuAahar.splice(idx, 1);
      });
      return { ok: true };
    }
  }

  throw new Error(`Unsupported ${method} ${p}`);
}

