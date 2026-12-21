(() => {
'use strict';
const $=id=>document.getElementById(id),stage=$('stage'),film=$('film');
const press=(el,v)=>el.setAttribute('aria-pressed',String(v)),pressed=press;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const pad=(n,k=2)=>String(n).padStart(k,'0'),fixed=v=>Number(v).toFixed(2);
function time(v){const f=Math.round(v*100);return pad(Math.floor(f/6000))+':'+pad(Math.floor(f/100)%60)+'.'+pad(f%100)}
const paths={
 backup:'M6 3h12a2 2 0 0 1 2 2v16H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm-2 15q0-2 2-2h14M8 8h8m-8 4h5',
 close:'M6 6l12 12M6 18L18 6',search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0zm-2 6 5 5',
 list:'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',copy:'M8 8h13v13H8zM4 16H3V3h13v1',
 up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',split:'M2 4h20v16H2zm10 0v16',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',shrink:'M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6',
 external:'M10 5H4v15h15v-6M14 3h7v7m0-7L10 14',film:'M3 3h18v18H3zm4 0v18m10-18v18M3 9h4m10 0h4M3 15h4m10 0h4M7 12h10',
 play:'M6 3l14 9-14 9z',pause:'M7 4h2v16H7zm8 0h2v16h-2z',back:'M5 4v16m14-16L8 12l11 8z',forward:'M19 4v16M5 4l11 8-11 8z',
 loop:'M19 7H7a4 4 0 0 0-4 4v2m2 4h12a4 4 0 0 0 4-4v-2M16 3l4 4-4 4M8 13l-4 4 4 4',
 mute:'M3 9h4l5-5v16l-5-5H3zm13 0 6 6m0-6-6 6',sound:'M3 9h4l5-5v16l-5-5H3zm13-1q4 4 0 8m3-11q7 7 0 14',
 edit:'M4 16 17 3l4 4L8 20l-5 1zm10-10 4 4M13 21h8',tick:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0zM8 12l3 3 6-6',
 tag:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0zM12 7v5l4 2',
 save:'M12 3v12l-5-5m5 5 5-5M4 15v6h16v-6',upload:'M12 15V3l-5 5m5-5 5 5M4 15v6h16v-6'
};
function svg(name){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'}
function icon(i,name){i.dataset.i=name;i.innerHTML=svg(name)}
function setIcon(id,name){icon($(id).querySelector('i'),name)}
document.querySelectorAll('i[data-i]').forEach(i=>icon(i,i.dataset.i));
let toastTimer;
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2600)}
function status(text){$('notice').textContent=text;$('notice').hidden=!text}
if(!window.ARC?.effects?.length){document.body.classList.remove('inbox');status('未加载到技能列表，请刷新页面。');return}
const {sources,effects:primary,extras=[]}=window.ARC;
const effects=primary.flatMap(e=>[e,...extras.filter(t=>t.parent===e.id)]);
const groups=new Map(sources.map(s=>[s.id,s])),catalog=new Map(effects.map(e=>[e.id,e]));
const schema='arc-study-review/1',reviews=new Map(),key=e=>schema+'/'+e.id+'/'+e.version;
let selected,source,visible=effects,local=true;
function valid(e,r){
 return !!e&&!!r&&r.version===e.version&&['pending','approved','revise'].includes(r.state)
  &&(!!e.video||r.state!=='approved')&&typeof r.note==='string'&&r.note.length<=4000
  &&typeof r.updated==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(r.updated)&&Date.parse(r.updated)<=Date.now()+300000&&!r.note.includes('\0');
}
function read(e){
 try{const r=JSON.parse(localStorage.getItem(key(e)));if(valid(e,r))reviews.set(e.id,r)}
 catch{local=false}
}
effects.forEach(read);

// Keep the published site's existing browser keys. Only the loopback build writes to disk.
const additions=window.ARC_NEW?.shots||[];
const merged=additions.filter(s=>s.duplicateOf).length;
if(additions.length)for(const stat of document.querySelectorAll('.refStats'))stat.textContent=(additions.length-merged)+' 段新增参考 · '+merged+' 段已归并';
const project=window.ARC.local===true && ['127.0.0.1','localhost'].includes(location.hostname);
const hasNotes=e=>!!reviews.get(e.id)?.note.trim()||state(e)==='revise';
const queued=e=>e.reviewReady===true&&!!e.video&&state(e)==='pending'&&!hasNotes(e);
let deskView='ready',syncTimer,revision=-1,saving=false,retry=false,unreachable=false;
const unsent=new Map(),conflicts=new Set(),baseline=new Map();
const conflictKey=e=>'arc-conflict/'+key(e);
function quarantine(e,r){
 conflicts.add(e.id);
 try{localStorage.setItem(conflictKey(e),JSON.stringify(r))}catch{local=false}
}
function record(e,r){
 reviews.set(e.id,r);
 try{localStorage.setItem(key(e),JSON.stringify(r))}catch{local=false}
}
function withReview(ids){
 const obj={schema,revision,reviews:{},extras:{}};
 for(const [id,r] of ids)obj[catalog.get(id).parent?'extras':'reviews'][id]=r;
 return obj;
}
function syncLabel(){
 if(!project)return local?'批注仅存于当前浏览器，可从审阅记录导出。':'当前浏览器无法保存，请导出备份。';
 if(conflicts.size)return '部分批注有其他版本，请先导出备份，再核对批注。';
 if(unreachable)return '项目连接中断，正在重试。'+(local?'批注已暂存浏览器。':'请导出备份。');
 if(revision<0)return '正在读取项目记录…';
 if(unsent.size)return '正在写入项目…';
 return '项目记录已同步 · 仅保存在本机';
}
function schedule(ms=300){
 if(!project)return;
 clearTimeout(syncTimer);syncTimer=setTimeout(sync,ms);
}
const same=(r,s)=>r&&s&&['version','note','state','updated'].every(k=>r[k]===s[k]);
async function sync(){
 if(!project)return;
 if(saving){retry=true;return}
 saving=true;
 const sent=new Map(revision<0?[]:[...unsent].filter(([id])=>!conflicts.has(id)));
 let changed=false;
 try{
  const body=sent.size?JSON.stringify(withReview(sent)):'';
  const res=await fetch('/api/reviews',sent.size?{method:'POST',keepalive:new Blob([body]).size<60000,headers:{'Content-Type':'application/json'},body}:{cache:'no-store'});
  if(!res.ok&&res.status!==409)throw Error();
  const data=await res.json();
  if(data.schema!==schema||!Number.isSafeInteger(data.revision))throw Error();
  const first=revision<0;
  revision=data.revision;unreachable=false;
  for(const e of effects){
   const id=e.id,r=reviews.get(id),s=(e.parent?data.extras:data.reviews)?.[id];
   if(!valid(e,s)){
    if(first&&valid(e,r))unsent.set(id,r);
    continue;
   }
   const before=baseline.get(id);
   baseline.set(id,s);
   if(first&&local)try{
    const draft=JSON.parse(localStorage.getItem(conflictKey(e)));
    if(valid(e,draft)&&!same(draft,s)){quarantine(e,draft);record(e,draft);changed=true;continue}
   }catch{}
   if(conflicts.has(id))continue;
   if(same(r,s)){unsent.delete(id);continue}
   if(unsent.has(id)){
    if(!same(s,sent.get(id))&&(!same(before,s)||Date.parse(s.updated)>=Date.parse(r.updated)))quarantine(e,r);
    continue;
   }
   if(r&&Date.parse(r.updated)>Date.parse(s.updated)){unsent.set(id,r);continue}
   if(r&&r.updated===s.updated){conflicts.add(id);continue}
   record(e,s);changed=true;
  }
 }catch{unreachable=true}
 finally{
  saving=false;
  if(changed)renderList(false);
  updateReview(changed&&document.activeElement!==$('note'));
  if(unreachable)schedule(6000);
  else if(retry||[...unsent.keys()].some(id=>!conflicts.has(id)))schedule(100);
  retry=false;
 }
}
function desktop(){
 if(!document.body.classList.contains('inbox'))return;
 const counts={ready:effects.filter(queued),notes:effects.filter(hasNotes),approved:effects.filter(e=>state(e)==='approved')};
 const list=counts[deskView].sort((a,b)=>(reviews.get(b.id)?.updated||'').localeCompare(reviews.get(a.id)?.updated||''));
 $('syncState').textContent=syncLabel();
 $('coverage').textContent='已有 UE 版本　·　'+(project?sources.filter(s=>s.ref).length+' / '+sources.length+' 部本地参考':sources.length+' 部参考')+'　·　'+primary.length+' 个分段　·　'+extras.length+' 个加拍与近景';
 $('libraryCount').textContent=effects.length;
 for(const b of document.querySelectorAll('[data-view]')){
  press(b,b.dataset.view===deskView);
  b.querySelector('span').textContent=counts[b.dataset.view].length;
 }
 const host=$('deskContent');host.replaceChildren();
 if(!list.length){
  const card=el('div','paper');
  const art='<svg viewBox="0 0 104 80" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path opacity=".25" d="M22 57 42 20H10L1 39ZM82 57 62 20H94l9 19ZM12 39h16m48 0h16"/><path d="M52 4 29 39l23 35 23-35L52 4Z"/><path opacity=".6" d="m52 16-15 23 15 23 15-23-15-23ZM23 39h58"/><path fill="currentColor" d="m52 29 6 10-6 10-6-10Z"/></svg>';
  card.innerHTML=art;
  const words={ready:['暂时没有需要你审阅的版本','通过内部检查的新版会出现在这里。'],notes:['还没有批注','片段的时间点、意见和修改标记会保存在这里。'],approved:['还没有定稿','只有你确认的版本会显示绿勾。']}[deskView];
  card.append(el('b','',words[0]),el('p','',words[1]));
  if(deskView==='ready'&&counts.notes.length){
   const b=el('button','','查看我的批注　'+counts.notes.length);
   b.onclick=()=>{deskView='notes';desktop()};card.append(b);
  }
  host.append(card);
 }
 for(const e of list){
  const row=el('button','sheet'),info=el('span','folio'),r=reviews.get(e.id);
  info.append(el('b','',e.title),el('small','monoVersion',e.version));
  if(r?.note)info.append(el('p','',r.note));
  row.append(el('span','mono',e.id),info);
  if(r)row.append(el('time','',new Date(r.updated).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})));
  row.append(el('span',state(e),state(e)==='approved'?'✓ 已定稿':state(e)==='revise'?'待修改':hasNotes(e)?'已批注':'待审阅'));
  row.onclick=()=>{choose(deskView);visit(e)};host.append(row);
 }
}
function choose(f){$('filter').value=f;$('search').value='';$('group').value='';renderList()}
function home(){
 document.body.classList.remove('libraryOnly');document.querySelector('article').hidden=false;
 pause();browse(false);
 selected=null;source=null;ready=false;clearTimeout(loadTimer);
 if(yt){const old=yt;yt=null;old.destroy()}
 film.removeAttribute('src');film.removeAttribute('poster');film.load();
 document.title='Arc Study · 技能审片台';
 document.body.classList.add('inbox');stats();window.scrollTo(0,0);
}
$('home').onclick=()=>{if(!document.body.classList.contains('inbox'))history.pushState(null,'',location.pathname+location.search);deskView='ready';home()};
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{deskView=b.dataset.view;desktop()};
$('libraryBtn').onclick=()=>{
 choose('all');
 document.body.classList.remove('inbox');document.body.classList.add('libraryOnly');
 document.querySelector('article').hidden=true;
 $('search').focus();
};
$('dataBtn').onclick=()=>$('backup').click();
const noteText=()=>effects.filter(e=>hasNotes(e)||state(e)==='approved').map(e=>e.id+' · '+e.title+' ['+e.version+'] '+({revise:'待修改',approved:'已定稿',pending:'已批注'})[state(e)]+'\n'+reviews.get(e.id).note).join('\n\n');
$('copyText').onclick=async()=>{
 const t=noteText();if(!t){$('result').textContent='暂无批注。';return}
 try{await navigator.clipboard.writeText(t);$('result').textContent='已复制批注和对应版本。'}catch{window.prompt('复制批注',t)}
};
if(navigator.share){$('shareText').hidden=false;$('shareText').onclick=()=>{const text=noteText();if(text)navigator.share({title:'Arc Study',text}).catch(()=>{})}};
if(project){
 $('dataHelp').textContent='本机自动保存每次修改。绿勾只属于你确认的版本。导入会合并同一编号和版本中时间更新的记录。';
 window.addEventListener('focus',()=>schedule(10));
 window.addEventListener('pagehide',()=>{if(unsent.size)sync()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&unsent.size)sync()});
}
function persist(e,r){
 record(e,r);
 if(project){
  if(conflicts.delete(e.id))try{localStorage.removeItem(conflictKey(e))}catch{}
  unsent.set(e.id,r);schedule()
 }
}

function state(e){return reviews.get(e.id)?.state||'pending'}
function stats(){
 desktop();
 const a=effects.filter(e=>state(e)==='approved').length,b=effects.filter(e=>state(e)==='revise').length;
 $('bar').style.width=100*a/effects.length+'%';
 $('meter').textContent='已定稿 '+a+' / '+effects.length;
 $('stat').textContent=primary.length+' 段原片 · '+extras.length+' 段加拍与近景 · '+a+' 段已定稿 · '+b+' 段待修改 · '+reviews.size+' 条记录';
}
function updateReview(loadNote=false){
 if(!selected){stats();return}
 const r=reviews.get(selected.id),s=state(selected),ok=s==='approved',redo=s==='revise';
 $('approve').disabled=!selected.video;
 press($('approve'),ok);press($('revise'),redo);
 $('approve').querySelector('span').textContent=ok?'取消定稿':'确认定稿';
 $('state').className=s;
 $('state').textContent=ok?'已定稿':redo?'待修改':selected.video?'未定稿':'待制作';
 if(loadNote)$('note').value=r?.note||'';
 $('saved').textContent=project?syncLabel():local?(r?'已保存到本机':'仅保存在本机'):'无法保存到本机，请导出';
 stats();
}
function save(s){
 const changed=state(selected)!==s;
 persist(selected,{version:selected.version,state:s,note:$('note').value,updated:new Date().toISOString()});
 updateReview();
 if(changed||['notes','ready'].includes($('filter').value))renderList(false);
}
$('approve').onclick=()=>{if(selected.video)save(state(selected)==='approved'?'pending':'approved')};
$('revise').onclick=()=>save(state(selected)==='revise'?'pending':'revise');
$('note').oninput=()=>save(state(selected));
$('stamp').onclick=()=>{
 const n=$('note'),mark='['+fixed(frame/fps)+'s · F'+pad(frame,3)+'] ';
 if(n.value.length+mark.length>n.maxLength)return;
 n.setRangeText(mark,n.selectionStart,n.selectionEnd,'end');n.focus();n.oninput();
};
$('backup').onclick=()=>{pause();$('result').textContent='';stats();$('records').showModal()};
$('close').onclick=()=>$('records').close();
$('export').onclick=()=>{
 const pick=items=>Object.fromEntries(items.filter(e=>reviews.has(e.id)).map(e=>[e.id,reviews.get(e.id)]));
 const payload=JSON.stringify({schema,reviews:pick(primary),extras:pick(extras)},null,2);
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
 a.download='arc-reviews-'+new Date().toISOString().slice(0,10)+'.json';
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
};
$('import').onclick=()=>$('json').click();
$('json').onchange=async ev=>{
 const file=ev.target.files[0];ev.target.value='';if(!file)return;
 try{
  if(file.size>8000000)throw Error();
  const data=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
  if(!data||data.schema!==schema||!data.reviews||typeof data.reviews!=='object'||Array.isArray(data.reviews))throw Error();
  if(data.extras!=null&&(typeof data.extras!=='object'||Array.isArray(data.extras)))throw Error();
  const entries=[...Object.entries(data.reviews).filter(([id])=>!catalog.get(id)?.parent),...Object.entries(data.extras||{}).filter(([id])=>catalog.get(id)?.parent)];
  let n=0;
  for(const [id,r] of entries){
   const e=catalog.get(id),prev=reviews.get(id);
   if(valid(e,r)&&(!prev||Date.parse(r.updated)>Date.parse(prev.updated))){
    const {version,state,note,updated}=r;
    persist(e,{version,state,note,updated});n++;
   }
  }
  $('result').textContent='已导入 '+n+' 条，跳过 '+(entries.length-n)+' 条。'+(local?'':' 本机无法保存，请导出备份。');
  updateReview(true);renderList(false);
 }catch{$('result').textContent='文件格式不正确，请使用审片室导出的 JSON。'}
};
window.addEventListener('storage',ev=>{
 if(!ev.key?.startsWith(schema+'/'))return;
 const e=effects.find(v=>key(v)===ev.key);if(!e)return;
 if(project){schedule(50);return}read(e);renderList(false);updateReview(e===selected&&document.activeElement!==$('note'));
});
function el(tag,cls,text=''){const node=document.createElement(tag);node.className=cls;node.textContent=text;return node}
const items=new Map();
function makeItem(e){
 const b=el('button','entry'),still=el('span','still'),label=el('span',''),mark=el('i','');
 const dur=Math.max(.01,e.end-e.start);
 const info=e.id+'  ·  '+dur.toFixed(2)+' s';
 b.title=e.title;b.onclick=()=>visit(e);
 const placeholder=e.parent?el('strong','takeBadge',e.label):el('i','');
 if(!e.parent)icon(placeholder,'film');
 still.append(placeholder);
 if(e.parent)b.classList.add('takeEntry');
 if(e.thumb){
  const img=new Image();img.loading='lazy';img.decoding='async';img.alt='';img.onerror=()=>img.remove();
  img.src=e.thumb;still.append(img);
 }
 label.append(el('span','itemtitle',e.title),el('span','iteminfo mono',info));
 b.append(still,label,mark);items.set(e.id,b);return b;
}
function center(){
 const p=$('entries'),b=items.get(selected?.id);
 if(!b?.isConnected||p.clientHeight===0)return;
 const y=b.getBoundingClientRect().top-p.getBoundingClientRect().top;
 if(y<0||y+b.offsetHeight>p.clientHeight)p.scrollTop+=y-(p.clientHeight-b.offsetHeight)/2;
}
function renderList(reset=true){
 const q=$('search').value.toLowerCase().trim().split(/\s+/),g=$('group').value,f=$('filter').value;
 const h=document.createDocumentFragment();let prev;
 visible=effects.filter(e=>{
  const s=groups.get(e.group);
  return (!g||e.group===g)&&(f==='all'||(f==='ready'?queued(e):f==='notes'?hasNotes(e):f==='extra'?!!e.parent:f==='main'?!e.parent:f===state(e)))&&
   q.every(k=>[e.title,e.note,reviews.get(e.id)?.note,e.id,e.version,s.title,s.author,s.video,e.parent?'加拍':''].join(' ').toLowerCase().includes(k));
 });
 for(const e of visible){
  if(e.group!==prev){
   const s=groups.get(e.group),head=el('div','headline',s.title);
   head.title=s.title+' · '+s.author;head.prepend(el('strong','',s.id));h.append(head);prev=e.group;
  }
  const b=items.get(e.id)||makeItem(e),mark=b.lastElementChild;
  if(e===selected)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');
  const s=state(e);
  mark.className=s;
  if(s==='approved'||s==='revise'||!e.video){
   icon(mark,s==='approved'?'tick':s==='revise'?'edit':'tag');
   mark.setAttribute('aria-label',s==='approved'?'已定稿':s==='revise'?'待修改':'待制作');
  }else{mark.textContent='';mark.removeAttribute('aria-label')}
  h.append(b);
 }
 const panel=$('entries'),scroll=panel.scrollTop;
 panel.replaceChildren(h);panel.scrollTop=reset?0:scroll;
 $('empty').hidden=!!visible.length;
 $('count').textContent=visible.length+' / '+effects.length;
 for(const b of $('sources').children)press(b,b.value===g);
 $('prev').disabled=$('next').disabled=!visible.length||visible.length===1&&visible[0]===selected;
}
for(const s of [{id:'',title:'全部原片'},...sources]){
 const b=el('button','',s.id||'全部');b.value=s.id;b.title=s.title;
 b.onclick=()=>{$('group').value=s.id;renderList()};
 $('sources').append(b);
 $('group').add(new Option(s.id?s.id+' · '+s.title:s.title,s.id));
}
$('group').onchange=$('filter').onchange=$('search').oninput=()=>renderList();
$('reset').onclick=()=>{$('group').value='';$('filter').value='all';$('search').value='';renderList()};
function browse(on){
 document.body.classList.toggle('browsing',on);
 document.querySelector('article').inert=on;document.querySelector('.mast').inert=on;
 if(on){pause();center();$('closeLibrary').focus()}
}
$('openLibrary').onclick=()=>browse(true);$('closeLibrary').onclick=()=>document.body.classList.contains('libraryOnly')?home():browse(false);
matchMedia('(max-width:950px)').addEventListener('change',()=>browse(false));
function step(dir){
 const n=visible.length;if(!n)return;
 let i=visible.indexOf(selected);
 if(i<0){
  let j=visible.findIndex(e=>effects.indexOf(e)>effects.indexOf(selected));
  if(j<0)j=n;i=dir>0?j-1:j;
 }
 visit(visible[(i+n+dir)%n]);
}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(location.href);toast('本段链接已复制')}
 catch{window.prompt('复制本段链接',location.href)}
};


// The source clock comes from the official player. The UE file remains frame-addressable.
let yt=null,ready=false,unavailable=false,buffering=false,awaitPlay=0,alignFirst=false,ytStarted=false,clipFailed=false,clipHold=false;
let fps=30,frames=1,frame=0,dur=1,srcDur=1,speed=1,playing=false,loop=true,driftWait=0,ignorePauses=0;
const hasUE=()=>!!selected?.video&&stage.dataset.mode!=='target'&&!clipFailed;
const hasYT=()=>stage.dataset.mode!=='solo'&&!unavailable;
const sourceSec=f=>selected.start+f/fps*srcDur/dur;
const ytNow=()=>ready?Number(yt.getCurrentTime())||0:0;
const atSource=t=>clamp((t-selected.start)*dur/srcDur,0,dur);
const requested=()=>hasYT()&&ready;
function clock(f){
  frame=clamp(Math.round(f),0,frames-1);
  $('seek').value=frame;
  $('seek').style.setProperty('--pct',100*frame/Math.max(1,frames-1)+'%');
  $('clock').textContent=fixed(frame/fps)+' / '+fixed(dur)+' s';
  $('sourceTime').textContent=time(sourceSec(frame))+' – '+time(selected.end);
  $('curFrame').textContent=selected.video?'F '+pad(frame,3)+' / '+pad(frames-1,3):'';
}
function seekUE(f){
  if(!hasUE())return;
  const v=f/fps;
  if(Math.abs(film.currentTime-v)>.002)film.currentTime=v;
}
function seekYT(f){
  if(!requested())return;
  ignorePauses=performance.now()+500;
  yt.seekTo(sourceSec(f),true);
}
function uiPlaying(on){
  playing=on;setIcon('play',on?'pause':'play');
  const label=on?'暂停':'播放';
  $('play').querySelector('span').textContent=label;
  $('play').setAttribute('aria-label',label);
}
function pause(){
  uiPlaying(false);awaitPlay=0;ytStarted=false;clipHold=false;
  film.pause();
  if(ready){ignorePauses=performance.now()+250;yt.pauseVideo()}
}
function seekFrame(n){
  if(playing)pause();
  clock(n);seekUE(frame);seekYT(frame);
}
function rollUE(){
  if(!hasUE())return;
  film.playbackRate=speed;
  const id=selected.id;
  film.play().catch(err=>{
    if(err.name==='NotAllowedError'&&playing&&id===selected?.id){
      pause();status('请先静音，或点一次右侧画面播放。')
    }
  });
}
function rate(){
  speed=+$('speed').value;film.playbackRate=speed;
  if(requested()){
    const options=yt.getAvailablePlaybackRates();
    if(!options.includes(speed)&&options.length>0){
      if(hasUE()){status('原片不支持该速度，已切到 UE。');mode('solo');return}
      speed=1;$('speed').value='1';status('原片只支持常速。');
    }
    yt.setPlaybackRate(speed);
  }
}
function play(){
  if(frame>=frames-1)seekFrame(0);
  if(!hasUE()&&!requested()){status('请用原片链接观看目标片段。');return}
  status('');rate();uiPlaying(true);
  if(requested()){
    buffering=false;awaitPlay=performance.now();ytStarted=false;clipHold=false;
    ignorePauses=performance.now()+600;
    yt.mute();
    const st=yt.getPlayerState();
    alignFirst=(st===-1||st===5);
    if(alignFirst){
      yt.playVideo();
    }else{
      if(Math.abs(ytNow()-sourceSec(frame))>.045||frame===0)seekYT(frame);
      yt.playVideo();
    }
    if(hasUE())film.preload='auto';
  }else rollUE();
}
function toggle(){if(playing)pause();else play()}
function end(){
  if(!playing)return;
  if(!loop){seekFrame(frames-1);return}
  clock(0);seekUE(0);
  if(requested()){film.pause();play()}else rollUE()
}
function tick(){
  requestAnimationFrame(tick);
  if(!playing)return;
  if(!requested()){
    if(hasUE()){
      if(film.ended)return end();
      const f=Math.floor(film.currentTime*fps+.0001);if(f!==frame)clock(f);
    }
    return;
  }
  const now=performance.now(),state=yt.getPlayerState(),t=ytNow();
  if(clipHold)return;
  if(!awaitPlay&&(state===0||t>=selected.end-.006))return end();
  if(state!==1||t<selected.start-.08||t>selected.end+.13){
    if(!awaitPlay)awaitPlay=now;
    if(awaitPlay&&now-awaitPlay>6400){
      pause();
      if(hasUE()){mode('solo');play();status('原片未响应，先播放 UE。点「对照」重试。')}
      else status('点击原片画面播放，或打开 YouTube 链接。')
    }
    return;
  }
  
  if(t>=selected.end-.006)return;
  const target=atSource(t);
  if(hasUE()){
    if(!ytStarted||buffering){
      seekUE(target*fps);rollUE();driftWait=now+400
    }else if(!film.seeking&&now>driftWait&&!film.ended){
      const drift=target-film.currentTime;
      if(Math.abs(drift)>(yt.local?.076:.21)){seekUE(target*fps);driftWait=now+460}
      else{
        const adjusted=clamp(speed*dur/srcDur*(1+clamp(drift*.7,-.09,.09)),.1,4);
        if(Math.abs(film.playbackRate-adjusted)>.018)film.playbackRate=adjusted;
      }
    }
  }
  ytStarted=true;awaitPlay=0;buffering=false;
  const f=Math.floor(target*fps);if(f!==frame)clock(f)
}
function ytEvent(ev){
  if(!selected||!requested()||ev.target!==yt)return;
  const s=ev.data;
  if(s===5&&playing&&awaitPlay)yt.playVideo();
  if(s===1){
    if(playing&&awaitPlay&&!ytStarted&&alignFirst){alignFirst=false;if(Math.abs(ytNow()-sourceSec(frame))>.08)seekYT(frame)}
    if(playing&&awaitPlay&&speed!==1&&yt.getPlaybackRate?.()!==speed)yt.setPlaybackRate(speed);
    if(!playing&&performance.now()<ignorePauses){yt.pauseVideo();return}
    if(!playing){
      if(ytNow()<selected.start-.1||ytNow()>=selected.end)seekYT(0);
      uiPlaying(true);ytStarted=false;awaitPlay=performance.now()
    }
  }
  if(s===2&&playing&&!clipHold&&!awaitPlay&&performance.now()>ignorePauses)pause();
  if(s===3&&playing){
    film.pause();buffering=true;awaitPlay=performance.now();
  }
  if(s===0&&!clipHold&&playing)end();
}
function readyState(){
  $('sourceStatus').textContent=stage.dataset.mode==='solo'?'UE · '+fps+' fps':unavailable?'原片外链':!ready?'连接原片…':hasUE()?'双屏联动':'查看原片';
  $('play').disabled=$('seek').disabled=$('speed').disabled=$('back').disabled=$('forward').disabled=$('loop').disabled=!hasUE()&&!requested();
  $('audio').disabled=!hasUE();
}
function unavailableYT(){
  unavailable=true;ready=false;ytStarted=false;awaitPlay=0;
  $('alt').hidden=false;$('ytInfo').textContent='原片暂时无法嵌入播放';
  $('iframe').hidden=true;readyState();
  if(playing){if(hasUE()){seekUE(frame);rollUE()}else pause()}
}
function mountYT(){
  if(!source||source.ref||project)return;
  if(!window.YT?.Player||yt)return;
  armYT();
  $('iframe').hidden=false;
  const initialVideo=source.video;
  const options={width:'100%',height:'100%',videoId:source.video,
    playerVars:{playsinline:1,autoplay:0,controls:1,rel:0,start:Math.floor(selected.start)},
    events:{
      onReady:ev=>{
        if(ev.target!==yt)return;
        clearTimeout(loadTimer);
        const soloPlaying=playing&&hasUE();
        if(soloPlaying&&stage.dataset.mode==='both')mode('solo');
        ready=true;unavailable=false;yt.mute();$('alt').hidden=true;
        if(initialVideo!==source.video)cue();readyState();
      },
      onStateChange:ytEvent,
      onError:ev=>{if(ev.target===yt)unavailableYT()},
      onAutoplayBlocked:()=>status('请点击原片中的播放键进行联动。')
    }};
  if(location.protocol!=='file:')options.playerVars.origin=location.origin;
  yt=new YT.Player('iframe',options);
}
function cue(){
  if(!ready)return;
  ignorePauses=performance.now()+350;
  yt.cueVideoById({videoId:source.video,startSeconds:sourceSec(frame)});
}
function mode(m){
  if(m==='solo'&&!selected.video)return;
  status('');
  const stay=playing&&m==='solo'&&hasUE()&&!ready;
  if(!stay)pause();
  stage.dataset.mode=m;
  for(const k of ['target','solo','both'])pressed($(k),k===m);
  if(!stay){seekUE(frame);if(ready&&m!=='solo')seekYT(frame)}
  if(m!=='solo'&&unavailable)retryYT();
  readyState()
}




let loadTimer=0;
function armYT(){
 clearTimeout(loadTimer);
 loadTimer=setTimeout(()=>{if(!ready)unavailableYT()},8600);
}

function mountLocal(){
 const node=$('reference'),cfg=source.ref,rate=cfg.rate||1,offset=cfg.offset||0;
 $('iframe').hidden=true;node.hidden=false;node.muted=true;node.onclick=toggle;
 const adapter={
  local:true,
  getCurrentTime:()=>(node.currentTime-offset)/rate,
  getPlayerState:()=>node.ended?0:node.paused?2:node.seeking||node.readyState<2?3:1,
  seekTo:t=>{node.currentTime=Math.max(0,t*rate+offset+.001)},
  setPlaybackRate:v=>{node.playbackRate=v*rate},getAvailablePlaybackRates:()=>[.25,.5,1],
  mute:()=>{node.muted=true},pauseVideo:()=>node.pause(),
  playVideo:()=>{node.play().catch(err=>{if(err.name!=='AbortError'&&yt===adapter&&playing){pause();status('本地原片未能播放，请重试。')}})},
  destroy:()=>{node.onloadedmetadata=node.onerror=node.onclick=node.onwaiting=null;node.pause();node.removeAttribute('src');node.load();node.hidden=true}
 };
 yt=adapter;
 node.onloadedmetadata=()=>{
  if(yt!==adapter)return;
  clearTimeout(loadTimer);ready=true;unavailable=false;$('alt').hidden=true;
  if(playing){pause()}
  adapter.seekTo(sourceSec(frame));readyState()
 };
 node.onwaiting=()=>{if(yt===adapter&&playing&&requested()&&ytStarted&&!clipHold&&!node.seeking){film.pause();buffering=true}};
 node.onerror=()=>{if(yt===adapter){clearTimeout(loadTimer);unavailableYT()}};
 node.src=cfg.url;node.load();armYT();
}


function retryYT(){
 clearTimeout(loadTimer);
 ready=false;unavailable=false;awaitPlay=0;ytStarted=false;buffering=false;
 $('alt').hidden=false;$('ytInfo').textContent='正在连接原片播放器…';
 const old=yt;yt=null;
 if(old)old.destroy();
 if(!$('iframe')){const host=document.createElement('div');host.id='iframe';$('alt').before(host)}
 if(source.ref){mountLocal();readyState();return}
 if(project){unavailableYT();return}
 if(window.YT?.Player)mountYT();
 else{
  const js=document.createElement('script');js.src='https://www.youtube.com/iframe_api';js.onerror=()=>{if(!ready)unavailableYT()};
  document.head.append(js);armYT();
 }
 readyState();
}
function loadFilm(){
 const e=selected;
 clipFailed=false;
 film.removeAttribute('src');film.removeAttribute('poster');
 if(e.thumb)film.poster=e.thumb;
 if(e.video){film.src=e.video;film.preload='metadata';$('movieLink').href=e.video}
 film.load();
 $('movieLink').hidden=!e.video;
 $('noFilm').hidden=!!e.video;$('retry').hidden=!e.video;
 $('filmInfo').textContent='等待 UE 版本';
 $('filmHelp').textContent='可先查看目标片段并记录建议';
 $('solo').disabled=!e.video;
}
function showTakes(e){
 const key=e.parent||e.id,bar=$('takes');
 const takes=extras.filter(t=>t.parent===key);
 bar.replaceChildren();bar.hidden=!takes.length;
 if(!takes.length)return;
 const root=catalog.get(key),pair=takes.find(t=>t.pair);
 for(const t of [root,...takes]){
  const button=el('button','',t.label||(pair?'初版':'同屏'));
  press(button,e===t);button.title=t.title;button.onclick=()=>visit(t);
  bar.append(button);
 }
 if(pair){
  const a=el('a','','左旧右新 ↗');
  a.href=pair.pair;a.target='_blank';a.rel='noopener';
  bar.append(a);
 }
}
function visit(e,fromHistory=false){
 document.body.classList.remove('inbox','libraryOnly');document.querySelector('article').hidden=false;
 browse(false);
 if(e===selected)return;
 pause();status('');
 selected=e;source=groups.get(e.group);srcDur=e.end-e.start;
 fps=Number(e.fps)||30;
 frames=Math.max(1,Number(e.frames)||Math.round(srcDur*fps));dur=frames/fps;
 $('seek').max=frames-1;
 $('focusFrame').title='跳至 F'+pad(e.peak,3)+' · K';
 $('seek').style.setProperty('--hot',(100*e.peak/Math.max(1,e.frames-1))+'%');
 const link='https://www.youtube.com/watch?v='+encodeURIComponent(source.video)+'&t='+Math.floor(e.start)+'s';
 $('sourceLink').href=$('ytLink').href=$('credit').href=link;
 $('sourceLabel').textContent=e.group+(source.ref?' · 本地参考':' · YouTube');
 if(source.ref)$('sourceLink').href=source.ref.url+'#t='+(source.ref.offset+source.ref.rate*e.start).toFixed(3)+','+(source.ref.offset+source.ref.rate*e.end).toFixed(3);
 $('precision').textContent=source.ref?'本地双片 · 逐帧定位':'UE 逐帧 · 原片近似定位';
 $('timing').textContent=source.ref?'本地参考录屏 · 片段时间已校准':'原片由 YouTube 提供，定位可能有偏差';
 $('sourceLink').title=source.title;
 $('credit').textContent=[e.group,source.title,source.author].filter(Boolean).join('  ·  ');
 $('shotId').textContent=e.id;$('title').textContent=e.title;
 $('version').textContent=e.version||'—';showTakes(e);
 $('brief').textContent=source.ref&&e.note?.includes('估算值')?'':e.note||'';$('brief').hidden=!$('brief').textContent;
 $('compare').hidden=!e.compare;if(e.compare)$('compare').href=e.compare;
 document.title=e.id+' · '+e.title+' — Arc Study';
 if(location.hash!=='#'+e.id){
  try{history[fromHistory?'replaceState':'pushState'](null,'','#'+e.id)}
  catch{location.hash=e.id}
 }
 clock(0);loadFilm();
 if(!e.video&&stage.dataset.mode==='solo')mode('both');
 if(!yt||source.ref||yt.local||unavailable)retryYT();else if(ready)cue();
 readyState();renderList(false);center();updateReview(true);
 if(matchMedia('(max-width:950px)').matches&&!stage.classList.contains('wide')&&!document.fullscreenElement)window.scrollTo(0,0);
}
film.addEventListener('error',()=>{
 if(!film.error||!selected?.video)return;
 clipFailed=true;clipHold=false;
 $('noFilm').hidden=false;
 $('filmInfo').textContent='UE 视频加载失败';$('filmHelp').textContent='请重试，或使用上方独立视频链接';
 $('retry').hidden=false;
 if(playing&&!requested())pause();
 readyState();
});
film.addEventListener('waiting',()=>{
 if(!playing||!hasUE()||!requested()||awaitPlay||!ytStarted||film.seeking||film.ended||frame>=frames-3)return;
 clipHold=true;yt.pauseVideo();
});
film.addEventListener('canplay',()=>{
 if(clipHold&&playing&&requested()&&hasUE()){
  clipHold=false;awaitPlay=performance.now();ignorePauses=performance.now()+680;yt.playVideo();
 }
});
film.addEventListener('loadedmetadata',()=>{if(selected&&!playing)seekUE(frame)});
film.addEventListener('ended',()=>{if(playing&&hasUE()&&!requested())end()});
$('retry').onclick=()=>{pause();loadFilm();readyState()};
$('seek').oninput=ev=>seekFrame(+ev.target.value);
$('focusFrame').onclick=()=>seekFrame(selected.peak);
$('back').onclick=()=>seekFrame(frame-1);$('forward').onclick=()=>seekFrame(frame+1);
$('play').onclick=film.onclick=toggle;
$('speed').onchange=rate;
$('loop').onclick=()=>pressed($('loop'),loop=!loop);
$('audio').onclick=()=>{
 film.muted=!film.muted;pressed($('audio'),!film.muted);setIcon('audio',film.muted?'mute':'sound');
 $('audio').setAttribute('aria-label',film.muted?'开启 UE 声音':'关闭 UE 声音');
};
for(const k of ['target','solo','both'])$(k).onclick=()=>mode(k);
function fakeFull(on){
 stage.classList.toggle('wide',on);document.body.classList.toggle('immersive',on);setIcon('expand',on?'shrink':'expand')
}
async function expand(){
 if(document.fullscreenElement){await document.exitFullscreen();return}
 if(stage.classList.contains('wide')){fakeFull(false);return}
 if(stage.requestFullscreen){
  try{await stage.requestFullscreen();return}catch{}
 }
 fakeFull(true)
}
$('expand').onclick=expand;
document.addEventListener('fullscreenchange',()=>setIcon('expand',document.fullscreenElement?'shrink':'expand'));
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()});
window.addEventListener('keydown',ev=>{
 if(!selected||$('records').open){if(ev.key==='Escape'&&document.body.classList.contains('libraryOnly')&&!$('records').open)home();return}
 if(ev.key.toLowerCase()==='k'&&!ev.altKey&&!ev.metaKey&&!ev.ctrlKey&&!ev.target.matches('textarea,input,select,[contenteditable]')){ev.preventDefault();seekFrame(selected.peak);return}
 if(ev.key==='Escape'){browse(false);fakeFull(false);return}
 if(ev.target.closest('input,textarea,select,dialog')||ev.metaKey||ev.altKey||ev.ctrlKey||document.body.classList.contains('browsing'))return;
 if(ev.code==='Space'&&ev.target.closest('button:focus-visible')&&ev.target!==$('play'))return;
 const actions={Space:toggle,KeyL:()=>$('loop').click(),KeyF:expand,ArrowLeft:()=>$('back').click(),ArrowRight:()=>$('forward').click(),ArrowUp:()=>step(-1),ArrowDown:()=>step(1)};
 if(actions[ev.code]){ev.preventDefault();actions[ev.code]()}
});
function openHash(){const e=catalog.get(location.hash.slice(1).toUpperCase());if(e){choose('all');visit(e,true)}else home()}
window.addEventListener('hashchange',openHash);
window.onYouTubeIframeAPIReady=mountYT;
openHash();if(project)sync();tick();
})();
