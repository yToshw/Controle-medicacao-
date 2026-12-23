export interface MedRecord {
  id: string;
  name: string;
  current: number;
  capacity: number;
  minStockMl: number;
  lotNumber: string;
  expiresAt: string | null;
  bottlePriceBrl: number;
  costPerMl: number;
  bulaKey: string;
  note: string;
  active: boolean;
  updatedAt: string;
}

export interface PaddockRecord {
  id: string;
  name: string;
  areaHa: number;
  capacityHeads: number;
  forageType: string;
  note: string;
  createdAt: string;
}

export interface LotRecord {
  id: string;
  name: string;
  category: string;
  paddockId: string | null;
  headCount: number;
  avgWeightKg: number;
  note: string;
  updatedAt: string;
}

export interface AnimalRecord {
  id: string;
  tagCode: string;
  name: string;
  category: string;
  sex: string;
  isPregnant: boolean;
  lotId: string | null;
  paddockId: string | null;
  birthDate: string | null;
  lastWeightKg: number;
  lastWeighedAt: string | null;
  status: string;
  note: string;
  updatedAt: string;
}

export interface WeighingRecord {
  id: string;
  animalId: string | null;
  lotId: string | null;
  weightKg: number;
  gmdKgDay: number | null;
  weighedAt: string;
  source: string;
  note: string;
}

export interface PaddockMoveRecord {
  id: string;
  lotId: string | null;
  animalId: string | null;
  fromPaddockId: string | null;
  toPaddockId: string | null;
  movedAt: string;
  source: string;
  note: string;
}

export interface TreatmentRecord {
  id: string;
  animalId: string | null;
  lotId: string | null;
  disease: string;
  status: "active" | "completed" | "cancelled";
  startedAt: string;
  expectedEndAt: string | null;
  slaughterWithdrawalUntil: string | null;
  milkWithdrawalUntil: string | null;
  totalCostBrl: number;
  source: string;
  note: string;
}

export interface TreatmentDoseRecord {
  id: string;
  treatmentId: string;
  medicationId: string | null;
  medicationName: string;
  doseMl: number;
  via: string;
  scheduledFor: string;
  administeredAt: string | null;
  status: "pending" | "done" | "skipped";
  movementId: string | null;
}

export interface MovementRecord {
  id: string;
  medicationId: string | null;
  medicationName: string;
  type: "IN" | "OUT" | "DISCARD" | "ADJUST";
  deltaMl: number;
  balanceAfterMl: number;
  unitCostBrl: number;
  totalCostBrl: number;
  animalId: string | null;
  lotId: string | null;
  paddockId: string | null;
  treatmentId: string | null;
  diseaseReason: string;
  source: string;
  actor: string;
  note: string;
  reverted: boolean;
  revertedAt: string | null;
  occurredAt: string;
}

export interface SanitaryEventRecord {
  id: string;
  title: string;
  eventType: "vaccine" | "deworming" | "ectoparasite" | "other";
  lotId: string | null;
  animalId: string | null;
  medicationId: string | null;
  dueDate: string;
  completedAt: string | null;
  recurrenceDays: number;
  status: "scheduled" | "done" | "skipped" | "overdue";
  costBrl: number;
  note: string;
}

export interface CustomFormulaItem {
  medicationId: string;
  medicationName: string;
  doseMl: number;
  via?: string;
  durationDays?: number;
}

export interface CustomFormulaRecord {
  id: string;
  name: string;
  disease: string;
  items: CustomFormulaItem[];
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface FarmDatabase {
  schemaVersion: number;
  updatedAt: number;
  medications: MedRecord[];
  paddocks: PaddockRecord[];
  lots: LotRecord[];
  animals: AnimalRecord[];
  weighings: WeighingRecord[];
  lotPaddockHistory: PaddockMoveRecord[];
  treatments: TreatmentRecord[];
  treatmentDoses: TreatmentDoseRecord[];
  movements: MovementRecord[];
  sanitaryEvents: SanitaryEventRecord[];
  customFormulas: CustomFormulaRecord[];
}

export interface ApplyMedInputItem {
  medicationId?: string;
  medicationName?: string;
  doseMl: number;
  via?: string;
  durationDays?: number;
  intervalHours?: number;
}

export interface ApplyMedicationsPayload {
  items: ApplyMedInputItem[];
  animalId?: string | null;
  animalTag?: string | null;
  lotId?: string | null;
  lotName?: string | null;
  paddockId?: string | null;
  paddockName?: string | null;
  disease?: string;
  durationDays?: number;
  intervalHours?: number;
  createTreatment?: boolean;
  source?: string;
  actor?: string;
  note?: string;
}

export interface RestockPayload {
  medicationId?: string;
  medicationName?: string;
  addMl: number;
  bottlePriceBrl?: number;
  bottleVolumeMl?: number;
  lotNumber?: string;
  expiresAt?: string | null;
  minStockMl?: number;
  source?: string;
  actor?: string;
  note?: string;
}
