export interface InitialMed {
  id: string;
  name: string;
  current: number;
  capacity: number;
  minStockMl: number;
  bulaKey: string;
  note: string;
}

export interface BulaItem {
  key: string;
  match: string[];
  name: string;
  category: string;
  dose: string;
  ratePerKg?: number;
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
  label: string;
  text: string;
}

export interface FormulaCombo {
  name: string;
  items: FormulaItem[];
  alert?: string;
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
    dose: "1 mL / 10 kg",
    ratePerKg: 0.1,
    via: "IM",
    freq: "Dose única (3–5 dias); máx. 10 mL/ponto",
    ativo: "Oxitetraciclina 20% (Longa Ação) + Lidocaína 2%",
    brilha: "Anaplasmose (com Pirosan), podridão de casco, olho branco (ceratoconjuntivite), infecções de pele e animais ariscos (1 dose cobre 3–5 dias). A lidocaína reduz a dor.",
    carencia: "28 dias abate / 7 dias leite (conferir rótulo).",
    alerta: "Não aplicar junto com Perical B12 (cálcio inativa oxitetraciclina).",
    slaughterWithdrawalDays: 28,
    milkWithdrawalDays: 7,
    family: "oxitetraciclina",
    defaultDurationDays: 1
  },
  {
    key: "tormicina_100",
    match: ["tormicina 100"],
    name: "Tormicina 100",
    category: "Antibióticos",
    dose: "1 mL / 10 kg",
    ratePerKg: 0.1,
    via: "IM",
    freq: "A cada 24h por 3 dias; máx. 10 mL/ponto",
    ativo: "Oxitetraciclina 10% (ação rápida/diária)",
    brilha: "Atinge pico no sangue um pouco mais rápido que a LA, mas tem metade da concentração e não tem lidocaína (arde no músculo). Ideal usar logo para não oxidar após aberta.",
    carencia: "24 dias abate / 5 dias leite (conferir rótulo).",
    alerta: "Incompatível com cálcio (Perical B12).",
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
    carencia: "28 dias (LA) ou 30 dias (comum) abate / 7 dias leite.",
    alerta: "Incompatível no mesmo horário/lado com Perical B12.",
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
    dose: "1 mL / 40 kg",
    ratePerKg: 0.025,
    via: "IM",
    freq: "1x ao dia por 3–5 dias; máx. 10 mL/ponto",
    ativo: "Enrofloxacino 10% (fluoroquinolona bactericida)",
    brilha: "Antibiótico mais versátil e moderno do estoque. Excelente em pulmão (pneumonia), intestino (diarreia grave), úbere, útero, umbigo e feridas profundas. Volume baixo (12,5 mL p/ boi de 500 kg).",
    carencia: "28 dias abate / 5 dias leite (conferir bula).",
    alerta: "Completar no mínimo 3 dias seguidos; evitar subdose para não gerar resistência.",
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
    alerta: "NÃO mata Anaplasma: associar com Oxitetraciclina em infecção mista. NUNCA juntar com Izoot B12/Imizol.",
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
    dose: "1 mL/100 kg (Babesia) · 2,5 mL/100 kg (mista)",
    ratePerKg: 0.025,
    via: "SC (só SC)",
    freq: "Dose única (NUNCA IV)",
    ativo: "Dipropionato de Imidocarb 12% + Vitamina B12",
    brilha: "Bala de prata da Tristeza Parasitária: na dose de 2,5 mL/100 kg mata Babesia E Anaplasma juntas, e a B12 ajuda a fabricar sangue novo.",
    carencia: "28 dias abate / 7 dias leite (conferir rótulo).",
    alerta: "NUNCA fazer IV (risco de choque/morte). Evitar no fim da gestação. Não juntar com Pirosan.",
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
    dose: "1 mL/100 kg (Babesia) · 2,5 mL/100 kg (mista)",
    ratePerKg: 0.025,
    via: "SC",
    freq: "Não repetir antes de 7 dias (NUNCA IV)",
    ativo: "Dipropionato de Imidocarb 12%",
    brilha: "Mesmo ativo do Izoot B12, porém sem Vitamina B12.",
    carencia: "241 dias abate (quase 8 meses!) / 14 dias leite.",
    alerta: "Evitar em gado de engorda/terminação pela carência altíssima. NUNCA IV.",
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
    via: "IM ou IV lenta",
    freq: "Uso diário até melhora",
    ativo: "DL-Acetilmetionina 10%, Colina 6%, Inositol 1%, Vit. B2/B3/B6",
    brilha: "Antitóxico hepatoprotetor de verdade. Protege e regenera o fígado em intoxicações por plantas, milho/ureia, excesso de remédios e icterícia do amarelão.",
    carencia: "Zero.",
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
    via: "IM ou SC",
    freq: "Diariamente ou a cada 48h",
    ativo: "Vitamina B12 + Citrato de Ferro Amoniacal",
    brilha: "Apesar do nome, é antianêmico e fortificante (ferro + B12), não tem aminoácidos antitóxicos do LiverTon. Excelente junto/após LiverTon no amarelão e animais pálidos.",
    carencia: "Zero.",
    alerta: "",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "tonico",
    defaultDurationDays: 1
  },
  {
    key: "catol",
    match: ["catol", "butafosfan"],
    name: "Catol+ (Catol)",
    category: "Antitóxico e Tônicos",
    dose: "Bezerros: 5–12 mL · Adultos: 5–25 mL",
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
    dose: "Adultos: 20–50 mL/dia (ou 100–250 mL bula)",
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
    via: "IM (só IM)",
    freq: "Dose única",
    ativo: "Ferro dextrano 10% concentrado",
    brilha: "Prevenção e tratamento de anemia ferropriva exclusivamente em bezerros novos que mamam só leite. Para adulto anêmico por carrapato, preferir Hepavet + Catol+.",
    carencia: "Zero.",
    alerta: "Só intramuscular.",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "tonico",
    defaultDurationDays: 1
  }
];

export const FORMULAS: FormulaProtocol[] = [
  {
    id: "tpb",
    title: "1. Tristeza Parasitária Bovina (TPB / Amarelão)",
    subtitle: "Babesia + Anaplasma · carrapato e mosca-dos-estábulos",
    combos: [
      {
        name: "Fórmula A — Combo Clássico",
        items: [
          { medMatch: ["pirosan"], label: "Pirosan (mata Babesia + baixa febre)", text: "2,5 a 5 mL (mín.) até 25 mL (máx. — 3 pontos) · IM, dose única" },
          { medMatch: ["tormicina la"], label: "Tormicina LA (mata Anaplasma)", text: "5 a 10 mL (mín.) até 50 mL (máx. — 5 pontos) · IM, dose única (ou repetir em 72h)" },
          { medMatch: ["liverton"], label: "LiverTon (protege fígado e icterícia)", text: "10 a 20 mL (mín.) até 50 mL (máx.) · IM ou IV lenta, 1x/dia por 2–3 dias" },
          { medMatch: ["hepavet"], label: "Hepavet (repõe ferro e B12)", text: "5 mL (mín.) até 10 mL (máx.) · IM ou SC, a cada 48h (3 aplicações)" },
          { medMatch: ["catol"], label: "Catol+ (opcional se muito prostrado)", text: "5 mL (mín.) até 20–25 mL (máx.) · IM/SC para devolver apetite" }
        ]
      },
      {
        name: "Fórmula B — Combo Moderno com Imidocarb",
        items: [
          { medMatch: ["izoot"], label: "Izoot B12 (Babesia + Anaplasma em 1 agulhada)", text: "1,25 a 2,5 mL (mín.) até 12,5 mL (máx.) · SC, dose única" },
          { medMatch: ["analget"], label: "Analget (se febre > 40 °C)", text: "4 a 8 mL (mín.) até 40 mL (máx.) · IM" },
          { medMatch: ["liverton", "hepavet"], label: "LiverTon (10–50 mL) + Hepavet (5–10 mL)", text: "Suporte de fígado e fabricação de sangue" }
        ],
        alert: "NUNCA aplique Pirosan junto com Izoot B12 ou Imizol (duplica a toxicidade)."
      }
    ]
  },
  {
    id: "pneumonia",
    title: "2. Pneumonia / Doença Respiratória",
    subtitle: "Tosse, secreção no focinho, respiração ofegante, febre e orelha caída",
    combos: [
      {
        name: "Fórmula Principal",
        items: [
          { medMatch: ["floxiclin"], label: "Floxiclin (1ª escolha para pulmão)", text: "1,5 a 2,5 mL (mín.) até 12,5 mL (máx. — 2 pontos) · IM, 1x/dia por 3 a 5 dias" },
          { medMatch: ["analget"], label: "Analget (se febre alta ou vaca prenhe)", text: "4 a 8 mL (mín.) até 40 mL (máx.) · IM, a cada 8–12h enquanto houver febre" },
          { medMatch: ["dexa"], label: "OU Dexa Calbos (APENAS não-prenhes com falta de ar/edema)", text: "2,5 mL (mín.) até 10 mL (máx.) · IM profunda, dose única no 1º dia" },
          { medMatch: ["catol"], label: "Catol+ (energia e apetite)", text: "5 mL (mín.) até 20 mL (máx.) · IM/SC" }
        ]
      }
    ]
  },
  {
    id: "diarreia",
    title: "3. Diarreia / Curso em Bezerros e Recria",
    subtitle: "Fezes líquidas, fétidas ou com sangue, barriga encovada e desidratação",
    combos: [
      {
        name: "1ª Linha — Bezerro 40 a 120 kg (sem febre muito alta)",
        items: [
          { medMatch: ["corta curso"], label: "Corta Curso (antibiótico + segura o intestino)", text: "4 mL (40 kg) até 12 mL (120 kg — 2 pontos) · IM, repetir em 24h (máx. 3 dias)" },
          { medMatch: ["liverton"], label: "LiverTon (toxinas bacterianas)", text: "5 a 15 mL · IM" },
          { medMatch: ["catol", "hepavet"], label: "Catol+ ou Hepavet", text: "5 mL · IM/SC (suporte energético)" }
        ]
      },
      {
        name: "2ª Linha — Diarreia grave (febre, sangue ou prostração)",
        items: [
          { medMatch: ["floxiclin"], label: "Floxiclin (bactericida forte)", text: "1 mL (40 kg) até 3 mL (120 kg) · IM, 1x/dia por 3 a 5 dias" },
          { medMatch: ["analget"], label: "Analget (tira cólica e febre)", text: "3,5 mL (40 kg) até 10 mL (120 kg) · IM" },
          { medMatch: ["liverton"], label: "LiverTon", text: "10 a 20 mL · IM" }
        ],
        alert: "O que mata o bezerro é a desidratação: soro hidratante oral (água + eletrólitos) é essencial."
      }
    ]
  },
  {
    id: "casco",
    title: "4. Podridão de Casco / Frieira / Broca",
    subtitle: "Mancando forte, inchaço entre as unhas, mau cheiro em piquetes úmidos",
    combos: [
      {
        name: "Protocolo Casco",
        items: [
          { medMatch: ["tormicina la", "terramicina"], label: "Tormicina LA ou Terramicina LA", text: "5 a 10 mL (mín.) até 50 mL (máx.) · IM, dose única (repetir 72h se grave)" },
          { medMatch: ["dexa"], label: "Dexa Calbos (não-prenhe e pé muito inchado)", text: "2,5 mL (mín.) até 10 mL (máx.) · IM profunda, dose única" }
        ],
        alert: "Lavar entre os cascos, aplicar antisséptico e manter em local seco por 2–3 dias."
      }
    ]
  },
  {
    id: "umbigo",
    title: "5. Inflamação de Umbigo, Abscessos ou Feridas Infectadas",
    subtitle: "Onfaloflebite em bezerros ou feridas/abscessos com secreção",
    combos: [
      {
        name: "Protocolo Infecção Localizada",
        items: [
          { medMatch: ["floxiclin"], label: "Floxiclin", text: "1 a 2,5 mL (bezerro) até 12,5 mL (adulto) · IM, 1x/dia por 3–5 dias" },
          { medMatch: ["analget"], label: "Analget (se dor ou febre)", text: "4 mL (mín.) até 40 mL (máx.) · IM" },
          { medMatch: ["dexa"], label: "Dexa Calbos (inchaço grande, não-prenhes)", text: "2,5 mL (mín.) até 10 mL (máx.) · IM profunda, dose única" }
        ],
        alert: "No umbigo: drenar ponto maduro e lavar internamente com iodo 2% a 5%."
      }
    ]
  },
  {
    id: "intoxicacao",
    title: "6. Intoxicação Alimentar, Plantas Tóxicas ou Acidose",
    subtitle: "Maria-mole (Senecio), samambaia, mio-mio ou excesso de milho/ureia",
    combos: [
      {
        name: "Suporte Hepático e Choque",
        items: [
          { medMatch: ["liverton"], label: "LiverTon (carro-chefe absoluto)", text: "15 a 25 mL (mín.) até 50 mL (máx.) · IM ou IV lenta, 1x/dia por 3–5 dias" },
          { medMatch: ["catol"], label: "Catol+ (energia celular e rúmen)", text: "5 a 12 mL (mín.) até 25 mL (máx.) · IM/SC/IV" },
          { medMatch: ["analget"], label: "Analget (cólica abdominal)", text: "4 a 8 mL (mín.) até 40 mL (máx.) · IM" },
          { medMatch: ["dexa"], label: "Dexa Calbos (choque grave, não-prenhe)", text: "5 mL (mín.) até 10 mL (máx.) · IM profunda, dose única" }
        ]
      }
    ]
  },
  {
    id: "olho",
    title: "7. Ceratoconjuntivite Infecciosa (\"Olho Branco\" / Pinkeye)",
    subtitle: "Lacrimejamento intenso, olho fechado e mancha esbranquiçada na córnea",
    combos: [
      {
        name: "Protocolo Ocular",
        items: [
          { medMatch: ["tormicina la", "terramicina"], label: "Tormicina LA ou Terramicina LA", text: "5 a 10 mL (mín.) até 50 mL (máx.) · IM, dose única" },
          { medMatch: ["dexa"], label: "Dexa Calbos (inflamação severa, não-prenhe)", text: "2,5 mL (mín.) até 10 mL (máx.) · IM profunda, dose única" }
        ]
      }
    ]
  },
  {
    id: "caido",
    title: "8. Animal Caído / Fraqueza Pós-Parto / Recuperação",
    subtitle: "Suporte tônico completo após doença pesada ou parto difícil",
    combos: [
      {
        name: "Fórmula Tônica Completa",
        items: [
          { medMatch: ["perical"], label: "Perical B12", text: "20 mL (jovem) até 50 mL (adulto) · IM ou SC" },
          { medMatch: ["catol"], label: "Catol+", text: "5 a 12 mL (mín.) até 25 mL (máx.) · IM/SC" },
          { medMatch: ["liverton"], label: "LiverTon", text: "10 a 25 mL (mín.) até 50 mL (máx.) · IM" },
          { medMatch: ["hepavet"], label: "Hepavet", text: "5 mL (mín.) até 10 mL (máx.) · IM/SC" }
        ],
        alert: "Não aplicar Perical B12 no mesmo dia/horário de Oxitetraciclinas (Tormicina/Terramicina)."
      }
    ]
  }
];

export const ESTRATEGIAS: StrategyCard[] = [
  {
    title: "1. Família das Tetraciclinas (4 remédios semelhantes)",
    badge: "Economia",
    badgeType: "ok",
    html: "<p><strong>Tormicina 100 + Tormicina LA + Terramicina + Corta Curso</strong> são todos da família das tetraciclinas. Não precisa comprar mais oxitetraciclina por um bom tempo.</p><p><strong>Prioridade:</strong> use primeiro a <strong>Tormicina 100</strong> (oxida/vence mais rápido após aberta) e guarde a <strong>Tormicina LA / Terramicina LA</strong> para casos de dose única.</p>"
  },
  {
    title: "2. Reposição inteligente dos frascos no vermelho",
    badge: "Compras",
    badgeType: "warn",
    html: "<ul><li><strong>Izoot B12 vs Imizol:</strong> ao repor, compre <strong>Izoot B12</strong> (28 dias de carência contra 241 dias do Imizol).</li><li><strong>Catol+:</strong> vale muito repor frasco de 100 mL ou 250 mL, pois entra em quase toda recuperação.</li><li><strong>Tribissen:</strong> opcional repor se quiser sulfa coringa; <strong>Floxiclin</strong> e <strong>Corta Curso</strong> já cobrem a maioria dos quadros.</li><li><strong>Landic:</strong> sem pressa de repor pela carência altíssima (357 dias na bula nova).</li></ul>"
  },
  {
    title: "3. Três \"buracos\" importantes na prateleira",
    badge: "Lacunas",
    badgeType: "low",
    html: "<ul><li><strong>Anti-inflamatório NÃO-corticoide (AINE):</strong> ex. <em>Flunixin Meglumine</em> ou <em>Meloxicam 2%</em> (seguro em prenhes).</li><li><strong>Penicilina + Estreptomicina:</strong> ex. <em>Pencivet / Agrovet / Pentabiótico</em>.</li><li><strong>Hidratante oral (eletrólitos) + Soro 500 mL.</strong></li></ul>"
  },
  {
    title: "4. Conferência rápida do estoque",
    badge: "Dica",
    badgeType: "",
    html: "<ul><li><strong>LiverTon:</strong> confira se são dois frascos de 100 mL ou um de 100 mL para não contar o dobro numa emergência.</li><li><strong>Analget:</strong> frasco de 50 mL — se preferir a barra em 100%, edite a escala total para <code>50 ml</code>.</li></ul>"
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

export function calculateDoseForWeight(
  bula: BulaItem,
  weightKg: number
): { recommendedMl: number | null; label: string; maxPerSiteMl: number; injectionSites: number } {
  const w = Math.max(0, Number(weightKg) || 0);
  const maxPerSiteMl = 10;
  if (w <= 0) {
    return { recommendedMl: null, label: bula.dose, maxPerSiteMl, injectionSites: 1 };
  }
  if (bula.ratePerKg) {
    const ml = Math.round(w * bula.ratePerKg * 10) / 10;
    const sites = Math.max(1, Math.ceil(ml / maxPerSiteMl));
    return {
      recommendedMl: ml,
      label: `${String(ml).replace(".", ",")} ml`,
      maxPerSiteMl,
      injectionSites: sites,
    };
  }
  if (bula.rateMin !== undefined && bula.rateMax !== undefined) {
    const mid = Math.round(((bula.rateMin + bula.rateMax) / 2) * 10) / 10;
    return {
      recommendedMl: null,
      label: `${String(bula.rateMin).replace(".", ",")} a ${String(bula.rateMax).replace(".", ",")} ml`,
      maxPerSiteMl,
      injectionSites: Math.max(1, Math.ceil(mid / maxPerSiteMl)),
    };
  }
  return { recommendedMl: null, label: "Dose fixa / faixa", maxPerSiteMl, injectionSites: 1 };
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
