import asyncio,json
from playwright.async_api import async_playwright
errs=[]
def ok(n,c,x=''): print('PASS' if c else 'FAIL',n,x if not c else ''); errs.append(n) if not c else None
async def dev(p,ext,mob=False):
    a=dict(viewport={'width':390,'height':760},has_touch=True,is_mobile=True) if mob else dict(viewport={'width':1000,'height':800})
    c=await p.chromium.launch_persistent_context('',channel='chromium',headless=True,accept_downloads=True,args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}'],**a)
    c.reqs=[]; c.on('request',lambda r:c.reqs.append(r.url)); sw=c.service_workers[0] if c.service_workers else await c.wait_for_event('serviceworker')
    pg=await c.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)) or print('ERR',e)); await pg.goto(f'chrome-extension://{sw.url.split("/")[2]}/options.html'); return c,sw,pg
seg=lambda i,s:{'id':i,'s':s,'e':s+1,'a':'skip','c':'gore','n':''}
F=lambda *g:{'key':'youtube:abcdefghijk','title':'One','url':'','duration':20,'ignored':[],'updated':5,'segs':list(g)}
async def main():
  async with async_playwright() as p:
    c,s,o=await dev(p,'/home/claude/sidestep')
    await s.evaluate("x=>chrome.storage.local.set(x)",{'f:youtube:abcdefghijk':F(seg('a',1)),'h:youtube:abcdefghijk':{'v':1,'state':'done','words':[[1,2,'shit']],'dur':20,'upto':20},'h:youtube:zzzzzzzzzzz':{'state':'listening','words':[]},'settings':{'enabled':False,'pad':.3,'groups':{'soft':False},'custom':['zonk'],'earModel':'base'},'cloud':{'token':'SECRETKEY'}})
    await o.reload(); await o.wait_for_timeout(500); ok('no GitHub cloud section',await o.locator('text=Cloud saving').count()==0); ok('old key forgotten','cloud' not in await s.evaluate('chrome.storage.local.get(null)'))
    await o.locator('#bakSave').scroll_into_view_if_needed(); await o.screenshot(path='shot_backup2.png')
    async with o.expect_download() as d: await o.click('#bakSave')
    path='/tmp/bk.json'; await (await d.value).save_as(path); j=json.load(open(path)); ok('backup contents',j['backup']['settings']['custom']==['zonk'] and 'enabled' not in j['backup']['settings'] and list(j['backup']['heard'])==['youtube:abcdefghijk'] and 'SECRET' not in json.dumps(j),j)
    async with o.expect_download() as d: await o.click('#exp')
    await (await d.value).save_as('/tmp/share.json'); ok('sharing file has marks only','backup' not in json.load(open('/tmp/share.json')))
    print('requests',set(u.split('/')[2] for u in c.reqs if u.startswith('http'))); await c.close()
    c,s,o=await dev(p,'/tmp/orion',True); await s.evaluate("x=>chrome.storage.local.set(x)",{'f:youtube:abcdefghijk':F(seg('b',5)),'settings':{'enabled':True,'pad':.12}}); await o.reload(); await o.wait_for_timeout(400)
    ok('fits phone',await o.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
    await o.set_input_files('#file',path); await o.wait_for_timeout(500); g=await s.evaluate('chrome.storage.local.get(null)')
    ok('marks merged',[x['id'] for x in g['f:youtube:abcdefghijk']['segs']]==['a','b']); ok('settings came over',g['settings']['pad']==.3 and g['settings']['custom']==['zonk'] and g['settings']['groups']=={'soft':False} and g['settings']['enabled'] is True); ok('heard words came over',g['h:youtube:abcdefghijk']['words']==[[1,2,'shit']]); ok('shown',await o.input_value('#custom')=='zonk')
    for bad in ('{"format":"sidestep","version":1,"filters":[],"backup":{"settings":{"pad":"x","custom":5,"evil":1},"heard":{"../x":{"words":[]}}}}','junk'):
        open('/tmp/bad.json','w').write(bad); await o.set_input_files('#file','/tmp/bad.json'); await o.wait_for_timeout(300)
    h=await s.evaluate('chrome.storage.local.get(null)'); ok('bad files do nothing',h['settings']==g['settings'] and set(h)==set(g),(h['settings'],set(h)^set(g))); await c.close()
asyncio.run(main()); print('ERRORS',errs)
