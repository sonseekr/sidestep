import asyncio,json
from playwright.async_api import async_playwright
EXT='/home/claude/sidestep'; clip=open('v.webm','rb').read()
VID="""<video style="width:640px;height:360px"></video>"""
JS="""<script>window.log=[];window.V=q=>q||document.querySelector('video');
function boot(v){window.v=v;fetch('/clip.webm').then(r=>r.blob()).then(b=>{v.src=URL.createObjectURL(b);v.play()});(function f(){log.push([+(v.currentTime+(window.off||0)).toFixed(2),v.muted,getComputedStyle(v).opacity]);requestAnimationFrame(f)})()}
const C=%s;function caps(set,lead){let last='';setInterval(()=>{const t=v.currentTime+(window.off||0)-(lead||0),c=C.find(c=>t>=c[0]&&t<c[1]),x=c?c[2]:'';if(x!==last){last=x;set(x)}},40)}
function get(u){const x=new XMLHttpRequest;x.open('GET',u);x.responseType='arraybuffer';x.send()}</script>"""
CUES=[(2,3.5,'Hello there friend'),(4,5.5,'Nice day today'),(8,10,'Well then, damn it now'),(12,14,'Goodbye my friend')]
J=JS%json.dumps(CUES)
P={}
P['netflix']=('https://www.netflix.com/watch/80012345',"<title>Netflix</title><body>"+J+"<div class=watch-video>"+VID+"<div class=player-timedtext></div><div data-uia=video-title><h4>Some Show</h4><span>S1:E3</span><span>Pilot</span></div></div><script>boot(V());let ok=0;window.crash=0;v.addEventListener('seeking',()=>{if(!ok&&!window.testseek)crash++;ok=0});"
 "const pl={getMovieId:()=>80012345,getCurrentTime:()=>v.currentTime*1000,getDuration:()=>v.duration*1000,seek:ms=>{ok=1;v.currentTime=ms/1000}};window.netflix={appContext:{state:{playerApp:{getAPI:()=>({videoPlayer:{getAllPlayerSessionIds:()=>['motion-1','watch-2'],getVideoPlayerBySessionId:i=>i=='watch-2'?pl:null}})}}}};caps(x=>document.querySelector('.player-timedtext').innerHTML=x?'<div><span>'+x+'</span></div>':'');get('https://www.netflix.com/f.ttml2?o=1')</script>")
P['disney']=('https://www.disneyplus.com/play/11111111-2222-3333-4444-555555555555',"<title>Some Film | Disney+</title><body>"+J+"<disney-web-player><div><video style='display:none'></video>"+VID+"</div></disney-web-player><timed-text-override-region></timed-text-override-region><script>window.off=5;boot(document.querySelectorAll('video')[1]);window.crash=0;let ok=0;"
 "const T={info:{playheadPositionMs:NaN,programDurationMs:105000}};v.addEventListener('timeupdate',()=>T.info.playheadPositionMs=(v.currentTime+off)*1000);v.addEventListener('seeking',()=>{if(!ok&&!window.testseek)crash++;ok=0});const E=document.querySelector('disney-web-player');E.mediaPlayer={timeline:T,seek:ms=>{ok=1;off=3.5+Math.random();v.currentTime=ms/1000-off}};"
 "const s=document.querySelector('timed-text-override-region').attachShadow({mode:'open'});caps(x=>s.innerHTML=x?'<div class=hive-subtitle-renderer-cue-window>'+x+'</div>':'')</script>")
P['hbomax']=('https://www.hbomax.com/video/watch/aaaaaaaa-1/bbbbbbbb-2',"<title>Some Film • HBO Max</title><body>"+J+VID+"<div id=c class='TextCue-Fuse'></div><div data-testid=player-ux-asset-title>Patriot Games</div><script>boot(V());caps(x=>c.textContent=x,3);[1,2,3].forEach(i=>get('/subs/t5/'+i+'.vtt'));get('/subs/t7/1.vtt')</script>")
P['hulu']=('https://www.hulu.com/watch/cccccccc-1111-2222-3333-444444444444',"<title>Some Film | Hulu</title><body>"+J+"<div id=content-video-player>"+VID+"</div><script>boot(V());fetch('https://www.hulu.com/v6/playlist',{method:'POST'})</script>")
P['peacock']=('https://www.peacocktv.com/watch/playback/vod/GMO_0001/dddddddd-1',"<title>Some Film | Peacock</title><body>"+J+VID+"<div class=video-player__subtitles id=c></div><script>boot(V());caps(x=>c.innerHTML=x?'<span>'+x+'</span>':'')</script>")
P['paramount']=('https://www.paramountplus.com/movies/video/abcDEF123_x/',"<title>Some Film - Watch Full Movie on Paramount Plus</title><body>"+J+VID+"<script>boot(V());const t=document.createElement('track');t.kind='captions';t.srclang='en';t.src='/full.vtt';v.append(t)</script>")
P['apple']=('https://tv.apple.com/us/movie/some-film/umc.cmc.abc123',"<title>Some Film - Apple TV</title><body>"+J+"<apple-tv-plus-player></apple-tv-plus-player><div data-testid=player-metadata-title>Some Film</div><script>const a=document.querySelector('apple-tv-plus-player').attachShadow({mode:'open'});a.innerHTML='<amp-video-player></amp-video-player>';const b=a.firstChild.attachShadow({mode:'open'});b.innerHTML=`"+VID+"`;boot(b.querySelector('video'));const t=document.createElement('track');t.kind='subtitles';t.srclang='en';t.src='/full.vtt';v.append(t)</script>")
f=lambda t:'%02d:%02d:%06.3f'%(0,0,t)
vtt=lambda cs:'WEBVTT\n\n'+''.join(f'{f(a)} --> {f(b)}\n{t}\n\n' for a,b,t in cs)
SKP='0:00:02.00\nThe title appears\n\n0:00:20.00 --> 0:00:23.00\nsex 2 (scene)\n\n{OFF}\n\ndata:image/jpeg;base64,/9j/4AAQ'
errs=[]
def ok(n,c,x=''): print('PASS' if c else 'FAIL',n,x); errs.append(n) if not c else None
page=None
async def route(r):
    u=r.request.url; F=lambda b,c='text/html':r.fulfill(body=b,content_type=c+(';charset=utf-8' if c!='video/webm' else ''),headers={'access-control-allow-origin':'*'})
    if 'clip.webm' in u: return await F(clip,'video/webm')
    if '.ttml2' in u: return await F('<?xml version="1.0"?><tt xml:lang="en" xmlns:ttp="x" ttp:tickRate="10000000"><body>'+''.join(f'<p begin="{int(a*1e7)}t" end="{int(b*1e7)}t">{t}</p>' for a,b,t in CUES)+'</body></tt>','text/xml')
    if '/subs/t5/' in u: i=int(u.split('/')[-1][0]); return await F(vtt([CUES[:2],CUES[2:3],CUES[3:]][i-1]),'text/vtt')
    if '/subs/t7/' in u: return await F(vtt([(2,3,'Hola amigo')]),'text/vtt')
    if 'v6/playlist' in u: return await F(json.dumps({'content_eab_id':'EAB::cccccccc-1111-2222-3333-444444444444::1','transcripts_urls':{'webvtt':{'en':'https://www.hulu.com/full.vtt'}}}),'application/json')
    if 'full.vtt' in u: return await F(vtt(CUES),'text/vtt')
    if r.request.resource_type!='document': return await r.fulfill(status=404)
    await F(next(h for a,h in P.values() if a==u.split('?')[0]))
async def main():
  async with async_playwright() as p:
    c=await p.chromium.launch_persistent_context('',channel='chromium',headless=True,viewport={'width':1200,'height':760},args=[f'--disable-extensions-except={EXT}',f'--load-extension={EXT}','--autoplay-policy=no-user-gesture-required'])
    await c.route('**/*',lambda r: route(r) if r.request.url.startswith('http') else r.continue_())
    sw=c.service_workers[0] if c.service_workers else await c.wait_for_event('serviceworker')
    async def mockvs(off):
      await sw.evaluate("""([skp])=>{globalThis.hits=[];chrome.storage.session.clear();self.fetch=async u=>{hits.push(String(u));u=String(u);const a=(h,s=200)=>new Response(h,{status:s});
      if(u.endsWith('/browsevideos/P/'))return a('<a href="/exchange/videos/371/"><b>Patriot Games (1992)</b></a><a href="/exchange/series/9/"><b>Pluribus (series)</b></a>');
      if(u.endsWith('/browsevideos/S/'))return a('<a href="/exchange/videos/5/"><b>Some Other (1992)</b></a><a href="/exchange/series/7/"><b>Some Show (series)</b></a>');
      if(u.includes('/series/7/'))return a('<a href="/exchange/videos/88/">S1 E3: Pilot</a>');
      if(u.includes('/videos/'))return a('<table><tr><td><a href="/exchange/skip/319/"><strong>Skip file</strong></a> by <a href="/exchange/user/31/"><strong>egm &lt;b&gt;</strong></a> on March 14, 2023 <p><strong>Filters: </strong>Sex and Nudity for <em>Teens</em></p><p><em>282 downloads</em></p></td></tr></table>');
      if(u.includes('/skip/319/download'))return a(skp);return a('x',404)}}""",[SKP.replace('{OFF}',off)])
    await mockvs('{"hbo":0,"netflix":1}')
    get=lambda:sw.evaluate("chrome.storage.local.get(null)")
    for n,(u,h) in P.items():
        pg=await c.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)) or print('ERR',n,e))
        S=lambda s:pg.locator('sidestep-panel '+s)
        await pg.goto(u); await pg.wait_for_function('window.v&&v.readyState>2'); 
        await pg.wait_for_function('v.currentTime+(window.off||0)>15',timeout=40000)
        L=await pg.evaluate('log'); lead=3 if n=='hbomax' else 0; mu=[t for t,m,o in L if m]
        lo,hi=(8,10.4) if n in('peacock','disney') else (8+lead+.3,10+lead+.3)
        ok(n+' mute',bool(mu) and lo-.1<=mu[0]<9.6+lead and mu[-1]<hi+.1,(mu[0],mu[-1]) if mu else await pg.evaluate("0"))
        # skip by key
        await pg.keyboard.press('Alt+0'); await pg.wait_for_function('v.currentTime+(window.off||0)>25',timeout=30000)
        T=lambda: pg.evaluate('v.currentTime+(window.off||0)')
        a=await T(); await pg.keyboard.press('Alt+1'); await pg.wait_for_timeout(1500); await pg.keyboard.press('Alt+1'); b=await T(); await pg.wait_for_timeout(200)
        st=await get(); key=[k for k in st if k.startswith('f:'+n)]; sg=[x for x in st[key[0]]['segs'] if not x.get('f')] if key else []
        ok(n+' mark',bool(sg) and abs(sg[0]['s']-a)<.4 and abs(sg[0]['e']-b)<.4,(key,sg,round(a,2)))
        await pg.evaluate('window.testseek=1;log.length=0;'+('document.querySelector("disney-web-player").mediaPlayer.seek(%f)'%((a-1.5)*1000) if n=='disney' else 'v.currentTime=%f'%(a-1.5))); await pg.wait_for_timeout(300); await pg.evaluate('log.length=0;window.testseek=0')
        await pg.wait_for_timeout(4000); L=await pg.evaluate('log'); seen=[x for x in L if sg[0]['s']+.1<x[0]<sg[0]['e']-.1 and x[2]!='0']
        ok(n+' skip',len(seen)<4 and L[-1][0]>sg[0]['e'] and L[-1][2]=='1' and not L[-1][1],(len(seen),L[-1]))
        if n in('netflix','disney'): ok(n+' never writes video clock',await pg.evaluate('crash')==0)
        if n in('netflix','hbomax'):
            f=st[key[0]]; imp=[x for x in f['segs'] if x.get('f')]; ok(n+' auto-loaded community filter',len(imp)==1 and imp[0]['s']==(21 if n=='netflix' else 20) and 'egm <b>' in f['src'],(f.get('src'),imp,f['title']))
        if n=='hulu': ok('hulu none found text',await S('p:has-text("Nobody has shared a filter")').count()==1)
        if n=='hbomax': await pg.screenshot(path='shot_vs.png'); print(await sw.evaluate('hits'))
        await pg.close()
    # untimed file: must wait to be lined up
    await sw.evaluate("chrome.storage.local.clear()"); await mockvs('{"amazon":0}'); pg=await c.new_page(); S=lambda s:pg.locator('sidestep-panel '+s)
    await pg.goto(P['hbomax'][0]); await pg.wait_for_timeout(5000); await pg.keyboard.press('Alt+0'); 
    ok('line-up card',await S('h3:has-text("Line up")').count()==1 and await S('h3:has-text("Marks (0)")').count()==1); await pg.screenshot(path='shot_line.png')
    await pg.evaluate('v.pause();v.currentTime=6'); await pg.wait_for_timeout(500); await S('button:has-text("at that moment")').click(); await pg.wait_for_timeout(300); st=await get(); sg=[v for k,v in st.items() if k.startswith('f:')][0]['segs']; ok('lined up +4',abs(sg[0]['s']-24)<.1,sg)
    # coverage warning, quick marking, sound hints
    await sw.evaluate("()=>{chrome.storage.local.clear();chrome.storage.session.clear();self.fetch=async u=>new Response(String(u).includes('library')?'broken':'')}")
    await pg.goto(P['hulu'][0]); await pg.wait_for_function("document.querySelector('sidestep-panel')?.shadowRoot.querySelector('.t')",timeout=15000); tx=await S('.t').inner_text(); ok('warns not covered','nudity or sex, violence or gore' in tx,tx); await pg.screenshot(path='shot_warn.png')
    await pg.wait_for_function('v.currentTime>16',timeout=30000); await pg.keyboard.press('Alt+0'); await S('select[data-f=mcat]').select_option('violence'); a=await pg.evaluate('v.currentTime'); await pg.keyboard.press('Alt+4'); await pg.wait_for_timeout(1500); b=await pg.evaluate('v.currentTime'); await pg.keyboard.press('Alt+4'); await pg.wait_for_timeout(300)
    st=await get(); sg=[v for k,v in st.items() if k.startswith('f:')][0]['segs']; ok('Alt+4 mark',len(sg)==1 and abs(sg[0]['s']-(a-10))<.5 and abs(sg[0]['e']-b)<.5 and sg[0]['c']=='violence',(sg,a,b))
    ok('coverage panel',await S('p:has-text("Violence or gore: 1 mark")').count()==1 and await S('p:has-text("Nudity or sex: nothing marked")').count()==1); await S('.p').evaluate('e=>e.scrollTop=0'); await pg.screenshot(path='shot_cov.png')
    await S('button:has-text("previewed all of it")').click(); await pg.goto(P['hulu'][0]); await pg.wait_for_timeout(5500); ok('previewed: no warning',await S('.t').count()==0)
    await sw.evaluate("chrome.storage.local.clear()"); await sw.evaluate("chrome.storage.local.set({settings:{hints:true,warn:false}})"); CUES[2]=(12,13,'[gunfire]')
    await pg.goto(P['hulu'][0]); await pg.wait_for_function('v.currentTime>19',timeout=30000); L=await pg.evaluate('log'); bl=[x for x in L if x[2]=='0']; ok('hint blanks and mutes',bool(bl) and abs(bl[0][0]-10)<.3 and abs(bl[-1][0]-17)<.3 and all(x[1] for x in bl[2:]),(bl[0],bl[-1]) if bl else '')
    await sw.evaluate("chrome.storage.local.clear()")
    async def capwarn(n): return
    # pasted list + jump scares
    await sw.evaluate('''()=>{chrome.storage.local.clear();chrome.storage.session.clear();self.asked=[];self.fetch=async u=>{u=String(u);asked.push(u);const a=h=>new Response(h);
      if(u.endsWith('jump-scare-subtitle-files/'))return a('<a href="https://wheresthejump.com/subtitles/patriot-games-1992.srt">Patriot Games (1992)</a>');
      if(u.endsWith('patriot-games-1992.srt'))return a('1\\r\\n00:00:15,000 --> 00:00:20,000\\r\\nUpcoming jump scare (Major)\\r\\n\\r\\n');
      if(u.includes('/api/search'))return a('{"results":[{"id":9,"title":"Patriot Games","release_date":1992,"jumpscare_count":2}]}');
      if(u.includes('/api/movie/9'))return a('{"movieLink":"https://www.whenjumpscare.com/movie/9-patriot-games"}');
      if(u.includes('/movie/9-'))return a('Minor jumpscare at 00:00:30 x Minor jumpscare at 00:00:30 Major jumpscare at 00:00:40');
      if(u.includes('library'))return a('broken');return a('')}}''')
    await pg.goto(P['hbomax'][0]); await pg.wait_for_timeout(5000); await pg.keyboard.press('Alt+0')
    ok('scares listed, not auto-loaded',await S('span:has-text("Jump scares")').count()>=2 and not any(k.startswith('f:') for k in await get()))
    await S('button[data-f="vswjs:9"]').click(); await pg.wait_for_timeout(400); await S('button:has-text("as they are")').click(); await pg.wait_for_timeout(200)
    sg=lambda st:[v for k,v in st.items() if k.startswith('f:')][0]; f=sg(await get()); ok('scare marks',[(x['s'],x['e'],x['c']) for x in f['segs']]==[(28.5,33,'scary'),(38.5,43,'scary')],f['segs'])
    await S('button[data-f=pt]').click(); await S('textarea').fill('NUDITY\n0:50 - 0:55 a scene'); await S('textarea').press('Enter'); await pg.wait_for_timeout(700); ok('paste preview',await S('p:has-text("1 mark: 1 nudity")').count()==1,await S('textarea').input_value()); await S('textarea').scroll_into_view_if_needed(); await pg.screenshot(path='shot_paste.png')
    await S('button:has-text("Add these")').click(); await pg.wait_for_timeout(200); await S('button:has-text("as they are")').click(); await pg.wait_for_timeout(200); f=sg(await get()); ok('paste keeps other marks',len(f['segs'])==3 and f['segs'][2]['c']=='nudity',f['src'])
    # exchange down -> backup; and duplicates / year choice
    await sw.evaluate("chrome.storage.local.clear()"); await sw.evaluate("()=>{chrome.storage.session.clear();const real=self.F??=self.fetch}")
    lib=json.load(open(EXT+'/library.json')); pgx=[x for x in lib if x['t']=='Patriot Games'][0]
    await sw.evaluate("lib=>{self.fetch=async u=>String(u).includes('library.json')?new Response(lib):new Response('x',{status:503})}",json.dumps(lib))
    await pg.goto(P['hbomax'][0]); await pg.wait_for_timeout(5500); await pg.keyboard.press('Alt+0'); st=await get(); f=[v for k,v in st.items() if k.startswith('f:')]
    ok('backup used when exchange is down',bool(f) and f[0]['imp']['ref']==pgx['x'][0][0] and await S('h3:has-text("Line up")').count()==1,f and f[0]['imp']['src']); await pg.screenshot(path='shot_backup.png')
    look=lambda q:sw.evaluate('q=>SidestepExchange.lookup(q)',q)
    r=await look({'title':'Game of Thrones','s':3,'e':8}); ok('backup episode',r['found'] and r['files'][0]['id'].startswith('lib'),r['files'])
    await sw.evaluate('''()=>{chrome.storage.session.clear();const row=(i,n)=>'<tr><td><a href="/exchange/skip/'+i+'/">x</a> by <a href="/exchange/user/1/"><strong>a</strong></a> on May 1, 2024<p>Filters: </strong>Sex</p><em>'+n+' downloads</em></td></tr>';
      self.fetch=async u=>{u=String(u);const a=h=>new Response(h);if(u.includes('browsevideos/W'))return a('<a href="/exchange/videos/1/"><b>Weapons (2025)</b></a><a href="/exchange/videos/2/"><b>Weapons (2025)</b></a>');if(u.includes('browsevideos/L'))return a('<a href="/exchange/videos/3/"><b>Les Misérables (2012)</b></a><a href="/exchange/videos/4/"><b>Les Misérables (1998)</b></a>');
      if(u.includes('videos/1/'))return a('none');if(u.includes('videos/2/'))return a(row(9,5));if(u.includes('videos/4/'))return a(row(7,1));return new Response('[]')}}''')
    r=await look({'title':'Weapons'}); ok('movie listed twice',r['found'] and [x['id'] for x in r['files']]==['9'],r)
    r=await look({'title':'Les Miserables'}); ok('asks which year',[x['year'] for x in r.get('several',[])]==[2012,1998],r); r=await look({'title':'Les Miserables','year':1998}); ok('year picked',r['found'] and r['files'][0]['id']=='7')
    o=await c.new_page(); await o.goto('chrome-extension://'+sw.url.split('/')[2]+'/options.html'); await o.wait_for_timeout(300); print(await o.locator('#lib').inner_text())
    print('ERRORS',errs)
asyncio.run(main())
