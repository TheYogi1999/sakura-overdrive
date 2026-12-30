'use strict';
// Fixed-step contact samples with sealed, bounded GPU batches and a live
// short strip right up to the wheel. No whole-map buffer rebuild every 170ms.
let skids=[],traces=null,trackStates=new WeakMap(),trackBatches=[],trackPending=[],trackSerial=0,trackGpu=null;
let trackRevision=0,renderedTrackRevision=-1,trackPruneClock=0,trackSnowLevel=null;
const TRACK_BATCH=320;
function clearTrackMeshes(){
 if(trackGpu&&!trackGpu.fallback){
   if(traces)trackGpu.remove(traces);
   for(const b of trackBatches)if(b.mesh)trackGpu.remove(b.mesh)
 }
 traces=null;trackBatches=[];trackGpu=null;renderedTrackRevision=-1
}
function resetTracks(keep=false){
 clearTrackMeshes();if(!keep){skids=[];trackSerial=0;if(typeof pressReset==='function')pressReset()}
 trackStates=new WeakMap();trackPending=skids.slice();trackPruneClock=0;trackSnowLevel=null;trackRevision++;
}
function trackHeight(x,z,y){
 const bare=bareTrackHeight(x,z,y),winter=typeof winterWeight==='function'?winterWeight():0;
 // The underlying road already contains snow height. Decals and leaves
 // use the same surface instead of switching between two competing skins.
 if(winter<=.001||bridgeDrivingHeight(x,z,y)!=null||parkingSurface(x,z,y))return bare;
 return bare+snowDepthAt(x,z)*winter
}
function bareTrackHeight(x,z,y){
 const airportY=airportPavementOffset(x,z);
 if(airportY!=null){
   const near=nearest(x,z);
   const access=near.r===airportAccess&&near.d<airportAccess.width*1.065?.122+airportAccess.id*.004:0;
   return airport.level+max(airportY,access)+.055;
 }
 const bridge=bridgeDrivingHeight(x,z,y);if(bridge!=null){const q=bridgeAt(x,z),j=junctionPad(x,z);return bridge+(j?.deckY!=null?junctionSurfaceOffset(j,x,z):.122+(q?roadLift(q.b.route):0))+.036}
 const garage=parkingSurface(x,z,y);if(garage)return garage.h+.185;if(parkingAt(x,z))return visualGround(x,z)+.17;
 const ramp=rampSurface(x,z);if(ramp)return height(x,z)+ramp.h+.046;
 const q=roundaboutAt(x,z,8);if(q){const surf=roundaboutPavement(x,z);if(surf!=null)return height(x,z)+(surf===2?.273:.205)}
 if(inPlaza(x,z))return height(plaza.x,plaza.z)+.213;
 const near=nearest(x,z);
 if(near.r&&near.d<near.r.width*(near.r.ground?1.10:1.065)){
   if(typeof gravelRoadVisualHeight==='function'){
     const exact=gravelRoadVisualHeight(x,z,near);if(Number.isFinite(exact))return exact+.042
   }
   return height(x,z)+(near.r.ground?.086:.122)+roadLift(near.r)+.036+roadRelief(x,z,near.r.ground?1:0)
 }
 if(landmarkPad(x,z))return height(x,z)+.129;
 const x0=floor(x/4)*4,z0=floor(z/4)*4,u=(x-x0)/4,v=(z-z0)/4;
 const a=height(x0,z0),b=height(x0,z0+4),c=height(x0+4,z0+4),d=height(x0+4,z0);
 return (v>=u?a*(1-v)+b*(v-u)+c*u:a*(1-u)+c*v+d*(u-v))+.039
}
function tyreDecalHeight(x,z,y){return trackHeight(x,z,y)+.028}
function trackMark(last,edge,x,z,d,mat,color){
 return {a:last.edge,b:edge,x,z,t:elapsedSim,color,mat,v0:last.dist,v1:last.dist+d}
}
function appendTrack(mark){
 mark.serial=++trackSerial;skids.push(mark);trackPending.push(mark);trackRevision++
}
function sampleTracks(v,ambient=false){
 if(typeof pressGrass==='function')pressGrass(v);
 if(!v||v.flip||v.air>0||v.speed<1.6&&!(v.burnout>.12)){if(v&&trackStates.has(v)){trackStates.delete(v);trackRevision++}return}
 const winter=winterWeight(),wetSnow=winter>.52||winter>.10&&biomeWeight(snowBasin,v.x,v.z)>.06,brake=v.brakeForce||(v.braking?.66:0),hand=!!v.handbrake,slide=v.drift||0,slip=v.slip||0;
 const burn=v.burnout>.12,active=brake>.29&&v.speed>5||hand&&v.speed>4||slide>.09||burn;
 if(ambient&&!active){trackStates.delete(v);return}
 let state=trackStates.get(v);if(!state){state=Array.from({length:4},()=>null);trackStates.set(v,state)}
 const shape=vehicleShape(v.id,v.tune||profile.cars[v.id]||standard(v.id));
 const sa=sin(v.a),ca=cos(v.a);
 for(let i=0;i<4;i++){
   const front=i<2,half=front?shape.frontHalf:shape.rearHalf,side=i%2===0?-1:1,zoff=(front?-1:1)*v.spec.base*.5;
   const x=v.x+ca*side*half-sa*zoff,z=v.z+sa*side*half+ca*zoff;
   const surfaceType=surface(x,z),loose=surfaceType!==0||wetSnow;
   if(burn&&(v.spec.drive==='FWD'?!front:v.spec.drive==='AWD'?false:front)){state[i]=null;continue}
   const strength=max(burn?.98:brake,hand&&!front?.96:0,slide*(front?.58:1));
   if(!loose&&!(active&&(strength>.24||slide>.11))){if(state[i]){state[i]=null;trackRevision++}continue}
   const mat=wetSnow?28:loose?27:26;
   const width=(v.id===4?.135:.112)*(front?shape.frontTyreScale:shape.rearTyreScale)*(wetSnow?2.05:loose?1.16:1)+(hand||slide>.13?min(.09,slip*.075):0);
   const orientation=v.a+(front?v.steer*.54:0);
   const edge=[-1,1].map(k=>{
      const xx=x+cos(orientation)*width*k,zz=z+sin(orientation)*width*k;
      return [xx,tyreDecalHeight(xx,zz,v.y),zz]
   });
   const last=state[i],d=last?hypot(last.x-x,last.z-z):0;
   const color=mat===26?(strength>.75?'15151b':strength>.4?'22232b':'31313b'):mat===27?surfaceType===2?'6f6242':'795c43':'8093ac';
   if(burn&&(!last||d<.18&&elapsedSim-(last.stamp??-99)>.7&&d>.055)){
     const to=edge.map(p=>{const xx=p[0]+sa*.26,zz=p[2]-ca*.26;return [xx,tyreDecalHeight(xx,zz,v.y),zz]});
     appendTrack(trackMark({edge,dist:0},to,x,z,.26,mat,color));
     state[i]={x,z,edge,dist:0,mat,head:null,stamp:elapsedSim};continue
   }
   if(last&&last.mat===mat&&d<8){
     if(d<.18){
       // The provisional front is updated on every physics tick, even
       // between permanent samples; it is never committed twice.
       last.head=d>.002?trackMark(last,edge,x,z,d,mat,color):null;
       if(!ambient)trackRevision++;continue
     }
     const steps=Math.ceil(d/.42);let prev=last;
     for(let j=1;j<=steps;j++){
       const k=j/steps,xx=mix(last.x,x,k),zz=mix(last.z,z,k);
       const e=j===steps?edge:last.edge.map((a,i)=>{const qx=mix(a[0],edge[i][0],k),qz=mix(a[2],edge[i][2],k);return [qx,tyreDecalHeight(qx,qz,v.y),qz]});
       appendTrack(trackMark(prev,e,xx,zz,d/steps,mat,color));
       prev={x:xx,z:zz,edge:e,dist:last.dist+d*k,mat}
     }
   }
   state[i]={x,z,edge,dist:(last?.dist||0)+d,mat,head:null};if(!ambient)trackRevision++
 }
}
// Snow tracks carry their across direction in the colour channels, so the
// shader can light the channel walls and rims without extra attributes.
function snowTrackQuad(m,a,b,v0,v1){
 const i=m.data.length/12;
 for(const [edge,v] of [[a,v0],[b,v1]]){
   const dx=edge[1][0]-edge[0][0],dz=edge[1][2]-edge[0][2],l=hypot(dx,dz)||1,r=dx/l*.5+.5,g=dz/l*.5+.5;
   m.data.push(edge[0][0],edge[0][1],edge[0][2],0,1,0,r,g,0,28,0,v,edge[1][0],edge[1][1],edge[1][2],0,1,0,r,g,0,28,1,v)
 }
 m.indices.push(i,i+1,i+3,i,i+3,i+2)
}
function trackMesh(marks){
 const m=new Mesh();
 for(const {a,b,color,mat,v0,v1} of marks)if(mat===28)snowTrackQuad(m,a,b,v0,v1);else m.quad(a[0],a[1],b[1],b[0],color,mat,[0,v0,1,v0,1,v1,0,v1]);
 return m
}
function trackBatch(marks){
 let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
 for(const m of marks){x0=min(x0,m.x);x1=max(x1,m.x);z0=min(z0,m.z);z1=max(z1,m.z)}
 return {mesh:trackMesh(marks).build(),first:marks[0].serial,last:marks.at(-1).serial,x0,x1,z0,z1}
}
function rebuildTracks(dt){
 trackPruneClock+=dt;
 // Snow traces are buried or washed away as the depth changes. Remove
 // their old geometry (only then) to prevent elevated tracks after thaw.
 const winter=winterWeight();
 if(trackSnowLevel===null)trackSnowLevel=winter;
 else if(abs(winter-trackSnowLevel)>.065){
   trackSnowLevel=winter;
   if(skids.length){
     skids=[];clearTrackMeshes();
     trackPending=skids.slice();trackStates=new WeakMap();trackRevision++
   }
 }
 const capacity=profile.quality===0?2600:6600;
 if(trackPruneClock>=.25||skids.length>capacity+TRACK_BATCH){
   trackPruneClock=0;const old=skids.length;skids=skids.filter(m=>elapsedSim-m.t<260).slice(-capacity);
   const first=skids[0]?.serial??trackSerial+1;
   while(trackBatches.length&&trackBatches[0].last<first){const b=trackBatches.shift();if(trackGpu&&!trackGpu.fallback)trackGpu.remove(b.mesh)}
   trackPending=trackPending.filter(m=>m.serial>=first);
   if(old!==skids.length)trackRevision++;
 }
 if(!gpu||gpu.fallback){if(trackGpu&&trackGpu!==gpu){clearTrackMeshes();trackPending=skids.slice()}return}
 if(trackGpu!==gpu){clearTrackMeshes();trackGpu=gpu;trackPending=skids.slice();trackRevision++}
 while(trackPending.length>=TRACK_BATCH){trackBatches.push(trackBatch(trackPending.splice(0,TRACK_BATCH)));trackRevision++}
 if(renderedTrackRevision===trackRevision)return;
 const heads=(trackStates.get(player)||[]).map(x=>x?.head).filter(Boolean);
 const m=trackMesh([...trackPending,...heads]);
 if(typeof gpu.updateDynamic==='function'){
   if(m.indices.length||traces)traces=gpu.updateDynamic(m,traces);
 }else{
   if(traces)gpu.remove(traces);traces=m.indices.length?m.build():null
 }
 renderedTrackRevision=trackRevision
}
function drawMarks(){
 if(!traces&&!trackBatches.length)return;
 const g=gpu.gl;transparentBlend(g);
 // A one-unit raster bias only for the transparent tyre decals.
 // This protects shallow-angle marks on 16-bit depth buffers as well.
 const bias=typeof g.polygonOffset==='function'&&g.POLYGON_OFFSET_FILL!==undefined;
 if(bias){g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(-1,-3)}
 const range=effectiveBudget()>=2?168:260;
 for(const b of trackBatches){
   const dx=max(b.x0-player.x,0,player.x-b.x1),dz=max(b.z0-player.z,0,player.z-b.z1);
   if(dx*dx+dz*dz<range*range)gpu.draw(b.mesh)
 }
 gpu.draw(traces);if(bias){g.polygonOffset(0,0);g.disable(g.POLYGON_OFFSET_FILL)}endTransparent(g)
}
