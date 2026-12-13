from playwright.sync_api import sync_playwright
from pathlib import Path as P
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading,sys,time,json
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_port}/_site/'
errors=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='msedge' if sys.platform=='win32' else None)
 ctx=browser.new_context(viewport=dict(width=1440,height=950))
 ctx.on('page',lambda p:p.on('pageerror',lambda e:errors.append((p.url,str(e)[:160]))))
 ctx.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
 if '--site' in sys.argv:
  p=ctx.new_page()
  p.goto(base)
  for item in p.evaluate('Object.keys(library)'):
   p.goto(base+'?read='+item)
   p.wait_for_selector('article h1,article h2',timeout=5000)
  p.goto(base)
  p.locator('#lang').click()
  p.locator('#theme').click()
  p.set_viewport_size(dict(width=390,height=844))
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  for a in p.locator('a[href]').all():
   url=a.get_attribute('href')
   if not url.startswith(('#','https:')):assert ctx.request.get(base+url).ok,url
  p.screenshot(path='_site/mobile.png')
  print('library, navigation and mobile OK')
 if '--only-site' not in sys.argv:
  for row in P('museum/versions.tsv').read_text('utf8').splitlines():
   k=row.split('|')[0]
   p=ctx.new_page()
   p.goto(base+k+'.html')
   p.wait_for_timeout(5000 if k.startswith(('v10','v9','v8','v7')) else 900)
   print(k,p.title(),p.locator('body').inner_text()[:65],p.locator('canvas').count(),flush=True)
   assert p.locator('body').inner_text().strip()
   if '--capture' in sys.argv:p.screenshot(path='museum/shots/'+k+'.jpg',quality=88)
   p.close()
 browser.close()
print(errors)
assert not errors

