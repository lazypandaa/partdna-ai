"""Optional: build typed Parquet copies of every final CSV. pip install pyarrow."""
import csv,json,hashlib,argparse
from pathlib import Path
from decimal import Decimal
from datetime import date
import pyarrow as pa,pyarrow.parquet as pq
p=argparse.ArgumentParser();p.add_argument('--path',default='data');a=p.parse_args();root=Path(a.path);s=json.loads(Path('schema.json').read_text());m=json.loads((root/'manifest.json').read_text());(root/'parquet').mkdir(exist_ok=True)
for t in m['tables']:
 k=t['id'] if t['id']!='X' else 'X_'+t['name'];rows=list(csv.DictReader((root/'csv'/t['csv']).open()));cols={}
 for f in s[k]['fields']:
  c=f['name'];ty=f['type'].rstrip('?');vs=[r[c] or None for r in rows]
  if ty in ('money','qty','dec','rate'):cols[c]=pa.array([Decimal(v) if v else None for v in vs],type=pa.decimal128(24,8))
  elif ty=='int':cols[c]=pa.array([int(v) if v else None for v in vs],type=pa.int64())
  elif ty=='bool':cols[c]=pa.array([v=='true' if v else None for v in vs],type=pa.bool_())
  elif ty=='date':cols[c]=pa.array([date.fromisoformat(v) if v else None for v in vs],type=pa.date32())
  else:cols[c]=pa.array(vs,type=pa.string())
 out=root/'parquet'/Path(t['csv']).with_suffix('.parquet');pq.write_table(pa.table(cols),out);t['parquet_sha256']=hashlib.sha256(out.read_bytes()).hexdigest()
(root/'manifest.json').write_text(json.dumps(m,indent=2))
