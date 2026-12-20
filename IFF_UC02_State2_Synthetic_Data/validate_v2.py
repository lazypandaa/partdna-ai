"""Independent v2-specific CSV checks, including X-series schema and scenario arithmetic."""
from pathlib import Path
import json,csv,hashlib,collections,sys,argparse
from decimal import Decimal as D
from datetime import date,datetime
p=argparse.ArgumentParser();p.add_argument('--path',default='data');a=p.parse_args();root=Path(a.path);S=json.loads(Path('schema.json').read_text());M=json.loads((root/'manifest.json').read_text());T={};results=[]
def ck(name,ok,detail=''):results.append(dict(check=name,status='PASS' if ok else 'FAIL',detail=detail))
def h(o):return hashlib.sha256(json.dumps(o,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def same(a,b):return abs(D(a)-D(b))<=D('.01')
for t in M['tables']:
 k=t['id'] if t['id']!='X' else 'X_'+t['name'];f=root/'csv'/t['csv'];r=csv.DictReader(f.open());fields=r.fieldnames;rows=list(r);T[k]=rows
 ck(k+' integrity',hashlib.sha256(f.read_bytes()).hexdigest()==t['sha256'] and len(rows)==t['rows'])
 fs=S[k]['fields'];ck(k+' columns',[v['name'] for v in fs]==fields)
 pk=S[k].get('primary_key',[]);ck(k+' unique keys',bool(pk) and len({tuple(r[c] for c in pk) for r in rows})==len(rows))
 err=[]
 for i,r in enumerate(rows):
  for field in fs:
   c=field['name'];v=r[c];ty=field['type'].rstrip('?')
   if not v:
    if field['type'].endswith('?') or k in ['D04','D05','D22']:continue
    err.append((i,c,'blank'));continue
   try:
    if ty in ('money','qty','rate','dec'):assert D(v).is_finite()
    elif ty=='int':int(v)
    elif ty=='date':date.fromisoformat(v)
    elif ty=='ts':datetime.fromisoformat(v.replace('Z','+00:00'))
    elif ty=='bool':assert v in ('true','false')
    elif ty=='month':date.fromisoformat(v+'-01')
    elif ty=='json':json.loads(v)
   except Exception:err.append((i,c,'type'))
 ck(k+' all field types',not err,str(err[:3]))
# Exact independent group and snapshot checks.
b={r['batch_id']:r for r in T['X_batch_master']};po={r['shipment_id']:r for r in T['D04'] if r['shipment_id']};s=collections.defaultdict(lambda:D(0));c=collections.defaultdict(lambda:D(0));u=collections.defaultdict(lambda:D(0));ch=collections.defaultdict(lambda:D(0))
for r in T['D20']:s[r['period']]+=D(r['net_revenue']);c[r['period']]+=D(r['qty'])*D(b[r['batch_id']]['group_unit_cost'])
for r in T['D08']:u[r['period']]+=D(r['value_local'])-D(r['qty'])*D(b[r['batch_id']]['group_unit_cost'])
for r in T['D09']:u[r['period']]+=D(r['value_local'])-D(r['qty'])*D(b[po[r['shipment_id']]['batch_id']]['group_unit_cost'])
for r in T['D21']:ch[r['period']]+=D(r['amount'])
ck('Group GP independent calculation',all(same(s[r['period']]-c[r['period']]-ch[r['period']],r['consolidated_gp']) and same(u[r['period']],r['closing_unrealized_profit']) for r in T['X_group_consolidation']))
sources=collections.defaultdict(list)
for r in T['X_source_record_manifest']:sources[r['dataset_id']].append(r)
ck('All monthly membership hashes recomputed',all(h(sorted(x['source_hash'] for x in sources[r['dataset_id']] if x['loaded_at']<=r['as_of']))==r['membership_hash'] and sum(x['loaded_at']<=r['as_of'] for x in sources[r['dataset_id']])==int(r['row_count']) for r in T['X_source_snapshot_membership']))
# Batch-slice ledger amounts independently recompute, source paths resolve
sl={(r['batch_id'],r['markup_version_id']):D(r['tp_uplift_per_kg']) for r in T['X_batch_tp_cost_slice']};stock={(r['period'],r['batch_id']):r for r in T['D08']};git={(r['period'],r['shipment_id']):r for r in T['D09']};sales={r['billing_id']:r for r in T['D20']}
good=True
for r in T['E04']:
 ev=r['source_event_id'];stage=r['recognition_stage'];batch=ev if stage=='ON_HAND' else po[ev]['batch_id'] if stage=='IN_TRANSIT' else sales[ev]['batch_id']
 qty=D(stock[r['period'],ev]['qty'] if stage=='ON_HAND' else git[r['period'],ev]['qty'] if stage=='IN_TRANSIT' else sales[ev]['qty'])
 amount=qty*sl[batch,r['revision_id']]*(-1 if r['direction']=='DEDUCT' else 1)
 good &= same(amount,r['amount_local'])
ck('Ledger independent amounts',good)
sc=root.parent/'scenarios'
def read(n):return list(csv.DictReader((sc/(n+'.csv')).open()))
ck('Phase transition stock arithmetic',all(D(r['opening_old_qty'])-D(r['old_qty_consumed'])==D(r['closing_old_qty']) for r in read('phase_transition')))
ck('Phase one/two and shadow examples',all(same((D(r['current_unit_cost'])-D(r['baseline_unit_cost']))*D(r['eligible_quantity']),r['expected_impact']) for r in read('X_normalization_method_comparison')))
ck('Currency and UOM arithmetic',all(same(D(r['price'])/D(r['price_unit'])*D(r['transaction_qty'])*D(r['kg_per_transaction_unit'])*D(r['usd_per_currency']),r['expected_usd']) for r in read('currency_and_uom')))
ck('Partial receipt GIT roll-forward', [50,30,0]==[int(r['expected_remaining_git']) for r in read('shipment_partial_receipts')])
ck('Fixed margin bridge',all(D(r['net_sales'])*D(r['margin_rate'])==D(r['target_gp']) and D(r['actual_gp'])+D(r['adjustment_to_id'])==D(r['target_gp']) and D(r['adjustment_to_id'])+D(r['adjustment_to_nl'])==0 for r in read('fixed_margin')))
ck('Route economics and feasibility',all(same((D(r['revenue'])-D(r['manufacturing'])-D(r['logistics_duty']))*(1-D(r['tax_rate'])),r['expected_after_tax_profit']) and ((D(r['capacity'])>=D(r['demand']) and r['qualified']=='true' and r['compliance']=='APPROVED_DEMO')==(r['expected_eligible']=='true')) for r in read('route_constraints')))
ck('Variance scenario arithmetic',all(same((D(r['actual_qty'])-D(r['planned_qty']))*D(r['standard_price']) if r['variance_type']=='RM_USAGE' else D(r['actual_qty'])*(D(r['actual_price'])-D(r['standard_price'])),r['expected_variance']) for r in read('variance_and_yield')))
ck('Source-specific TP impact',all(same((D(r['price'])-D(r['baseline']))*D(r['qty_kg']) if r['intercompany']=='true' else D(0),r['expected_tp_impact']) for r in read('sourcing_switch')))
orders=collections.defaultdict(lambda:[D(0),D(0)])
for r in read('production_split_and_rework'):orders[r['order_id']][r['event_type']=='OUTPUT']+=D(r['allocated_cost'])
ck('Split and rework cost conservation',all(a==b for a,b in orders.values()))
cr=read('credit_and_reversal');ck('Credit and reversal conserve original sale',sum(D(r['signed_revenue']) for r in cr)==D(cr[0]['signed_revenue']) and sum(D(r['signed_cogs']) for r in cr)==D(cr[0]['signed_cogs']))
mixed=read('overlapping_inventory_layers');q=sum(D(r['quantity']) for r in mixed);avg=sum(D(r['quantity'])*D(r['unit_price']) for r in mixed)/q
ck('Overlapping inventory weighted example',same((avg-120)*80,2200))
gld=collections.defaultdict(lambda:[D(0),D(0)])
for r in T['D01']:
 v=D(r['amount_local']);z=gld[r['company_code'],r['period']];z[0]+=max(v,0);z[1]+=max(-v,0)
ck('GL gross debit and credit tie',all(same(gld[r['company_code'],r['period']][0],r['debit']) and same(gld[r['company_code'],r['period']][1],r['credit']) for r in T['D02']))
fail=[r for r in results if r['status']=='FAIL'];out={'passed':len(results)-len(fail),'failed':len(fail),'checks':results,'limitations':'CSV check only. Scenario expectations are not full backend acceptance tests.'};(root/'validation_v2_report.json').write_text(json.dumps(out,indent=2));print(json.dumps({'passed':out['passed'],'failed':fail},indent=2));sys.exit(bool(fail))
