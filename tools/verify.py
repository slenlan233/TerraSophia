from pathlib import Path as P
import tempfile,shutil,subprocess,hashlib,sys,re
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for line in P('history/ORIGINALS.sha256').read_text('utf8').splitlines():
 h,name=line.split('  ',1)
 p=P('history',name) if name=='grid_scientist.html' else P('lab',name)
 if p.is_file():assert digest(p)==h,name
for line in P('history/SHA256SUMS').read_text('utf8').splitlines():
 h,name=line.split('  ',1)
 assert digest(P(name))==h,name
for root in [P('lab'),P('history/stage1'),P('history/stage2')]:
 with tempfile.TemporaryDirectory() as tmp:
  t=P(tmp)
  for b in root.glob('build_v*.js'):
   k=b.stem[6:]
   shutil.copytree(root/k,t/k)
   shutil.copy(b,t)
   subprocess.run(['node',b.name],cwd=t,check=True)
   f='grid_scientist_'+k+'.html'
   assert digest(t/f)==digest(root/f),f
   print('byte match',root,f,flush=True)
  if root==P('lab') and '--science' in sys.argv:
   for p in root.glob('*.js'):shutil.copy(p,t)
   for cmd in ['test_v6_page.js','test_v7_page.js','test_v8_page.js','test_integrity_v9.js','test_v10.js analytic','test_v10.js mixing']:
    print(cmd,flush=True)
    subprocess.run(['node',*cmd.split()],cwd=t,check=True,timeout=180,stdout=subprocess.DEVNULL)
