"""Coherent synthetic State 2 data. All identifiers/values are fictional."""
from pathlib import Path
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal as D, ROUND_HALF_UP
import csv, json, hashlib, calendar, copy, argparse
import numpy as np
ROOT=Path(__file__).parent
S={k:v for k,v in json.loads((ROOT/'schema.json').read_text()).items() if not k.startswith('X_')}
T={k:[] for k in S}
X=defaultdict(list)
rnd=np.random.default_rng(4242)
Q=D('0.00000001')
Z=D(0); ONE=D(1)
def dec(x): return D(str(x))
def m(x): return dec(x).quantize(Q,rounding=ROUND_HALF_UP)
def num(v):
 if isinstance(v,D):return format(v.quantize(Q),'f')
 if isinstance(v,bool): return str(v).lower()
 if isinstance(v,(dict,list)):return json.dumps(v,separators=(',',':'),sort_keys=True)
 if v is None:return ''
 return str(v)
def h(v): return hashlib.sha256(json.dumps(v,default=num,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def put(k,**kw):
 fields=[x['name'] for x in S[k]['fields']]
 assert set(fields)<=set(kw),(k,set(fields)-set(kw))
 row={f:kw[f] for f in fields};T[k].append(row);return row
counts=defaultdict(int)
def uid(s):
 counts[s]+=1; return f'DEMO-{s}-{counts[s]:07d}'
def dt(y,mo,d=1):return date(y,mo,d).isoformat()
def month(i):return f'{2023+i//12}-{i%12+1:02d}'
def day(p,n):return p+f'-{n:02d}'
def last(p):return day(p,calendar.monthrange(int(p[:4]),int(p[5:]))[1])
def ts(a,t='12:00:00'):return a+'T'+t+'Z'
def next_month(p):return (date.fromisoformat(p+'-01').replace(day=28)+timedelta(days=4)).replace(day=1).isoformat()[:7]
def nextday(p,n):return (date.fromisoformat(p)+timedelta(days=n)).isoformat()
START='2023-01-01'; END='2027-01-01'
countries=['NL','US','ID','TH','PH']
plants={'NL':['DEMO-P-NL1','DEMO-P-NL2'],'US':['DEMO-P-US1'],'ID':['DEMO-P-ID1','DEMO-P-ID2'],'TH':['DEMO-P-TH1','DEMO-P-TH2'],'PH':['DEMO-P-PH1']}
PE={p:c for c,ls in plants.items() for p in ls}
E=lambda c:'DEMO-E-'+c
C=lambda c:'DEMO-C-'+c
org={'NL':'0373','US':'013','ID':'DEMO-ID','TH':'DEMO-TH','PH':'DEMO-PH'}
def vendor(c):return 'DEMO-V-IC-'+c
for c,ls in plants.items():
 for p in ls:
  put('D16',entity_id=E(c),company_code=C(c),plant_id=p,sales_org=org[c],country=c,functional_currency='USD',valuation_area='VA-'+p,entity_role=('SUPPLIER' if c in ['NL','US'] else 'MANUFACTURER'),valid_from=START,valid_to=END)
 for role,prefix in [('VENDOR','V'),('CUSTOMER','CUST')]:
  pid=f'DEMO-{prefix}-IC-{c}'
  put('D17',partner_id=pid,partner_role=role,entity_id=E(c),intercompany=True,country=c,erp_system='SAP-DEMO',source_partner_code=pid,valid_from=START,valid_to=END)
for i in range(10):
 pid=f'DEMO-V-EXT-{i+1:02d}'
 put('D17',partner_id=pid,partner_role='VENDOR',entity_id=None,intercompany=False,country=('NL' if i%2==0 else 'US'),erp_system='SAP-DEMO',source_partner_code=pid,valid_from=START,valid_to=END)
for i in range(8):
 pid=f'DEMO-CUST-EXT-{i+1:02d}'
 put('D17',partner_id=pid,partner_role='CUSTOMER',entity_id=None,intercompany=False,country=('TH' if i<4 else 'PH'),erp_system='SAP-DEMO',source_partner_code=pid,valid_from=START,valid_to=END)
def ip(t,i):return f'DEMO-{t}-{i+1:03d}'
raw=[ip('RM',i) for i in range(60)]
semi=[ip('SEMI',i) for i in range(30)]
fg=[ip('FG',i) for i in range(20)]
base={r:D(80+i%11*4) for i,r in enumerate(raw)};base[raw[0]]=D(100)
types={x:('RM' if x in raw else 'SEMI' if x in semi else 'FG') for x in raw+semi+fg}
family_names=['Citrus','Vanilla','Berry','Tropical','Apple','Mint','Tea','Coffee','Savory','Spice']
raw_names=[
 ['Citrus oil','Orange extract','Lemon essence','Beverage carrier A','Fruit acid blend A','Citrus aroma base'],
 ['Vanilla extract','Vanillin blend','Cream flavor base','Beverage carrier B','Sweetness modifier B','Caramel aroma'],
 ['Strawberry extract','Raspberry essence','Berry aroma base','Fruit carrier C','Fruit acid blend C','Sweetness modifier C'],
 ['Mango extract','Pineapple essence','Passionfruit base','Fruit carrier D','Fruit acid blend D','Tropical aroma'],
 ['Apple extract','Green apple essence','Pear aroma base','Fruit carrier E','Fruit acid blend E','Sweetness modifier E'],
 ['Peppermint oil','Spearmint extract','Mint aroma base','Beverage carrier F','Cooling flavor base','Herbal essence'],
 ['Black tea extract','Green tea extract','Tea aroma base','Beverage carrier G','Citrus note G','Sweetness modifier G'],
 ['Coffee extract','Roasted coffee base','Cocoa note','Beverage carrier H','Cream note H','Caramel note H'],
 ['Onion extract','Garlic flavor base','Yeast extract','Savory carrier I','Umami blend','Roasted note'],
 ['Ginger extract','Cinnamon flavor','Cardamom essence','Spice carrier J','Clove note','Warm spice base']]
descriptions={}
for i,name in enumerate(family_names):
 for j,r in enumerate(raw[i*6:(i+1)*6]):descriptions[r]='Demo '+raw_names[i][j]
 for j,r in enumerate(semi[i*3:(i+1)*3]):descriptions[r]='Demo '+name+' '+['primary concentrate','secondary blend','compound base'][j]
 for j,r in enumerate(fg[i*2:(i+1)*2]):descriptions[r]='Demo '+name+' '+['flavor compound A','flavor compound B'][j]
material_plant=set(); std={}; bom={}; conv={}
families=[]
def addmat(ipc,p):
 if (ipc,p) in material_plant:return
 material_plant.add((ipc,p))
 put('D15',ipc=ipc,plant_id=p,material_description=descriptions[ipc],material_type=types[ipc],base_uom='KG',kg_per_base=ONE,valuation_class='3000' if ipc in raw else '7900',price_control='S',batch_managed=True,valid_from=START,valid_to=END,active=True)
def addlane(a,b):
 key=(a,b)
 if key in lanes:return lanes[key]
 l='DEMO-LANE-'+a[7:]+'-'+b[7:];lanes[key]=l
 put('E15',lane_id=l,from_plant=a,to_plant=b,mode='SEA',lead_days=5,max_qty_per_period=D(500000),uom='KG',freight_per_kg=D('0.10'),currency='USD',qualification_status='APPROVED',valid_from=START,valid_to=END,tax_review_status='APPROVED')
 return l
lanes={}
for i in range(10):
 idp=plants['ID'][i%2]; thp=plants['TH'][i%2]; php=plants['PH'][0]
 rs=raw[i*6:(i+1)*6]; ss=semi[i*3:(i+1)*3]; fs=fg[i*2:(i+1)*2]
 srcs=[plants['NL'][(i+j)%2] if j<3 else plants['US'][0] for j in range(6)]
 for r,a in zip(rs,srcs):
  addmat(r,a);addmat(r,idp);std[(r,a)]=base[r];std[(r,idp)]=m(base[r]*D('1.2'));addlane(a,idp)
 for s in ss:addmat(s,idp)
 for p,f in [(thp,fs[0]),(php,fs[1])]:
  addmat(ss[2],p);addmat(f,p);addlane(idp,p)
 def recipe(parent,p,components,ratios,cv):
  bom[(parent,p)]=list(zip(components,map(dec,ratios)));conv[(parent,p)]=dec(cv)
  std[(parent,p)]=m(sum((std[(c,p)]*q for c,q in bom[(parent,p)]),Z)+conv[(parent,p)])
 recipe(ss[0],idp,rs[:3],['0.4','0.3','0.3'],10)
 recipe(ss[1],idp,rs[3:],['0.4','0.3','0.3'],10)
 recipe(ss[2],idp,ss[:2],['0.5','0.5'],5)
 for f,p in zip(fs,[thp,php]):
  std[(ss[2],p)]=std[(ss[2],idp)]
  recipe(f,p,[ss[2]],['1'],15)
 families.append((i,idp,thp,php,rs,ss,fs,srcs))
for (parent,p),cs in bom.items():
 bid=f'DEMO-BOM-{parent}-{p}'
 for n,(c,q) in enumerate(cs,1):
  put('D06',bom_id=bid,revision='R1',line_no=n,plant_id=p,parent_ipc=parent,child_ipc=c,parent_batch_qty=ONE,parent_uom='KG',child_qty=q,child_uom='KG',yield_fraction=ONE,scrap_fraction=Z,alternative='A',valid_from=START,valid_to='2025-07-01',status='APPROVED')
  put('D06',bom_id=bid,revision='R2',line_no=n,plant_id=p,parent_ipc=parent,child_ipc=c,parent_batch_qty=ONE,parent_uom='KG',child_qty=(q+(D('.02') if n==1 else -D('.02') if n==2 else Z) if len(cs)==3 else q),child_uom='KG',yield_fraction=ONE,scrap_fraction=Z,alternative='A',valid_from='2025-07-01',valid_to=END,status='APPROVED')
 if len(cs)>1:
  for n,(c,q) in enumerate(cs,1):
   alternate_q=q+(D('.01') if n==1 else -D('.01') if n==2 else Z)
   put('D06',bom_id=bid+'-ALT-B',revision='R2',line_no=n,plant_id=p,parent_ipc=parent,child_ipc=c,parent_batch_qty=ONE,parent_uom='KG',child_qty=alternate_q,child_uom='KG',yield_fraction=ONE,scrap_fraction=Z,alternative='B',valid_from='2025-07-01',valid_to=END,status='APPROVED')
 for n,(c,q) in enumerate(cs,1):
  put('D05',estimate_id=f'DEMO-CE-{parent}-{p}',line_no=n,plant_id=p,parent_ipc=parent,component_ipc=c,version='STD-BASE',valid_from=START,valid_to=END,cost_type='MATERIAL',qty_per_output=q,uom='KG',unit_cost=std[c,p],amount=m(std[c,p]*q),currency='USD',level=1)
 put('D05',estimate_id=f'DEMO-CE-{parent}-{p}',line_no=len(cs)+1,plant_id=p,parent_ipc=parent,component_ipc=None,version='STD-BASE',valid_from=START,valid_to=END,cost_type='CONVERSION',qty_per_output=ONE,uom='KG',unit_cost=conv[parent,p],amount=conv[parent,p],currency='USD',level=1)
for ipc in raw+semi+fg:
 put('E02',ipc=ipc,from_uom='G',to_uom='KG',factor=D('0.001'),valid_from=START,valid_to=END,proof='DEMO_MASTER')
 put('E01',mapping_id=uid('MAP'),source_system='SAP-DEMO',source_object='MAT',source_key=ipc,canonical_id=ipc,valid_from=START,valid_to=END,match_method='EXACT',confidence=ONE,approval_status='APPROVED')
for e in T['D16']:
 put('E01',mapping_id=uid('MAP'),source_system='SAP-DEMO',source_object='PLANT',source_key=e['plant_id'],canonical_id=e['plant_id'],valid_from=START,valid_to=END,match_method='EXACT',confidence=ONE,approval_status='APPROVED')
for e in T['D17']:
 put('E01',mapping_id=uid('MAP'),source_system='SAP-DEMO',source_object='PARTNER',source_key=e['partner_id'],canonical_id=e['partner_id'],valid_from=START,valid_to=END,match_method='EXACT',confidence=ONE,approval_status='APPROVED')
versions=defaultdict(list)
def policy(s,b,ipc,markups,group='05'):
 pol='DEMO-POL-'+s+'-'+b+'-'+ipc
 clause='Synthetic cost-plus pricing; markup rate applied to actual approved base. Group reporting USD. Historical uplift anchored at first markup; downstream pass-through at zero markup. FIFO historical batch costing for analytical example only.'
 put('D24',policy_id=pol,clause_id='CL-01',doc_version='V1',entity_pair=E(s)+':'+E(b),rule_type='MARKUP',effective_from=START,effective_to=END,clause_text=clause,document_uri='demo://policy/'+pol,approval_status='APPROVED',access_scope='FINANCE_TAX',content_hash=h(clause))
 for j,(fr,rate) in enumerate(markups):
  v=put('D12',markup_version_id=uid('MV'),seller_entity=E(s),buyer_entity=E(b),sales_org=org[s],pricing_group=group,ipc=ipc,previous_markup=dec(markups[max(0,j-1)][1]),current_markup=dec(rate),valid_from=fr,valid_to=markups[j+1][0] if j+1<len(markups) else END,policy_id=pol,approval_status='APPROVED',approved_by='DEMO-FIN-APPROVER',approved_at=ts(nextday(fr,-1)))
  versions[(s,b,ipc)].append(v)
for i,idp,thp,php,rs,ss,fs,srcs in families:
 for j,(r,a) in enumerate(zip(rs,srcs)):
  # Revisions on selected lanes; same IPC not presumed affected globally.
  marks=[(START,'0.20')]
  if j in (0,3): marks += [('2024-04-01','0.30'),('2025-04-01','0.50'),('2025-07-01','0.70')]
  elif j==1: marks += [('2025-04-01','0.25')]
  policy(PE[a],'ID',r,marks)
 for b in ['TH','PH']:policy('ID',b,ss[2],[(START,'0')])
 # Alternate supplying entity enters in April 2025 for selected NL-sourced RM.
 if i<5:
  a=plants['US'][0]; r=rs[0]; addmat(r,a);std[r,a]=base[r];addlane(a,idp)
  policy('US','ID',r,[('2025-04-01','0.20')],group='06')
def ver(a,b,ipc,d):
 return next(x for x in versions[PE[a],PE[b],ipc] if x['valid_from']<=d<x['valid_to'])
for c in countries:
 put('D25',margin_policy_id='DEMO-MP-'+c,entity_id=E(c),scope='DEMO-ANALYTICAL',fixed_margin=D('0.074') if c=='ID' else Z,margin_base='NET_SALES',allocation_method='SCENARIO_ONLY' if c=='ID' else 'NOT_FIXED',counterparty_entity=E('NL') if c=='ID' else E(c),valid_from=START,valid_to=END,approval_status='DRAFT')
 put('D26',assumption_id='DEMO-TAX-'+c,jurisdiction=c,tax_type='CORPORATE',lane_id=None,rate=D('0.17')+D(countries.index(c))/100,hs_code=None,origin_country=None,destination_country=None,effective_from=START,effective_to=END,basis='POSITIVE_TAXABLE_PROFIT',source_uri='demo://tax/'+c,approval_status='APPROVED')
for (a,b),l in lanes.items():
 put('D26',assumption_id='DEMO-DUTY-'+l,jurisdiction=PE[b],tax_type='DUTY',lane_id=l,rate=D('0'),hs_code='DEMO-HS',origin_country=PE[a],destination_country=PE[b],effective_from=START,effective_to=END,basis='INVOICE_VALUE',source_uri='demo://tax/'+l,approval_status='APPROVED')
# Lot: quantity, unit cost, revision uplift (total per kg), root genealogy (kg per output kg).
lots=defaultdict(list); L={}; finance=defaultdict(lambda:defaultdict(lambda:Z)); sold_details=[]; inbound=[]; pending=[]
def mkbatch(p,ipc,q,cost,up=None,roots=None,order=None,group_cost=None):
 b=uid('B'); lot={'batch':b,'plant':p,'ipc':ipc,'q':m(q),'cost':m(cost),'group_cost':m(cost if group_cost is None else group_cost),'up':up or {},'roots':roots or {},'order':order};lots[p,ipc].append(lot);L[b]=lot;return lot
def mv(lot,qty,d,kind,receipt=None,order=None,shipment=None,revision=None):
 row=put('D22',movement_id=uid('MOV'),line_no=1,ipc=lot['ipc'],plant_id=lot['plant'],batch_id=lot['batch'],movement_type=kind,signed_qty=m(qty),uom='KG',signed_value=m(qty*lot['cost']),currency='USD',event_ts=ts(d,'18:00:00' if kind=='PRODUCTION_OUTPUT' else '12:00:00'),posting_date=d,period=d[:7],receipt_id=receipt,order_id=order,shipment_id=shipment,reversal_of=None,markup_version_id=revision)
 X['movement_cost_basis'].append({'movement_id':row['movement_id'],'batch_id':lot['batch'],'unit_cost':lot['cost'],'source_order_id':lot['order']})
 return row
def take(p,ipc,qty,d,kind,order=None,ship=None):
 remains=m(qty); out=[]
 for lot in lots[p,ipc]:
  if remains<=0:break
  if lot['q']<=0:continue
  q=min(remains,lot['q']);lot['q']-=q;remains-=q
  v=mv(lot,-q,d,kind,order=order,shipment=ship)
  out.append((lot,q,v))
 assert remains==0,(p,ipc,qty,remains)
 return out
def combine(parts,n):
 u=defaultdict(lambda:Z);r=defaultdict(lambda:Z);val=Z
 for l,q,_ in parts:
  val+=q*l['cost']
  for key,v in l['up'].items():u[key]+=q*v/n
  for key,v in l['roots'].items():r[key]+=q*v/n
 return m(val/n),{k:m(v) for k,v in u.items()},{k:m(v) for k,v in r.items()}
def purchase_external(p,ipc,q,cost,d,i):
 lot=mkbatch(p,ipc,q,cost,roots={(ipc,p):ONE})
 po=uid('PUR');rec=uid('GR')
 put('D04',po_id=po,line_no=1,receipt_id=rec,buyer_plant=p,seller_partner=f'DEMO-V-EXT-{(i//2)*2+(1 if PE[p]=="NL" else 2):02d}',ipc=ipc,order_date=d,receipt_date=d,qty=q,uom='KG',unit_price=cost,price_unit=ONE,currency='USD',incoterm='DAP',pricing_group=None,sales_org=None,markup_version_id=None,underlying_cost_per_kg=cost,shipment_id=None,batch_id=lot['batch'])
 mv(lot,q,d,'RECEIPT',receipt=rec)
 return lot
def transfer(a,b,ipc,q,shipdate,receivedate):
 shp=uid('SHIP'); po=uid('PUR'); bill=uid('IC'); v=ver(a,b,ipc,shipdate)
 parts=take(a,ipc,q,shipdate,'TRANSFER_OUT',ship=shp)
 cost,up,roots=combine(parts,q); rate=v['current_markup']; price=m(cost*(ONE+rate))
 if rate!=0:
  # Preserve each incremental revision independently, using the active base cost.
  for revision in versions[PE[a],PE[b],ipc]:
   if revision['valid_from']<=shipdate:
    increment=m(cost*(revision['current_markup']-revision['previous_markup']))
    if increment:up[revision['markup_version_id']]=increment
  up={k:x for k,x in up.items() if x!=0}
 fin=finance[PE[a],shipdate[:7]];fin['INTERNAL_NET_SALES']+=m(price*q);fin['ACTUAL_COGS']+=m(sum((l['cost']*n for l,n,_ in parts),Z));fin['STANDARD_COGS']+=m(std[ipc,a]*q)
 put('D13',billing_id=bill,line_no=1,seller_entity=E(PE[a]),buyer_entity=E(PE[b]),seller_plant=a,buyer_plant=b,ipc=ipc,qty=q,uom='KG',unit_price=price,price_unit=ONE,currency='USD',net_value=m(price*q),markup_version_id=v['markup_version_id'],pricing_group=v['pricing_group'],sales_org=org[PE[a]],duty_amount=Z,billing_date=shipdate,period=shipdate[:7],shipment_id=shp,po_id=po)
 put('D21',charge_id=uid('CH'),shipment_id=shp,ipc=ipc,lane_id=lanes[a,b],hs_code='DEMO-HS',charge_type='FREIGHT',taxable_value=m(price*q),rate=Z,amount=m(q*D('0.1')),currency='USD',bearing_entity=E(PE[b]),period=shipdate[:7],extra_tp_duty=Z,normalization_eligible=False)
 finance[PE[b],shipdate[:7]]['FREIGHT']+=m(q*D('0.1'))
 entry={'shp':shp,'po':po,'bill':bill,'a':a,'b':b,'ipc':ipc,'q':q,'sd':shipdate,'rd':receivedate,'price':price,'cost':cost,'group_cost':m(sum((l['group_cost']*n for l,n,_ in parts),Z)/q),'v':v,'up':up,'roots':roots,'parts':parts,'received':False}
 inbound.append(entry)
 if receivedate[:7]==shipdate[:7]:receive(entry)
 else:pending.append(entry)
 return entry
def receive(s):
 a,b,ipc,q,d=s['a'],s['b'],s['ipc'],s['q'],s['rd'];rec=uid('GR');v=s['v'];lot=mkbatch(b,ipc,q,s['price'],copy.copy(s['up']),copy.copy(s['roots']),group_cost=s['group_cost'])
 put('D04',po_id=s['po'],line_no=1,receipt_id=rec,buyer_plant=b,seller_partner=vendor(PE[a]),ipc=ipc,order_date=s['sd'],receipt_date=d,qty=q,uom='KG',unit_price=s['price'],price_unit=ONE,currency='USD',incoterm='FOB',pricing_group=v['pricing_group'],sales_org=org[PE[a]],markup_version_id=v['markup_version_id'],underlying_cost_per_kg=s['cost'],shipment_id=s['shp'],batch_id=lot['batch'])
 mv(lot,q,d,'RECEIPT',receipt=rec,shipment=s['shp'],revision=v['markup_version_id'])
 for prev,qty,event in s['parts']:X['batch_lineage'].append({'parent_batch_id':lot['batch'],'child_batch_id':prev['batch'],'input_qty_kg':m(qty),'source_event_id':event['movement_id'],'relationship':'INTERCOMPANY'})
 s['received']=True
 return lot
def make(p,ipc,n,d):
 order=uid('ORD'); comps=bom[ipc,p]; allparts=[]; rows=[]
 rev='R1' if d<'2025-07-01' else 'R2'
 alt='B' if rev=='R2' and len(comps)==3 and int(order.split('-')[-1])%7==0 else 'A'
 if rev=='R2' and len(comps)==3:
  step=D('.01') if alt=='B' else D('.02')
  comps=[(c,q+(step if j==0 else -step if j==1 else Z)) for j,(c,q) in enumerate(comps)]
 standard_cv=m(conv[ipc,p]*n)
 # varied favourable/adverse work-centre variance, independent from raw material.
 work_delta=m(D((int(order.split('-')[-1])%5)-2)*D('15'))
 cv=standard_cv+work_delta
 X['workcentre_activity'].append({'order_id':order,'plant_id':p,'period':d[:7],'standard_conversion_cost':standard_cv,'actual_conversion_cost':cv,'workcentre_variance':work_delta,'currency':'USD'})
 for j,(c,ratio) in enumerate(comps):
  planned=m(n*ratio); actual=planned+(ONE if ipc in semi and j==0 and len(comps)==3 else Z)
  parts=take(p,c,actual,d,'CONSUMPTION',order=order)
  remaining=planned
  for idx,(l,q,event) in enumerate(parts):
   pl=m(planned*q/actual) if idx<len(parts)-1 else remaining;remaining-=pl
   rows.append((c,l,q,pl,event));allparts.append((l,q,event))
 unit,up,roots=combine(allparts,n); cost=m(unit+cv/n);lot=mkbatch(p,ipc,n,cost,up,roots,order,group_cost=m(sum((q*l['group_cost'] for l,q,_ in allparts),Z)/n+cv/n))
 for i,(c,l,q,pl,event) in enumerate(rows,1):
  put('D03',order_id=order,component_line=i,plant_id=p,output_ipc=ipc,output_batch_id=lot['batch'],planned_output_qty=n,actual_output_qty=n,output_uom='KG',component_ipc=c,input_batch_id=l['batch'],planned_qty=pl,actual_qty=q,input_uom='KG',standard_unit_cost=std[c,p],actual_unit_cost=l['cost'],currency='USD',conversion_cost_order=cv,start_ts=ts(d,'09:00:00'),finish_ts=ts(d,'18:00:00'),status='CLOSED')
  X['batch_lineage'].append({'parent_batch_id':lot['batch'],'child_batch_id':l['batch'],'input_qty_kg':m(q),'source_event_id':event['movement_id'],'relationship':'MANUFACTURING'})
  for vt,amt in [('RM_PRICE',m(q*(l['cost']-std[c,p]))),('RM_USAGE',m((q-pl)*std[c,p]))]:
   if amt:
    put('D01',variance_id=uid('VAR'),period=d[:7],company_code=C(PE[p]),plant_id=p,ipc=ipc,order_id=order,variance_type=vt,account_code='4010000',amount_local=amt,currency='USD',posting_date=d,source_doc_id=event['movement_id'])
 if work_delta:
  put('D01',variance_id=uid('VAR'),period=d[:7],company_code=C(PE[p]),plant_id=p,ipc=ipc,order_id=order,variance_type='WORK_CENTRE',account_code='4010000',amount_local=work_delta,currency='USD',posting_date=d,source_doc_id=order)
 mv(lot,n,d,'PRODUCTION_OUTPUT',order=order)
 X['production_output'].append({'order_id':order,'output_line':1,'batch_id':lot['batch'],'ipc':ipc,'qty':n,'uom':'KG','plant_id':p,'event_ts':ts(d,'18:00:00'),'allocation_fraction':ONE,'actual_unit_cost':cost,'bom_revision':rev,'bom_alternative':alt})
 return lot
def sell(p,ipc,q,d,idx,sem):
 parts=take(p,ipc,q,d,'SALE')
 for l,n,v in parts:
  bid=uid('SALE');price=m(std[ipc,p]*D('1.35'))
  row=put('D20',billing_id=bid,line_no=1,entity_id=E(PE[p]),plant_id=p,fg_ipc=ipc,batch_id=l['batch'],customer_id=f'DEMO-CUST-EXT-{(idx%4)+1+(4 if PE[p]=="PH" else 0):02d}',destination_country=PE[p],is_intercompany=False,qty=n,uom='KG',net_revenue=m(n*price),standard_cogs=m(n*std[ipc,p]),currency='USD',billing_date=d,period=d[:7],order_id=l['order'])
  actual=m(n*l['cost']);fin=finance[PE[p],d[:7]];fin['EXTERNAL_NET_SALES']+=row['net_revenue'];fin['ACTUAL_COGS']+=actual;fin['STANDARD_COGS']+=row['standard_cogs']
  X['sales_actual_cost'].append({'billing_id':bid,'line_no':1,'batch_id':l['batch'],'quantity_kg':n,'actual_cogs':actual,'currency':'USD','movement_id':v['movement_id']})
  sold_details.append((d[:7],p,ipc,l,n,v,bid))
  for (r,origin),ratio in l['roots'].items():
   put('D14',flow_id=uid('FLOW'),period=d[:7],root_rm_ipc=r,semi_ipc=sem,fg_ipc=ipc,origin_plant=origin,production_plant=p,destination_entity=E(PE[p]),input_qty_kg=m(n*ratio),output_qty=n,output_uom='KG',order_id=l['order'],billing_id=bid,path_id=uid('PATH'),evidence_type='ACTUAL',coverage_fraction=ONE)
# Event generation. All production quantities positive; rolling batches retained at buyers and FG sites.
stock_details=[];transit_details=[]; initial={}
for k in range(36):
 p=month(k); nd=next_month(p)
 for s in list(pending):
  if s['rd'][:7]==p:receive(s);pending.remove(s)
 for i,idp,thp,php,rs,ss,fs,srcs in families:
  n=D(100+10*((i*7+k*3+int(rnd.integers(0,6)))%17))
  # each output plant makes n kg; blend is 2n kg; 2 component batches each n kg
  for j,(r,a) in enumerate(zip(rs,srcs)):
   need=n*([D('.4'),D('.3'),D('.3')][j%3])+(ONE if j%3==0 else Z)
   if k>=30 and j%3==0:need+=n*D('.02')
   available=sum((x['q'] for x in lots[idp,r]),Z)
   # buffer stock creates mixed old/new lots. FIFO consumes remaining prior stock first.
   target=D(10+(j%3)*2)+(D(180+40*i) if j==0 and i<5 else Z)
   q=m(max(need+target-available,Z))
   cost=base[r]+(D(8) if j==2 and k>=24 else D(5) if j==1 and k>=27 else Z)
   if q:
    if j==0 and i<5 and k>=27:
     # dual sourcing: keep original source and add an unaffected source.
     q2=m(q*D('.40'));q1=q-q2
     if q1: purchase_external(a,r,q1,cost,day(p,1),i);transfer(a,idp,r,q1,day(p,2),day(p,5))
     if q2:
      usa=plants['US'][0];purchase_external(usa,r,q2,cost,day(p,1),i);transfer(usa,idp,r,q2,day(p,2),day(p,5))
    else:
     purchase_external(a,r,q,cost,day(p,1),i);transfer(a,idp,r,q,day(p,2),day(p,5))
  make(idp,ss[0],n,day(p,8));make(idp,ss[1],n,day(p,8));make(idp,ss[2],n*2,day(p,11))
  for f,dest in zip(fs,[thp,php]):
   transfer(idp,dest,ss[2],n,day(p,12),day(p,16));make(dest,f,n,day(p,19))
   # sell previous month carry plus 90% of current volume; retain 10%.
   stock=sum((l['q'] for l in lots[dest,f]),Z)
   sell(dest,f,m(stock-n*D('0.1')),day(p,24),i,ss[2])
   # Sales-backed historical demand, submitted prior to the forecast period.
   plan=m(D(100+10*((i*7+k*3+2)%17))*D('.9'))
   put('D27',plan_id=uid('PLAN'),version='BASE',fg_ipc=f,destination_country=PE[dest],period=p,forecast_qty=plan,uom='KG',low_qty=m(plan*D('.8')),high_qty=m(plan*D('1.2')),created_at=ts(nextday(day(p,1),-1)),scenario_id='DEMO-BASE')
  # Dedicated 10kg delayed raw shipment once a quarter; receipt next month, traceable GIT.
  if k%3==1 and k<35:
   r=rs[0];a=srcs[0]
   purchase_external(a,r,D(10),base[r],day(p,25),i)
   transfer(a,idp,r,D(10),day(p,26),day(nd,4))
 # snapshots by batch; no GIT in SOH.
 for (pl,ipc),ls in lots.items():
  for l in ls:
   if l['q']<=0:continue
   q=l['q']; val=m(q*l['cost'])
   row=put('D08',snapshot_id='DEMO-SOH-'+p,plant_id=pl,ipc=ipc,storage_location='WH01',batch_id=l['batch'],period=p,as_of=ts(last(p),'23:59:59'),qty=q,uom='KG',value_local=val,currency='USD',valuation_method='FIFO',valuation_price=l['cost'],owner_entity=E(PE[pl]))
   stock_details.append((p,pl,ipc,l,q,row))
 for s in pending:
  row=put('D09',shipment_id=s['shp'],line_no=1,ipc=s['ipc'],from_plant=s['a'],to_plant=s['b'],ship_date=s['sd'],expected_receipt=s['rd'],actual_receipt=None,qty=s['q'],uom='KG',value_local=m(s['q']*s['price']),currency='USD',ownership_entity=E(PE[s['b']]),period=p,status='IN_TRANSIT',markup_version_id=s['v']['markup_version_id'])
  transit_details.append((p,s,row))
 for a,b in lanes:
  for ipc in sorted({s['ipc'] for s in inbound if s['a']==a and s['b']==b}):
   put('D28',constraint_id=uid('SC'),plant_id=b,lane_id=lanes[a,b],from_plant=a,to_plant=b,ipc=ipc,period=p,capacity_qty=D(5000),capacity_uom='KG',lead_days=5,cost_per_unit=D('.1'),currency='USD',service_fraction=D('.98'),qualified=True,compliance_status='APPROVED',min_order_qty=Z)
 for (ipc,pl) in bom:
  put('D28',constraint_id=uid('SC'),plant_id=pl,lane_id=None,from_plant=None,to_plant=None,ipc=ipc,period=p,capacity_qty=D(3000),capacity_uom='KG',lead_days=1,cost_per_unit=conv[ipc,pl],currency='USD',service_fraction=D('.98'),qualified=True,compliance_status='APPROVED',min_order_qty=Z)
 for c in countries:
  for milestone,label,dd in [('PRECLOSE','W0-05',last(p)),('MFR13_READY','WD1-02',day(nd,2)),('FINAL_REPORT','W1-03',day(nd,3))]:
   put('D30',calendar_id='DEMO-CAL-'+c,entity_id=E(c),period=p,milestone=milestone,working_day_label=label,due_at=ts(dd,'15:00:00'),timezone='UTC',status='COMPLETED')
 for ccy,rate in [('USD','1'),('EUR','1.08'),('IDR','0.000064'),('THB','0.028'),('PHP','0.017')]:
  put('D18',from_currency=ccy,to_currency='USD',rate_type='MONTH_AVG',period=p,valid_date=last(p),rate=m(dec(rate)*(ONE if ccy=='USD' else ONE+D((k%7)-3)/D(100))),source_version='DEMO-FX',is_approved=True)
# Future plans, released Dec 2025, no future actuals.
for k in range(36,48):
 p=month(k)
 for i,idp,thp,php,rs,ss,fs,srcs in families:
  for f,dest in zip(fs,[thp,php]):
   n=D(120+10*((i*7+k*3)%17))
   put('D27',plan_id=uid('PLAN'),version='BASE',fg_ipc=f,destination_country=PE[dest],period=p,forecast_qty=n,uom='KG',low_qty=m(n*D('.8')),high_qty=m(n*D('1.2')),created_at='2025-12-31T12:00:00Z',scenario_id='DEMO-BASE')
  for (ipc,pl) in [(s,idp) for s in ss]+[(fs[0],thp),(fs[1],php)]:
   put('D28',constraint_id=uid('SC'),plant_id=pl,lane_id=None,from_plant=None,to_plant=None,ipc=ipc,period=p,capacity_qty=D(3000),capacity_uom='KG',lead_days=1,cost_per_unit=conv[ipc,pl],currency='USD',service_fraction=D('.98'),qualified=True,compliance_status='APPROVED',min_order_qty=Z)
 for (a,b),lane in lanes.items():
  for ipc in sorted({s['ipc'] for s in inbound if s['a']==a and s['b']==b}):
   put('D28',constraint_id=uid('SC'),plant_id=b,lane_id=lane,from_plant=a,to_plant=b,ipc=ipc,period=p,capacity_qty=D(5000),capacity_uom='KG',lead_days=5,cost_per_unit=D('.1'),currency='USD',service_fraction=D('.98'),qualified=True,compliance_status='APPROVED',min_order_qty=Z)
# Financial statements and snapshots derived from events.
gl=defaultdict(lambda:Z);gl_debit=defaultdict(lambda:Z);gl_credit=defaultdict(lambda:Z)
for v in T['D01']:
 key=(v['company_code'],v['period']);amt=v['amount_local'];gl[key]+=amt;gl_debit[key]+=max(amt,Z);gl_credit[key]+=max(-amt,Z)
for p in [month(k) for k in range(36)]:
 nd=next_month(p)
 for c in countries:
  g=m(gl[C(c),p]); put('D02',gl_id=uid('GL'),company_code=C(c),period=p,account_code='4010000',currency='USD',debit=m(gl_debit[C(c),p]),credit=m(gl_credit[C(c),p]),net_amount=g,posting_date=last(p),document_id=uid('J'))
  fin=finance[c,p];fin['MANUFACTURING_VARIANCE']=g
  fin['STOCK_VALUE']=sum((r['value_local'] for r in T['D08'] if r['period']==p and r['owner_entity']==E(c)),Z)
  fin['GIT_VALUE']=sum((r['value_local'] for r in T['D09'] if r['period']==p and r['ownership_entity']==E(c)),Z)
  # Actual-cost GP; diagnostic GL variance and standard COGS not added separately.
  fin['GROSS_PROFIT']=fin['INTERNAL_NET_SALES']+fin['EXTERNAL_NET_SALES']-fin['ACTUAL_COGS']-fin['FREIGHT']
  for line in ['INTERNAL_NET_SALES','EXTERNAL_NET_SALES','ACTUAL_COGS','STANDARD_COGS','MANUFACTURING_VARIANCE','STOCK_VALUE','GIT_VALUE','FREIGHT','GROSS_PROFIT']:
   put('D23',entity_id=E(c),period=p,line_code=line,amount_local=m(fin[line]),currency='USD',report_version='FINAL',consolidation_scope='LEGAL_ENTITY',published_at=ts(day(nd,3),'10:00:00'))
  put('D29',reference_id=uid('REF'),entity_id=E(c),period=p,component='VARIANCE',ipc=None,method='DEMO_GL_REFERENCE',amount=g,currency='USD',workbook_version='DEMO-REFERENCE',cell_ref='gl_variance:'+C(c)+':'+p,approval_status='APPROVED')
  for code in ['STOCK_VALUE','GIT_VALUE','GROSS_PROFIT']:
   put('D29',reference_id=uid('REF'),entity_id=E(c),period=p,component=code,ipc=None,method='DEMO_SOURCE_REFERENCE',amount=m(fin[code]),currency='USD',workbook_version='DEMO-REFERENCE',cell_ref='financial_reporting:'+E(c)+':'+p,approval_status='APPROVED')
 agg=defaultdict(lambda:[Z,Z])
 for r in T['D08']:
  if r['period']==p: agg[r['ipc'],r['plant_id'],'SOH_VALUE'][0]+=r['qty'];agg[r['ipc'],r['plant_id'],'SOH_VALUE'][1]+=r['value_local']
 for r in T['D09']:
  if r['period']==p: agg[r['ipc'],r['to_plant'],'GIT_VALUE'][0]+=r['qty'];agg[r['ipc'],r['to_plant'],'GIT_VALUE'][1]+=r['value_local']
 for (ipc,plant,met),(q,val) in sorted(agg.items()):
  line=uid('MFR'); put('D10',report_id='DEMO-MFR-'+p,line_id=line,ipc=ipc,plant_id=plant,period=p,report_metric=met,amount=m(val),currency='USD',quantity=m(q),uom='KG',published_at=ts(day(nd,2),'07:00:00'),report_version='FINAL',checksum=h([line,ipc,plant,met,q,val]))
  payload={'demo_ipc':ipc,'demo_plant':plant,'demo_metric':met,'demo_amount':num(val),'demo_currency':'USD'}
  put('D11',extract_id='DEMO-ZG-'+p,source_row_id=uid('ZROW'),period=p,source_payload=payload,source_schema_version='SYNTHETIC-V1',mapping_status='MAPPED_DEMO',source_record_hash=h(payload))
acc=defaultdict(lambda:[Z,Z])
for period,p,ipc,l,n,v,bid in sold_details:acc[ipc,p,period][0]+=n;acc[ipc,p,period][1]+=m(n*l['cost'])
for (ipc,p,period),(q,val) in acc.items():put('D07',ipc=ipc,plant_id=p,period=period,acc_per_base_unit=m(val/q),base_uom='KG',currency='USD',sales_volume=m(q),acc_value=m(val),revision='FINAL')
# Baselines computed from initial historical purchases.
bp=defaultdict(list)
for r in T['D04']:
 if r['markup_version_id'] and r['ipc'] in raw and '2023-01-01'<=r['receipt_date']<='2023-06-30':
  v=next(v for v in T['D12'] if v['markup_version_id']==r['markup_version_id'])
  bp[r['ipc'],v['seller_entity'],v['buyer_entity'],r['buyer_plant']].append(r)
for (ipc,a,b,p),rr in bp.items():
 q=sum((r['qty'] for r in rr),Z);v=sum((r['qty']*r['unit_price'] for r in rr),Z)
 put('D19',baseline_id=uid('BP'),ipc=ipc,seller_entity=a,buyer_entity=b,plant_id=p,window_start=START,window_end='2023-06-30',weighted_price_per_kg=m(v/q),currency='USD',total_qty_kg=m(q),method='QTY_WEIGHTED',approved=True,source_line_count=len(rr))
# Clean demonstration run metadata. All numbers are seeded reference calculations, not executed production engine outputs.
for k in range(36):
 p=month(k);nxt=next_month(p);run='DEMO-RUN-'+p
 put('E03',run_id=run,state='STATE2',scope_id='DEMO-GROUP',period=p,as_of=ts(day(nxt,3),'11:00:00'),run_type='FINAL',input_snapshot_id='DEMO-SNAP-'+p,policy_version='DEMO-POLICY-V1',code_version='GEN-V1',status='REVIEW',input_hash=h([p,'DEMO',4242]),started_at=ts(day(nxt,3),'11:01:00'),finished_at=ts(day(nxt,3),'11:02:00'))
 put('D31',audit_id=uid('AUD'),run_id=run,object_type='RULE_RUN',object_id=run,action='CREATED',actor_id='DEMO-GENERATOR',actor_role='SYSTEM',event_ts=ts(day(nxt,3),'11:02:00'),rule_version='DEMO-V1',decision='PENDING',reason='Synthetic reference run for review; no real financial posting',payload_hash=h([run,p]),input_snapshot_id='DEMO-SNAP-'+p)
vmap={v['markup_version_id']:v for v in T['D12']}
def impact(p,ent,ipc,event,version,amount,basis,stage,dataset,key,component,direction='ADD_BACK'):
 if not amount:return
 row=put('E04',adjustment_id=uid('ADJ'),run_id='DEMO-RUN-'+p,entity_id=ent,period=p,component=component,source_event_id=event,revision_id=version,ipc=ipc,amount_local=m(amount),currency='USD',amount_group=m(amount),direction=direction,measure_basis=basis,recognition_stage=stage,method_id='DEMO-BATCH-FIFO',confidence_status='EXACT_DEMO',rule_version='DEMO-V1',lineage_id=uid('LIN'))
 put('E05',lineage_id=row['lineage_id'],result_id=row['adjustment_id'],dataset_id=dataset,source_row_key=key,role='INPUT',path_id='DEMO-PATH-'+str(event),quantity_share=ONE,contribution=m(amount),rule_id='DEMO-V1',source_hash=h([dataset,key]))
for p,pl,ipc,l,q,row in stock_details:
 for v,u in l['up'].items():
  key='|'.join([row['snapshot_id'],pl,ipc,l['batch']]);impact(p,E(PE[pl]),ipc,l['batch'],v,q*u,'STOCK','ON_HAND','D08',key,'INVENTORY')
for p,s,row in transit_details:
 for v,u in s['up'].items():impact(p,E(PE[s['b']]),s['ipc'],s['shp'],v,s['q']*u,'STOCK','IN_TRANSIT','D09',s['shp']+'|1|'+p,'INVENTORY')
for p,pl,ipc,l,q,row,bid in sold_details:
 for v,u in l['up'].items():
  a=m(q*u); impact(p,E(PE[pl]),ipc,bid,v,a,'PL_FLOW','SOLD','D20',bid+'|1','COGS')
  impact(p,vmap[v]['seller_entity'],ipc,bid,v,-a,'PL_FLOW','SOLD','D20',bid+'|1','COGS','DEDUCT')
for v in T['D12']:
 if v['current_markup']==v['previous_markup']:continue
 for k in range(36):
  p=month(k)
  if not(v['valid_from'][:7]<=p<v['valid_to'][:7]): continue
  relevant=[r for r in T['D08'] if r['period']==p and r['ipc']==v['ipc'] and r['owner_entity']==v['buyer_entity']]
  # Only stock with genealogy from the seller in this revision is eligible.
  relevant=[r for r in relevant if any(orgn in PE and E(PE[orgn])==v['seller_entity'] for (rm,orgn) in L[r['batch_id']]['roots'] if rm==v['ipc'])]
  q=sum((r['qty'] for r in relevant),Z);old=sum((r['qty'] for r in relevant if v['markup_version_id'] not in L[r['batch_id']]['up']),Z)
  share=m(old/q) if q else Z
  put('E07',phase_id=uid('PHASE'),entity_id=v['buyer_entity'],scope_ipc=v['ipc'],revision_id=v['markup_version_id'],month=p,recommended_phase='P1' if share>0 else 'P2',approved_phase=None,old_stock_share=share,turnover_days=D(30)+m(share*D(90)),confidence=D('.85') if share>0 else D('.95'),rules_version='DEMO-R13-V1',reason='Seller-specific closing RM stock heuristic; downstream recognition and purchasing stability need approval',approved_by=None)
# Separate batch metadata and underlying revision cost slices, including historical exhausted lots.
for b,l in L.items():
 X['batch_master'].append({'batch_id':b,'ipc':l['ipc'],'plant_id':l['plant'],'unit_cost':l['cost'],'currency':'USD','production_order_id':l['order'],'ending_qty_kg':l['q'],'group_unit_cost':l['group_cost']})
 for v,u in l['up'].items():X['batch_tp_cost_slice'].append({'batch_id':b,'markup_version_id':v,'tp_uplift_per_kg':u,'currency':'USD'})
 for (r,o),ratio in l['roots'].items():X['batch_rm_genealogy'].append({'batch_id':b,'root_rm_ipc':r,'origin_plant':o,'root_qty_per_kg':ratio})
# Source row hashes and actual source keys for evidence; canonical source provenance is carried in an extra manifest.
source_index={}
for r in T['D08']:source_index['D08','|'.join([r['snapshot_id'],r['plant_id'],r['ipc'],r['batch_id']])]=r
for r in T['D09']:source_index['D09',r['shipment_id']+'|1|'+r['period']]=r
for r in T['D20']:source_index['D20',r['billing_id']+'|1']=r
path_by_sale={(r['billing_id'],r['root_rm_ipc'],E(PE[r['origin_plant']])):r['path_id'] for r in T['D14']}
adjmap={r['adjustment_id']:r for r in T['E04']}
for r in T['E05']:
 source=source_index[r['dataset_id'],r['source_row_key']]
 r['source_hash']=h({k:num(v) for k,v in source.items()})
 adj=adjmap[r['result_id']]
 if r['dataset_id']=='D20':
  r['path_id']=path_by_sale[(source['billing_id'],vmap[adj['revision_id']]['ipc'],vmap[adj['revision_id']]['seller_entity'])]
# Period-aligned source manifests: hashes refer to actual canonical rows, not just IDs.
period_sources=defaultdict(list)
for code in ['D01','D02','D03','D04','D07','D08','D09','D10','D11','D13','D14','D18','D20','D21','D22','D23']:
 for row_number,row in enumerate(T[code],1):
  period=row.get('period') or (row.get('finish_ts') or row.get('receipt_date'))[:7]
  rowhash=h({k:num(v) for k,v in row.items()})
  period_sources[period].append(rowhash)
  X['source_record_manifest'].append({'dataset_id':code,'source_system':'SYNTHETIC-DEMO','source_file_id':code+'_'+period,'source_record_id':f'{code}:{len(X["source_record_manifest"])+1:07d}','canonical_row_number':row_number,'loaded_at':ts(day(next_month(period),3),'10:30:00' if code=='D23' else '09:00:00'),'source_hash':rowhash,'schema_version':'DEMO-V1','snapshot_id':'DEMO-SNAP-'+period})
for r in T['E03']:r['input_hash']=h(sorted(period_sources[r['period']]))
# Save raw lineage and domain tables. CSV is canonical typed by schema; parquet is equivalent.
def write_table(path,rows,fields,types=None):
 with path.open('w',newline='',encoding='utf-8') as f:
  wr=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore');wr.writeheader();wr.writerows({k:num(r.get(k)) for k in fields} for r in rows)
def export(out):
 (out/'csv').mkdir(parents=True,exist_ok=True);(out/'parquet').mkdir(exist_ok=True)
 for old in (out/'parquet').glob('*.parquet'):old.unlink()
 manifest={'synthetic':True,'seed':4242,'profile':'pilot','history':'2023-01 through 2025-12','future_plan':'2026-01 through 2026-12','data_currency':'USD','tables':[]}
 for k,s in S.items():
  rows=T[k]; fs=[f['name'] for f in s['fields']];ty={f['name']:f['type'].rstrip('?') for f in s['fields']}
  # Raw import metadata is separate in source manifest; canonical tables keep contract columns.
  fn=k+'_'+s['table']+'.csv';path=out/'csv'/fn;write_table(path,rows,fs,ty)
  manifest['tables'].append({'id':k,'name':s['table'],'rows':len(rows),'csv':fn,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'parquet_sha256':(hashlib.sha256((out/'parquet'/path.with_suffix('.parquet').name).read_bytes()).hexdigest() if (out/'parquet'/path.with_suffix('.parquet').name).exists() else None)})
 for name,rows in sorted(X.items()):
  if not rows:continue
  fs=list(rows[0]); ty={f:('money' if isinstance(rows[0][f],D) else 'int' if isinstance(rows[0][f],int) else 'str') for f in fs};fn='X_'+name+'.csv';path=out/'csv'/fn;write_table(path,rows,fs,ty)
  manifest['tables'].append({'id':'X','name':name,'rows':len(rows),'csv':fn,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'parquet_sha256':(hashlib.sha256((out/'parquet'/path.with_suffix('.parquet').name).read_bytes()).hexdigest() if (out/'parquet'/path.with_suffix('.parquet').name).exists() else None)})
 manifest['metrics']={'entities':len(countries),'plants':len(PE),'unique_materials':len(types),'material_plant_combinations':len(material_plant),'transactions':len(T['D13']),'movements':len(T['D22']),'orders':len(X['production_output']),'total_rows':sum(t['rows'] for t in manifest['tables'])}
 (out/'manifest.json').write_text(json.dumps(manifest,indent=2));print(json.dumps(manifest['metrics'],indent=2))
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--out',default=str(ROOT/'data'));args=ap.parse_args();export(Path(args.out))
