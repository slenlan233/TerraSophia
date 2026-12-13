"""Standalone source/experiment package. Only explicit project records, never browser profiles."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import json, time, os, shutil
root=Path(__file__).resolve().parent
def collect():
    names=set('grid_scientist_v10.html V10_REPORT.md V10_HANDOFF.md V10_STAGE2.md Decade_247159_D3650_1797143205186.gs10all CYCLE_PROTOCOL.md DECADE_PROTOCOL.md report_stage2_v10.py station10_trial2.sqlite-D485-1797141695632.gs10all build_v8.js build_v9.js build_v10.js guard_v10.py bundle_v10.py'.split())
    for pattern in ['*_v10.js','*_v10_*.json','monitor_v10_*.jsonl','v[89]/*.js','v[89]/*.html','v10/*.js','v10/*.html']:
        names.update(p.relative_to(root).as_posix() for p in root.glob(pattern))
    for folder in ['V10_FREEZE_9119','challenge_v10_1797107189190','challenge_v10_1797107201112','theory_v10_1797108322724','field_v10_1797140877060','run10_247159_stage2',*[p.name for p in root.glob('cycle_v10_[0-9]*') if p.is_dir()]]:
        for p in (root/folder).rglob('*'):
            if p.is_file() and p.suffix in {'.js','.py','.html','.txt','.json','.gz','.part','.bin'}:
                names.add(p.relative_to(root).as_posix())
    return sorted(names)
def digest(f):
    h=sha256()
    while b:=f.read(262144):
        h.update(b)
    return h.hexdigest()
def main():
    assert not (root/'run10_247159_stage2'/'writer.lock').exists(), 'wait for decade end'
    stop=time.monotonic()+100
    dest=root/('GridScientist_V10_'+time.strftime('%Y%m%d_%H%M%S')+'.zip')
    temp=dest.with_suffix('.zip.pending')
    entries=collect()
    if shutil.disk_usage(root).free<1024**3:raise RuntimeError('disk margin')
    hashes={}
    with ZipFile(temp,'x',compression=ZIP_DEFLATED,compresslevel=2) as z:
        for name in entries:
            p=root/name
            if p.resolve()!=p or p.stat().st_size>(120 if p.suffix==".gs10all" else 64)*1024**2 or time.monotonic()>stop:raise RuntimeError(name)
            with p.open('rb') as f:hashes[name]=digest(f)
            z.write(p,name,compress_type=ZIP_STORED if p.suffix in {'.bin','.part','.gz','.gs10all'} else ZIP_DEFLATED)
        z.writestr('V10_MANIFEST.json',json.dumps(hashes,indent=1))
    with ZipFile(temp) as z:
        for name,h in hashes.items():
            with z.open(name) as f:
                if digest(f)!=h or time.monotonic()>stop:raise RuntimeError(name)
    if dest.exists():raise FileExistsError(dest)
    os.rename(temp,dest)
    with dest.open('rb') as f:print(dest.name,len(hashes),dest.stat().st_size,digest(f))
if __name__=='__main__':main()
