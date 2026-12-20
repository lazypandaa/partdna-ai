"""Standalone scalable graph + movement replay fixture, not a full fiscal close dataset."""
import argparse,csv
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--edges',type=int,default=100000);p.add_argument('--events',type=int,default=1000000);p.add_argument('--out',default='stress');a=p.parse_args();o=Path(a.out);o.mkdir(exist_ok=True)
with (o/'graph_edges.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['edge_id','child','parent','qty_per'])
 for i in range(a.edges):w.writerow([i,i,i+1,1])
with (o/'inventory_events.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['event_id','batch_id','event_type','signed_qty'])
 for i in range(a.events):w.writerow([i,i//2,'RECEIPT' if i%2==0 else 'ISSUE',1 if i%2==0 else -1])
print('Edges',a.edges,'Events',a.events,'expected final quantity',a.events%2)
