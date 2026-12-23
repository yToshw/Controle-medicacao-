// shared/clinical-data.mts
var INITIAL_MEDS = [
  { id: "1", name: "Hepavet", current: 126, capacity: 200, minStockMl: 40, bulaKey: "hepavet", note: "3 frascos somados" },
  { id: "4", name: "Tormicina 100", current: 30, capacity: 100, minStockMl: 20, bulaKey: "tormicina_100", note: "" },
  { id: "5", name: "Tormicina LA", current: 15, capacity: 100, minStockMl: 20, bulaKey: "tormicina_la", note: "" },
  { id: "6", name: "Ferrodex", current: 30, capacity: 100, minStockMl: 20, bulaKey: "ferrodex", note: "" },
  { id: "7", name: "Tribissem", current: 5, capacity: 100, minStockMl: 20, bulaKey: "tribissen", note: "" },
  { id: "8", name: "Landilic", current: 10, capacity: 100, minStockMl: 20, bulaKey: "landic", note: "" },
  { id: "9", name: "Corta Curso", current: 35, capacity: 100, minStockMl: 20, bulaKey: "corta_curso", note: "" },
  { id: "10", name: "Izoot B12", current: 5, capacity: 100, minStockMl: 20, bulaKey: "izoot", note: "" },
  { id: "11", name: "Catol", current: 20, capacity: 100, minStockMl: 20, bulaKey: "catol", note: "" },
  { id: "12", name: "Perical B12", current: 120, capacity: 200, minStockMl: 40, bulaKey: "perical", note: "" },
  { id: "13", name: "Pirosan", current: 100, capacity: 200, minStockMl: 40, bulaKey: "pirosan", note: "Meio frasco de 200ml" },
  { id: "14", name: "Imizol", current: 3, capacity: 100, minStockMl: 20, bulaKey: "imizol", note: "" },
  { id: "15", name: "Terramicina", current: 100, capacity: 100, minStockMl: 20, bulaKey: "terramicina", note: "Cheia" },
  { id: "16", name: "Analget (Dipirona 50%)", current: 50, capacity: 100, minStockMl: 20, bulaKey: "analget", note: "" },
  { id: "17", name: "Dexa (Calbos)", current: 100, capacity: 100, minStockMl: 20, bulaKey: "dexa", note: "" },
  { id: "18", name: "Tormicina LA", current: 50, capacity: 100, minStockMl: 20, bulaKey: "tormicina_la", note: "Frasco 50 ml" },
  { id: "19", name: "LiverTon", current: 200, capacity: 200, minStockMl: 40, bulaKey: "liverton", note: "" },
  { id: "20", name: "Floxiclin", current: 500, capacity: 500, minStockMl: 100, bulaKey: "floxiclin", note: "" }
];
var BULAS = [
  {
    key: "analget",
    match: ["analget", "dipirona"],
    name: "Analget (Dipirona 50%)",
    category: "Anti-inflamat\xF3rio e Analg\xE9sico",
    dose: "8 mL / 100 kg (0,8 mL / 10 kg)",
    ratePerKg: 0.08,
    via: "IM ou IV",
    freq: "Repetir a cada 8h se necess\xE1rio",
    ativo: "Dipirona S\xF3dica 50%",
    brilha: "Baixar febre alta (pneumonia, amarel\xE3o), tirar dor de casco/trauma e aliviar c\xF3licas (diarreia, timpanismo/acidose). Seguro em vacas prenhes e n\xE3o derruba a imunidade.",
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
    category: "Anti-inflamat\xF3rio e Analg\xE9sico",
    dose: "2,5 a 10 mL / animal",
    rateMin: 2.5,
    rateMax: 10,
    via: "IM profunda",
    freq: "Dose conforme gravidade",
    ativo: "Dexametasona 2 mg/mL (corticoide potente de a\xE7\xE3o r\xE1pida)",
    brilha: "Incha\xE7os grandes, rea\xE7\xF5es al\xE9rgicas, picadas de inseto/cobra, traumas pesados, mastite/pneumonia muito inflamadas (SEMPRE com antibi\xF3tico) e choque t\xF3xico.",
    carencia: "7 dias abate / 3 dias leite (conferir r\xF3tulo).",
    alerta: "NUNCA aplicar em vaca prenhe (causa aborto). NUNCA aplicar sozinha em infec\xE7\xE3o sem antibi\xF3tico.",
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
    category: "Antibi\xF3ticos",
    dose: "1 mL / 10 kg",
    ratePerKg: 0.1,
    via: "IM",
    freq: "Dose \xFAnica (3\u20135 dias); m\xE1x. 10 mL/ponto",
    ativo: "Oxitetraciclina 20% (Longa A\xE7\xE3o) + Lidoca\xEDna 2%",
    brilha: "Anaplasmose (com Pirosan), podrid\xE3o de casco, olho branco (ceratoconjuntivite), infec\xE7\xF5es de pele e animais ariscos (1 dose cobre 3\u20135 dias). A lidoca\xEDna reduz a dor.",
    carencia: "28 dias abate / 7 dias leite (conferir r\xF3tulo).",
    alerta: "N\xE3o aplicar junto com Perical B12 (c\xE1lcio inativa oxitetraciclina).",
    slaughterWithdrawalDays: 28,
    milkWithdrawalDays: 7,
    family: "oxitetraciclina",
    defaultDurationDays: 1
  },
  {
    key: "tormicina_100",
    match: ["tormicina 100"],
    name: "Tormicina 100",
    category: "Antibi\xF3ticos",
    dose: "1 mL / 10 kg",
    ratePerKg: 0.1,
    via: "IM",
    freq: "A cada 24h por 3 dias; m\xE1x. 10 mL/ponto",
    ativo: "Oxitetraciclina 10% (a\xE7\xE3o r\xE1pida/di\xE1ria)",
    brilha: "Atinge pico no sangue um pouco mais r\xE1pido que a LA, mas tem metade da concentra\xE7\xE3o e n\xE3o tem lidoca\xEDna (arde no m\xFAsculo). Ideal usar logo para n\xE3o oxidar ap\xF3s aberta.",
    carencia: "24 dias abate / 5 dias leite (conferir r\xF3tulo).",
    alerta: "Incompat\xEDvel com c\xE1lcio (Perical B12).",
    slaughterWithdrawalDays: 24,
    milkWithdrawalDays: 5,
    family: "oxitetraciclina",
    defaultDurationDays: 3
  },
  {
    key: "terramicina",
    match: ["terramicina", "oxitetraciclina", "oxitetra"],
    name: "Terramicina (LA 20% / Comum 5%)",
    category: "Antibi\xF3ticos",
    dose: "LA: 1 mL/10 kg \xB7 Comum: 0,6\u20131 mL/10 kg",
    ratePerKg: 0.1,
    via: "IM ou SC",
    freq: "LA: dose \xFAnica (3\u20135d) \xB7 Comum: 24h por 3d",
    ativo: "Oxitetraciclina Zoetis",
    brilha: "Conferir no r\xF3tulo se \xE9 LA (20%) ou comum (5%). Se LA, tem mesma fun\xE7\xE3o da Tormicina LA (sem lidoca\xEDna, mas aceita via subcut\xE2nea para preservar cortes de carne).",
    carencia: "28 dias (LA) ou 30 dias (comum) abate / 7 dias leite.",
    alerta: "Incompat\xEDvel no mesmo hor\xE1rio/lado com Perical B12.",
    slaughterWithdrawalDays: 28,
    milkWithdrawalDays: 7,
    family: "oxitetraciclina",
    defaultDurationDays: 1
  },
  {
    key: "floxiclin",
    match: ["floxiclin", "enroflox", "enro"],
    name: "Floxiclin (Enrofloxacino 10%)",
    category: "Antibi\xF3ticos",
    dose: "1 mL / 40 kg",
    ratePerKg: 0.025,
    via: "IM",
    freq: "1x ao dia por 3\u20135 dias; m\xE1x. 10 mL/ponto",
    ativo: "Enrofloxacino 10% (fluoroquinolona bactericida)",
    brilha: "Antibi\xF3tico mais vers\xE1til e moderno do estoque. Excelente em pulm\xE3o (pneumonia), intestino (diarreia grave), \xFAbere, \xFAtero, umbigo e feridas profundas. Volume baixo (12,5 mL p/ boi de 500 kg).",
    carencia: "28 dias abate / 5 dias leite (conferir bula).",
    alerta: "Completar no m\xEDnimo 3 dias seguidos; evitar subdose para n\xE3o gerar resist\xEAncia.",
    slaughterWithdrawalDays: 28,
    milkWithdrawalDays: 5,
    family: "fluoroquinolona",
    defaultDurationDays: 3
  },
  {
    key: "tribissen",
    match: ["tribiss", "sulfa", "sulfadiazina", "trimetoprim"],
    name: "Tribissen (Tribissem)",
    category: "Antibi\xF3ticos",
    dose: "1 mL / 30 kg",
    ratePerKg: 1 / 30,
    via: "IM profunda",
    freq: "1x ao dia; agitar antes (N\xC3O fazer SC/IV)",
    ativo: "Sulfadiazina 40% + Trimetoprim 8%",
    brilha: "Diarreias, pneumonias, infec\xE7\xF5es de umbigo, podrid\xE3o de casco e coccidiose/infec\xE7\xF5es urin\xE1rias.",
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
    category: "Antibi\xF3ticos",
    dose: "1 mL / 10 kg",
    ratePerKg: 0.1,
    via: "IM",
    freq: "Repetir em 24h (m\xE1x. 3 dias); m\xE1x. 10 mL/ponto",
    ativo: "Doxiciclina 4% + Cloridrato de Benzetimide",
    brilha: "1\xAA escolha para diarreia em bezerros rec\xE9m-nascidos e jovens (E. coli). A benzetimide diminui a motilidade intestinal e segura o curso. Seguro para neonatos.",
    carencia: "17 dias abate / 4 dias leite.",
    alerta: "Na diarreia, associar hidrata\xE7\xE3o oral (soro + eletr\xF3litos).",
    slaughterWithdrawalDays: 17,
    milkWithdrawalDays: 4,
    family: "tetraciclina",
    defaultDurationDays: 2
  },
  {
    key: "landic",
    match: ["landic", "landilic", "gentamicina"],
    name: "Landic (Landilic)",
    category: "Antibi\xF3ticos",
    dose: "1 mL/20 kg (antiga) ou 5,5 mL/50 kg (nova)",
    ratePerKg: 0.05,
    via: "IM (antiga aceita SC)",
    freq: "Conferir r\xF3tulo e car\xEAncia",
    ativo: "Gentamicina 4% + Sulfato de Atropina 0,05%",
    brilha: "Diarreias bacterianas severas (Salmonella, E. coli) que n\xE3o responderam ao Corta Curso. Atropina reduz c\xF3lica e secre\xE7\xE3o.",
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
    freq: "Dose \xFAnica; dividir >10 mL (NUNCA IV)",
    ativo: "Diaceturato de Diminazeno 7% + Fenazona 8,75%",
    brilha: "Mata Babesia (e Trypanosoma) em ~30 min e j\xE1 tem antit\xE9rmico/analg\xE9sico (Fenazona) para baixar a febre r\xE1pido.",
    carencia: "30 dias abate / 72 horas leite.",
    alerta: "N\xC3O mata Anaplasma: associar com Oxitetraciclina em infec\xE7\xE3o mista. NUNCA juntar com Izoot B12/Imizol.",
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
    dose: "1 mL/100 kg (Babesia) \xB7 2,5 mL/100 kg (mista)",
    ratePerKg: 0.025,
    via: "SC (s\xF3 SC)",
    freq: "Dose \xFAnica (NUNCA IV)",
    ativo: "Dipropionato de Imidocarb 12% + Vitamina B12",
    brilha: "Bala de prata da Tristeza Parasit\xE1ria: na dose de 2,5 mL/100 kg mata Babesia E Anaplasma juntas, e a B12 ajuda a fabricar sangue novo.",
    carencia: "28 dias abate / 7 dias leite (conferir r\xF3tulo).",
    alerta: "NUNCA fazer IV (risco de choque/morte). Evitar no fim da gesta\xE7\xE3o. N\xE3o juntar com Pirosan.",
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
    dose: "1 mL/100 kg (Babesia) \xB7 2,5 mL/100 kg (mista)",
    ratePerKg: 0.025,
    via: "SC",
    freq: "N\xE3o repetir antes de 7 dias (NUNCA IV)",
    ativo: "Dipropionato de Imidocarb 12%",
    brilha: "Mesmo ativo do Izoot B12, por\xE9m sem Vitamina B12.",
    carencia: "241 dias abate (quase 8 meses!) / 14 dias leite.",
    alerta: "Evitar em gado de engorda/termina\xE7\xE3o pela car\xEAncia alt\xEDssima. NUNCA IV.",
    slaughterWithdrawalDays: 241,
    milkWithdrawalDays: 14,
    family: "imidocarb",
    defaultDurationDays: 1
  },
  {
    key: "liverton",
    match: ["liverton", "antitoxico", "metionina"],
    name: "LiverTon",
    category: "Antit\xF3xico e T\xF4nicos",
    dose: "Bezerros: 5\u201325 mL \xB7 Adultos: 20\u201350 mL",
    via: "IM ou IV lenta",
    freq: "Uso di\xE1rio at\xE9 melhora",
    ativo: "DL-Acetilmetionina 10%, Colina 6%, Inositol 1%, Vit. B2/B3/B6",
    brilha: "Antit\xF3xico hepatoprotetor de verdade. Protege e regenera o f\xEDgado em intoxica\xE7\xF5es por plantas, milho/ureia, excesso de rem\xE9dios e icter\xEDcia do amarel\xE3o.",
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
    category: "Antit\xF3xico e T\xF4nicos",
    dose: "Bezerros: 5 mL \xB7 Adultos: 5\u201310 mL",
    via: "IM ou SC",
    freq: "Diariamente ou a cada 48h",
    ativo: "Vitamina B12 + Citrato de Ferro Amoniacal",
    brilha: "Apesar do nome, \xE9 antian\xEAmico e fortificante (ferro + B12), n\xE3o tem amino\xE1cidos antit\xF3xicos do LiverTon. Excelente junto/ap\xF3s LiverTon no amarel\xE3o e animais p\xE1lidos.",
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
    category: "Antit\xF3xico e T\xF4nicos",
    dose: "Bezerros: 5\u201312 mL \xB7 Adultos: 5\u201325 mL",
    via: "IM, SC ou IV",
    freq: "Em casos agudos ou convalescen\xE7a",
    ativo: "Butafosfan 10% (f\xF3sforo org\xE2nico) + Vitamina B12 + Cobalto",
    brilha: "Turbo metab\xF3lico: devolve apetite e d\xE1 energia para levantar e pastar ap\xF3s doen\xE7a pesada, parto dif\xEDcil ou desmama.",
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
    category: "Antit\xF3xico e T\xF4nicos",
    dose: "Adultos: 20\u201350 mL/dia (ou 100\u2013250 mL bula)",
    via: "IM ou SC",
    freq: "Repetir ap\xF3s 5 dias se necess\xE1rio",
    ativo: "C\xE1lcio coloidal + Vitamina D2 + Vitamina B12 + Morruato de s\xF3dio",
    brilha: "Refor\xE7o de c\xE1lcio/\xF3sseo para vacas fracas p\xF3s-parto, hipocalcemia leve, fraqueza nas pernas e convalescen\xE7a.",
    carencia: "Zero.",
    alerta: "N\xE3o aplicar no mesmo dia/hor\xE1rio de Oxitetraciclinas (Tormicina/Terramicina).",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "calcio",
    defaultDurationDays: 1
  },
  {
    key: "ferrodex",
    match: ["ferrodex", "ferro dextrano"],
    name: "Ferrodex",
    category: "Antit\xF3xico e T\xF4nicos",
    dose: "Bezerros em dieta l\xE1ctea: 4 mL",
    via: "IM (s\xF3 IM)",
    freq: "Dose \xFAnica",
    ativo: "Ferro dextrano 10% concentrado",
    brilha: "Preven\xE7\xE3o e tratamento de anemia ferropriva exclusivamente em bezerros novos que mamam s\xF3 leite. Para adulto an\xEAmico por carrapato, preferir Hepavet + Catol+.",
    carencia: "Zero.",
    alerta: "S\xF3 intramuscular.",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "tonico",
    defaultDurationDays: 1
  }
];
var FORMULAS = [
  {
    id: "tpb",
    title: "1. Tristeza Parasit\xE1ria Bovina (TPB / Amarel\xE3o)",
    subtitle: "Babesia + Anaplasma \xB7 carrapato e mosca-dos-est\xE1bulos",
    combos: [
      {
        name: "F\xF3rmula A \u2014 Combo Cl\xE1ssico",
        items: [
          { medMatch: ["pirosan"], label: "Pirosan (mata Babesia + baixa febre)", text: "2,5 a 5 mL (m\xEDn.) at\xE9 25 mL (m\xE1x. \u2014 3 pontos) \xB7 IM, dose \xFAnica" },
          { medMatch: ["tormicina la"], label: "Tormicina LA (mata Anaplasma)", text: "5 a 10 mL (m\xEDn.) at\xE9 50 mL (m\xE1x. \u2014 5 pontos) \xB7 IM, dose \xFAnica (ou repetir em 72h)" },
          { medMatch: ["liverton"], label: "LiverTon (protege f\xEDgado e icter\xEDcia)", text: "10 a 20 mL (m\xEDn.) at\xE9 50 mL (m\xE1x.) \xB7 IM ou IV lenta, 1x/dia por 2\u20133 dias" },
          { medMatch: ["hepavet"], label: "Hepavet (rep\xF5e ferro e B12)", text: "5 mL (m\xEDn.) at\xE9 10 mL (m\xE1x.) \xB7 IM ou SC, a cada 48h (3 aplica\xE7\xF5es)" },
          { medMatch: ["catol"], label: "Catol+ (opcional se muito prostrado)", text: "5 mL (m\xEDn.) at\xE9 20\u201325 mL (m\xE1x.) \xB7 IM/SC para devolver apetite" }
        ]
      },
      {
        name: "F\xF3rmula B \u2014 Combo Moderno com Imidocarb",
        items: [
          { medMatch: ["izoot"], label: "Izoot B12 (Babesia + Anaplasma em 1 agulhada)", text: "1,25 a 2,5 mL (m\xEDn.) at\xE9 12,5 mL (m\xE1x.) \xB7 SC, dose \xFAnica" },
          { medMatch: ["analget"], label: "Analget (se febre > 40 \xB0C)", text: "4 a 8 mL (m\xEDn.) at\xE9 40 mL (m\xE1x.) \xB7 IM" },
          { medMatch: ["liverton", "hepavet"], label: "LiverTon (10\u201350 mL) + Hepavet (5\u201310 mL)", text: "Suporte de f\xEDgado e fabrica\xE7\xE3o de sangue" }
        ],
        alert: "NUNCA aplique Pirosan junto com Izoot B12 ou Imizol (duplica a toxicidade)."
      }
    ]
  },
  {
    id: "pneumonia",
    title: "2. Pneumonia / Doen\xE7a Respirat\xF3ria",
    subtitle: "Tosse, secre\xE7\xE3o no focinho, respira\xE7\xE3o ofegante, febre e orelha ca\xEDda",
    combos: [
      {
        name: "F\xF3rmula Principal",
        items: [
          { medMatch: ["floxiclin"], label: "Floxiclin (1\xAA escolha para pulm\xE3o)", text: "1,5 a 2,5 mL (m\xEDn.) at\xE9 12,5 mL (m\xE1x. \u2014 2 pontos) \xB7 IM, 1x/dia por 3 a 5 dias" },
          { medMatch: ["analget"], label: "Analget (se febre alta ou vaca prenhe)", text: "4 a 8 mL (m\xEDn.) at\xE9 40 mL (m\xE1x.) \xB7 IM, a cada 8\u201312h enquanto houver febre" },
          { medMatch: ["dexa"], label: "OU Dexa Calbos (APENAS n\xE3o-prenhes com falta de ar/edema)", text: "2,5 mL (m\xEDn.) at\xE9 10 mL (m\xE1x.) \xB7 IM profunda, dose \xFAnica no 1\xBA dia" },
          { medMatch: ["catol"], label: "Catol+ (energia e apetite)", text: "5 mL (m\xEDn.) at\xE9 20 mL (m\xE1x.) \xB7 IM/SC" }
        ]
      }
    ]
  },
  {
    id: "diarreia",
    title: "3. Diarreia / Curso em Bezerros e Recria",
    subtitle: "Fezes l\xEDquidas, f\xE9tidas ou com sangue, barriga encovada e desidrata\xE7\xE3o",
    combos: [
      {
        name: "1\xAA Linha \u2014 Bezerro 40 a 120 kg (sem febre muito alta)",
        items: [
          { medMatch: ["corta curso"], label: "Corta Curso (antibi\xF3tico + segura o intestino)", text: "4 mL (40 kg) at\xE9 12 mL (120 kg \u2014 2 pontos) \xB7 IM, repetir em 24h (m\xE1x. 3 dias)" },
          { medMatch: ["liverton"], label: "LiverTon (toxinas bacterianas)", text: "5 a 15 mL \xB7 IM" },
          { medMatch: ["catol", "hepavet"], label: "Catol+ ou Hepavet", text: "5 mL \xB7 IM/SC (suporte energ\xE9tico)" }
        ]
      },
      {
        name: "2\xAA Linha \u2014 Diarreia grave (febre, sangue ou prostra\xE7\xE3o)",
        items: [
          { medMatch: ["floxiclin"], label: "Floxiclin (bactericida forte)", text: "1 mL (40 kg) at\xE9 3 mL (120 kg) \xB7 IM, 1x/dia por 3 a 5 dias" },
          { medMatch: ["analget"], label: "Analget (tira c\xF3lica e febre)", text: "3,5 mL (40 kg) at\xE9 10 mL (120 kg) \xB7 IM" },
          { medMatch: ["liverton"], label: "LiverTon", text: "10 a 20 mL \xB7 IM" }
        ],
        alert: "O que mata o bezerro \xE9 a desidrata\xE7\xE3o: soro hidratante oral (\xE1gua + eletr\xF3litos) \xE9 essencial."
      }
    ]
  },
  {
    id: "casco",
    title: "4. Podrid\xE3o de Casco / Frieira / Broca",
    subtitle: "Mancando forte, incha\xE7o entre as unhas, mau cheiro em piquetes \xFAmidos",
    combos: [
      {
        name: "Protocolo Casco",
        items: [
          { medMatch: ["tormicina la", "terramicina"], label: "Tormicina LA ou Terramicina LA", text: "5 a 10 mL (m\xEDn.) at\xE9 50 mL (m\xE1x.) \xB7 IM, dose \xFAnica (repetir 72h se grave)" },
          { medMatch: ["dexa"], label: "Dexa Calbos (n\xE3o-prenhe e p\xE9 muito inchado)", text: "2,5 mL (m\xEDn.) at\xE9 10 mL (m\xE1x.) \xB7 IM profunda, dose \xFAnica" }
        ],
        alert: "Lavar entre os cascos, aplicar antiss\xE9ptico e manter em local seco por 2\u20133 dias."
      }
    ]
  },
  {
    id: "umbigo",
    title: "5. Inflama\xE7\xE3o de Umbigo, Abscessos ou Feridas Infectadas",
    subtitle: "Onfaloflebite em bezerros ou feridas/abscessos com secre\xE7\xE3o",
    combos: [
      {
        name: "Protocolo Infec\xE7\xE3o Localizada",
        items: [
          { medMatch: ["floxiclin"], label: "Floxiclin", text: "1 a 2,5 mL (bezerro) at\xE9 12,5 mL (adulto) \xB7 IM, 1x/dia por 3\u20135 dias" },
          { medMatch: ["analget"], label: "Analget (se dor ou febre)", text: "4 mL (m\xEDn.) at\xE9 40 mL (m\xE1x.) \xB7 IM" },
          { medMatch: ["dexa"], label: "Dexa Calbos (incha\xE7o grande, n\xE3o-prenhes)", text: "2,5 mL (m\xEDn.) at\xE9 10 mL (m\xE1x.) \xB7 IM profunda, dose \xFAnica" }
        ],
        alert: "No umbigo: drenar ponto maduro e lavar internamente com iodo 2% a 5%."
      }
    ]
  },
  {
    id: "intoxicacao",
    title: "6. Intoxica\xE7\xE3o Alimentar, Plantas T\xF3xicas ou Acidose",
    subtitle: "Maria-mole (Senecio), samambaia, mio-mio ou excesso de milho/ureia",
    combos: [
      {
        name: "Suporte Hep\xE1tico e Choque",
        items: [
          { medMatch: ["liverton"], label: "LiverTon (carro-chefe absoluto)", text: "15 a 25 mL (m\xEDn.) at\xE9 50 mL (m\xE1x.) \xB7 IM ou IV lenta, 1x/dia por 3\u20135 dias" },
          { medMatch: ["catol"], label: "Catol+ (energia celular e r\xFAmen)", text: "5 a 12 mL (m\xEDn.) at\xE9 25 mL (m\xE1x.) \xB7 IM/SC/IV" },
          { medMatch: ["analget"], label: "Analget (c\xF3lica abdominal)", text: "4 a 8 mL (m\xEDn.) at\xE9 40 mL (m\xE1x.) \xB7 IM" },
          { medMatch: ["dexa"], label: "Dexa Calbos (choque grave, n\xE3o-prenhe)", text: "5 mL (m\xEDn.) at\xE9 10 mL (m\xE1x.) \xB7 IM profunda, dose \xFAnica" }
        ]
      }
    ]
  },
  {
    id: "olho",
    title: '7. Ceratoconjuntivite Infecciosa ("Olho Branco" / Pinkeye)',
    subtitle: "Lacrimejamento intenso, olho fechado e mancha esbranqui\xE7ada na c\xF3rnea",
    combos: [
      {
        name: "Protocolo Ocular",
        items: [
          { medMatch: ["tormicina la", "terramicina"], label: "Tormicina LA ou Terramicina LA", text: "5 a 10 mL (m\xEDn.) at\xE9 50 mL (m\xE1x.) \xB7 IM, dose \xFAnica" },
          { medMatch: ["dexa"], label: "Dexa Calbos (inflama\xE7\xE3o severa, n\xE3o-prenhe)", text: "2,5 mL (m\xEDn.) at\xE9 10 mL (m\xE1x.) \xB7 IM profunda, dose \xFAnica" }
        ]
      }
    ]
  },
  {
    id: "caido",
    title: "8. Animal Ca\xEDdo / Fraqueza P\xF3s-Parto / Recupera\xE7\xE3o",
    subtitle: "Suporte t\xF4nico completo ap\xF3s doen\xE7a pesada ou parto dif\xEDcil",
    combos: [
      {
        name: "F\xF3rmula T\xF4nica Completa",
        items: [
          { medMatch: ["perical"], label: "Perical B12", text: "20 mL (jovem) at\xE9 50 mL (adulto) \xB7 IM ou SC" },
          { medMatch: ["catol"], label: "Catol+", text: "5 a 12 mL (m\xEDn.) at\xE9 25 mL (m\xE1x.) \xB7 IM/SC" },
          { medMatch: ["liverton"], label: "LiverTon", text: "10 a 25 mL (m\xEDn.) at\xE9 50 mL (m\xE1x.) \xB7 IM" },
          { medMatch: ["hepavet"], label: "Hepavet", text: "5 mL (m\xEDn.) at\xE9 10 mL (m\xE1x.) \xB7 IM/SC" }
        ],
        alert: "N\xE3o aplicar Perical B12 no mesmo dia/hor\xE1rio de Oxitetraciclinas (Tormicina/Terramicina)."
      }
    ]
  }
];
var ESTRATEGIAS = [
  {
    title: "1. Fam\xEDlia das Tetraciclinas (4 rem\xE9dios semelhantes)",
    badge: "Economia",
    badgeType: "ok",
    html: "<p><strong>Tormicina 100 + Tormicina LA + Terramicina + Corta Curso</strong> s\xE3o todos da fam\xEDlia das tetraciclinas. N\xE3o precisa comprar mais oxitetraciclina por um bom tempo.</p><p><strong>Prioridade:</strong> use primeiro a <strong>Tormicina 100</strong> (oxida/vence mais r\xE1pido ap\xF3s aberta) e guarde a <strong>Tormicina LA / Terramicina LA</strong> para casos de dose \xFAnica.</p>"
  },
  {
    title: "2. Reposi\xE7\xE3o inteligente dos frascos no vermelho",
    badge: "Compras",
    badgeType: "warn",
    html: "<ul><li><strong>Izoot B12 vs Imizol:</strong> ao repor, compre <strong>Izoot B12</strong> (28 dias de car\xEAncia contra 241 dias do Imizol).</li><li><strong>Catol+:</strong> vale muito repor frasco de 100 mL ou 250 mL, pois entra em quase toda recupera\xE7\xE3o.</li><li><strong>Tribissen:</strong> opcional repor se quiser sulfa coringa; <strong>Floxiclin</strong> e <strong>Corta Curso</strong> j\xE1 cobrem a maioria dos quadros.</li><li><strong>Landic:</strong> sem pressa de repor pela car\xEAncia alt\xEDssima (357 dias na bula nova).</li></ul>"
  },
  {
    title: '3. Tr\xEAs "buracos" importantes na prateleira',
    badge: "Lacunas",
    badgeType: "low",
    html: "<ul><li><strong>Anti-inflamat\xF3rio N\xC3O-corticoide (AINE):</strong> ex. <em>Flunixin Meglumine</em> ou <em>Meloxicam 2%</em> (seguro em prenhes).</li><li><strong>Penicilina + Estreptomicina:</strong> ex. <em>Pencivet / Agrovet / Pentabi\xF3tico</em>.</li><li><strong>Hidratante oral (eletr\xF3litos) + Soro 500 mL.</strong></li></ul>"
  },
  {
    title: "4. Confer\xEAncia r\xE1pida do estoque",
    badge: "Dica",
    badgeType: "",
    html: "<ul><li><strong>LiverTon:</strong> confira se s\xE3o dois frascos de 100 mL ou um de 100 mL para n\xE3o contar o dobro numa emerg\xEAncia.</li><li><strong>Analget:</strong> frasco de 50 mL \u2014 se preferir a barra em 100%, edite a escala total para <code>50 ml</code>.</li></ul>"
  }
];
function normalizeText(str) {
  return String(str ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
function findBulaForMed(nameOrKey) {
  const norm = normalizeText(nameOrKey);
  if (!norm) return void 0;
  const byKey = BULAS.find((b) => b.key === norm);
  if (byKey) return byKey;
  const ordered = [...BULAS].sort((a, b) => {
    const maxA = Math.max(...a.match.map((m) => m.length));
    const maxB = Math.max(...b.match.map((m) => m.length));
    return maxB - maxA;
  });
  return ordered.find((b) => b.match.some((m) => norm.includes(normalizeText(m))));
}
function calculateDoseForWeight(bula, weightKg) {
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
      injectionSites: sites
    };
  }
  if (bula.rateMin !== void 0 && bula.rateMax !== void 0) {
    const mid = Math.round((bula.rateMin + bula.rateMax) / 2 * 10) / 10;
    return {
      recommendedMl: null,
      label: `${String(bula.rateMin).replace(".", ",")} a ${String(bula.rateMax).replace(".", ",")} ml`,
      maxPerSiteMl,
      injectionSites: Math.max(1, Math.ceil(mid / maxPerSiteMl))
    };
  }
  return { recommendedMl: null, label: "Dose fixa / faixa", maxPerSiteMl, injectionSites: 1 };
}
function checkClinicalAlerts(medNamesOrKeys, opts = {}) {
  const alerts = [];
  const bulas = medNamesOrKeys.map((m) => ({ raw: m, bula: findBulaForMed(m) })).filter((x) => Boolean(x.bula));
  const families = new Set(bulas.map((x) => x.bula.family));
  if (families.has("calcio") && families.has("oxitetraciclina")) {
    alerts.push({
      severity: "critical",
      code: "CALC_OXI",
      title: "Incompatibilidade: C\xE1lcio \xD7 Oxitetraciclina",
      message: "Perical B12 (c\xE1lcio) inativa Tormicina/Terramicina. D\xEA intervalo de horas e aplique em lados opostos."
    });
  }
  if (families.has("diminazeno") && families.has("imidocarb")) {
    alerts.push({
      severity: "critical",
      code: "TPB_DOUBLE",
      title: "Incompatibilidade: Diminazeno \xD7 Imidocarb",
      message: "NUNCA misturar Pirosan com Izoot B12 ou Imizol no mesmo tratamento (duplica toxicidade)."
    });
  }
  if (opts.isPregnant) {
    const blocked = bulas.filter((x) => x.bula.pregnantBlocked);
    for (const item of blocked) {
      alerts.push({
        severity: "critical",
        code: `PREGNANT_${item.bula.key.toUpperCase()}`,
        title: `Bloqueio em prenhez: ${item.bula.name}`,
        message: item.bula.key === "dexa" ? "Dexa Calbos causa ABORTO em vacas prenhes. Prefira Analget ou AINE." : "Landic \xE9 contraindicado em vacas prenhes (al\xE9m da car\xEAncia longa)."
      });
    }
  }
  return alerts;
}
export {
  BULAS,
  ESTRATEGIAS,
  FORMULAS,
  INITIAL_MEDS,
  calculateDoseForWeight,
  checkClinicalAlerts,
  findBulaForMed,
  normalizeText
};
