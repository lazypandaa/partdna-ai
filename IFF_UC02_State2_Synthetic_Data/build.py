"""Regenerate all synthetic data and test it. Run from package root."""
from pathlib import Path
import subprocess,sys,argparse
p=argparse.ArgumentParser();p.add_argument('--path',default='data');a=p.parse_args();path=a.path
for cmd in [['generate.py','--out',path],['enrich.py','--path',path],['scenarios.py','--path',path],['schema_finalize.py','--path',path],['validate.py','--path',path],['validate_v2.py','--path',path]]:
 subprocess.run([sys.executable,*cmd],check=True)
