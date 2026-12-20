"""Augment the regenerated pilot with consolidated economics and auditable evidence.
All values are fictional; do not post to finance systems."""
import csv,json,hashlib,collections,calendar
from pathlib import Path
from decimal import Decimal as D, ROUND_HALF_UP
from datetime import date,timedelta
import argparse
ap=argparse.ArgumentParser();ap.add_argument('--path',default='data');args=ap.parse_args();root=Path(args.path);base=root/'csv'
M=json.loads((root/'manifest.json').read_text()); files={t['id'] if t['id']!='X' else 'X_'+t['name']:t for t in M['tables']}
T={k:list(csv.DictReader((base/t['csv']).open())) for k,t in files.items()}
Q=D('.00000001');Z=D(0)
def n(x):return str(D(x).quantize(Q,rounding=ROUND_HALF_UP))
def hashobj(x):return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def hfile(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def save(k,rows,fields=None):
 if k not in files:
  name=k[2:];files[k]={'id':'X','name':name,'csv':k+'.csv'}
 t=files[k];path=base/t['csv'];fields=fields or list(rows[0])
 with path.open('w',newline='',encoding='utf8') as f:
  w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)
 t.update(rows=len(rows),sha256=hfile(path),parquet_sha256=None);T[k]=rows
# Duty on a selected lane only, illustrative policy; real rates not asserted.
chosen='DEMO-LANE-NL1-ID1'; rate=D('.02')
lane_by_pair={(r['from_plant'],r['to_plant']):r['lane_id'] for r in T['E15']}
for r in T['D26']:
 if r.get('lane_id')==chosen:r['rate']=n(rate)
save('D26',T['D26'])
bills={r['shipment_id']:r for r in T['D13']}
purchase={r['shipment_id']:r for r in T['D04'] if r['shipment_id']}
versions={r['markup_version_id']:r for r in T['D12']}
first={}
for v in T['D12']:
 k=(v['seller_entity'],v['buyer_entity'],v['ipc'])
 if k not in first or first[k]['valid_from']>v['valid_from']:first[k]=v
charge=[];duties=collections.defaultdict(lambda:Z)
for r in T['D13']:
 if lane_by_pair[r['seller_plant'],r['buyer_plant']]!=chosen:continue
 a=D(r['net_value'])*rate;v=versions[r['markup_version_id']];initial=first[v['seller_entity'],v['buyer_entity'],v['ipc']]
 inc=D(purchase[r['shipment_id']]['underlying_cost_per_kg'])*D(r['qty'])*(D(v['current_markup'])-D(initial['current_markup']))
 extra=inc*rate
 r['duty_amount']=n(a);duties[r['buyer_entity'],r['period']]+=D(n(a))
 charge.append(dict(charge_id='DEMO-DUTY-'+r['shipment_id'],shipment_id=r['shipment_id'],ipc=r['ipc'],lane_id=chosen,hs_code='DEMO-HS',charge_type='DUTY',taxable_value=r['net_value'],rate=n(rate),amount=n(a),currency='USD',bearing_entity=r['buyer_entity'],period=r['period'],extra_tp_duty=n(extra),normalization_eligible='false'))
save('D13',T['D13']);save('D21',T['D21']+charge)
report=[]
for r in T['D23']:
 if r['line_code']=='GROSS_PROFIT':
  a=duties[r['entity_id'],r['period']];r['amount_local']=n(D(r['amount_local'])-a)
  report.append(dict(r,line_code='DUTY',amount_local=n(a)))
 report.append(r)
save('D23',report)
gp={(r['entity_id'],r['period']):r['amount_local'] for r in report if r['line_code']=='GROSS_PROFIT'}
for r in T['D29']:
 if r['component']=='GROSS_PROFIT':r['amount']=gp[r['entity_id'],r['period']]
save('D29',T['D29'])
# Group cost is true external resource cost + conversion; all internal markup eliminated.
B={r['batch_id']:r for r in T['X_batch_master']}
sales_by=collections.defaultdict(lambda:Z);extcogs=collections.defaultdict(lambda:Z)
for r in T['D20']:
 sales_by[r['period']]+=D(r['net_revenue']);extcogs[r['period']]+=D(r['qty'])*D(B[r['batch_id']]['group_unit_cost'])
unreal=collections.defaultdict(lambda:Z)
for r in T['D08']:
 unreal[r['period']]+=D(r['value_local'])-D(r['qty'])*D(B[r['batch_id']]['group_unit_cost'])
for r in T['D09']:
 b=B[purchase[r['shipment_id']]['batch_id']]
 unreal[r['period']]+=D(r['value_local'])-D(r['qty'])*D(b['group_unit_cost'])
charges=collections.defaultdict(lambda:Z);internal=collections.defaultdict(lambda:Z);legal=collections.defaultdict(lambda:Z)
for r in T['D21']:charges[r['period']]+=D(r['amount'])
for r in T['D13']:internal[r['period']]+=D(r['net_value'])
for (e,p),v in gp.items():legal[p]+=D(v)
group=[];opening=Z
for p in sorted(sales_by):
 direct=sales_by[p]-extcogs[p]-charges[p];bridge=legal[p]+opening-unreal[p]
 group.append(dict(consolidation_id='DEMO-GROUP-'+p,period=p,currency='USD',external_revenue=n(sales_by[p]),external_cost_of_goods=n(extcogs[p]),internal_revenue_elimination=n(internal[p]),internal_cogs_elimination=n(internal[p]),opening_unrealized_profit=n(opening),closing_unrealized_profit=n(unreal[p]),external_freight_and_duty=n(charges[p]),sum_legal_gp=n(legal[p]),consolidated_gp=n(direct),bridge_gp=n(bridge),reconciliation_difference=n(direct-bridge),rule_version='DEMO-GROUP-V2'))
 opening=unreal[p]
save('X_group_consolidation',group)
# Resolve every E05 path reference, including inventory paths not sold yet.
paths={r['path_id']:{'path_id':r['path_id'],'path_type':'SALE','source_event_id':r['billing_id'],'batch_id':'','root_rm_ipc':r['root_rm_ipc'],'origin_plant':r['origin_plant']} for r in T['D14']}
adj={r['adjustment_id']:r for r in T['E04']}
for r in T['E05']:
 a=adj[r['result_id']];v=versions[a['revision_id']]
 if r['path_id'] not in paths:
  bid=a['source_event_id'] if a['recognition_stage']=='ON_HAND' else purchase[a['source_event_id']]['batch_id']
  paths[r['path_id']]={'path_id':r['path_id'],'path_type':a['recognition_stage'],'source_event_id':a['source_event_id'],'batch_id':bid,'root_rm_ipc':'MULTIPLE','origin_plant':'MULTIPLE'}
save('X_path_registry',list(paths.values()))
# Explicit per-adjustment evidence references. Stock/sale source is E05; revision and batch slices are added here.
links=[];sales={r['billing_id']:r for r in T['D20']}
for a in T['E04']:
 event=a['source_event_id'];stage=a['recognition_stage']
 b=event if stage=='ON_HAND' else purchase[event]['batch_id'] if stage=='IN_TRANSIT' else sales[event]['batch_id']
 for typ,key in [('MARKUP_VERSION',a['revision_id']),('BATCH_COST_SLICE',b+'|'+a['revision_id']),('SOURCE_LINEAGE',a['lineage_id'])]:
  links.append(dict(adjustment_id=a['adjustment_id'],evidence_type=typ,evidence_key=key,rule_version=a['rule_version']))
save('X_recognition_link',links)
# Full source manifest: date availability preserved; run membership separately hashes all eligible inputs.
def availability(code,r):
 if code=='D23':return r['published_at']
 if code=='D10':return r['published_at']
 if code=='D12':return r['approved_at']
 if code=='D19':return r['window_end']+'T23:59:59Z'
 if code=='D27':return r['created_at']
 if code=='D31':return r['event_ts']
 if code=='D22':return r['event_ts']
 if code=='D03':return r['finish_ts']
 if code=='D04':return r['receipt_date']+'T12:00:00Z'
 if code=='D20':return r['billing_date']+'T12:00:00Z'
 if code=='D13':return r['billing_date']+'T12:00:00Z'
 if code=='D29':return (date.fromisoformat(r['period']+'-01').replace(day=28)+timedelta(days=6)).replace(day=3).isoformat()+'T10:30:00Z'
 if code=='D30':return r['due_at']
 if code=='D18':return r['valid_date']+'T23:59:59Z'
 if code=='D08':return r['as_of']
 if code=='D01' or code=='D02':return r['posting_date']+'T23:59:59Z'
 for f in ['valid_from','effective_from']:
  if r.get(f):return r[f]+'T00:00:00Z'
 if 'period' in r:
  y,m=map(int,r['period'].split('-'));return f'{y:04d}-{m:02d}-{calendar.monthrange(y,m)[1]:02d}T23:59:59Z'
 return '2023-01-01T00:00:00Z'
source=[];by=collections.defaultdict(list)
for k in sorted(T):
 if not k.startswith('D'):continue
 for i,r in enumerate(T[k],1):
  loaded=availability(k,r);rh=hashobj(r)
  source.append(dict(dataset_id=k,source_system='SYNTHETIC-DEMO',source_file_id=k+'_'+loaded[:7],source_record_id=f'{k}:{i:07d}',canonical_row_number=i,loaded_at=loaded,source_hash=rh,schema_version='DEMO-V2',snapshot_id='DEMO-SOURCE-'+loaded[:7]))
  by[k].append((loaded,rh))
save('X_source_record_manifest',source)
# Each run references cumulative available records, not future close records/plans. This is a deterministic source snapshot contract, not a production ingestion log.
membership=[]
for r in T['E03']:
 scopes=[]
 for code in sorted(by):
  if code in ['D27','D28','D29','D31']:continue # planning and oracle aren't close inputs
  eligible=sorted(h for a,h in by[code] if a<=r['as_of'])
  row=dict(run_id=r['run_id'],snapshot_id=r['input_snapshot_id'],dataset_id=code,as_of=r['as_of'],row_count=len(eligible),membership_hash=hashobj(eligible),selection_rule='loaded_at <= as_of')
  membership.append(row);scopes.append(row)
 r['input_hash']=hashobj(scopes)
save('X_source_snapshot_membership',membership);save('E03',T['E03'])
# update audit event hashes, matching the versioned manifest
runs={r['run_id']:r for r in T['E03']}
for r in T['D31']:
 r['payload_hash']=hashobj({'run_id':r['run_id'],'snapshot_id':r['input_snapshot_id'],'input_hash':runs[r['run_id']]['input_hash']})
# D31 source manifest deliberately reflects pre-audit snapshot; regenerate D31 rows and their hashes
save('D31',T['D31'])
for r in source:
 if r['dataset_id']=='D31':r['source_hash']=hashobj(T['D31'][int(r['canonical_row_number'])-1])
save('X_source_record_manifest',source)
M['tables']=list(files.values());M['metrics']['total_rows']=sum(t['rows'] for t in M['tables']);M['profile']='pilot-v2';M['format']='CSV canonical; optional typed Parquet export';(root/'manifest.json').write_text(json.dumps(M,indent=2))
