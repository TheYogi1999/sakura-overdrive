'use strict';
const pressed=new Set(),trackedPointers=new Map();
let steerPointer=null,touchSteerValue=0,touchForward=0,steerOrigin={x:0,y:0},fpsSince=0,fpsFrames=0,currentFps=0;
let lastMapUpdate=0,timingsAt=0;
let recoveringCanvas=null,restoreQueued=false,autoGraphicsRetryUsed=false,webGPUWarmup=0,webGPUAutoTried=false;
let dragged=null,gamepadButtons=[],gamepadPresent=false,padMoveDir=0,padMoveAt=0,lastUi=0,prevFrame=0,accumulator=0,frameId=0,saveDelay=0;
const isPlaying=()=>stage==='drive'||stage==='count';
function releaseKeys(){
 pressed.clear();trackedPointers.clear();dragged=null;lookingBack=false;steerPointer=null;touchSteerValue=touchForward=0;$('steerKnob').style.transform='translate(-50%,-50%)';
 $('touchSteer').classList.remove('held');
 document.querySelectorAll('[data-hold].active').forEach(b=>b.classList.remove('active'));
}
const deadAxis=(a,dead=.13)=>Number.isFinite(a)&&abs(a)>dead?sign(a)*clamp((abs(a)-dead)/(1-dead)):0;
function menuPadScope(){
 return !menuBox.hidden?popup:stage==='photo'?$('photoControls'):stage==='home'?$('home'):stage==='events'?$('events'):stage==='garage'?$('garage'):null
}
function menuPadButtons(){
 const scope=menuPadScope();if(!scope)return [];
 return Array.from(scope.querySelectorAll('button:not([disabled]),select:not([disabled]),input[type="range"]:not([disabled]),input[type="color"]:not([disabled]),input[data-plate-text]:not([disabled]),input[data-tyre-custom]:not([disabled])')).filter(b=>!b.hidden&&(b.getClientRects?b.getClientRects().length>0:b.offsetParent!==null))
}
function padFocus(el){
 if(!el)return;el.focus({preventScroll:true});el.scrollIntoView?.({block:'nearest',inline:'nearest'});
}
function padMenuMove(dir,horizontal=false){
 const all=menuPadButtons();if(!all.length)return;
 const i=all.indexOf(document.activeElement),current=all[i];if(i<0){padFocus(all[0]);return}
 const a=current.getBoundingClientRect?.();
 if(a&&a.width>0&&a.height>0){
   let best=null,score=Infinity;const cx=a.left+a.width/2,cy=a.top+a.height/2;
   for(const b of all){if(b===current)continue;const r=b.getBoundingClientRect?.();if(!r||!r.width||!r.height)continue;
     const dx=r.left+r.width/2-cx,dy=r.top+r.height/2-cy,along=(horizontal?dx:dy)*dir,across=abs(horizontal?dy:dx);
     if(along<3)continue;const rank=along+across*2.8+across*across/max(15,along);
     if(rank<score){score=rank;best=b}}
   if(best){padFocus(best);return}
 }
 padFocus(all[wrap(i+dir,all.length)])
}
function padAdjust(el,dir){
 if(el?.tagName==='SELECT'){
   const n=el.options?.length||0;if(!n)return false;
   el.selectedIndex=wrap(el.selectedIndex+dir,n);
   const key=el.dataset.partSelect;
   if(key&&stage==='garage'){
     selectGaragePart(key,el.value);
     padFocus($('parts').querySelector('[data-part-select="'+key+'"]'))
   }else el.dispatchEvent(new Event('change',{bubbles:true}));
   return true
 }
 if(el?.dataset?.tyreCustom!=null){const presets=['MEIN STYLE','SAKURA 7','NIGHT CREW','LOW LIFE','TURBO CLUB'];el.value=presets[wrap(presets.indexOf(el.value)+dir,presets.length)];el.dispatchEvent(new Event('input',{bubbles:true}));return true}
    if(el?.dataset?.plateText!=null){const presets=['','SAKURA 7','TOKYO 01','DRIFT 86','YUKI 62','RALLY 11','KAIHAMA'];const i=presets.indexOf(el.value);el.value=presets[wrap(i+dir,presets.length)];el.dispatchEvent(new Event('input',{bubbles:true}));return true}
 if(el?.tagName==='INPUT'&&el.type==='range'){
   el.value=String(clamp(Number(el.value)+dir*Number(el.step||1),Number(el.min),Number(el.max)));
   el.dispatchEvent(new Event('input',{bubbles:true}));if(el.dataset?.calibration)el.dispatchEvent(new Event('change',{bubbles:true}));return true
 }
 if(el?.tagName==='INPUT'&&el.type==='color'){
   // A controller can cycle a hue even when browser native colour dialogs
   // require a trusted pointer click.
   const palette=['#ff315b','#ff942e','#f1df39','#43e96b','#20e5d4','#3477ff','#b04dff','#f68bd6','#f5f5f5','#202333'];
   const n=palette.indexOf(el.value.toLowerCase());el.value=palette[wrap(n+dir,palette.length)];
   el.dispatchEvent(new Event('input',{bubbles:true}));return true
 }
 return false
}
function padState(){
 let pads;try{pads=navigator.getGamepads?.()}catch{}
 const p=pads&&Array.from(pads).find(g=>g&&g.connected&&g.mapping==='standard')||Array.from(pads||[]).find(g=>g&&g.connected&&g.buttons?.length>=10&&g.axes?.length>=2);
 gamepadPresent=!!p;document.body.classList.toggle('padActive',!!p);
 if(!p){gamepadButtons=[];padMoveDir=0;return null}
 const buttons=Array.from(p.buttons,b=>!!b?.pressed||Number(b?.value)>.58),value=k=>clamp(Number(p.buttons[k]?.value||0)||Number(!!p.buttons[k]?.pressed)),axis=k=>deadAxis(p.axes?.[k]||0);
 const tapped=k=>buttons[k]&&!gamepadButtons[k];
 const manual=profile.manualShift===true;
 const inMenu=!isPlaying()||!menuBox.hidden,padNow=clockMs()/1000;
 // R3 is an edge-triggered photo toggle, including when simulation time is frozen.
 if(tapped(11)&&(isPlaying()||stage==='photo')&&menuBox.hidden){
   if(stage==='photo')exitPhoto();else enterPhoto();
   gamepadButtons=buttons;padMoveDir=0;return {}
 }
 if(stage==='photo'&&menuBox.hidden){
   if(tapped(2))photoCapture=true;
   if(tapped(3))toggleDrone();
 }
 if(inMenu){
   const vertical=buttons[12]||axis(1)<-.57?-1:buttons[13]||axis(1)>.57?1:0;
   const horizontal=buttons[14]||axis(0)<-.57?-1:buttons[15]||axis(0)>.57?1:0;
   const dir=vertical||horizontal*2;
   if(dir&&(dir!==padMoveDir||padNow>padMoveAt)){
     if(vertical)padMenuMove(vertical);
     else if(!padAdjust(document.activeElement,horizontal))padMenuMove(horizontal,true);
     padMoveAt=padNow+(dir===padMoveDir?.14:.34)
   }
   padMoveDir=dir;
   if(tapped(0)){
     const all=menuPadButtons(),focused=document.activeElement;
     if(all.includes(focused)){
       if(!padAdjust(focused,1))focused.click()
     }else if(all.length)padFocus(all[0]);
   }
   if(tapped(1))closePanel();
   if(tapped(9)){if(stage==='paused')closeDialog();else if(stage==='home'&&menuBox.hidden)startGame(0)}
   if(stage==='garage'&&menuBox.hidden){
     // Shoulder buttons switch camera preview: left/right.
     if(tapped(4))garAngle-=PI/4;
     if(tapped(5))garAngle+=PI/4
   }
 }else{
   padMoveDir=0;
   if(tapped(9))dialog('pause');
   else if(tapped(8))dialog('map');
   else if(tapped(12))nextCamera();
   else if(tapped(1))menuActions.localEvent();
   else if(manual&&(tapped(5)||tapped(4))){
     const up=tapped(5),down=tapped(4);
     if(up!==down)queueGearShift(player,up?1:-1)
   }
   else if(tapped(14))toggleSignal(-1);
   else if(tapped(15))toggleSignal(1);
   else if(tapped(13))toggleSignal(2);
   else if(tapped(10)&&!race?.wanted)resetCar();
 }
 gamepadButtons=buttons;
 const driving=isPlaying()&&menuBox.hidden;
 return {steer:axis(0),gas:value(7),brake:value(6),hand:buttons[0],boost:buttons[2]||(!manual&&buttons[4]),look:axis(2),lookY:axis(3),droneUp:stage==='photo'&&buttons[5]?1:0,droneDown:stage==='photo'&&buttons[4]?1:0,back:driving&&buttons[3]}
}
function readInput(){
 const pad=padState()||{},touch=[...trackedPointers.values()];
 const down=(...codes)=>codes.some(k=>pressed.has(k)||touch.includes(k));
 const gas=max(pad.gas||0,down('KeyW','ArrowUp','gas')?1:0,max(0,touchForward));
 const brake=max(pad.brake||0,down('KeyS','ArrowDown','brake')?1:0,max(0,-touchForward));
 return {steer:clamp(Number(down('KeyD','ArrowRight','right'))-Number(down('KeyA','ArrowLeft','left'))+(pad.steer||0)+touchSteerValue,-1,1),
   gas,brake,hand:!!pad.hand||down('Space','hand'),boost:!!pad.boost||down('ShiftLeft','ShiftRight','boost'),
   look:Number(down('KeyE'))-Number(down('KeyQ'))+(pad.look||0),lookY:pad.lookY||0,droneUp:max(pad.droneUp||0,down('KeyR','Space')?1:0),droneDown:max(pad.droneDown||0,down('KeyF','ControlLeft')?1:0),back:!!pad.back||down('KeyB')
 }
}
addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||rendering)return;
 const code=e.code;
 // Text input in world reports must not trigger pause, map or drive shortcuts.
 if((!menuBox.hidden||stage==='garage')&&['TEXTAREA','INPUT','SELECT'].includes(e.target?.tagName)&&code!=='Escape'&&code!=='Tab')return;
 if(code==='Escape'&&typeof closeLiveSelect==='function'&&liveSelect){closeLiveSelect();e.preventDefault();return}
 if(code==='Escape'||code==='KeyP'){
   if(!e.repeat)closePanel();e.preventDefault();return
 }
 if(!menuBox.hidden){
   if(code==='Tab'){
     const all=Array.from(popup.querySelectorAll('button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled])')).filter(b=>!b.hidden);
     if(all.length){let n=all.indexOf(document.activeElement);all[wrap(n+(e.shiftKey?-1:1),all.length)].focus();e.preventDefault()}
   }
   if(code==='KeyM'&&dialogs.at(-1)==='map'&&!e.repeat)closePanel();
   return
 }
 if(stage==='home'&&code==='Enter'&&document.activeElement?.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)startGame(0);return}
 if(stage==='garage'&&code==='KeyG'&&!e.repeat){closePanel();return}
 if(stage==='photo'){if(code==='F2')exitPhoto();else if(code==='Enter')photoCapture=true;else if(code==='KeyX'&&!e.repeat)toggleDrone();else if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyR','KeyF','Space','ShiftLeft','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(code)){pressed.add(code);e.preventDefault()}return}
 if(!isPlaying())return;
 if(code==='F2'){e.preventDefault();if(!e.repeat)enterPhoto();return}
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(code))e.preventDefault();
 pressed.add(code);
 if(code==='PageUp'||code==='PageDown'){if(profile.manualShift){e.preventDefault();if(!e.repeat)queueGearShift(player,code==='PageUp'?1:-1)}return}
 if(e.repeat)return;
 const action={KeyZ:()=>toggleSignal(-1),KeyX:()=>toggleSignal(1),KeyU:()=>toggleSignal(2),Enter:menuActions.localEvent,KeyN:changeTime,KeyT:changeSeason,KeyC:nextCamera,KeyV:menuActions.weatherMode,KeyG:menuActions.garage,KeyM:menuActions.map,KeyJ:menuActions.reportHere,KeyR:()=>{if(race?.index===0&&race.wanted)tip('Während der Fahndung gesperrt.');else resetCar()},KeyH:menuActions.controls,KeyL:menuActions.popupLights,KeyI:menuActions.repairKit,KeyF:fullscreen};
 if(action[code]){action[code]();if(code==='KeyV'){saveGame();note(weatherNames[profile.weather],'Wetter',1.6)}}
});
addEventListener('keyup',e=>pressed.delete(e.code));
addEventListener('blur',()=>{resetRenderPose();releaseKeys();if(isPlaying())dialog('pause');audioMix()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetRenderPose();if(isPlaying())dialog('pause');releaseKeys();saveGame();audioMix()}prevFrame=0});
addEventListener('pagehide',saveGame);
addEventListener('resize',resizeGame);
let contextLostHidden=false,visibleSince=-1e9,safetyClean=0;
document.addEventListener('visibilitychange',()=>{if(!document.hidden)visibleSince=clockMs()});
function installCamera(canvas){
 canvas.addEventListener('pointerdown',e=>{
   if(!(isPlaying()||stage==='garage'||stage==='photo')||dragged)return;
   e.preventDefault();canvas.setPointerCapture(e.pointerId);dragged={id:e.pointerId,x:e.clientX,y:e.clientY}
 });
 canvas.addEventListener('pointermove',e=>{
   if(!dragged||dragged.id!==e.pointerId)return;
   orbit(e.clientX-dragged.x,e.clientY-dragged.y);dragged.x=e.clientX;dragged.y=e.clientY
 });
 for(let event of ['lostpointercapture','pointerup','pointercancel'])canvas.addEventListener(event,e=>{if(dragged?.id===e.pointerId)dragged=null});
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('wheel',e=>{
   if(stage==='photo'){e.preventDefault();if(droneMode)photoFov=clamp(photoFov+e.deltaY*.0007,.35,1.45);else photoDistance=clamp(photoDistance+e.deltaY*.012,2.8,24);return}
   if(!isPlaying())return;e.preventDefault();zoom=clamp(zoom+e.deltaY*.0008,.72,1.67)
 },{passive:false});
 canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();
   if(canvas!==$('world')||!gpu||gpu.fallback)return;
   contextLostHidden=document.hidden||clockMs()-visibleSince<2500;
   gfxNote('Kontext','3D-Grafik vom Browser verloren'+(contextLostHidden?' (Seite war im Hintergrund)':'')+' · '+(e.statusMessage||'ohne Grund')+' · Gelände '+round((landscapeBytes||0)/1048576)+' MiB',true);
   useFallback(canvas);tip('3D-Kontext verloren · 2D bleibt spielbar')
 });
 canvas.addEventListener('webglcontextrestored',()=>{if(canvas===recoveringCanvas)queueGraphicsRestore(canvas)})
}
for(const b of document.querySelectorAll('[data-hold]')){
 b.addEventListener('pointerdown',e=>{
   e.preventDefault();b.setPointerCapture(e.pointerId);trackedPointers.set(e.pointerId,b.dataset.hold);b.classList.add('active')
 });
 for(let name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,e=>{
   trackedPointers.delete(e.pointerId);if(![...trackedPointers.values()].includes(b.dataset.hold))b.classList.remove('active')
 });
 b.addEventListener('contextmenu',e=>e.preventDefault())
}
const steeringPad=$('touchSteer');
const steerMove=e=>{
 if(steerPointer!==e.pointerId)return;
 const bounds=steeringPad.getBoundingClientRect(),radius=max(28,min(bounds.width,bounds.height)*.33),
   sensitivity=[.72,1,1.36][profile.touchSense??1];
 let dx=(e.clientX-steerOrigin.x)/radius,dy=(e.clientY-steerOrigin.y)/radius,mag=hypot(dx,dy);
 const k=1/max(1,mag);dx*=k;dy*=k;
 touchSteerValue=clamp(deadAxis(dx,.045)*sensitivity,-1,1);
 // Up is throttle, down is brake/reverse. A diagonal offers both.
 touchForward=clamp(-deadAxis(dy,.055)*1.42,-1,1);
 $('steerKnob').style.transform='translate(calc(-50% + '+(dx*radius)+'px),calc(-50% + '+(dy*radius)+'px))';
 steeringPad.classList.add('held');
};
steeringPad.addEventListener('pointerdown',e=>{
 if(steerPointer!==null)return;
 e.preventDefault();steeringPad.setPointerCapture(e.pointerId);steerPointer=e.pointerId;
 const b=steeringPad.getBoundingClientRect(),cx=(b.left||0)+b.width/2,cy=(b.top||0)+b.height/2;
 // Relative center for a comfortable start even with the thumb off center.
 steerOrigin={x:abs(e.clientX-cx)<b.width*.47?cx:e.clientX,y:abs(e.clientY-cy)<b.height*.47?cy:e.clientY};
 steerMove(e)
});
steeringPad.addEventListener('pointermove',steerMove);
for(const type of ['pointerup','pointercancel','lostpointercapture'])steeringPad.addEventListener(type,e=>{
 if(steerPointer!==e.pointerId)return;steerPointer=null;touchSteerValue=touchForward=0;
 $('steerKnob').style.transform='translate(-50%,-50%)';steeringPad.classList.remove('held')
});
steeringPad.addEventListener('contextmenu',e=>e.preventDefault());
const visualFilterOptions=['Aus','Film Warm','Kühles Blau','Neon Tokio','Vintage','Schwarzweiß','Kontrast','Asphaltgold · Tag und Nacht','Herbstgold','Kalte Stadtnacht'];
const visualFilterCSS=['none','sepia(.18) saturate(1.16) contrast(1.06)','sepia(.07) hue-rotate(13deg) saturate(.79) contrast(1.08)','saturate(1.38) contrast(1.13) hue-rotate(-8deg)','sepia(.36) saturate(.67) contrast(.93) brightness(1.06)','grayscale(1) contrast(1.13)','contrast(1.23) saturate(1.09)','sepia(.55) saturate(1.25) contrast(1.18) brightness(.93)','sepia(.62) saturate(1.35) contrast(1.18) brightness(.93)','saturate(.62) contrast(1.24) brightness(.90) hue-rotate(6deg)'];
// The last three are graded in the 3D picture itself; the CSS version is only
// for devices where that pass is missing.
const FILM_LOOKS=7;
const filmLookActive=()=>(profile.visualFilter||0)>=FILM_LOOKS&&!!gpu&&!gpu.fallback&&!gpu.aaUnavailable&&!graphicsSafety;
function filmLookValues(night,garage,tunnel=0){
 const k=profile.visualFilter||0;if(k<FILM_LOOKS||!filmLookActive())return [0,0,0,0];
 const dark=k===9?1:k===8?0:garage?0:clamp(night*1.15),gold=k===9?0:1-dark;
 // Colours in the garage stay close to the real paint.
 const s=garage?.38:1;return [gold*s,dark*s,gold*(garage?0:.34)*(1-clamp(tunnel)),garage?.16:.44]
}
function applyVisualFilter(){
 const filter=filmLookActive()?'none':visualFilterCSS[profile.visualFilter||0]||'none';
 for(const id of ['world','gpuPost']){const c=$(id);if(c)c.style.filter=filter}
}
// Losses that happen while playing count; three of them keep the protection on.
const graphicsLosses=(add=0)=>{try{const n=(Number(sessionStorage.getItem('sakura-graphics-losses'))||0)+add;if(add)sessionStorage.setItem('sakura-graphics-losses',String(n));return n}catch{return 3}};
// Automatic protection ends by itself once 3D runs cleanly again.
function relieveGraphicsSafety(dt){
 if(!graphicsSafety||!graphicsSafetyAuto||!gpu||gpu.fallback){safetyClean=0;return}
 const losses=graphicsLosses();if(losses>=3)return;
 safetyClean+=dt;if(safetyClean<(contextLostHidden?4:losses>1?60:20))return;
 safetyClean=0;markGraphicsSafety(false);autoGraphicsRetryUsed=false;
 // WebGPU stays off for this session after a loss during play.
 if(contextLostHidden){webGPUWarmup=0;webGPUAutoTried=false}else webGPUAutoTried=true;
 resetPerformance();resizeGame();gfxNote('Schutzmodus','automatisch beendet, 3D läuft stabil',true);tip('Volle Grafik wieder aktiv')
}
function markGraphicsSafety(on,auto=false){
 if(graphicsSafety!==!!on)gfxNote('Schutzmodus',(on?'an':'aus')+(auto?' (automatisch)':''),true);
 graphicsSafety=!!on;graphicsSafetyAuto=!!on&&auto;
 try{if(on)sessionStorage.setItem('sakura-graphics-safety',auto?'auto':'1');else sessionStorage.removeItem('sakura-graphics-safety')}catch{}
 if(on&&typeof setWebGPU==='function')setWebGPU(false);
}
function toggleGraphicsSafety(){
 if(gpu?.fallback){retryGraphics();return}
 markGraphicsSafety(!graphicsSafety);autoGraphicsRetryUsed=false;webGPUWarmup=0;webGPUAutoTried=false;
 resetPerformance();resizeGame();tip(graphicsSafety?'Grafik-Schutzmodus aktiv · reduzierte GPU-Last':'Grafik-Schutzmodus aus · normale Grafik aktiv');
}
function showGraphicsRecovery(){
 const banner=$('graphicsRecovery');if(banner)banner.hidden=!gpu?.fallback;
}
function useFallback(lostCanvas=null){
 if(gpu?.fallback)return;
 stopLandscapeWorker();cancelGameBenchmark();
 // Keep the lost WebGL canvas alive (and connected) so the browser can
 // actually deliver webglcontextrestored. The temporary 2D canvas is separate.
 if(lostCanvas&&!contextLostHidden)graphicsLosses(1);
 markGraphicsSafety(true,!graphicsSafety||graphicsSafetyAuto);safetyClean=0;
 if(recoveringCanvas){recoveringCanvas.remove?.();recoveringCanvas=null}
 const old=$('world'),fresh=document.createElement('canvas'),previousGL=gpu?.gl;
 fresh.id='world';fresh.setAttribute('aria-hidden','true');fresh.width=old.width;fresh.height=old.height;
 old.replaceWith(fresh);installCamera(fresh);
 if(lostCanvas===old){
   recoveringCanvas=old;old.id='worldRecovering';old.hidden=true;fresh.after?.(old)
 }else{try{previousGL?.getExtension('WEBGL_lose_context')?.loseContext()}catch{}}
 applyVisualFilter();resetTracks(true);gpu=new CanvasRenderer(fresh);resizeGame();showGraphicsRecovery();
 if(!sceneryReady){layoutWorld();sceneryReady=true}
}
function queueGraphicsRestore(canvas){
 if(restoreQueued||autoGraphicsRetryUsed)return;
 restoreQueued=true;
 requestAnimationFrame(()=>{
   restoreQueued=false;
   if(canvas!==recoveringCanvas||!gpu?.fallback)return;
   if(rendering){queueGraphicsRestore(canvas);return}
   autoGraphicsRetryUsed=true;restoreGraphics(canvas)
 })
}
function restoreGraphics(canvas,manual=false){
 if((!manual&&canvas!==recoveringCanvas)||!gpu?.fallback)return false;
 const fallback=gpu,temporary=$('world');
 try{
   canvas.width=temporary.width;canvas.height=temporary.height;
   if(canvas===recoveringCanvas){
     const context=canvas.getContext('webgl');if(!context||context.isContextLost?.())return false;
   }else installCamera(canvas);
   const rebuilt=new Graphics(canvas);
   gpu=rebuilt;
   invalidateLandscapeGPU();vehicles.clear();utilityAssets=null;utilityGPU=null;
   cabinCache.clear();cabinGpu=null;plateCache.clear();platesGPU=null;
   // Discard stale navigation GPU handles, but retain the selected route.
   navGuideMesh=null;navGuideGPU=null;navGuideState=null;
   prepLandscape(true);prepareExtras();
   forceTiles=true;overlayAt=-1;resetPerformance();
   if(recoveringCanvas&&recoveringCanvas!==canvas)recoveringCanvas.remove?.();
   temporary.replaceWith(canvas);canvas.id='world';canvas.hidden=false;
   recoveringCanvas=null;releaseKeys();applyVisualFilter();resizeGame();
   prevFrame=0;accumulator=0;
   showGraphicsRecovery();
   gfxNote('Kontext','3D-Grafik wiederhergestellt',true);
   tip('3D-Grafik wiederhergestellt · Schutzmodus vorübergehend aktiv');return true
 }catch(e){
   gpu=fallback;invalidateLandscapeGPU();vehicles.clear();
   console.warn('WebGL Wiederherstellung',e);gfxNote('Fehler','3D-Wiederherstellung: '+(e?.message||e),true);tip('3D noch nicht verfügbar · 2D bleibt aktiv');return false
 }
}
function retryGraphics(){
 if(!gpu?.fallback||rendering)return;
 markGraphicsSafety(true,!graphicsSafety||graphicsSafetyAuto);autoGraphicsRetryUsed=true;
 let canvas=recoveringCanvas;
 try{if(canvas&&(!canvas.getContext('webgl')||canvas.getContext('webgl').isContextLost?.()))canvas=null}catch{canvas=null}
 if(!canvas){canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true')}
 restoreGraphics(canvas,true);
 if(dialogs.at(-1)==='settings')settingsPanel()
}
function loadingStage(label,percent){
 $('loading').hidden=false;const phase=$('loadingPhase'),fill=$('loadingFill'),number=$('loadingPercent');
 if(phase)phase.textContent=label;if(fill)fill.style.width=percent+'%';if(number)number.textContent=percent+'%';
}
function withRenderer(callback){
 if(rendering)return;
 if(gpu){callback();return}
 rendering=true;loadingStage('Grafik-Engine wird vorbereitet',8);
 const failed=e=>{
   console.warn('WebGL',e.message);gfxNote('Fehler','3D-Start: '+e.message,true);
   try{useFallback();tip('Kompatibilitätsmodus aktiv · reduzierte Grafik')}catch(e){gpu=null;console.error(e)}
   finish()
 };
 const finish=()=>{loadingStage('Bereit',100);rendering=false;$('loading').hidden=true;if(gpu)callback();else tip('Der Browser konnte die Grafik nicht starten.')};
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
   try{gpu=new Graphics($('world'));loadingStage('Straßen, Gelände und Vegetation',36)}catch(e){failed(e);return}
   requestAnimationFrame(()=>{
     try{if(!gpu.fallback)prepLandscape();loadingStage('Fahrzeuge, Licht und Effekte',80)}catch(e){failed(e);return}
     requestAnimationFrame(()=>{try{if(!gpu.fallback)prepareExtras();finish()}catch(e){failed(e)}})
   })
 }))
}
function startGame(index){
 if(rendering)return;
 enableEngine();
 withRenderer(()=>{
   rendering=true;loadingStage('Verkehr und Startposition',88);
     try{
       switchScreen('drive');newEvent(index);prevFrame=0;accumulator=0;
       $('keyHint').style.opacity=1;$('notice').className='';updateHUD();audioMix();loadingStage('Bereit',100);
     }catch(e){console.error(e);home();tip('Die Strecke konnte nicht geladen werden.')}
     finally{rendering=false;$('loading').hidden=true}
 })
}
function toggleSignal(side){
 if(!isPlaying()||!player)return;
 player.signal=player.signal===side?0:side;player.signalAt=elapsedSim;
 updateSignalHUD();
}
function signalLit(v,side){
 return !!v&&(v.signal===side||v.signal===2)&&wrap(elapsedSim-(v.signalAt||0),.86)<.47;
}
function updateSignalHUD(){
 for(const [id,side] of [['signalLeft',-1],['signalRight',1],['signalHazard',2]]){
   const b=$(id);if(!b)continue;
   const selected=player.signal===side||(side!==2&&player.signal===2);
   b.classList.toggle('signalArmed',selected);
   b.classList.toggle('signalLit',side===2?player.signal===2&&signalLit(player,1):signalLit(player,side));
   b.setAttribute('aria-pressed',selected?'true':'false')
 }
}
// Update the meter only when the displayed percentage changes (not per render frame).
let engineHudPercent=-1;
function updateEngineHUD(v){
 const broken=engineLimp(v),percent=broken?0:round(100*engineCondition(v));
 if(percent===engineHudPercent)return;
 engineHudPercent=percent;
 const engine=$('engineCondition'),arc=$('engineConditionArc');
 const state=broken||percent===0?'limit':percent<40?'critical':percent<75?'moderate':'good';
 const label=broken?'Motor kaputt · Notlauf':state==='limit'?'Am Schadenslimit':state==='critical'?'Kritisch':state==='moderate'?'Beschädigt':'Gut';
 engine.setAttribute('data-engine-state',state);
 engine.setAttribute('aria-valuenow',String(percent));
 engine.setAttribute('aria-valuetext',percent+' % · '+label);
 engine.title='Motorzustand: '+percent+' % · '+label;
 arc.setAttribute('stroke-dashoffset',String(100-percent));
 $('enginePercent').innerHTML=percent+'<i>%</i>'
}
let kitHudKey='';
function updateKitHUD(v){
 const free=race?.index===0||race?.index===4,show=stage==='drive'&&free&&engineCondition(v)<=.45,key=show?(profile.repairKits||0)+(engineLimp(v)?'b':''):'';
 if(key===kitHudKey)return;kitHudKey=key;const el=$('repairKit');el.hidden=!show;if(!show)return;
 el.disabled=!(profile.repairKits>0);el.dataset.broken=engineLimp(v);
 $('repairKitText').textContent=profile.repairKits>0?'Notfall-Kit × '+profile.repairKits:'Kein Kit · Werkstatt'
}
function updatePursuitHUD(){
 const p=race.pursuit;$('pursuitStats').hidden=!p;if(!p)return;
 const set=(id,value)=>{const field=$(id);if(field.textContent!==value)field.textContent=value};
 set('pursuitTime',pursuitClock(pursuitTime(p)));set('pursuitWrecks',String(p.wrecks));set('pursuitBounty',money(p.bounty));
 const fresh=elapsedSim-p.flashAt<1.8;$('bountyFlash').hidden=!fresh;
 if(fresh){set('bountyFlashPoints','+'+money(p.flashSum));set('bountyFlashLabel',p.flash)}
}
let weatherHudIcon='',roadHudState='';
function updateWorldReadout(){
 const live=currentWorldStatus(),road=roadCondition(player),symbol=weatherSymbol(live);
 if(symbol!==weatherHudIcon){weatherHudIcon=symbol;$('weatherIcon').setAttribute('href','#'+symbol)}
 if(road.state!==roadHudState){roadHudState=road.state;$('roadState').setAttribute('data-road',road.state)}
 for(const [id,value] of [['liveWeather',live.weather],['liveTime',live.time],['liveSeason',live.season],['ground',road.text]]){const field=$(id);if(field&&field.textContent!==value)field.textContent=value}
}
function updateHUD(){
 updateSignalHUD();
 if(!race||!isPlaying())return;
 const r=race,v=player,run=r.run,pt=r.targets[r.cp],speed=round(v.speed*3.6);
 $('kmh').textContent=String(speed).padStart(3,'0');
 const gear=profile.manualShift&&v.gear!==-1?(v.manualGear??(v.gear||1)):v.gear;
 $('gear').textContent=gear===-1?'R':gear===0||!profile.manualShift&&v.speed<.3?'N':gear;
 $('gear').title=profile.manualShift?'Manuelle Schaltung (Bild auf/ab)':'Automatik';
 $('dials').classList.toggle('manualShift',profile.manualShift);
 const shifts=$('touchShift');if(shifts)shifts.hidden=!profile.manualShift;
 $('revs').firstElementChild.style.transform='scaleX('+clamp(v.rpm)+')';$('dials').classList.toggle('shiftCue',v.rpm>.91&&v.throttle>.35);
 updateEngineHUD(v);updateKitHUD(v);
 $('nitroFill').style.transform='scaleX('+v.nitro/v.spec.nitro+')';
 updateWorldReadout();
 $('district').textContent=zone(v.x,v.z);
 const theme=navigationTheme(),mapThemeLabel=$('mapThemeIndicator');if(mapThemeLabel.textContent!==(theme==='day'?'TAG':'NACHT'))mapThemeLabel.textContent=theme==='day'?'TAG':'NACHT';
 $('modeLabel').textContent=run.badge;
 $('eventName').textContent=r.index===0?models[v.id].name:run.name;
 let met='',nav='';
 if(r.index===0)met='<span>'+(v.refueling?'Nitro wird aufgefüllt':(r.distance/1000).toFixed(1).replace('.',',')+' km')+'</span><strong>'+money(profile.credits)+' CR</strong>';
 if(isCircuitRace(r.index))met='<span>'+place()+' / 4</span><strong>'+timeLabel(r.t)+'</strong>';
 if(isRallyRace(r.index))met='<strong>'+timeLabel(r.t)+'</strong><span>Ziel '+timeLabel(r.run.limit).split('.')[0]+'</span>';
 if(r.index===3)met='<strong>'+money(floor(r.drift))+' / 6.000</strong><span>'+max(0,Math.ceil(90-r.t))+' s</span>';
 if(r.index===4) {
   met='<span>'+round(r.gap??16)+' m</span><strong>'+max(0,Math.ceil(110-r.t))+' s</strong>';
   nav=''
 }
 if(!pt&&waypoint&&r.index===0){
   const navPlan=currentNavigation();
   if(navPlan){const next=navPlan.next||navPlan.pin.p,rel=angle(atan2(next.x-v.x,v.z-next.z)-v.a);
     nav='<i style="transform:rotate('+rel+'rad)"></i><span>'+navPlan.pin.name+' · '+navigationDistanceText(navPlan.activeDistance)+'</span>'}
 }
 if(pt){
   const rel=angle(atan2(pt.x-v.x,v.z-pt.z)-v.a);
   nav='<i style="transform:rotate('+rel+'rad)"></i><span>'+(r.reverse>1.6?'Tor verpasst':r.cp===r.targets.length-1?'Ziel':'Tor '+(r.cp+1)+' / '+r.targets.length)+' · '+Math.ceil(dist2(pt,v))+' m</span>';
   if(r.reverse>3.5&&!document.body.classList.contains('touch'))nav+=' <kbd>R</kbd>'
 }
 const heat=$('wanted'),shop=nearPaint(v);
 heat.hidden=!r.wanted;
 if(r.wanted){
   const state=r.held>.3?'capture':r.paintProgress>0?'paint':r.seen?'seen':'search';
   const stateLabel={capture:'Festnahme',paint:'Lackierung',seen:'Sichtkontakt',search:'Suche'}[state];
   const level=String(r.wanted);
   heat.dataset.state=state;
   if(heat.dataset.level!==level){
     heat.dataset.level=level;
     $('stars').innerHTML=Array.from({length:HEAT_MAX},(_,i)=>'<span class="'+(i<r.wanted?'lit':'empty')+'">'+(i<r.wanted?'★':'☆')+'</span>').join('');
     $('stars').setAttribute('aria-label','Fahndungsstufe '+r.wanted+' von '+HEAT_MAX)
   }
   heat.setAttribute('aria-label','Fahndung '+level+' von '+HEAT_MAX+' · '+stateLabel);
   const known=r.lastSeen,mark=state==='capture'?'lockIcon':state==='paint'?'wrench':r.seen?'eyeIcon':'targetIcon';
   const intel=$('policeIntel'),markup=icon(mark)+(known?'<span class="knownCar" style="--knownPaint:'+(known.color||paints[known.paint])+'">'+icon('carIcon')+'<i></i></span>':'')+(helicopter?'<span title="Luftunterstützung">'+icon('heliIcon')+'</span>':'')+(helicopter?.covered?'<span title="Überdacht">'+icon('shelterIcon')+'</span>':'');
   if(intel.innerHTML!==markup)intel.innerHTML=markup;
   intel.title=stateLabel+(known?' · '+known.district+' · '+models[known.model]?.name:'');
   intel.setAttribute('aria-label',intel.title);
   const nearestShop=paintShops.reduce((a,s)=>dist2(s,v)<dist2(a,v)?s:a,paintShops[0]);
   const rel=angle(atan2(nearestShop.x-v.x,v.z-nearestShop.z)-v.a);
   const paintNav=$('shopDistance');paintNav.innerHTML=icon('wrench')+'<i style="transform:rotate('+rel+'rad)"></i>';
   paintNav.title=nearestShop.name+' · '+round(dist2(nearestShop,v))+' m';
   paintNav.setAttribute('aria-label',paintNav.title);
   const progress=state==='paint'?r.paintProgress/2.2:state==='capture'?r.held/4:state==='seen'?(r.index===0?heatProgress(r):0):r.index===4?r.away/6:r.escapeClock/searchDuration(r.wanted);
   $('wantedBar').firstElementChild.style.transform='scaleX('+clamp(progress)+')';
   updatePursuitHUD()
 }

 $('jumpHud').hidden=v.air<=0;
 if(v.air>0)$('jumpHud').textContent='SPRUNG  '+round(v.jumpDist)+' m  ·  '+v.air.toFixed(1)+' m hoch';
 $('metrics').innerHTML=met;$('navInfo').innerHTML=nav;
 $('paceNote').innerHTML=pt&&isRallyRace(r.index)?paceCall():'';
 const spot=nearbyEvent();
 $('localEvent').hidden=!spot||v.speed>12;
 if(spot)$('localEvent').innerHTML=icon('raceFlag')+'<span>'+runs[spot.id].name+'</span><kbd>Enter</kbd>';
 let big=stage==='count',show=big||message.left>0;
 $('notice').hidden=!show;$('notice').className=big?'countdown':'';
 if(show){
   $('notice').firstElementChild.textContent=big?Math.ceil(r.count):message.text;
   $('notice').lastElementChild.textContent=big?run.name:message.sub
 }
 $('combo').innerHTML=r.chain>5?money(r.chain)+' DRIFT <b>×'+r.mult.toFixed(1).replace('.',',')+'</b>':'';
 $('keyHint').style.opacity=r.t<9?'1':'0';
 if(!highRefresh()||wall-(lastMapUpdate||0)>.085){renderMap(mini);lastMapUpdate=wall}
}
let settingsPreviewAt=-1;
// Frame rate shown in the settings while the preview runs at full speed.
const previewRate={text:'– FPS',level:'',frames:0,since:0};
function samplePreviewRate(time){
 const p=previewRate;if(!p.since){p.since=time;p.frames=0;return}p.frames++;const span=time-p.since;if(span<500)return;
 const fps=round(1000*p.frames/span);p.text=fps+' FPS · '+(span/p.frames).toFixed(1)+' ms';p.level=fps>=refreshHint*.87?'good':fps>=refreshHint*.60?'mid':'low';p.since=time;p.frames=0;
 const out=$('previewFps');if(out){out.textContent=p.text;out.className=p.level}
}
const held={dt:0,fx:0,real:0};
function frame(time){
 frameId=requestAnimationFrame(frame);
 if(typeof policeRadioFrame==='function')policeRadioFrame();
 if(document.hidden){if(gameBenchmark)gameBenchmark.last=null;prevFrame=0;return}
 if(gameBenchmark&&(!menuBox.hidden||!['drive','count','garage'].includes(stage)))gameBenchmark.last=null;
 const realDt=prevFrame?(time-prevFrame)/1000:0;let dt=clamp(realDt,0,.105);prevFrame=time;
 if(stage!=='photo')wall+=dt;
 if(perfProbe){padState();if(sampleFpsProbe(time))return;}
 const submitted=clockMs();
 tuneFrameRate(dt,menuBox.hidden&&(isPlaying()||stage==='garage'));
 if(tipTimer>0){tipTimer-=dt;if(tipTimer<=0)$('tip').hidden=true}
 if(rendering)return;
 const input=readInput(),live=liveSettingsActive();
 if(live&&!gpu){withRenderer(()=>{forceTiles=true;settingsPreviewAt=-1});return}
 if(!live){settingsPreviewAt=-1;previewRate.since=0}
 const fps=$('fpsHud');fps.hidden=profile.fps===false||!(isPlaying()||stage==='garage');
 const timings=$('gpuTimingHud');timings.hidden=!(profile.gpuTiming===true&&(isPlaying()||stage==='garage')&&menuBox.hidden);
 if(!timings.hidden&&(time-(timingsAt||0)>250||!timings.textContent)){timingsAt=time;timings.textContent=gpu?.gpuTimingText?.()||'GPU-Profil · WebGL benötigt'}
 if(!fps.hidden){
   if(!fpsSince){fpsSince=time;fpsFrames=0}else ++fpsFrames;
   if(time-fpsSince>=500){
     currentFps=round(1000*fpsFrames/max(1,time-fpsSince));fpsFrames=0;fpsSince=time;
     fps.textContent=currentFps+' FPS'+(measuredCadence?' · ~'+measuredCadence+' Hz':'');fps.className=currentFps>=refreshHint*.87?'good':currentFps>=refreshHint*.60?'mid':'low';fps.title=(gpu?.fallback?'Canvas-Kompatibilitätsmodus':typeof webgpuFrameActive==='function'&&webgpuFrameActive()?'WebGL + WebGPU':'WebGL')+' · Browser-Takt (geschätzt) '+measuredCadence+' Hz · Render-Skalierung '+round(renderScale*100)+' % · '+$('world').width+' × '+$('world').height+' px · AA '+(gpu?.fallback?'Canvas':gpu?.aaUnavailable||gpu?.aaFailed?'Aus':['Aus','FXAA','FXAA Hoch',gpu?.temporalInUse?'TAA 2F':'FXAA Hoch'][activeAA()])+' · CPU '+submitMs.toFixed(1)+' ms · '+terrainStreamingLabel()
   }
 }else {fpsSince=0;fpsFrames=0;}
 let effectsDt=0;
 if(isPlaying()){
   // The pursuit clock runs in real time, also during slow motion.
   if(race?.pursuit&&race.wanted&&stage==='drive')race.pursuit.time+=clamp(realDt,0,2);
   const timeScale=advanceCinematic(dt);
   accumulator+=dt*timeScale;
   while(accumulator>=STEP){captureRenderPose(player);tick(STEP,input);accumulator-=STEP}
   if(!isPlaying())return;
   message.left-=dt;saveDelay+=dt;
   if(saveDelay>14){saveDelay=0;saveGame()}
   if(time-lastUi>=42){lastUi=time;updateHUD();audioMix(input)}
   if(stage==='drive')effectsDt=dt*timeScale
 }
 if(!live&&(!menuBox.hidden||stage==='paused'||stage==='result'))return;
 if(live)settingsPreviewAt=time;
 if(!live&&(stage==='events'||stage==='home')){
   if(time-lastUi<32)return;
   let step=clamp((time-lastUi)/1000,0,.09);lastUi=time;brush.clearRect(0,0,width,heightPx);
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)wind(step,true);
   return
 }
 if(!gpu)return;
 if(typeof prepareWebGPUFrame==='function')prepareWebGPUFrame(time);
 if(typeof webgpuMustWait==='function'&&webgpuMustWait()){
   // Driving goes on, only this picture is skipped; its time is handed on.
   held.dt+=dt;held.fx+=effectsDt;held.real+=realDt;if(!fps.hidden&&fpsFrames>0)fpsFrames--;return
 }
 dt=min(.105,dt+held.dt);effectsDt=min(.105,effectsDt+held.fx);const pictureDt=realDt+held.real;held.dt=held.fx=held.real=0;
 const shop=stage==='garage',restorePhotoCondition=stage==='photo'?applyPhotoCondition(player):null;
 const restorePose=!gpu.fallback&&isPlaying()?smoothRenderPose(player,accumulator/STEP):null;
 try{
   if(effectsDt>0)stepFx(effectsDt);
   if(gpu.fallback){gpu.render(live?0:dt,live?{}:input,shop);if(stage==='photo'||live){brush.clearRect(0,0,width,heightPx)}}
   else {let cam=render3D(live?0:dt,live?{}:input,stage==='drive'?effectsDt:dt);if(stage==='photo'||live){brush.clearRect(0,0,width,heightPx)}else if(!highRefresh()||overlayAt<0||wall-overlayAt>=1/60-.001){overlays(cam,dt,shop);overlayAt=wall}}
   if(typeof presentWebGPU==='function')presentWebGPU();
   if(live)samplePreviewRate(time);
   // Only start saved WebGPU/HDR effects after stable WebGL frames, not during initialization.
   if(!gpu.fallback&&!graphicsSafety&&profile.webgpu&&!webGPUAutoTried&&++webGPUWarmup>=30){webGPUAutoTried=true;if(typeof setWebGPU==='function'&&(typeof gpuPostState==='undefined'||!gpuPostState))setWebGPU(true)}
   if(stage==='photo'&&photoCapture)exportPhoto();
   if(!live&&shop&&time-lastUi>80){lastUi=time;audioMix(input)}
   const spent=clockMs()-submitted;if(spent>=0)submitMs=submitMs*.88+spent*.12;sampleGameBenchmark(time,spent);
   const measured=!live&&menuBox.hidden&&(isPlaying()||shop);relieveGraphicsSafety(measured?dt:0);if(typeof gfxFrame==='function')gfxFrame(pictureDt,spent,measured)
 }catch(e){
   if(!gpu.fallback){const lost=gpu.gl?.isContextLost?.();if(!lost)console.warn('3D',e);gfxNote('Fehler','3D-Bild'+(lost?' (Kontext verloren)':'')+': '+(e?.message||e)+' · '+String(e?.stack||'').split('\n').slice(1,4).map(s=>s.trim().replace(/https?:\S*\//g,'')).join(' < '),true);useFallback(lost?$('world'):null);tip('Kompatibilitätsmodus aktiv.')}
   else {console.error(e);home();tip('Die Strecke konnte nicht angezeigt werden.')}
 }finally{restorePose?.();restorePhotoCondition?.()}
}
function boot(){
 if(typeof initDiagnostics==='function')initDiagnostics();
 mobilePerf=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0&&innerWidth<1024;
 resetPerformance();
 if(profile.touch??(matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0&&innerWidth<1024))document.body.classList.add('touch');
 document.querySelectorAll('.fullBtn').forEach(b=>b.hidden=!(document.fullscreenEnabled||document.webkitFullscreenEnabled));
 installCamera($('world'));refreshBalance();resizeGame();applyVisualFilter();
 frameId=requestAnimationFrame(frame)
}
boot();
