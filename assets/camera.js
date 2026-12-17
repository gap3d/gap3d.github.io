(() => {
'use strict';
const projectRoot=new URL('../',document.currentScript.src);
const asset=file=>new URL(file,projectRoot).href;
const q=s=>document.querySelector(s);
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const pad=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
function press(group,choice) {
  for(const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b===choice));
}
function player({video,frame,stage,play,full,seek,time,controls,preference,name,onTime}) {
  let visible=false, autoplay=preference&&!motion.matches, scrubbing=false, queued=null, raf=0;
  const length=()=>Number.isFinite(video.duration)?video.duration:+seek.max;
  function update(){
    const t=queued??video.currentTime??0;
    const d=length()||1;
    if(!scrubbing)seek.value=t;
    seek.max=d;
    const pct=100*t/d+'%';
    seek.style.setProperty('--progress',pct);
    seek.style.setProperty('--p',pct);
    time.textContent=pad(t)+' / '+pad(d);
    seek.setAttribute('aria-valuetext',pad(t)+' of '+pad(d));
    onTime?.(t);
  }
  function tick(){
    raf=0;
    update();
    if(!video.paused && visible)raf=requestAnimationFrame(tick);
  }
  function status(){
    const playing=!video.paused;
    play.classList.toggle('playing',playing);
    play.title=(playing?'Pause ':'Play ')+name;
    play.setAttribute('aria-label',play.title);
    if(!raf)tick();
  }
  function sync() {
    if(autoplay && (visible||document.fullscreenElement===stage) && !scrubbing&&!document.hidden) video.play().catch(status);
    else video.pause();
    status();
  }
  function jump(t){
    t=Math.max(0,Math.min(length(),t));
    if(video.readyState===0) queued=t;
    else { queued=null; video.currentTime=t; }
    update();
  }
  function toggle(){
    autoplay=video.paused;
    if(video.ended) jump(0);
    visible=true;
    sync();
  }
  const change=(path,poster,at=0)=>{
    video.pause();
    queued=at;
    video.poster=poster;
    video.src=path;
    video.load();
    sync();
  };
  video.muted=true;
  video.loop=!motion.matches;
  video.controls=false;
  controls.hidden=false;
  video.addEventListener('play',status);
  video.addEventListener('pause',status);
  video.addEventListener('timeupdate',update);
  video.addEventListener('ended',()=>{autoplay=false; status()});
  video.addEventListener('loadedmetadata',()=>{
    if(queued!==null){const dest=queued; queued=null; if(dest>0) jump(dest)}
    update();
  });
  // A failed <source> may emit only a source error, not a video error.
  const lastSource=video.querySelector('source:last-of-type');
  lastSource?.addEventListener('error',()=>{
    if(!video.hasAttribute('src') && !video.readyState)q('#ov-error').hidden=false;
  });
  video.addEventListener('error',()=>{
    if(!video.error) return;
    autoplay=false;
    q(preference?'#ov-error':'#drive-error').hidden=false;
    status();
  });
  play.addEventListener('click',toggle);
  frame.addEventListener('click',toggle);
  seek.addEventListener('input',()=>{
    scrubbing=true; video.pause(); jump(+seek.value);
  });
  const finish=()=>{if(scrubbing){scrubbing=false; sync()}};
  for (const ev of ['change','pointercancel','blur']) seek.addEventListener(ev,finish);
  seek.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault(); jump(video.currentTime+(e.key==='ArrowLeft'?-.5:.5));
  });
  if(!document.fullscreenEnabled && !video.webkitEnterFullscreen) full.hidden=true;
  full.addEventListener('click',async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else if(document.fullscreenEnabled)await stage.requestFullscreen();
      else video.webkitEnterFullscreen();
    } catch { if(video.webkitEnterFullscreen)video.webkitEnterFullscreen(); }
  });
  document.addEventListener('fullscreenchange',()=>{
    full.title=document.fullscreenElement===stage?'Exit full screen':'Full screen';
    full.setAttribute('aria-label',full.title);
    sync();
  });
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',()=>{
    video.loop=!motion.matches;
    if(motion.matches)autoplay=false;
    sync();
  });
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;sync();
    },{rootMargin:'0px'}).observe(stage);
  }else{visible=true;sync()}
  return {jump,change,position:()=>queued??video.currentTime};
}

function overview(){
  const video=q('#gap-film'), message=q('#ov-message'),narrow=matchMedia('(max-width:640px)');
  const cues=[
    [0,message.textContent],
    [2.85,'It organizes image features on planes that adapt to scene geometry.'],
    [6.58,'GAP3D combines the plane features into a dense 3D grid.'],
    [9.53,'The result shows which regions are free and what occupies the rest.']
  ];
  let current=-1;
  function onTime(t){
    const poster=motion.matches && video.paused && t===0 && !video.played.length;
    let i=poster?1:t>=12.82?0:cues.length-1;
    while(!poster && i>0 && t<cues[i][0])i--;
    if(i===current)return;
    current=i;
    message.textContent=cues[i][1];
  }
  const controller=player({video,frame:video,stage:q('.ov-stage'),play:q('#ov-play'),full:q('#ov-full'),seek:q('#ov-seek'),time:q('.ov-time'),controls:q('.ov-controls'),preference:true,name:'overview',onTime});
  function sources() {
    const cut=narrow.matches?'mobile':'wide';
    const film=asset('assets/video/orbit-'+cut+'.mp4');
    const poster=asset('assets/video/orbit-'+cut+'.webp');
    q('#ov-error').hidden=true;
    q('#ov-error a').href=film;
    video.poster=poster;
    return [film,poster];
  }
  let [activeCut]=sources();
  let resizing;
  narrow.addEventListener('change',()=>{
    // A screen rotation can cross the breakpoint twice before layout settles.
    clearTimeout(resizing);
    resizing=setTimeout(()=>{
      const [film,poster]=sources();
      if(film===activeCut)return;
      activeCut=film;
      controller.change(film,poster,controller.position());
    },180);
  });
  const chapter=new URLSearchParams(location.search).get('chapter');
  const start={overview:0,street:0,planes:4.45,scene:2.15,heights:4.4,splatting:7.1,occupancy:10.8};
  if(Object.hasOwn(start,chapter))controller.jump(start[chapter]);
}

function scenes(){
  const video=q('#drive-video'), frame=q('.frame'),stage=q('.drive-stage'),picker=q('.drive-picker'),views=q('.views');
  const canvas=q('#detail'), ctx=canvas.getContext('2d',{alpha:false});
  const descriptions=[
    q('#drive-copy').textContent,
    'The colors identify predicted classes. The black vehicle marks the camera position.',
    'The four wireframes show learned heights over visible ground truth in gray. Vertical scale is exaggerated 4.5×.',
    'Each map shows one plane’s height over the same area. Plane 1 is the lowest and plane 4 the highest.',
    'The six synchronized cameras cover the front, rear and sides of the vehicle.'
  ];
  let view=0,scene=picker.querySelector('button'),loop=null;
  const control=player({video,frame,stage,play:q('.play-drive'),full:q('.expand'),seek:q('.drive-seek'),time:q('.drive-time'),controls:q('.drive-controls'),preference:false,name:'scene'});
  stage.classList.add('ready');
  const thumb=()=>scene.querySelector('img');
  function draw() {
    if(!ctx || !view)return;
    const source=video.readyState>=2 && video.videoWidth && video.currentTime>0 ? video : thumb();
    const W=canvas.width,H=canvas.height;
    ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
    if(source!==video && !source.naturalWidth) return;
    // A single decoder keeps the focused views at the same timestamp.
    const area=(x,y,w,h,dx,dy,dw,dh)=>{
      const s=Math.min(dw/w,dh/h),rw=w*s,rh=h*s;
      ctx.drawImage(source,x,y,w,h,dx+(dw-rw)/2,dy+(dh-rh)/2,rw,rh);
    };
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality='high';
    if(view===1) area(0,221,958,590,0,0,W,H);
    if(view===2) area(964,224,956,666,0,0,W,H);
    if(view===3) {
      for(let i=0;i<4;i++) area(462+i*248,934,224,206,200+(i%2)*525,Math.floor(i/2)*428,500,422);
      area(736,1138,445,58,0,862,W,96);
    }
    if(view===4) {
      [26,338,650,962,1274,1586].forEach((x,i)=>area(x,43,308,173,(i%3)*514,192+Math.floor(i/3)*290,508,286));
    }
  }
  const schedule=()=>{
    if(!video.requestVideoFrameCallback||loop!==null||!view||video.paused)return;
    loop=video.requestVideoFrameCallback(()=>{loop=null;draw();schedule()});
  };
  function cancel() {
    if(loop!==null)video.cancelVideoFrameCallback(loop);
    loop=null;
  }
  for(const ev of ['playing','seeked','loadeddata','canplay'])video.addEventListener(ev,()=>{draw();schedule()});
  video.addEventListener('pause',()=>{cancel();draw()});
  if(!video.requestVideoFrameCallback)video.addEventListener('timeupdate',draw);
  function describe(){
    const label='Scene '+scene.dataset.id;
    const name=label+', '+views.children[view].textContent;
    q('#current-drive').textContent=label;
    video.setAttribute('aria-label',name);
    canvas.setAttribute('aria-label',name);
    q('#drive-copy').textContent=descriptions[view];
  }
  function setScene(next){
    if(next===scene)return;
    cancel();
    scene=next;
    press(picker,scene);
    const prefix=asset('assets/scenes/scene-'+scene.dataset.id+'/scene-'+scene.dataset.id);
    const file=prefix+'.mp4?v=gt-layer65';
    q('#drive-error').hidden=true;
    q('#open-drive').href=file;
    control.change(file,prefix+'-poster.webp?v=gt-layer65');
    describe();draw();
  }
  picker.hidden=false;
  views.hidden=!ctx;
  for(const b of picker.children){
    b.addEventListener('click',()=>setScene(b));
    b.querySelector('img').addEventListener('load',()=>{if(scene===b)draw()});
  }
  for (const b of views.children)b.addEventListener('click',()=>{
    view=+b.dataset.view;
    press(views,b);
    video.setAttribute('aria-hidden',String(view!==0));
    canvas.hidden=view===0;
    if(view) {draw();schedule()} else cancel();
    describe();
  });
  const id=new URLSearchParams(location.search).get('scene');
  const found=Array.from(picker.children).find(b=>b.dataset.id===id);
  if(found)setScene(found);
}
overview();
scenes();
  var copy = document.getElementById("copy-bibtex");
  var citation = document.getElementById("citation");
  var copyStatus = document.getElementById("copy-status");
  var resetCopyIcon;
  if (copy && citation && copyStatus) copy.addEventListener("click", function () {
    clearTimeout(resetCopyIcon);
    copy.classList.remove("is-copied");
    copyStatus.textContent = "";
    function selectCitation() {
      var range = document.createRange();
      range.selectNodeContents(citation);
      var selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copyStatus.classList.remove("visually-hidden");
      copyStatus.textContent = "Citation selected. Use your device’s Copy command.";
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) { selectCitation(); return; }
    navigator.clipboard.writeText(citation.textContent).then(function () {
      copy.classList.add("is-copied");
      copyStatus.classList.add("visually-hidden");
      copyStatus.textContent = "BibTeX copied.";
      resetCopyIcon = setTimeout(function () { copy.classList.remove("is-copied"); }, 1800);
    }).catch(selectCitation);
  });
})();
