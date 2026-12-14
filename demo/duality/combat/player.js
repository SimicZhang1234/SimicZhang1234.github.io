'use strict';
const rows=JSON.parse(document.getElementById('clips').textContent);
const v=document.querySelector('video'), byId=id=>document.getElementById(id);
const links=Array.from(document.querySelectorAll('.item'));
let selected=null, hls=null, source='',generation=0, pending=false,rangeEnded=false;
function desiredPlay(){v.play().catch(()=>{});}
function startAt(){return selected.start||0;}
function endAt(){return selected.end==null ? Infinity : selected.end;}
function reset(){rangeEnded=false;v.currentTime=startAt();}
function report(){byId('error').textContent='视频加载失败。可以重播或打开原画质 MP4。';byId('error').hidden=false;}
function ready(){
 if(!selected)return;
 if(Math.abs(v.currentTime-startAt())>.15){v.currentTime=startAt();}
 if(pending){pending=false;desiredPlay();}
}
v.addEventListener('loadedmetadata',ready);
v.addEventListener('error',()=>{if(v.error)report();});
v.addEventListener('timeupdate',()=>{
 if(!selected||v.seeking||v.paused||v.currentTime<endAt())return;
 if(byId('loop').checked){reset();desiredPlay();}
 else{rangeEnded=true;v.pause();}
});
v.addEventListener('play',()=>{
 if(selected&&(rangeEnded||v.currentTime+0.1<startAt()||v.currentTime>=endAt()))reset();
});
v.addEventListener('ended',()=>{if(byId('loop').checked){reset();desiredPlay();}});
function choose(id,play){
 const row=rows.find(r=>r.id===id)||rows[0]; selected=row; const seq=++generation;
 pending=!!play;rangeEnded=false;byId('error').hidden=true;
 byId('name').textContent=row.name;byId('desc').textContent=row.description;
 byId('meta').textContent=row.key?'按键 '+row.key+' · '+row.kind:row.kind;
 byId('download').href=row.master;byId('origin').hidden=!row.origin;
 if(row.origin)byId('origin').href=row.origin;
 v.setAttribute('aria-label',row.name);v.poster=row.poster;
 for(const n of links){if(n.dataset.id===row.id)n.setAttribute('aria-current','true');else n.removeAttribute('aria-current');}
 if(source===row.src&&v.readyState>=1){v.pause();ready();return;}
 if(hls){hls.destroy();hls=null;}
 byId('quality').hidden=true;
 v.pause();source=row.src;v.removeAttribute('src');v.load();
 const adaptive=window.Hls&&Hls.isSupported();
 if(!row.src.endsWith('.m3u8')||(!adaptive&&v.canPlayType('application/vnd.apple.mpegurl'))){
  v.src=row.src;v.load();if(play)desiredPlay();return;
 }
 if(!adaptive){v.src=row.master;v.load();if(play)desiredPlay();return;}
 const level=Number(byId('level').value);
 const firstLevel=level<0&&innerWidth>=900&&!navigator.connection?.saveData?1:level;
 hls=new Hls({capLevelToPlayerSize:false,startLevel:firstLevel,startPosition:row.start||0,abrEwmaDefaultEstimate:6500000,maxBufferLength:14});
 hls.on(Hls.Events.MANIFEST_PARSED,()=>{if(seq!==generation)return;byId('quality').hidden=false;if(level>=0)hls.currentLevel=level;});
 hls.on(Hls.Events.ERROR,(_,data)=>{if(seq!==generation||!data.fatal)return;report();});
 hls.loadSource(row.src);hls.attachMedia(v);
}
for(const n of links){n.addEventListener('click',e=>{
 if(e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
 e.preventDefault();history.pushState(null,'','#'+n.dataset.id);choose(n.dataset.id,true);
 if(matchMedia('(max-width:820px)').matches)v.scrollIntoView({block:'start'});
});}
byId('level').onchange=()=>{if(hls)hls.currentLevel=Number(byId('level').value);};
byId('again').onclick=()=>{if(byId('error').hidden&&v.readyState>=1){reset();desiredPlay();}else{source='';choose(selected.id,true);}};
addEventListener('hashchange',()=>choose(location.hash.slice(1),false));
choose(location.hash.slice(1),false);
