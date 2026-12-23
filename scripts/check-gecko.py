"""Windows, Python 3.12, run from repo root after npm run build:firefox.
Pass a trusted installed Firefox or Zen binary as the sole argument.
Marionette system access is scoped to the isolated headless test process.
No personal profile is opened. The fixed UUID only belongs to this fixture.
"""
import socket,subprocess,json,time,tempfile,sys,os
from pathlib import Path
sys.stdout.reconfigure(encoding='utf8')
exe=sys.argv[1]
base=Path('dist-extension-firefox').resolve()
uid=json.loads((base/'manifest.json').read_text(encoding='utf8'))['browser_specific_settings']['gecko']['id']
scratch=tempfile.TemporaryDirectory(prefix='organum-test-',ignore_cleanup_errors=True)
profile=Path(scratch.name)
print(exe,profile,flush=True)
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
root='31ffb603-7c25-4db7-bfd1-4b5680aef44d'
prefs={'extensions.webextensions.uuids':json.dumps({uid:root}),'marionette.port':port,'browser.shell.checkDefaultBrowser':False,'browser.startup.page':0,'browser.aboutwelcome.enabled':False,'zen.welcome-screen.seen':True,'zen.welcome-screen.enabled':False,'datareporting.policy.dataSubmissionEnabled':False,'app.update.auto':False,'browser.newtabpage.activity-stream.feeds.telemetry':False,'toolkit.telemetry.enabled':False}
(profile/'user.js').write_text(''.join(f'user_pref("{k}", {json.dumps(v)});\n' for k,v in prefs.items()))
proc=subprocess.Popen([exe,'-no-remote','-profile',str(profile),'-headless','-marionette','-remote-allow-system-access','about:blank'],env=dict(os.environ,MOZ_REMOTE_ALLOW_SYSTEM_ACCESS="1"),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW)
try:
 for i in range(180):
  try: s=socket.create_connection(('127.0.0.1',port),timeout=1);break
  except OSError:
   if proc.poll()!=None:raise RuntimeError(proc.returncode)
   time.sleep(.2)
 else: raise RuntimeError('port')
 s.settimeout(25);r=s.makefile('rb')
 def read():
  n=b''
  while (b:=r.read(1))!=b':':
   if not b:raise EOFError()
   n+=b
  return json.loads(r.read(int(n)))
 print(read())
 seq=0
 def call(name,**args):
  global seq
  seq+=1
  a=json.dumps([0,seq,name,args]).encode()
  s.sendall(str(len(a)).encode()+b':'+a)
  _,_,err,ret=read()
  if err:raise RuntimeError(str(err)[:650])
  return ret
 def js(script):return call('WebDriver:ExecuteScript',script=script,args=[],newSandbox=True)['value']
 def go(url):call('WebDriver:Navigate',url=url);time.sleep(.6)
 session=call('WebDriver:NewSession',capabilities={'alwaysMatch':{}})
 print(session['capabilities']['browserVersion'])
 print(call('Addon:Install',path=str(base),temporary=True))
 time.sleep(1)
 origin='moz-extension://'+root+'/'
 call('Marionette:SetContext',value='chrome')
 print('registered',js("return JSON.parse(Services.prefs.getStringPref('extensions.webextensions.uuids'))["+json.dumps(uid)+"]"))
 call('Marionette:SetContext',value='content')
 call('Marionette:SetContext',value='chrome')
 print('newtabURL',js("return window.BROWSER_NEW_TAB_URL"))
 js("document.getElementById('cmd_newNavigatorTab').doCommand()")
 time.sleep(.8)
 print('new tab command',js("return gBrowser.selectedBrowser.currentURI.spec"))
 if 'zen.exe' in exe:
  js("Services.prefs.setBoolPref('zen.urlbar.replace-newtab',false);document.getElementById('cmd_newNavigatorTab').doCommand()")
  time.sleep(1)
  print('zen classic',js("return gBrowser.selectedBrowser.currentURI.spec"))
 call('Marionette:SetContext',value='content')
 go(origin+'index.html')
 if '--forms' in sys.argv:
  js("document.querySelector('[value=start]')?.click()")
  time.sleep(.5)
  for action, label in [('create-space','animacion'),('create-collection','Referencias')]:
   js(f"document.querySelector('[data-action={action}]').click()")
   time.sleep(.3)
   assert js("""const f=document.querySelector('dialog[open] form');
    const field=f.elements.namedItem('itemName');
    field.value="""+json.dumps(label)+""";
    field.dispatchEvent(new Event('input',{bubbles:true}));
    if(new FormData(f).get('itemName')!==field.value)return false;
    f.requestSubmit();return true""")
   time.sleep(.7)
   if action=='create-space':
    js("Array.from(document.querySelectorAll('.space-links a')).find(el=>el.textContent.includes('animacion')).click()")
    time.sleep(.3)
   assert js("return document.body.innerText.includes("+json.dumps(label)+") && !document.querySelector('dialog[open]')")
  go(js('return location.href'))
  assert js("return document.body.innerText.includes('Referencias') && document.body.innerText.includes('animacion')")
  print('Space and collection persisted')
  sys.exit(0)
 js("document.querySelector('[value=import]')?.click()")
 time.sleep(.4)
 assert js("return !!document.querySelector('#import-file')")
 fixture=subprocess.check_output(['node','--input-type=module','-e',"""import {emptyWorkspace, exportWorkspace} from './src/organizations.js';import {captureBatch} from './src/extension/batch-capture.js';const w=emptyWorkspace(); captureBatch(w,{requestId:'fixture-1234',organizationId:'biblioteca-personal',spaceId:'personal',destination:{kind:'new',name:'Importada'},pages:[{url:'https://example.net/fixture',title:'Prueba JSON'}]}); console.log(JSON.stringify(exportWorkspace(w)))"""],encoding='utf8')
 js("let dt=new DataTransfer();dt.items.add(new File(["+json.dumps(fixture)+"],'fixture.json',{type:'application/json'}));let e=document.querySelector('#import-file');e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}))")
 for step in ['next','review','save']:
  time.sleep(.6)
  print(step,js("return document.querySelector('#transfer-title')?.textContent"))
  if not js("let e=document.querySelector('[data-step="+step+"]');e?.click();return !!e"):break
 time.sleep(.8)
 assert js("return document.querySelector('#transfer-title')?.textContent===(document.documentElement.lang==='es'?'Importación completada':'Import complete')")
 print('JSON import OK')
 go(origin+'popup.html')

 js("let e=document.querySelector('[name=url]');e.value='https://example.org/demo?q=1#test';e.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#edit-apply').click()")
 time.sleep(.6)
 js("document.querySelector('#capture-submit').click()")
 time.sleep(.6)
 assert js("return !document.querySelector('#capture-success').hidden")
 go(origin+'index.html')
 assert js("return document.body.innerText.includes('example.org') && !document.querySelector('.site-favicon')")
 go(origin+'popup.html')
 print('first-run, quick save, local icon OK')
 # Verify the full contextual-save path with a synthetic inline raster and no site access.
 js("let canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;canvas.getContext('2d').fillRect(0,0,32,32);window.browser.storage.session.set({'capture:iconcheck':{createdAt:Date.now(),url:'https://icons.example.org/item',title:'Icon test',favIconUrl:canvas.toDataURL()}})")
 time.sleep(.4)
 go(origin+'popup.html?capture=capture:iconcheck')
 js("document.querySelector('#capture-submit').click()")
 time.sleep(.8)
 assert js("return !document.querySelector('#capture-success').hidden")
 go(origin+'index.html#org/biblioteca-personal/all')
 time.sleep(1)
 assert js("return !!document.querySelector('local-site-icon[data-origin=\"https://icons.example.org\"] img.loaded')"),js("return document.body.innerText.slice(-240)")
 print('Cached icon survived a navigation in Gecko')
 js("""let cover=document.createElement('span');cover.className='gallery-cover';
 let icon=document.querySelector('local-site-icon[data-origin="https://icons.example.org"]').cloneNode(false);
 cover.append(icon);document.querySelector('main').prepend(cover)""")
 deadline=time.monotonic()+4
 while time.monotonic()<deadline and not js("return !!document.querySelector('.gallery-cover canvas')"):
  time.sleep(.1)
 assert js("return document.querySelector('.gallery-cover canvas')?.width===1")
 print('Solid cover from cached icon OK')
 go(origin+'popup.html')
 js("""let command={requestId:'test-batch-1',organizationId:document.querySelector('[name=organization]').value,spaceId:document.querySelector('[name=space]').value,destination:{kind:'new',name:'Gecko'},pages:[{url:'https://example.org/demo?q=1#test'},{url:'https://example.org/demo?q=1#test'}]};
 let send=()=>window.browser.runtime.sendMessage({type:'organum:capture-batch',command}); (async()=>[await send(),await send()])().then(x=>document.title=JSON.stringify(x)).catch(e=>document.title=e.message)""")
 time.sleep(1)
 result=json.loads(js("return document.title"))
 assert result[0]['ok'] and result[0]==result[1] and result[0]['result']['skippedRepeated']==1
 print('batch replay OK')
 js("""let test=async()=>{let checks=[];const frame=document.createElement('iframe');frame.style='position:fixed;inset:0;z-index:9999;border:0;height:510px';document.body.append(frame);
 for (let w of [320,400]) {frame.style.width=w+'px';await new Promise(resolve=>{frame.onload=resolve;frame.src='popup.html?w='+w});
 let d=frame.contentDocument; await new Promise(r=>setTimeout(r,350));for(let theme of ['light','dark','bruma','lino','grafito','ciruela','marino','slate']){d.documentElement.dataset.theme=theme;
 for(let z of [1,2]){d.documentElement.style.fontSize=(z*100)+'%';let main=d.querySelector('#capture-main');checks.push([w,theme,z,main.scrollWidth-main.clientWidth,d.documentElement.scrollWidth-w]);}}}frame.remove();document.title=JSON.stringify(checks)};test().catch(e=>document.title=e.message)""")
 deadline=time.monotonic()+12
 while time.monotonic()<deadline and js("return document.title.startsWith('[{')"):
  time.sleep(.2)
 checks=json.loads(js('return document.title'))
 assert len(checks)==32 and all(max(x[3:])<=1 for x in checks),checks
 print('32 layouts OK')
 js("""let command={requestId:'orphan-1234',organizationId:'biblioteca-personal',spaceId:'personal',destination:{kind:'existing',collectionId:'missing'},pages:[{url:'https://example.net/orphan',title:'Recuperado'}],needsDestination:true};browser.storage.local.set({'organum:batch:orphan-1234':command})""")
 time.sleep(.3)
 go(origin+'popup.html')
 js("document.querySelector('#capture-error button').click()")
 assert js("return document.querySelector('#batch-count').textContent===(document.documentElement.lang==='es'?'Selección recuperada del lote anterior':'Previous selection recovered')")
 js("document.querySelector('[name=collectionMode][value=new]').click();let e=document.querySelector('[name=newCollectionName]');e.value='Recuperada';e.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#capture-submit').click()")
 time.sleep(.8)
 print('recovery',js("return document.body.innerText.slice(-140)"))
 assert js("return !document.querySelector('#batch-result').hidden")
 go(origin+'popup.html')
 call('Marionette:SetContext',value='chrome')
 js("for (let p of document.querySelectorAll('panel[panelopen]')) p.hidePopup()")
 call('Marionette:SetContext',value='content')
 js("let b=document.createElement('button');b.id='qa-open';b.textContent='Test';b.style='position:fixed;top:0;left:0;z-index:9999';document.body.append(b);b.onclick=()=>window.browser.action.openPopup().then(()=>document.title='opened').catch(e=>document.title=e.message)")
 time.sleep(.4)
 btn=call('WebDriver:FindElement',using='css selector',value='#qa-open')
 call('WebDriver:ElementClick',id=next(iter(btn['value'].values())))
 time.sleep(1.5)
 metrics=js("return [document.title, ...window.browser.extension.getViews({type:'popup'}).map(v=>[v.innerWidth,v.innerHeight,v.document.documentElement.className,v.document.documentElement.scrollWidth,v.document.body.scrollWidth,v.document.querySelector('#capture-main').scrollWidth,v.document.querySelector('#capture-main').clientWidth])]")
 print('native',metrics)
 assert len(metrics)>1 and metrics[1][0]>=240 and metrics[1][3]<=metrics[1][0] and metrics[1][-2]<=metrics[1][-1]
 js("for(let v of window.browser.extension.getViews({type:'popup'}))v.close()")
 js("document.querySelector('#open-library').click()")
 time.sleep(1)
 call('Marionette:SetContext',value='chrome')
 assert js("return gBrowser.selectedBrowser.currentURI.spec")==origin+'index.html'
 print('Open library OK')
 call('Marionette:SetContext',value='content')
finally:
 try:call('Marionette:Quit',flags=['eForceQuit'])
 except:pass
 try:proc.wait(timeout=6)
 except subprocess.TimeoutExpired:
  proc.terminate()
  proc.wait(timeout=6)
 scratch.cleanup()
