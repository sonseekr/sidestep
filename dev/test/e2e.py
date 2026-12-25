import asyncio,json,sys
from playwright.async_api import async_playwright
EXT='/home/claude/sidestep'; clip=open('v.webm','rb').read()
def seg(*w):return [{'utf8':x,'tOffsetMs':o} for x,o in w]
ASR=json.dumps({'events':[{'tStartMs':9000,'dDurationMs':4000,'segs':seg(('well',0),(' [\u00a0__\u00a0]',1000),(' then',1500))}]})
MAN=json.dumps({'events':[{'tStartMs':9000,'dDurationMs':3000,'segs':[{'utf8':'Well shit then'}]}]})
VID="""<video style="width:640px;height:360px"></video><script>
const v=document.querySelector('video');fetch('/clip.webm').then(r=>r.blob()).then(b=>{v.src=URL.createObjectURL(b);v.play()});
window.log=[];(function f(){log.push([+v.currentTime.toFixed(2),v.muted,getComputedStyle(v).opacity]);requestAnimationFrame(f)})();</script>"""
YT="<title>Mock - YouTube</title><body style='background:#222'><div id=movie_player class='html5-video-player ad-showing'>"+VID+"""<button class=ytp-subtitles-button aria-pressed=false>cc</button></div><script>
const p=document.querySelector('#movie_player'),b=document.querySelector('button');window.clicks=0;
p.getPlayerResponse=()=>({videoDetails:{videoId:new URLSearchParams(location.search).get('v')},captions:{playerCaptionsTracklistRenderer:{captionTracks:[{languageCode:'en',baseUrl:'/api/timedtext?v=abcdefghijk&lang=en'},{languageCode:'en',kind:'asr',baseUrl:'/api/timedtext?v=abcdefghijk&lang=en&kind=asr'}]}}});
b.onclick=()=>{clicks++;b.ariaPressed=b.ariaPressed=='true'?'false':'true';if(b.ariaPressed=='true'){const x=new XMLHttpRequest;x.open('GET','/api/timedtext?v=abcdefghijk&lang=en&pot=TOK');x.send()}};
setTimeout(()=>p.classList.remove('ad-showing'),1500)</script>"""
CUES=[(2,3.5,'Hello there friend'),(4,5.5,'Nice day'),(8,10,'Well then, damn it now'),(12,14,'Goodbye')]
PRIME="<title>Prime Video: Mock</title><body><div id=dv-web-player>"+VID+"""<div class=atvwebplayersdk-captions-text></div><div id=hd></div></div><script>
const L=+(new URLSearchParams(location.search).get('lead')),C="""+json.dumps(CUES)+""",cap=document.querySelector('.atvwebplayersdk-captions-text');
setInterval(()=>{const t=v.currentTime-L,c=C.find(c=>t>=c[0]&&t<c[1]);const h=c?c[2].replace(' ','<br>'):'';if(cap.innerHTML!==h)cap.innerHTML=h},40);
window.header=()=>hd.innerHTML='<div class=atvwebplayersdk-title-text>Mock Show</div><div class=atvwebplayersdk-episode-info>Season 1, Ep. 3 Pilot</div>';
for(const n of ['decoy','x']){const x=new XMLHttpRequest;x.responseType='arraybuffer';x.open('GET','https://www.amazon.com/gp/video/detail/'+n+'.ttml2');x.send()}</script>"""
FAN="<title>Mock Film | Stream on Fandango (Vudu)</title><body style='margin:0;background:#000'><iframe id=fr style='position:absolute;z-index:2;border:0;width:800px;height:460px' src='/bluesteel/player_frame.html?q=0'></iframe><div style='position:absolute;z-index:3;width:800px;height:460px'><span id=ad class='playback__currentTime--x playback__AVOD--y'>Ad 1 of 10</span></div><script>setTimeout(()=>ad.remove(),2000)</script>"
FRAME="<body>"+VID+"""<script>top.v=v;top.log=log;const t=document.createElement('track');t.kind='subtitles';t.srclang='en';t.src='/subtitle.en.vtt';v.append(t)</script>"""
errs=[]
async def route(r):
    u=r.request.url; F=lambda b,c='text/html':r.fulfill(body=b,content_type=c+(';charset=utf-8' if c!='video/webm' else ''))
    if 'clip.webm' in u: return await F(clip,'video/webm')
    if 'timedtext' in u:
        if 'pot=TOK' not in u: return await F('')
        return await F(ASR if 'kind=asr' in u else MAN,'application/json')
    if '.ttml2' in u:
        cs=[(1,2,'Nice day'),(5,6,'A trailer, damn')] if 'decoy' in u else CUES
        return await F('<tt xml:lang="en-US"><body>'+''.join(f'<p begin="{x}s" end="{y}s">{t}</p>' for x,y,t in cs)+'</body></tt>','application/xml')
    if '.vtt' in u: return await F('WEBVTT\n\n00:06.000 --> 00:08.000\nWell, damn it\n','text/vtt')
    if 'player_frame' in u: return await F(FRAME)
    if r.request.resource_type!='document': return await r.fulfill(status=404)
    await F(YT if 'youtube' in u else PRIME if 'amazon' in u else FAN)
def ok(n,c,x=''): print('PASS' if c else 'FAIL',n,x); errs.append(n) if not c else None
async def main():
  async with async_playwright() as p:
    c=await p.chromium.launch_persistent_context('',channel='chromium',headless=True,viewport={'width':1200,'height':760},args=[f'--disable-extensions-except={EXT}',f'--load-extension={EXT}','--autoplay-policy=no-user-gesture-required'])
    await c.grant_permissions(['clipboard-read','clipboard-write'])
    await c.route('**/*',lambda r: route(r) if r.request.url.startswith('http') else r.continue_())
    sw=c.service_workers[0] if c.service_workers else await c.wait_for_event('serviceworker')
    eid=sw.url.split('/')[2]
    pg=await c.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)) or print('ERR',e))
    pg.on('console',lambda m:print('console',m.text) if m.type=='error' and '404' not in m.text else None)
    await pg.goto('https://www.youtube.com/watch?v=abcdefghijk'); 
    await pg.wait_for_timeout(5000)
    seek=lambda t:pg.evaluate('t=>{v.currentTime=t;log.length=0}',t)
    P=lambda s:pg.locator('sidestep-panel '+s)
    await pg.keyboard.press('Alt+0'); 
    ok('caption mute found',await P('h3:has-text("Muted from captions (1)")').count()==1, await P('.p').inner_text())
    ok('CC restored',await pg.evaluate("[clicks,b.ariaPressed]")==[2,'false'])
    async def log(): return await pg.evaluate('log')
    async def settle(a,b):
        await seek(a); await pg.wait_for_function('b=>v.currentTime>b',arg=b,timeout=20000); return await log()
    L=await settle(9,11.5); mu=[t for t,m,o in L if m]; ok('word muted 9.88-10.62',mu and abs(mu[0]-9.88)<.12 and abs(mu[-1]-10.62)<.12,(mu[0],mu[-1]) if mu else '')
    ok('unmuted after',not L[-1][1])
    # mark a skip with keys
    await seek(14); await pg.wait_for_function('v.currentTime>14.5'); await pg.keyboard.press('Alt+1'); await pg.wait_for_timeout(1000)
    await pg.screenshot(path='shot_mark.png'); await pg.wait_for_timeout(1000); await pg.keyboard.press('Alt+1'); await pg.wait_for_timeout(300)
    st=await sw.evaluate("chrome.storage.local.get(null)"); s=st['f:youtube:abcdefghijk']['segs'][0]; print(s)
    L=await settle(13.5,18); inside=[x for x in L if s['s']+.06<x[0]<s['e']-.02]; ok('skip',len(inside)<8,('frames inside',len(inside),'visible',[x for x in inside if x[2]!='0' or not x[1]]))
    ok('restored after skip',L[-1][1]==False and L[-1][2]=='1')
    # blank
    await seek(20); await pg.wait_for_function('v.currentTime>20.3'); await pg.keyboard.press('Alt+3'); await pg.wait_for_timeout(1200); await pg.keyboard.press('Alt+3')
    L=await settle(19.8,22.5); bl=[x for x in L if x[2]=='0']; ok('blank',len(bl)>20 and not any(x[1] for x in bl) and L[-1][2]=='1',len(bl))
    # edit time field; typing must not reach page
    await pg.evaluate("window.keys=0;document.addEventListener('keydown',()=>keys++)")
    inp=P('input.tm').first; await inp.fill('0:14.0'); await inp.press('k'); await inp.press('Backspace'); await inp.press('Tab'); await pg.wait_for_timeout(200)
    st=await sw.evaluate("chrome.storage.local.get(null)"); ok('edit saved',st['f:youtube:abcdefghijk']['segs'][0]['s']==14, await pg.evaluate('keys')); ok('keys contained',await pg.evaluate('keys')==0)
    await P('button:has-text("Show list")').click(); await pg.screenshot(path='shot_panel.png')
    await P('button:has-text("Allow")').click(); L=await settle(9,11.2); ok('allow works',not any(m for t,m,o in L))
    await P('button:has-text("Copy share code")').click(); await pg.wait_for_timeout(200); code=await pg.evaluate('navigator.clipboard.readText()'); ok('code',code.startswith('SIDESTEP1:'),len(code))
    # user's own mute is respected
    await P('button:has-text("Show list"),button:has-text("Hide list")').first.click()
    await pg.evaluate('v.muted=true'); L=await settle(13.5,18); ok('own mute kept',L[-1][1]==True); await pg.evaluate('v.muted=false')
    # pause
    await P('button:has-text("Filtering")').click(); L=await settle(13.8,15); ok('pause off',len([x for x in L if 14.1<x[0]<14.9])>15)
    await P('button:has-text("Paused")').click()
    # ad
    await pg.evaluate("p.classList.add('ad-showing')"); L=await settle(13.8,15); ok('ads untouched',len([x for x in L if 14.1<x[0]<14.9])>15); await pg.evaluate("p.classList.remove('ad-showing')")
    # spa nav to other video
    await pg.evaluate("history.pushState({},'','/watch?v=ZZZZZZZZZZZ')"); await pg.wait_for_timeout(900); ok('other video clean',await P('h3:has-text("Marks (0)")').count()==1)
    # fandango: video in a frame, controls on top, ad first
    await pg.goto('https://athome.fandango.com/content/browse/play/1394282/ADVERT_CONTENT'); await pg.wait_for_timeout(1500)
    await pg.keyboard.press('Alt+1'); ok('fan: no marking in ad',await P('.t').inner_text()=='That’s an ad. Wait for the video.')
    await pg.wait_for_timeout(2000); L=await settle(5,9); mu=[t for t,m,o in L if m]; ok('fan word mute',mu and 5.9<mu[0]<7.2 and mu[-1]<8.2,(mu[0],mu[-1]) if mu else '')
    fr=pg.frame_locator('#fr'); await fr.locator('body').press('Alt+0'); ok('fan hotkey inside frame opens panel',await P('.p').count()==1)
    await seek(12); await pg.wait_for_function('v.currentTime>12.2'); await P('button:has-text("Skip")').first.click(); await pg.wait_for_timeout(1500); await fr.locator('body').press('Alt+1'); await pg.wait_for_timeout(300)
    st=await sw.evaluate("chrome.storage.local.get(null)"); f=st.get('f:fandango:1394282',{}); ok('fan saved',f.get('title')=='Mock Film' and len(f['segs'])==1,f)
    L=await settle(11.5,14.5); ok('fan skip',len([x for x in L if 12.6<x[0]<13.4])<8); await pg.screenshot(path='shot_fan.png')
    await P('button:has-text("Copy problem report")').click(); await pg.wait_for_timeout(200); print((await pg.evaluate('navigator.clipboard.readText()'))[:900])
    # prime: subtitles 6 s behind the clock, then 9 s
    U='https://www.amazon.com/gp/video/detail/B0ABCDEFGH/ref=x?lead='
    async def prime(lead):
        await pg.goto(U+str(lead)); await pg.wait_for_function('v.readyState>2'); await pg.wait_for_timeout(700)
    await prime(6); await pg.keyboard.press('Alt+1'); ok('prime asks for title','Move the mouse' in await P('.t').inner_text())
    await pg.evaluate('header()'); await pg.wait_for_timeout(1500)
    L=await settle(5,17); mu=[t for t,m,o in L if m]; ok('prime word mute lined up',mu and 14.2<mu[0]<15 and mu[-1]<16.3,(mu[0],mu[-1]) if mu else '')
    await pg.wait_for_function('v.currentTime>20'); await pg.keyboard.press('Alt+1'); await pg.wait_for_timeout(1500); await pg.keyboard.press('Alt+1'); await pg.wait_for_timeout(300)
    st=await sw.evaluate("chrome.storage.local.get(null)"); f=st.get('f:prime:B0ABCDEFGH:s1e3',{}); ok('prime episode saved',f and abs(f['segs'][0].get('o',0)-6)<.3,f)
    S0=f['segs'][0]; L=await settle(14,16.5); mu=[t for t,m,o in L if m]; ok('prime mute after seek',mu and mu[0]>14.2,(mu[0],mu[-1]) if mu else '')
    await prime(9); await pg.evaluate('header()'); await pg.wait_for_timeout(1200); L=await settle(8,S0['e']+4.5)
    seen=lambda a,b:[x for x in L if a<x[0]<b]
    ok('prime mark follows ad shift',len(seen(S0['s']+3.3,S0['e']+2.7))<8 and len(seen(S0['s']+.2,S0['s']+1.2))>20,(len(seen(S0['s']+3.3,S0['e']+2.7)),len(seen(S0['s']+.2,S0['s']+1.2))))
    # options page
    o=await c.new_page(); o.on('pageerror',lambda e:errs.append(str(e)) or print('ERR',e)); await o.goto(f'chrome-extension://{eid}/options.html'); await o.wait_for_timeout(500)
    ok('library',await o.locator('.item').count()==3); await o.screenshot(path='shot_opt.png',full_page=True)
    await sw.evaluate("chrome.storage.local.clear()"); await o.wait_for_timeout(300); await o.fill('#code',code); await o.click('#impc'); await o.wait_for_timeout(400); ok('import',await o.locator('.item').count()==1,await o.inner_text('#msg'))
    await o.fill('#code','junk'); await o.click('#impc'); print(await o.inner_text('#msg'))
    print('ERRORS',errs)
asyncio.run(main())
