# Dairy Hisab — Backend API guide (Express / Node.js)

This document describes the **HTTP API contract** the React app expects. It is derived from the current frontend behavior (`src/api.ts` + `src/local/engine.ts`). Implement the server in a **separate folder** (for example `backend/` next to `src/`) using **Node.js + Express** (TypeScript recommended).

---

## 1. Goals for the backend team

1. **Match the routes, methods, query parameters, JSON field names, and response shapes** below so the existing UI works with minimal changes (mainly pointing `api.ts` at your server).
2. **Persist data** (PostgreSQL, SQLite, or similar) instead of the browser `localStorage` mock.
3. **Replicate business rules** (money rounding, rate resolution, settlement math, validation errors) so totals match user expectations.

---

## 2. General conventions

### 2.1 Transport

| Topic | Convention |
|--------|------------|
| **Base URL** | Serve under `/api/...` as listed (e.g. `GET /api/farmers`). |
| **Content-Type** | `application/json` for bodies; UTF-8. |
| **Field naming** | **snake_case** in JSON (e.g. `farmer_id`, `effective_from`). |
| **Dates (business)** | `YYYY-MM-DD` strings (ISO calendar date). |
| **Timestamps** | ISO-8601 strings (e.g. `created_at`), UTC or consistent offset. |
| **Money** | See §3. |
| **Errors** | The SPA surfaces `Error.message` from failed operations. Return **4xx/5xx** with a JSON body the client can parse, or ensure thrown messages match user-visible strings used in the mock (see §8). |

### 2.2 CORS (development)

The Vite dev server runs on another origin (e.g. `http://localhost:5173`). Enable **CORS** for `GET`, `POST`, `PUT`, `PATCH`, `DELETE` with credentials only if you add cookies later.

### 2.3 Auth (optional for v1)

The UI sends **`recorded_by`** as a **plain string** (operator name from supplier settings). There is **no JWT in the current client**. You may ignore it in storage, treat it as audit text, or add real auth later without changing field names.

---

## 3. Money semantics (critical)

All stored rupee amounts should be **integer paise** internally. The API exposes money to the client as an object **compatible with**:

```json
{ "paise": 12345, "rupees": 123.45 }
```

Rules used by the frontend mock (`src/lib/money.ts`):

- **`rupeesToPaise`**: `Math.round(rupees * 100)`.
- **Milk line amount**:  
  `milk_amount_paise = Math.round(liters * fat_reading * rupees_per_fat_point_per_liter_paise)`  
  (fat reading is the “fat %” style factor used in the product — same formula as the mock).

Some UI types only mention `{ rupees }`, but the mock often sends **both** `paise` and `rupees`. Returning both keeps formatting stable.

---

## 4. Domain enums

| Name | Values |
|------|--------|
| **Fat rate kind** | `"advance"` \| `"regular"` |
| **Shift** | `"morning"` \| `"evening"` |
| **Ledger kind** (internal model; see §12) | `"advance"` \| `"borrow"` \| `"adjustment"` |

---

## 5. Farmer fat-rate kind over time

Each farmer has a **time-varying** fat-rate kind (`advance` vs `regular`), modeled as **segments**:

- Table concept: `(farmer_id, effective_from, kind)`.
- **Resolve kind for date `D`**: among segments with `effective_from <= D`, pick the row with the **latest** `effective_from`.

When creating a farmer, the UI sends `fat_rate_kind` — create a segment starting **today** (or creation date) with that kind.

**PATCH** can send `fat_rate_kind_segment: { "kind": "advance"|"regular", "effective_from": "YYYY-MM-DD" }` to add or update the segment for that date.

---

## 6. Fat rate rules (chart)

Rules are per **`rate_kind`** (`advance` / `regular`), with `[effective_from, effective_to]` intervals.

- **`effective_to`** may be `null` (open-ended).
- **No overlapping intervals** for the same `rate_kind` (the mock throws if overlap).
- For a given date `D` and kind `K`, pick the rule with `effective_from <= D` and (`effective_to == null` OR `effective_to >= D`), choosing the **latest** `effective_from` if multiple match.

**Rate value**: `rupees_per_fat_point_per_liter` in requests is a **decimal rupee amount** per fat point per liter; store as paise internally.

---

## 7. Collections (milk intake)

- One row per **(farmer_id, collection_date, shift)**.
- **Upsert** via `PUT /api/collections/shift`: send all entries for that date+shift; for each farmer, update or insert; **removal** is expressed as `liters: 0` and `fat_reading: 0` (mock deletes the row).

---

## 8. HTTP API reference

Below, **Response** shapes match what `dispatchApiGet` / `dispatchApiSend` return today.

### 8.1 Farmers

#### `GET /api/farmers`

| Query | Description |
|-------|-------------|
| `activeOnly` | If `true` or `1`, only farmers with `is_active === 1`. |
| `search` | Optional; case-insensitive match on name, village, phone substring. |

**Response `200`:**

```json
{
  "farmers": [
    {
      "id": 1,
      "name": "...",
      "village": "...",
      "phone": null,
      "is_active": 1,
      "created_at": "...",
      "updated_at": "...",
      "recorded_by": null,
      "fat_rate_kind": "regular"
    }
  ]
}
```

`fat_rate_kind` must be resolved **as of today’s date** unless you later add `kindAsOf` (not used by current UI lists).

---

#### `POST /api/farmers`

**Body:**

```json
{
  "name": "Required",
  "village": "",
  "phone": null,
  "fat_rate_kind": "regular",
  "recorded_by": null
}
```

**Response `200`:** `{ "id": <new id> }`  
**Error:** empty name → validation error message (mock: `"Validation error"`).

---

#### `PATCH /api/farmers/:id`

**Body (all optional except at least one change):**

```json
{
  "name": "...",
  "village": "...",
  "phone": null,
  "is_active": true,
  "recorded_by": "...",
  "fat_rate_kind_segment": {
    "kind": "advance",
    "effective_from": "YYYY-MM-DD"
  }
}
```

`is_active`: boolean in JSON; persist as `1` / `0` if you use integers.

**Response `200`:** `{ "ok": true }`

---

#### `DELETE /api/farmers/:id`

Cascade-delete or reject if related rows exist (product decision). Mock removes farmer and related collections, ledger lines, settlement lines, pashu aahar for that farmer.

**Response `200`:** `{ "ok": true }`

---

### 8.2 Fat rate rules

#### `GET /api/fat-rate-rules`

**Response `200`:**

```json
{
  "rules": [
    {
      "id": 1,
      "effective_from": "2000-01-01",
      "effective_to": null,
      "rate_kind": "regular",
      "note": null,
      "created_at": "...",
      "recorded_by": null,
      "rupees_per_fat_point_per_liter": { "paise": 950, "rupees": 9.5 }
    }
  ]
}
```

Sort similar to mock: by `rate_kind`, then `effective_from`.

---

#### `POST /api/fat-rate-rules`

**Body:**

```json
{
  "effective_from": "YYYY-MM-DD",
  "effective_to": null,
  "rupees_per_fat_point_per_liter": 9.5,
  "note": null,
  "rate_kind": "regular",
  "recorded_by": null
}
```

**Response `200`:** `{ "id": <new id> }`  
**Error:** overlapping interval → message should explain overlap (mock includes rule id).

---

### 8.3 Collections / quick milk

#### `GET /api/collections/shift-values`

| Query | Required |
|-------|----------|
| `date` | Yes, `YYYY-MM-DD` |
| `shift` | Yes, `morning` or `evening` |

**Response `200`:**

```json
{
  "date": "2026-05-07",
  "shift": "morning",
  "entries": [
    {
      "farmer_id": 1,
      "liters": 10.5,
      "fat_reading": 6.2,
      "milk_amount": { "paise": ..., "rupees": ... },
      "recorded_by": null
    }
  ]
}
```

If no rate rule applies for a row, mock sets `milk_amount` to `null`.

---

#### `GET /api/collections/rate-for-date`

| Query | Required |
|-------|----------|
| `date` | Yes |
| `farmer_id` | Yes |

**Response `200`:**

```json
{
  "date": "...",
  "farmer_id": 1,
  "fat_rate_kind": "regular",
  "rule_id": 1,
  "effective_from": "...",
  "effective_to": null,
  "rupees_per_fat_point_per_liter": { "paise": 950, "rupees": 9.5 }
}
```

**Errors:** missing farmer; no rule for date/kind — messages like mock (`No regular fat rate rule covers ...`).

---

#### `PUT /api/collections/shift`

**Body:**

```json
{
  "date": "YYYY-MM-DD",
  "shift": "morning",
  "recorded_by": null,
  "entries": [
    { "farmer_id": 1, "liters": 10, "fat_reading": 6.5 }
  ]
}
```

Apply upsert for **each** entry; zero liters and fat removes the row.

**Response `200`:** `{ "ok": true }`

---

#### `GET /api/collections/dashboard-today`

| Query | Optional |
|-------|----------|
| `date` | Defaults to **today** (server or client TZ — be consistent) |

**Response `200`:**

```json
{
  "date": "YYYY-MM-DD",
  "total_liters": 123.45,
  "milk_amount": { "paise": ..., "rupees": ... }
}
```

Sum liters for all shifts that day; sum computed milk amounts where rate exists (mock skips rows without rate).

---

### 8.4 Settlements

#### `GET /api/settlements/preview`

| Query | Required |
|-------|----------|
| `start` | Period start `YYYY-MM-DD` |
| `end` | Period end `YYYY-MM-DD` |

**Computation (must match mock):**

1. **Milk total per farmer** for collections where `collection_date` ∈ `[start, end]`, using per-row rate resolution (farmer kind + rule for that collection date).
2. **Ledger net per farmer** over the same date window — see §12.
3. For each farmer that has milk **or** ledger in range:  
   `net_payable_paise = milk_amount_paise - ledger_net_paise`.

**Response `200`:**

```json
{
  "start": "...",
  "end": "...",
  "lines": [
    {
      "farmer_id": 1,
      "farmer_name": "...",
      "village": "...",
      "milk_amount": { "paise": ..., "rupees": ... },
      "ledger_net": { "paise": ..., "rupees": ... },
      "net_payable": { "paise": ..., "rupees": ... }
    }
  ]
}
```

Sorted by farmer name.  
**Error:** if any collection date in range lacks a fat-rate rule, mock returns an error listing dates (`Missing fat rate rule for date(s): ...`).

---

#### `POST /api/settlements`

Creates one settlement header + one line per farmer from the **same preview logic**, **skipping** farmers where both milk and ledger net are zero.

**Body:**

```json
{
  "start_date": "...",
  "end_date": "...",
  "notes": null,
  "recorded_by": null
}
```

**Response `200`:** `{ "settlement_id": <id> }`

---

#### `GET /api/settlements/billed-lines`

Returns **flattened settlement lines** with settlement metadata for the payments UI.

**Response `200`:** `{ "lines": [ ... ] }`  

Each line should include at least:

| Field | Notes |
|-------|------|
| `settlement_id`, `settlement_start_date`, `settlement_end_date`, `settlement_notes`, `settlement_created_at`, `settlement_recorded_by` | From parent settlement |
| `farmer_id`, `farmer_name`, `village` | Denormalized / joined |
| `milk_amount`, `ledger_net`, `net_payable` | Money objects |
| `paid_at` | ISO timestamp or `null` |
| `remainder` | `net_payable - effective_paid` (see below) |
| `paid_amount` | Money object if `paid_at` set, else `null` |
| `effective_paid_amount` | Money object if `paid_at` set, else `null` |
| `payment_method`, `payment_note`, `payment_recorded_by` | Nullable |

**Paid amount semantics:**

- If `paid_at` is set and `paid_amount_paise` is stored, use it; else effective paid = `net_payable_paise` (full pay default).
- **Remainder** = `net_payable_paise - effective_paid_paise`.

Sort: newest `settlement_created_at` first, then `farmer_id`.

---

#### `PATCH /api/settlements/:settlementId/lines/:farmerId/paid`

Records payment or edits payment metadata.

**Body variants:**

1. **Mark unpaid**  
   `{ "paid": false }`  
   - Allowed only if bill is **not** fully paid (remainder > 0). Otherwise error: `Fully paid bills cannot be marked unpaid or edited.`

2. **Record / update payment**  
   `{ "paid": true, "paid_amount_rupees": 100.5, "payment_method": "cash"|"upi"|"bank"|"other"|null, "payment_note": null, "recorded_by": "..." }`  
   - If `paid_amount_rupees` omitted, treat as **full** `net_payable`.  
   - Sets `paid_at` to now; stores paid paise, method, note, payer.

3. **Fully paid — comment only**  
   When remainder is 0, UI sends `{ "paid": true, "payment_note": "..." }` to update note only.

**Response `200`:** `{ "ok": true }`

---

### 8.5 Pashu Aahar (animal feed)

#### `GET /api/pashu-aahar`

**Response `200`:** `{ "entries": [ ... ] }`  

Each entry:

```json
{
  "id": 1,
  "farmer_id": 1,
  "farmer_name": "...",
  "village": "...",
  "entry_date": "YYYY-MM-DD",
  "pashu_aahar_name": "...",
  "price": { "paise": ..., "rupees": ... },
  "paid": { "paise": ..., "rupees": ... },
  "due": { "paise": ..., "rupees": ... },
  "remark": null,
  "recorded_by": null,
  "created_at": "..."
}
```

`due = max(0, price - paid)`. Sort by `entry_date` desc, then `created_at` desc.

---

#### `POST /api/pashu-aahar`

**Body:**

```json
{
  "farmer_id": 1,
  "entry_date": "YYYY-MM-DD",
  "pashu_aahar_name": "...",
  "price_rupees": 500,
  "payment_done_rupees": 0,
  "remark": null,
  "recorded_by": null
}
```

Clamp paid to `[0, price]`.

**Response `200`:** `{ "id": <new id> }`

---

#### `PATCH /api/pashu-aahar/:id`

Same fields as POST (full replacement semantics for that entry).

**Response `200`:** `{ "ok": true }`

---

#### `DELETE /api/pashu-aahar/:id`

**Response `200`:** `{ "ok": true }`

---

## 9. Suggested Express project layout

```
backend/
  package.json
  tsconfig.json
  src/
    index.ts              # app.listen
    app.ts                # express(), routes
    routes/
    services/             # domain logic (settlements, rates)
    db/                   # migrations / client
```

Use **Zod** or similar to validate bodies and queries. Map validation failures to **400** with clear messages.

---

## 10. Connecting the React app to your server

Today `src/api.ts` calls the **local mock** (`dispatchApiGet` / `dispatchApiSend`). To use Express:

- Replace those calls with `fetch(`${VITE_API_BASE_URL}${path}`, { ... })` (or axios).
- Set `VITE_API_BASE_URL` (e.g. `http://localhost:4000`) in `.env`.

Until then, the UI never hits your server.

---

## 11. Testing checklist for backend QA

- Create farmer → appears in `GET /api/farmers` with correct `fat_rate_kind`.
- Add overlapping fat-rate rule → **409** or **400** with clear message.
- Quick milk: `PUT` shift → `GET shift-values` returns same liters/fat and computed `milk_amount`.
- Settlement preview totals match manual calculation for a small fixture.
- Partial payment → `remainder` on billed-lines matches.
- Full payment → PATCH note-only path works; unpaid toggle rejected when remainder is 0.

---

## 12. Ledger entries (data model; no REST in current UI)

The mock stores **`ledgerEntries`** and includes them in settlement **preview** and **lines**. There is **no** CRUD route in the current frontend for ledger rows.

You should still **persist** a table such as:

- `farmer_id`, `entry_date`, `kind` (`advance` | `borrow` | `adjustment`), `amount_paise`, `note`, `settlement_id` nullable, `created_at`.

**Summation rule in mock** (`ledgerImpactPaise`):

- `adjustment`: signed amount counts as-is toward the sum.
- `advance` and `borrow`: **absolute value** is added (both reduce milk payable in the preview formula via subtraction of the net sum).

If you expose ledger APIs later, keep the same money and date rules.

---

## 13. Reference implementation in this repo

Domain behavior is implemented procedurally in:

- `src/local/engine.ts` — routing, validation messages, settlement/payment rules.
- `src/local/stateModel.ts` — entity shapes.
- `src/lib/money.ts` — rounding.

Use these as **executable specifications** when in doubt.
