require('../sidestep/words.js');require('../sidestep/sites.js');const S=require('../sidestep/core.js');const A=require('assert');
const m=S.buildMatcher(S.DEFAULTS), w=t=>m(t).map(x=>x.word.toLowerCase());
A.deepEqual(w('Hello class, the assistant passed the Scunthorpe assessment. Shitake? Dick Van Dyke shuttlecock arsenal niggling damnation'),[]);
A.deepEqual(w('In hell he lifted up his eyes. Jesus Christ is Lord. Hello'),[]);
A.deepEqual(w('What the hell, oh my God. I said [\u00a0__\u00a0] and f***ing s**t'),['what the hell','oh my god','[ __ ]','f***ing','s**t']);
A.equal(S.buildMatcher({...S.DEFAULTS,allow:['damn'],custom:['stupid']})('damn stupid')[0].word,'stupid');
// asr phrase across events
const j=JSON.stringify({events:[{tStartMs:1000,dDurationMs:3000,segs:[{utf8:'oh'},{utf8:' my',tOffsetMs:300}]},{tStartMs:1900,aAppend:1,segs:[{utf8:'\n'}]},{tStartMs:2000,dDurationMs:2000,segs:[{utf8:'god'},{utf8:' ok',tOffsetMs:400}]}]});
let h=S.findHits(S.parseJson3(j),m);A.equal(h.length,1);A.equal(h[0].s,1);A.equal(h[0].e,2.4);A(h[0].exact);
const v=S.parseSubs('WEBVTT\n\n1\n00:01:02.000 --> 00:01:04.000 line:90%\n<i>Well, damn</i>\nit all\n');A.equal(v[0].text,'Well, damn it all');A.equal(v[0].s,62);
const t=S.parseSubs('<?xml version="1.0"?><tt:tt xmlns:tt="x" xml:lang="en-US" ttp:tickRate="10000000"><tt:p begin="620000000t" end="640000000t">Well,<tt:br/>damn</tt:p><tt:p begin="00:01:10.5" end="00:01:11.5">x</tt:p></tt:tt>');A.equal(t[0].s,62);A.equal(t[1].s,70.5);A.equal(t[0].text,'Well, damn');
A.equal(S.parseSubs('<tt xml:lang="es"><p begin="1s" end="2s">damn</p></tt>').length,0);
A.equal(S.skipTarget([{a:'skip',s:5,e:8},{a:'skip',s:7,e:12},{a:'skip',s:12,e:13}],6),13);A.equal(S.skipTarget([{a:'skip',s:5,e:8}],8),null);
A.equal(S.parseTime('1:02:03.5'),3723.5);A.equal(S.parseTime('abc'),null);A.equal(S.parseTime(''),null);A.equal(S.fmt(3723.5),'1:02:03.5');A.equal(S.fmt(59.96),'1:00.0');
const f={key:'youtube:abcdefghijk',title:'“Ünïcode”',url:'javascript:alert(1)',duration:40,segs:[{id:'a',s:1,e:2,a:'skip',c:'gore'},{id:'b',s:3,e:1,a:'skip'},{id:'c',s:1,e:2,a:'toString'}]};
const r=S.unpack(S.toCode([f]))[0];A.equal(r.segs.length,1);A.equal(r.url,'');A.equal(r.title,f.title);A.throws(()=>S.unpack('SIDESTEP1:zz'));
A.equal(S.merge({...r,segs:[{id:'a',s:9,e:10,a:'mute',c:'other'}]},{...r,segs:[r.segs[0],{id:'z',s:1,e:2,a:'mute',c:'other'}]}).segs.length,2);
const man=S.findHits([{s:10,e:14,text:'this is some shit right'}],m),asr=S.findHits([{s:10,e:14,text:'',words:[{s:10,text:'some'},{s:12.7,text:'[ __ ]'},{s:13,text:'right'}]}],m);
const c=S.combine(man,asr);A.equal(c.length,1);A.equal(c[0].s,12.7);A.equal(c[0].word,'shit');A.deepEqual(w("That's dumb, stupid! Shut up, you idiots. Holy crap, what the heck, freakin' geez. poopy butt"),['dumb','stupid','shut up','idiots','crap','heck','freakin','geez','poopy','butt']);
A.deepEqual(w('He is freaking out over a dumbbell, dumbfounded. Jerk chicken, beef jerky, button, buttery, butter, knee-jerk. Scrap the peel, poor pool. shoot the ball, geezer, farther, farthest, farthing'),[]);
A.deepEqual(S.buildMatcher({...S.DEFAULTS,allow:['stupid*','crash dummy'],groups:{soft:false}})('stupid crash dummy, heck dumb').map(x=>x.word),['dumb']);console.log('unit ok');
{const c=(s,t)=>({s,e:s+2,text:t}),A1=[c(10,'Hello there.'),c(14,'Yes.'),c(20,'Yes.'),c(25,'Bye now')],A2=[c(3,'Yes.'),c(9,'Trailer')];
const T=[A2,A1].map(x=>({cues:x,idx:S.indexCues(x)}));let al=S.makeAligner();
A.equal(al(T,'Hello  there',16.1),null);const h=al(T,'Yes.',20.05);A.equal(h.track,1);A(Math.abs(h.off-6.05)<.06);
A.equal(al(T,'not in file',21),null);const h2=al(T,'yes',56);A(!h2);const h3=al(T,'Bye now',61);A(Math.abs(h3.off-36)<.1);console.log('align ok');}
{const P=S.parseCommunity('Patriot_Games_1992_amazon.skp','0:00:18.54\nNumbers on screen, without titles\n\n0:18:37.83 --> 0:19:19.79\nSex 2\n\n0:20:00 --> 0:20:01.5\nprofane word 1 (x)\n\n0:21:00.0 --> 0:21:05\nviolence 3 video\n\n0:22:00 --> 0:22:01\n//skip me\n\n{"amazon":0,"netflix":-4.5}\n\ndata:image/jpeg;base64,/9j/AAAA','netflix');
A.equal(P.segs.length,3);A.deepEqual(P.segs.map(x=>[x.a,x.c]),[['skip','sexual'],['mute','language'],['blank','violence']]);A.equal(P.segs[0].s,1113.33);A(P.timed);A.equal(P.shot,'data:image/jpeg;base64,/9j/AAAA');
const Q=S.parseCommunity('a.skp','0:00:18.54\nNumbers\n\n0:18:37.83 --> 0:19:19.79\nSex 2\n\n{"amazon":0}','hulu');A(!Q.timed);A.equal(Q.ref,18.54);A.equal(Q.refText,'Numbers');
const M=S.parseCommunity('x.mcf','WEBVTT MovieContentFilter 1.1.0\n\nNOTE\nTITLE Oz\nYEAR 2013\n\nNOTE\nSTART 00:00:04.020\nEND 01:24:00.100\n\n00:00:06.075 --> 00:00:10.500\nviolence=high\n\n00:06:14.000 --> 00:06:17.581\ngambling=medium # c\ndrugs=high=video\n\n00:07:00.000 --> 00:07:02.000\nlanguage=high=audio\ntedious=low\n','hulu');
A.deepEqual(M.segs.map(x=>[x.a,x.c]),[['skip','violence'],['skip','drugs'],['blank','drugs'],['mute','language']]);A.equal(M.ref,4.02);A.equal(M.title,'Oz (2013)');
A.throws(()=>S.parseCommunity('s.vtt','WEBVTT\n\n00:00.000 --> 00:01.000\nhi','hulu'));A.throws(()=>S.parseCommunity('s.skp','<html>','hulu'));
A.equal(S.clean({key:'hbomax:aa-1/bb-2',segs:[],url:'https://evil.com/'}).url,'');A.equal(S.clean({key:'constructor:aa',segs:[]}),null);
A.equal(S.parseSubs('WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:900000,LOCAL:00:00:00.000\n\n00:01.000 --> 00:02.000\nhi')[0].s,11);
const E=require('../sidestep/exchange.js');A.deepEqual(E.letters('The Matrix'),['T','M']);A.deepEqual(E.letters('10 Things'),['misc']);A.equal(E.norm('Ma Rainey’s Black Bottom'),E.norm("Ma Rainey's Black Bottom"));A.equal(E.norm('Amélie'),'amelie');console.log('community ok');}

{const h=x=>S.soundOf(x)?.c;A.equal(h('[gunfire continues]'),'violence');A.equal(h('(moaning)'),'sexual');A.equal(h('[moaning in pain]'),'violence');A.equal(h('[fans screaming]'),undefined);A.equal(h('He was screaming at me'),undefined);A.equal(h('[phone ringing]'),undefined);A.equal(h('[soft music]'),undefined);
const q=S.findSounds([{s:10,e:12,text:'[gunshot]'},{s:18,e:19,text:'[screaming]'},{s:60,e:61,text:'(moaning)'}],'blank');A.equal(q.length,2);A.deepEqual([q[0].s,q[0].e,q[0].word],[8,23,'gunshot, screaming']);A.equal(q[1].c,'sexual');
const k=S.unpack(S.toCode([S.clean({key:'hulu:abcdefgh',segs:[],seen:true})]))[0];A.equal(k.seen,true);console.log('hints ok');}
{const c=S.cleanTitle;A.equal(c('Watch War Room (2015) - Free Movies | Tubi','Tubi'),'War Room (2015)');A.equal(c('Watch Secondhand Lions (2003) Online for Free | Roku | Roku','Roku Channel'),'Secondhand Lions (2003)');A.equal(c("Watch Charles Dickens' A Christmas Carol for Free Online | Pluto TV",'Pluto TV'),"Charles Dickens' A Christmas Carol");A.equal(c('Watch Shayne Smith - Prison for Wizards on Angel','Angel'),'Shayne Smith - Prison for Wizards');A.equal(c('Born Free','Hulu'),'Born Free');A.equal(S.parseSubs('1\r\n00:01:11,905 --> 00:01:15,442\r\n(raindrops)\r\n\r\n2\r\n00:01:18,344 --> 00:01:21,381\r\nHi\r\n').length,2);A.equal(S.parseSubs('[Script Info]\nTitle: x\n[Events]\nDialogue: 0,0:00:01.50,0:00:03.00,Default,,0,0,0,,{\\i1}Oh, hi\\Nyou')[0].text,'Oh, hi you');A.equal(S.clean({key:'web:x.org/a/b',segs:[],url:'https://x.org/a'}).url,'https://x.org/a');A.equal(S.clean({key:'web:x.org/a',segs:[],url:'https://evil.org/a'}).url,'');
}
{const P=t=>S.parseList(t),g=t=>P(t).segs.map(x=>[x.s,x.e,x.c,x.a]);
A.deepEqual(g('This movie contains many curse words.\nSUGGESTIVE/INAPPROPRIATE DRESSING, BRA\n1:18 - 1:36 A Woman is seen dancing\nNO SHIRT\n2:01 - 2:12 A Male patient\nLANGUAGE\n1:08:24 - 08:43 says it'),[[78,96,'sexual','skip'],[121,132,'nudity','skip'],[4104,4123,'language','mute']]);
A.deepEqual(g('0:58:52–1:02:30\nNudity (Woman)\nHigh\n1:39:31–1:39:35\nSex (Implied)\nMild'),[[3532,3750,'nudity','skip'],[5971,5975,'sexual','skip']]);
A.deepEqual(g('* 0:21:45-0:21:51 - Nudity (Woman) (High)\n• Violence: 23 min in, 1:05:00 to 1:06:10, a man is stabbed'),[[1305,1311,'nudity','skip'],[3900,3970,'violence','skip']]);
A.deepEqual(g('1h 2m 3s - 1h 2m 30s fight scene\n45:10 Jump scare'),[[2708,2718,'scary','skip'],[3723,3750,'violence','skip']]);A.equal(P('45:10 x').single,1);A.equal(P('Rated 7:10, no').segs.length,1);A.equal(P('hello there 2015').segs.length,0);
const E=require('../sidestep/exchange.js');A.deepEqual(E.parseIndex('<a href="https://wheresthejump.com/subtitles/sinister-2-2015.srt">Sinister 2 (2015)</a>'),[{f:'sinister-2-2015.srt',t:'Sinister 2',y:2015}]);A.deepEqual(g('1:00 - 1:10, 2:00 - 2:20 kissing'),[[60,70,'sexual','skip'],[120,140,'sexual','skip']]);console.log('lists ok');
let n=0,k={};for(const x of require('/tmp/ref/jellyfin-plugin-contentfilter/jcf_database/raw/thetimestampdudes_clean.json')){n+=(x.plain_text.match(/\d+:\d\d(:\d\d)?\s*-\s*\d+:\d\d/g)||[]).length;for(const s of P(x.plain_text).segs)k[s.c]=(k[s.c]||0)+1}console.log('real-world layout check: ranges',n,'parsed',Object.values(k).reduce((a,b)=>a+b),k)}
{const A=require('assert'),S=globalThis.SS,m=S.buildMatcher(S.DEFAULTS),s=S.buildMatcher(S.DEFAULTS,undefined,1),w=(f,t)=>f(t).map(x=>x.word.toLowerCase().replace(/\s+/g,' '));
A.deepEqual(w(m,'my wildest toilet duck-infused fever dreams going to suck. nobody can be arsed. It looks god awful'),['duck-infused','suck','arsed','god awful']);
A.deepEqual(w(m,'mothering [ __ ] this dog [ __ ] the [\u00a0__\u00a0]'),['mothering [ __ ]','dog [ __ ]','[ __ ]']);
A.deepEqual(w(m,'A duck pond, rubber duck, duck under, ducks. The mother of all. sucked into a vacuum. Holy God. Holy, holy. succulent suction'),[]);
A.deepEqual(w(m,'But Jesus Christ on a bike'),[]);A.deepEqual(w(s,'But Jesus Christ on a bike'),['jesus christ']);
const c=(n,t)=>Array.from({length:n},(_,i)=>({s:i,e:i+1,text:t}));A.equal(S.countSwears(c(400,'Jesus Christ is Lord, hell is real, and God, damn, stupid')),0);A.equal(S.countSwears(c(1,'God damned them, by God. Damn')),0);A.equal(S.countSwears(c(1,'god damn it')),1);A.equal(S.countSwears(c(1,'what the [\u00a0__\u00a0]')),1);A.deepEqual(w(s,'hell'),[]);A.deepEqual(w(S.buildMatcher(S.DEFAULTS,undefined,5),'hell christ'),['hell','christ']);
const h=S.toMutes(S.findHits([{s:0,e:9,text:'',words:[{s:1,text:'the'},{s:2,text:' [ __ ]'},{s:2.24,text:' was'}]}],m),.12)[0];A(Math.abs(h.s-1.78)<.001&&Math.abs(h.e-2.46)<.001);console.log('misses ok');}
{const A=require('assert'),S=globalThis.SS,M=(n,o={})=>S.buildMatcher({...S.DEFAULTS,...o},undefined,n),w=(f,t)=>f(t).map(x=>x.word.toLowerCase());
const kid='Hi boys and girls welcome to Bible time. Today we learn how Jesus fed the people. Jesus said bring me the bread. Then Jesus prayed and thanked God. Jesus! They all shouted, he can do anything. Oh God, thank you for this food. My God, my God, you are so good. God [ __ ] the bread and the fish. Jesus Christ, the son of God, loves you and me. Please God help us to share. God damned nobody that day. Amen. Let us sing a praise song about heaven.';
for(const n of [0,1,2]){A.deepEqual(w(M(n),kid),['[ __ ]'],'kid '+n);A.deepEqual(w(M(n,{groups:{context:true}}),kid),['[ __ ]'],'kid ctx '+n);}
// one line at a time, in a video that isn't about faith
for(const t of ['Jesus loves me this I know','the name of Jesus Christ','when Jesus was a boy','I believe in Jesus','my God is an awesome God','Jesus\'s friends','you are so good. God bless you','he is a good God'])A.deepEqual(w(M(1),t),[],t);
for(const [t,x] of [['But Jesus Christ on a bike','jesus christ'],['Just enjoy the slop. Jesus Christ, mothering','jesus christ'],['Jesus, that was awful close','jesus'],['oh my god that is so cool','oh my god'],['Good God, no','good god'],['oh God no','oh god'],['I swear to God','swear to god'],['for Christ\'s sake','for christ\'s sake']])A.deepEqual(w(M(1),t),[x],t);
A.deepEqual(w(M(0),'Jesus, that was close'),[]);
// a long movie with a church scene: only that scene is spared
const fill='so we went down to the store and bought some milk and then drove home again '.repeat(40),movie=fill+'Oh my God, look at that car. '+fill+'Let us pray. Heavenly Lord, bless this church and forgive our sins. Oh God, hear our prayer. Amen. '+fill+'Oh my God, run!';
A.deepEqual(w(M(0),movie),['oh my god','oh my god']);
// a sweary rant stays sweary even with a few church words
const rant='what the [ __ ] is this church stuff. Jesus Christ, [ __ ] the Bible scene was dumb. oh my god the angel [ __ ] sucks. '.repeat(3);A.equal(w(M(9),rant).filter(x=>/god|christ/.test(x)).length,6);
// your own words always win
A(w(M(0,{custom:['jesus']}),kid).includes('jesus'));
// the listener follows the captions' reading
const cue=(s,t)=>({s,e:s+3,text:t}),hit=(s,x)=>({s,e:s+.4,word:x});
A.equal(S.earNames([hit(1,'Jesus'),hit(1,'shit')],[cue(0,'Jesus loves me')],[],1).length,1);A.equal(S.earNames([hit(1,'Jesus')],[cue(0,'what a day')],[],1).length,1);A.equal(S.earNames([hit(1,'Jesus')],[cue(0,'Jesus, what a day')],[hit(1,'Jesus')],1).length,1);
console.log('names ok');}
