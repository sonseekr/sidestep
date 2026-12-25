import asyncio,json,shutil,re
from playwright.async_api import async_playwright
errs=[];EXT='/tmp/ext_upd';LAT={'version':'0.12.9','notes':['Fixes a thing']}
def ok(n,c,x=''): print('PASS' if c else 'FAIL',n,x if not c else ''); errs.append(n) if not c else None
def ver(v,p=EXT):
    m=json.load(open(p+'/manifest.json'));m['version']=v;json.dump(m,open(p+'/manifest.json','w'))
async def raw(r): await r.fulfill(status=200,headers={'access-control-allow-origin':'*'},content_type='text/plain',body=json.dumps(LAT))
async def go(p,ext,mob=False):
    a=dict(viewport={'width':390,'height':760},has_touch=True,is_mobile=True) if mob else dict(viewport={'width':1000,'height':800})
    c=await p.chromium.launch_persistent_context('',channel='chromium',headless=True,args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}'],**a)
    await c.route('https://raw.githubusercontent.com/**',raw); await c.route('**/*youtube.com/**',lambda r:r.fulfill(body='<title>v</title><video></video>',content_type='text/html'))
    sw=c.service_workers[0] if c.service_workers else await c.wait_for_event('serviceworker')
    d=await c.new_page(); await d.goto('chrome://extensions'); await d.evaluate('chrome.developerPrivate.updateProfileConfiguration({inDeveloperMode:true})'); await d.close(); return c,sw,sw.url.split('/')[2]
async def main():
  shutil.rmtree(EXT,ignore_errors=True); shutil.copytree('/home/claude/sidestep',EXT); cur=json.load(open(EXT+'/manifest.json'))['version']
  async with async_playwright() as p:
    c,sw,id=await go(p,EXT); o=await c.new_page(); o.on('pageerror',lambda e:errs.append(str(e)) or print('ERR',e)); U=f'chrome-extension://{id}/options.html'
    await o.goto(U); await o.wait_for_timeout(800); ok('says it is out','0.12.9 is out' in await o.inner_text('#upd') and 'Fixes a thing' in await o.inner_text('#updNotes')); ok('no button yet',not await o.is_visible('#updGo')); await o.screenshot(path='shot_upd.png')
    ok('alarm set',await sw.evaluate("chrome.alarms.get('update').then(a=>a.periodInMinutes)")==10)
    LAT['version']=cur; await o.click('#updCheck'); await o.wait_for_timeout(600); ok('newest',"newest version" in await o.inner_text('#msg') and not await o.is_visible('#upd'))
    # files swapped while a video tab is open: wait, unless asked
    y=await c.new_page(); await y.goto('https://www.youtube.com/watch?v=abcdefghijk'); await y.evaluate('window.old=1')
    await sw.evaluate("chrome.storage.local.set({keep:1,cloud:{token:'x'},cloudState:{a:1}})"); ver('0.12.5'); await sw.evaluate('tick()'); await y.wait_for_timeout(1500)
    ok('waits for video',await sw.evaluate('chrome.runtime.getManifest().version')==cur)
    await o.reload(); await o.wait_for_timeout(800); ok('ready','0.12.5 is ready' in await o.inner_text('#upd')); await o.click('#updGo'); await y.wait_for_timeout(5000)
    pg=[x for x in c.pages if 'options.html' in x.url]; print([x.url for x in c.pages]); q=pg[0] if pg else await c.new_page()
    if not pg: await q.goto(U)
    await q.wait_for_timeout(800); ok('restarted on new version','Version 0.12.5.' in await q.inner_text('#ver'),await q.inner_text('#ver')); ok('settings page came back',bool(pg)); ok('video tab reloaded',await y.evaluate('window.old')is None); ok('old key forgotten',await q.evaluate("chrome.storage.local.get(['cloud','cloudState']).then(x=>Object.keys(x).length)")==0); ok('no cloud section',await q.locator('text=Cloud saving').count()==0); ok('data kept',await q.evaluate("chrome.storage.local.get('keep').then(x=>x.keep)")==1)
    # no video tab: restarts by itself
    await y.close(); ver('0.12.6'); await q.evaluate("chrome.alarms.create('update',{when:Date.now()+100})"); await asyncio.sleep(4); z=await c.new_page(); await z.goto(U); await z.wait_for_timeout(700); ok('restarts by itself','0.12.6' in await z.inner_text('#ver'),await z.inner_text('#ver'))
    await c.close()
    LAT['version']='0.12.9'
    for e,f in(('/tmp/orion','sidestep-orion.zip'),('/tmp/android','sidestep-android.crx')):
        c,sw,id=await go(p,e,True); o=await c.new_page(); await o.goto(f'chrome-extension://{id}/options.html'); await o.wait_for_timeout(800)
        ok(f+' notice',await o.is_visible('#updGo') and f in await o.evaluate('SidestepUpdate.file()')); await o.screenshot(path='shot_upd_phone.png'); await c.close()
asyncio.run(main()); print('ERRORS',errs)
