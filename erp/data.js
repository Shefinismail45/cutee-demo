// DEMO data only. Made-up names, numbers and codes.
window.DEMO = {
  roles: [
    ['admin','Admin'],['md','MD'],['rsm','RSM'],['asm','ASM'],['tsm','TSM'],['tse','TSE'],
    ['dist','Distributor'],['gm','GM office'],['disp','Dispatch'],['drv','Driver']
  ],
  // login: 'google' = office (company Google mail), 'phone' = phone number + PIN
  people: [
    {code:'AD01', name:'Admin Demo',      role:'admin', phone:'9000000001', email:'admin@demo-cutee.com', mgr:'',     area:'Head office', pin:'1111', status:'active'},
    {code:'MD01', name:'MD Demo',         role:'md',    phone:'9000000002', email:'md@demo-cutee.com',    mgr:'',     area:'Head office', pin:'1111', status:'active'},
    {code:'GM01', name:'GM Office Demo',  role:'gm',    phone:'9000000003', email:'gm@demo-cutee.com',    mgr:'AD01', area:'Head office', pin:'1111', status:'active'},
    {code:'DS01', name:'Dispatch Demo',   role:'disp',  phone:'9000000004', email:'dispatch@demo-cutee.com', mgr:'GM01', area:'Godown', pin:'1111', status:'active'},
    {code:'RS01', name:'RSM Demo',        role:'rsm',   phone:'9000000010', email:'rsm@demo-cutee.com',   mgr:'MD01', area:'Kerala',      pin:'1234', status:'active'},
    {code:'AS01', name:'ASM Demo North',  role:'asm',   phone:'9000000011', email:'asm.north@demo-cutee.com', mgr:'RS01', area:'North zone', pin:'1234', status:'active', invAsm:'ASM NORTH'},
    {code:'TM01', name:'TSM Demo A',      role:'tsm',   phone:'9000000012', email:'',  mgr:'AS01', area:'District A', pin:'1234', status:'active'},
    {code:'SO101',name:'TSE Demo A',      role:'tse',   phone:'9000000013', email:'',  mgr:'TM01', area:'Beat group A1', pin:'1234', status:'active'},
    {code:'SO102',name:'TSE Demo B',      role:'tse',   phone:'9000000014', email:'',  mgr:'TM01', area:'Beat group A2', pin:'1234', status:'active'},
    {code:'DB01', name:'Demo Agencies',   role:'dist',  phone:'9000000020', email:'',  mgr:'AS01', area:'Town A', pin:'1234', status:'active'},
    {code:'DR01', name:'Driver Demo',     role:'drv',   phone:'9000000030', email:'',  mgr:'GM01', area:'Vehicle 1001', pin:'1234', status:'active'}
  ],
  // A FieldAssist change waiting for the next sync: TSE Demo A left, number given to a new TSE.
  faPending: { left:'SO101', newPerson:{code:'SO120', name:'TSE Demo New', role:'tse', phone:'9000000013', email:'', mgr:'TM01', area:'Beat group A1', pin:'', status:'active'} },
  distributors: [
    ['DB01','Demo Agencies','Town A','9000000020','Demo S.S. One'],
    ['DB02','Sample Traders','Town B','9000000021','Demo S.S. One'],
    ['DB03','Test Distributors','Town C','','Demo S.S. Two']
  ],
  ss: [['SS01','Demo S.S. One','Kerala','DSO/'],['SS02','Demo S.S. Two','Kerala','DST-']],
  products: [
    ['CUTEE 100 GM','Pack','4 variants'],['CUTEE 70 GM','Pack','4 variants'],['CUTEE 50 GM','Pack','3 variants'],
    ['CUTEE INTERNATIONAL 100 GM','Pack','2 variants'],['CUTEE COMBO 100 GM X 4','Pack','1 variant'],['CUTEE HAND WASH 200 ML','Pack','2 variants']
  ],
  vehicles: [['1001','Pickup','Pollution: 28 Dec 2026'],['1002','Truck','Insurance: 15 Mar 2027']],
  modules: [
    {id:'home', g:'Start', name:'Home'},
    {id:'stock', g:'Daily entry', name:'Stock count', dev:'Phone', status:'Mockup done', link:'https://claude.ai/artifact/9uN8JqYPwsMTeBoKoBa89A', linkText:'Open the stock app mockup (needs your Claude login)',
      who:'TSE counts, TSM verifies. Distributor counts, ASM verifies. RSM views.', does:'Mid-month and month-end distributor stock: photo, boxes + pieces per pack, verify, then Share PDF.'},
    {id:'inv', g:'Daily entry', name:'P2 invoices', dev:'PC + phone', status:'Connected demo', embed:'inv', link:'../invoice/', linkText:'Open the invoice demo',
      who:'GM enters S.S. bills on PC. ASM cross-checks on phone.', does:'Each S.S. to distributor bill: billed, free and without-bill goods. Company vs ASM match.'},
    {id:'disp', g:'Daily entry', name:'Dispatch', dev:'PC', status:'Connected demo', embed:'disp', link:'../dispatch/', linkText:'Open the dispatch demo',
      who:'Dispatch person', does:'Godown to S.S. loads with vehicle, invoice, boxes, and free goods by scheme month and type.'},
    {id:'trip', g:'Daily entry', name:'Driver trips', dev:'Phone', status:'Mockup done', link:'https://claude.ai/artifact/VzsNfwPeTneBEvSTpBHZv8', linkText:'Open the driver trip mockup (needs your Claude login)',
      who:'Drivers enter. GM or admin ticks against the notebook.', does:'Start/end trip with odometer photo, fuel by petrol card, challans, vehicle papers with expiry alerts.'},
    {id:'sch', g:'Daily entry', name:'Schemes and coupons', dev:'PC', status:'Connected demo', embed:'inv', link:'../invoice/', linkText:'Open the invoice demo (Scheme and coupon part)',
      who:'GM enters coupon counts. Admin sets schemes.', does:'Coupon count per TSM and free goods owed vs sent.'},
    {id:'rep', g:'Results', name:'Reports', dev:'PC + phone', status:'Not built', who:'MD, RSM, ASM, TSM (own team only)', does:'P1, P2, P3 target vs achievement, direct sale worked out from GM bills + stock, daily checkpoint, MD report.'},
    {id:'tgt', g:'Results', name:'Targets', dev:'PC', status:'Not built', who:'Admin makes, RSM approves, everyone sees own', does:'P2 distributor and P3 TSE-wise targets with RSM approval.'},
    {id:'inc', g:'Results', name:'Incentives', dev:'PC + phone', status:'Not built', who:'Admin sets month rules. TSE and distributor see own.', does:'TSE and distributor incentive. Rules come from Settings, because they change every month.'},
    {id:'awd', g:'Results', name:'Big Day + Star of the Month', dev:'PC + phone', status:'Not built', who:'Everyone in sales sees the ranking', does:'Full ranking of every executive, one winner. Poster and certificate.'},
    {id:'masters', g:'Setup', name:'Masters', dev:'PC'},
    {id:'imp', g:'Setup', name:'Data imports', dev:'PC'},
    {id:'admin', g:'Setup', name:'Admin', dev:'PC'}
  ],
  // 'u' = use, 'v' = view only
  access: {
    home:{admin:'u',md:'u',rsm:'u',asm:'u',tsm:'u',tse:'u',dist:'u',gm:'u',disp:'u',drv:'u'},
    stock:{admin:'u',md:'v',rsm:'v',asm:'u',tsm:'u',tse:'u',dist:'u'},
    inv:{admin:'u',md:'v',rsm:'v',asm:'u',gm:'u'},
    disp:{admin:'u',md:'v',disp:'u'},
    trip:{admin:'u',md:'v',gm:'u',drv:'u'},
    sch:{admin:'u',md:'v',rsm:'v',asm:'v',gm:'u'},
    rep:{admin:'u',md:'v',rsm:'v',asm:'v',tsm:'v'},
    tgt:{admin:'u',md:'v',rsm:'u',asm:'v',tsm:'v',tse:'v',dist:'v'},
    inc:{admin:'u',md:'v',rsm:'v',asm:'v',tsm:'v',tse:'v',dist:'v'},
    awd:{admin:'u',md:'v',rsm:'v',asm:'v',tsm:'v',tse:'v'},
    masters:{admin:'u'}, imp:{admin:'u'}, admin:{admin:'u'}
  },
  tasks: {
    admin:[['Run the FieldAssist sync: 1 change waiting','imp'],['2 distributors have no phone number yet','masters'],['Vehicle 1001 pollution paper expires 28 Dec','trip']],
    gm:[['Bills on WhatsApp not entered yet','inv'],['Trips to tick against the notebook','trip']],
    disp:[["Enter today's loads",'disp']], drv:[['Trip open since yesterday: end it','trip']],
    md:[['Monthly report','rep']], dist:[['Month-end stock count due','stock']],
    tse:[['Month-end stock: distributors left to count','stock']], tsm:[['TSE counts waiting for you to verify','stock']],
    asm:[['Distributor statements to verify','stock'],['Invoices to cross-check','inv']], rsm:[['Targets waiting for approval','tgt']]
  }
};
