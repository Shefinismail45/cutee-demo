// PUBLIC WEB DEMO: made-up names, numbers and prices. The real app will load this from the app master (FieldAssist + our Excel).
var USERS = [
  { name: 'Arun K (SO01)', pos: 'TSE', mgr: 'Charles T (TSM01)', terr: 'Alappuzha' },
  { name: 'Binu S (SO02)', pos: 'TSE', mgr: 'Charles T (TSM01)', terr: 'Alappuzha' },
  { name: 'Charles T (TSM01)', pos: 'TSM', mgr: 'Fazil M (ASM01)', terr: 'Alappuzha' },
  { name: 'Dev R (SO03)', pos: 'TSE', mgr: 'Eldho P (TSM02)', terr: 'Kollam' },
  { name: 'Eldho P (TSM02)', pos: 'TSM', mgr: 'Fazil M (ASM01)', terr: 'Kollam' },
  { name: 'Fazil M (ASM01)', pos: 'ASM', mgr: '[RSM name]', terr: 'Kerala South' },
  { name: 'Gopan V (ASM02)', pos: 'ASM', mgr: '[RSM name]', terr: 'Kerala North' },
  { name: '[RSM name] (RSM)', pos: 'RSM', mgr: 'Management', terr: 'Kerala' }
];
var ROLES = [['TSE', 'Sales executive'], ['TSM', 'Territory manager'], ['ASM', 'Area manager'], ['RSM', 'Regional manager']];
var DISTS = [
  { name: 'Amala Agencies', place: 'Arookkutty', tse: 'Arun K (SO01)', tsm: 'Charles T (TSM01)', contact: 'Faisal', phone: '9000010001' },
  { name: 'Harsha Agencies', place: 'Pathirapally', tse: 'Arun K (SO01)', tsm: 'Charles T (TSM01)', contact: 'Rajan', phone: '9000010002' },
  { name: 'MK Agencies', place: 'Chettikulangara', tse: 'Arun K (SO01)', tsm: 'Charles T (TSM01)', contact: 'Vinod', phone: '9000010003' },
  { name: 'Sea Line Agencies', place: 'Cherthala', tse: 'Arun K (SO01)', tsm: 'Charles T (TSM01)', contact: 'Shaji', phone: '9000010004' },
  { name: 'KP Associates', place: 'Kalarcode', tse: 'Binu S (SO02)', tsm: 'Charles T (TSM01)', contact: 'Dileep', phone: '9000010005' },
  { name: 'Prism Agencies', place: 'Mannar', tse: 'Binu S (SO02)', tsm: 'Charles T (TSM01)', contact: 'Prakash', phone: '9000010006' },
  { name: 'Sankara Traders', place: 'Alappuzha', tse: 'Binu S (SO02)', tsm: 'Charles T (TSM01)', contact: 'Shankar', phone: '9000010007' },
  { name: 'Anu Agencies', place: 'Kollam', tse: 'Dev R (SO03)', tsm: 'Eldho P (TSM02)', contact: 'Aji', phone: '9000010008' },
  { name: 'Kiran Stores', place: 'Karunagapally', tse: 'Dev R (SO03)', tsm: 'Eldho P (TSM02)', contact: 'Biju', phone: '9000010009' },
  { name: 'Valley Mart', place: 'Kundara', tse: 'Dev R (SO03)', tsm: 'Eldho P (TSM02)', contact: 'Mathew', phone: '9000010010' }
];
var V70 = ['Sandal 70GM', 'Haldi Manjal 70GM', 'Milky Almond 70GM', 'Olive Sona 70GM', 'Silky Skin 70GM', 'Papaya Fruit Mix 70GM', 'Herbow 70GM', 'Jasmine Shower 70GM', 'Lavender 70GM', 'Mint Lime 70GM', 'White Zaffron 70GM'];
var V100 = ['Sandal 100GM', 'Haldi Manjal 100GM', 'Milky Almond 100GM', 'Olive Sona 100GM', 'Silky Skin 100GM', 'Papaya Fruit Mix 100GM', 'Herbow 100GM', 'Lavender Bloom 100GM', 'Gulfee Oudh 100GM', 'White Zaffron 100GM'];
var PACKS = [
  ['Cutee 50GM (Rs10)', 1856.35, 288, ['Lemon & Mint 50GM', 'Swarna Champa 50GM', 'White Bloom 50GM']],
  ['Cutee 70GM (Rs20)', 1540.05, 120, V70],
  ['Cutee 100GM (Rs28)', 1691.98, 100, V100],
  ['Cutee International 100GM', 2168.69, 100, ['Lavender International', 'Olive Sona International', 'Silky Skin International', 'White International']],
  ['Cutee Combo 400GM', 1860.80, 30, null],
  ['Femina 80GM', 660.77, 120, null],
  ['Femina 400GM', 1099.04, 50, null],
  ['Fomee 100GM', 676.51, 120, null],
  ['Fomee 200GM', 869.65, 80, null],
  ['Fomee 400GM', 937.80, 50, null],
  ['Fomee 800GM', 906.00, 25, null],
  ['Fomee Liquid 50ML', 1744.63, 288, ['Blue 50ML', 'Pink 50ML']],
  ['Glaze On 1.5KG', 755.67, 12, null],
  ['Glaze On 3KG', 776.11, 6, null],
  ['Hand Wash 200ML', 1578.61, 24, ['Combo (1+1)', 'Lavender (1+1)', 'Sandal (1+1)']],
  ['Glow Bee', 1314.21, 480, null]
];
// Dummy distributor details (address as on GM bill - placeholders)
var DIST_INFO = {
  'Amala Agencies': { addr: 'Arookkutty, Alappuzha', gstin: '32AAAAA0000A1Z5' }
};
// Dummy "last count" (previous count) in pieces, by pack index
var LAST_COUNT = { 0: 864, 1: 960, 2: 700, 3: 300, 4: 60, 5: 240, 7: 360, 9: 100, 14: 48 };
// Dummy distributor app logins (phase 2). Real numbers will come from the app master.
var DIST_USERS = [
  { phone: '9000000001', dist: 'Amala Agencies', asm: 'Fazil M (ASM01)' },
  { phone: '9000000002', dist: 'KP Associates', asm: 'Fazil M (ASM01)' },
  { phone: '9000000003', dist: 'Anu Agencies', asm: 'Fazil M (ASM01)' }
];
var TEST_SETUP_CODE = '482913'; // test build: one code for all; the real app makes one per number
