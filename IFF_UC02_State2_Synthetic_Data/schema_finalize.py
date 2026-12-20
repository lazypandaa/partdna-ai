"""Build explicit additional table contracts and table index from the final CSV export."""
import csv,json, argparse
from pathlib import Path
ap=argparse.ArgumentParser();ap.add_argument('--path',default='data');args=ap.parse_args();root=Path(args.path)
p=Path('schema.json');S=json.loads(p.read_text());S={k:v for k,v in S.items() if not k.startswith('X_')}
keys={
 'X_batch_lineage':'parent_batch_id child_batch_id source_event_id',
 'X_batch_master':'batch_id',
 'X_batch_rm_genealogy':'batch_id root_rm_ipc origin_plant',
 'X_batch_tp_cost_slice':'batch_id markup_version_id',
 'X_movement_cost_basis':'movement_id',
 'X_production_output':'order_id output_line',
 'X_sales_actual_cost':'billing_id line_no',
 'X_source_record_manifest':'dataset_id canonical_row_number',
 'X_workcentre_activity':'order_id',
 'X_group_consolidation':'consolidation_id',
 'X_path_registry':'path_id',
 'X_recognition_link':'adjustment_id evidence_type evidence_key',
 'X_source_snapshot_membership':'run_id dataset_id',
 'X_shipment_event':'event_id',
 'X_inventory_aging':'snapshot_id batch_id',
 'X_forecast_actual_comparison':'plan_id'}
fk={'batch_id':'X_batch_master.batch_id','parent_batch_id':'X_batch_master.batch_id','child_batch_id':'X_batch_master.batch_id','markup_version_id':'D12.markup_version_id','root_rm_ipc':'D15.ipc','ipc':'D15.ipc','fg_ipc':'D15.ipc','origin_plant':'D16.plant_id','plant_id':'D16.plant_id','from_plant':'D16.plant_id','to_plant':'D16.plant_id','owner_entity':'D16.entity_id','order_id':'D03.order_id','source_order_id':'D03.order_id','production_order_id':'D03.order_id','movement_id':'D22.movement_id','billing_id':'D13.billing_id or D20.billing_id','receipt_id':'D04.receipt_id','shipment_id':'D13.shipment_id','run_id':'E03.run_id','adjustment_id':'E04.adjustment_id','plan_id':'D27.plan_id','snapshot_id':'D08.snapshot_id or E03.input_snapshot_id (by table)'}
money={'unit_cost','group_unit_cost','tp_uplift_per_kg','actual_unit_cost','actual_cogs','standard_conversion_cost','actual_conversion_cost','workcentre_variance','external_revenue','external_cost_of_goods','internal_revenue_elimination','internal_cogs_elimination','opening_unrealized_profit','closing_unrealized_profit','external_freight_and_duty','sum_legal_gp','consolidated_gp','bridge_gp','reconciliation_difference'}
qty={'input_qty_kg','ending_qty_kg','root_qty_per_kg','qty','quantity_kg','forecast_qty','actual_sales_qty','absolute_error'}
ints={'canonical_row_number','output_line','line_no','row_count','age_days'}
dates={'event_date','receipt_or_production_date'}
timestamps={'event_ts','as_of','loaded_at','created_at'}
m=json.loads((root/'manifest.json').read_text())
old={r['dataset_id']:r for r in csv.DictReader(open('table_index.csv')) if r['dataset_id']!='X'}
idx=[]
for t in m['tables']:
 k=t['id'] if t['id']!='X' else 'X_'+t['name'];f=root/'csv'/t['csv']
 with f.open() as stream:
  rd=csv.DictReader(stream);fields=rd.fieldnames; rows=list(rd)
 if k.startswith('X_'):
  spec=[]
  for c in fields:
   typ='money' if c in money else 'qty' if c in qty else 'int' if c in ints else 'date' if c in dates else 'ts' if c in timestamps else 'rate' if c=='allocation_fraction' else 'bool' if c=='covered' else 'month' if c=='period' else 'ccy' if c=='currency' else 'fk' if c in fk and not (k=='X_batch_master' and c=='batch_id') else 'str'
   nullable=any(r[c]=='' for r in rows)
   ff={'name':c,'type':typ+('?' if nullable else ''),'example':next((r[c] for r in rows if r[c]),'')}
   if typ=='fk':ff['references']=fk[c]
   if nullable:ff['nullable_reason']='Structurally inapplicable for this event type (see README).'
   spec.append(ff)
  S[k]={'table':t['name'],'primary_key':keys[k].split(),'fields':spec}
 elif k in old:S[k]['primary_key']=old[k]['primary_key'].split(' + ')
 idx.append({'dataset_id':k,'table':t['name'],'csv_filename':t['csv'],'rows':len(rows),'primary_key':' + '.join(S[k].get('primary_key',[])),'domain':old[k]['domain'] if k in old else 'Evidence'})
p.write_text(json.dumps(S,indent=2))
with open('table_index.csv','w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(idx[0]));w.writeheader();w.writerows(idx)
