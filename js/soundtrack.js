/* Veyrcrest soundtrack. Route-based crossfade; no track picker.
   The threshold in the unfiltered Cast journey is the only scroll-triggered
   transition. The Abyss tab always uses the dark theme. */
(() => {
"use strict";
const main=document.getElementById("main"), primary=document.querySelector(".tools [data-vc-sound]");
if(!main||!primary)return;
const KEY="vc-sound-muted", LEVEL=.28, FADE=3200, INTRO_FADE=900;
const read=()=>{try{return localStorage.getItem(KEY)==="1"}catch{return false}};
const save=v=>{try{localStorage.setItem(KEY,v?"1":"0")}catch{}};
const music=["Beyond the Gates.mp3","Where Light Ends.mp3"].map((name,i)=>{
  const a=new Audio();a.src=encodeURI(name);a.loop=true;a.preload=i?"metadata":"auto";a.volume=0;return a;
});
let muted=read(),blocked=false,failed=false,desired=0,castDark=false,attempt=0;
let frame=0,timer=0,syncFrame=0,pending=null,fading=null,journey=null,hasPlayed=false;
const buttons=()=>document.querySelectorAll("[data-vc-sound]");
function update(){
  const playing=!muted&&!blocked&&!failed&&music.some(a=>!a.paused);
  const state=muted?"muted":failed?"error":blocked?"blocked":playing?"playing":"loading";
  const label=muted?"Unmute background music":blocked?"Enable background music":failed?"Retry background music":"Mute background music";
  for(const b of buttons()){b.dataset.state=state;b.dataset.theme=desired?"abyss":"academy";b.setAttribute("aria-pressed",String(muted));b.setAttribute("aria-label",label);b.title=label}
}
function stopFade(){cancelAnimationFrame(frame);clearTimeout(timer);frame=0;timer=0;fading=null}
function silence(){stopFade();for(const a of music){a.volume=0;a.pause()}}
function finishFade(target){
  stopFade();
  if(muted||target!==desired)return;
  music[target].volume=LEVEL;music[1-target].volume=0;music[1-target].pause();update();
}
function fade(target,duration){
  stopFade();const start=music.map(a=>a.volume),t0=performance.now();fading=target;
  const tick=now=>{
    if(muted||target!==desired){stopFade();return}
    const u=Math.min(1,Math.max(0,(now-t0)/duration)),f=u*u*(3-2*u);
    music.forEach((a,i)=>{a.volume=Math.max(0,Math.min(1,start[i]+((i===target?LEVEL:0)-start[i])*f))});
    if(u<1)frame=requestAnimationFrame(tick);else finishFade(target);
  };
  frame=requestAnimationFrame(tick);timer=setTimeout(()=>finishFade(target),duration+150);
}
function start(){
  if(muted)return;
  const target=desired,a=music[target];
  if(pending===target)return;
  if(!a.paused&&!blocked&&!failed){if(fading!==target&&Math.abs(a.volume-LEVEL)>.001)fade(target,INTRO_FADE);update();return}
  const seq=++attempt;pending=target;blocked=false;failed=false;
  if(a.paused)a.volume=0;
  let result;try{result=a.play()}catch(e){result=Promise.reject(e)}
  Promise.resolve(result).then(()=>{
    if(seq!==attempt||muted||target!==desired){if(muted||target!==desired){a.volume=0;a.pause()}return}
    pending=null;const duration=hasPlayed?FADE:INTRO_FADE;hasPlayed=true;blocked=false;failed=false;fade(target,duration);update();
  }).catch(e=>{
    if(seq!==attempt||muted||target!==desired)return;
    pending=null;
    blocked=e?.name==="NotAllowedError"||e?.name==="AbortError";failed=!blocked;
    // Do not leave the wrong theme audible if the new track cannot start.
    silence();update();
  });update();
}
function select(target){
  if(target===desired)return;
  const old=desired;desired=target;attempt++;pending=null;stopFade();blocked=false;failed=false;
  if(muted){silence();update();return}
  // A reversal during a crossfade can select an already playing track.
  // Preserve its current level and crossfade from the actual mix.
  if(!music[target].paused){fade(target,FADE);update()}else{start()}
}
function wantsAbyssal(page,visible,top,height,previous){
  if(page==="abyss")return true;
  if(page!=="cast"||!visible)return false;
  // Enter when the warning reaches 60% of the viewport, and use a small
  // hysteresis margin on return so track changes do not chatter at the edge.
  return top<=height*(previous?.76:.60);
}
function sync(){
  syncFrame=0;
  const page=main.dataset.page||"home",j=document.getElementById("journey"),th=document.getElementById("threshold");
  if(j!==journey){journeyObserver.disconnect();journey=j;if(j)journeyObserver.observe(j,{attributes:true,attributeFilter:["hidden"]})}
  castDark=wantsAbyssal(page,Boolean(j&&!j.hidden&&th),th?th.getBoundingClientRect().top:Infinity,innerHeight,castDark&&page==="cast");
  select(castDark?1:0);
}
function schedule(){if(!syncFrame)syncFrame=requestAnimationFrame(sync)}
const journeyObserver=new MutationObserver(schedule);
new MutationObserver(schedule).observe(main,{childList:true,attributes:true,attributeFilter:["data-page"]});
addEventListener("scroll",schedule,{passive:true});addEventListener("resize",schedule,{passive:true});addEventListener("hashchange",schedule);
function toggle(){
  if(blocked||failed){blocked=false;failed=false;start();return}
  muted=!muted;save(muted);
  if(muted){attempt++;pending=null;silence();update()}else{start();update()}
}
function mountGate(){
  for(const d of document.querySelectorAll("dialog.gates")){
    if(d.querySelector("[data-vc-sound]"))continue;
    const b=primary.cloneNode(true);d.append(b);
  }
  update();
}
new MutationObserver(mountGate).observe(document.body,{childList:true});
document.addEventListener("click",e=>{
  if(e.target.closest?.("[data-vc-sound]")){toggle()}
},true);
// Browsers can refuse audible autoplay. The first real pointer/key gesture,
// including opening or skipping the gates, retries playback synchronously.
function unlock(e){
  if(e.isTrusted===false||muted||e.target.closest?.("[data-vc-sound]"))return;
  if(blocked||failed||(!hasPlayed&&pending===null))start();
}
document.addEventListener("pointerup",unlock,true);document.addEventListener("keydown",unlock,true);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&fading!==null)finishFade(fading);else schedule()});
for(const a of music){a.addEventListener("playing",update);a.addEventListener("pause",update);a.addEventListener("error",()=>{if(a===music[desired]&&!muted){attempt++;pending=null;failed=true;blocked=false;silence();update()}})}
// The codex router and intro dialog are already mounted at this point.
sync();mountGate();if(!muted)start();else update();
})();
