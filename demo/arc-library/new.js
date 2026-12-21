(() => {
'use strict';
const $=id=>document.getElementById(id), video=$('reference'), seek=$('seek');
const mobile=matchMedia('(max-width:950px)'), transport=document.querySelector('.transport');
const pad=(n,k=2)=>String(n).padStart(k,'0');
function stamp(frame) {
 const t=Math.round(frame*100/30);
 return pad(Math.floor(t/6000))+':'+pad(Math.floor(t/100)%60)+'.'+pad(t%100);
}
function node(tag,cls,text) {
 const n=document.createElement(tag);
 n.className=cls; n.textContent=text; return n;
}
const {sources=[],shots=[]}=window.ARC_NEW||{};
const local=window.ARC?.local===true && ['127.0.0.1','localhost'].includes(location.hostname);
if(!shots.length) {
 const empty=$('empty'),hasLocal=local&&sources.some(s=>s.ref);
 empty.replaceChildren(node('div','kicker','ARC STUDY　/　REFERENCES'),
  node('h1','',!sources.length?'新增原片清单暂不可用':hasLocal?'原片待分段':'尚未获取原片'),
  node('p','',!sources.length?'未读取到来源信息，请稍后刷新。':'完成原片分段和去重后，新增技能会列在这里。'));
 for(const source of sources){
  const row=node('div','sheet','');
  const item=node('div','folio','');
  const title=source.title||source.youtube;
  item.append(node('b','',title),node('small','',local&&source.ref?'已获取，待分段':'尚未获取视频'));
  const link=node('a','','YouTube ↗');
  link.href='https://www.youtube.com/watch?v='+encodeURIComponent(source.youtube);
  link.target='_blank'; link.rel='noopener';
  row.append(node('span','mono',source.id),item,link);
  empty.append(row);
 }
 return;
}
const groups=new Map(sources.map(s=>[s.id,s])), catalog=new Map(shots.map(s=>[s.id,s]));
const library=new Map([...(window.ARC?.effects||[]),...(window.ARC?.extras||[])].map(s=>[s.id,s]));
const unique=shots.filter(s=>!s.duplicateOf), duplicates=shots.filter(s=>s.duplicateOf);
const byId=key=>catalog.get(key)||library.get(key);
function original(shot) {
 const seen=new Set();
 while(shot.duplicateOf && byId(shot.duplicateOf) && !seen.has(shot.id)){
  seen.add(shot.id); shot=byId(shot.duplicateOf);
 }
 return shot;
}
function renderMarks(shot,forceLinks=false){
 const container=$('marks'), source=groups.get(shot.id[0]);
 container.replaceChildren();
 container.hidden=!shot.stages?.length;
 if(container.hidden)return;
 container.append(node('span','subtle',!forceLinks&&local&&source.ref?'关键帧':'关键帧 · YouTube 按秒定位'));
 for(const [f,label] of shot.stages){
  const useVideo=!forceLinks&&local&&source.ref;
  const el=node(useVideo?'button':'a','mark','');
  el.append(node('span','mono','F'+pad(f,4)),document.createTextNode(label));
  if(useVideo) el.onclick=()=>{if(ref===source.ref){pause(); seekTo(f-shot.start)}};
  else{
   el.href='https://www.youtube.com/watch?v='+encodeURIComponent(source.youtube)+'&t='+Math.floor(f/30)+'s';
   el.target='_blank'; el.rel='noopener';
  }
  container.append(el);
 }
}
function describe(shot) {
 renderMarks(shot);
 const root=original(shot);
 $('status').textContent=shot.duplicateOf?'已归并':'新增参考';
 $('detail').textContent=shot.duplicateOf?'与 '+shot.duplicateOf+' 重复，保留原片时间点。':'UE 对比暂未开放。';
 const matches=$('matches');
 matches.replaceChildren();
 const related=[root,...duplicates.filter(s=>original(s)===root)].filter(s=>s!==shot);
 for(const s of related){
  const a=node('a','',(s===root?'查看首段 ':'同一特效 ')+s.id+' · '+s.title+' →');
  a.href=(catalog.has(s.id)?'':'index.html')+'#'+s.id;
  matches.append(a);
 }
 matches.hidden=!related.length;
}
const entries=$('entries');
let selected,rows=[],sourceId='',showDuplicates=false;
const inSource=s=>!sourceId||s.id[0]===sourceId;
function choose(list){
 // A source may contain only repeats, or only new material. Keep it selected.
 select(list.find(inSource)||shots.find(inSource));
}
function drawList(){
 const fresh=unique.filter(inSource),merged=duplicates.filter(inSource);
 rows=showDuplicates?merged:fresh;
 $('count').textContent=rows.length+' 段';
 $('scope').hidden=selected.id[0]!=='M';
 $('unique').textContent='新增参考 '+fresh.length;
 $('duplicates').textContent='已归并 '+merged.length;
 $('unique').disabled=!fresh.length;
 $('duplicates').disabled=!merged.length;
 $('unique').setAttribute('aria-pressed',String(!showDuplicates));
 $('duplicates').setAttribute('aria-pressed',String(showDuplicates));
 for(const b of $('sources').children){
  b.setAttribute('aria-pressed',String(b.value===sourceId));
  b.disabled=b.value!==''&&!shots.some(s=>s.id[0]===b.value);
 }
 const pos=rows.indexOf(selected);
 $('prev').disabled=pos<=0; $('next').disabled=pos>=rows.length-1;
 const oldScroll=entries.scrollTop;
 entries.replaceChildren();
 let active;
 for(const s of rows){
  const a=node('a','entry','');
  a.href='#'+s.id;
  const t=node('span','','');
  t.append(node('span','itemtitle',s.title),node('span','iteminfo',stamp(s.start)+' – '+stamp(s.end)));
  a.append(node('span','mono',s.id),t,node('span','subtle',s.duplicateOf?'→ '+s.duplicateOf:((s.end-s.start)/30).toFixed(2)+' 秒'));
  if(s===selected){active=a; a.setAttribute('aria-current','true')}
  a.onclick=e=>{
   if(e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
   e.preventDefault(); select(s);
  };
  entries.append(a);
 }
 if(!mobile.matches&&active){
  entries.scrollTop=oldScroll;
  const r=active.getBoundingClientRect(), p=entries.getBoundingClientRect();
  if(r.top<p.top)entries.scrollTop+=r.top-p.top-6;
  if(r.bottom>p.bottom)entries.scrollTop+=r.bottom-p.bottom+6;
 }
}
let ref=null,frame=0,last=0,loop=true,raf=0,preview=false;
function previewState(on){
 preview=on;
 $('play').textContent=on?'从头播放':'播放';
}
const localTime=f=>ref.offset+ref.rate*(selected.start+f)/30;
function display(f) {
 frame=Math.max(0,Math.min(last,f));
 seek.value=frame;
 seek.style.setProperty('--pct',100*frame/Math.max(1,last)+'%');
 $('clock').textContent=stamp(frame)+' / '+stamp(last+1);
 $('back').disabled=frame===0;
 $('forward').disabled=frame===last;
 $('precision').textContent='本地原片　F'+pad(selected.start+frame,4)+' · 30 fps';
}
function pause(){
 video.pause();
 cancelAnimationFrame(raf);
 $('play').textContent=preview?'从头播放':'播放';
}
function seekTo(f){
 if(preview)previewState(false);
 display(f);
 // Land just inside the requested frame, including at fractional frame boundaries.
 video.currentTime=localTime(frame+.04);
}
function finish(){
 if(loop){
  seekTo(0);
  if(video.paused)play(); else raf=requestAnimationFrame(tick);
 }else{
  pause(); seekTo(last);
 }
}
function tick(){
 if(video.paused || !ref)return;
 if(!video.seeking){
  const f=(video.currentTime-ref.offset)/ref.rate*30-selected.start;
  if(f>=last+.84){finish();return}
  const n=Math.floor(f+.001);
  if(n!==frame)display(n);
 }
 raf=requestAnimationFrame(tick);
}
async function play(){
 const shot=selected;
 try{
  await video.play();
 }catch(err){
  if(selected===shot && err.name!=='AbortError')fallback('无法播放本地原片。');
 }
}
function toggle(){
 if(transport.hidden)return;
 if(!video.paused){pause();return}
 if(preview||frame===last)seekTo(0);
 play();
}
video.onplay=()=>{
 cancelAnimationFrame(raf);
 $('play').textContent='暂停'; raf=requestAnimationFrame(tick);
};
video.onended=()=>{if(ref)finish()};
video.onpause=()=>{if(video.paused)$('play').textContent='播放'};
video.onclick=$('play').onclick=toggle;
seek.oninput=()=>{pause(); seekTo(Number(seek.value))};
$('back').onclick=()=>{pause();seekTo(frame-1)};
$('forward').onclick=()=>{pause();seekTo(frame+1)};
$('loop').onclick=()=>$('loop').setAttribute('aria-pressed',String(loop=!loop));
$('speed').onchange=()=>{video.playbackRate=Number($('speed').value)*ref.rate};
function fallback(reason) {
 pause(); ref=null;
 if(local&&selected)renderMarks(selected,true);
 video.hidden=transport.hidden=true;
 $('reason').textContent=reason;
 $('alt').hidden=false;
 // Keep loopback strictly offline. The source link opens only on explicit click.
 $('connect').hidden=local;
}
$('connect').onclick=()=>{
 const source=groups.get(selected.id[0]);
 const embed=document.createElement('iframe');
 embed.title=selected.title+' · YouTube 原片';
 embed.allow='autoplay; fullscreen';
 embed.src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(source.youtube)
   +'?playsinline=1&autoplay=1&start='+Math.floor(selected.start/30)+'&end='+Math.ceil(selected.end/30);
 $('online').replaceChildren(embed);
 $('online').hidden=false; $('alt').hidden=true;
 $('metadata').textContent+=' · 在线定位约到秒';
};
function openVideo(source,showPoster){
 pause();previewState(false);
 $('online').replaceChildren();
 $('online').hidden=video.hidden=transport.hidden=true;
 $('alt').hidden=false; $('connect').hidden=true;
 $('reason').textContent='正在定位原片…';
 $('credit').href=$('fallback').href='https://www.youtube.com/watch?v='+encodeURIComponent(source.youtube)+'&t='+Math.floor(selected.start/30)+'s';
 ref=local&&source.ref;
 last=selected.end-selected.start-1;
 seek.max=last;
 if(!ref){
  video.removeAttribute('src');video.load();
  fallback(local?'本机尚未收录这部原片。':'在线原片按秒定位。');
  if(source.embed===false){
   $('connect').hidden=true;
   $('reason').textContent='作者关闭了嵌入播放，可在 YouTube 直接打开本段。';
  }
  return;
 }
 const shot=selected;
 function ready(){
  if(shot!==selected||!ref||video.readyState<1)return;
  if(video.duration+1/30<localTime(last+1)){fallback('本地录像未覆盖完整片段。');return}
  $('speed').onchange();
  const poster=showPoster&&shot.id==='J01'&&shot.start<=218&&shot.end>218;
  seekTo(poster?218-shot.start:0);
  previewState(poster);
  video.hidden=transport.hidden=false;
  $('alt').hidden=true;
 }
 video.onerror=()=>{if(ref&&video.error)fallback('本地原片暂时无法读取。')};
 video.onloadedmetadata=ready;
 if(video.getAttribute('src')!==ref.url || video.error)video.src=ref.url;
 else ready();
}
function select(shot,fromHistory=false,showPoster=false) {
 if(!shot)return;
 const source=groups.get(shot.id[0]);
 selected=shot;
 showDuplicates=!!shot.duplicateOf;
 if(sourceId&&shot.id[0]!==sourceId)sourceId='';
 drawList();describe(shot);
 $('shotId').textContent=shot.id;
 $('title').textContent=shot.title;
 document.title=shot.id+' · '+shot.title+' · 新增原片';
 $('group').textContent='原片 '+source.id;
 $('sourceLabel').textContent=source.title;
 $('sourceLabel').title=source.title;
 $('sourceTime').textContent=stamp(shot.start)+' – '+stamp(shot.end);
 $('metadata').textContent='F'+pad(shot.start,4)+' – F'+pad(shot.end-1,4)+' · '+(shot.end-shot.start)+' 帧';
 if(location.hash!=='#'+shot.id)history[fromHistory?'replaceState':'pushState'](null,'','#'+shot.id);
 openVideo(source,showPoster);
 if(!fromHistory && mobile.matches)window.scrollTo(0,0);
}
function navigate(delta){select(rows[rows.indexOf(selected)+delta])}
function openHash(){select(catalog.get(location.hash.slice(1).toUpperCase())||unique[0]||duplicates[0],true,!location.hash)}
$('unique').onclick=()=>choose(unique);
$('duplicates').onclick=()=>choose(duplicates);
$('prev').onclick=()=>navigate(-1);
$('next').onclick=()=>navigate(1);
for(const id of ['',...groups.keys()]){
 const b=node('button','',id||'全部');
 if(id){
  const source=groups.get(id);
  b.prepend(node('span','','原片'));
  b.setAttribute('aria-label','原片 '+id);
  b.title='原片 '+id+' · '+(source.title||source.youtube);
 }
 b.value=id; b.onclick=()=>{sourceId=id; choose(showDuplicates?duplicates:unique)};
 $('sources').append(b);
}
$('summary').textContent=sources.length+' 部原片　·　'+shots.length+' 个片段　·　'+unique.length+' 段新增特效';
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
document.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input, select')||e.code==='Space'&&e.target.matches('button'))return;
 const action={ArrowUp:'prev',ArrowDown:'next',ArrowLeft:'back',ArrowRight:'forward',Space:'play',KeyL:'loop'}[e.code];
 if(!action || transport.hidden && !['prev','next'].includes(action))return;
 e.preventDefault(); $(action).click();
});
window.addEventListener('hashchange',openHash);
$('empty').hidden=true;
document.querySelector('main').hidden=false;
openHash();
})();
