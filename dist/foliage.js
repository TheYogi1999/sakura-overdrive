'use strict';
// Wind-borne foliage lives in world coordinates, not on the effects canvas.
// A bounded, camera-independent pool follows the active area around the car.
let flyingLeaves=[],leafEmitters=[],leafAnchor=null,leafRefresh=0,leafMesh=null,leafMeshGpu=null,leafVersion=0,leafDrawVersion=-1,leafDt=0,leafView=null;
let loftedLeafMesh=null,loftedLeafBuilder=null;
const leafRng=rng(814732);
const leafQty=[[240,70,285,260],[620,145,720,510],[880,215,1050,780],[1100,270,1280,980]];
const leafPalettes=[
 ['ffc3dd','ffe2eb','ff94be','f6accb','fff0ed'],
 ['8eba55','b5d67b','76aa4e','d0df91'],
 ['df752b','f3a847','bc242c','d12f38','ea4c34','a82937','f0c15b','f58c3e'],
 ['f4f9ff','deefff','eaf7ff']
];
const leafRange=(a,b)=>mix(a,b,leafRng());
function resetFoliage(){
 flyingLeaves=[];leafEmitters=[];leafAnchor=null;leafRefresh=0;
 if(leafMesh&&leafMeshGpu===gpu&&!gpu.fallback)gpu.remove(leafMesh);
 if(loftedLeafMesh&&leafMeshGpu===gpu&&!gpu.fallback)gpu.remove(loftedLeafMesh);loftedLeafMesh=null;
 leafMesh=null;leafMeshGpu=null;leafVersion=0;leafDrawVersion=-1;leafDt=0;leafView=null;if(typeof resetLitter==='function')resetLitter()
}
function collectLeafEmitters(v){
 leafEmitters=[];
 for(const t of worldTiles.values()){
   if(hypot(t.x-v.x,t.z-v.z)>122)continue;
   for(let k=0;k<3;k++){
     const data=t.trees[k].data;
     for(let j=0;j<data.length;j+=4){
       if(hypot(data[j]-v.x,data[j+2]-v.z)<70)leafEmitters.push([data[j],data[j+1],data[j+2],data[j+3]])
     }
   }
 }
}
function chooseLeafSeason(weightsNow){
 const p=leafRng(),sum=weightsNow.reduce((a,w,i)=>a+w*leafQty[profile.quality][i],0);
 let remaining=p*sum;
 for(let i=0;i<4;i++){remaining-=weightsNow[i]*leafQty[profile.quality][i];if(remaining<=0)return i}
 return 3
}
function newLeaf(v,w,initial=false){
 const kind=chooseLeafSeason(w),radius=profile.quality===0?38:profile.quality===1?48:55;
 let x,z,y,emitter=null;
 // Blossoms and autumn foliage originate predominantly around deciduous trees.
 if(kind!==3&&leafEmitters.length&&leafRng()<.63){
   // Prefer nearby canopies, without making the particles camera-relative.
   let t=leafEmitters[floor(leafRng()*leafEmitters.length)];
   for(let tries=0;tries<3;tries++){const offer=leafEmitters[floor(leafRng()*leafEmitters.length)];if(hypot(offer[0]-v.x,offer[2]-v.z)<hypot(t[0]-v.x,t[2]-v.z))t=offer}
   const a=leafRng()*TAU,r=leafRange(.5,3.9)*t[3];
   x=t[0]+cos(a)*r;z=t[2]+sin(a)*r;y=t[1]+leafRange(4.1,7.2)*t[3];
   if(hypot(x-v.x,z-v.z)<radius)emitter=t
 }
 if(!emitter){
   const a=leafRng()*TAU,r=sqrt(leafRng())*(leafRng()<.69?radius*.52:radius);
   x=v.x+cos(a)*r;z=v.z+sin(a)*r;y=height(x,z)+leafRange(kind===3?5:3.5,kind===3?13:9.8)
 }
 const size=kind===0?leafRange(.027,.069):kind===1?leafRange(.045,.105):kind===2?leafRange(.056,.139):leafRange(.018,.043);
 const fall=kind===3?leafRange(.58,1.23):leafRange(.65,1.45);
 const col=rgb(leafPalettes[kind][floor(leafRng()*leafPalettes[kind].length)]);
 const floorY=trackHeight(x,z)+.024;
 if(initial)y=mix(floorY+.16,max(floorY+.16,y),leafRng());
 return {x,y,z,kind,size,col,fall,vx:leafRange(-.8,.5),vz:leafRange(-.4,.8),vy:0,
   phase:leafRng()*TAU,spin:leafRange(-2.8,2.8),a:leafRng()*TAU,tilt:leafRng()*TAU,
   rest:0,settle:leafRange(3.5,9),floorY,groundClock:0,life:leafRange(15,29)}
}
function advanceFoliage(dt,v=player){
 if(!v||!worldTiles.size)return;
 if(typeof advanceGroundLitter==='function')advanceGroundLitter(dt,v);
 leafDt+=dt;if(profile.fast120!==false&&flyingLeaves.length&&leafDt<(effectiveBudget()>=2?1/40:1/60)-.0003&&leafAnchor&&hypot(leafAnchor.x-v.x,leafAnchor.z-v.z)<27)return;dt=leafDt;leafDt=0;leafVersion++;
 // Rebuild tree-emitter neighbourhood only after moving or once a second.
 leafRefresh-=dt;
 const moved=!leafAnchor||hypot(leafAnchor.x-v.x,leafAnchor.z-v.z)>27;
 if(!leafAnchor||moved||leafRefresh<=0){collectLeafEmitters(v);leafAnchor={x:v.x,z:v.z};leafRefresh=1.1}
 const w=weights(weatherState.season),initial=!flyingLeaves.length;
 w[3]*=clamp((weatherState.snow||0)*1.4);
 const desired=round(w.reduce((a,n,i)=>a+n*leafQty[profile.quality][i],0)*(effectiveBudget()>=3?.40:effectiveBudget()===2?.60:effectiveBudget()===1?.80:1));
 const radius=profile.quality===0?38:profile.quality===1?48:55;
 if(desired===0){flyingLeaves.length=0;return}
 if(initial){for(let i=0;i<desired;i++)flyingLeaves.push(newLeaf(v,w,true))}
 else if(flyingLeaves.length<desired){
   const n=min(desired-flyingLeaves.length,max(1,Math.ceil(dt*120)));
   for(let i=0;i<n;i++)flyingLeaves.push(newLeaf(v,w));
 }else if(flyingLeaves.length>desired){
   flyingLeaves.splice(0,min(flyingLeaves.length-desired,max(1,Math.ceil(dt*65))))
 }
 for(let i=0;i<flyingLeaves.length;i++){
   let p=flyingLeaves[i],dx=p.x-v.x,dz=p.z-v.z,d=hypot(dx,dz);
   if(d>radius+13||p.life<=0||p.y>v.y+165){
     flyingLeaves[i]=newLeaf(v,w);continue
   }
   p.life-=dt;p.phase+=dt*(1.3+p.kind*.16);
   const gust=sin(wall*.73+p.x*.037+p.z*.05),swirl=sin(p.phase);
   const speed=abs(v.speed||0),forward=sin(v.a)*dx-cos(v.a)*dz;
   const wakeRadius=5.3+min(speed*.065,2.5),wakeDist=hypot(dx-sin(v.a)*min(2.4,speed*.08),dz+cos(v.a)*min(2.4,speed*.08));
   const wake=wakeDist<wakeRadius&&speed>1.7&&abs(p.y-v.y)<3.0?(1-wakeDist/wakeRadius)*clamp(speed/15,.23,1.35)*(forward>0?1:.83):0;
   const force=1+3.3*(weatherState.wind||0),windX=(-.76-.58*gust+.32*swirl)*force,windZ=(.38+.54*sin(wall*.54+p.z*.07)+.38*cos(p.phase*.8))*force;
   if(p.rest>0){
     p.rest+=dt;
     if(wake>.105&&p.kind!==3){p.rest=0;p.vy=3.4*wake+.7;p.y+=.055}
     else if(p.rest>p.settle){flyingLeaves[i]=newLeaf(v,w);continue}
     else continue
   }
   p.vx=expTo(p.vx,windX+(d>.1?dx/d:0)*wake*4.5,2.2,dt);
   p.vz=expTo(p.vz,windZ+(d>.1?dz/d:0)*wake*4.5,2.2,dt);
   p.vy=expTo(p.vy,-p.fall+.33*swirl+3.6*wake,2.8,dt);
   p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;
   p.a+=dt*(p.spin+.34*gust);p.tilt+=dt*(p.kind===3?.7:1.9+swirl*.6);
   if(p.kind!==3)p.tilt+=wake*dt*3;
   p.groundClock-=dt;
   if(p.groundClock<0||p.y<p.floorY+.14){
     p.floorY=trackHeight(p.x,p.z)+.025;p.groundClock=.15+leafRng()*.2
   }
   if(p.y<=p.floorY){p.y=p.floorY;p.vy=0;p.rest=.001;p.tilt=0}
 }
}
// Sculpted leaf silhouettes use a raised midrib and bent edges; normals are
// computed from the physical triangles. The same geometry is used by fallback.
function makeLeafMesh(cam,all=typeof loftedLitter==='undefined'?flyingLeaves:flyingLeaves.concat(loftedLitter),m=new Mesh()){
 const f=cam.target?norm(vsub(cam.target,cam.eye)):null;
 for(const p of all){
   const dx=p.x-cam.eye[0],dy=p.y-cam.eye[1],dz=p.z-cam.eye[2],d=hypot(dx,dy,dz);
   if(d>66||d<.16||p.rest&&p.kind===3||f&&dx*f[0]+dy*f[1]+dz*f[2]<d*.19&&d>4)continue;
   const ax=cos(p.a),az=sin(p.a),ct=cos(p.tilt),st=sin(p.tilt);
   const size=min(p.size,d*.045)*(p.rest?clamp((p.settle-p.rest)*2,.05,1):1);
   // Leaf's longitudinal axis, lateral axis and curved centre ridge.
   const pos=(u,v,n=0)=>[p.x+size*(ax*u-az*(v*ct-n*st)),p.y+size*(v*st+n*ct),p.z+size*(az*u+ax*(v*ct-n*st))];
   const petal=p.kind===0,snow=p.kind===3,maple=p.kind===2;
   const outline=snow?[[-.93,0],[-.48,-.68],[.48,-.68],[.93,0],[.48,.68],[-.48,.68]]:
     petal?[[-1,0],[-.52,-.46],[.34,-.67],[.91,-.43],[.72,0],[.91,.43],[.34,.67],[-.52,.46]]:
     maple?[[-1,0],[-.35,-.21],[-.50,-.70],[.02,-.49],[.52,-.88],[.48,-.28],[1,0],[.48,.28],[.52,.88],[.02,.49],[-.50,.70],[-.35,.21]]:
     [[-1,0],[-.42,-.39],[.23,-.49],[1,0],[.23,.49],[-.42,.39]];
   const center=pos(-.08,0,p.rest?.015:.13);
   const points=outline.map(([u,v])=>pos(u,v,p.rest?.008:abs(v)*-.08+u*u*.075));
   for(let j=0;j<points.length;j++){
     const col=tone(p.col,j<points.length*.5?1.06:.86);
     m.tri(center,points[j],points[(j+1)%points.length],col,30)
   }
   if(snow&&!p.rest){
     m.tri(pos(-.65,0),pos(.62,0),pos(0,0,.63),p.col,30);
     m.tri(pos(-.65,0),pos(0,0,-.63),pos(.62,0),p.col,30)
   }
 }
 return m
}
function drawFlyingLeaves(cam){
 const lookDir=norm(vsub(cam.target,cam.eye));
 if(leafMeshGpu!==gpu){leafMesh=loftedLeafMesh=null;leafMeshGpu=gpu;leafDrawVersion=-1}
 if(!leafMesh||leafDrawVersion!==leafVersion||!leafView||vdot(leafView,lookDir)<=.99){
   const m=makeLeafMesh(cam,flyingLeaves);leafView=lookDir;leafDrawVersion=leafVersion;
   if(m.indices.length){
     if(gpu.updateDynamic)leafMesh=gpu.updateDynamic(m,leafMesh);
     else{if(leafMesh)gpu.remove(leafMesh);leafMesh=gpu.upload(m)}
   }else if(leafMesh){gpu.remove(leafMesh);leafMesh=null}
 }
 if(leafMesh)gpu.draw(leafMesh);
 // Lifted leaves have a separate compact buffer, sampled every displayed
 // frame instead of waiting on the wind-borne foliage's 40/60Hz update.
 if(typeof loftedLitter==='undefined'||!loftedLitter.length)return;
 if(!loftedLeafBuilder)loftedLeafBuilder=new StreamingMesh();
 const m=makeLeafMesh(cam,loftedLitter,loftedLeafBuilder.reset());
 if(!m.indices.length)return;
 if(gpu.updateDynamic)loftedLeafMesh=gpu.updateDynamic(m,loftedLeafMesh);
 else{if(loftedLeafMesh)gpu.remove(loftedLeafMesh);loftedLeafMesh=gpu.upload(m)}
 gpu.draw(loftedLeafMesh)
}
