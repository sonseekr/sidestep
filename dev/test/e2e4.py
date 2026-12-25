import asyncio,json,sys
from playwright.async_api import async_playwright
clip=open('v.webm','rb').read()
MAN=json.dumps({'events':[{'tStartMs':9000,'dDurationMs':3000,'segs':[{'utf8':'Well shit then'}]}]})
ASR=json.dumps({'events':[{'tStartMs':9000,'dDurationMs':4000,'segs':[{'utf8':'well'},{'utf8':' [\u00a0__\u00a0]','tOffsetMs':1000},{'utf8':' then','tOffsetMs':1500}]}]})
YT="""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Mock - YouTube</title><body style="margin:0;background:#222;color:#fff"><div id=movie_player class="html5-video-player ytp-mweb-player"><video playsinline style="width:100%"></video></div><h2 class=ytVideoMetadataViewModelTitle>Phone Video</h2><script>
const p=document.querySelector('#movie_player'),v=document.querySelector('video');let cc=false;window.flips=0;fetch('/clip.webm').then(r=>r.blob()).then(b=>{v.src=URL.createObjectURL(b);v.play()});
p.getPlayerResponse=()=>({videoDetails:{videoId:'abcdefghijk'},captions:{playerCaptionsTracklistRenderer:{captionTracks:[{languageCode:'en',baseUrl:'/api/timedtext?v=abcdefghijk&lang=en'},{languageCode:'en',kind:'asr',baseUrl:'/api/timedtext?v=abcdefghijk&lang=en&kind=asr'}]}}});
p.isSubtitlesOn=()=>cc;p.toggleSubtitles=()=>{flips++;cc=!cc;if(cc){const x=new XMLHttpRequest;x.open('GET','/api/timedtext?v=abcdefghijk&lang=en&pot=T');x.send()}};
window.log=[];(function f(){log.push([+v.currentTime.toFixed(2),v.muted,getComputedStyle(v).opacity]);requestAnimationFrame(f)})()</script>"""
errs=[]
def ok(n,c,x=''): print('PASS' if c else 'FAIL',n,x); errs.append(n) if not c else None
async def route(r):
    u=r.request.url
    if 'clip.webm' in u: return await r.fulfill(body=clip,content_type='video/webm')
    if 'timedtext' in u: return await r.fulfill(body='' if 'pot=' not in u else ASR if 'kind=asr' in u else MAN,content_type='application/json')
    if r.request.resource_type=='document': return await r.fulfill(body=YT,content_type='text/html;charset=utf-8')
    await r.fulfill(status=404)
async def run(p,EXT,vp,name,full):
    c=await p.chromium.launch_persistent_context('',channel='chromium',headless=True,viewport=vp,has_touch=True,is_mobile=True,device_scale_factor=2,args=[f'--disable-extensions-except={EXT}',f'--load-extension={EXT}','--autoplay-policy=no-user-gesture-required'])
    await c.grant_permissions(['clipboard-read','clipboard-write']); await c.route('**/*',lambda r: route(r) if r.request.url.startswith('http') else r.continue_())
    sw=c.service_workers[0] if c.service_workers else await c.wait_for_event('serviceworker')
    pg=await c.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)) or print('ERR',e)); S=lambda s:pg.locator('sidestep-panel '+s)
    await pg.goto('https://m.youtube.com/watch?v=abcdefghijk'); await pg.wait_for_function('v.currentTime>11.5',timeout=30000)
    mu=[t for t,m,o in await pg.evaluate('log') if m]; ok(name+' word muted',mu and 9.7<mu[0]<10.1 and mu[-1]<10.8,(mu[0],mu[-1]) if mu else ''); ok(name+' captions put back',await pg.evaluate('flips')==2)
    ok(name+' button shown',await S('.fab').count()==1); await pg.screenshot(path=f'shot_{name}_btn.png')
    await S('.fab').tap(); await pg.wait_for_timeout(300); await pg.screenshot(path=f'shot_{name}_panel.png')
    b=await S('.p').bounding_box(); ok(name+' panel fits',b['x']>=0 and b['x']+b['width']<=vp['width']+.5 and b['y']+b['height']<=vp['height']+.5,b)
    ok(name+' no sideways scroll',await S('.p').evaluate('e=>e.scrollWidth<=e.clientWidth+1')); ok(name+' no key hints',await S('kbd').count()==0)
    small=await S('.p button').evaluate_all('l=>l.filter(e=>e.getBoundingClientRect().height<43).map(e=>e.textContent)'); ok(name+' tap sizes',not small,small)
    if full:
        await S('button:has-text("Skip")').first.tap(); await pg.wait_for_timeout(300); ok(name+' panel closes, End shows',await S('.p').count()==0 and await S('.fab').inner_text()=='End skip'); await pg.screenshot(path=f'shot_{name}_end.png')
        await pg.wait_for_timeout(1500); await S('.fab').tap(); await pg.wait_for_timeout(300); st=await sw.evaluate('chrome.storage.local.get(null)'); f=st['f:youtube:abcdefghijk']; ok(name+' marked',len(f['segs'])==1 and f['title']=='Phone Video',f)
        # drag
        bb=await S('.fab').bounding_box(); await pg.mouse.move(bb['x']+20,bb['y']+20); await pg.mouse.down(); await pg.mouse.move(bb['x']+20,bb['y']+150,steps=5); await pg.mouse.up(); await pg.wait_for_timeout(200); b2=await S('.fab').bounding_box(); ok(name+' drag moves, does not open',b2['y']-bb['y']>90 and await S('.p').count()==0,(bb['y'],b2['y']))
        # native full screen: a blank mark becomes a skip
        await sw.evaluate("""async()=>{const k='f:youtube:abcdefghijk',f=(await chrome.storage.local.get(k))[k];f.segs=[{id:'b',s:30,e:34,a:'blank',c:'other',n:''}];f.updated=1;await chrome.storage.local.set({[k]:f})}""")
        await pg.evaluate("Object.defineProperty(HTMLVideoElement.prototype,'webkitDisplayingFullscreen',{get:()=>true});v.currentTime=29;log.length=0"); await pg.wait_for_timeout(1000)
        # share code via paste
        await pg.evaluate('delete HTMLVideoElement.prototype.webkitDisplayingFullscreen'); await pg.wait_for_timeout(600)
        code=await sw.evaluate("()=>{const f={key:'youtube:abcdefghijk',title:'x',segs:[{id:'zz',s:50,e:52,a:'mute',c:'other'}]};return 'SIDESTEP1:'+btoa(JSON.stringify({format:'sidestep',version:1,filters:[f]}))}")
        await S('.fab').tap(); await S('button[data-f=pt]').tap(); await S('textarea').fill(code); await S('button:has-text("Add it")').tap(); await pg.wait_for_timeout(400); st=await sw.evaluate('chrome.storage.local.get(null)'); ok(name+' share code added',sorted(x['id'] for x in st['f:youtube:abcdefghijk']['segs'])==['b','zz'])
    rep=''
    if full:
        await S('button:has-text("Copy problem report")').tap(); await pg.wait_for_timeout(200); rep=json.loads((await pg.evaluate('navigator.clipboard.readText()')).split('\n',1)[1]); print({k:rep[k] for k in('touch','screen','pageHook','background')})
    await c.close()
async def full(p,EXT):
    c=await p.chromium.launch_persistent_context('',channel='chromium',headless=True,viewport={'width':412,'height':760},has_touch=True,is_mobile=True,device_scale_factor=2,user_agent='Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',args=[f'--disable-extensions-except={EXT}',f'--load-extension={EXT}','--autoplay-policy=no-user-gesture-required'])
    await c.route('**/*',lambda r: route(r) if r.request.url.startswith('http') else r.continue_())
    sw=c.service_workers[0] if c.service_workers else await c.wait_for_event('serviceworker')
    pg=await c.new_page(); S=lambda s:pg.locator('sidestep-panel '+s); await pg.goto('https://m.youtube.com/watch?v=abcdefghijk'); await pg.wait_for_function('v.currentTime>13',timeout=30000)
    await pg.evaluate("document.body.insertAdjacentHTML('beforeend','<button id=fs style=\"width:200px;height:60px\" onclick=\"p.requestFullscreen()\">fs</button>')"); await pg.locator('#fs').tap(); await pg.wait_for_timeout(900)
    ok('android full screen entered',await pg.evaluate("document.fullscreenElement&&document.fullscreenElement.id")=='movie_player'); ok('android button inside full screen',await pg.evaluate("!!document.fullscreenElement.querySelector('sidestep-panel')"))
    await S('.fab').tap(); await pg.wait_for_timeout(300); await S('button:has-text("Blank")').first.tap(); await pg.wait_for_timeout(1300); await S('.fab').tap(); await pg.wait_for_timeout(300)
    f=(await sw.evaluate('chrome.storage.local.get(null)'))['f:youtube:abcdefghijk']; s=f['segs'][0]; ok('android marked in full screen',s['a']=='blank',s)
    await pg.evaluate(f"v.currentTime={s['s']-1};log.length=0"); await pg.wait_for_timeout(1600); ok('android blank in full screen',any(x[2]=='0' for x in await pg.evaluate('log')))
    regs=await sw.evaluate('typeof chrome.scripting+typeof chrome.permissions'); ok('android other-site option available',regs=='objectobject')
    await c.close()
async def main():
  async with async_playwright() as p:
    await run(p,'/tmp/orion',{'width':390,'height':664},'phone',True)
    await run(p,'/tmp/orion',{'width':844,'height':340},'phoneland',False)
    await run(p,'/tmp/orion',{'width':820,'height':1100},'ipad',False)
    await run(p,'/tmp/orion2',{'width':390,'height':664},'nohook',False)
    await run(p,'/tmp/android',{'width':412,'height':760},'android',True)
    await full(p,'/tmp/android')
    print('ERRORS',errs)
asyncio.run(main())
