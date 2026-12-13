from playwright.sync_api import sync_playwright
from pathlib import Path as P
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading,sys,time,json
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_port}/_site/'
if '--live' in sys.argv:base='https://slenlan233.github.io/TerraSophia/'
def visit(p,url):
 for attempt in range(4):
  try:
   response=p.goto(url,timeout=25000)
   assert response.ok,url
   return
  except Exception:
   if attempt==3:raise
   time.sleep(1)
errors=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='msedge' if sys.platform=='win32' else None)
 ctx=browser.new_context(viewport=dict(width=1440,height=950))
 ctx.on('page',lambda p:p.on('pageerror',lambda e:errors.append((p.url,str(e)[:160]))))
 ctx.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
 if '--site' in sys.argv:
  p=ctx.new_page()
  visit(p,base)
  p.wait_for_selector('.rail button')
  p.screenshot(path='_site/desktop.png')
  for i,k in enumerate(p.evaluate('versions.map(v=>v.id)')):
   p.locator('.rail button').nth(i).click()
   assert p.locator('.panel .cta').get_attribute('href')==k+'.html'
   p.locator('.panel img').evaluate('(img)=>img.decode()')
  for item in p.evaluate('Object.keys(library)'):
   visit(p,base+'?read='+item)
   p.wait_for_selector('article h1,article h2',timeout=5000)
  visit(p,base)
  p.locator('#lang').click()
  p.locator('#theme').click()
  p.set_viewport_size(dict(width=390,height=844))
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  for a in p.locator('a[href]').all():
   url=a.get_attribute('href')
   if '--live' not in sys.argv and not url.startswith(('#','https:')):assert ctx.request.get(base+url).ok,url
  p.screenshot(path='_site/mobile.png')
  print('library, navigation and mobile OK')
 if '--only-site' not in sys.argv:
  for row in P('museum/versions.tsv').read_text('utf8').splitlines():
   k=row.split('|')[0]
   p=ctx.new_page()
   visit(p,base+k+'.html')
   p.wait_for_timeout(5000 if k.startswith(('v10','v9','v8','v7')) else 900)
   print(k,p.title(),p.locator('body').inner_text()[:65],p.locator('canvas').count(),flush=True)
   assert p.locator('canvas').count() and p.locator('body').inner_text().strip()
   if '--live' in sys.argv: p.screenshot(path='_site/live-'+k+'.jpg')
   if '--capture' in sys.argv:p.screenshot(path='museum/shots/'+k+'.jpg',quality=88)
   p.close()
 browser.close()
print(errors)
assert not errors

