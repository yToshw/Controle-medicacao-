import { getDeployStore, getStore } from "@netlify/blobs";
import type { Context } from "@netlify/functions";
import pg from "pg";
import { INIT_SQL } from "../../../db/schema-sql.mts";
import {
  checkClinicalAlerts,
  findBulaForMed,
  INITIAL_MEDS,
  type ClinicalAlert,
} from "../../../shared/clinical-data.mts";
import {
  addDaysIsoDate,
  autoScaleCapacity,
  birthDateFromAgeMonths,
  newId,
  round2,
  round4,
  toDateOnly,
  toIsoString,
  todayIsoDate,
} from "./http.mts";
import {
  buildActiveWithdrawals,
  buildAgendaSummary,
  buildFinanceReport,
  computeSanitaryStatus,
  findAnimalByIdOrTag,
  findLotByIdOrName,
  findMedByIdOrName,
  findPaddockByIdOrName,
} from "./reports.mts";
import type {
  AnimalRecord,
  ApplyMedicationsPayload,
  CustomFormulaItem,
  CustomFormulaRecord,
  FarmDatabase,
  LotRecord,
  MedRecord,
  MovementRecord,
  PaddockMoveRecord,
  PaddockRecord,
  RestockPayload,
  SanitaryEventRecord,
  TreatmentDoseRecord,
  TreatmentRecord,
  WeighingRecord,
} from "./types.mts";

const { Pool } = pg;

const STORE_NAME = "medicacoes";
const LEGACY_INVENTORY_KEY = "inventory";
const FARM_DB_V2_KEY = "farm_db_v2";

function getEnv(name: string): string {
  try {
    const netlifyGlobal = (globalThis as unknown as { Netlify?: { env?: { get?: (k: string) => string | undefined } } }).Netlify;
    const val = netlifyGlobal?.env?.get?.(name);
    if (val !== undefined) return String(val).trim();
  } catch {
    // ignore outside Netlify runtime
  }
  return String(process.env[name] ?? "").trim();
}

export function getPostgresUrl(): string {
  return getEnv("DATABASE_URL") || getEnv("NETLIFY_DB_URL");
}

function createEmptyDb(): FarmDatabase {
  return {
    schemaVersion: 2,
    updatedAt: Date.now(),
    medications: [],
    paddocks: [],
    lots: [],
    animals: [],
    weighings: [],
    lotPaddockHistory: [],
    treatments: [],
    treatmentDoses: [],
    movements: [],
    sanitaryEvents: [],
    customFormulas: [],
  };
}

function fromInitialMeds(): MedRecord[] {
  const now = new Date().toISOString();
  return INITIAL_MEDS.map((m) => ({
    id: m.id,
    name: m.name,
    current: m.current,
    capacity: m.capacity,
    minStockMl: m.minStockMl,
    lotNumber: "",
    expiresAt: null,
    bottlePriceBrl: 0,
    costPerMl: 0,
    bulaKey: m.bulaKey,
    note: m.note,
    active: true,
    updatedAt: now,
  }));
}

function fromLegacyInventory(rawMeds: unknown[]): MedRecord[] {
  const now = new Date().toISOString();
  const out: MedRecord[] = [];
  for (const item of rawMeds) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const name = String(o.name ?? "").trim();
    if (!name) continue;
    const current = Math.max(0, Number(o.current) || 0);
    const capacity = autoScaleCapacity(current, Math.max(1, Number(o.capacity) || 100));
    const bula = findBulaForMed(name);
    out.push({
      id: String(o.id ?? newId("med")),
      name,
      current,
      capacity,
      minStockMl: Math.max(1, Math.round(capacity * 0.2)),
      lotNumber: "",
      expiresAt: null,
      bottlePriceBrl: 0,
      costPerMl: 0,
      bulaKey: bula?.key ?? "",
      note: String(o.note ?? "").trim(),
      active: true,
      updatedAt: now,
    });
  }
  return out;
}

// =========================================================================
// Hook em memoria para testes automatizados locais (sem tocar na nuvem)
// =========================================================================
let memoryTestDb: FarmDatabase | null = null;
let memoryTestLegacySeed: unknown[] | null = null;

export function enableMemoryStoreForTests(seedLegacyMeds?: unknown[] | null): void {
  memoryTestDb = null;
  memoryTestLegacySeed = seedLegacyMeds ?? [];
}

export function disableMemoryStoreForTests(): void {
  memoryTestDb = null;
  memoryTestLegacySeed = null;
}

function openBlobsStore(context?: Context) {
  const isProd = context?.deploy?.context === "production";
  return isProd
    ? getStore({ name: STORE_NAME, consistency: "strong" })
    : getDeployStore({ name: STORE_NAME, consistency: "strong" });
}

// =========================================================================
// Singleton Postgres Pool (quando DATABASE_URL / NETLIFY_DB_URL existir)
// =========================================================================
let cachedPool: pg.Pool | null = null;
let schemaReady = false;

function getPgPool(): pg.Pool {
  if (!cachedPool) {
    const url = getPostgresUrl();
    const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
    cachedPool = new Pool({
      connectionString: url,
      max: 5,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
  }
  return cachedPool;
}

async function ensurePgReady(context?: Context): Promise<pg.Pool> {
  const pool = getPgPool();
  if (!schemaReady) {
    await pool.query(INIT_SQL);
    schemaReady = true;
  }

  // Migracao automatica unica: se tabela medications esta vazia, puxa do Blobs legado ou INITIAL_MEDS
  const countRes = await pool.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM medications");
  if (Number(countRes.rows[0]?.cnt ?? "0") === 0) {
    let seed: MedRecord[] = [];
    try {
      const store = openBlobsStore(context);
      const legacy = (await store.get(LEGACY_INVENTORY_KEY, { type: "json" })) as { meds?: unknown[] } | null;
      if (legacy && Array.isArray(legacy.meds) && legacy.meds.length > 0) {
        seed = fromLegacyInventory(legacy.meds);
      }
    } catch {
      // Sem Blobs acessivel (ex.: execucao local pura) -> cai para INITIAL_MEDS
    }
    if (seed.length === 0) seed = fromInitialMeds();

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (const m of seed) {
        await client.query(
          `INSERT INTO medications (id, name, current_ml, capacity_ml, min_stock_ml, lot_number, expires_at, bottle_price_brl, cost_per_ml, bula_key, note, active, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,TRUE,NOW())
           ON CONFLICT (id) DO NOTHING`,
          [m.id, m.name, m.current, m.capacity, m.minStockMl, m.lotNumber, m.expiresAt, m.bottlePriceBrl, m.costPerMl, m.bulaKey, m.note]
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  return pool;
}

// =========================================================================
// Mapeadores de linhas Postgres -> Records
// =========================================================================
function mapMed(r: Record<string, unknown>): MedRecord {
  return {
    id: String(r.id),
    name: String(r.name),
    current: Number(r.current_ml) || 0,
    capacity: Math.max(1, Number(r.capacity_ml) || 100),
    minStockMl: Number(r.min_stock_ml) || 20,
    lotNumber: String(r.lot_number ?? ""),
    expiresAt: toDateOnly(r.expires_at),
    bottlePriceBrl: Number(r.bottle_price_brl) || 0,
    costPerMl: Number(r.cost_per_ml) || 0,
    bulaKey: String(r.bula_key ?? ""),
    note: String(r.note ?? ""),
    active: r.active !== false,
    updatedAt: toIsoString(r.updated_at),
  };
}

function mapPaddock(r: Record<string, unknown>): PaddockRecord {
  return {
    id: String(r.id),
    name: String(r.name),
    areaHa: Number(r.area_ha) || 0,
    capacityHeads: Number(r.capacity_heads) || 0,
    forageType: String(r.forage_type ?? ""),
    note: String(r.note ?? ""),
    createdAt: toIsoString(r.created_at),
  };
}

function mapLot(r: Record<string, unknown>): LotRecord {
  return {
    id: String(r.id),
    name: String(r.name),
    category: String(r.category ?? ""),
    paddockId: r.paddock_id ? String(r.paddock_id) : null,
    headCount: Number(r.head_count) || 0,
    avgWeightKg: Number(r.avg_weight_kg) || 0,
    note: String(r.note ?? ""),
    updatedAt: toIsoString(r.updated_at),
  };
}

function mapAnimal(r: Record<string, unknown>): AnimalRecord {
  return {
    id: String(r.id),
    tagCode: String(r.tag_code),
    name: String(r.name ?? ""),
    category: String(r.category ?? ""),
    sex: String(r.sex ?? ""),
    isPregnant: Boolean(r.is_pregnant),
    lotId: r.lot_id ? String(r.lot_id) : null,
    paddockId: r.paddock_id ? String(r.paddock_id) : null,
    birthDate: toDateOnly(r.birth_date),
    lastWeightKg: Number(r.last_weight_kg) || 0,
    lastWeighedAt: r.last_weighed_at ? toIsoString(r.last_weighed_at) : null,
    status: String(r.status ?? "ativo"),
    note: String(r.note ?? ""),
    updatedAt: toIsoString(r.updated_at),
  };
}

function mapWeighing(r: Record<string, unknown>): WeighingRecord {
  return {
    id: String(r.id),
    animalId: r.animal_id ? String(r.animal_id) : null,
    lotId: r.lot_id ? String(r.lot_id) : null,
    weightKg: Number(r.weight_kg) || 0,
    gmdKgDay: r.gmd_kg_day === null || r.gmd_kg_day === undefined ? null : Number(r.gmd_kg_day),
    weighedAt: toIsoString(r.weighed_at),
    source: String(r.source ?? "web"),
    note: String(r.note ?? ""),
  };
}

function mapMove(r: Record<string, unknown>): PaddockMoveRecord {
  return {
    id: String(r.id),
    lotId: r.lot_id ? String(r.lot_id) : null,
    animalId: r.animal_id ? String(r.animal_id) : null,
    fromPaddockId: r.from_paddock_id ? String(r.from_paddock_id) : null,
    toPaddockId: r.to_paddock_id ? String(r.to_paddock_id) : null,
    movedAt: toIsoString(r.moved_at),
    source: String(r.source ?? "web"),
    note: String(r.note ?? ""),
  };
}

function mapTreatment(r: Record<string, unknown>): TreatmentRecord {
  return {
    id: String(r.id),
    animalId: r.animal_id ? String(r.animal_id) : null,
    lotId: r.lot_id ? String(r.lot_id) : null,
    disease: String(r.disease),
    status: (r.status as TreatmentRecord["status"]) || "active",
    startedAt: toIsoString(r.started_at),
    expectedEndAt: r.expected_end_at ? toIsoString(r.expected_end_at) : null,
    slaughterWithdrawalUntil: toDateOnly(r.slaughter_withdrawal_until),
    milkWithdrawalUntil: toDateOnly(r.milk_withdrawal_until),
    totalCostBrl: Number(r.total_cost_brl) || 0,
    source: String(r.source ?? "web"),
    note: String(r.note ?? ""),
  };
}

function mapDose(r: Record<string, unknown>): TreatmentDoseRecord {
  return {
    id: String(r.id),
    treatmentId: String(r.treatment_id),
    medicationId: r.medication_id ? String(r.medication_id) : null,
    medicationName: String(r.medication_name ?? ""),
    doseMl: Number(r.dose_ml) || 0,
    via: String(r.via ?? ""),
    scheduledFor: toIsoString(r.scheduled_for),
    administeredAt: r.administered_at ? toIsoString(r.administered_at) : null,
    status: (r.status as TreatmentDoseRecord["status"]) || "pending",
    movementId: r.movement_id ? String(r.movement_id) : null,
  };
}

function mapMovement(r: Record<string, unknown>): MovementRecord {
  return {
    id: String(r.id),
    medicationId: r.medication_id ? String(r.medication_id) : null,
    medicationName: String(r.medication_name),
    type: (r.type as MovementRecord["type"]) || "OUT",
    deltaMl: Number(r.delta_ml) || 0,
    balanceAfterMl: Number(r.balance_after_ml) || 0,
    unitCostBrl: Number(r.unit_cost_brl) || 0,
    totalCostBrl: Number(r.total_cost_brl) || 0,
    animalId: r.animal_id ? String(r.animal_id) : null,
    lotId: r.lot_id ? String(r.lot_id) : null,
    paddockId: r.paddock_id ? String(r.paddock_id) : null,
    treatmentId: r.treatment_id ? String(r.treatment_id) : null,
    diseaseReason: String(r.disease_reason ?? ""),
    source: String(r.source ?? "web"),
    actor: String(r.actor ?? ""),
    note: String(r.note ?? ""),
    reverted: Boolean(r.reverted),
    revertedAt: r.reverted_at ? toIsoString(r.reverted_at) : null,
    occurredAt: toIsoString(r.occurred_at),
  };
}

function mapSanitary(r: Record<string, unknown>): SanitaryEventRecord {
  return {
    id: String(r.id),
    title: String(r.title),
    eventType: (r.event_type as SanitaryEventRecord["eventType"]) || "vaccine",
    lotId: r.lot_id ? String(r.lot_id) : null,
    animalId: r.animal_id ? String(r.animal_id) : null,
    medicationId: r.medication_id ? String(r.medication_id) : null,
    dueDate: toDateOnly(r.due_date) || todayIsoDate(),
    completedAt: r.completed_at ? toIsoString(r.completed_at) : null,
    recurrenceDays: Number(r.recurrence_days) || 0,
    status: (r.status as SanitaryEventRecord["status"]) || "scheduled",
    costBrl: Number(r.cost_brl) || 0,
    note: String(r.note ?? ""),
  };
}

function mapCustomFormula(r: Record<string, unknown>): CustomFormulaRecord {
  const rawItems = Array.isArray(r.items_json) ? r.items_json : [];
  const items: CustomFormulaItem[] = rawItems
    .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === "object"))
    .map((it) => ({
      medicationId: String(it.medicationId ?? ""),
      medicationName: String(it.medicationName ?? ""),
      doseMl: Math.max(0.1, round2(Number(it.doseMl) || 0)),
      via: it.via ? String(it.via) : undefined,
      durationDays: it.durationDays ? Math.max(1, Math.round(Number(it.durationDays))) : undefined,
    }))
    .filter((it) => it.medicationId || it.medicationName);

  return {
    id: String(r.id),
    name: String(r.name),
    disease: String(r.disease ?? ""),
    items,
    note: String(r.note ?? ""),
    createdAt: toIsoString(r.created_at),
    updatedAt: toIsoString(r.updated_at),
  };
}

// =========================================================================
// Leitura / Escrita unificada do snapshot FarmDatabase (Blobs ou Postgres)
// =========================================================================
export interface LoadedDbHandle {
  backend: "postgres" | "blobs";
  db: FarmDatabase;
  saveBlobsOnly?: () => Promise<void>;
  pgPool?: pg.Pool;
}

export async function loadFarmDatabase(context?: Context): Promise<LoadedDbHandle> {
  if (memoryTestDb !== null || !getPostgresUrl()) {
    // Modo teste em memoria
    if (memoryTestDb !== null) {
      return {
        backend: "blobs",
        db: memoryTestDb,
        saveBlobsOnly: async () => {
          if (memoryTestDb) memoryTestDb.updatedAt = Date.now();
        },
      };
    }

    if (memoryTestLegacySeed !== null) {
      const db = createEmptyDb();
      db.medications = memoryTestLegacySeed.length > 0 ? fromLegacyInventory(memoryTestLegacySeed) : fromInitialMeds();
      memoryTestDb = db;
      return {
        backend: "blobs",
        db: memoryTestDb,
        saveBlobsOnly: async () => {
          if (memoryTestDb) memoryTestDb.updatedAt = Date.now();
        },
      };
    }

    // Modo Netlify Blobs v2 (gratuito, zero config)
    const store = openBlobsStore(context);
    let data = (await store.get(FARM_DB_V2_KEY, { type: "json" })) as FarmDatabase | null;
    if (!data || !Array.isArray(data.medications)) {
      data = createEmptyDb();
      const legacy = (await store.get(LEGACY_INVENTORY_KEY, { type: "json" })) as { meds?: unknown[] } | null;
      if (legacy && Array.isArray(legacy.meds) && legacy.meds.length > 0) {
        data.medications = fromLegacyInventory(legacy.meds);
      } else {
        data.medications = fromInitialMeds();
      }
      await store.setJSON(FARM_DB_V2_KEY, data);
    }
    if (!Array.isArray(data.customFormulas)) {
      data.customFormulas = [];
    }
    const dbRef = data;
    return {
      backend: "blobs",
      db: dbRef,
      saveBlobsOnly: async () => {
        dbRef.updatedAt = Date.now();
        await store.setJSON(FARM_DB_V2_KEY, dbRef);
        // Mantem chave legada espelhada para compatibilidade reversa
        await store.setJSON(LEGACY_INVENTORY_KEY, {
          meds: dbRef.medications.filter((m) => m.active !== false).map((m) => ({
            id: m.id,
            name: m.name,
            current: m.current,
            capacity: m.capacity,
            note: m.note,
          })),
          updatedAt: dbRef.updatedAt,
        });
      },
    };
  }

  // Modo Postgres (Neon / Supabase Free Tier)
  const pool = await ensurePgReady(context);
  const [medsR, padR, lotR, aniR, weiR, movPadR, trR, doseR, movR, sanR, cfR] = await Promise.all([
    pool.query("SELECT * FROM medications ORDER BY name ASC, id ASC"),
    pool.query("SELECT * FROM paddocks ORDER BY name ASC"),
    pool.query("SELECT * FROM lots ORDER BY name ASC"),
    pool.query("SELECT * FROM animals ORDER BY tag_code ASC"),
    pool.query("SELECT * FROM weighings ORDER BY weighed_at DESC LIMIT 500"),
    pool.query("SELECT * FROM lot_paddock_history ORDER BY moved_at DESC LIMIT 300"),
    pool.query("SELECT * FROM treatments ORDER BY started_at DESC LIMIT 300"),
    pool.query("SELECT * FROM treatment_doses ORDER BY scheduled_for ASC LIMIT 1000"),
    pool.query("SELECT * FROM movements ORDER BY occurred_at DESC LIMIT 1000"),
    pool.query("SELECT * FROM sanitary_events ORDER BY due_date ASC LIMIT 500"),
    pool.query("SELECT * FROM custom_formulas ORDER BY updated_at DESC LIMIT 200"),
  ]);

  const db: FarmDatabase = {
    schemaVersion: 2,
    updatedAt: Date.now(),
    medications: medsR.rows.map(mapMed),
    paddocks: padR.rows.map(mapPaddock),
    lots: lotR.rows.map(mapLot),
    animals: aniR.rows.map(mapAnimal),
    weighings: weiR.rows.map(mapWeighing),
    lotPaddockHistory: movPadR.rows.map(mapMove),
    treatments: trR.rows.map(mapTreatment),
    treatmentDoses: doseR.rows.map(mapDose),
    movements: movR.rows.map(mapMovement),
    sanitaryEvents: sanR.rows.map(mapSanitary),
    customFormulas: cfR.rows.map(mapCustomFormula),
  };

  return { backend: "postgres", db, pgPool: pool };
}

// Persiste alteracoes especificas de volta ao Postgres (ou Blobs v2)
async function persistMed(handle: LoadedDbHandle, m: MedRecord): Promise<void> {
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `INSERT INTO medications (id, name, current_ml, capacity_ml, min_stock_ml, lot_number, expires_at, bottle_price_brl, cost_per_ml, bula_key, note, active, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())
       ON CONFLICT (id) DO UPDATE SET
         name=EXCLUDED.name, current_ml=EXCLUDED.current_ml, capacity_ml=EXCLUDED.capacity_ml,
         min_stock_ml=EXCLUDED.min_stock_ml, lot_number=EXCLUDED.lot_number, expires_at=EXCLUDED.expires_at,
         bottle_price_brl=EXCLUDED.bottle_price_brl, cost_per_ml=EXCLUDED.cost_per_ml, bula_key=EXCLUDED.bula_key,
         note=EXCLUDED.note, active=EXCLUDED.active, updated_at=NOW()`,
      [m.id, m.name, m.current, m.capacity, m.minStockMl, m.lotNumber, m.expiresAt, m.bottlePriceBrl, m.costPerMl, m.bulaKey, m.note, m.active]
    );
  }
}

async function persistMovement(handle: LoadedDbHandle, mv: MovementRecord): Promise<void> {
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `INSERT INTO movements (id, medication_id, medication_name, type, delta_ml, balance_after_ml, unit_cost_brl, total_cost_brl, animal_id, lot_id, paddock_id, treatment_id, disease_reason, source, actor, note, reverted, reverted_at, occurred_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       ON CONFLICT (id) DO UPDATE SET reverted=EXCLUDED.reverted, reverted_at=EXCLUDED.reverted_at`,
      [
        mv.id, mv.medicationId, mv.medicationName, mv.type, mv.deltaMl, mv.balanceAfterMl,
        mv.unitCostBrl, mv.totalCostBrl, mv.animalId, mv.lotId, mv.paddockId, mv.treatmentId,
        mv.diseaseReason, mv.source, mv.actor, mv.note, mv.reverted, mv.revertedAt, mv.occurredAt,
      ]
    );
  }
}

async function persistTreatment(handle: LoadedDbHandle, tr: TreatmentRecord): Promise<void> {
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `INSERT INTO treatments (id, animal_id, lot_id, disease, status, started_at, expected_end_at, slaughter_withdrawal_until, milk_withdrawal_until, total_cost_brl, source, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (id) DO UPDATE SET
         status=EXCLUDED.status, expected_end_at=EXCLUDED.expected_end_at,
         slaughter_withdrawal_until=EXCLUDED.slaughter_withdrawal_until,
         milk_withdrawal_until=EXCLUDED.milk_withdrawal_until,
         total_cost_brl=EXCLUDED.total_cost_brl, note=EXCLUDED.note`,
      [
        tr.id, tr.animalId, tr.lotId, tr.disease, tr.status, tr.startedAt, tr.expectedEndAt,
        tr.slaughterWithdrawalUntil, tr.milkWithdrawalUntil, tr.totalCostBrl, tr.source, tr.note,
      ]
    );
  }
}

async function persistDose(handle: LoadedDbHandle, d: TreatmentDoseRecord): Promise<void> {
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `INSERT INTO treatment_doses (id, treatment_id, medication_id, medication_name, dose_ml, via, scheduled_for, administered_at, status, movement_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET
         administered_at=EXCLUDED.administered_at, status=EXCLUDED.status, movement_id=EXCLUDED.movement_id`,
      [d.id, d.treatmentId, d.medicationId, d.medicationName, d.doseMl, d.via, d.scheduledFor, d.administeredAt, d.status, d.movementId]
    );
  }
}

async function commitIfBlobs(handle: LoadedDbHandle): Promise<void> {
  if (handle.backend === "blobs" && handle.saveBlobsOnly) {
    await handle.saveBlobsOnly();
  }
}

// =========================================================================
// Operacoes de Dominio (compartilhadas por todas as Netlify Functions)
// =========================================================================

export async function listMeds(context?: Context) {
  const handle = await loadFarmDatabase(context);
  const active = handle.db.medications.filter((m) => m.active !== false);
  return {
    meds: active,
    updatedAt: handle.db.updatedAt,
    storageBackend: handle.backend,
  };
}

export async function replaceMedsBulk(
  context: Context | undefined,
  rawMeds: unknown[],
  source = "web",
  actor = "web"
) {
  const handle = await loadFarmDatabase(context);
  const prevById = new Map(handle.db.medications.map((m) => [m.id, m]));
  const nowIso = new Date().toISOString();
  const nextList: MedRecord[] = [];
  const changedMovs: MovementRecord[] = [];

  for (const item of rawMeds) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const name = String(o.name ?? "").trim();
    if (!name) continue;
    const id = String(o.id ?? newId("med"));
    const prev = prevById.get(id);
    const current = Math.max(0, round2(Number(o.current) || 0));
    const capacity = autoScaleCapacity(current, Math.max(1, Number(o.capacity) || prev?.capacity || 100));
    const bottlePrice = o.bottlePriceBrl !== undefined ? Math.max(0, Number(o.bottlePriceBrl) || 0) : (prev?.bottlePriceBrl || 0);
    const costPerMl = o.costPerMl !== undefined
      ? Math.max(0, Number(o.costPerMl) || 0)
      : (bottlePrice > 0 && capacity > 0 ? round4(bottlePrice / capacity) : (prev?.costPerMl || 0));
    const bula = findBulaForMed(String(o.bulaKey || name));

    const med: MedRecord = {
      id,
      name,
      current,
      capacity,
      minStockMl: o.minStockMl !== undefined ? Math.max(0, Number(o.minStockMl) || 0) : (prev?.minStockMl ?? Math.round(capacity * 0.2)),
      lotNumber: o.lotNumber !== undefined ? String(o.lotNumber).trim() : (prev?.lotNumber || ""),
      expiresAt: o.expiresAt !== undefined ? toDateOnly(o.expiresAt) : (prev?.expiresAt ?? null),
      bottlePriceBrl: bottlePrice,
      costPerMl,
      bulaKey: bula?.key ?? prev?.bulaKey ?? "",
      note: o.note !== undefined ? String(o.note).trim() : (prev?.note || ""),
      active: true,
      updatedAt: nowIso,
    };
    nextList.push(med);

    if (prev && Math.abs(current - prev.current) > 0.001) {
      const delta = round2(current - prev.current);
      const mv: MovementRecord = {
        id: newId("mov"),
        medicationId: med.id,
        medicationName: med.name,
        type: delta > 0 ? "IN" : "OUT",
        deltaMl: delta,
        balanceAfterMl: current,
        unitCostBrl: med.costPerMl,
        totalCostBrl: round2(Math.abs(delta) * med.costPerMl),
        animalId: null,
        lotId: null,
        paddockId: null,
        treatmentId: null,
        diseaseReason: delta > 0 ? "Ajuste rápido / Reposição" : "Aplicação rápida",
        source,
        actor,
        note: "",
        reverted: false,
        revertedAt: null,
        occurredAt: nowIso,
      };
      handle.db.movements.unshift(mv);
      changedMovs.push(mv);
    }
  }

  handle.db.medications = nextList;

  if (handle.backend === "postgres" && handle.pgPool) {
    const client = await handle.pgPool.connect();
    try {
      await client.query("BEGIN");
      const keepIds = new Set(nextList.map((m) => m.id));
      for (const old of prevById.values()) {
        if (!keepIds.has(old.id)) {
          await client.query("UPDATE medications SET active = FALSE, updated_at = NOW() WHERE id = $1", [old.id]);
        }
      }
      for (const m of nextList) {
        await client.query(
          `INSERT INTO medications (id, name, current_ml, capacity_ml, min_stock_ml, lot_number, expires_at, bottle_price_brl, cost_per_ml, bula_key, note, active, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,TRUE,NOW())
           ON CONFLICT (id) DO UPDATE SET
             name=EXCLUDED.name, current_ml=EXCLUDED.current_ml, capacity_ml=EXCLUDED.capacity_ml,
             min_stock_ml=EXCLUDED.min_stock_ml, lot_number=EXCLUDED.lot_number, expires_at=EXCLUDED.expires_at,
             bottle_price_brl=EXCLUDED.bottle_price_brl, cost_per_ml=EXCLUDED.cost_per_ml, bula_key=EXCLUDED.bula_key,
             note=EXCLUDED.note, active=TRUE, updated_at=NOW()`,
          [m.id, m.name, m.current, m.capacity, m.minStockMl, m.lotNumber, m.expiresAt, m.bottlePriceBrl, m.costPerMl, m.bulaKey, m.note]
        );
      }
      for (const mv of changedMovs) {
        await client.query(
          `INSERT INTO movements (id, medication_id, medication_name, type, delta_ml, balance_after_ml, unit_cost_brl, total_cost_brl, disease_reason, source, actor, note, occurred_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [mv.id, mv.medicationId, mv.medicationName, mv.type, mv.deltaMl, mv.balanceAfterMl, mv.unitCostBrl, mv.totalCostBrl, mv.diseaseReason, mv.source, mv.actor, mv.note, mv.occurredAt]
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } else {
    await commitIfBlobs(handle);
  }

  return { ok: true, meds: nextList, updatedAt: Date.now(), storageBackend: handle.backend };
}

export async function createMed(context: Context | undefined, input: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const name = String(input.name ?? "").trim();
  if (!name) throw new Error("Nome da medicação é obrigatório.");

  const current = Math.max(0, round2(Number(input.current) || 0));
  const capacity = autoScaleCapacity(current, Math.max(1, Number(input.capacity) || 100));
  const bottlePriceBrl = Math.max(0, round2(Number(input.bottlePriceBrl) || 0));
  const costPerMl = input.costPerMl !== undefined && Number(input.costPerMl) > 0
    ? round4(Number(input.costPerMl))
    : (bottlePriceBrl > 0 && capacity > 0 ? round4(bottlePriceBrl / capacity) : 0);
  const bula = findBulaForMed(String(input.bulaKey || name));

  const med: MedRecord = {
    id: newId("med"),
    name,
    current,
    capacity,
    minStockMl: input.minStockMl !== undefined ? Math.max(0, Number(input.minStockMl) || 0) : Math.round(capacity * 0.2),
    lotNumber: String(input.lotNumber ?? "").trim(),
    expiresAt: toDateOnly(input.expiresAt),
    bottlePriceBrl,
    costPerMl,
    bulaKey: bula?.key ?? "",
    note: String(input.note ?? "").trim(),
    active: true,
    updatedAt: new Date().toISOString(),
  };

  handle.db.medications.unshift(med);
  await persistMed(handle, med);

  if (current > 0) {
    const mv: MovementRecord = {
      id: newId("mov"),
      medicationId: med.id,
      medicationName: med.name,
      type: "IN",
      deltaMl: current,
      balanceAfterMl: current,
      unitCostBrl: med.costPerMl,
      totalCostBrl: round2(current * med.costPerMl),
      animalId: null,
      lotId: null,
      paddockId: null,
      treatmentId: null,
      diseaseReason: "Cadastro inicial",
      source: String(input.source ?? "web"),
      actor: String(input.actor ?? "web"),
      note: med.lotNumber ? `Lote ${med.lotNumber}` : "",
      reverted: false,
      revertedAt: null,
      occurredAt: new Date().toISOString(),
    };
    handle.db.movements.unshift(mv);
    await persistMovement(handle, mv);
  }

  await commitIfBlobs(handle);
  return med;
}

export async function updateMed(context: Context | undefined, id: string, patch: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const med = handle.db.medications.find((m) => m.id === id);
  if (!med) return null;

  const prevMl = med.current;
  if (patch.name !== undefined) {
    const n = String(patch.name).trim();
    if (n) med.name = n;
  }
  if (patch.current !== undefined) med.current = Math.max(0, round2(Number(patch.current) || 0));
  if (patch.capacity !== undefined) med.capacity = Math.max(1, Number(patch.capacity) || med.capacity);
  med.capacity = autoScaleCapacity(med.current, med.capacity);
  if (patch.minStockMl !== undefined) med.minStockMl = Math.max(0, Number(patch.minStockMl) || 0);
  if (patch.lotNumber !== undefined) med.lotNumber = String(patch.lotNumber ?? "").trim();
  if (patch.expiresAt !== undefined) med.expiresAt = toDateOnly(patch.expiresAt);
  if (patch.bottlePriceBrl !== undefined) med.bottlePriceBrl = Math.max(0, round2(Number(patch.bottlePriceBrl) || 0));
  if (patch.costPerMl !== undefined && Number(patch.costPerMl) >= 0) {
    med.costPerMl = round4(Number(patch.costPerMl));
  } else if (patch.bottlePriceBrl !== undefined && med.bottlePriceBrl > 0 && med.capacity > 0) {
    med.costPerMl = round4(med.bottlePriceBrl / med.capacity);
  }
  if (patch.note !== undefined) med.note = String(patch.note ?? "").trim();
  const bula = findBulaForMed(String(patch.bulaKey || med.name));
  med.bulaKey = bula?.key ?? med.bulaKey;
  med.updatedAt = new Date().toISOString();

  await persistMed(handle, med);

  if (Math.abs(med.current - prevMl) > 0.001) {
    const delta = round2(med.current - prevMl);
    const mv: MovementRecord = {
      id: newId("mov"),
      medicationId: med.id,
      medicationName: med.name,
      type: delta > 0 ? "IN" : "OUT",
      deltaMl: delta,
      balanceAfterMl: med.current,
      unitCostBrl: med.costPerMl,
      totalCostBrl: round2(Math.abs(delta) * med.costPerMl),
      animalId: null,
      lotId: null,
      paddockId: null,
      treatmentId: null,
      diseaseReason: String(patch.reason ?? "Ajuste manual"),
      source: String(patch.source ?? "web"),
      actor: String(patch.actor ?? "web"),
      note: "",
      reverted: false,
      revertedAt: null,
      occurredAt: new Date().toISOString(),
    };
    handle.db.movements.unshift(mv);
    await persistMovement(handle, mv);
  }

  await commitIfBlobs(handle);
  return med;
}

export async function deleteMed(context: Context | undefined, id: string): Promise<boolean> {
  const handle = await loadFarmDatabase(context);
  const idx = handle.db.medications.findIndex((m) => m.id === id);
  if (idx < 0) return false;

  handle.db.medications[idx].active = false;
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query("UPDATE medications SET active = FALSE, updated_at = NOW() WHERE id = $1", [id]);
  } else {
    handle.db.medications.splice(idx, 1);
    await commitIfBlobs(handle);
  }
  return true;
}

export async function applyMedications(context: Context | undefined, payload: ApplyMedicationsPayload) {
  const handle = await loadFarmDatabase(context);
  const items = Array.isArray(payload.items) ? payload.items.filter((x) => Number(x.doseMl) > 0) : [];
  if (items.length === 0) {
    throw new Error("Informe ao menos uma medicação com quantidade (mL) maior que zero.");
  }

  const animal = findAnimalByIdOrTag(handle.db.animals, payload.animalId, payload.animalTag);
  const lot = findLotByIdOrName(handle.db.lots, payload.lotId || animal?.lotId, payload.lotName);
  const paddock = findPaddockByIdOrName(handle.db.paddocks, payload.paddockId || animal?.paddockId || lot?.paddockId, payload.paddockName);

  const resolved: Array<{ item: typeof items[number]; med: MedRecord }> = [];
  const missing: string[] = [];
  for (const it of items) {
    const med = findMedByIdOrName(handle.db.medications, it.medicationId, it.medicationName);
    if (!med) missing.push(it.medicationName || it.medicationId || "?");
    else resolved.push({ item: it, med });
  }
  if (missing.length > 0) {
    throw new Error(`Medicação não encontrada no estoque: ${missing.join(", ")}`);
  }

  const alerts: ClinicalAlert[] = checkClinicalAlerts(
    resolved.map((r) => r.med.name),
    { isPregnant: animal?.isPregnant }
  );

  // Calcula maior carencia abate / leite
  const today = todayIsoDate();
  let maxSlaughterDays = 0;
  let maxMilkDays = 0;
  for (const r of resolved) {
    const bula = findBulaForMed(r.med.bulaKey || r.med.name);
    if (bula) {
      if (bula.slaughterWithdrawalDays > maxSlaughterDays) maxSlaughterDays = bula.slaughterWithdrawalDays;
      if (bula.milkWithdrawalDays > maxMilkDays) maxMilkDays = bula.milkWithdrawalDays;
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const shouldCreateTreatment = payload.createTreatment !== false && Boolean(payload.disease?.trim() || animal || lot || maxSlaughterDays > 0);
  const defaultDuration = Math.max(1, Number(payload.durationDays) || 1);
  const intervalHours = Math.max(4, Number(payload.intervalHours) || 24);

  let treatment: TreatmentRecord | null = null;
  const doses: TreatmentDoseRecord[] = [];
  if (shouldCreateTreatment) {
    treatment = {
      id: newId("trt"),
      animalId: animal?.id ?? null,
      lotId: lot?.id ?? null,
      disease: (payload.disease || "Aplicação clínica").trim(),
      status: defaultDuration > 1 ? "active" : "completed",
      startedAt: nowIso,
      expectedEndAt: addDaysIsoDate(today, defaultDuration - 1) + "T23:59:59.000Z",
      slaughterWithdrawalUntil: maxSlaughterDays > 0 ? addDaysIsoDate(today, maxSlaughterDays) : null,
      milkWithdrawalUntil: maxMilkDays > 0 ? addDaysIsoDate(today, maxMilkDays) : null,
      totalCostBrl: 0,
      source: payload.source || "web",
      note: payload.note || "",
    };
  }

  const createdMovements: MovementRecord[] = [];
  const updatedMeds: MedRecord[] = [];
  let totalCost = 0;

  for (const r of resolved) {
    const ml = round2(Math.max(0.1, Number(r.item.doseMl)));
    if (r.med.current < ml) {
      alerts.push({
        severity: "warning",
        code: `LOW_BAL_${r.med.id}`,
        title: `Saldo abaixo da dose: ${r.med.name}`,
        message: `Saldo era ${r.med.current} ml; dose informada ${ml} ml. Saldo zerado.`,
      });
    }
    const nextBalance = Math.max(0, round2(r.med.current - ml));
    const appliedDelta = round2(nextBalance - r.med.current); // negativo
    const itemCost = round2(ml * (r.med.costPerMl || 0));
    totalCost = round2(totalCost + itemCost);

    r.med.current = nextBalance;
    r.med.updatedAt = nowIso;
    updatedMeds.push(r.med);

    const mv: MovementRecord = {
      id: newId("mov"),
      medicationId: r.med.id,
      medicationName: r.med.name,
      type: "OUT",
      deltaMl: appliedDelta === 0 ? -ml : appliedDelta,
      balanceAfterMl: nextBalance,
      unitCostBrl: r.med.costPerMl || 0,
      totalCostBrl: itemCost,
      animalId: animal?.id ?? null,
      lotId: lot?.id ?? null,
      paddockId: paddock?.id ?? null,
      treatmentId: treatment?.id ?? null,
      diseaseReason: payload.disease || "Aplicação",
      source: payload.source || "web",
      actor: payload.actor || "web",
      note: payload.note || "",
      reverted: false,
      revertedAt: null,
      occurredAt: nowIso,
    };
    handle.db.movements.unshift(mv);
    createdMovements.push(mv);

    if (treatment) {
      const bula = findBulaForMed(r.med.bulaKey || r.med.name);
      const itemDuration = Math.max(1, Number(r.item.durationDays) || Number(payload.durationDays) || 1);
      const itemInterval = Math.max(4, Number(r.item.intervalHours) || intervalHours);

      // Dose 1 (ja aplicada agora)
      doses.push({
        id: newId("dose"),
        treatmentId: treatment.id,
        medicationId: r.med.id,
        medicationName: r.med.name,
        doseMl: ml,
        via: r.item.via || bula?.via || "",
        scheduledFor: nowIso,
        administeredAt: nowIso,
        status: "done",
        movementId: mv.id,
      });

      // Doses futuras (dia 2..N)
      for (let d = 1; d < itemDuration; d++) {
        const sched = new Date(now.getTime() + d * itemInterval * 3600 * 1000).toISOString();
        doses.push({
          id: newId("dose"),
          treatmentId: treatment.id,
          medicationId: r.med.id,
          medicationName: r.med.name,
          doseMl: ml,
          via: r.item.via || bula?.via || "",
          scheduledFor: sched,
          administeredAt: null,
          status: "pending",
          movementId: null,
        });
      }
    }
  }

  if (treatment) {
    treatment.totalCostBrl = totalCost;
    if (doses.some((d) => d.status === "pending")) treatment.status = "active";
    handle.db.treatments.unshift(treatment);
    handle.db.treatmentDoses.push(...doses);
  }

  if (handle.backend === "postgres" && handle.pgPool) {
    const client = await handle.pgPool.connect();
    try {
      await client.query("BEGIN");
      for (const m of updatedMeds) {
        await client.query("UPDATE medications SET current_ml = $1, updated_at = NOW() WHERE id = $2", [m.current, m.id]);
      }
      if (treatment) {
        await client.query(
          `INSERT INTO treatments (id, animal_id, lot_id, disease, status, started_at, expected_end_at, slaughter_withdrawal_until, milk_withdrawal_until, total_cost_brl, source, note)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [treatment.id, treatment.animalId, treatment.lotId, treatment.disease, treatment.status, treatment.startedAt, treatment.expectedEndAt, treatment.slaughterWithdrawalUntil, treatment.milkWithdrawalUntil, treatment.totalCostBrl, treatment.source, treatment.note]
        );
      }
      for (const mv of createdMovements) {
        await client.query(
          `INSERT INTO movements (id, medication_id, medication_name, type, delta_ml, balance_after_ml, unit_cost_brl, total_cost_brl, animal_id, lot_id, paddock_id, treatment_id, disease_reason, source, actor, note, occurred_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
          [mv.id, mv.medicationId, mv.medicationName, mv.type, mv.deltaMl, mv.balanceAfterMl, mv.unitCostBrl, mv.totalCostBrl, mv.animalId, mv.lotId, mv.paddockId, mv.treatmentId, mv.diseaseReason, mv.source, mv.actor, mv.note, mv.occurredAt]
        );
      }
      for (const d of doses) {
        await client.query(
          `INSERT INTO treatment_doses (id, treatment_id, medication_id, medication_name, dose_ml, via, scheduled_for, administered_at, status, movement_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [d.id, d.treatmentId, d.medicationId, d.medicationName, d.doseMl, d.via, d.scheduledFor, d.administeredAt, d.status, d.movementId]
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } else {
    await commitIfBlobs(handle);
  }

  return {
    ok: true,
    movements: createdMovements,
    treatment,
    doses,
    totalCostBrl: totalCost,
    alerts,
    updatedMeds,
    animal,
    lot,
    paddock,
  };
}

export async function restockMedication(context: Context | undefined, payload: RestockPayload) {
  const handle = await loadFarmDatabase(context);
  const addMl = round2(Number(payload.addMl) || 0);
  if (addMl <= 0) throw new Error("Informe uma quantidade positiva (mL) para repor.");

  let med = findMedByIdOrName(handle.db.medications, payload.medicationId, payload.medicationName);
  const nowIso = new Date().toISOString();
  const bottlePrice = Math.max(0, round2(Number(payload.bottlePriceBrl) || 0));
  const bottleVol = Math.max(1, Number(payload.bottleVolumeMl) || addMl);

  if (!med && payload.medicationName) {
    const bula = findBulaForMed(payload.medicationName);
    const cap = autoScaleCapacity(addMl, bottleVol);
    med = {
      id: newId("med"),
      name: payload.medicationName.trim(),
      current: 0,
      capacity: cap,
      minStockMl: payload.minStockMl !== undefined ? Number(payload.minStockMl) : Math.round(cap * 0.2),
      lotNumber: String(payload.lotNumber ?? "").trim(),
      expiresAt: toDateOnly(payload.expiresAt),
      bottlePriceBrl: bottlePrice,
      costPerMl: bottlePrice > 0 ? round4(bottlePrice / bottleVol) : 0,
      bulaKey: bula?.key ?? "",
      note: String(payload.note ?? "").trim(),
      active: true,
      updatedAt: nowIso,
    };
    handle.db.medications.unshift(med);
  }

  if (!med) throw new Error("Medicação não encontrada para reposição.");

  med.current = round2(med.current + addMl);
  med.capacity = autoScaleCapacity(med.current, med.capacity);
  if (payload.lotNumber !== undefined && payload.lotNumber !== "") med.lotNumber = String(payload.lotNumber).trim();
  if (payload.expiresAt !== undefined && payload.expiresAt) med.expiresAt = toDateOnly(payload.expiresAt);
  if (payload.minStockMl !== undefined && Number(payload.minStockMl) >= 0) med.minStockMl = Number(payload.minStockMl);
  if (bottlePrice > 0) {
    med.bottlePriceBrl = bottlePrice;
    med.costPerMl = round4(bottlePrice / bottleVol);
  }
  med.updatedAt = nowIso;

  const totalCost = bottlePrice > 0 ? bottlePrice : round2(addMl * (med.costPerMl || 0));
  const mv: MovementRecord = {
    id: newId("mov"),
    medicationId: med.id,
    medicationName: med.name,
    type: "IN",
    deltaMl: addMl,
    balanceAfterMl: med.current,
    unitCostBrl: bottlePrice > 0 ? round4(bottlePrice / addMl) : med.costPerMl,
    totalCostBrl: totalCost,
    animalId: null,
    lotId: null,
    paddockId: null,
    treatmentId: null,
    diseaseReason: "Compra / Reposição",
    source: payload.source || "web",
    actor: payload.actor || "web",
    note: payload.note || (med.lotNumber ? `Lote ${med.lotNumber}` : ""),
    reverted: false,
    revertedAt: null,
    occurredAt: nowIso,
  };
  handle.db.movements.unshift(mv);

  await persistMed(handle, med);
  await persistMovement(handle, mv);
  await commitIfBlobs(handle);

  return { ok: true, med, movement: mv };
}

export async function listMovements(
  context: Context | undefined,
  filters: { type?: string; source?: string; animalId?: string; medicationId?: string; q?: string; limit?: number } = {}
) {
  const handle = await loadFarmDatabase(context);
  const q = String(filters.q ?? "").trim().toLowerCase();
  const limit = Math.max(1, Math.min(500, Number(filters.limit) || 150));

  const animalMap = new Map(handle.db.animals.map((a) => [a.id, a]));
  const lotMap = new Map(handle.db.lots.map((l) => [l.id, l]));
  const paddockMap = new Map(handle.db.paddocks.map((p) => [p.id, p]));

  const items = handle.db.movements
    .filter((m) => {
      if (filters.type && m.type !== filters.type) return false;
      if (filters.source && !m.source.includes(filters.source)) return false;
      if (filters.animalId && m.animalId !== filters.animalId) return false;
      if (filters.medicationId && m.medicationId !== filters.medicationId) return false;
      if (q) {
        const a = m.animalId ? animalMap.get(m.animalId) : undefined;
        const hay = `${m.medicationName} ${m.diseaseReason} ${m.note} ${m.source} ${a?.tagCode || ""} ${a?.name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .slice(0, limit)
    .map((m) => ({
      ...m,
      animalLabel: m.animalId ? (() => {
        const a = animalMap.get(m.animalId);
        return a ? `${a.tagCode}${a.name ? ` (${a.name})` : ""}` : "";
      })() : "",
      lotName: m.lotId ? lotMap.get(m.lotId)?.name || "" : "",
      paddockName: m.paddockId ? paddockMap.get(m.paddockId)?.name || "" : "",
    }));

  return { movements: items };
}

export async function undoMovement(context: Context | undefined, movementId: string) {
  const handle = await loadFarmDatabase(context);
  const mv = handle.db.movements.find((m) => m.id === movementId);
  if (!mv) return { ok: false, status: 404, error: "Movimentação não encontrada." };
  if (mv.reverted) return { ok: false, status: 409, error: "Movimentação já foi desfeita anteriormente." };

  const med = mv.medicationId ? handle.db.medications.find((m) => m.id === mv.medicationId) : undefined;
  const nowIso = new Date().toISOString();

  if (med) {
    med.current = Math.max(0, round2(med.current - mv.deltaMl));
    med.capacity = autoScaleCapacity(med.current, med.capacity);
    med.updatedAt = nowIso;
    await persistMed(handle, med);
  }

  mv.reverted = true;
  mv.revertedAt = nowIso;
  await persistMovement(handle, mv);

  // Se movimento veio de dose agendada, devolve dose para pending
  for (const d of handle.db.treatmentDoses) {
    if (d.movementId === mv.id) {
      d.status = "pending";
      d.administeredAt = null;
      d.movementId = null;
      await persistDose(handle, d);
    }
  }

  // Atualiza custo do tratamento se vinculado
  if (mv.treatmentId) {
    const tr = handle.db.treatments.find((t) => t.id === mv.treatmentId);
    if (tr) {
      tr.totalCostBrl = Math.max(0, round2(tr.totalCostBrl - (mv.totalCostBrl || 0)));
      await persistTreatment(handle, tr);
    }
  }

  await commitIfBlobs(handle);
  return { ok: true, status: 200, movement: mv, med: med ?? null };
}

// =========================================================================
// Rebanho: Piquetes, Lotes, Animais, Pesagens e Troca de Piquete
// =========================================================================

export async function listHerd(context?: Context) {
  const handle = await loadFarmDatabase(context);
  return {
    paddocks: handle.db.paddocks,
    lots: handle.db.lots,
    animals: handle.db.animals,
    weighings: handle.db.weighings.slice(0, 150),
    paddockHistory: handle.db.lotPaddockHistory.slice(0, 100),
  };
}

export async function createPaddock(context: Context | undefined, input: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const name = String(input.name ?? "").trim();
  if (!name) throw new Error("Nome do piquete é obrigatório.");
  const rec: PaddockRecord = {
    id: newId("pad"),
    name,
    areaHa: Math.max(0, Number(input.areaHa) || 0),
    capacityHeads: Math.max(0, Math.round(Number(input.capacityHeads) || 0)),
    forageType: String(input.forageType ?? "").trim(),
    note: String(input.note ?? "").trim(),
    createdAt: new Date().toISOString(),
  };
  handle.db.paddocks.push(rec);
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      "INSERT INTO paddocks (id, name, area_ha, capacity_heads, forage_type, note) VALUES ($1,$2,$3,$4,$5,$6)",
      [rec.id, rec.name, rec.areaHa, rec.capacityHeads, rec.forageType, rec.note]
    );
  } else {
    await commitIfBlobs(handle);
  }
  return rec;
}

export async function updatePaddock(context: Context | undefined, id: string, patch: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const rec = handle.db.paddocks.find((p) => p.id === id);
  if (!rec) return null;
  if (patch.name !== undefined && String(patch.name).trim()) rec.name = String(patch.name).trim();
  if (patch.areaHa !== undefined) rec.areaHa = Math.max(0, Number(patch.areaHa) || 0);
  if (patch.capacityHeads !== undefined) rec.capacityHeads = Math.max(0, Math.round(Number(patch.capacityHeads) || 0));
  if (patch.forageType !== undefined) rec.forageType = String(patch.forageType ?? "").trim();
  if (patch.note !== undefined) rec.note = String(patch.note ?? "").trim();
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      "UPDATE paddocks SET name=$1, area_ha=$2, capacity_heads=$3, forage_type=$4, note=$5 WHERE id=$6",
      [rec.name, rec.areaHa, rec.capacityHeads, rec.forageType, rec.note, id]
    );
  } else {
    await commitIfBlobs(handle);
  }
  return rec;
}

export async function deletePaddock(context: Context | undefined, id: string) {
  const handle = await loadFarmDatabase(context);
  const idx = handle.db.paddocks.findIndex((p) => p.id === id);
  if (idx < 0) return false;
  handle.db.paddocks.splice(idx, 1);
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query("DELETE FROM paddocks WHERE id=$1", [id]);
  } else {
    await commitIfBlobs(handle);
  }
  return true;
}

export async function createLot(context: Context | undefined, input: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const name = String(input.name ?? "").trim();
  if (!name) throw new Error("Nome do lote é obrigatório.");
  const rec: LotRecord = {
    id: newId("lot"),
    name,
    category: String(input.category ?? "").trim(),
    paddockId: input.paddockId ? String(input.paddockId) : null,
    headCount: Math.max(0, Math.round(Number(input.headCount) || 0)),
    avgWeightKg: Math.max(0, round2(Number(input.avgWeightKg) || 0)),
    note: String(input.note ?? "").trim(),
    updatedAt: new Date().toISOString(),
  };
  handle.db.lots.push(rec);
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      "INSERT INTO lots (id, name, category, paddock_id, head_count, avg_weight_kg, note) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [rec.id, rec.name, rec.category, rec.paddockId, rec.headCount, rec.avgWeightKg, rec.note]
    );
  } else {
    await commitIfBlobs(handle);
  }
  return rec;
}

export async function updateLot(context: Context | undefined, id: string, patch: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const rec = handle.db.lots.find((l) => l.id === id);
  if (!rec) return null;
  if (patch.name !== undefined && String(patch.name).trim()) rec.name = String(patch.name).trim();
  if (patch.category !== undefined) rec.category = String(patch.category ?? "").trim();
  if (patch.paddockId !== undefined) rec.paddockId = patch.paddockId ? String(patch.paddockId) : null;
  if (patch.headCount !== undefined) rec.headCount = Math.max(0, Math.round(Number(patch.headCount) || 0));
  if (patch.avgWeightKg !== undefined) rec.avgWeightKg = Math.max(0, round2(Number(patch.avgWeightKg) || 0));
  if (patch.note !== undefined) rec.note = String(patch.note ?? "").trim();
  rec.updatedAt = new Date().toISOString();
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      "UPDATE lots SET name=$1, category=$2, paddock_id=$3, head_count=$4, avg_weight_kg=$5, note=$6, updated_at=NOW() WHERE id=$7",
      [rec.name, rec.category, rec.paddockId, rec.headCount, rec.avgWeightKg, rec.note, id]
    );
  } else {
    await commitIfBlobs(handle);
  }
  return rec;
}

export async function deleteLot(context: Context | undefined, id: string) {
  const handle = await loadFarmDatabase(context);
  const idx = handle.db.lots.findIndex((l) => l.id === id);
  if (idx < 0) return false;
  handle.db.lots.splice(idx, 1);
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query("DELETE FROM lots WHERE id=$1", [id]);
  } else {
    await commitIfBlobs(handle);
  }
  return true;
}

export async function createAnimal(context: Context | undefined, input: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const tagCode = String(input.tagCode ?? "").trim();
  if (!tagCode) throw new Error("Brinco/identificação é obrigatório.");
  if (handle.db.animals.some((a) => a.tagCode.toLowerCase() === tagCode.toLowerCase())) {
    throw new Error(`Já existe animal com o brinco "${tagCode}".`);
  }

  const weight = Math.max(0, round2(Number(input.lastWeightKg) || 0));
  const nowIso = new Date().toISOString();
  const hasExplicitBirth = input.birthDate !== undefined;
  const hasAgeMonths =
    input.ageMonths !== undefined && input.ageMonths !== null && String(input.ageMonths).trim() !== "";
  const resolvedBirthDate = hasExplicitBirth
    ? toDateOnly(input.birthDate)
    : hasAgeMonths && Number.isFinite(Number(input.ageMonths))
      ? birthDateFromAgeMonths(Number(input.ageMonths))
      : null;

  const rec: AnimalRecord = {
    id: newId("ani"),
    tagCode,
    name: String(input.name ?? "").trim(),
    category: String(input.category ?? "").trim(),
    sex: String(input.sex ?? "").trim(),
    isPregnant: Boolean(input.isPregnant),
    lotId: input.lotId ? String(input.lotId) : null,
    paddockId: input.paddockId ? String(input.paddockId) : null,
    birthDate: resolvedBirthDate,
    lastWeightKg: weight,
    lastWeighedAt: weight > 0 ? nowIso : null,
    status: String(input.status ?? "ativo"),
    note: String(input.note ?? "").trim(),
    updatedAt: nowIso,
  };
  handle.db.animals.push(rec);

  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `INSERT INTO animals (id, tag_code, name, category, sex, is_pregnant, lot_id, paddock_id, birth_date, last_weight_kg, last_weighed_at, status, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [rec.id, rec.tagCode, rec.name, rec.category, rec.sex, rec.isPregnant, rec.lotId, rec.paddockId, rec.birthDate, rec.lastWeightKg, rec.lastWeighedAt, rec.status, rec.note]
    );
  }

  if (weight > 0) {
    const wRec: WeighingRecord = {
      id: newId("wei"),
      animalId: rec.id,
      lotId: rec.lotId,
      weightKg: weight,
      gmdKgDay: null,
      weighedAt: nowIso,
      source: String(input.source ?? "web"),
      note: "Peso inicial no cadastro",
    };
    handle.db.weighings.unshift(wRec);
    if (handle.backend === "postgres" && handle.pgPool) {
      await handle.pgPool.query(
        "INSERT INTO weighings (id, animal_id, lot_id, weight_kg, gmd_kg_day, weighed_at, source, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
        [wRec.id, wRec.animalId, wRec.lotId, wRec.weightKg, wRec.gmdKgDay, wRec.weighedAt, wRec.source, wRec.note]
      );
    }
  }

  await commitIfBlobs(handle);
  return rec;
}

export async function updateAnimal(context: Context | undefined, id: string, patch: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const rec = handle.db.animals.find((a) => a.id === id);
  if (!rec) return null;
  if (patch.tagCode !== undefined && String(patch.tagCode).trim()) rec.tagCode = String(patch.tagCode).trim();
  if (patch.name !== undefined) rec.name = String(patch.name ?? "").trim();
  if (patch.category !== undefined) rec.category = String(patch.category ?? "").trim();
  if (patch.sex !== undefined) rec.sex = String(patch.sex ?? "").trim();
  if (patch.isPregnant !== undefined) rec.isPregnant = Boolean(patch.isPregnant);
  if (patch.lotId !== undefined) rec.lotId = patch.lotId ? String(patch.lotId) : null;
  if (patch.paddockId !== undefined) rec.paddockId = patch.paddockId ? String(patch.paddockId) : null;
  if (patch.birthDate !== undefined) {
    rec.birthDate = toDateOnly(patch.birthDate);
  } else if (patch.ageMonths !== undefined) {
    const rawAge = patch.ageMonths;
    rec.birthDate =
      rawAge === null || String(rawAge).trim() === "" || !Number.isFinite(Number(rawAge))
        ? null
        : birthDateFromAgeMonths(Number(rawAge));
  }
  if (patch.status !== undefined) rec.status = String(patch.status ?? "ativo");
  if (patch.note !== undefined) rec.note = String(patch.note ?? "").trim();
  rec.updatedAt = new Date().toISOString();

  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `UPDATE animals SET tag_code=$1, name=$2, category=$3, sex=$4, is_pregnant=$5, lot_id=$6, paddock_id=$7,
       birth_date=$8, status=$9, note=$10, updated_at=NOW() WHERE id=$11`,
      [rec.tagCode, rec.name, rec.category, rec.sex, rec.isPregnant, rec.lotId, rec.paddockId, rec.birthDate, rec.status, rec.note, id]
    );
  } else {
    await commitIfBlobs(handle);
  }
  return rec;
}

export async function deleteAnimal(context: Context | undefined, id: string) {
  const handle = await loadFarmDatabase(context);
  const idx = handle.db.animals.findIndex((a) => a.id === id);
  if (idx < 0) return false;
  handle.db.animals.splice(idx, 1);
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query("DELETE FROM animals WHERE id=$1", [id]);
  } else {
    await commitIfBlobs(handle);
  }
  return true;
}

export async function recordWeighing(context: Context | undefined, payload: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const weightKg = round2(Number(payload.weightKg) || 0);
  if (weightKg <= 0) throw new Error("Peso inválido.");

  const animal = findAnimalByIdOrTag(handle.db.animals, payload.animalId as string, payload.animalTag as string);
  const lot = findLotByIdOrName(handle.db.lots, (payload.lotId as string) || animal?.lotId, payload.lotName as string);
  if (!animal && !lot) throw new Error("Informe o animal (brinco) ou lote para registrar a pesagem.");

  const weighedAt = payload.weighedAt ? toIsoString(payload.weighedAt) : new Date().toISOString();
  let gmdKgDay: number | null = null;

  if (animal) {
    const weighedMs = new Date(weighedAt).getTime();
    const prev = handle.db.weighings
      .filter((w) => w.animalId === animal.id && new Date(w.weighedAt).getTime() < weighedMs)
      .sort((a, b) => new Date(b.weighedAt).getTime() - new Date(a.weighedAt).getTime())[0];
    if (prev) {
      const diffDays = (weighedMs - new Date(prev.weighedAt).getTime()) / 86400000;
      if (diffDays >= 0.5) {
        gmdKgDay = round2((weightKg - prev.weightKg) / diffDays);
      }
    }
    animal.lastWeightKg = weightKg;
    animal.lastWeighedAt = weighedAt;
    animal.updatedAt = new Date().toISOString();
  } else if (lot) {
    const weighedMs = new Date(weighedAt).getTime();
    const prev = handle.db.weighings
      .filter((w) => !w.animalId && w.lotId === lot.id && new Date(w.weighedAt).getTime() < weighedMs)
      .sort((a, b) => new Date(b.weighedAt).getTime() - new Date(a.weighedAt).getTime())[0];
    if (prev) {
      const diffDays = (weighedMs - new Date(prev.weighedAt).getTime()) / 86400000;
      if (diffDays >= 0.5) {
        gmdKgDay = round2((weightKg - prev.weightKg) / diffDays);
      }
    }
    lot.avgWeightKg = weightKg;
    lot.updatedAt = new Date().toISOString();
  }

  const rec: WeighingRecord = {
    id: newId("wei"),
    animalId: animal?.id ?? null,
    lotId: lot?.id ?? null,
    weightKg,
    gmdKgDay,
    weighedAt,
    source: String(payload.source ?? "web"),
    note: String(payload.note ?? "").trim(),
  };
  handle.db.weighings.unshift(rec);

  if (handle.backend === "postgres" && handle.pgPool) {
    const client = await handle.pgPool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO weighings (id, animal_id, lot_id, weight_kg, gmd_kg_day, weighed_at, source, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
        [rec.id, rec.animalId, rec.lotId, rec.weightKg, rec.gmdKgDay, rec.weighedAt, rec.source, rec.note]
      );
      if (animal) {
        await client.query("UPDATE animals SET last_weight_kg=$1, last_weighed_at=$2, updated_at=NOW() WHERE id=$3", [weightKg, weighedAt, animal.id]);
      } else if (lot) {
        await client.query("UPDATE lots SET avg_weight_kg=$1, updated_at=NOW() WHERE id=$2", [weightKg, lot.id]);
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } else {
    await commitIfBlobs(handle);
  }

  return { ok: true, weighing: rec, animal: animal ?? null, lot: lot ?? null };
}

export async function movePaddock(context: Context | undefined, payload: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const toPad = findPaddockByIdOrName(
    handle.db.paddocks,
    payload.toPaddockId as string,
    (payload.toPaddockName ?? payload.paddockName) as string
  );
  if (!toPad) throw new Error("Piquete de destino não encontrado.");

  const lot = findLotByIdOrName(handle.db.lots, payload.lotId as string, payload.lotName as string);
  const animal = findAnimalByIdOrTag(handle.db.animals, payload.animalId as string, payload.animalTag as string);
  if (!lot && !animal) throw new Error("Informe o lote ou o animal para mover de piquete.");

  const nowIso = new Date().toISOString();
  const fromPaddockId = animal ? animal.paddockId : (lot?.paddockId ?? null);

  if (animal) {
    animal.paddockId = toPad.id;
    animal.updatedAt = nowIso;
  } else if (lot) {
    lot.paddockId = toPad.id;
    lot.updatedAt = nowIso;
    for (const a of handle.db.animals) {
      if (a.lotId === lot.id) {
        a.paddockId = toPad.id;
        a.updatedAt = nowIso;
      }
    }
  }

  const hist: PaddockMoveRecord = {
    id: newId("pmv"),
    lotId: lot?.id ?? animal?.lotId ?? null,
    animalId: animal?.id ?? null,
    fromPaddockId,
    toPaddockId: toPad.id,
    movedAt: nowIso,
    source: String(payload.source ?? "web"),
    note: String(payload.note ?? "").trim(),
  };
  handle.db.lotPaddockHistory.unshift(hist);

  if (handle.backend === "postgres" && handle.pgPool) {
    const client = await handle.pgPool.connect();
    try {
      await client.query("BEGIN");
      if (animal) {
        await client.query("UPDATE animals SET paddock_id=$1, updated_at=NOW() WHERE id=$2", [toPad.id, animal.id]);
      } else if (lot) {
        await client.query("UPDATE lots SET paddock_id=$1, updated_at=NOW() WHERE id=$2", [toPad.id, lot.id]);
        await client.query("UPDATE animals SET paddock_id=$1, updated_at=NOW() WHERE lot_id=$2", [toPad.id, lot.id]);
      }
      await client.query(
        "INSERT INTO lot_paddock_history (id, lot_id, animal_id, from_paddock_id, to_paddock_id, moved_at, source, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
        [hist.id, hist.lotId, hist.animalId, hist.fromPaddockId, hist.toPaddockId, hist.movedAt, hist.source, hist.note]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } else {
    await commitIfBlobs(handle);
  }

  return { ok: true, move: hist, toPaddock: toPad, lot: lot ?? null, animal: animal ?? null };
}

// =========================================================================
// Tratamentos, Doses Agendadas e Carencias
// =========================================================================

export async function listTreatments(context?: Context, status?: string) {
  const handle = await loadFarmDatabase(context);
  const animalMap = new Map(handle.db.animals.map((a) => [a.id, a]));
  const lotMap = new Map(handle.db.lots.map((l) => [l.id, l]));

  const filtered = handle.db.treatments
    .filter((t) => (!status || t.status === status))
    .map((t) => {
      const a = t.animalId ? animalMap.get(t.animalId) : undefined;
      const l = t.lotId ? lotMap.get(t.lotId) : (a?.lotId ? lotMap.get(a.lotId) : undefined);
      return {
        ...t,
        animalLabel: a ? `${a.tagCode}${a.name ? ` (${a.name})` : ""}` : "Geral/Lote",
        lotName: l?.name ?? "-",
        doses: handle.db.treatmentDoses.filter((d) => d.treatmentId === t.id),
      };
    });

  return {
    treatments: filtered,
    withdrawals: buildActiveWithdrawals(handle.db.treatments, handle.db.animals, handle.db.lots),
  };
}

export async function updateTreatment(context: Context | undefined, id: string, patch: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const tr = handle.db.treatments.find((t) => t.id === id);
  if (!tr) return null;

  if (patch.status && ["active", "completed", "cancelled"].includes(String(patch.status))) {
    tr.status = patch.status as TreatmentRecord["status"];
  }
  if (patch.note !== undefined) tr.note = String(patch.note ?? "").trim();
  if (patch.disease !== undefined && String(patch.disease).trim()) {
    tr.disease = String(patch.disease).trim();
  }

  let linkedAnimal: AnimalRecord | undefined;
  let linkedLot: LotRecord | undefined;
  let targetChanged = false;

  if (patch.animalId !== undefined || patch.animalTag !== undefined) {
    if (patch.animalId === null && !patch.animalTag) {
      tr.animalId = null;
      targetChanged = true;
    } else {
      linkedAnimal = findAnimalByIdOrTag(
        handle.db.animals,
        patch.animalId ? String(patch.animalId) : null,
        patch.animalTag ? String(patch.animalTag) : null
      );
      if (!linkedAnimal) {
        throw new Error(`Animal não encontrado: ${String(patch.animalTag || patch.animalId || "")}`);
      }
      tr.animalId = linkedAnimal.id;
      if (!patch.lotId && !patch.lotName && linkedAnimal.lotId) {
        tr.lotId = linkedAnimal.lotId;
      }
      targetChanged = true;
    }
  }

  if (patch.lotId !== undefined || patch.lotName !== undefined) {
    if (patch.lotId === null && !patch.lotName) {
      tr.lotId = null;
      targetChanged = true;
    } else {
      linkedLot = findLotByIdOrName(
        handle.db.lots,
        patch.lotId ? String(patch.lotId) : null,
        patch.lotName ? String(patch.lotName) : null
      );
      if (!linkedLot) {
        throw new Error(`Lote não encontrado: ${String(patch.lotName || patch.lotId || "")}`);
      }
      tr.lotId = linkedLot.id;
      targetChanged = true;
    }
  }

  if (targetChanged || (patch.disease !== undefined && String(patch.disease).trim())) {
    const padId = linkedAnimal?.paddockId ?? linkedLot?.paddockId ?? null;
    for (const mv of handle.db.movements) {
      if (mv.treatmentId !== tr.id) continue;
      if (targetChanged) {
        mv.animalId = tr.animalId;
        mv.lotId = tr.lotId;
        if (padId) mv.paddockId = padId;
      }
      if (patch.disease !== undefined && String(patch.disease).trim()) {
        mv.diseaseReason = tr.disease;
      }
    }
  }

  if (patch.clearPendingDoses) {
    handle.db.treatmentDoses = handle.db.treatmentDoses.filter(
      (d) => !(d.treatmentId === tr.id && d.status === "pending")
    );
    if (tr.status === "active") tr.status = "completed";
  }

  if (handle.backend === "postgres" && handle.pgPool) {
    if (patch.clearPendingDoses) {
      await handle.pgPool.query(
        `DELETE FROM treatment_doses WHERE treatment_id=$1 AND status='pending'`,
        [tr.id]
      );
    }
    await handle.pgPool.query(
      `UPDATE treatments SET animal_id=$1, lot_id=$2, disease=$3, status=$4, note=$5 WHERE id=$6`,
      [tr.animalId, tr.lotId, tr.disease, tr.status, tr.note, tr.id]
    );
    if (targetChanged || (patch.disease !== undefined && String(patch.disease).trim())) {
      await handle.pgPool.query(
        `UPDATE movements SET animal_id=$1, lot_id=$2, disease_reason=$3 WHERE treatment_id=$4`,
        [tr.animalId, tr.lotId, tr.disease, tr.id]
      );
    }
  } else {
    await commitIfBlobs(handle);
  }
  return tr;
}

export async function completeTreatmentDose(
  context: Context | undefined,
  doseId: string,
  opts: { source?: string; actor?: string } = {}
) {
  const handle = await loadFarmDatabase(context);
  const dose = handle.db.treatmentDoses.find((d) => d.id === doseId);
  if (!dose) return { ok: false, status: 404, error: "Dose não encontrada." };
  if (dose.status === "done") return { ok: false, status: 409, error: "Dose já registrada." };

  const tr = handle.db.treatments.find((t) => t.id === dose.treatmentId);
  const med = findMedByIdOrName(handle.db.medications, dose.medicationId, dose.medicationName);
  const nowIso = new Date().toISOString();
  let mv: MovementRecord | null = null;

  if (med) {
    const nextBalance = Math.max(0, round2(med.current - dose.doseMl));
    const itemCost = round2(dose.doseMl * (med.costPerMl || 0));
    med.current = nextBalance;
    med.updatedAt = nowIso;
    await persistMed(handle, med);

    mv = {
      id: newId("mov"),
      medicationId: med.id,
      medicationName: med.name,
      type: "OUT",
      deltaMl: -round2(dose.doseMl),
      balanceAfterMl: nextBalance,
      unitCostBrl: med.costPerMl || 0,
      totalCostBrl: itemCost,
      animalId: tr?.animalId ?? null,
      lotId: tr?.lotId ?? null,
      paddockId: null,
      treatmentId: tr?.id ?? null,
      diseaseReason: tr?.disease || "Dose de tratamento",
      source: opts.source || "web",
      actor: opts.actor || "web",
      note: "Baixa de dose agendada",
      reverted: false,
      revertedAt: null,
      occurredAt: nowIso,
    };
    handle.db.movements.unshift(mv);
    await persistMovement(handle, mv);

    if (tr) {
      tr.totalCostBrl = round2(tr.totalCostBrl + itemCost);
      const bula = findBulaForMed(med.bulaKey || med.name);
      const today = todayIsoDate();
      if (bula?.slaughterWithdrawalDays) {
        const nextSl = addDaysIsoDate(today, bula.slaughterWithdrawalDays);
        if (!tr.slaughterWithdrawalUntil || nextSl > tr.slaughterWithdrawalUntil) {
          tr.slaughterWithdrawalUntil = nextSl;
        }
      }
      if (bula?.milkWithdrawalDays) {
        const nextMk = addDaysIsoDate(today, bula.milkWithdrawalDays);
        if (!tr.milkWithdrawalUntil || nextMk > tr.milkWithdrawalUntil) {
          tr.milkWithdrawalUntil = nextMk;
        }
      }
    }
  }

  dose.status = "done";
  dose.administeredAt = nowIso;
  dose.movementId = mv?.id ?? null;
  await persistDose(handle, dose);

  if (tr) {
    const hasPending = handle.db.treatmentDoses.some((d) => d.treatmentId === tr.id && d.status === "pending");
    if (!hasPending) tr.status = "completed";
    await persistTreatment(handle, tr);
  }

  await commitIfBlobs(handle);
  return { ok: true, status: 200, dose, movement: mv, treatment: tr ?? null, med: med ?? null };
}

export async function listActiveWithdrawals(context?: Context) {
  const handle = await loadFarmDatabase(context);
  return { withdrawals: buildActiveWithdrawals(handle.db.treatments, handle.db.animals, handle.db.lots) };
}

// =========================================================================
// Calendario Sanitario
// =========================================================================

export async function listSanitaryEvents(context?: Context) {
  const handle = await loadFarmDatabase(context);
  const today = todayIsoDate();
  const lotMap = new Map(handle.db.lots.map((l) => [l.id, l]));
  const events = handle.db.sanitaryEvents
    .map((e) => ({
      ...computeSanitaryStatus(e, today),
      lotName: e.lotId ? lotMap.get(e.lotId)?.name || "-" : "Todo o rebanho",
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return { events };
}

export async function createSanitaryEvent(context: Context | undefined, input: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const title = String(input.title ?? "").trim();
  const dueDate = toDateOnly(input.dueDate);
  if (!title || !dueDate) throw new Error("Título e data prevista são obrigatórios.");

  const rec: SanitaryEventRecord = {
    id: newId("san"),
    title,
    eventType: (["vaccine", "deworming", "ectoparasite", "other"].includes(String(input.eventType))
      ? String(input.eventType)
      : "vaccine") as SanitaryEventRecord["eventType"],
    lotId: input.lotId ? String(input.lotId) : null,
    animalId: input.animalId ? String(input.animalId) : null,
    medicationId: input.medicationId ? String(input.medicationId) : null,
    dueDate,
    completedAt: null,
    recurrenceDays: Math.max(0, Math.round(Number(input.recurrenceDays) || 0)),
    status: "scheduled",
    costBrl: Math.max(0, round2(Number(input.costBrl) || 0)),
    note: String(input.note ?? "").trim(),
  };
  handle.db.sanitaryEvents.push(rec);

  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `INSERT INTO sanitary_events (id, title, event_type, lot_id, animal_id, medication_id, due_date, recurrence_days, status, cost_brl, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [rec.id, rec.title, rec.eventType, rec.lotId, rec.animalId, rec.medicationId, rec.dueDate, rec.recurrenceDays, rec.status, rec.costBrl, rec.note]
    );
  } else {
    await commitIfBlobs(handle);
  }
  return rec;
}

export async function updateSanitaryEvent(context: Context | undefined, id: string, patch: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const rec = handle.db.sanitaryEvents.find((e) => e.id === id);
  if (!rec) return null;

  const wasDone = rec.status === "done";
  if (patch.title !== undefined && String(patch.title).trim()) rec.title = String(patch.title).trim();
  if (patch.eventType !== undefined) rec.eventType = patch.eventType as SanitaryEventRecord["eventType"];
  if (patch.lotId !== undefined) rec.lotId = patch.lotId ? String(patch.lotId) : null;
  if (patch.dueDate !== undefined) rec.dueDate = toDateOnly(patch.dueDate) || rec.dueDate;
  if (patch.recurrenceDays !== undefined) rec.recurrenceDays = Math.max(0, Math.round(Number(patch.recurrenceDays) || 0));
  if (patch.costBrl !== undefined) rec.costBrl = Math.max(0, round2(Number(patch.costBrl) || 0));
  if (patch.note !== undefined) rec.note = String(patch.note ?? "").trim();
  if (patch.status !== undefined && ["scheduled", "done", "skipped"].includes(String(patch.status))) {
    rec.status = patch.status as SanitaryEventRecord["status"];
    if (rec.status === "done" && !rec.completedAt) rec.completedAt = new Date().toISOString();
  }

  let nextEvent: SanitaryEventRecord | null = null;
  if (!wasDone && rec.status === "done" && rec.recurrenceDays > 0) {
    nextEvent = {
      id: newId("san"),
      title: rec.title,
      eventType: rec.eventType,
      lotId: rec.lotId,
      animalId: rec.animalId,
      medicationId: rec.medicationId,
      dueDate: addDaysIsoDate(todayIsoDate(), rec.recurrenceDays),
      completedAt: null,
      recurrenceDays: rec.recurrenceDays,
      status: "scheduled",
      costBrl: 0,
      note: rec.note,
    };
    handle.db.sanitaryEvents.push(nextEvent);
  }

  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `UPDATE sanitary_events SET title=$1, event_type=$2, lot_id=$3, due_date=$4, completed_at=$5, recurrence_days=$6, status=$7, cost_brl=$8, note=$9 WHERE id=$10`,
      [rec.title, rec.eventType, rec.lotId, rec.dueDate, rec.completedAt, rec.recurrenceDays, rec.status, rec.costBrl, rec.note, id]
    );
    if (nextEvent) {
      await handle.pgPool.query(
        `INSERT INTO sanitary_events (id, title, event_type, lot_id, animal_id, medication_id, due_date, recurrence_days, status, cost_brl, note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [nextEvent.id, nextEvent.title, nextEvent.eventType, nextEvent.lotId, nextEvent.animalId, nextEvent.medicationId, nextEvent.dueDate, nextEvent.recurrenceDays, nextEvent.status, nextEvent.costBrl, nextEvent.note]
      );
    }
  } else {
    await commitIfBlobs(handle);
  }

  return { event: rec, nextScheduledEvent: nextEvent };
}

export async function deleteSanitaryEvent(context: Context | undefined, id: string) {
  const handle = await loadFarmDatabase(context);
  const idx = handle.db.sanitaryEvents.findIndex((e) => e.id === id);
  if (idx < 0) return false;
  handle.db.sanitaryEvents.splice(idx, 1);
  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query("DELETE FROM sanitary_events WHERE id=$1", [id]);
  } else {
    await commitIfBlobs(handle);
  }
  return true;
}

export async function getAgenda(context?: Context, daysAhead = 7) {
  const handle = await loadFarmDatabase(context);
  return buildAgendaSummary(handle.db, handle.backend, daysAhead);
}

export async function getFinanceReportData(context?: Context, month?: string) {
  const handle = await loadFarmDatabase(context);
  return {
    db: handle.db,
    report: buildFinanceReport(handle.db, { month }),
  };
}

// =========================================================================
// Formulas Personalizadas
// =========================================================================

function normalizeFormulaItems(rawItems: unknown, meds: MedRecord[]): CustomFormulaItem[] {
  if (!Array.isArray(rawItems)) return [];
  const out: CustomFormulaItem[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const doseMl = round2(Number(o.doseMl) || 0);
    if (doseMl <= 0) continue;
    const med = findMedByIdOrName(meds, o.medicationId as string, o.medicationName as string);
    const medicationId = med?.id || String(o.medicationId ?? "").trim();
    const medicationName = med?.name || String(o.medicationName ?? "").trim();
    if (!medicationId && !medicationName) continue;
    out.push({
      medicationId,
      medicationName,
      doseMl,
      via: o.via ? String(o.via).trim() : undefined,
      durationDays: o.durationDays ? Math.max(1, Math.round(Number(o.durationDays))) : undefined,
    });
  }
  return out;
}

export async function listCustomFormulas(context?: Context) {
  const handle = await loadFarmDatabase(context);
  return { formulas: handle.db.customFormulas || [] };
}

export async function createCustomFormula(context: Context | undefined, input: Record<string, unknown>) {
  const handle = await loadFarmDatabase(context);
  const name = String(input.name ?? "").trim();
  if (!name) throw new Error("Nome da fórmula personalizada é obrigatório.");
  const items = normalizeFormulaItems(input.items, handle.db.medications);
  if (items.length === 0) {
    throw new Error("Adicione pelo menos uma medicação com dose maior que zero.");
  }

  const nowIso = new Date().toISOString();
  const rec: CustomFormulaRecord = {
    id: newId("frm"),
    name,
    disease: String(input.disease ?? "").trim(),
    items,
    note: String(input.note ?? "").trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (!Array.isArray(handle.db.customFormulas)) handle.db.customFormulas = [];
  handle.db.customFormulas.unshift(rec);

  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `INSERT INTO custom_formulas (id, name, disease, items_json, note, created_at, updated_at)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7)`,
      [rec.id, rec.name, rec.disease, JSON.stringify(rec.items), rec.note, rec.createdAt, rec.updatedAt]
    );
  } else {
    await commitIfBlobs(handle);
  }
  return rec;
}

export async function updateCustomFormula(
  context: Context | undefined,
  id: string,
  patch: Record<string, unknown>
) {
  const handle = await loadFarmDatabase(context);
  if (!Array.isArray(handle.db.customFormulas)) handle.db.customFormulas = [];
  const rec = handle.db.customFormulas.find((f) => f.id === id);
  if (!rec) return null;

  if (patch.name !== undefined && String(patch.name).trim()) rec.name = String(patch.name).trim();
  if (patch.disease !== undefined) rec.disease = String(patch.disease ?? "").trim();
  if (patch.note !== undefined) rec.note = String(patch.note ?? "").trim();
  if (patch.items !== undefined) {
    const nextItems = normalizeFormulaItems(patch.items, handle.db.medications);
    if (nextItems.length === 0) throw new Error("A fórmula deve ter pelo menos uma medicação.");
    rec.items = nextItems;
  }
  rec.updatedAt = new Date().toISOString();

  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query(
      `UPDATE custom_formulas SET name=$1, disease=$2, items_json=$3::jsonb, note=$4, updated_at=NOW() WHERE id=$5`,
      [rec.name, rec.disease, JSON.stringify(rec.items), rec.note, id]
    );
  } else {
    await commitIfBlobs(handle);
  }
  return rec;
}

export async function deleteCustomFormula(context: Context | undefined, id: string) {
  const handle = await loadFarmDatabase(context);
  if (!Array.isArray(handle.db.customFormulas)) return false;
  const idx = handle.db.customFormulas.findIndex((f) => f.id === id);
  if (idx < 0) return false;
  handle.db.customFormulas.splice(idx, 1);

  if (handle.backend === "postgres" && handle.pgPool) {
    await handle.pgPool.query("DELETE FROM custom_formulas WHERE id=$1", [id]);
  } else {
    await commitIfBlobs(handle);
  }
  return true;
}
