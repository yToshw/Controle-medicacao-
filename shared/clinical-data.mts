export interface InitialMed {
  id: string;
  name: string;
  current: number;
  capacity: number;
  minStockMl: number;
  bulaKey: string;
  note: string;
}

export interface WeightBand {
  maxKg: number;
  ml: number;
}

export interface BulaItem {
  key: string;
  match: string[];
  name: string;
  category: string;
  dose: string;
  ratePerKg?: number;
  minMl?: number;
  maxMl?: number;
  fixedMl?: number;
  weightBands?: WeightBand[];
  maxPerSiteMl?: number;
  rateMin?: number;
  rateMax?: number;
  via: string;
  freq: string;
  ativo: string;
  brilha: string;
  carencia: string;
  alerta: string;
  slaughterWithdrawalDays: number;
  milkWithdrawalDays: number;
  family: string;
  pregnantBlocked?: boolean;
  defaultDurationDays: number;
}

export interface FormulaItem {
  medMatch: string[];
  bulaKey?: string;
  label: string;
  text: string;
  schedule?: string;
  optional?: boolean;
}

export interface SanitaryPreset {
  title: string;
  eventType: "vaccine" | "deworming" | "ectoparasite" | "other";
  recurrenceDays: number;
  note: string;
}

export interface FormulaCombo {
  name: string;
  kind?: "treatment" | "preventive";
  items: FormulaItem[];
  alert?: string;
  sanitaryPresets?: SanitaryPreset[];
}

export interface FormulaProtocol {
  id: string;
  title: string;
  subtitle: string;
  combos: FormulaCombo[];
}

export interface StrategyCard {
  title: string;
  badge: string;
  badgeType: string;
  html: string;
}

export interface ClinicalAlert {
  severity: "critical" | "warning";
  code: string;
  title: string;
  message: string;
}

export interface DoseCalculation {
  recommendedMl: number | null;
  label: string;
  maxPerSiteMl: number;
  injectionSites: number;
  mode: "none" | "linear" | "scaled_range" | "band" | "fixed" | "range";
}

export const INITIAL_MEDS: InitialMed[] = [
  { id: "1",  name: "Hepavet",                current: 126, capacity: 200, minStockMl: 40,  bulaKey: "hepavet",       note: "3 frascos somados" },
  { id: "4",  name: "Tormicina 100",          current: 30,  capacity: 100, minStockMl: 20,  bulaKey: "tormicina_100", note: "" },
  { id: "5",  name: "Tormicina LA",           current: 15,  capacity: 100, minStockMl: 20,  bulaKey: "tormicina_la",  note: "" },
  { id: "6",  name: "Ferrodex",               current: 30,  capacity: 100, minStockMl: 20,  bulaKey: "ferrodex",      note: "" },
  { id: "7",  name: "Tribissem",              current: 5,   capacity: 100, minStockMl: 20,  bulaKey: "tribissen",     note: "" },
  { id: "8",  name: "Landilic",               current: 10,  capacity: 100, minStockMl: 20,  bulaKey: "landic",        note: "" },
  { id: "9",  name: "Corta Curso",            current: 35,  capacity: 100, minStockMl: 20,  bulaKey: "corta_curso",   note: "" },
  { id: "10", name: "Izoot B12",              current: 5,   capacity: 100, minStockMl: 20,  bulaKey: "izoot",         note: "" },
  { id: "11", name: "Catol",                  current: 20,  capacity: 100, minStockMl: 20,  bulaKey: "catol",         note: "" },
  { id: "12", name: "Perical B12",            current: 120, capacity: 200, minStockMl: 40,  bulaKey: "perical",       note: "" },
  { id: "13", name: "Pirosan",                current: 100, capacity: 200, minStockMl: 40,  bulaKey: "pirosan",       note: "Meio frasco de 200ml" },
  { id: "14", name: "Imizol",                 current: 3,   capacity: 100, minStockMl: 20,  bulaKey: "imizol",        note: "" },
  { id: "15", name: "Terramicina",            current: 100, capacity: 100, minStockMl: 20,  bulaKey: "terramicina",   note: "Cheia" },
  { id: "16", name: "Analget (Dipirona 50%)", current: 50,  capacity: 100, minStockMl: 20,  bulaKey: "analget",       note: "" },
  { id: "17", name: "Dexa (Calbos)",          current: 100, capacity: 100, minStockMl: 20,  bulaKey: "dexa",          note: "" },
  { id: "18", name: "Tormicina LA",           current: 50,  capacity: 100, minStockMl: 20,  bulaKey: "tormicina_la",  note: "Frasco 50 ml" },
  { id: "19", name: "LiverTon",               current: 200, capacity: 200, minStockMl: 40,  bulaKey: "liverton",      note: "" },
  { id: "20", name: "Floxiclin",              current: 500, capacity: 500, minStockMl: 100, bulaKey: "floxiclin",     note: "" }
];

export const BULAS: BulaItem[] = [
  {
    key: "analget",
    match: ["analget", "dipirona"],
    name: "Analget (Dipirona 50%)",
    category: "Anti-inflamatório e Analgésico",
    dose: "8 mL / 100 kg (0,8 mL / 10 kg)",
    ratePerKg: 0.08,
    via: "IM ou IV",
    freq: "Repetir a cada 8h se necessário",
    ativo: "Dipirona Sódica 50%",
    brilha: "Baixar febre alta (pneumonia, amarelão), tirar dor de casco/trauma e aliviar cólicas (diarreia, timpanismo/acidose). Seguro em vacas prenhes e não derruba a imunidade.",
    carencia: "2 dias abate / leite.",
    alerta: "",
    slaughterWithdrawalDays: 2,
    milkWithdrawalDays: 2,
    family: "analgesico",
    defaultDurationDays: 1
  },
  {
    key: "dexa",
    match: ["dexa", "dexametasona", "corticoide"],
    name: "Dexa Calbos",
    category: "Anti-inflamatório e Analgésico",
    dose: "2,5 a 10 mL / animal",
    ratePerKg: 0.02,
    minMl: 2.5,
    maxMl: 10,
    rateMin: 2.5,
    rateMax: 10,
    via: "IM profunda",
    freq: "Dose conforme gravidade",
    ativo: "Dexametasona 2 mg/mL (corticoide potente de ação rápida)",
    brilha: "Inchaços grandes, reações alérgicas, picadas de inseto/cobra, traumas pesados, mastite/pneumonia muito inflamadas (SEMPRE com antibiótico) e choque tóxico.",
    carencia: "7 dias abate / 3 dias leite (conferir rótulo).",
    alerta: "NUNCA aplicar em vaca prenhe (causa aborto). NUNCA aplicar sozinha em infecção sem antibiótico.",
    slaughterWithdrawalDays: 7,
    milkWithdrawalDays: 3,
    family: "corticoide",
    pregnantBlocked: true,
    defaultDurationDays: 1
  },
  {
    key: "tormicina_la",
    match: ["tormicina la", "oxitetraciclina la", "oxitetra la"],
    name: "Tormicina LA",
    category: "Antibióticos",
    dose: "1 mL / 10 kg (20 mg/kg)",
    ratePerKg: 0.1,
    via: "IM profunda",
    freq: "Dose única (cobre 3–5 dias); máx. 10 mL/ponto",
    ativo: "Oxitetraciclina Base 20% (Longa Ação) + Lidocaína 2%",
    brilha: "Indicação expressa em bula para Anaplasmose (com Pirosan na TPB/amarelão), além de podridão de casco, olho branco (ceratoconjuntivite), leptospirose e animais ariscos (1 dose cobre 3–5 dias). A lidocaína reduz a dor.",
    carencia: "30 dias abate · proibido em vacas de leite p/ consumo humano (bula oficial JA).",
    alerta: "Não aplicar junto com Perical B12 (cálcio inativa oxitetraciclina) nem na mesma seringa/ponto do Hepavet (ferro).",
    slaughterWithdrawalDays: 30,
    milkWithdrawalDays: 7,
    family: "oxitetraciclina",
    defaultDurationDays: 1
  },
  {
    key: "tormicina_100",
    match: ["tormicina 100"],
    name: "Tormicina 100",
    category: "Antibióticos",
    dose: "1 mL / 10 kg (10 mg/kg)",
    ratePerKg: 0.1,
    via: "IM profunda",
    freq: "A cada 24h por 3 dias; máx. 10 mL/ponto",
    ativo: "Oxitetraciclina 10% (ação diária)",
    brilha: "Atinge pico no sangue rápido, mas tem metade da concentração da LA e exige 3 dias seguidos de aplicação. Ideal usar logo para não oxidar após aberta.",
    carencia: "24 dias abate / 5 dias leite (conferir rótulo).",
    alerta: "Incompatível com cálcio (Perical B12) e não misturar com ferro (Hepavet).",
    slaughterWithdrawalDays: 24,
    milkWithdrawalDays: 5,
    family: "oxitetraciclina",
    defaultDurationDays: 3
  },
  {
    key: "terramicina",
    match: ["terramicina", "oxitetraciclina", "oxitetra"],
    name: "Terramicina (LA 20% / Comum 5%)",
    category: "Antibióticos",
    dose: "LA: 1 mL/10 kg · Comum: 0,6–1 mL/10 kg",
    ratePerKg: 0.1,
    via: "IM ou SC",
    freq: "LA: dose única (3–5d) · Comum: 24h por 3d",
    ativo: "Oxitetraciclina Zoetis",
    brilha: "Conferir no rótulo se é LA (20%) ou comum (5%). Se LA, tem mesma função da Tormicina LA (sem lidocaína, mas aceita via subcutânea para preservar cortes de carne).",
    carencia: "28 dias (LA) ou 30 dias (comum) abate / conferir leite no rótulo.",
    alerta: "Incompatível no mesmo horário/lado com Perical B12 (cálcio) e não misturar com ferro.",
    slaughterWithdrawalDays: 28,
    milkWithdrawalDays: 7,
    family: "oxitetraciclina",
    defaultDurationDays: 1
  },
  {
    key: "floxiclin",
    match: ["floxiclin", "enroflox", "enro"],
    name: "Floxiclin (Enrofloxacino 10%)",
    category: "Antibióticos",
    dose: "1 mL / 40 kg (2,5 mg/kg)",
    ratePerKg: 0.025,
    via: "IM ou SC",
    freq: "1x ao dia por 3–5 dias; máx. 10 mL/ponto",
    ativo: "Enrofloxacino 10% (fluoroquinolona bactericida)",
    brilha: "Excelente em pulmão (pneumonia), intestino (diarreia grave), úbere, útero, umbigo e feridas profundas. Volume baixo (10,8 mL p/ boi de 430 kg).",
    carencia: "28 dias abate / 5 dias leite (conferir rótulo).",
    alerta: "NÃO substitui Tormicina na TPB/amarelão na dose padrão (2,5 mg/kg não segura Anaplasma). Bula alerta para evitar uso concomitante com soluções contendo ferro (Hepavet/Ferrodex) ou cálcio. Completar 3–5 dias seguidos.",
    slaughterWithdrawalDays: 28,
    milkWithdrawalDays: 5,
    family: "fluoroquinolona",
    defaultDurationDays: 3
  },
  {
    key: "tribissen",
    match: ["tribiss", "sulfa", "sulfadiazina", "trimetoprim"],
    name: "Tribissen (Tribissem)",
    category: "Antibióticos",
    dose: "1 mL / 30 kg",
    ratePerKg: 1 / 30,
    via: "IM profunda",
    freq: "1x ao dia; agitar antes (NÃO fazer SC/IV)",
    ativo: "Sulfadiazina 40% + Trimetoprim 8%",
    brilha: "Diarreias, pneumonias, infecções de umbigo, podridão de casco e coccidiose/infecções urinárias.",
    carencia: "10 dias abate / 3 dias leite (conferir bula).",
    alerta: "NUNCA fazer SC/IV.",
    slaughterWithdrawalDays: 10,
    milkWithdrawalDays: 3,
    family: "sulfa",
    defaultDurationDays: 3
  },
  {
    key: "corta_curso",
    match: ["corta curso", "doxiciclina"],
    name: "Corta Curso",
    category: "Antibióticos",
    dose: "1 mL / 10 kg",
    ratePerKg: 0.1,
    via: "IM",
    freq: "Repetir em 24h (máx. 3 dias); máx. 10 mL/ponto",
    ativo: "Doxiciclina 4% + Cloridrato de Benzetimide",
    brilha: "1ª escolha para diarreia em bezerros recém-nascidos e jovens (E. coli). A benzetimide diminui a motilidade intestinal e segura o curso. Seguro para neonatos.",
    carencia: "17 dias abate / 4 dias leite.",
    alerta: "Na diarreia, associar hidratação oral (soro + eletrólitos).",
    slaughterWithdrawalDays: 17,
    milkWithdrawalDays: 4,
    family: "tetraciclina",
    defaultDurationDays: 2
  },
  {
    key: "landic",
    match: ["landic", "landilic", "gentamicina"],
    name: "Landic (Landilic)",
    category: "Antibióticos",
    dose: "1 mL/20 kg (antiga) ou 5,5 mL/50 kg (nova)",
    ratePerKg: 0.05,
    via: "IM (antiga aceita SC)",
    freq: "Conferir rótulo e carência",
    ativo: "Gentamicina 4% + Sulfato de Atropina 0,05%",
    brilha: "Diarreias bacterianas severas (Salmonella, E. coli) que não responderam ao Corta Curso. Atropina reduz cólica e secreção.",
    carencia: "357 dias abate na bula nova Vetnil (40 dias na antiga).",
    alerta: "PROIBIDO em vacas prenhes e perigoso em animal muito desidratado (lesa os rins).",
    slaughterWithdrawalDays: 357,
    milkWithdrawalDays: 10,
    family: "aminoglicosideo",
    pregnantBlocked: true,
    defaultDurationDays: 2
  },
  {
    key: "pirosan",
    match: ["pirosan", "diminazeno", "diaceturato"],
    name: "Pirosan",
    category: "Hemoparasiticidas (TPB)",
    dose: "1 mL / 20 kg (5 mL / 100 kg)",
    ratePerKg: 0.05,
    via: "IM",
    freq: "Dose única; dividir >10 mL (NUNCA IV)",
    ativo: "Diaceturato de Diminazeno 7% + Fenazona 8,75%",
    brilha: "Mata Babesia (e Trypanosoma) em ~30 min e já tem antitérmico/analgésico (Fenazona) para baixar a febre rápido.",
    carencia: "30 dias abate / 72 horas leite.",
    alerta: "ZERO ação contra Anaplasma: associar com Tormicina LA (não com Floxiclin 2,5 mg/kg). NUNCA juntar com Izoot B12/Imizol.",
    slaughterWithdrawalDays: 30,
    milkWithdrawalDays: 3,
    family: "diminazeno",
    defaultDurationDays: 1
  },
  {
    key: "izoot",
    match: ["izoot", "imidocarb"],
    name: "Izoot B12",
    category: "Hemoparasiticidas (TPB)",
    dose: "1 mL/100 kg (Babesia) · 2,5 mL/100 kg (mista/Anaplasma)",
    ratePerKg: 0.025,
    via: "SC (só SC)",
    freq: "Dose única (NUNCA IV); não repetir antes de 7d",
    ativo: "Dipropionato de Imidocarb 12% + Vitamina B12 (16,7 mg/100 mL)",
    brilha: "Referência da Embrapa sem diagnóstico diferencial: na dose de 1 mL/40 kg (2,5 mL/100 kg) SC mata Babesia E Anaplasma juntas, com B12 para fabricar sangue novo.",
    carencia: "28 dias abate · não indicado em vacas de leite p/ consumo humano (bula Agener).",
    alerta: "NUNCA fazer IV (risco de choque/morte). Pesar bem o animal (margem estreita). Evitar no fim da gestação. NUNCA juntar com Pirosan.",
    slaughterWithdrawalDays: 28,
    milkWithdrawalDays: 7,
    family: "imidocarb",
    defaultDurationDays: 1
  },
  {
    key: "imizol",
    match: ["imizol"],
    name: "Imizol",
    category: "Hemoparasiticidas (TPB)",
    dose: "1 mL/100 kg (Babesia) · 2,5 mL/100 kg (mista/Anaplasma)",
    ratePerKg: 0.025,
    via: "SC",
    freq: "Não repetir antes de 7 dias (NUNCA IV)",
    ativo: "Dipropionato de Imidocarb 12%",
    brilha: "Mesmo ativo do Izoot B12, porém sem Vitamina B12.",
    carencia: "241 dias abate (quase 8 meses!) · proibido em vacas de leite p/ consumo humano.",
    alerta: "Evitar em gado de engorda/terminação pela carência altíssima. NUNCA IV. NUNCA juntar com Pirosan.",
    slaughterWithdrawalDays: 241,
    milkWithdrawalDays: 14,
    family: "imidocarb",
    defaultDurationDays: 1
  },
  {
    key: "liverton",
    match: ["liverton", "antitoxico", "metionina"],
    name: "LiverTon",
    category: "Antitóxico e Tônicos",
    dose: "Bezerros: 5–25 mL · Adultos: 20–50 mL",
    ratePerKg: 0.1,
    minMl: 5,
    maxMl: 50,
    rateMin: 5,
    rateMax: 50,
    via: "IM ou IV lenta",
    freq: "1x/dia por 2–3 dias até melhora",
    ativo: "DL-Acetilmetionina 10%, Colina 6%, Inositol 1%, Vit. B2/B3/B6",
    brilha: "Antitóxico hepatoprotetor de verdade. Protege e regenera o fígado em intoxicações por plantas (Senecio), milho/ureia, excesso de remédios e icterícia do amarelão (usar desde o Dia 1).",
    carencia: "Conferir rótulo do frasco (bulas antigas: zero; lotes atualizados podem indicar 28d abate / 72h leite).",
    alerta: "",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "antitoxico",
    defaultDurationDays: 3
  },
  {
    key: "hepavet",
    match: ["hepavet"],
    name: "Hepavet",
    category: "Antitóxico e Tônicos",
    dose: "Bezerros: 5 mL · Adultos: 5–10 mL",
    weightBands: [
      { maxKg: 200, ml: 5 },
      { maxKg: 350, ml: 7.5 },
      { maxKg: 99999, ml: 10 }
    ],
    rateMin: 5,
    rateMax: 10,
    via: "IM ou SC",
    freq: "A cada 48h (Dia 2+ / recuperação)",
    ativo: "Vitamina B12 (4.000 mcg) + Citrato de Ferro Amoniacal (0,6 g) + Extrato Hepático",
    brilha: "Antianêmico e fortificante (ferro + B12), complementar ao LiverTon. Excelente a partir do Dia 2 / recuperação no amarelão para a medula fabricar hemácias novas.",
    carencia: "Zero abate / Zero leite (bula Biofarm).",
    alerta: "Contém ferro: aplicar em lado/horário separado de Oxitetraciclina (Tormicina) e evitar uso concomitante com Enrofloxacina (Floxiclin).",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "ferro_tonico",
    defaultDurationDays: 1
  },
  {
    key: "catol",
    match: ["catol", "butafosfan"],
    name: "Catol+ (Catol)",
    category: "Antitóxico e Tônicos",
    dose: "Bezerros: 5–12 mL · Adultos: 5–25 mL",
    ratePerKg: 0.05,
    minMl: 5,
    maxMl: 25,
    rateMin: 5,
    rateMax: 25,
    via: "IM, SC ou IV",
    freq: "Em casos agudos ou convalescença",
    ativo: "Butafosfan 10% (fósforo orgânico) + Vitamina B12 + Cobalto",
    brilha: "Turbo metabólico: devolve apetite e dá energia para levantar e pastar após doença pesada, parto difícil ou desmama.",
    carencia: "Zero.",
    alerta: "",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "tonico",
    defaultDurationDays: 1
  },
  {
    key: "perical",
    match: ["perical", "calcio"],
    name: "Perical B12",
    category: "Antitóxico e Tônicos",
    dose: "Jovens: 20 mL · Adultos: 20–50 mL/dia",
    ratePerKg: 0.1,
    minMl: 20,
    maxMl: 50,
    rateMin: 20,
    rateMax: 50,
    via: "IM ou SC",
    freq: "Repetir após 5 dias se necessário",
    ativo: "Cálcio coloidal + Vitamina D2 + Vitamina B12 + Morruato de sódio",
    brilha: "Reforço de cálcio/ósseo para vacas fracas pós-parto, hipocalcemia leve, fraqueza nas pernas e convalescença.",
    carencia: "Zero.",
    alerta: "Não aplicar no mesmo dia/horário de Oxitetraciclinas (Tormicina/Terramicina).",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "calcio",
    defaultDurationDays: 1
  },
  {
    key: "ferrodex",
    match: ["ferrodex", "ferro dextrano"],
    name: "Ferrodex",
    category: "Antitóxico e Tônicos",
    dose: "Bezerros em dieta láctea: 4 mL",
    fixedMl: 4,
    via: "IM (só IM)",
    freq: "Dose única",
    ativo: "Ferro dextrano 10% concentrado",
    brilha: "Prevenção e tratamento de anemia ferropriva exclusivamente em bezerros novos que mamam só leite. Para adulto anêmico por carrapato, preferir Hepavet + Catol+.",
    carencia: "Zero.",
    alerta: "Só intramuscular. Contém ferro (evitar junto com Floxiclin/Tormicina no mesmo ponto).",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "ferro_tonico",
    defaultDurationDays: 1
  }
];

export const FORMULAS: FormulaProtocol[] = [
  {
    id: "tpb",
    title: "1. Tristeza Parasitária Bovina (TPB / Amarelão) — Tratamento",
    subtitle: "Babesia + Anaplasma · carrapato e mosca-dos-estábulos (atualizado por bula)",
    combos: [
      {
        name: "Opção A — Combo Clássico (Pirosan + Tormicina LA) · Recomendado",
        kind: "treatment",
        items: [
          {
            medMatch: ["pirosan"],
            bulaKey: "pirosan",
            label: "Pirosan (Dia 1 · mata Babesia + baixa febre)",
            text: "1 mL / 20 kg (5 mL/100 kg) · IM (preferir tábua do pescoço), dose única (dividir >10 mL; nunca IV)",
            schedule: "IM (tábua do pescoço), dose única · dividir >10 mL · NUNCA IV"
          },
          {
            medMatch: ["tormicina la", "terramicina"],
            bulaKey: "tormicina_la",
            label: "Tormicina LA (Dia 1 · mata Anaplasma por 3–5 dias)",
            text: "1 mL / 10 kg (20 mg/kg) · IM profunda (tábua do pescoço, lado oposto), dose única (dividir >10 mL)",
            schedule: "IM profunda (pescoço, lado oposto), dose única (3–5d) · dividir >10 mL"
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (Dia 1 a 3 · protege fígado da icterícia)",
            text: "Bezerros: 5–25 mL · Adultos: 20–50 mL · IM ou IV lenta, 1x/dia por 2–3 dias",
            schedule: "IM ou IV lenta · 1x/dia por 2–3 dias (desde o Dia 1)"
          },
          {
            medMatch: ["hepavet"],
            bulaKey: "hepavet",
            label: "Hepavet (Dia 2+ / recuperação · ferro e B12 p/ sangue novo)",
            text: "Bezerros: 5 mL · Adultos: 5–10 mL · IM ou SC, a cada 48h (2–3 doses; separado da Tormicina)",
            schedule: "IM ou SC · Dia 2+, a cada 48h (2–3 doses) · lado/horário separado"
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (opcional se muito fraco / sem comer)",
            text: "Bezerros: 5–12 mL · Adultos: 5–25 mL · IM ou SC para levantar e pastar",
            schedule: "IM ou SC · opcional se prostrado/sem apetite",
            optional: true
          }
        ],
        alert: "NÃO substituir Tormicina LA por Floxiclin (1 mL/40 kg = 2,5 mg/kg não segura Anaplasma e interage com o ferro do Hepavet). NÃO aplicar Perical B12 (cálcio) no mesmo dia da Tormicina. Sem melhora em 24–48h: sombra, repouso absoluto (não tocar/correr) e chamar veterinário."
      },
      {
        name: "Opção B — Dose Única (Izoot B12 · Imidocarb 12% + B12)",
        kind: "treatment",
        items: [
          {
            medMatch: ["izoot"],
            bulaKey: "izoot",
            label: "Izoot B12 (Dia 1 · mata Babesia + Anaplasma em 1 agulhada)",
            text: "1 mL / 40 kg (2,5 mL/100 kg) · EXCLUSIVAMENTE Subcutâneo (SC) no pescoço, dose única (pesar bem)",
            schedule: "EXCLUSIVO SC (pescoço), dose única · NUNCA IM/IV · pesar com precisão"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (só se febre > 39,5–40 °C no termômetro)",
            text: "8 mL / 100 kg · IM (conferir febre no termômetro retal; repetir a cada 8h se persistir)",
            schedule: "IM · só se febre confirmada no termômetro (> 39,5–40 °C)",
            optional: true
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (Dia 1 a 3 · protege fígado da icterícia)",
            text: "Bezerros: 5–25 mL · Adultos: 20–50 mL · IM ou IV lenta, 1x/dia por 2–3 dias",
            schedule: "IM ou IV lenta · 1x/dia por 2–3 dias"
          },
          {
            medMatch: ["hepavet"],
            bulaKey: "hepavet",
            label: "Hepavet (Dia 2+ / recuperação · ferro e B12)",
            text: "Bezerros: 5 mL · Adultos: 5–10 mL · IM ou SC, a cada 48h",
            schedule: "IM ou SC · Dia 2+, a cada 48h (2–3 doses)"
          }
        ],
        alert: "NUNCA aplique Pirosan junto com Izoot B12 ou Imizol (duplica toxicidade). NUNCA aplicar IV. Não indicado em vacas de leite p/ consumo humano (abate Izoot B12: 28d; Imizol: 241d)."
      }
    ]
  },
  {
    id: "tpb_prevencao",
    title: "2. Prevenção contra Amarelão (TPB) & Vacinação — Santa Catarina",
    subtitle: "Diretrizes EPAGRI / UDESC-CAV / Embrapa · vacinas reais disponíveis em SC e manejo de vetores",
    combos: [
      {
        name: "Calendário Preventivo de TPB em SC (sem vacina comercial de prateleira no Brasil)",
        kind: "preventive",
        items: [
          {
            medMatch: [],
            label: "1. Bezerros 0 a 9 meses (\"vacina natural\")",
            text: "Garantir colostro bom nas primeiras 6h e NÃO zerar 100% o carrapato nos bezerros. Carga baixa nessa fase gera imunidade natural duradoura; banhar até limpar tudo cria adulto vulnerável no verão."
          },
          {
            medMatch: [],
            label: "2. Controle estratégico de carrapato (Primavera: out/nov)",
            text: "Começar os banhos na primavera para quebrar a 1ª geração antes de explodir em dez–março. Fazer biocarrapaticidograma (EPAGRI/UDESC) para não usar princípio ativo com resistência."
          },
          {
            medMatch: [],
            label: "3. Cortar Anaplasma mecânico (Verão)",
            text: "Controlar mosca-dos-estábulos e mutuca (limpar sobras úmidas de silagem, palha e esterco) e TROCAR AGULHA entre animais em vacinas e manejos — agulha compartilhada espalha Anaplasma no lote inteiro."
          },
          {
            medMatch: [],
            label: "4. Gado comprado / desmama com surto recorrente",
            text: "Alinhar com o médico-veterinário protocolo de quimioprofilaxia monitorada (imidocarb ou oxitetraciclina LA) na aclimatação. Não fazer subdoses contínuas por conta própria."
          }
        ],
        alert: "Não existe vacina comercial industrial registrada no MAPA vendida em agropecuárias no Brasil contra TPB (Babesia + Anaplasma). Em SC, o inverno frio gera instabilidade enzoótica — por isso o manejo de bezerros + carrapato na primavera é a proteção principal.",
        sanitaryPresets: [
          {
            title: "Controle Estratégico Carrapato (Primavera — 1ª Geração)",
            eventType: "ectoparasite",
            recurrenceDays: 21,
            note: "Protocolo SC (EPAGRI/UDESC): iniciar out/nov com princípio ativo validado em biocarrapaticidograma; não zerar 100% em bezerros 0–9m."
          }
        ]
      },
      {
        name: "Vacinas Comerciais em SC para os OUTROS \"Amarelões\" (Diferenciais)",
        kind: "preventive",
        items: [
          {
            medMatch: [],
            label: "Vacina contra Leptospirose (polivalente)",
            text: "2 doses iniciais (intervalo 21–30 dias) + reforço a cada 6–12 meses. Causa icterícia aguda, febre e urina escura; muito favorecida por chuva e umidade em SC."
          },
          {
            medMatch: [],
            label: "Vacina Clostridial 10–11 cepas (com Clostridium haemolyticum)",
            text: "Primovacinação 2 doses (30 dias) + reforço anual (ou semestral em área de desafio). Protege contra Hemoglobinúria Bacilar, ligada a Fasciola hepatica em pastos úmidos/baixadas de SC."
          },
          {
            medMatch: [],
            label: "Alerta de diagnóstico diferencial (se não responder em 24–48h)",
            text: "Chamar veterinário para checar hematócrito (anemia crítica pode exigir transfusão) e descartar Leptospirose, intoxicação por Senecio (maria-mole) ou Fasciolose."
          }
        ],
        sanitaryPresets: [
          {
            title: "Vacina Leptospirose (Polivalente)",
            eventType: "vaccine",
            recurrenceDays: 180,
            note: "Primovacinação: 2 doses com 21–30 dias. Reforço semestral/anual contra sorovares ictéricos (Pomona, Icterohaemorrhagiae, Hardjo)."
          },
          {
            title: "Vacina Clostridial 10–11 Cepas (c/ C. haemolyticum)",
            eventType: "vaccine",
            recurrenceDays: 365,
            note: "Previne Hemoglobinúria Bacilar (amarelão/urina escura associada a Fasciola em baixadas úmidas de SC)."
          }
        ]
      },
      {
        name: "Regras Sanitárias Específicas de Santa Catarina (CIDASC / EPAGRI)",
        kind: "preventive",
        items: [
          {
            medMatch: [],
            label: "Febre Aftosa — PROIBIDO vacinar em SC",
            text: "Santa Catarina é zona livre de Febre Aftosa SEM vacinação. Não comprar nem aplicar vacina; manter a declaração cadastral do rebanho em dia na CIDASC para liberar GTA."
          },
          {
            medMatch: [],
            label: "Brucelose — B19 PROIBIDA em SC (só RB51 se exigido)",
            text: "A vacina tradicional B19 é proibida em SC. Só se utiliza a cepa RB51 em situações/propriedades determinadas pela CIDASC (foco ou critério oficial)."
          },
          {
            medMatch: [],
            label: "Raiva dos Herbívoros (áreas com morcego / portaria CIDASC)",
            text: "Em propriedades de SC com histórico de morcego hematófago ou foco regional da CIDASC: vacinar a partir de 3–4 meses, reforço em 30 dias e reforço anual."
          }
        ],
        alert: "Não copie calendários prontos de outros estados (MG/GO/MT): em SC a Aftosa e a Brucelose B19 são proibidas pela CIDASC.",
        sanitaryPresets: [
          {
            title: "Vacina Raiva dos Herbívoros (se área de risco CIDASC)",
            eventType: "vaccine",
            recurrenceDays: 365,
            note: "Protocolo SC (CIDASC): aplicar se houver ataque de morcego hematófago ou exigência regional (primovacinação 2 doses c/ 30 dias, depois anual)."
          }
        ]
      }
    ]
  },
  {
    id: "pneumonia",
    title: "3. Pneumonia / Doença Respiratória",
    subtitle: "Tosse, secreção no focinho, respiração ofegante, febre e orelha caída",
    combos: [
      {
        name: "Fórmula Principal",
        kind: "treatment",
        items: [
          {
            medMatch: ["floxiclin"],
            bulaKey: "floxiclin",
            label: "Floxiclin (1ª escolha para pulmão)",
            text: "1 mL / 40 kg · IM ou SC, 1x/dia por 3 a 5 dias (dividir >10 mL)",
            schedule: "IM ou SC · 1x/dia por 3–5 dias · dividir >10 mL"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (se febre alta ou vaca prenhe)",
            text: "8 mL / 100 kg · IM, a cada 8–12h enquanto houver febre",
            schedule: "IM · a cada 8–12h se febre alta (seguro p/ prenhes)"
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "OU Dexa Calbos (APENAS não-prenhes com falta de ar/edema)",
            text: "2,5 a 10 mL / animal · IM profunda, dose única no 1º dia",
            schedule: "IM profunda · dose única 1º dia (PROIBIDO em prenhes)",
            optional: true
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (energia e apetite)",
            text: "Bezerros: 5–12 mL · Adultos: 5–25 mL · IM/SC",
            schedule: "IM ou SC · suporte energético e apetite"
          }
        ]
      }
    ]
  },
  {
    id: "diarreia",
    title: "4. Diarreia / Curso em Bezerros e Recria",
    subtitle: "Fezes líquidas, fétidas ou com sangue, barriga encovada e desidratação",
    combos: [
      {
        name: "1ª Linha — Bezerro 40 a 120 kg (sem febre muito alta)",
        kind: "treatment",
        items: [
          {
            medMatch: ["corta curso"],
            bulaKey: "corta_curso",
            label: "Corta Curso (antibiótico + segura o intestino)",
            text: "1 mL / 10 kg · IM, repetir em 24h (máx. 3 dias; dividir >10 mL)",
            schedule: "IM · repetir em 24h (máx. 3 dias) · dividir >10 mL"
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (toxinas bacterianas)",
            text: "5 a 25 mL (bezerro) · IM",
            schedule: "IM · suporte antitóxico"
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (energia e apetite)",
            text: "5 a 12 mL · IM/SC",
            schedule: "IM ou SC · energia celular"
          }
        ]
      },
      {
        name: "2ª Linha — Diarreia grave (febre, sangue ou prostração)",
        kind: "treatment",
        items: [
          {
            medMatch: ["floxiclin"],
            bulaKey: "floxiclin",
            label: "Floxiclin (bactericida forte)",
            text: "1 mL / 40 kg · IM, 1x/dia por 3 a 5 dias",
            schedule: "IM · 1x/dia por 3–5 dias"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (tira cólica e febre)",
            text: "8 mL / 100 kg · IM",
            schedule: "IM · cólica e febre"
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (antitóxico)",
            text: "5 a 25 mL (bezerro) · IM",
            schedule: "IM · proteção hepática"
          }
        ],
        alert: "O que mata o bezerro é a desidratação: soro hidratante oral (água + eletrólitos) é essencial."
      }
    ]
  },
  {
    id: "casco",
    title: "5. Podridão de Casco / Frieira / Broca",
    subtitle: "Mancando forte, inchaço entre as unhas, mau cheiro em piquetes úmidos",
    combos: [
      {
        name: "Protocolo Casco",
        kind: "treatment",
        items: [
          {
            medMatch: ["tormicina la", "terramicina"],
            bulaKey: "tormicina_la",
            label: "Tormicina LA ou Terramicina LA",
            text: "1 mL / 10 kg · IM profunda, dose única (repetir 72h se grave; máx. 10 mL/ponto)",
            schedule: "IM profunda · dose única (repetir 72h se grave)"
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "Dexa Calbos (não-prenhe e pé muito inchado)",
            text: "2,5 a 10 mL / animal · IM profunda, dose única",
            schedule: "IM profunda · dose única (PROIBIDO em prenhes)",
            optional: true
          }
        ],
        alert: "Lavar entre os cascos, aplicar antisséptico e manter em local seco por 2–3 dias."
      }
    ]
  },
  {
    id: "umbigo",
    title: "6. Inflamação de Umbigo, Abscessos ou Feridas Infectadas",
    subtitle: "Onfaloflebite em bezerros ou feridas/abscessos com secreção",
    combos: [
      {
        name: "Protocolo Infecção Localizada",
        kind: "treatment",
        items: [
          {
            medMatch: ["floxiclin"],
            bulaKey: "floxiclin",
            label: "Floxiclin",
            text: "1 mL / 40 kg · IM, 1x/dia por 3–5 dias",
            schedule: "IM · 1x/dia por 3–5 dias"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (se dor ou febre)",
            text: "8 mL / 100 kg · IM",
            schedule: "IM · se dor ou febre",
            optional: true
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "Dexa Calbos (inchaço grande, não-prenhes)",
            text: "2,5 a 10 mL / animal · IM profunda, dose única",
            schedule: "IM profunda · dose única (PROIBIDO em prenhes)",
            optional: true
          }
        ],
        alert: "No umbigo: drenar ponto maduro e lavar internamente com iodo 2% a 5%."
      }
    ]
  },
  {
    id: "intoxicacao",
    title: "7. Intoxicação Alimentar, Plantas Tóxicas ou Acidose",
    subtitle: "Maria-mole (Senecio), samambaia, mio-mio ou excesso de milho/ureia",
    combos: [
      {
        name: "Suporte Hepático e Choque",
        kind: "treatment",
        items: [
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (carro-chefe absoluto)",
            text: "Bezerros: 5–25 mL · Adultos: 20–50 mL · IM ou IV lenta, 1x/dia por 3–5 dias",
            schedule: "IM ou IV lenta · 1x/dia por 3–5 dias"
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (energia celular e rúmen)",
            text: "Bezerros: 5–12 mL · Adultos: 5–25 mL · IM/SC/IV",
            schedule: "IM, SC ou IV · energia celular"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (cólica abdominal)",
            text: "8 mL / 100 kg · IM",
            schedule: "IM · se cólica abdominal",
            optional: true
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "Dexa Calbos (choque grave, não-prenhe)",
            text: "2,5 a 10 mL / animal · IM profunda, dose única",
            schedule: "IM profunda · choque grave (PROIBIDO em prenhes)",
            optional: true
          }
        ],
        alert: "Não confundir intoxicação com timpanismo espumoso (empanzinamento/barriga estufada): para gases usar antitimpanismo oral à base de simeticona (ex.: Timpanol Calbos ou Blo-Trol); para intoxicação hepática, o carro-chefe é LiverTon."
      }
    ]
  },
  {
    id: "olho",
    title: "8. Ceratoconjuntivite Infecciosa (\"Olho Branco\" / Pinkeye)",
    subtitle: "Lacrimejamento intenso, olho fechado e mancha esbranquiçada na córnea",
    combos: [
      {
        name: "Protocolo Ocular",
        kind: "treatment",
        items: [
          {
            medMatch: ["tormicina la", "terramicina"],
            bulaKey: "tormicina_la",
            label: "Tormicina LA ou Terramicina LA",
            text: "1 mL / 10 kg · IM profunda, dose única",
            schedule: "IM profunda · dose única (cobre 3–5 dias)"
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "Dexa Calbos (inflamação severa, não-prenhe)",
            text: "2,5 a 10 mL / animal · IM profunda, dose única",
            schedule: "IM profunda · dose única (PROIBIDO em prenhes)",
            optional: true
          }
        ]
      }
    ]
  },
  {
    id: "caido",
    title: "9. Animal Caído / Fraqueza Pós-Parto / Recuperação",
    subtitle: "Suporte tônico completo após doença pesada ou parto difícil",
    combos: [
      {
        name: "Fórmula Tônica Completa",
        kind: "treatment",
        items: [
          {
            medMatch: ["perical"],
            bulaKey: "perical",
            label: "Perical B12 (cálcio + D2 + B12)",
            text: "Jovens: 20 mL · Adultos: 20–50 mL · IM ou SC",
            schedule: "IM ou SC · repetir após 5 dias se necessário"
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (fósforo orgânico + B12)",
            text: "Bezerros: 5–12 mL · Adultos: 5–25 mL · IM/SC",
            schedule: "IM ou SC · energia e apetite"
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (suporte hepático)",
            text: "Bezerros: 5–25 mL · Adultos: 20–50 mL · IM",
            schedule: "IM ou IV lenta · proteção hepática"
          },
          {
            medMatch: ["hepavet"],
            bulaKey: "hepavet",
            label: "Hepavet (ferro + B12)",
            text: "Bezerros: 5 mL · Adultos: 5–10 mL · IM/SC",
            schedule: "IM ou SC · antianêmico"
          }
        ],
        alert: "Não aplicar Perical B12 no mesmo dia/horário de Oxitetraciclinas (Tormicina/Terramicina)."
      }
    ]
  }
];

export const ESTRATEGIAS: StrategyCard[] = [
  {
    title: "1. Amarelão (TPB): Por que NÃO trocar Tormicina por Floxiclin",
    badge: "Crítico",
    badgeType: "low",
    html: "<ul><li><strong>Pirosan</strong> só mata <em>Babesia</em> (zero ação em <em>Anaplasma</em>).</li><li><strong>Floxiclin 10%</strong> na dose padrão de bula (<code>1 mL/40 kg = 2,5 mg/kg</code>) <strong>não segura Anaplasma</strong> (diferente do <em>Kinetomax</em> que usa <code>7,5 mg/kg</code> em bula) e a própria bula alerta para evitar uso concomitante com soluções contendo <strong>ferro</strong> (<em>Hepavet</em>).</li><li><strong>Use no amarelão (marcas da sua farmácia em SC):</strong> <strong>Pirosan + Tormicina LA</strong> (<code>1 mL/10 kg</code>) <em>OU</em> <strong>Izoot B12</strong> sozinho <strong>EXCLUSIVAMENTE SC</strong> no pescoço (<code>1 mL/40 kg</code>, nunca IM/IV e nunca junto com Pirosan) + <strong>LiverTon</strong> desde o Dia 1 e <strong>Hepavet</strong> em local/horário separado (Dia 2+).</li></ul>"
  },
  {
    title: "2. Família das Tetraciclinas (4 remédios semelhantes)",
    badge: "Economia",
    badgeType: "ok",
    html: "<p><strong>Tormicina 100 + Tormicina LA + Terramicina + Corta Curso</strong> são todos da família das tetraciclinas. Não precisa comprar mais oxitetraciclina por um bom tempo.</p><p><strong>Prioridade:</strong> use primeiro a <strong>Tormicina 100</strong> (oxida/vence mais rápido após aberta) e guarde a <strong>Tormicina LA / Terramicina LA</strong> para casos de dose única (como anaplasmose).</p>"
  },
  {
    title: "3. Reposição inteligente dos frascos no vermelho",
    badge: "Compras",
    badgeType: "warn",
    html: "<ul><li><strong>Izoot B12 vs Imizol:</strong> ao repor, compre <strong>Izoot B12</strong> (28 dias de carência de abate contra 241 dias do Imizol; ambos não indicados p/ vacas de leite em produção).</li><li><strong>Catol+:</strong> vale muito repor frasco de 100 mL ou 250 mL, pois entra em quase toda recuperação.</li><li><strong>Tribissen:</strong> opcional repor se quiser sulfa coringa; <strong>Floxiclin</strong> e <strong>Corta Curso</strong> já cobrem a maioria dos quadros bacterianos gerais.</li><li><strong>Landic:</strong> sem pressa de repor pela carência altíssima (357 dias na bula nova).</li></ul>"
  },
  {
    title: "4. Lacunas na prateleira — Equivalentes fáceis de achar em SC",
    badge: "Lacunas SC",
    badgeType: "low",
    html: "<ul><li><strong>Anti-inflamatório NÃO-corticoide (AINE, seguro em prenhes):</strong> <em>Maxicam 2%</em> (Ourofino · Meloxicam) ou <em>Banamine</em> (MSD) / <em>Desflan</em> (Ourofino · Flunixin, só gado de corte). Substituem <em>Flanaliv Duo / Flunixin Chemitec</em>.</li><li><strong>Penicilina + Estreptomicina (Leptospirose e infecções agudas):</strong> <em>Penfort PPU</em> (Ourofino), <em>Pencivet Plus PPU</em> (MSD), <em>Agrovet Plus</em> (Elanco) ou <em>Pentabiótico</em> (Zoetis).</li><li><strong>Hidratação + Timpanismo:</strong> <em>Ringer com Lactato 500 mL</em> + hidratante oral com eletrólitos (<em>Glutellac / Biohidran / Hidravet</em>) + antitimpanismo oral (<em>Timpanol Calbos / Blo-Trol</em> — substitui <em>Ruminol</em>). Se tiver vacas parindo, adicionar 1 frasco de cálcio IV 500 mL (<em>Calphon / Cálcio Calbos</em>).</li><li><strong>Ceftiofur (opcional só p/ pós-parto/útero/leite):</strong> <em>Lactofur</em> (Ourofino · carência zero abate / 0–31 h leite) ou <em>Excede</em> (Zoetis) — substituem <em>Resfur CCFA</em>.</li></ul>"
  },
  {
    title: "5. Conferência rápida do estoque",
    badge: "Dica",
    badgeType: "",
    html: "<ul><li><strong>LiverTon:</strong> confira o rótulo do lote atual quanto à carência e se são dois frascos de 100 mL ou um de 100 mL.</li><li><strong>Analget:</strong> frasco de 50 mL — se preferir a barra em 100%, edite a escala total para <code>50 ml</code>.</li></ul>"
  }
];

export function normalizeText(str: string): string {
  return String(str ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function findBulaForMed(nameOrKey: string): BulaItem | undefined {
  const norm = normalizeText(nameOrKey);
  if (!norm) return undefined;
  const byKey = BULAS.find((b) => b.key === norm);
  if (byKey) return byKey;
  // Prefere match mais especifico (ex: "tormicina la" antes de "tormicina")
  const ordered = [...BULAS].sort((a, b) => {
    const maxA = Math.max(...a.match.map((m) => m.length));
    const maxB = Math.max(...b.match.map((m) => m.length));
    return maxB - maxA;
  });
  return ordered.find((b) => b.match.some((m) => norm.includes(normalizeText(m))));
}

function fmtMlVal(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return String(rounded).replace(".", ",");
}

export function calculateDoseForWeight(bula: BulaItem, weightKg: number): DoseCalculation {
  const w = Math.max(0, Number(weightKg) || 0);
  const maxPerSiteMl = bula.maxPerSiteMl || 10;

  if (w <= 0) {
    return { recommendedMl: null, label: bula.dose, maxPerSiteMl, injectionSites: 1, mode: "none" };
  }

  if (bula.weightBands && bula.weightBands.length > 0) {
    const band = bula.weightBands.find((b) => w <= b.maxKg) || bula.weightBands[bula.weightBands.length - 1];
    const ml = Math.round(band.ml * 10) / 10;
    return {
      recommendedMl: ml,
      label: `${fmtMlVal(ml)} ml`,
      maxPerSiteMl,
      injectionSites: Math.max(1, Math.ceil(ml / maxPerSiteMl)),
      mode: "band",
    };
  }

  if (bula.fixedMl !== undefined && bula.fixedMl > 0) {
    const ml = Math.round(bula.fixedMl * 10) / 10;
    return {
      recommendedMl: ml,
      label: `${fmtMlVal(ml)} ml`,
      maxPerSiteMl,
      injectionSites: Math.max(1, Math.ceil(ml / maxPerSiteMl)),
      mode: "fixed",
    };
  }

  if (bula.ratePerKg) {
    let raw = w * bula.ratePerKg;
    const isClamped = bula.minMl !== undefined || bula.maxMl !== undefined;
    if (bula.minMl !== undefined) raw = Math.max(bula.minMl, raw);
    if (bula.maxMl !== undefined) raw = Math.min(bula.maxMl, raw);
    const ml = Math.round(raw * 10) / 10;
    return {
      recommendedMl: ml,
      label: `${fmtMlVal(ml)} ml`,
      maxPerSiteMl,
      injectionSites: Math.max(1, Math.ceil(ml / maxPerSiteMl)),
      mode: isClamped ? "scaled_range" : "linear",
    };
  }

  if (bula.rateMin !== undefined && bula.rateMax !== undefined) {
    const mid = Math.round(((bula.rateMin + bula.rateMax) / 2) * 10) / 10;
    return {
      recommendedMl: null,
      label: `${fmtMlVal(bula.rateMin)} a ${fmtMlVal(bula.rateMax)} ml`,
      maxPerSiteMl,
      injectionSites: Math.max(1, Math.ceil(mid / maxPerSiteMl)),
      mode: "range",
    };
  }

  return { recommendedMl: null, label: "Dose fixa / faixa", maxPerSiteMl, injectionSites: 1, mode: "range" };
}

export function resolveBulaForFormulaItem(item: FormulaItem): BulaItem | undefined {
  if (item.bulaKey) {
    const exact = findBulaForMed(item.bulaKey);
    if (exact) return exact;
  }
  for (const m of item.medMatch || []) {
    const found = findBulaForMed(m);
    if (found) return found;
  }
  return undefined;
}

export function calculateFormulaItemDose(
  item: FormulaItem,
  weightKg: number
): { bula: BulaItem | null; calc: DoseCalculation | null } {
  const bula = resolveBulaForFormulaItem(item) || null;
  if (!bula) return { bula: null, calc: null };
  return { bula, calc: calculateDoseForWeight(bula, weightKg) };
}

export function checkClinicalAlerts(
  medNamesOrKeys: string[],
  opts: { isPregnant?: boolean } = {}
): ClinicalAlert[] {
  const alerts: ClinicalAlert[] = [];
  const bulas = medNamesOrKeys
    .map((m) => ({ raw: m, bula: findBulaForMed(m) }))
    .filter((x): x is { raw: string; bula: BulaItem } => Boolean(x.bula));

  const families = new Set(bulas.map((x) => x.bula.family));

  if (families.has("calcio") && families.has("oxitetraciclina")) {
    alerts.push({
      severity: "critical",
      code: "CALC_OXI",
      title: "Incompatibilidade: Cálcio × Oxitetraciclina",
      message: "Perical B12 (cálcio) inativa Tormicina/Terramicina. Dê intervalo de horas e aplique em lados opostos.",
    });
  }

  if (families.has("diminazeno") && families.has("imidocarb")) {
    alerts.push({
      severity: "critical",
      code: "TPB_DOUBLE",
      title: "Incompatibilidade: Diminazeno × Imidocarb",
      message: "NUNCA misturar Pirosan com Izoot B12 ou Imizol no mesmo tratamento (duplica toxicidade).",
    });
  }

  if (families.has("diminazeno") && families.has("fluoroquinolona")) {
    alerts.push({
      severity: "warning",
      code: "PIROSAN_FLOX",
      title: "TPB / Amarelão: Floxiclin não substitui Tormicina",
      message: "Pirosan só mata Babesia e o Floxiclin na dose padrão (2,5 mg/kg) não segura Anaplasma. Prefira Pirosan + Tormicina LA (ou Izoot B12 sozinho, sem Pirosan).",
    });
  }

  if (families.has("fluoroquinolona") && families.has("ferro_tonico")) {
    alerts.push({
      severity: "warning",
      code: "FLOX_IRON",
      title: "Atenção de bula: Enrofloxacina × Ferro",
      message: "A bula do Floxiclin alerta para evitar uso concomitante com soluções contendo ferro (Hepavet/Ferrodex). Aplique em locais/horários separados.",
    });
  }

  if (opts.isPregnant) {
    const blocked = bulas.filter((x) => x.bula.pregnantBlocked);
    for (const item of blocked) {
      alerts.push({
        severity: "critical",
        code: `PREGNANT_${item.bula.key.toUpperCase()}`,
        title: `Bloqueio em prenhez: ${item.bula.name}`,
        message:
          item.bula.key === "dexa"
            ? "Dexa Calbos causa ABORTO em vacas prenhes. Prefira Analget ou AINE."
            : "Landic é contraindicado em vacas prenhes (além da carência longa).",
      });
    }
  }

  return alerts;
}
