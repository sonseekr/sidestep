import asyncio,json
from playwright.async_api import async_playwright
EXT='/tmp/ext_web'; clip=open('v.webm','rb').read(); ad=open('ad.webm','rb').read()
CUES=[(2,3.5,'Hello there friend'),(4,5.5,'Nice day today'),(8,10,'Well then, damn it now'),(12,14,'Goodbye my friend')]
B="""<script>window.log=[];async function src(v,u){const b=await(await fetch(u)).blob();v.src=URL.createObjectURL(b);await v.play()}
function watch(v){window.v=v;(function f(){log.push([+v.currentTime.toFixed(2),v.muted,getComputedStyle(v).opacity,v.duration]);requestAnimationFrame(f)})()}</script>"""
V='<video style="width:640px;height:360px"></video>'
TR="const t=document.createElement('track');t.kind='subtitles';t.srclang='en';t.label='English';t.src='/full.vtt';v.append(t);"
P={
'tubi':('https://tubitv.com/movies/605418/90-minutes-in-heaven','<title>Watch 90 Minutes in Heaven (2015) - Free Movies | Tubi</title>'+B+V+'<script>window.__x={"o":{"subtitles":[{"url":"http://tubitv.com/wrong.srt","lang":"English"}],"title":"Other Movie"},"m":{"subtitles":[{"url":"http:\\u002F\\u002Ftubitv.com\\u002Ffull.srt","lang":"English"}],"title":"90 Minutes in Heaven"}};const q=document.querySelector("video");watch(q);src(q,"/ad.webm");q.onended=()=>{q.onended=null;src(q,"/clip.webm")}</script>'),
'plex':('https://watch.plex.tv/watch/movie/some-film-1946','<title>Watch Live TV, Movies, and TV Shows Free Online</title>'+B+'<div style="position:relative;width:640px;height:360px">'+V+'<video id=ad style="position:absolute;inset:0;width:640px;height:360px"></video></div><a data-testid=playerTitleLink>Some Film</a><script>const q=document.querySelector("video");watch(q);{const v=q;'+TR+'}src(ad,"/ad.webm");ad.onended=()=>{ad.style.display="none";src(q,"/clip.webm")}</script>'),
'pluto':('https://pluto.tv/us/movies/5c1abee2cb9b6bec67c92876/','<title>Watch Some Film for Free Online | Pluto TV</title>'+B+V+'<script>const q=document.querySelector("video");watch(q);const t=q.addTextTrack("subtitles","English","en");t.mode="disabled";const C='+json.dumps(CUES)+';setInterval(()=>{if(t.mode=="disabled")return;for(const c of [...t.cues||[]])if(c.endTime<q.currentTime-1||c.startTime>q.currentTime+6)t.removeCue(c);for(const c of C)if(c[0]<q.currentTime+6&&c[1]>q.currentTime-1&&![...t.cues].some(x=>x.startTime==c[0]))t.addCue(new VTTCue(...c))},200);src(q,"/clip.webm")</script>'),
'roku':('https://app.roku.com/watch/0d45f5b843455eb4a710bd28bfef8b0e','<title>Watch Secondhand Lions (2003) Online for Free | Roku | Roku</title>'+B+'<div class=roku-video-player>'+V+'</div><script>const q=document.querySelector("video");watch(q);src(q,"/clip.webm");const x=new XMLHttpRequest;x.open("GET","/captions/Roku_X.vtt");x.send()</script>'),
'starz':('https://www.starz.com/us/en/play/12345','<title>Some Film | STARZ</title>'+B+V+'<script>const q=document.querySelector("video");watch(q);{const v=q;'+TR+'}src(q,"/clip.webm")</script>'),
'web':('https://video.example.org/titles/some-film','<title>Some Film - video.example.org</title>'+B+V+'<script>const q=document.querySelector("video");watch(q);{const v=q;'+TR+'}src(q,"/clip.webm")</script>')}
f=lambda t,c='.':('%02d:%02d:%06.3f'%(0,0,t)).replace('.',c)
errs=[]
def ok(n,c,x=''): print('PASS' if c else 'FAIL',n,x); errs.append(n) if not c else None
async def route(r):
    u=r.request.url;F=lambda b,c:r.fulfill(body=b,content_type=c)
    if 'clip.webm' in u: return await F(clip,'video/webm')
    if 'ad.webm' in u: return await F(ad,'video/webm')
    if 'wrong.srt' in u: return await F('1\r\n00:00:03,000 --> 00:00:05,000\r\ndamn\r\n\r\n','text/plain')
    if '.srt' in u: return await F(''.join(f'{i+1}\r\n{f(a,",")} --> {f(b,",")}\r\n{t}\r\n\r\n' for i,(a,b,t) in enumerate(CUES)),'text/plain')
    if '.vtt' in u: return await F('WEBVTT\n\n'+''.join(f'{f(a)} --> {f(b)}\n{t}\n\n' for a,b,t in CUES),'text/vtt')
    for a,h in P.values():
        if u.split('?')[0]==a: return await F('<!doctype html><body>'+h,'text/html;charset=utf-8')
    await r.fulfill(status=404)
async def main():
  async with async_playwright() as p:
    c=await p.chromium.launch_persistent_context('',channel='chromium',headless=True,viewport={'width':1200,'height':760},args=[f'--disable-extensions-except={EXT}',f'--load-extension={EXT}','--autoplay-policy=no-user-gesture-required'])
    await c.route('**/*',lambda r: route(r) if r.request.url.startswith('http') else r.continue_())
    sw=c.service_workers[0] if c.service_workers else await c.wait_for_event('serviceworker')
    await asyncio.sleep(1); await sw.evaluate("()=>{self.fetch=async u=>new Response('')}")
    regs=await sw.evaluate("chrome.scripting.getRegisteredContentScripts()"); ok('extra site registered',[r['matches'] for r in regs]==[['https://video.example.org/*']]*2,regs and regs[0]['matches'])
    for n,(u,h) in P.items():
        pg=await c.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)) or print('ERR',n,e)); await pg.goto(u)
        S=lambda s:pg.locator('sidestep-panel '+s)
        if n in('tubi','plex'):
            await pg.wait_for_timeout(2500); await pg.keyboard.press('Alt+1'); ok(n+' ad blocks marking','ad' in (await S('.t').inner_text()).lower())
        await pg.wait_for_function('v.duration>90&&v.currentTime>16',timeout=60000); L=[x for x in await pg.evaluate('log') if (x[3] or 0)>90]; mu=[x[0] for x in L if x[1]]
        ok(n+' mute',bool(mu) and 8.2<mu[0]<9.6 and mu[-1]<10.6,(mu[0],mu[-1]) if mu else '')
        ok(n+' ad untouched',not any(x[1] for x in await pg.evaluate('log') if x[3] and x[3]<90))
        await pg.keyboard.press('Alt+1'); await pg.wait_for_timeout(1500); await pg.keyboard.press('Alt+1'); await pg.wait_for_timeout(300)
        st=await sw.evaluate("chrome.storage.local.get(null)"); k=[k for k in st if k.startswith('f:'+n)]; F=st[k[0]] if k else None; ok(n+' saved',bool(k),(k,F and F['title']))
        s=F['segs'][0]; await pg.evaluate(f"v.currentTime={s['s']-1};log.length=0"); await pg.wait_for_timeout(3500); L=await pg.evaluate('log'); ok(n+' skip',len([x for x in L if s['s']+.1<x[0]<s['e']-.1 and x[2]!='0'])<4 and L[-1][0]>s['e'])
        await pg.close()
    o=await c.new_page(); await o.goto('chrome-extension://'+sw.url.split('/')[2]+'/options.html'); await o.wait_for_timeout(400); print(await o.inner_text('#built')); print((await o.inner_text('#lib'))[:300]); await o.screenshot(path='shot_opt.png',full_page=True)
    print('ERRORS',errs)
asyncio.run(main())
