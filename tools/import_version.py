"""Import one reviewed, self-contained edition. Never edit the input folder."""
import sys,re,shutil,hashlib,subprocess
from pathlib import Path as P
src=P(sys.argv[1]).resolve()
row=(src/'edition.tsv').read_text('utf8').strip()
fields=row.split('|')
if len(fields)!=9 or '\n' in row:raise ValueError('expected one nine-field edition')
k=fields[0]
if not re.fullmatch('v[1-9][0-9]+',k):raise ValueError(k)
catalog=P('museum/versions.tsv')
last=int(catalog.read_text('utf8').strip().splitlines()[-1].split('|')[0][1:])
if int(k[1:])<=last:raise ValueError('expect a later edition')
doc=fields[7]
if not re.fullmatch(r'[\w-]+',doc):raise ValueError(doc)
files=[P('grid_scientist_'+k+'.html'),P('build_'+k+'.js'),P('research',doc+'.md')]
files+=sorted(p.relative_to(src) for p in (src/k).rglob('*') if p.suffix in {'.js','.html','.css','.mjs'})
if not (src/k).is_dir() or len(files)==3:raise ValueError('missing modules')
targets=[f if f.parts[0]=='research' else P('lab')/f for f in files]
if any((src/f).is_symlink() or not (src/f).resolve().is_relative_to(src) or not (src/f).is_file() or dest.exists() for f,dest in zip(files,targets)):raise ValueError('missing, linked or conflicting path')
if subprocess.check_output(['git','status','--porcelain']):raise ValueError('start with a clean checkout')
for original,f in zip(files,targets):
 f.parent.mkdir(parents=True,exist_ok=True)
 shutil.copyfile(src/original,f)
with P('history/SHA256SUMS').open('ab') as out:
 for f in targets:out.write((hashlib.sha256(f.read_bytes()).hexdigest()+'  '+f.as_posix()+'\n').encode())
catalog.write_bytes(catalog.read_bytes().rstrip()+b'\n'+row.encode()+b'\n')
subprocess.run(['git','add','--',*map(str,targets),str(catalog),'history/SHA256SUMS'],check=True)
subprocess.run([sys.executable,'tools/audit.py'],check=True)
print('Review staged changes and storage calls before executing new code.')
