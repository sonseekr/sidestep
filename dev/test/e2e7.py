import asyncio,json,subprocess,time,re,sys
from playwright.async_api import async_playwright
EXT='/home/claude/sidestep';clip=open('talk.webm','rb').read();errs=[];V='abcdefghijk'
def ok(n,c,x=''): print('PASS' if c else 'FAIL',n,x if not c else ''); errs.append(n) if not c else None
L=[('Welcome back to the channel today we are talking about the big new movie',0,4.36),('The first trailer looked pretty good and I was excited to see it',4.86,9.39),('Then I sat down in the theater and I thought what is this',9.89,14.07),('The story makes no sense and the villain just stands around for two hours',14.57,19.33),('Anyway the music was very nice and the popcorn was warm and fresh',19.83,24.72)]
ev=[]
for r in range(3):
    for t,a,b in L:
        w=t.split();n=sum(map(len,w));c=0;segs=[]
        for x in w: segs.append({'utf8':(' ' if segs else '')+x,'tOffsetMs':int((b-a)*1000*c/n)});c+=len(x)
        ev.append({'tStartMs':int((a+r*25.22)*1000),'dDurationMs':int((b-a)*1000),'segs':segs})
ASR=json.dumps({'events':ev})
YT="""<title>Talk - YouTube</title><body style='background:#222'><div id=movie_player class='html5-video-player'><video style="width:400px;height:225px"></video><button class=ytp-subtitles-button aria-pressed=false>cc</button></div><script>
const v=document.querySelector('video'),p=document.querySelector('#movie_player'),b=document.querySelector('button');
fetch('/clip.webm').then(r=>r.blob()).then(x=>{v.src=URL.createObjectURL(x);v.currentTime=20});
window.log=[];setInterval(()=>log.push([+v.currentTime.toFixed(2),v.muted]),20);
p.getPlayerResponse=()=>({videoDetails:{videoId:'abcdefghijk'},captions:{playerCaptionsTracklistRenderer:{captionTracks:[{languageCode:'en',kind:'asr',baseUrl:'/api/timedtext?v=abcdefghijk&lang=en&kind=asr'}]}}});
b.onclick=()=>{b.ariaPressed=b.ariaPressed=='true'?'false':'true';if(b.ariaPressed=='true'){const x=new XMLHttpRequest;x.open('GET','/api/timedtext?v=abcdefghijk&lang=en&pot=TOK');x.send()}};</script>"""
async def route(r):
    u=r.request.url
    if 'clip.webm' in u: return await r.fulfill(body=clip,content_type='video/webm')
    if 'timedtext' in u: return await r.fulfill(body=ASR,content_type='application/json')
    if r.request.resource_type!='document': return await r.fulfill(status=404)
    await r.fulfill(body=YT,content_type='text/html;charset=utf-8')
srv=subprocess.Popen(['python3','/tmp/srv.py','8443','tls'],stderr=subprocess.DEVNULL);time.sleep(1)
async def main():
  async with async_playwright() as p:
    c=await p.chromium.launch_persistent_context('',channel='chromium',headless=True,viewport={'width':1200,'height':800},args=[f'--disable-extensions-except={EXT}',f'--load-extension={EXT}','--host-resolver-rules=MAP huggingface.co 127.0.0.1:8443','--ignore-certificate-errors','--no-proxy-server'])
    await c.route('**/*',lambda r: route(r) if 'youtube' in r.request.url else r.continue_())
    sw=c.service_workers[0] if c.service_workers else await c.wait_for_event('serviceworker'); get=lambda: sw.evaluate('chrome.storage.local.get(null)')
    pg=await c.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)) or print('ERR',e)); await pg.goto('https://www.youtube.com/watch?v='+V); await pg.mouse.click(900,600); await pg.evaluate('v.play()'); await pg.wait_for_timeout(2500)
    S=lambda s:pg.locator('sidestep-panel '+s); await pg.keyboard.press('Alt+0'); await pg.wait_for_timeout(500); await pg.screenshot(path='shot_ear1.png')
    B=S('button[data-f=ear]'); ok('button shown',await B.count()==1 and await B.inner_text()=='Listen for missed words'); 
    async with c.expect_page() as pi: await B.click()
    w=await pi.value; w.on('pageerror',lambda e:errs.append(str(e)) or print('ERRw',e)); w.on('console',lambda m:print('w',m.text[:200]) if m.type=='error' and '404' not in m.text else None)
    t0=time.time();shot=0;last=''
    while time.time()-t0<200:
        await asyncio.sleep(2); h=(await get()).get('h:youtube:'+V)
        if not h:
            if time.time()-t0>25: print('no record'); break
            continue
        s=f"{h['state']} load={h.get('load')} upto={h['upto']:.0f} n={len(h['words'])} {h.get('msg','')}"
        if s!=last: print(round(time.time()-t0),s); last=s
        if h['state']=='listening' and h['words'] and not shot: shot=1; await pg.screenshot(path='shot_ear2.png'); ok('silent window',await w.evaluate('v.muted&&v.playbackRate==2'))
        if h['state'] in('done','stopped','error'): break
    print(json.dumps(h)); ok('done',h['state']=='done')
    exp=[(7.02+25.22*i,7.32+25.22*i) for i in range(3)]
    f=[x for x in h['words'] if x[2].lower().startswith('fuck')]; ok('found every one',len(f)==3 and all(abs(a[0]-b[0])<.5 for a,b in zip(f,exp)),f); ok('found s-word',len([x for x in h['words'] if x[2].lower()=='shit'])==3); ok('only listed words kept',all(re.search('fuck|shit|hell',x[2],re.I) for x in h['words']))
    await asyncio.sleep(2); ok('window closed',w.is_closed()); ok('listener closed',await sw.evaluate("chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']}).then(x=>x.length)")==0)
    await pg.evaluate('v.currentTime=5.5;v.play();log.length=0'); await pg.wait_for_timeout(9500); lg=await pg.evaluate('log'); runs=[]
    for t,m in lg:
        if m and (not runs or t-runs[-1][1]>.12): runs.append([t,t])
        elif m: runs[-1][1]=t
    print('muted',runs); ok('muted while spoken',any(a<=7.05 and b>=7.3 for a,b in runs) and any(a<=13.95 and b>=14.05 for a,b in runs),runs)
    await pg.screenshot(path='shot_ear3.png')
    o=await c.new_page(); await o.goto('chrome-extension://'+sw.url.split('/')[2]+'/options.html'); ok('model setting shown',await o.is_visible('#earModel')); await o.locator('#listen').scroll_into_view_if_needed(); await o.screenshot(path='shot_ear4.png')
    # stop part way
    await pg.bring_to_front()
    async with c.expect_page() as pi: await B.click()
    await asyncio.sleep(9); await B.click(); await asyncio.sleep(14); h=(await get())['h:youtube:'+V]; print(h['state'],h['upto']); ok('stopping works',h['state']=='stopped' and await B.inner_text()=='Listen again',h)
    await c.close()
try: asyncio.run(main())
finally: srv.kill()
print('ERRORS',errs)
