"""Review reachable blobs and staged files. A manual review is still required."""
import re,subprocess
def git(*args):return subprocess.check_output(['git',*args])
objects={}
for row in git('rev-list','--objects','--all').splitlines():
 oid,_,name=row.partition(b' ')
 if name:objects[oid]=name
for row in git('ls-files','-s','-z').split(b'\0'):
 if row:
  info,name=row.split(b'\t',1)
  objects[info.split()[1]]=name
deny=re.compile(rb'(?i)(?:^|/)(?:\.env|\.aws|node_modules|\.cache|__pycache__|id_rsa|credentials)(?:/|$|\.)|\.(?:sqlite.*|gs\d+.*|db|zip|pem|key|jsonl|log|tmp|pyc)$')
rx=re.compile(rb'(?i)(?:[a-z]:[\\/](?!/)[\w.-]{3,}[\\/]|/(?:home|Users)/[\w.-]+/|[\w.+-]+@[\w.-]+\.[a-z]{2,}|gh[pousr]_[a-z0-9]{30,}|github_pat_[a-z0-9_]{20,}|sk-[\w-]{20,}|AKIA[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|https?://[^/\s]+:[^/\s]+@|(?:api[_-]?key|password|token|secret)\s*[:=]\s*["\x27][\w.-]{12,}|(?<!\d)1[3-9]\d{9}(?!\d))')
bad=set()
p=subprocess.Popen(['git','cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
for oid,name in objects.items():
 p.stdin.write(oid+b'\n');p.stdin.flush()
 _,kind,size=p.stdout.readline().split()
 content=p.stdout.read(int(size));p.stdout.read(1)
 if kind!=b'blob':continue
 if deny.search(name) or len(content)>20_000_000:bad.add(name)
 if name.endswith((b'.jpg',b'.png')):continue
 for m in rx.finditer(content):
  if m[0].isdigit() and (name.endswith(b'.json') or name.startswith(b'history/')):continue # numerical traces
  bad.add(name);break
p.stdin.close();p.wait()
print(len(objects),'objects reviewed')
for n in sorted(bad):print('Review:',n.decode())
if bad:raise SystemExit(1)

