// Schema SQL embutido como constante para funcionar no bundle esbuild das Netlify Functions
// (evita fs.readFile em runtime). Mantido em sincronia com db/migrations/001_init.sql.

export const INIT_SQL = `
CREATE TABLE IF NOT EXISTS medications (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  current_ml DOUBLE PRECISION NOT NULL DEFAULT 0,
  capacity_ml DOUBLE PRECISION NOT NULL DEFAULT 100,
  min_stock_ml DOUBLE PRECISION NOT NULL DEFAULT 20,
  lot_number TEXT NOT NULL DEFAULT '',
  expires_at DATE,
  bottle_price_brl DOUBLE PRECISION NOT NULL DEFAULT 0,
  cost_per_ml DOUBLE PRECISION NOT NULL DEFAULT 0,
  bula_key TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS paddocks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  area_ha DOUBLE PRECISION NOT NULL DEFAULT 0,
  capacity_heads INTEGER NOT NULL DEFAULT 0,
  forage_type TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lots (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  paddock_id TEXT REFERENCES paddocks(id) ON DELETE SET NULL,
  head_count INTEGER NOT NULL DEFAULT 0,
  avg_weight_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS animals (
  id TEXT PRIMARY KEY,
  tag_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  sex TEXT NOT NULL DEFAULT '',
  is_pregnant BOOLEAN NOT NULL DEFAULT FALSE,
  lot_id TEXT REFERENCES lots(id) ON DELETE SET NULL,
  paddock_id TEXT REFERENCES paddocks(id) ON DELETE SET NULL,
  birth_date DATE,
  last_weight_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
  last_weighed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'ativo',
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS weighings (
  id TEXT PRIMARY KEY,
  animal_id TEXT REFERENCES animals(id) ON DELETE CASCADE,
  lot_id TEXT REFERENCES lots(id) ON DELETE SET NULL,
  weight_kg DOUBLE PRECISION NOT NULL,
  gmd_kg_day DOUBLE PRECISION,
  weighed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'web',
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS lot_paddock_history (
  id TEXT PRIMARY KEY,
  lot_id TEXT REFERENCES lots(id) ON DELETE SET NULL,
  animal_id TEXT REFERENCES animals(id) ON DELETE SET NULL,
  from_paddock_id TEXT,
  to_paddock_id TEXT,
  moved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'web',
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS treatments (
  id TEXT PRIMARY KEY,
  animal_id TEXT REFERENCES animals(id) ON DELETE SET NULL,
  lot_id TEXT REFERENCES lots(id) ON DELETE SET NULL,
  disease TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expected_end_at TIMESTAMPTZ,
  slaughter_withdrawal_until DATE,
  milk_withdrawal_until DATE,
  total_cost_brl DOUBLE PRECISION NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'web',
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS treatment_doses (
  id TEXT PRIMARY KEY,
  treatment_id TEXT NOT NULL REFERENCES treatments(id) ON DELETE CASCADE,
  medication_id TEXT REFERENCES medications(id) ON DELETE SET NULL,
  medication_name TEXT NOT NULL DEFAULT '',
  dose_ml DOUBLE PRECISION NOT NULL,
  via TEXT NOT NULL DEFAULT '',
  scheduled_for TIMESTAMPTZ NOT NULL,
  administered_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending',
  movement_id TEXT
);

CREATE TABLE IF NOT EXISTS movements (
  id TEXT PRIMARY KEY,
  medication_id TEXT REFERENCES medications(id) ON DELETE SET NULL,
  medication_name TEXT NOT NULL,
  type TEXT NOT NULL,
  delta_ml DOUBLE PRECISION NOT NULL,
  balance_after_ml DOUBLE PRECISION NOT NULL,
  unit_cost_brl DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_cost_brl DOUBLE PRECISION NOT NULL DEFAULT 0,
  animal_id TEXT REFERENCES animals(id) ON DELETE SET NULL,
  lot_id TEXT REFERENCES lots(id) ON DELETE SET NULL,
  paddock_id TEXT REFERENCES paddocks(id) ON DELETE SET NULL,
  treatment_id TEXT REFERENCES treatments(id) ON DELETE SET NULL,
  disease_reason TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'web',
  actor TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  reverted BOOLEAN NOT NULL DEFAULT FALSE,
  reverted_at TIMESTAMPTZ,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sanitary_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'vaccine',
  lot_id TEXT REFERENCES lots(id) ON DELETE SET NULL,
  animal_id TEXT REFERENCES animals(id) ON DELETE SET NULL,
  medication_id TEXT REFERENCES medications(id) ON DELETE SET NULL,
  due_date DATE NOT NULL,
  completed_at TIMESTAMPTZ,
  recurrence_days INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'scheduled',
  cost_brl DOUBLE PRECISION NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS custom_formulas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  disease TEXT NOT NULL DEFAULT '',
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_movements_occurred_at ON movements (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_med_id ON movements (medication_id);
CREATE INDEX IF NOT EXISTS idx_movements_animal_id ON movements (animal_id);
CREATE INDEX IF NOT EXISTS idx_treatment_doses_status ON treatment_doses (status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_treatments_withdrawal ON treatments (slaughter_withdrawal_until, milk_withdrawal_until);
CREATE INDEX IF NOT EXISTS idx_sanitary_due ON sanitary_events (status, due_date);
CREATE INDEX IF NOT EXISTS idx_weighings_animal ON weighings (animal_id, weighed_at DESC);
CREATE INDEX IF NOT EXISTS idx_animals_lot ON animals (lot_id);
CREATE INDEX IF NOT EXISTS idx_animals_paddock ON animals (paddock_id);
`;
