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
    ratePerKg: 0.02,
    minMl: 2.5,
    maxMl: 10,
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
    dose: "1 mL / 10 kg (20 mg/kg)",
    ratePerKg: 0.1,
    via: "IM profunda",
    freq: "Dose \xFAnica (cobre 3\u20135 dias); m\xE1x. 10 mL/ponto",
    ativo: "Oxitetraciclina Base 20% (Longa A\xE7\xE3o) + Lidoca\xEDna 2%",
    brilha: "Indica\xE7\xE3o expressa em bula para Anaplasmose (com Pirosan na TPB/amarel\xE3o), al\xE9m de podrid\xE3o de casco, olho branco (ceratoconjuntivite), leptospirose e animais ariscos (1 dose cobre 3\u20135 dias). A lidoca\xEDna reduz a dor.",
    carencia: "30 dias abate \xB7 proibido em vacas de leite p/ consumo humano (bula oficial JA).",
    alerta: "N\xE3o aplicar junto com Perical B12 (c\xE1lcio inativa oxitetraciclina) nem na mesma seringa/ponto do Hepavet (ferro).",
    slaughterWithdrawalDays: 30,
    milkWithdrawalDays: 7,
    family: "oxitetraciclina",
    defaultDurationDays: 1
  },
  {
    key: "tormicina_100",
    match: ["tormicina 100"],
    name: "Tormicina 100",
    category: "Antibi\xF3ticos",
    dose: "1 mL / 10 kg (10 mg/kg)",
    ratePerKg: 0.1,
    via: "IM profunda",
    freq: "A cada 24h por 3 dias; m\xE1x. 10 mL/ponto",
    ativo: "Oxitetraciclina 10% (a\xE7\xE3o di\xE1ria)",
    brilha: "Atinge pico no sangue r\xE1pido, mas tem metade da concentra\xE7\xE3o da LA e exige 3 dias seguidos de aplica\xE7\xE3o. Ideal usar logo para n\xE3o oxidar ap\xF3s aberta.",
    carencia: "24 dias abate / 5 dias leite (conferir r\xF3tulo).",
    alerta: "Incompat\xEDvel com c\xE1lcio (Perical B12) e n\xE3o misturar com ferro (Hepavet).",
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
    carencia: "28 dias (LA) ou 30 dias (comum) abate / conferir leite no r\xF3tulo.",
    alerta: "Incompat\xEDvel no mesmo hor\xE1rio/lado com Perical B12 (c\xE1lcio) e n\xE3o misturar com ferro.",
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
    dose: "1 mL / 40 kg (2,5 mg/kg)",
    ratePerKg: 0.025,
    via: "IM ou SC",
    freq: "1x ao dia por 3\u20135 dias; m\xE1x. 10 mL/ponto",
    ativo: "Enrofloxacino 10% (fluoroquinolona bactericida)",
    brilha: "Excelente em pulm\xE3o (pneumonia), intestino (diarreia grave), \xFAbere, \xFAtero, umbigo e feridas profundas. Volume baixo (10,8 mL p/ boi de 430 kg).",
    carencia: "28 dias abate / 5 dias leite (conferir r\xF3tulo).",
    alerta: "N\xC3O substitui Tormicina na TPB/amarel\xE3o na dose padr\xE3o (2,5 mg/kg n\xE3o segura Anaplasma). Bula alerta para evitar uso concomitante com solu\xE7\xF5es contendo ferro (Hepavet/Ferrodex) ou c\xE1lcio. Completar 3\u20135 dias seguidos.",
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
    alerta: "ZERO a\xE7\xE3o contra Anaplasma: associar com Tormicina LA (n\xE3o com Floxiclin 2,5 mg/kg). NUNCA juntar com Izoot B12/Imizol.",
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
    dose: "1 mL/100 kg (Babesia) \xB7 2,5 mL/100 kg (mista/Anaplasma)",
    ratePerKg: 0.025,
    via: "SC (s\xF3 SC)",
    freq: "Dose \xFAnica (NUNCA IV); n\xE3o repetir antes de 7d",
    ativo: "Dipropionato de Imidocarb 12% + Vitamina B12 (16,7 mg/100 mL)",
    brilha: "Refer\xEAncia da Embrapa sem diagn\xF3stico diferencial: na dose de 1 mL/40 kg (2,5 mL/100 kg) SC mata Babesia E Anaplasma juntas, com B12 para fabricar sangue novo.",
    carencia: "28 dias abate \xB7 n\xE3o indicado em vacas de leite p/ consumo humano (bula Agener).",
    alerta: "NUNCA fazer IV (risco de choque/morte). Pesar bem o animal (margem estreita). Evitar no fim da gesta\xE7\xE3o. NUNCA juntar com Pirosan.",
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
    dose: "1 mL/100 kg (Babesia) \xB7 2,5 mL/100 kg (mista/Anaplasma)",
    ratePerKg: 0.025,
    via: "SC",
    freq: "N\xE3o repetir antes de 7 dias (NUNCA IV)",
    ativo: "Dipropionato de Imidocarb 12%",
    brilha: "Mesmo ativo do Izoot B12, por\xE9m sem Vitamina B12.",
    carencia: "241 dias abate (quase 8 meses!) \xB7 proibido em vacas de leite p/ consumo humano.",
    alerta: "Evitar em gado de engorda/termina\xE7\xE3o pela car\xEAncia alt\xEDssima. NUNCA IV. NUNCA juntar com Pirosan.",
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
    ratePerKg: 0.1,
    minMl: 5,
    maxMl: 50,
    rateMin: 5,
    rateMax: 50,
    via: "IM ou IV lenta",
    freq: "1x/dia por 2\u20133 dias at\xE9 melhora",
    ativo: "DL-Acetilmetionina 10%, Colina 6%, Inositol 1%, Vit. B2/B3/B6",
    brilha: "Antit\xF3xico hepatoprotetor de verdade. Protege e regenera o f\xEDgado em intoxica\xE7\xF5es por plantas (Senecio), milho/ureia, excesso de rem\xE9dios e icter\xEDcia do amarel\xE3o (usar desde o Dia 1).",
    carencia: "Conferir r\xF3tulo do frasco (bulas antigas: zero; lotes atualizados podem indicar 28d abate / 72h leite).",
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
    weightBands: [
      { maxKg: 200, ml: 5 },
      { maxKg: 350, ml: 7.5 },
      { maxKg: 99999, ml: 10 }
    ],
    rateMin: 5,
    rateMax: 10,
    via: "IM ou SC",
    freq: "A cada 48h (Dia 2+ / recupera\xE7\xE3o)",
    ativo: "Vitamina B12 (4.000 mcg) + Citrato de Ferro Amoniacal (0,6 g) + Extrato Hep\xE1tico",
    brilha: "Antian\xEAmico e fortificante (ferro + B12), complementar ao LiverTon. Excelente a partir do Dia 2 / recupera\xE7\xE3o no amarel\xE3o para a medula fabricar hem\xE1cias novas.",
    carencia: "Zero abate / Zero leite (bula Biofarm).",
    alerta: "Cont\xE9m ferro: aplicar em lado/hor\xE1rio separado de Oxitetraciclina (Tormicina) e evitar uso concomitante com Enrofloxacina (Floxiclin).",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "ferro_tonico",
    defaultDurationDays: 1
  },
  {
    key: "catol",
    match: ["catol", "butafosfan"],
    name: "Catol+ (Catol)",
    category: "Antit\xF3xico e T\xF4nicos",
    dose: "Bezerros: 5\u201312 mL \xB7 Adultos: 5\u201325 mL",
    ratePerKg: 0.05,
    minMl: 5,
    maxMl: 25,
    rateMin: 5,
    rateMax: 25,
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
    dose: "Jovens: 20 mL \xB7 Adultos: 20\u201350 mL/dia",
    ratePerKg: 0.1,
    minMl: 20,
    maxMl: 50,
    rateMin: 20,
    rateMax: 50,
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
    fixedMl: 4,
    via: "IM (s\xF3 IM)",
    freq: "Dose \xFAnica",
    ativo: "Ferro dextrano 10% concentrado",
    brilha: "Preven\xE7\xE3o e tratamento de anemia ferropriva exclusivamente em bezerros novos que mamam s\xF3 leite. Para adulto an\xEAmico por carrapato, preferir Hepavet + Catol+.",
    carencia: "Zero.",
    alerta: "S\xF3 intramuscular. Cont\xE9m ferro (evitar junto com Floxiclin/Tormicina no mesmo ponto).",
    slaughterWithdrawalDays: 0,
    milkWithdrawalDays: 0,
    family: "ferro_tonico",
    defaultDurationDays: 1
  }
];
var FORMULAS = [
  {
    id: "tpb",
    title: "1. Tristeza Parasit\xE1ria Bovina (TPB / Amarel\xE3o) \u2014 Tratamento",
    subtitle: "Babesia + Anaplasma \xB7 carrapato e mosca-dos-est\xE1bulos (atualizado por bula)",
    combos: [
      {
        name: "Op\xE7\xE3o A \u2014 Combo Cl\xE1ssico (Pirosan + Tormicina LA) \xB7 Recomendado",
        kind: "treatment",
        items: [
          {
            medMatch: ["pirosan"],
            bulaKey: "pirosan",
            label: "Pirosan (Dia 1 \xB7 mata Babesia + baixa febre)",
            text: "1 mL / 20 kg (5 mL/100 kg) \xB7 IM (preferir t\xE1bua do pesco\xE7o), dose \xFAnica (dividir >10 mL; nunca IV)",
            schedule: "IM (t\xE1bua do pesco\xE7o), dose \xFAnica \xB7 dividir >10 mL \xB7 NUNCA IV"
          },
          {
            medMatch: ["tormicina la", "terramicina"],
            bulaKey: "tormicina_la",
            label: "Tormicina LA (Dia 1 \xB7 mata Anaplasma por 3\u20135 dias)",
            text: "1 mL / 10 kg (20 mg/kg) \xB7 IM profunda (t\xE1bua do pesco\xE7o, lado oposto), dose \xFAnica (dividir >10 mL)",
            schedule: "IM profunda (pesco\xE7o, lado oposto), dose \xFAnica (3\u20135d) \xB7 dividir >10 mL"
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (Dia 1 a 3 \xB7 protege f\xEDgado da icter\xEDcia)",
            text: "Bezerros: 5\u201325 mL \xB7 Adultos: 20\u201350 mL \xB7 IM ou IV lenta, 1x/dia por 2\u20133 dias",
            schedule: "IM ou IV lenta \xB7 1x/dia por 2\u20133 dias (desde o Dia 1)"
          },
          {
            medMatch: ["hepavet"],
            bulaKey: "hepavet",
            label: "Hepavet (Dia 2+ / recupera\xE7\xE3o \xB7 ferro e B12 p/ sangue novo)",
            text: "Bezerros: 5 mL \xB7 Adultos: 5\u201310 mL \xB7 IM ou SC, a cada 48h (2\u20133 doses; separado da Tormicina)",
            schedule: "IM ou SC \xB7 Dia 2+, a cada 48h (2\u20133 doses) \xB7 lado/hor\xE1rio separado"
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (opcional se muito fraco / sem comer)",
            text: "Bezerros: 5\u201312 mL \xB7 Adultos: 5\u201325 mL \xB7 IM ou SC para levantar e pastar",
            schedule: "IM ou SC \xB7 opcional se prostrado/sem apetite",
            optional: true
          }
        ],
        alert: "N\xC3O substituir Tormicina LA por Floxiclin (1 mL/40 kg = 2,5 mg/kg n\xE3o segura Anaplasma e interage com o ferro do Hepavet). N\xC3O aplicar Perical B12 (c\xE1lcio) no mesmo dia da Tormicina. Sem melhora em 24\u201348h: sombra, repouso absoluto (n\xE3o tocar/correr) e chamar veterin\xE1rio."
      },
      {
        name: "Op\xE7\xE3o B \u2014 Dose \xDAnica (Izoot B12 \xB7 Imidocarb 12% + B12)",
        kind: "treatment",
        items: [
          {
            medMatch: ["izoot"],
            bulaKey: "izoot",
            label: "Izoot B12 (Dia 1 \xB7 mata Babesia + Anaplasma em 1 agulhada)",
            text: "1 mL / 40 kg (2,5 mL/100 kg) \xB7 EXCLUSIVAMENTE Subcut\xE2neo (SC) no pesco\xE7o, dose \xFAnica (pesar bem)",
            schedule: "EXCLUSIVO SC (pesco\xE7o), dose \xFAnica \xB7 NUNCA IM/IV \xB7 pesar com precis\xE3o"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (s\xF3 se febre > 39,5\u201340 \xB0C no term\xF4metro)",
            text: "8 mL / 100 kg \xB7 IM (conferir febre no term\xF4metro retal; repetir a cada 8h se persistir)",
            schedule: "IM \xB7 s\xF3 se febre confirmada no term\xF4metro (> 39,5\u201340 \xB0C)",
            optional: true
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (Dia 1 a 3 \xB7 protege f\xEDgado da icter\xEDcia)",
            text: "Bezerros: 5\u201325 mL \xB7 Adultos: 20\u201350 mL \xB7 IM ou IV lenta, 1x/dia por 2\u20133 dias",
            schedule: "IM ou IV lenta \xB7 1x/dia por 2\u20133 dias"
          },
          {
            medMatch: ["hepavet"],
            bulaKey: "hepavet",
            label: "Hepavet (Dia 2+ / recupera\xE7\xE3o \xB7 ferro e B12)",
            text: "Bezerros: 5 mL \xB7 Adultos: 5\u201310 mL \xB7 IM ou SC, a cada 48h",
            schedule: "IM ou SC \xB7 Dia 2+, a cada 48h (2\u20133 doses)"
          }
        ],
        alert: "NUNCA aplique Pirosan junto com Izoot B12 ou Imizol (duplica toxicidade). NUNCA aplicar IV. N\xE3o indicado em vacas de leite p/ consumo humano (abate Izoot B12: 28d; Imizol: 241d)."
      }
    ]
  },
  {
    id: "tpb_prevencao",
    title: "2. Preven\xE7\xE3o contra Amarel\xE3o (TPB) & Vacina\xE7\xE3o \u2014 Santa Catarina",
    subtitle: "Diretrizes EPAGRI / UDESC-CAV / Embrapa \xB7 vacinas reais dispon\xEDveis em SC e manejo de vetores",
    combos: [
      {
        name: "Calend\xE1rio Preventivo de TPB em SC (sem vacina comercial de prateleira no Brasil)",
        kind: "preventive",
        items: [
          {
            medMatch: [],
            label: '1. Bezerros 0 a 9 meses ("vacina natural")',
            text: "Garantir colostro bom nas primeiras 6h e N\xC3O zerar 100% o carrapato nos bezerros. Carga baixa nessa fase gera imunidade natural duradoura; banhar at\xE9 limpar tudo cria adulto vulner\xE1vel no ver\xE3o."
          },
          {
            medMatch: [],
            label: "2. Controle estrat\xE9gico de carrapato (Primavera: out/nov)",
            text: "Come\xE7ar os banhos na primavera para quebrar a 1\xAA gera\xE7\xE3o antes de explodir em dez\u2013mar\xE7o. Fazer biocarrapaticidograma (EPAGRI/UDESC) para n\xE3o usar princ\xEDpio ativo com resist\xEAncia."
          },
          {
            medMatch: [],
            label: "3. Cortar Anaplasma mec\xE2nico (Ver\xE3o)",
            text: "Controlar mosca-dos-est\xE1bulos e mutuca (limpar sobras \xFAmidas de silagem, palha e esterco) e TROCAR AGULHA entre animais em vacinas e manejos \u2014 agulha compartilhada espalha Anaplasma no lote inteiro."
          },
          {
            medMatch: [],
            label: "4. Gado comprado / desmama com surto recorrente",
            text: "Alinhar com o m\xE9dico-veterin\xE1rio protocolo de quimioprofilaxia monitorada (imidocarb ou oxitetraciclina LA) na aclimata\xE7\xE3o. N\xE3o fazer subdoses cont\xEDnuas por conta pr\xF3pria."
          }
        ],
        alert: "N\xE3o existe vacina comercial industrial registrada no MAPA vendida em agropecu\xE1rias no Brasil contra TPB (Babesia + Anaplasma). Em SC, o inverno frio gera instabilidade enzo\xF3tica \u2014 por isso o manejo de bezerros + carrapato na primavera \xE9 a prote\xE7\xE3o principal.",
        sanitaryPresets: [
          {
            title: "Controle Estrat\xE9gico Carrapato (Primavera \u2014 1\xAA Gera\xE7\xE3o)",
            eventType: "ectoparasite",
            recurrenceDays: 21,
            note: "Protocolo SC (EPAGRI/UDESC): iniciar out/nov com princ\xEDpio ativo validado em biocarrapaticidograma; n\xE3o zerar 100% em bezerros 0\u20139m."
          }
        ]
      },
      {
        name: 'Vacinas Comerciais em SC para os OUTROS "Amarel\xF5es" (Diferenciais)',
        kind: "preventive",
        items: [
          {
            medMatch: [],
            label: "Vacina contra Leptospirose (polivalente)",
            text: "2 doses iniciais (intervalo 21\u201330 dias) + refor\xE7o a cada 6\u201312 meses. Causa icter\xEDcia aguda, febre e urina escura; muito favorecida por chuva e umidade em SC."
          },
          {
            medMatch: [],
            label: "Vacina Clostridial 10\u201311 cepas (com Clostridium haemolyticum)",
            text: "Primovacina\xE7\xE3o 2 doses (30 dias) + refor\xE7o anual (ou semestral em \xE1rea de desafio). Protege contra Hemoglobin\xFAria Bacilar, ligada a Fasciola hepatica em pastos \xFAmidos/baixadas de SC."
          },
          {
            medMatch: [],
            label: "Alerta de diagn\xF3stico diferencial (se n\xE3o responder em 24\u201348h)",
            text: "Chamar veterin\xE1rio para checar hemat\xF3crito (anemia cr\xEDtica pode exigir transfus\xE3o) e descartar Leptospirose, intoxica\xE7\xE3o por Senecio (maria-mole) ou Fasciolose."
          }
        ],
        sanitaryPresets: [
          {
            title: "Vacina Leptospirose (Polivalente)",
            eventType: "vaccine",
            recurrenceDays: 180,
            note: "Primovacina\xE7\xE3o: 2 doses com 21\u201330 dias. Refor\xE7o semestral/anual contra sorovares ict\xE9ricos (Pomona, Icterohaemorrhagiae, Hardjo)."
          },
          {
            title: "Vacina Clostridial 10\u201311 Cepas (c/ C. haemolyticum)",
            eventType: "vaccine",
            recurrenceDays: 365,
            note: "Previne Hemoglobin\xFAria Bacilar (amarel\xE3o/urina escura associada a Fasciola em baixadas \xFAmidas de SC)."
          }
        ]
      },
      {
        name: "Regras Sanit\xE1rias Espec\xEDficas de Santa Catarina (CIDASC / EPAGRI)",
        kind: "preventive",
        items: [
          {
            medMatch: [],
            label: "Febre Aftosa \u2014 PROIBIDO vacinar em SC",
            text: "Santa Catarina \xE9 zona livre de Febre Aftosa SEM vacina\xE7\xE3o. N\xE3o comprar nem aplicar vacina; manter a declara\xE7\xE3o cadastral do rebanho em dia na CIDASC para liberar GTA."
          },
          {
            medMatch: [],
            label: "Brucelose \u2014 B19 PROIBIDA em SC (s\xF3 RB51 se exigido)",
            text: "A vacina tradicional B19 \xE9 proibida em SC. S\xF3 se utiliza a cepa RB51 em situa\xE7\xF5es/propriedades determinadas pela CIDASC (foco ou crit\xE9rio oficial)."
          },
          {
            medMatch: [],
            label: "Raiva dos Herb\xEDvoros (\xE1reas com morcego / portaria CIDASC)",
            text: "Em propriedades de SC com hist\xF3rico de morcego hemat\xF3fago ou foco regional da CIDASC: vacinar a partir de 3\u20134 meses, refor\xE7o em 30 dias e refor\xE7o anual."
          }
        ],
        alert: "N\xE3o copie calend\xE1rios prontos de outros estados (MG/GO/MT): em SC a Aftosa e a Brucelose B19 s\xE3o proibidas pela CIDASC.",
        sanitaryPresets: [
          {
            title: "Vacina Raiva dos Herb\xEDvoros (se \xE1rea de risco CIDASC)",
            eventType: "vaccine",
            recurrenceDays: 365,
            note: "Protocolo SC (CIDASC): aplicar se houver ataque de morcego hemat\xF3fago ou exig\xEAncia regional (primovacina\xE7\xE3o 2 doses c/ 30 dias, depois anual)."
          }
        ]
      }
    ]
  },
  {
    id: "pneumonia",
    title: "3. Pneumonia / Doen\xE7a Respirat\xF3ria",
    subtitle: "Tosse, secre\xE7\xE3o no focinho, respira\xE7\xE3o ofegante, febre e orelha ca\xEDda",
    combos: [
      {
        name: "F\xF3rmula Principal",
        kind: "treatment",
        items: [
          {
            medMatch: ["floxiclin"],
            bulaKey: "floxiclin",
            label: "Floxiclin (1\xAA escolha para pulm\xE3o)",
            text: "1 mL / 40 kg \xB7 IM ou SC, 1x/dia por 3 a 5 dias (dividir >10 mL)",
            schedule: "IM ou SC \xB7 1x/dia por 3\u20135 dias \xB7 dividir >10 mL"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (se febre alta ou vaca prenhe)",
            text: "8 mL / 100 kg \xB7 IM, a cada 8\u201312h enquanto houver febre",
            schedule: "IM \xB7 a cada 8\u201312h se febre alta (seguro p/ prenhes)"
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "OU Dexa Calbos (APENAS n\xE3o-prenhes com falta de ar/edema)",
            text: "2,5 a 10 mL / animal \xB7 IM profunda, dose \xFAnica no 1\xBA dia",
            schedule: "IM profunda \xB7 dose \xFAnica 1\xBA dia (PROIBIDO em prenhes)",
            optional: true
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (energia e apetite)",
            text: "Bezerros: 5\u201312 mL \xB7 Adultos: 5\u201325 mL \xB7 IM/SC",
            schedule: "IM ou SC \xB7 suporte energ\xE9tico e apetite"
          }
        ]
      }
    ]
  },
  {
    id: "diarreia",
    title: "4. Diarreia / Curso em Bezerros e Recria",
    subtitle: "Fezes l\xEDquidas, f\xE9tidas ou com sangue, barriga encovada e desidrata\xE7\xE3o",
    combos: [
      {
        name: "1\xAA Linha \u2014 Bezerro 40 a 120 kg (sem febre muito alta)",
        kind: "treatment",
        items: [
          {
            medMatch: ["corta curso"],
            bulaKey: "corta_curso",
            label: "Corta Curso (antibi\xF3tico + segura o intestino)",
            text: "1 mL / 10 kg \xB7 IM, repetir em 24h (m\xE1x. 3 dias; dividir >10 mL)",
            schedule: "IM \xB7 repetir em 24h (m\xE1x. 3 dias) \xB7 dividir >10 mL"
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (toxinas bacterianas)",
            text: "5 a 25 mL (bezerro) \xB7 IM",
            schedule: "IM \xB7 suporte antit\xF3xico"
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (energia e apetite)",
            text: "5 a 12 mL \xB7 IM/SC",
            schedule: "IM ou SC \xB7 energia celular"
          }
        ]
      },
      {
        name: "2\xAA Linha \u2014 Diarreia grave (febre, sangue ou prostra\xE7\xE3o)",
        kind: "treatment",
        items: [
          {
            medMatch: ["floxiclin"],
            bulaKey: "floxiclin",
            label: "Floxiclin (bactericida forte)",
            text: "1 mL / 40 kg \xB7 IM, 1x/dia por 3 a 5 dias",
            schedule: "IM \xB7 1x/dia por 3\u20135 dias"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (tira c\xF3lica e febre)",
            text: "8 mL / 100 kg \xB7 IM",
            schedule: "IM \xB7 c\xF3lica e febre"
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (antit\xF3xico)",
            text: "5 a 25 mL (bezerro) \xB7 IM",
            schedule: "IM \xB7 prote\xE7\xE3o hep\xE1tica"
          }
        ],
        alert: "O que mata o bezerro \xE9 a desidrata\xE7\xE3o: soro hidratante oral (\xE1gua + eletr\xF3litos) \xE9 essencial."
      }
    ]
  },
  {
    id: "casco",
    title: "5. Podrid\xE3o de Casco / Frieira / Broca",
    subtitle: "Mancando forte, incha\xE7o entre as unhas, mau cheiro em piquetes \xFAmidos",
    combos: [
      {
        name: "Protocolo Casco",
        kind: "treatment",
        items: [
          {
            medMatch: ["tormicina la", "terramicina"],
            bulaKey: "tormicina_la",
            label: "Tormicina LA ou Terramicina LA",
            text: "1 mL / 10 kg \xB7 IM profunda, dose \xFAnica (repetir 72h se grave; m\xE1x. 10 mL/ponto)",
            schedule: "IM profunda \xB7 dose \xFAnica (repetir 72h se grave)"
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "Dexa Calbos (n\xE3o-prenhe e p\xE9 muito inchado)",
            text: "2,5 a 10 mL / animal \xB7 IM profunda, dose \xFAnica",
            schedule: "IM profunda \xB7 dose \xFAnica (PROIBIDO em prenhes)",
            optional: true
          }
        ],
        alert: "Lavar entre os cascos, aplicar antiss\xE9ptico e manter em local seco por 2\u20133 dias."
      }
    ]
  },
  {
    id: "umbigo",
    title: "6. Inflama\xE7\xE3o de Umbigo, Abscessos ou Feridas Infectadas",
    subtitle: "Onfaloflebite em bezerros ou feridas/abscessos com secre\xE7\xE3o",
    combos: [
      {
        name: "Protocolo Infec\xE7\xE3o Localizada",
        kind: "treatment",
        items: [
          {
            medMatch: ["floxiclin"],
            bulaKey: "floxiclin",
            label: "Floxiclin",
            text: "1 mL / 40 kg \xB7 IM, 1x/dia por 3\u20135 dias",
            schedule: "IM \xB7 1x/dia por 3\u20135 dias"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (se dor ou febre)",
            text: "8 mL / 100 kg \xB7 IM",
            schedule: "IM \xB7 se dor ou febre",
            optional: true
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "Dexa Calbos (incha\xE7o grande, n\xE3o-prenhes)",
            text: "2,5 a 10 mL / animal \xB7 IM profunda, dose \xFAnica",
            schedule: "IM profunda \xB7 dose \xFAnica (PROIBIDO em prenhes)",
            optional: true
          }
        ],
        alert: "No umbigo: drenar ponto maduro e lavar internamente com iodo 2% a 5%."
      }
    ]
  },
  {
    id: "intoxicacao",
    title: "7. Intoxica\xE7\xE3o Alimentar, Plantas T\xF3xicas ou Acidose",
    subtitle: "Maria-mole (Senecio), samambaia, mio-mio ou excesso de milho/ureia",
    combos: [
      {
        name: "Suporte Hep\xE1tico e Choque",
        kind: "treatment",
        items: [
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (carro-chefe absoluto)",
            text: "Bezerros: 5\u201325 mL \xB7 Adultos: 20\u201350 mL \xB7 IM ou IV lenta, 1x/dia por 3\u20135 dias",
            schedule: "IM ou IV lenta \xB7 1x/dia por 3\u20135 dias"
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (energia celular e r\xFAmen)",
            text: "Bezerros: 5\u201312 mL \xB7 Adultos: 5\u201325 mL \xB7 IM/SC/IV",
            schedule: "IM, SC ou IV \xB7 energia celular"
          },
          {
            medMatch: ["analget"],
            bulaKey: "analget",
            label: "Analget (c\xF3lica abdominal)",
            text: "8 mL / 100 kg \xB7 IM",
            schedule: "IM \xB7 se c\xF3lica abdominal",
            optional: true
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "Dexa Calbos (choque grave, n\xE3o-prenhe)",
            text: "2,5 a 10 mL / animal \xB7 IM profunda, dose \xFAnica",
            schedule: "IM profunda \xB7 choque grave (PROIBIDO em prenhes)",
            optional: true
          }
        ],
        alert: "N\xE3o confundir intoxica\xE7\xE3o com timpanismo espumoso (empanzinamento/barriga estufada): para gases usar antitimpanismo oral \xE0 base de simeticona (ex.: Timpanol Calbos ou Blo-Trol); para intoxica\xE7\xE3o hep\xE1tica, o carro-chefe \xE9 LiverTon."
      }
    ]
  },
  {
    id: "olho",
    title: '8. Ceratoconjuntivite Infecciosa ("Olho Branco" / Pinkeye)',
    subtitle: "Lacrimejamento intenso, olho fechado e mancha esbranqui\xE7ada na c\xF3rnea",
    combos: [
      {
        name: "Protocolo Ocular",
        kind: "treatment",
        items: [
          {
            medMatch: ["tormicina la", "terramicina"],
            bulaKey: "tormicina_la",
            label: "Tormicina LA ou Terramicina LA",
            text: "1 mL / 10 kg \xB7 IM profunda, dose \xFAnica",
            schedule: "IM profunda \xB7 dose \xFAnica (cobre 3\u20135 dias)"
          },
          {
            medMatch: ["dexa"],
            bulaKey: "dexa",
            label: "Dexa Calbos (inflama\xE7\xE3o severa, n\xE3o-prenhe)",
            text: "2,5 a 10 mL / animal \xB7 IM profunda, dose \xFAnica",
            schedule: "IM profunda \xB7 dose \xFAnica (PROIBIDO em prenhes)",
            optional: true
          }
        ]
      }
    ]
  },
  {
    id: "caido",
    title: "9. Animal Ca\xEDdo / Fraqueza P\xF3s-Parto / Recupera\xE7\xE3o",
    subtitle: "Suporte t\xF4nico completo ap\xF3s doen\xE7a pesada ou parto dif\xEDcil",
    combos: [
      {
        name: "F\xF3rmula T\xF4nica Completa",
        kind: "treatment",
        items: [
          {
            medMatch: ["perical"],
            bulaKey: "perical",
            label: "Perical B12 (c\xE1lcio + D2 + B12)",
            text: "Jovens: 20 mL \xB7 Adultos: 20\u201350 mL \xB7 IM ou SC",
            schedule: "IM ou SC \xB7 repetir ap\xF3s 5 dias se necess\xE1rio"
          },
          {
            medMatch: ["catol"],
            bulaKey: "catol",
            label: "Catol+ (f\xF3sforo org\xE2nico + B12)",
            text: "Bezerros: 5\u201312 mL \xB7 Adultos: 5\u201325 mL \xB7 IM/SC",
            schedule: "IM ou SC \xB7 energia e apetite"
          },
          {
            medMatch: ["liverton"],
            bulaKey: "liverton",
            label: "LiverTon (suporte hep\xE1tico)",
            text: "Bezerros: 5\u201325 mL \xB7 Adultos: 20\u201350 mL \xB7 IM",
            schedule: "IM ou IV lenta \xB7 prote\xE7\xE3o hep\xE1tica"
          },
          {
            medMatch: ["hepavet"],
            bulaKey: "hepavet",
            label: "Hepavet (ferro + B12)",
            text: "Bezerros: 5 mL \xB7 Adultos: 5\u201310 mL \xB7 IM/SC",
            schedule: "IM ou SC \xB7 antian\xEAmico"
          }
        ],
        alert: "N\xE3o aplicar Perical B12 no mesmo dia/hor\xE1rio de Oxitetraciclinas (Tormicina/Terramicina)."
      }
    ]
  }
];
var ESTRATEGIAS = [
  {
    title: "1. Amarel\xE3o (TPB): Por que N\xC3O trocar Tormicina por Floxiclin",
    badge: "Cr\xEDtico",
    badgeType: "low",
    html: "<ul><li><strong>Pirosan</strong> s\xF3 mata <em>Babesia</em> (zero a\xE7\xE3o em <em>Anaplasma</em>).</li><li><strong>Floxiclin 10%</strong> na dose padr\xE3o de bula (<code>1 mL/40 kg = 2,5 mg/kg</code>) <strong>n\xE3o segura Anaplasma</strong> (diferente do <em>Kinetomax</em> que usa <code>7,5 mg/kg</code> em bula) e a pr\xF3pria bula alerta para evitar uso concomitante com solu\xE7\xF5es contendo <strong>ferro</strong> (<em>Hepavet</em>).</li><li><strong>Use no amarel\xE3o (marcas da sua farm\xE1cia em SC):</strong> <strong>Pirosan + Tormicina LA</strong> (<code>1 mL/10 kg</code>) <em>OU</em> <strong>Izoot B12</strong> sozinho <strong>EXCLUSIVAMENTE SC</strong> no pesco\xE7o (<code>1 mL/40 kg</code>, nunca IM/IV e nunca junto com Pirosan) + <strong>LiverTon</strong> desde o Dia 1 e <strong>Hepavet</strong> em local/hor\xE1rio separado (Dia 2+).</li></ul>"
  },
  {
    title: "2. Fam\xEDlia das Tetraciclinas (4 rem\xE9dios semelhantes)",
    badge: "Economia",
    badgeType: "ok",
    html: "<p><strong>Tormicina 100 + Tormicina LA + Terramicina + Corta Curso</strong> s\xE3o todos da fam\xEDlia das tetraciclinas. N\xE3o precisa comprar mais oxitetraciclina por um bom tempo.</p><p><strong>Prioridade:</strong> use primeiro a <strong>Tormicina 100</strong> (oxida/vence mais r\xE1pido ap\xF3s aberta) e guarde a <strong>Tormicina LA / Terramicina LA</strong> para casos de dose \xFAnica (como anaplasmose).</p>"
  },
  {
    title: "3. Reposi\xE7\xE3o inteligente dos frascos no vermelho",
    badge: "Compras",
    badgeType: "warn",
    html: "<ul><li><strong>Izoot B12 vs Imizol:</strong> ao repor, compre <strong>Izoot B12</strong> (28 dias de car\xEAncia de abate contra 241 dias do Imizol; ambos n\xE3o indicados p/ vacas de leite em produ\xE7\xE3o).</li><li><strong>Catol+:</strong> vale muito repor frasco de 100 mL ou 250 mL, pois entra em quase toda recupera\xE7\xE3o.</li><li><strong>Tribissen:</strong> opcional repor se quiser sulfa coringa; <strong>Floxiclin</strong> e <strong>Corta Curso</strong> j\xE1 cobrem a maioria dos quadros bacterianos gerais.</li><li><strong>Landic:</strong> sem pressa de repor pela car\xEAncia alt\xEDssima (357 dias na bula nova).</li></ul>"
  },
  {
    title: "4. Lacunas na prateleira \u2014 Equivalentes f\xE1ceis de achar em SC",
    badge: "Lacunas SC",
    badgeType: "low",
    html: "<ul><li><strong>Anti-inflamat\xF3rio N\xC3O-corticoide (AINE, seguro em prenhes):</strong> <em>Maxicam 2%</em> (Ourofino \xB7 Meloxicam) ou <em>Banamine</em> (MSD) / <em>Desflan</em> (Ourofino \xB7 Flunixin, s\xF3 gado de corte). Substituem <em>Flanaliv Duo / Flunixin Chemitec</em>.</li><li><strong>Penicilina + Estreptomicina (Leptospirose e infec\xE7\xF5es agudas):</strong> <em>Penfort PPU</em> (Ourofino), <em>Pencivet Plus PPU</em> (MSD), <em>Agrovet Plus</em> (Elanco) ou <em>Pentabi\xF3tico</em> (Zoetis).</li><li><strong>Hidrata\xE7\xE3o + Timpanismo:</strong> <em>Ringer com Lactato 500 mL</em> + hidratante oral com eletr\xF3litos (<em>Glutellac / Biohidran / Hidravet</em>) + antitimpanismo oral (<em>Timpanol Calbos / Blo-Trol</em> \u2014 substitui <em>Ruminol</em>). Se tiver vacas parindo, adicionar 1 frasco de c\xE1lcio IV 500 mL (<em>Calphon / C\xE1lcio Calbos</em>).</li><li><strong>Ceftiofur (opcional s\xF3 p/ p\xF3s-parto/\xFAtero/leite):</strong> <em>Lactofur</em> (Ourofino \xB7 car\xEAncia zero abate / 0\u201331 h leite) ou <em>Excede</em> (Zoetis) \u2014 substituem <em>Resfur CCFA</em>.</li></ul>"
  },
  {
    title: "5. Confer\xEAncia r\xE1pida do estoque",
    badge: "Dica",
    badgeType: "",
    html: "<ul><li><strong>LiverTon:</strong> confira o r\xF3tulo do lote atual quanto \xE0 car\xEAncia e se s\xE3o dois frascos de 100 mL ou um de 100 mL.</li><li><strong>Analget:</strong> frasco de 50 mL \u2014 se preferir a barra em 100%, edite a escala total para <code>50 ml</code>.</li></ul>"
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
function fmtMlVal(n) {
  const rounded = Math.round(n * 10) / 10;
  return String(rounded).replace(".", ",");
}
function calculateDoseForWeight(bula, weightKg) {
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
      mode: "band"
    };
  }
  if (bula.fixedMl !== void 0 && bula.fixedMl > 0) {
    const ml = Math.round(bula.fixedMl * 10) / 10;
    return {
      recommendedMl: ml,
      label: `${fmtMlVal(ml)} ml`,
      maxPerSiteMl,
      injectionSites: Math.max(1, Math.ceil(ml / maxPerSiteMl)),
      mode: "fixed"
    };
  }
  if (bula.ratePerKg) {
    let raw = w * bula.ratePerKg;
    const isClamped = bula.minMl !== void 0 || bula.maxMl !== void 0;
    if (bula.minMl !== void 0) raw = Math.max(bula.minMl, raw);
    if (bula.maxMl !== void 0) raw = Math.min(bula.maxMl, raw);
    const ml = Math.round(raw * 10) / 10;
    return {
      recommendedMl: ml,
      label: `${fmtMlVal(ml)} ml`,
      maxPerSiteMl,
      injectionSites: Math.max(1, Math.ceil(ml / maxPerSiteMl)),
      mode: isClamped ? "scaled_range" : "linear"
    };
  }
  if (bula.rateMin !== void 0 && bula.rateMax !== void 0) {
    const mid = Math.round((bula.rateMin + bula.rateMax) / 2 * 10) / 10;
    return {
      recommendedMl: null,
      label: `${fmtMlVal(bula.rateMin)} a ${fmtMlVal(bula.rateMax)} ml`,
      maxPerSiteMl,
      injectionSites: Math.max(1, Math.ceil(mid / maxPerSiteMl)),
      mode: "range"
    };
  }
  return { recommendedMl: null, label: "Dose fixa / faixa", maxPerSiteMl, injectionSites: 1, mode: "range" };
}
function resolveBulaForFormulaItem(item) {
  if (item.bulaKey) {
    const exact = findBulaForMed(item.bulaKey);
    if (exact) return exact;
  }
  for (const m of item.medMatch || []) {
    const found = findBulaForMed(m);
    if (found) return found;
  }
  return void 0;
}
function calculateFormulaItemDose(item, weightKg) {
  const bula = resolveBulaForFormulaItem(item) || null;
  if (!bula) return { bula: null, calc: null };
  return { bula, calc: calculateDoseForWeight(bula, weightKg) };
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
  if (families.has("diminazeno") && families.has("fluoroquinolona")) {
    alerts.push({
      severity: "warning",
      code: "PIROSAN_FLOX",
      title: "TPB / Amarel\xE3o: Floxiclin n\xE3o substitui Tormicina",
      message: "Pirosan s\xF3 mata Babesia e o Floxiclin na dose padr\xE3o (2,5 mg/kg) n\xE3o segura Anaplasma. Prefira Pirosan + Tormicina LA (ou Izoot B12 sozinho, sem Pirosan)."
    });
  }
  if (families.has("fluoroquinolona") && families.has("ferro_tonico")) {
    alerts.push({
      severity: "warning",
      code: "FLOX_IRON",
      title: "Aten\xE7\xE3o de bula: Enrofloxacina \xD7 Ferro",
      message: "A bula do Floxiclin alerta para evitar uso concomitante com solu\xE7\xF5es contendo ferro (Hepavet/Ferrodex). Aplique em locais/hor\xE1rios separados."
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
  calculateFormulaItemDose,
  checkClinicalAlerts,
  findBulaForMed,
  normalizeText,
  resolveBulaForFormulaItem
};
