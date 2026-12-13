from pathlib import Path as P
import json,markdown,shutil,re,html
out=P('_site')
out.mkdir(exist_ok=True)
data=[]
for line in P('museum/versions.tsv').read_text('utf8').splitlines():
 k,z,e,a,b,c,d,doc,perf=line.split('|')
 src=P('history/'+k.split('-')[1]+'/grid_scientist_v10.html' if '-' in k else 'grid_scientist_'+k+'.html')
 text=src.read_text('utf8').replace('start({seed:42,size:1,','start({seed:42,size:0,')
 # Bind storage at the actual calls, including worker code serialized by the lab.
 text=text.replace('indexedDB.open(',f"indexedDB.open('TerraSophia/{k}/'+").replace('localStorage.getItem(',f"localStorage.getItem('TerraSophia/{k}/'+").replace('localStorage.setItem(',f"localStorage.setItem('TerraSophia/{k}/'+")
 (out/(k+'.html')).write_text(text,'utf8')
 data.append(dict(id=k,title=[z,e],method=[a,b],result=[c,d],report=doc,perf=perf,src=src.as_posix()))
docs={}
for p in [*P('research').glob('*.md'),P('README_V10.md'),*P('docs').glob('*.md')]:
 docs[p.stem]=p.read_text('utf8').splitlines()[0].lstrip('# ')
for k in docs:
 p=next(p for p in (P('research',k+'.md'),P('docs',k+'.md'),P(k+'.md')) if p.exists())
 def link(m):
  label,target=m.groups()
  if target.startswith('https://'):return m[0]
  if target.endswith('.md') and P(target).stem in docs:return f'[{label}](?read={P(target).stem})'
  if target=='grid_scientist_v10.html':return f'[{label}](v10.html)'
  return label+' ('+target+')'
 raw=re.sub(r'\[([^\]]+)\]\(([^)]+)\)',link,p.read_text('utf8'))
 raw=re.sub(r'<(?=[a-zA-Z/!])','&lt;',raw)
 body=markdown.markdown(raw,extensions=['tables','fenced_code'])
 (out/(k+'.article')).write_text(body,'utf8')
for name in ['index.html','style.css','main.js','mark.svg','shots']:
 p=P('museum',name)
 if p.is_dir():shutil.copytree(p,out/name,dirs_exist_ok=True)
 elif p.exists():shutil.copy(p,out)
(out/'catalog.js').write_text('const versions='+json.dumps(data,ensure_ascii=False)+', library='+json.dumps(docs,ensure_ascii=False),'utf8')
if __name__=='__main__' and P('tools/catalog.py').exists():exec(P('tools/catalog.py').read_text('utf8'))

