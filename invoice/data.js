// DEMO masters only: real pack names, but prices, S.S., distributor, TSE and ASM names are made up.
// Load the real lists in the app: Masters > Data > Import from Excel (choose an SS_Invoice_<MON>_<YY>.xlsx file).
// The app copies these once into its own storage; after that, Masters in the app is the source.
// excel = the pack heading used in the SS_Invoice Excel file (Products sheet, column B). Order = column order in Invoice Entry.

// Variants per pack (same names as the dispatch app). Entering variants on a bill is optional.
window.START_VARIANTS = {
  C50: ['WHITE BLOOM', 'SWARNA CHAMPA', 'LEMON & MINT'],
  C70: ['SANDAL', 'HALDI MANJAL', 'PAPAYA FRUIT MIX', 'MILKY ALMOND', 'LAVENDER', 'WHITE ZAFFRON', 'SILKY SKIN', 'JASMINE SHOWER', 'OLIVE SONA', 'MINT LIME', 'HERBOW'],
  C100: ['SANDAL', 'HALDI MANJAL', 'PAPAYA FRUIT MIX', 'WHITE ZAFFRON', 'MILKY ALMOND', 'OLIVE SONA', 'GULFEE OUDH', 'HERBOW', 'LAVENDER BLOOM', 'SILKY SKIN'],
  CINT: ['WHITE', 'LAVENDER', 'OLIVE SONA', 'SILKY SKIN'],
  HW200: ['SANDAL (1+1)', 'LAVENDER (1+1)', 'COMBO (1+1)'],
  FLD50: ['BLUE', 'PINK']
};

window.START_PRODUCTS = [
  // [id, pack name shown in the app, name in Excel, demo price per case, pieces per case, MRP]
  ['C50', 'CUTEE 50 GM', 'Cutee 50GM', 1100, 288, 10],
  ['C70', 'CUTEE 70 GM', 'Cutee 70GM', 900, 120, 20],
  ['C100', 'CUTEE 100 GM', 'Cutee 100GM', 1000, 100, 28],
  ['CINT', 'CUTEE INTERNATIONAL 100 GM', 'Cutee International 100GM', 1200, 100, 35],
  ['CCOMBO', 'CUTEE COMBO 100 GM X 4', 'Cutee COMBO 400GM', 1100, 30, 102],
  ['FEM80', 'FEMINA 80 GM', 'Femina 80GM', 400, 120, 10],
  ['FEM400', 'FEMINA 400 GM', 'Femina 400GM', 700, 50, 49],
  ['GLZ15', 'GLAZE ON 1.5 KG', 'Glaze On 1.5KG', 450, 12, 99],
  ['GLZ3', 'GLAZE ON 3 KG', 'Glaze On 3KG', 450, 6, 199],
  ['FOM100', 'FOMEE 100 GM', 'Fomee 100GM', 400, 120, 10],
  ['FOM200', 'FOMEE 200 GM', 'Fomee 200GM', 500, 80, 20],
  ['FOM400', 'FOMEE 400 GM', 'Fomee 400GM', 550, 50, 30],
  ['FOM800', 'FOMEE 800 GM', 'Fomee 800GM', 550, 25, 59],
  ['GLOWBEE', 'GLOW BEE CAR SHAMPOO', 'Glow Bee', 800, 480, 5],
  ['HW200', 'CUTEE HAND WASH 200 ML', 'Hand Wash 200ML', 900, 24, 98],
  ['FLD50', 'FOMEE LIQUID DETERGENT 50 ML', 'Fomee Liquid Detergent', 1000, 288, 10]
].map(function (r) { return { id: r[0], name: r[1], excel: r[2], rate: r[3], pcs: r[4], mrp: r[5], active: true, variants: (window.START_VARIANTS[r[0]] || []).slice() }; });

window.START_SS = [
  ['S1', 'SUPER STOCKIST ONE', 'Area 1'],
  ['S2', 'SUPER STOCKIST TWO', 'Area 2'],
  ['S3', 'SUPER STOCKIST THREE', 'Area 3'],
  ['S4', 'SUPER STOCKIST FOUR', 'Area 4'],
  ['S5', 'SUPER STOCKIST FIVE', 'Area 5']
].map(function (r) { return { id: r[0], name: r[1], area: r[2], active: true }; });

window.START_DISTS = (function () {
  var out = [];
  for (var i = 1; i <= 20; i++) {
    var n = (i < 10 ? '0' : '') + i, s = 'S' + (((i - 1) % 5) + 1);
    var t = ((i - 1) % 12) + 1;   // 12 demo TSEs: TSE 01..12 -> TSM (2 TSEs each) -> ASM (2 TSMs each)
    out.push({ id: 'D' + n, name: 'DEMO AGENCIES ' + n, territory: 'Town ' + String.fromCharCode(64 + ((i - 1) % 5) + 1), ssId: s, tse: 'TSE ' + (t < 10 ? '0' : '') + t, code: '', asm: ['ASM NORTH', 'ASM CENTRAL', 'ASM SOUTH'][Math.floor((t - 1) / 4)], active: true });
  }
  return out;
})();

window.START_ASMS = ['ASM NORTH', 'ASM CENTRAL', 'ASM SOUTH'];

// DEMO sales team for Scheme and coupon: 3 ASMs, 2 TSMs each, 2 TSEs each (Shefin 23 Dec: "lets follow this").
window.START_TEAM = (function () {
  var tsms = [], tses = [];
  for (var i = 1; i <= 6; i++) {
    tsms.push({ name: 'TSM ' + i, asm: window.START_ASMS[Math.floor((i - 1) / 2)], territory: 'Territory ' + i });
    for (var j = 1; j <= 2; j++) { var t = (i - 1) * 2 + j; tses.push({ name: 'TSE ' + (t < 10 ? '0' : '') + t, tsm: 'TSM ' + i, hq: 'HQ ' + t }); }
  }
  return { tsms: tsms, tses: tses };
})();

// Scheme plan used when a month is started and no earlier month has one (DEMO numbers: the Company changes them in the app).
// [pack id, slab as on the coupon, coupon?, invoice claim?, free pcs per claim]
window.START_PLAN = [
  ['C70', '3 case', true, false, 6], ['C70', '5 case', true, false, 15], ['C70', '10 case', true, false, 40], ['C70', '25 case', true, true, 180], ['C70', '50 case', false, true, 400],
  ['C100', '3 case', true, false, 6], ['C100', '5 case', true, false, 12], ['C100', '10 case', true, false, 30], ['C100', '25 case', true, true, 112],
  ['CCOMBO', '5 case', true, false, 10], ['CCOMBO', '10 case', true, false, 30]
];

// free goods on a bill (price Rs 0 on the bill)
window.FREE_TYPES = ['Scheme free', 'Coupon scheme', 'Damage replacement', 'Sample', 'Other'];
