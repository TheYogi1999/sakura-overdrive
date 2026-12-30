'use strict';
let cameraMode=0,followYaw=0,cameraTurn=0,cameraTilt=0,focusDelay=0,lookingBack=false,zoom=1,garAngle=2.46,garTilt=.32;
let garageView=null,forceTiles=true,showControls=false;
// The fixed 120 Hz physics state remains untouched outside the render pass.
// Sample the previous tick and render a fractional pose at arbitrary refresh
// rates, so a frame containing zero or two steps never jumps the follow camera.
const renderPoseKeys=['x','y','z','a','speed','pitch','roll','heave','flightPitch','bodyPitch','steer','spin','rearSpin','frontSpin','boostVisual','hit'];
const previousRenderPose=new Float64Array(renderPoseKeys.length),currentRenderPose=new Float64Array(renderPoseKeys.length);
let renderPoseOwner=null,renderPoseStage='',renderPoseFlip=null,renderPoseReady=false,cameraShakeLevel=0,cameraBoom=1;
function resetRenderPose(){renderPoseOwner=null;renderPoseReady=false;cameraShakeLevel=0;cameraBoom=1}
function captureRenderPose(v){
 if(!v)return;
 renderPoseOwner=v;renderPoseStage=stage;renderPoseFlip=v.flip;renderPoseReady=true;
 for(let i=0;i<renderPoseKeys.length;i++)previousRenderPose[i]=v[renderPoseKeys[i]]
}
function smoothRenderPose(v,alpha){
 if(!renderPoseReady||v!==renderPoseOwner||stage!==renderPoseStage||v.flip!==renderPoseFlip||v.flip||!Number.isFinite(alpha))return null;
 const p=previousRenderPose;
 // Reset, teleport, and collision flip transitions must snap to the new state.
 if(hypot(v.x-p[0],v.y-p[1],v.z-p[2])>2.5||abs(angle(v.a-p[3]))>.70){renderPoseReady=false;return null}
 const k=clamp(alpha,0,1);
 for(let i=0;i<renderPoseKeys.length;i++){
   const key=renderPoseKeys[i],value=v[key];currentRenderPose[i]=Number.isFinite(value)?value:NaN;
   if(!Number.isFinite(value)||!Number.isFinite(p[i]))continue;
   v[key]=key==='a'?angle(p[i]+angle(value-p[i])*k):mix(p[i],value,k)
 }
 return ()=>{for(let i=0;i<renderPoseKeys.length;i++)if(Number.isFinite(currentRenderPose[i]))v[renderPoseKeys[i]]=currentRenderPose[i]}
}

let droneMode=false,droneX=0,droneY=0,droneZ=0,droneSpeed=16;
let photoYaw=0,photoTilt=.29,photoDistance=7.2,photoCapture=false,photoFov=.72,photoReturn='drive';
let photoCondition={clean:false,repair:false};
const photoDamageKeys=['damage','frontDamage','rearDamage','leftDamage','rightDamage','steerDamage'];
function photoServiceCanCommit(){return !!race&&race.index===0&&!race.wanted&&photoReturn==='drive'}
function refreshPhotoService(){
 const clean=$('photoClean'),repair=$('photoRepair'),status=$('photoServiceStatus');
 clean.classList.toggle('selected',photoCondition.clean);clean.setAttribute('aria-pressed',String(photoCondition.clean));
 repair.classList.toggle('selected',photoCondition.repair);repair.setAttribute('aria-pressed',String(photoCondition.repair));
 clean.title=photoCondition.clean?'Reinigung rückgängig machen':'Auto reinigen';
 repair.title=photoCondition.repair?'Reparatur rückgängig machen':'Auto reparieren';
 status.textContent=photoServiceCanCommit()?'Freie Fahrt · Beim Verlassen übernehmen':'Nur fürs Foto · Fahrzustand bleibt erhalten';
}
function invalidatePhotoCondition(){
 // Frozen time must not keep the previous damaged silhouette or lamp shadow.
 if(gpu&&!gpu.fallback){gpu.shadowVP=null;gpu.shadowOrigin=null;gpu.headCache=null}
}
function togglePhotoCondition(kind){
 if(stage!=='photo'||!Object.hasOwn(photoCondition,kind))return;
 photoCondition[kind]=!photoCondition[kind];refreshPhotoService();invalidatePhotoCondition()
}
function applyPhotoCondition(v){
 // Temporarily override all render inputs, including dynamic headlamp
 // anchors and the damage pass, without ever modifying race state.
 if(stage!=='photo'||(!photoCondition.clean&&!photoCondition.repair))return null;
 const keys=[...(photoCondition.clean?['dirt','bodyWet']:[]),...(photoCondition.repair?photoDamageKeys:[])],previous=keys.map(k=>v[k]);
 if(photoCondition.clean)serviceVehicle(v,'clean');
 if(photoCondition.repair)serviceVehicle(v,'repair');
 return ()=>{for(let i=0;i<keys.length;i++)v[keys[i]]=previous[i]}
}
function enterPhoto(){
 if(!race||!gpu||!['drive','count','paused'].includes(stage))return;
 photoReturn=stage==='paused'?lastStage:stage;droneMode=false;closeDialog();stage='photo';$('droneToggle').textContent='Drohne';photoYaw=player.a+PI;photoTilt=.29;photoDistance=7.2;photoCapture=false;photoFov=.72;releaseKeys();resetCinematic();document.body.classList.add('photoMode');$('photoControls').hidden=false;photoCondition={clean:false,repair:false};refreshPhotoService();audioMix();
}
function exitPhoto(){
 if(stage!=='photo')return;
 if(photoServiceCanCommit()){if(photoCondition.clean)serviceVehicle(player,'clean');if(photoCondition.repair)serviceVehicle(player,'repair')}
 photoCondition={clean:false,repair:false};invalidatePhotoCondition();
 stage=photoReturn;photoCapture=false;document.body.classList.remove('photoMode');$('photoControls').hidden=true;releaseKeys();resetView();audioMix();
}
function toggleDrone(){
 if(stage!=='photo')return;
 const c=photoCamera(player,0,{});droneMode=!droneMode;if(droneMode){droneX=c.eye[0];droneY=max(c.eye[1]+6,player.y+8);droneZ=c.eye[2];photoYaw=atan2(player.x-droneX,droneZ-player.z);photoTilt=.28}
 const b=$('droneToggle');if(b)b.textContent=droneMode?'Drohne aktiv':'Drohne';tip(droneMode?'Drohne: WASD / Stick, Q/E drehen, R/F Höhe':'Orbit-Kamera')
}
function droneMove(dx,dy,dz){
 droneX=clamp(droneX+cos(photoYaw)*dx+sin(photoYaw)*dz,-1020,1020);
 droneZ=clamp(droneZ+sin(photoYaw)*dx-cos(photoYaw)*dz,-1020,1020);
 droneY=clamp(droneY+dy,height(droneX,droneZ)+.8,height(droneX,droneZ)+180)
}
function photoCamera(v,dt,input={}){
 photoYaw+=(input.look||0)*dt*1.7;photoTilt=clamp(photoTilt+(input.lookY||0)*dt*.7,droneMode?-.55:.03,droneMode?1.52:1.24);
 if(droneMode){
   const step=dt*droneSpeed*(input.boost?2.5:1);
   droneMove((input.steer||0)*step,((input.droneUp||0)-(input.droneDown||0))*step,(input.gas-input.brake||0)*step);
   return {eye:[droneX,droneY,droneZ],target:[droneX+sin(photoYaw)*cos(photoTilt)*30,droneY-sin(photoTilt)*30,droneZ-cos(photoYaw)*cos(photoTilt)*30],fov:photoFov,hide:false,inside:false,drone:true}
 }
 photoDistance=clamp(photoDistance+((input.brake||0)-(input.gas||0))*dt*8,2.8,24);
 const x=v.x+sin(photoYaw)*photoDistance*cos(photoTilt),z=v.z-cos(photoYaw)*photoDistance*cos(photoTilt);
 const y=max(v.y+1+photoDistance*sin(photoTilt),height(x,z)+.65);
 return {eye:[x,y,z],target:[v.x,v.y+.80,v.z],fov:photoFov,hide:false,inside:false}
}
function exportPhoto(){
 photoCapture=false;
 try{
   let canvas=typeof gpuPostState!=='undefined'&&gpuPostState&&!gpuPostState.canvas.hidden?gpuPostState.canvas:$('world');
   if(profile.visualFilter&&!filmLookActive()){const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;const ctx=copy.getContext('2d');ctx.filter=visualFilterCSS[profile.visualFilter]||'none';ctx.drawImage(canvas,0,0);canvas=copy}
   canvas.toBlob(blob=>{if(!blob){tip('Foto konnte nicht gespeichert werden.');return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Sakura-Overdrive-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);tip('Foto gespeichert')},'image/png');
 }catch{tip('Foto konnte nicht gespeichert werden.')}
}

const cameraNames=['Verfolger','Weitwinkel','Motorhaube','Cockpit'];
function resetView(){resetRenderPose();if(typeof resetCinematic==='function')resetCinematic();followYaw=player.a;cameraTurn=0;cameraTilt=0;focusDelay=0;forceTiles=true;lookingBack=false;zoom=1}
function nextCamera(){resetCinematic();cameraMode=(cameraMode+1)%4;resetView();note(cameraNames[cameraMode],'Kamera',1)}
function orbit(dx,dy){
 if(stage==='photo'){photoYaw+=dx*.009;photoTilt=clamp(photoTilt+dy*.006,droneMode?-.55:.03,droneMode?1.52:1.24)}
 else if(stage==='garage'){if(typeof previewAngle!=='undefined')previewAngle=null;garAngle+=dx*.009;garTilt=clamp(garTilt+dy*.006,.08,.94)}
 else {cameraTurn=angle(cameraTurn+dx*.0081);cameraTilt=clamp(cameraTilt+dy*.0047,-.65,.92);focusDelay=1.7}
}
// Short reversible camera move with explicit terrain/wall avoidance.
// Physics continues in slow motion; it is not a replay or a scripted teleport.
function cinematicCamera(base,hero){
 const c=cinematic;if(!c||stage!=='drive'||!cinematicEnabled())return base;
 const v=c.target;if(!v||!Number.isFinite(v.x+v.y+v.z))return base;
 const p=clamp(c.age/c.duration),fade=smooth(0,.17,p)*(1-smooth(.68,1,p));
 const block=c.kind==='block',bearing=c.heading+c.side*(block?.62+.62*p:c.kind==='police'?1.17+1.02*p:1.55-.93*p);
 const radius=block?8.2+.8*p:c.kind==='police'?8.1+1.3*p:7.3+1.8*p;
 const aim=[v.x,v.y+1.0,v.z],want=[v.x+sin(bearing)*radius,v.y+(block?1.15+1.1*p:2.1+1.8*p),v.z-cos(bearing)*radius];
 // Keep the cinematic shot outside walls or steep terrain.
 let safe=1;
 for(let i=1;i<=14;i++){
   const t=i/14,x=mix(aim[0],want[0],t),z=mix(aim[2],want[2],t);
   if(solidPointBlocked(x,mix(aim[1],want[1],t),z,.35)){safe=max(.25,(i-1)/14);break}
 }
 const ex=mix(aim[0],want[0],safe),ez=mix(aim[2],want[2],safe),ey=max(mix(aim[1],want[1],safe),height(ex,ez)+1.1);
 const cinematicEye=[ex,ey,ez],target=[aim[0],aim[1],aim[2]];
 if(c.kind==='police'&&dist2(v,hero)<14){target[0]=mix(v.x,hero.x,.19);target[2]=mix(v.z,hero.z,.19)}
 const eye=base.eye.map((x,i)=>mix(x,cinematicEye[i],fade)),focus=base.target.map((x,i)=>mix(x,target[i],fade));
 // Interpolated camera must not pass through the vehicle during the transition.
 if(fade>.12){const dx=eye[0]-v.x,dz=eye[2]-v.z,d=hypot(dx,dz);if(d<3.2){const a=d>.05?atan2(dx,-dz):bearing;eye[0]=v.x+sin(a)*3.2;eye[2]=v.z-cos(a)*3.2}
  eye[1]=max(eye[1],height(eye[0],eye[2])+1.0)}
 return {...base,eye,target:focus,fov:mix(base.fov,.79,fade),hide:fade<.1&&base.hide,inside:fade<.1&&base.inside};
}
function cameraFor(v,dt,input={}){
 const x=v.x,y=v.y,z=v.z,ar=sceneAspect(gpu.gl);
 if(stage==='photo')return photoCamera(v,dt,input);
 if(v.showroom){
   if(input.look||input.lookY){garAngle+=(input.look||0)*dt*2.1;garTilt=clamp(garTilt+(input.lookY||0)*dt*.8,.08,.94)}
   if(typeof previewAngle!=='undefined'&&previewAngle!=null)garAngle+=angle(previewAngle-garAngle)*min(1,dt*7);
   const mobile=ar<=1;
   const d=mobile?max(6.4,4.55/ar):max(6.45,9.4/ar);
   return {eye:[x-sin(garAngle)*d*cos(garTilt),y+.76+d*sin(garTilt),z+cos(garAngle)*d*cos(garTilt)],target:[x,.71,z],fov:.775,shift:mobile?0:-.294,shiftY:mobile?.315:0}
 }
 const t=input.look||0;
 if(t||input.lookY){cameraTurn=angle(cameraTurn+t*dt*2.8);cameraTilt=clamp(cameraTilt+(input.lookY||0)*dt*.85,-.65,.92);focusDelay=.4}
 if(focusDelay>0)focusDelay-=dt;else {cameraTurn=expTo(cameraTurn,0,5.2,dt);cameraTilt=expTo(cameraTilt,0,4.6,dt)}
 const heading=v.a;
 const travel=v.speed>2&&v.u>=0?atan2(v.vx,-v.vz):heading;
 const wish=heading+angle(travel-heading)*clamp(v.speed/22)*.41;
 followYaw=angle(followYaw+angle(wish-followYaw)*(1-Math.exp(-dt*6.7)));
 const back=input.back||lookingBack;
 const cockpit=cameraMode>=2&&!back&&(cameraMode===3||abs(cameraTurn)<.47);
 const a=(cockpit?v.a:followYaw)+cameraTurn+(back?PI:0);
 // Preserve a light physical impact response, but avoid high-frequency
 // full-screen vibration (especially at lower display refresh rates).
 const shakeTarget=stage==='drive'?clamp((v.hit||0)*.095+(v.speed||0)*.000075*(v.ground||0),0,.075):0;
 cameraShakeLevel=expTo(cameraShakeLevel,shakeTarget,13,dt);
 const shake=cameraShakeLevel;
 const extra=clamp(1/ar-.66,0,.94);
 let cam;
 if(cockpit){
   const hood=cameraMode===2;
   if(!hood){
     const frame=vehicleBodyFrame(v),C=cockpitLayout(v),local=C.eye.slice();
     local[1]+=shake*.12*cos(wall*32);local[0]+=shake*.09*sin(wall*25);
     const turn=clamp(cameraTurn,-1.10,1.10),tilt=clamp(cameraTilt,-.34,.48);
     const eye=transform(frame,local),target=transform(frame,[local[0]+20*sin(turn),local[1]-.98-16*tilt,local[2]-20*cos(turn)]);
     cam={eye,target,fov:1.14+extra*.25,hide:true,inside:true}
   }else{
     let eye=[x+sin(heading)*.9,y+1.235+shake*.25*cos(wall*32),z-cos(heading)*.9];
     let tx=x+sin(a)*20,tz=z-cos(a)*20;
     cam={eye,target:[tx,mix(y,driveHeight(tx,tz,y),.72)+.34-17*cameraTilt,tz],fov:1.13+extra*.24,hide:true,inside:false}
   }
 }else{
   let heightOver=(cameraMode===1?4.34:2.82)+extra*.94;
   const covered=parkingCover(x,z,y),boost=v.boostVisual||0;
   let d=((cameraMode===1?10.25:6.74)+extra*2.79)*zoom*(1+.046*boost);
   if(covered||v.garageHidden){d=min(4.8,d);heightOver=min(heightOver,1.9)}
   let tilt=clamp(Math.asin(clamp((heightOver-.9)/d,.05,.9))+cameraTilt,.053,1.28);
   const cy=cos(a),sy=sin(a);
   let sx=x-sy*d*cos(tilt),sz=z+cy*d*cos(tilt);
   // Retract the boom in front of solid walls instead of looking through them.
   let safe=1;
   for(let i=1;i<=12;i++){
     let k=i/12,tx=mix(x,sx,k),tz=mix(z,sz,k);
     if(solidPointBlocked(tx,y+.85+d*sin(tilt)*k,tz,.32)){safe=max(.22,(i-.85)/12);break}
   }
   // Retract immediately to avoid clipping, but extend smoothly rather than
   // oscillating at every seam of the viaduct parapet.
   cameraBoom=safe<cameraBoom?safe:expTo(cameraBoom,safe,5.8,dt);safe=cameraBoom;
   let ex=mix(x,sx,safe),ez=mix(z,sz,safe),ey=max(y+.89+d*sin(tilt)*(.7+.3*safe),height(ex,ez)+.82);
   const rise=clamp(driveHeight(x+sy*8,z-cy*8,y)-y,-2.4,2.4);
   if(covered)ey=min(ey,covered.top-.78);
   let eye=[ex+shake*sin(wall*37),ey+shake*cos(wall*29),ez],lookDist=2.35*max(.1,cos(tilt));
   cam={eye,target:[x+sy*lookDist,y+1.346+rise*.18+max(0,-cameraTilt-.10)*d*2.2,z-cy*lookDist],fov:.947+extra*.28+(cameraMode===1?.055:0)};
 }
 cam.fov=clamp(cam.fov*((profile.fov||55)/55)+clamp(v.speed/76)*.132+(v.boostVisual||0)*.047,.55,1.7);return cinematicCamera(cam,v)
}
// Shadow-only render, without the player's own body, ghost, UI, lights or
// particles. Other cars and trailers keep their actual animated transforms.
function drawHeadlightCasters(hero,eye,dir){
 drawHeadlightTerrain(eye,dir);
 for(const v of opponents){
   if(v===hero||v.ghost||v.finished)continue;
   if(headShadowBounds(v.x,v.z,v.truck?10:3,eye,dir,70)||
      v.trailer&&headShadowBounds(v.trailer.x,v.trailer.z,8,eye,dir,70))renderVehicle(v,true)
 }
}
function render3D(dt,input,effectsDt=dt){
 const shop=stage==='garage',hero=shop?garageView:player;
 if(!shop){
   hero.tune=profile.cars[hero.id];
   for(let o of opponents)if(!o.tune)o.tune={...standard(o.id),paint:o.paint??0,neon:5}
 }
 const cam=cameraFor(hero,dt,input);
 if(!shop){chooseTiles(cam,hero,forceTiles);forceTiles=false;if(stage!=='photo'&&typeof advanceFoliage==='function')advanceFoliage(effectsDt,hero)}
 gpu.drawScene(cam,hero,(shadow,shadowView)=>{
   // Static cascades never contain moving cars; otherwise a stale silhouette
   // would remain in the environment map even after redrawing the car map.
   if(shadow==='static'||shadow==='far'){
     if(!shop)drawTerrain(shadow,shadowView);else if(shadow==='static'&&studioCasters)gpu.draw(studioCasters);
     return
   }
   if(shadow==='vehicles'){
     if(!shop)for(const v of opponents){
       if(v.finished||v.ghost)continue;
       const reach=shadowView.reach,range=reach*1.8+12;
       const inside=(o,r)=>{
         if(dist2(o,hero)>range+r)return false;
         const clip=transform(shadowView.vp,[o.x,(o.y??hero.y)+1,o.z]),margin=r/reach;
         return abs(clip[0])<1+margin&&abs(clip[1])<1+margin
       };
       if(inside(v,v.truck?6:3)||v.trailer&&inside(v.trailer,9))renderVehicle(v,true)
     }
     renderVehicle(hero,true,!!cam.hide);
     if(!shop)renderHelicopter(cam,true);
     return
   }
   if(shop){
     if(!shadow){gpu.draw(showFloor);gpu.draw(studioCeiling)}else if(studioCasters)gpu.draw(studioCasters)
   }else {
     drawTerrain(shadow);
     if(!shadow){
       if(typeof drawMeadow==='function')drawMeadow();
       streetLightPass();
       drawMarks();
       if(profile.line!==false&&race?.targets?.length)drawRacingLine(hero);
       else if(race?.index===0)drawNavigationGuide(hero);
       if(race?.targets?.length){
         for(let i=race.cp;i<min(race.cp+3,race.targets.length);i++){
           let p=race.targets[i];
           if(dist2(hero,p)<270)gpu.draw(i===race.targets.length-1?finishModel:gateModel,matrix(p.x,height(p.x,p.z),p.z,p.a))
         }
       }
     }
     if(!shadow&&ghost?.visible&&dist2(hero,ghost)<205)renderVehicle(ghost,false);
     const planes=shadow?null:frustumPlanes(gpu.vp);
     for(let v of opponents)if(!v.finished&&(v===cinematic?.target||dist2(v,hero)<(shadow?78:v.traffic?164:226))){
       if(planes&&vehicleOutside(v,planes)){
         // Outside the picture: only its lamps may still reach into the view.
         if(!v.truck&&v.body&&dist2(v,hero)<120)v.frame=vehicleBodyFrame(v);
         continue
       }
       renderVehicle(v,shadow)
     }
   }
   renderVehicle(hero,shadow,!!cam.hide);
   if(cam.inside&&!shadow)renderCockpit(hero);
   if(!shop)renderHelicopter(cam,shadow);
   if(!shop&&!shadow&&tunnelAt(hero.x,hero.z)<.15){if(typeof drawGroundLitter==='function')drawGroundLitter(cam);if(typeof drawFlyingLeaves==='function')drawFlyingLeaves(cam)}
   if(!shop&&!shadow&&typeof drawCrashFragments==='function')drawCrashFragments(cam);
   if(!shop&&!shadow&&!cam.hide&&typeof drawBoostJets==='function')drawBoostJets(cam);
   if(!shadow&&typeof drawWorldLights==='function')drawWorldLights(cam,shop);
   if(shop&&!shadow&&studioBeams&&effectiveBudget()<3){const g=gpu.gl;transparentBlend(g,'add');gpu.draw(studioBeams);endTransparent(g)}
   if(!shop&&!shadow&&typeof drawSmoke==='function')drawSmoke(cam);
   if(!shop&&!shadow&&typeof drawRain==='function')drawRain(cam)
 });
 return cam
}
