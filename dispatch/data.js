// DEMO masters: real product names, but rates and S.S. names are made up.
// Load the real ones in the app: Masters > Data > Import masters (choose a Dispatch_<MON>-<YYYY>.xlsx).
// The app copies these once into its own storage; after that, Masters in the app is the source.
// excel = product name used in the Dispatch_<MON>.xlsx file; code / code2 = codes in that file (Excel only, never shown as names).

window.START_PRODUCTS = (function () {
  var list = [];
  function add(group, rate, pcs, items) {
    items.forEach(function (it) {
      list.push({ id: it[0].replace(/[ .]/g, '').toUpperCase(), group: group, name: it[1], excel: it[2], code: it[0], code2: it[3] || '', pcs: pcs, rate: rate, active: true });
    });
  }
  add('CUTEE 100 GM', 1000, 100, [
    ['100 SAN', 'SANDAL', 'SANDAL 100GM'], ['100 HM', 'HALDI MANJAL', 'HALDI MANJAL 100GM', '100 HAL'],
    ['100 PP', 'PAPAYA FRUIT MIX', 'PAPAYA FRUIT MIX 100GM'], ['100 WZ', 'WHITE ZAFFRON', 'WHITE ZAFFRON 100GM'],
    ['100 MA', 'MILKY ALMOND', 'MILKY ALMOND 100GM'], ['100 OS', 'OLIVE SONA', 'OLIVE SONA 100GM', '100 OLIVE'],
    ['100 OUD', 'GULFEE OUDH', 'GULFEE OUDH 100GM'], ['100 HER', 'HERBOW', 'HERBOW 100GM'],
    ['100 LAV', 'LAVENDER BLOOM', 'LAVENDER BLOOM 100GM'], ['100 SS', 'SILKY SKIN', 'SILKY SKIN 100GM']]);
  add('CUTEE 70 GM', 900, 120, [
    ['70 SAN', 'SANDAL', 'SANDAL 70GM'], ['70 HM', 'HALDI MANJAL', 'HALDI MANJAL 70GM', '70 HAL'],
    ['70 PP', 'PAPAYA FRUIT MIX', 'PAPAYA FRUIT MIX 70GM'], ['70 MA', 'MILKY ALMOND', 'MILKY ALMOND 70GM'],
    ['70 LAV', 'LAVENDER', 'LAVENDER 70GM'], ['70 WZ', 'WHITE ZAFFRON', 'WHITE ZAFFRON 70GM'],
    ['70 SS', 'SILKY SKIN', 'SILKY SKIN 70GM'], ['70 JAS', 'JASMINE SHOWER', 'JASMINE SHOWER 70GM'],
    ['70 OS', 'OLIVE SONA', 'OLIVE SONA 70GM', '70 OLIVE'], ['70 ML', 'MINT LIME', 'MINT LIME 70GM'],
    ['70 HER', 'HERBOW', 'HERBOW 70GM']]);
  add('INTERNATIONAL 100 GM', 1200, 100, [
    ['INT W', 'WHITE', 'WHITE INTERNATIONAL 100G', 'INT WHITE'], ['INT LAV', 'LAVENDER', 'LAVENDER INTERNATIONAL 100G'],
    ['INT OS', 'OLIVE SONA', 'OLIVE SONA INTERNATIONAL 100G', 'INT OLIVE'], ['INT SS', 'SILKY SKIN', 'SILKY SKIN INTERNATIONAL 100G']]);
  add('CUTEE 50 GM', 1100, 288, [
    ['50 WB', 'WHITE BLOOM', 'WHITE BLOOM 50GM'], ['50 SC', 'SWARNA CHAMPA', 'SWARNA CHAMPA 50GM'],
    ['50 LEM', 'LEMON & MINT', 'LEMON & MINT 50GM', '50 ML']]);
  add('COMBO 100 GM X 4', 1000, 30, [['COMBO', 'COMBO 100 GM X 4', 'CUTEE COMBO 100GM x 4', '100 COMBO']]);
  add('CUTEE HAND WASH 200 ML', 900, 24, [
    ['HW SAN', 'SANDAL (1+1)', 'HW SANDAL 200ML (1+1)'], ['HW LAV', 'LAVENDER (1+1)', 'HW LAVENDER 200ML (1+1)'],
    ['HW COMBO', 'COMBO (1+1)', 'HW COMBO 200ML (1+1)']]);
  add('GLOW BEE CAR SHAMPOO', 800, 480, [['GB', 'GLOW BEE CAR SHAMPOO', 'GLOWBEE CAR SHAMPOO Rs5', 'GLOW BEE']]);
  add('FEMINA', 500, 120, [['FEM 80', 'FEMINA 80 GM', 'FEMINA 80 GM']]);
  add('FEMINA', 500, 50, [['FEM 400', 'FEMINA 400 GM', 'FEMINA 400 GM']]);
  add('GLAZON', 600, 12, [['GLZ 1.5', 'GLAZON 1.5 KG', 'GLAZON 1.5 KG']]);
  add('GLAZON', 600, 6, [['GLZ 3', 'GLAZON 3 KG', 'GLAZON 3 KG']]);
  add('FOMEE', 550, 120, [['FOM 100', 'FOMEE 100 GM', 'FOMEE 100 GM']]);
  add('FOMEE', 550, 80, [['FOM 200', 'FOMEE 200 GM', 'FOMEE 200 GM']]);
  add('FOMEE', 550, 50, [['FOM 400', 'FOMEE 400 GM', 'FOMEE 400 GM']]);
  add('FOMEE', 550, 25, [['FOM 800', 'FOMEE 800 GM', 'FOMEE 800 GM']]);
  add('FOMEE LIQUID DETERGENT 50 ML', 1000, 288, [
    ['LQ BLUE', 'BLUE', 'FOMEE LIQUID DETERGENT BLUE 50ML', 'DL BLUE'], ['LQ PINK', 'PINK', 'FOMEE LIQUID DETERGENT PINK 50ML', 'DL PINK']]);
  return list;
})();

// [name, region, code in Excel file, other code] - DEMO names
window.START_SS = [
  ['SUPER STOCKIST ONE', 'Kerala', 'SS1', ''], ['SUPER STOCKIST TWO', 'Kerala', 'SS2', ''],
  ['SUPER STOCKIST THREE', 'Kerala', 'SS3', ''], ['SUPER STOCKIST FOUR', 'Kerala', 'SS4', ''],
  ['SUPER STOCKIST FIVE', 'Kerala', 'SS5', ''], ['SUPER STOCKIST SIX', 'Kerala', 'SS6', ''],
  ['OUTSIDE STOCKIST ONE', 'Karnataka', 'OS1', '']
].map(function (s, i) { return { id: 'S' + (i + 1), name: s[0], region: s[1], code: s[2], code2: s[3], active: true }; });

window.START_VEHICLES = ['KL 00 AA 0001', 'KL 00 AA 0002'];

window.FREE_TYPES = ['Primary scheme', 'Coupon scheme', 'Damage', 'Sample', 'Poster/Display', 'Other'];
