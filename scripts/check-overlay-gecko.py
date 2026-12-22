"""Verify the overlay in an isolated, headless Firefox/Zen profile. No personal profile is used."""
import socket, subprocess, json, time, tempfile, sys, os, threading, base64, shutil
from pathlib import Path
from http.server import HTTPServer, BaseHTTPRequestHandler
sys.stdout.reconfigure(encoding='utf8')
class Page(BaseHTTPRequestHandler):
 def do_GET(self):
  body=b'<!doctype html><title>Gecko capture fixture</title><h1>Original page</h1><input id="before" value="Keep focus">'
  self.send_response(200); self.send_header('Content-Type','text/html'); self.end_headers(); self.wfile.write(body)
 def log_message(self,*args): pass
server=HTTPServer(('127.0.0.1',0),Page); threading.Thread(target=server.serve_forever,daemon=True).start()
source=f'http://127.0.0.1:{server.server_port}/original'
exe=sys.argv[1];compiled=Path('dist-extension-firefox').resolve();uid=json.loads((compiled/'manifest.json').read_text())['browser_specific_settings']['gecko']['id']
scratch=tempfile.TemporaryDirectory(prefix='organum-overlay-',ignore_cleanup_errors=True);profile=Path(scratch.name)
base=profile/'extension';shutil.copytree(compiled,base)
fixture_manifest=json.loads((base/'manifest.json').read_text());fixture_manifest['host_permissions']=['http://127.0.0.1/*']
(base/'manifest.json').write_text(json.dumps(fixture_manifest))
with socket.socket() as sock: sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
uuid='31ffb603-7c25-4db7-bfd1-4b5680aef44d'
prefs={'extensions.webextensions.uuids':json.dumps({uid:uuid}),'marionette.port':port,'browser.shell.checkDefaultBrowser':False,'browser.startup.page':0,'browser.aboutwelcome.enabled':False,'zen.welcome-screen.seen':True,'zen.welcome-screen.enabled':False,'datareporting.policy.dataSubmissionEnabled':False,'app.update.auto':False,'toolkit.telemetry.enabled':False}
(profile/'user.js').write_text(''.join(f'user_pref("{k}", {json.dumps(v)});\n' for k,v in prefs.items()))
proc=subprocess.Popen([exe,'-no-remote','-profile',str(profile),'-headless','-marionette','-remote-allow-system-access','about:blank'],env=dict(os.environ,MOZ_REMOTE_ALLOW_SYSTEM_ACCESS='1'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW)
try:
 for i in range(180):
  try: s=socket.create_connection(('127.0.0.1',port),timeout=1);break
  except OSError:
   if proc.poll()!=None:raise RuntimeError(proc.returncode)
   time.sleep(.2)
 else: raise RuntimeError('Marionette did not start')
 s.settimeout(25);r=s.makefile('rb');seq=0
 def read():
  length=b''
  while (byte:=r.read(1))!=b':':
   if not byte:raise EOFError()
   length+=byte
  return json.loads(r.read(int(length)))
 read()
 def call(name,**args):
  global seq
  seq+=1;payload=json.dumps([0,seq,name,args]).encode();s.sendall(str(len(payload)).encode()+b':'+payload)
  _,_,error,result=read()
  if error:raise RuntimeError(str(error)[:900])
  return result
 def js(script):return call('WebDriver:ExecuteScript',script=script,args=[],newSandbox=True)['value']
 def wait(script):
  for i in range(100):
   if js(script):return
   time.sleep(.1)
  raise RuntimeError('Timed out: '+script)
 session=call('WebDriver:NewSession',capabilities={'alwaysMatch':{}});print('Browser',session['capabilities']['browserVersion'],flush=True)
 call('Addon:Install',path=str(base),temporary=True);time.sleep(1)
 origin='moz-extension://'+uuid+'/'
 call('WebDriver:Navigate',url=origin+'index.html');wait("return !!document.querySelector('#contenido h1')")
 library_handle=call('WebDriver:GetWindowHandle')['value']
 before_handles=call('WebDriver:GetWindowHandles')
 source_tab=call('WebDriver:ExecuteAsyncScript',script='browser.tabs.create({url:'+json.dumps(source)+'}).then(arguments[arguments.length-1])',args=[])['value']
 time.sleep(.5)
 source_handle=next(handle for handle in call('WebDriver:GetWindowHandles') if handle not in before_handles)
 call('WebDriver:SwitchToWindow',handle=source_handle);wait("return !!document.querySelector('#before')");js("document.querySelector('#before').focus()")
 call('Marionette:SetContext',value='chrome')
 keys=js("return [...document.querySelectorAll('key')].filter(k=>(k.getAttribute('key')||'').toUpperCase()==='O').map(k=>({id:k.id,modifiers:k.getAttribute('modifiers')}))")
 print('Registered O shortcuts',json.dumps(keys),flush=True)
 key=next((key for key in keys if 'shift' in (key['modifiers'] or '').lower() and 'alt' in (key['modifiers'] or '').lower()),None)
 if not key:raise RuntimeError('Organum shortcut not registered')
 call('Marionette:SetContext',value='content')
 call('WebDriver:SwitchToWindow',handle=library_handle)
 response=call('WebDriver:ExecuteAsyncScript',script="browser.runtime.sendMessage({type:'organum:open-collections',sourceTabId:"+str(source_tab['id'])+"}).then(arguments[arguments.length-1])",args=[])['value']
 print('Capture response',response,flush=True)
 if not response.get('ok'):raise RuntimeError(str(response))
 call('WebDriver:SwitchToWindow',handle=source_handle)
 wait("return !!document.querySelector('#organum-capture-host iframe')")
 call('WebDriver:SwitchToFrame',id=0);time.sleep(1)
 print('Frame diagnostic',js("return {url:location.href,text:document.body?.textContent?.slice(0,500)}"),flush=True)
 wait("return !!document.querySelector('#overlay-submit')")
 print('Overlay',js("return {lang:document.documentElement.lang,title:document.querySelector('.overlay-source strong').textContent,options:document.querySelectorAll('[role=option]').length}"),flush=True)
 assert js("return document.querySelector('.overlay-source strong').textContent==='Gecko capture fixture'")
 js("document.querySelector('#overlay-submit').click()")
 wait("return !!document.querySelector('.overlay-receipt')")
 call('WebDriver:SwitchToFrame',id=None)
 assert js('return location.href==='+json.dumps(source))
 assert js("return !document.querySelector('#organum-capture-host').matches(':modal')")
 assert js("return document.activeElement.id==='before'")
 output=Path('.tmp/v50');output.mkdir(parents=True,exist_ok=True)
 (output/'gecko-saved.png').write_bytes(base64.b64decode(call('WebDriver:TakeScreenshot')['value']))
 call('WebDriver:SwitchToFrame',id=0);js("document.querySelector('[data-overlay-close]').click()")
 call('WebDriver:SwitchToFrame',id=None);wait("return !document.querySelector('#organum-capture-host')")
 print('PASS: shortcut registration, in-page picker, save, original tab, focus restoration and dismissal. This isolated fixture grants only localhost host access; physical key dispatch remains manual.',flush=True)
finally:
 proc.terminate()
 try:proc.wait(timeout=8)
 except subprocess.TimeoutExpired:proc.kill()
 server.shutdown();scratch.cleanup()
