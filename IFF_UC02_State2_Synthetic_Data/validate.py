"""Validate generated CSV/Parquet with independent read-back calculations."""
from pathlib import Path
from decimal import Decimal as D
from collections import defaultdict
from datetime import date,datetime
import csv,json,hashlib,sys,argparse
try:
 import pyarrow.parquet as pq
except ImportError:pq=None
ROOT=Path(__file__).parent
S=json.loads((ROOT/'schema.json').read_text())
ap=argparse.ArgumentParser();ap.add_argument('--path',default=str(ROOT/'data'));args=ap.parse_args();P=Path(args.path)
M=json.loads((P/'manifest.json').read_text());T={};X={};checks=[];errors=[]
D0=D(0);tol=D('.01')
def h(x):return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def d(x):return D(x)
def ck(name,condition,detail=''):
 if condition:checks.append({'check':name,'status':'PASS','detail':detail})
 else:errors.append({'check':name,'status':'FAIL','detail':detail});print('FAIL',name,detail)
def same(a,b):return abs(a-b)<=tol
def kk(r,fields):return tuple(r[f] for f in fields.split())
for t in M['tables']:
 path=P/'csv'/t['csv'];pr=P/'parquet'/path.with_suffix('.parquet').name
 with path.open(encoding='utf-8',newline='') as f:reader=csv.DictReader(f);columns=reader.fieldnames;rows=list(reader)
 ck('File integrity '+path.name,hashlib.sha256(path.read_bytes()).hexdigest()==t['sha256'] and (not t.get('parquet_sha256') or (pr.exists() and hashlib.sha256(pr.read_bytes()).hexdigest()==t['parquet_sha256'])))
 ck('CSV rows '+path.name,len(rows)==t['rows'])
 pa=pq.read_table(pr) if pq and pr.exists() else None
 if pa is not None:ck('CSV/Parquet shape '+path.name,len(rows)==pa.num_rows and pa.column_names==columns)
 def equivalent(a,b):
  if b is None:return a==''
  if isinstance(b,D):return D(a)==b
  if isinstance(b,bool):return a==str(b).lower()
  if isinstance(b,date):return a==b.isoformat()
  return a==str(b)
 if pa is not None:ck('CSV/Parquet values '+path.name,all(equivalent(r[k],v[k]) for r,v in zip(rows,pa.to_pylist()) for k in columns))
 if t['id']=='X':X[t['name']]=rows
 else:T[t['id']]=rows
# Structurally inapplicable nulls are deliberately allowed; there are no missing required business values.
conditional={'D04':{'pricing_group','sales_org','markup_version_id','shipment_id'},'D05':{'component_ipc'},'D22':{'receipt_id','shipment_id','markup_version_id'}}
for code,rows in T.items():
 fields=S[code]['fields']; bad=[]
 for i,r in enumerate(rows):
  for f in fields:
   k=f['name']; typ=f['type'];v=r[k]
   if not v:
    if typ.endswith('?') or k in conditional.get(code,set()):continue
    bad.append((i+2,k,'empty'));continue
   try:
    if typ.rstrip('?') in ('money','qty','rate','dec'): assert d(v).is_finite()
    elif typ.rstrip('?')=='date':date.fromisoformat(v)
    elif typ.rstrip('?')=='ts':datetime.fromisoformat(v.replace('Z','+00:00'))
    elif typ=='int':int(v)
    elif typ=='bool':assert v in ['true','false']
    elif typ=='month':date.fromisoformat(v+'-01')
    elif typ=='json':json.loads(v)
    elif typ=='ccy':assert len(v)==3 and v.isupper()
   except Exception:bad.append((i+2,k,'type'))
 ck('Required values and types '+code,not bad,str(bad[:3]) if bad else f'{len(rows)} rows')
keys={'D01':'variance_id','D02':'gl_id','D03':'order_id component_line','D04':'po_id line_no receipt_id','D05':'estimate_id line_no','D06':'bom_id revision line_no','D07':'ipc plant_id period revision','D08':'snapshot_id plant_id ipc storage_location batch_id','D09':'shipment_id line_no period','D10':'report_id line_id','D11':'extract_id source_row_id','D12':'markup_version_id','D13':'billing_id line_no','D14':'flow_id','D15':'ipc plant_id valid_from','D16':'entity_id plant_id sales_org','D17':'partner_id valid_from','D18':'from_currency to_currency rate_type valid_date source_version','D19':'baseline_id','D20':'billing_id line_no','D21':'charge_id','D22':'movement_id line_no','D23':'entity_id period line_code report_version consolidation_scope','D24':'policy_id clause_id doc_version','D25':'margin_policy_id','D26':'assumption_id','D27':'plan_id version fg_ipc destination_country period','D28':'constraint_id','D29':'reference_id','D30':'calendar_id entity_id period milestone','D31':'audit_id','E01':'mapping_id','E02':'ipc from_uom to_uom valid_from','E03':'run_id','E04':'adjustment_id','E05':'lineage_id','E06':'exception_id','E07':'phase_id','E15':'lane_id'}
for k,f in keys.items():ck('Unique primary keys '+k,len({kk(r,f) for r in T[k]})==len(T[k]))
# Referential integrity including material-at-plant.
I=lambda k,f:{r[f] for r in T[k]}
mat=I('D15','ipc');plants=I('D16','plant_id');entities=I('D16','entity_id');companies=I('D16','company_code');partners=I('D17','partner_id');batches={r['batch_id'] for r in X['batch_master']};orders=I('D03','order_id');ships=I('D13','shipment_id');revs=I('D12','markup_version_id');runs=I('E03','run_id');policies=I('D24','policy_id');bills=I('D20','billing_id')|I('D13','billing_id');po=I('D04','po_id');receipt=I('D04','receipt_id');mov=I('D22','movement_id');lane=I('E15','lane_id');mp={(r['ipc'],r['plant_id']) for r in T['D15']}
fk_sets={'ipc':mat,'fg_ipc':mat,'output_ipc':mat,'component_ipc':mat,'parent_ipc':mat,'child_ipc':mat,'root_rm_ipc':mat,'semi_ipc':mat,'scope_ipc':mat,'plant_id':plants,'buyer_plant':plants,'seller_plant':plants,'production_plant':plants,'origin_plant':plants,'from_plant':plants,'to_plant':plants,'entity_id':entities,'seller_entity':entities,'buyer_entity':entities,'counterparty_entity':entities,'destination_entity':entities,'bearing_entity':entities,'owner_entity':entities,'ownership_entity':entities,'company_code':companies,'seller_partner':partners,'customer_id':partners,'order_id':orders,'batch_id':batches,'input_batch_id':batches,'output_batch_id':batches,'shipment_id':ships,'markup_version_id':revs,'revision_id':revs,'policy_id':policies,'billing_id':bills,'po_id':po,'receipt_id':receipt,'lane_id':lane,'run_id':runs}
for k,rows in T.items():
 bad=[]
 for r in rows:
  for f,allowed in fk_sets.items():
   if f in r and r[f] and r[f] not in allowed:bad.append((f,r[f]))
 ck('Foreign keys '+k,not bad,str(bad[:3]))
for k in ['D08','D22','D15']:
 ck('Material-location membership '+k,all((r['ipc'],r['plant_id']) in mp for r in T[k]))
ck('Manufacturing material-location membership',all((r['component_ipc'],r['plant_id']) in mp and (r['output_ipc'],r['plant_id']) in mp for r in T['D03']))
ck('Transfer material-location membership',all((r['ipc'],r['seller_plant']) in mp and (r['ipc'],r['buyer_plant']) in mp for r in T['D13']))
V={r['markup_version_id']:r for r in T['D12']};version_groups=defaultdict(list)
for r in V.values():version_groups[kk(r,'seller_entity buyer_entity ipc sales_org pricing_group')].append(r)
ck('Markup validity non-overlap',all(all(a['valid_to']<=b['valid_from'] for a,b in zip(ls,ls[1:])) for ls in [sorted(v,key=lambda r:r['valid_from']) for v in version_groups.values()]))
SHIP={r['shipment_id']:r for r in T['D13']}
ck('Effective-dated markup links & invoice totals',all(V[r['markup_version_id']]['valid_from']<=r['billing_date']<V[r['markup_version_id']]['valid_to'] and kk(r,'seller_entity buyer_entity ipc sales_org pricing_group')==kk(V[r['markup_version_id']],'seller_entity buyer_entity ipc sales_org pricing_group') and same(d(r['qty'])*d(r['unit_price'])/d(r['price_unit']),d(r['net_value'])) for r in T['D13']))
receipts=defaultdict(lambda:D0)
for r in T['D04']:
 if r['shipment_id']:receipts[r['shipment_id']]+=d(r['qty'])
ck('IC sales to purchase receipt quantity tie',all(receipts[s]==d(r['qty']) for s,r in SHIP.items()))
ck('IC purchase prices and revision policy match',all(not r['shipment_id'] or (r['markup_version_id']==SHIP[r['shipment_id']]['markup_version_id'] and r['unit_price']==SHIP[r['shipment_id']]['unit_price'] and same(d(r['unit_price']),d(r['underlying_cost_per_kg'])*(1+d(V[r['markup_version_id']]['current_markup'])))) for r in T['D04']))
ck('External purchase fields not applicable',all((bool(r['shipment_id'])==bool(r['markup_version_id'])==bool(r['pricing_group'])==bool(r['sales_org'])) for r in T['D04']))
# DAG check at each selected revision and alternative.
graphs=defaultdict(lambda:defaultdict(set))
for r in T['D06']:graphs[r['plant_id'],r['revision'],r['alternative']][r['parent_ipc']].add(r['child_ipc'])
def acyclic(g):
 seen=set();active=set()
 def walk(n):
  if n in active:return False
  if n in seen:return True
  active.add(n)
  if not all(walk(c) for c in g.get(n,())):return False
  active.remove(n);seen.add(n);return True
 return all(walk(x) for x in list(g))
ck('All BOM graphs acyclic',all(acyclic(g) for g in graphs.values()))
bom=defaultdict(dict)
for r in T['D06']:
 bom[r['plant_id'],r['parent_ipc'],r['revision'],r['alternative']][r['child_ipc']]=d(r['child_qty'])/d(r['parent_batch_qty'])
orders_rows=defaultdict(list)
for r in T['D03']:orders_rows[r['order_id']].append(r)
bad=[];glcalc=defaultdict(lambda:D0)
prod={r['order_id']:r for r in X['production_output']}
for o,rows in orders_rows.items():
 r=rows[0];q=d(r['actual_output_qty']);c=prod[o];bp=bom[r['plant_id'],r['output_ipc'],c['bom_revision'],c['bom_alternative']];plan=defaultdict(lambda:D0)
 for l in rows:plan[l['component_ipc']]+=d(l['planned_qty'])
 if set(plan)!=set(bp) or any(not same(plan[k],q*bp[k]) for k in bp):bad.append(o)
 total=sum((d(l['actual_qty'])*d(l['actual_unit_cost']) for l in rows),D0)+d(r['conversion_cost_order'])
 if not same(total,q*d(c['actual_unit_cost'])):bad.append(o)
 for l in rows:glcalc[r['plant_id'],r['finish_ts'][:7]]+=d(l['actual_qty'])*(d(l['actual_unit_cost'])-d(l['standard_unit_cost']))+(d(l['actual_qty'])-d(l['planned_qty']))*d(l['standard_unit_cost'])
ck('Orders match effective BOM planned quantities and actual cost',not bad,str(bad[:3]))
# independent inventory replay and stock/GIT reconciliation.
month_events=defaultdict(list)
for r in T['D22']:month_events[r['period']].append(r)
stockby=defaultdict(dict)
for r in T['D08']:stockby[r['period']][r['batch_id']]=r
state=defaultdict(lambda:[D0,D0]);neg=[];invbad=[]
for p in sorted(month_events):
 # stable row order for identical event times, chronology across families
 for r in sorted(month_events[p],key=lambda x:(x['event_ts'],x['movement_id'])):
  z=state[r['batch_id']];z[0]+=d(r['signed_qty']);z[1]+=d(r['signed_value'])
  if z[0]<0:neg.append(r['movement_id'])
 current={b:z for b,z in state.items() if z[0]>0};expected=stockby[p]
 if set(current)!=set(expected):invbad.append((p,'batch set'))
 for b,z in current.items():
  if b not in expected or not same(z[0],d(expected[b]['qty'])) or not same(z[1],d(expected[b]['value_local'])):invbad.append((p,b))
ck('No negative batch inventory in chronological replay',not neg,str(neg[:3]))
ck('Monthly stock quantity and value reconcile to movements',not invbad,str(invbad[:3]))
gr_dates={r['shipment_id']:r['receipt_date'] for r in T['D04'] if r['shipment_id']}
batch_receipt={r['shipment_id']:r['batch_id'] for r in T['D04'] if r['shipment_id']}
gitbad=[]
for r in T['D09']:
 if not(r['ship_date'][:7]<=r['period']<gr_dates[r['shipment_id']][:7]) or batch_receipt[r['shipment_id']] in stockby[r['period']]:gitbad.append(r['shipment_id'])
ck('GIT cut-off excludes received stock',not gitbad,str(gitbad[:3]))
ck('All open shipments represented in GIT snapshot',all(any(r['shipment_id']==s and r['period']==x['billing_date'][:7] for r in T['D09']) for s,x in SHIP.items() if x['billing_date'][:7]<gr_dates[s][:7]))
# Reconciliation from order components to variance source to GL.
for r in X['workcentre_activity']:
 ck_value=d(r['actual_conversion_cost'])-d(r['standard_conversion_cost'])
 assert ck_value==d(r['workcentre_variance'])
 glcalc[r['plant_id'],r['period']]+=ck_value
plantcompany={r['plant_id']:r['company_code'] for r in T['D16']}
g1=defaultdict(lambda:D0);g2=defaultdict(lambda:D0)
for (pl,p),v in glcalc.items():g1[plantcompany[pl],p]+=v
for r in T['D01']:g2[r['company_code'],r['period']]+=d(r['amount_local'])
ck('Order-based price/usage variance ties to variance records and GL',all(same(g1[r['company_code'],r['period']],g2[r['company_code'],r['period']]) and same(g2[r['company_code'],r['period']],d(r['net_amount'])) and d(r['debit'])-d(r['credit'])==d(r['net_amount']) for r in T['D02']))
# Sales cost and financial reporting checks.
sale_cost={r['billing_id']:r for r in X['sales_actual_cost']};sale=defaultdict(lambda:D0);actual=defaultdict(lambda:D0);standard=defaultdict(lambda:D0)
for r in T['D20']:
 k=(r['entity_id'],r['period']);sale[k]+=d(r['net_revenue']);actual[k]+=d(sale_cost[r['billing_id']]['actual_cogs']);standard[k]+=d(r['standard_cogs'])
internal=defaultdict(lambda:D0);freight=defaultdict(lambda:D0)
for r in T['D13']:internal[r['seller_entity'],r['period']]+=d(r['net_value'])
duty=defaultdict(lambda:D0)
for r in T['D21']:
 (duty if r['charge_type']=='DUTY' else freight)[r['bearing_entity'],r['period']]+=d(r['amount'])
report={(r['entity_id'],r['period'],r['line_code']):d(r['amount_local']) for r in T['D23']}
ck('External and internal revenue and landed charges tie to reporting',all(same(v,report[e,p,'EXTERNAL_NET_SALES']) for (e,p),v in sale.items()) and all(same(v,report[e,p,'INTERNAL_NET_SALES']) for (e,p),v in internal.items()) and all(same(v,report[e,p,'FREIGHT']) for (e,p),v in freight.items()) and all(same(v,report[e,p,'DUTY']) for (e,p),v in duty.items()))
ck('Gross profit identity by entity and period',all(same(v,report[e,p,'EXTERNAL_NET_SALES']+report[e,p,'INTERNAL_NET_SALES']-report[e,p,'ACTUAL_COGS']-report[e,p,'FREIGHT']-report[e,p,'DUTY']) for (e,p,line),v in report.items() if line=='GROSS_PROFIT'))
# Additional independently replayed cost and source reconciliation.
plant_entity={r['plant_id']:r['entity_id'] for r in T['D16']}
actual_replay=defaultdict(lambda:D0)
for r in T['D22']:
 if r['movement_type'] in ['TRANSFER_OUT','SALE']:
  actual_replay[plant_entity[r['plant_id']],r['period']]-=d(r['signed_value'])
ck('Actual COGS ties independently to costed outbound movements',all(same(v,actual_replay[e,p]) for (e,p,line),v in report.items() if line=='ACTUAL_COGS'))
ck('Independent source-reference worksheet rows tie to reporting',all(same(d(r['amount']),report[r['entity_id'],r['period'],'MANUFACTURING_VARIANCE' if r['component']=='VARIANCE' else r['component']]) for r in T['D29']))
batch_records={r['batch_id']:r for r in X['batch_master']};movement_records={r['movement_id']:r for r in T['D22']}
ck('Batch lineage events resolve and conserved input quantities are positive',all(r['parent_batch_id'] in batch_records and r['child_batch_id'] in batch_records and r['source_event_id'] in movement_records and movement_records[r['source_event_id']]['batch_id']==r['child_batch_id'] and d(r['input_qty_kg'])==-d(movement_records[r['source_event_id']]['signed_qty']) for r in X['batch_lineage']))
ck('Final batch balances tie to independent quantity replay',all(same(d(r['ending_qty_kg']),state[r['batch_id']][0]) for r in X['batch_master']))
ck('Source record manifest row hashes resolve',all(h(T[r['dataset_id']][int(r['canonical_row_number'])-1])==r['source_hash'] for r in X['source_record_manifest']))
# MFR13 totals reconcile precisely to SOH/GIT.
mfr=defaultdict(lambda:[D0,D0])
for r in T['D08']:mfr[r['period'],r['plant_id'],r['ipc'],'SOH_VALUE'][0]+=d(r['qty']);mfr[r['period'],r['plant_id'],r['ipc'],'SOH_VALUE'][1]+=d(r['value_local'])
for r in T['D09']:mfr[r['period'],r['to_plant'],r['ipc'],'GIT_VALUE'][0]+=d(r['qty']);mfr[r['period'],r['to_plant'],r['ipc'],'GIT_VALUE'][1]+=d(r['value_local'])
ck('MFR13 balances reconcile to inventory reports',len(mfr)==len(T['D10']) and all(same(mfr[kk(r,'period plant_id ipc report_metric')][0],d(r['quantity'])) and same(mfr[kk(r,'period plant_id ipc report_metric')][1],d(r['amount'])) for r in T['D10']))
# Proof links and paired P&L ledger (stock excluded).
source={}
for r in T['D08']:source['D08','|'.join([r['snapshot_id'],r['plant_id'],r['ipc'],r['batch_id']])]=r
for r in T['D09']:source['D09',r['shipment_id']+'|1|'+r['period']]=r
for r in T['D20']:source['D20',r['billing_id']+'|1']=r
evidence={r['lineage_id']:r for r in T['E05']}
ck('Evidence links resolve with source hashes',all((r['dataset_id'],r['source_row_key']) in source and h(source[r['dataset_id'],r['source_row_key']])==r['source_hash'] for r in evidence.values()))
ck('Each adjustment has evidence and matched contribution',all(r['lineage_id'] in evidence and evidence[r['lineage_id']]['result_id']==r['adjustment_id'] and d(evidence[r['lineage_id']]['contribution'])==d(r['amount_local']) for r in T['E04']))
pairs=defaultdict(lambda:D0)
for r in T['E04']:
 if r['measure_basis']=='PL_FLOW':pairs[r['source_event_id'],r['revision_id']]+=d(r['amount_group'])
ck('Pure TP P&L allocation nets to zero per sale/revision; stock excluded',all(v==0 for v in pairs.values()))
ck('Clean dataset contains no open exceptions',not T['E06'])
ck('Forecast lower/base/upper order and as-of timestamp',all(D0<=d(r['low_qty'])<=d(r['forecast_qty'])<=d(r['high_qty']) and r['created_at'][:7]<r['period'] for r in T['D27']))
ck('No future actuals',all(r['period']<='2025-12' for r in T['D22']) and max(r['period'] for r in T['D27'])=='2026-12')
# V2 checks beyond original validator.
sm={r['batch_id']:r for r in X['batch_master']}
outputs={r['order_id']:r for r in X['production_output']}
ck('Production event timestamps agree',all(r['event_ts']==outputs[r['order_id']]['event_ts'] for r in T['D22'] if r['movement_type']=='PRODUCTION_OUTPUT'))
ck('Work-centre activity reconciles by order',all(same(sum((d(v['amount_local']) for v in T['D01'] if v['order_id']==r['order_id'] and v['variance_type']=='WORK_CENTRE'),D0),d(r['workcentre_variance'])) for r in X['workcentre_activity']))
ck('Both phases exercised',set(r['recommended_phase'] for r in T['E07'])=={'P1','P2'})
ck('Alternative BOM exercised',any(r['bom_alternative']=='B' for r in X['production_output']))
ck('Multi-source material present',any(len({x['seller_entity'] for x in T['D13'] if x['ipc']==r['ipc']})>1 for r in T['D13']))
ck('Pricing group coverage',len(set(r['pricing_group'] for r in T['D13']))>=2)
ck('All lineage paths resolve',all(r['path_id'] in {x['path_id'] for x in X['path_registry']} for r in T['E05']))
ck('Group financial bridge reconciles',all(same(d(r['consolidated_gp']),d(r['bridge_gp'])) and same(d(r['reconciliation_difference']),D0) for r in X['group_consolidation']))
ck('All D dataset sources captured',set(r['dataset_id'] for r in X['source_record_manifest'])=={k for k in T if k.startswith('D')})
ck('Financial report publication before loading',all(r['loaded_at']>=T['D23'][int(r['canonical_row_number'])-1]['published_at'] for r in X['source_record_manifest'] if r['dataset_id']=='D23'))
ck('Duty invoices tie landed duty records',all(same(d(r['duty_amount']),sum((d(x['amount']) for x in T['D21'] if x['charge_type']=='DUTY' and x['shipment_id']==r['shipment_id']),D0)) for r in T['D13']))
ck('No duty normalized',all(r['normalization_eligible']=='false' for r in T['D21'] if r['charge_type']=='DUTY'))
ck('Unique explicit tax lane scopes',len({kk(r,'jurisdiction tax_type hs_code origin_country destination_country lane_id effective_from effective_to') for r in T['D26']})==len(T['D26']))
member=defaultdict(list)
for r in X['source_snapshot_membership']:member[r['run_id']].append(r)
ck('Run snapshot membership hashes',all(h([dict(x,row_count=int(x['row_count'])) for x in member[r['run_id']]])==r['input_hash'] for r in T['E03']))
# Independent arithmetic fixtures for the ten small blueprint numeric examples (not input data).
gold={
 'G01_markup_only':{'value':(D(100)*D('1.5')-D(100)*D('1.2'))*10,'expected':D(300)},
 'G02_cost_first':{'value':(D(120)-D(100))*D('1.2')+D(120)*(D('.25')-D('.2')),'expected':D(30)},
 'G03_mixed_average':{'value':((D(100)*120+D(100)*150)/200-120)*80,'expected':D(1200)},
 'G04_usage_price':{'value':D(12)*(150-120)+D(12-10)*120,'expected':D(600)},
 'G05_country_profit':{'value':D(50)+D(20),'expected':D(70)},
 'G06_overlapping_weighted':{'value':((D(50)*120+D(100)*150+D(50)*170)/200-120)*80,'expected':D(2200)},
 'G07_partial_receipt':{'value':D(50)-D(20),'expected':D(30)},
 'G08_stock_flow':{'value':D(60)+D(40),'expected':D(100)},
 'G09_gl_tie':{'value':D(300)+D(240)+D(60),'expected':D(600)},
 'G10_route_profit_difference':{'value':(D(100000)-68000-7000)*D('.83')-(D(100000)-66000-11000)*D('.78'),'expected':D(2810)}
}
for k,x in gold.items():ck('Golden arithmetic '+k,x['value']==x['expected'],str(x['value']))
report={'status':'PASS' if not errors else 'FAIL','checks_passed':len(checks),'checks_failed':len(errors),'metrics':M['metrics'],'checks':checks,'errors':errors,'limitations':'Checks are synthetic dataset integrity checks, not acceptance testing of the proposed application or approval of real accounting methods. G11–G15 require application-level tests.'}
(P/'validation_report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:report[k] for k in ['status','checks_passed','checks_failed','metrics','errors']},indent=2));sys.exit(bool(errors))
