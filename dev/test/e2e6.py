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
ASR=json.dumps({'events':[{'tStartMs':2000+700*i,'dDurationMs':700,'segs':seg(('the',0),(' [\u00a0__\u00a0]',200),(' x',440))} for i in range(1)]+[{'tStartMs':8000,'dDurationMs':6000,'segs':seg(('But',0),(' Jesus',1000),(' Christ',1400),(' on',1900),(' toilet',3000),(' duck-infused',3500),(' fever',4400))}]});MAN=''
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
    await pg.goto('https://www.youtube.com/watch?v=abcdefghijk'); await pg.wait_for_timeout(5000)
    await pg.evaluate('v.currentTime=8;log.length=0'); await pg.wait_for_timeout(5500)
    L=await pg.evaluate('log'); runs=[]
    for t,m,o in L:
        if m and (not runs or t-runs[-1][1]>.12): runs.append([t,t])
        elif m: runs[-1][1]=t
    print(runs); ok('two mutes',len([r for r in runs if r[0]>8.5])==2,runs); await c.close()
asyncio.run(main()); print('ERRORS',errs)
