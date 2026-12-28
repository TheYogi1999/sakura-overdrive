'use strict';
// Deterministic ground cover, loaded around the player. Lifted leaves are
// removed from their original cells, then settle elsewhere; no screen overlay.
let litterCells=new Map(),loftedLitter=[],litterCenter=null,litterMesh=null,litterGpu=null,litterDirty=true,litterTimer=0,litterStep=0,litterPrev=null,litterSeason=-1;
const LITTER_CELL=8,LITTER_CHUNK=2;
const litterChunkMeshes=new Map(),litterChunkDirty=new Set(),litterChunkLod=new Map();
function litterChunkKey(key){const [x,z]=key.split(',').map(Number);return floor(x/LITTER_CHUNK)+','+floor(z/LITTER_CHUNK)}
function flagLitterCell(key){litterChunkDirty.add(litterChunkKey(key));litterDirty=true}
function clearLitterChunks(release=true){
 if(release&&litterGpu&&litterGpu===gpu&&!gpu.fallback)for(const m of litterChunkMeshes.values())if(m)gpu.remove(m);
 litterChunkMeshes.clear();litterChunkDirty.clear();litterChunkLod.clear()
}
let distantLitter=new Map(),distantLitterMesh=null,distantLitterKey='',distantDirty=true;
function litterBiome(x,z){return max(leafGroveWeight(x,z),biomeWeight(crimsonForest,x,z)*.86)}
function groundLeafKind(x,z,season,r){if(biomeWeight(crimsonForest,x,z)>.24)return season===3&&r()<.68?3:2;return season===0?(r()<.92?0:1):season===1?1:season===2?2:3}
function litterSize(kind,dense,r){return kind===0?(dense?.039:.026)+r()*.052:kind===3?.025+r()*.027:dense?.082+r()*.114:.055+r()*.085}

const redLeaves=['9e2526','b82d32','ce3d35','d74a2d','eb6542','953448','ef9e42','bb3637'];
function resetLitter(){
 clearLitterChunks();litterCells.clear();loftedLitter=[];litterCenter=litterPrev=null;litterSeason=-1;litterDirty=true;litterTimer=litterStep=0;
 if(litterMesh&&litterGpu===gpu&&!gpu.fallback)gpu.remove(litterMesh);
 if(distantLitterMesh&&litterGpu===gpu&&!gpu.fallback)gpu.remove(distantLitterMesh);
 distantLitterMesh=null;distantLitter.clear();distantLitterKey='';distantDirty=true;
 litterMesh=litterGpu=null
}
function makeLitterCell(ix,iz,season,rich){
 const seed=(ix*744199+iz*939721+season*45673)>>>0,random=rng(seed),leaves=[];
 const cx=(ix+.5)*LITTER_CELL,cz=(iz+.5)*LITTER_CELL,grove=litterBiome(cx,cz);
 const dense=grove>.08,base=(season===2?48:season===0?28:season===1?14:9)*(rich?1:.65);
 const n=round(base+grove*(effectiveBudget()>=3?190:effectiveBudget()===2?340:rich?720:390)*[.84,.43,1,.065][season]);
 for(let i=0;i<n;i++){
   const x=(ix+random())*LITTER_CELL,z=(iz+random())*LITTER_CELL,road=nearest(x,z);
   if(biomeWeight(duneCoast,x,z)>.6||airportReserved(x,z)||rampSurface(x,z)||paintShops.some(p=>hypot(x-p.x,z-p.z)<8)||inPlaza(x,z)&&random()>.22)continue;
   const nearRoad=road.r?road.d-road.r.width:50;
   // Edge accumulations with occasional windblown leaves across the lanes.
   if(!dense&&(nearRoad<-3&&random()>.34||nearRoad>14&&random()>.40))continue;
   if(dense&&nearRoad>23&&random()>.42)continue;
   if((solidGrid.get(gridKey(x,z))||[]).some(b=>b.l&&abs(b.x-x)<b.w+.1&&abs(b.z-z)<b.l+.1))continue;
   const kind=groundLeafKind(x,z,season,random);
   const pals=kind===2?redLeaves:leafPalettes[kind];
   const p={x,z,y:trackHeight(x,z)+.016+random()*.018,a:random()*TAU,size:litterSize(kind,dense,random),
     kind,col:rgb(pals[floor(random()*pals.length)]),tilt:0,settle:9999,rest:1,fall:.9+random()*.35,phase:random()*TAU,spin:(random()-.5)*6};
   leaves.push(p)
 }
 return leaves
}
function litterKey(x,z){return floor(x/LITTER_CELL)+','+floor(z/LITTER_CELL)}
function updateLitterArea(v){
 const w=weights(),season=w.indexOf(max(...w)),radius=effectiveBudget()>=3?17:effectiveBudget()===2?23:profile.quality===0?20:profile.quality===1?28:36;
 if(season!==litterSeason){clearLitterChunks();litterCells.clear();litterSeason=season;litterDirty=true}
 const ix=floor(v.x/LITTER_CELL),iz=floor(v.z/LITTER_CELL),n=Math.ceil(radius/LITTER_CELL);
 const center=ix+','+iz+'|'+profile.quality+'|'+season+'|'+effectiveBudget();
 if(center===litterCenter)return;
 litterCenter=center;const keep=new Set();
 for(let a=ix-n;a<=ix+n;a++)for(let b=iz-n;b<=iz+n;b++){
   if(hypot((a+.5)*LITTER_CELL-v.x,(b+.5)*LITTER_CELL-v.z)>radius+5)continue;
   const k=a+','+b;keep.add(k);
   if(!litterCells.has(k)){litterCells.set(k,makeLitterCell(a,b,season,profile.quality>0));flagLitterCell(k)}
 }
 for(const k of litterCells.keys())if(!keep.has(k)){litterCells.delete(k);flagLitterCell(k)}
 litterDirty=true
}
function advanceGroundLitter(dt,v=player){
 litterTimer-=dt;litterStep+=dt;
 const frameDt=dt,speedNow=abs(v.speed||0);
 const scanInterval=effectiveBudget()>=2?(speedNow>18?1/60:.025):(speedNow>12?1/120:1/60);
 if(litterStep<scanInterval-.0003&&litterCenter!==null){advanceLoftedLitter(frameDt,v);return}
 dt=litterStep;litterStep=0;updateLitterArea(v);updateDistantLitter(v);
 const last=litterPrev||{x:v.x,z:v.z},mx=v.x-last.x,mz=v.z-last.z,m2=mx*mx+mz*mz;
 const speed=abs(v.speed||0),burn=clamp(v.burnout||0);
 if((speed>1.7||burn>.1)&&v.air<.7&&m2<400){
   const dense=litterBiome(v.x,v.z)>.2,budget=effectiveBudget();
   const cap=dense?(budget>=2?175:340):135;
   // The pressure wave starts in front of the bumper, before the tyre
   // contacts a leaf. It follows velocity through a drift or in reverse.
   const vel=hypot(v.vx||0,v.vz||0),fx=vel>1?(v.vx||0)/vel:sin(v.a),fz=vel>1?(v.vz||0)/vel:-cos(v.a);
   const reach=2.6+clamp(speed*.14,0,5.5),spread=(dense?2.6:2.28)+min(.65,speed*.016)+burn*.7;
   const bx=last.x-fx*1.75,bz=last.z-fz*1.75,ex=v.x+fx*reach,ez=v.z+fz*reach,rx=ex-bx,rz=ez-bz,r2=max(.001,rx*rx+rz*rz);
   let lifted=0;
   const quota=budget>=2?24:44;
   for(const [key,leaves] of litterCells){
     if(loftedLitter.length>=cap||lifted>=quota)break;
     const [ix,iz]=key.split(',').map(Number);
     if((ix+1)*LITTER_CELL<min(bx,ex)-spread||ix*LITTER_CELL>max(bx,ex)+spread||(iz+1)*LITTER_CELL<min(bz,ez)-spread||iz*LITTER_CELL>max(bz,ez)+spread)continue;
     for(let j=leaves.length-1;j>=0;j--){
       const p=leaves[j],t=clamp(((p.x-bx)*rx+(p.z-bz)*rz)/r2);
       const dx=p.x-(bx+t*rx),dz=p.z-(bz+t*rz),d=hypot(dx,dz);
       if(p.kind===3||d>spread||loftedLitter.length>=cap||lifted>=quota)continue;
       const distanceForward=(p.x-v.x)*fx+(p.z-v.z)*fz;
       const frontFade=1-.38*smooth(2,reach+spread,distanceForward),force=(1-d/(spread+.32))*clamp(speed/10+burn*.6,.36,1.75)*frontFade;
       if(force<.10)continue;
       leaves.splice(j,1);p.rest=0;p.floorY=p.y;p.groundClock=.07;p.vy=1.5+4.7*force;
       const side=dx*fz-dz*fx>=0?1:-1;
       p.vx=(v.vx||0)*.31+(dx/max(d,.24)*2.8+fz*side*.65)*force;
       p.vz=(v.vz||0)*.31+(dz/max(d,.24)*2.8-fx*side*.65)*force;
       p.life=5.4;p.y+=.055;p.tilt=p.phase;loftedLitter.push(p);lifted++;flagLitterCell(key)
     }
   }
   // Keep the static copy briefly updated when it lifts rather than leaving
   // a duplicate on the ground for the normal streaming interval.
   if(lifted)litterTimer=0;
 }
 litterPrev={x:v.x,z:v.z};
 advanceLoftedLitter(frameDt,v)
}
function advanceLoftedLitter(dt,v){
 for(let i=loftedLitter.length-1;i>=0;i--){
   const p=loftedLitter[i];p.life-=dt;p.phase+=dt*5.0;
   p.vx=expTo(p.vx,-.74+.72*sin(p.phase),1.45,dt);
   p.vz=expTo(p.vz,.38+.54*cos(p.phase),1.45,dt);
   p.vy=expTo(p.vy,-p.fall+.34*sin(p.phase),1.55,dt);
   p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.a+=p.spin*dt;p.tilt+=dt*4.6;
   p.groundClock=(p.groundClock||0)-dt;
   if(p.groundClock<=0||p.y<=p.floorY+.23){p.floorY=trackHeight(p.x,p.z)+.035;p.groundClock=.09}
   const floorY=p.floorY;
   if(p.y<=floorY||p.life<=0||hypot(p.x-v.x,p.z-v.z)>42){
     const home=litterCells.get(litterKey(p.x,p.z));
     if(home&&p.y<=floorY){p.y=floorY;p.rest=1;p.tilt=0;p.settle=9999;home.push(p);flagLitterCell(litterKey(p.x,p.z))}
     loftedLitter.splice(i,1)
   }
 }
}
function makeLitterMesh(cells=litterCells){
 const m=new Mesh(),v=player,items=[...cells].sort((a,b)=>{
   const d=k=>{const [x,z]=k.split(',').map(Number);return hypot((x+.5)*LITTER_CELL-v.x,(z+.5)*LITTER_CELL-v.z)};
   return d(a[0])-d(b[0])
 });
 for(const [,leaves] of items)for(const p of leaves){
   if(m.data.length/12>=54000)return m;
   const ca=cos(p.a)*p.size,sa=sin(p.a)*p.size;
   const pt=(u,v,h=0)=>[p.x+u*ca-v*sa,p.y+h,p.z+u*sa+v*ca];
   const d=hypot(p.x-v.x,p.z-v.z),near=d<7;
   if(d>11&&litterBiome(v.x,v.z)>.35&&treeHash(p.x,p.z)>mix(.74,.16,smooth(11,32,d)))continue;
   // Detailed near maple silhouette, economical split leaf at distance.
   if(!near){const a=pt(-1,0),b=pt(-.15,-.62),c=pt(1,0),d=pt(-.15,.62),mid=pt(0,0,.012);
     m.quad(a,b,c,d,p.col,30);continue}
   const mid=pt(-.1,0,.017),points=[pt(-1,0),pt(-.22,-.56),pt(.44,-.47),pt(1,0),pt(.44,.47),pt(-.22,.56)];
   if(p.kind===2){points[1]=pt(-.45,-.76);points[4]=pt(.43,.78)}
   for(let j=0;j<6;j++)m.tri(mid,points[j],points[(j+1)%6],tone(p.col,j<3?1:.80),30)
 }
 return m
}
// Large static visibility layer. Distant leaves are never in the physics
// pool; streaming uses compact triangle meshes and a bounded tile cache.
function updateDistantLitter(v){
 const budget=effectiveBudget(),radius=budget>=3?51:budget===2?67:profile.quality===3?116:profile.quality===2?98:80;
 const season=litterSeason<0?weights().indexOf(max(...weights())):litterSeason,ix=floor(v.x/16),iz=floor(v.z/16),key=ix+','+iz+'|'+season+'|'+radius;
 if(key===distantLitterKey)return;distantLitterKey=key;
 const keep=new Set(),n=Math.ceil(radius/16);
 for(let i=ix-n;i<=ix+n;i++)for(let j=iz-n;j<=iz+n;j++){
   const d=hypot((i+.5)*16-v.x,(j+.5)*16-v.z);if(d>radius+9)continue;
   const k=i+','+j+'|'+season;keep.add(k);
   if(distantLitter.has(k))continue;
   const rnd=rng((i*88191+j*77329+season*93337)>>>0),arr=[],g=litterBiome((i+.5)*16,(j+.5)*16),count=round((season===3?3:season===2?38:23)+g*[130,50,196,9][season]);
   for(let t=0;t<count;t++){
     const x=(i+rnd())*16,z=(j+rnd())*16;
     if(airportReserved(x,z)||rampSurface(x,z)||inPlaza(x,z)||biomeWeight(duneCoast,x,z)>.7)continue;
     const near=nearest(x,z);if(!g&&near.d>30&&rnd()<.80)continue;
     if((solidGrid.get(gridKey(x,z))||[]).some(b=>b.l&&abs(b.x-x)<b.w&&abs(b.z-z)<b.l))continue;
     const kind=groundLeafKind(x,z,season,rnd),pal=kind===2?redLeaves:leafPalettes[kind];
     arr.push({x,z,y:trackHeight(x,z)+.028,a:rnd()*TAU,size:litterSize(kind,g>.08,rnd)*1.08,col:rgb(pal[floor(rnd()*pal.length)])})
   }
   distantLitter.set(k,arr)
 }
 for(const k of distantLitter.keys())if(!keep.has(k))distantLitter.delete(k);
 distantDirty=true
}
function makeDistantLitterMesh(v){
 const m=new Mesh(),inner=litterBiome(v.x,v.z)>.35?11:effectiveBudget()>=3?14:effectiveBudget()===2?18:profile.quality===0?16:profile.quality===1?22:28;
 for(const arr of distantLitter.values())for(const p of arr){
   const d=hypot(p.x-v.x,p.z-v.z);
   // Blended density in the overlap hides the near-ring LOD boundary.
   if(d<inner||d<inner+13&&treeHash(p.x,p.z)>smooth(inner,inner+13,d)||m.data.length/12>42000)continue;
   const c=cos(p.a)*p.size,s=sin(p.a)*p.size,pt=(u,w)=>[p.x+c*u-s*w,p.y,p.z+s*u+c*w];
   m.quad(pt(-1,0),pt(0,-.63),pt(1,0),pt(0,.63),p.col,102)
 }
 return m
}
function drawDistantLitter(){
 if(!distantDirty&&distantLitterMesh){gpu.draw(distantLitterMesh);return}
 const m=makeDistantLitterMesh(player);distantDirty=false;
 if(m.indices.length){if(gpu.updateDynamic)distantLitterMesh=gpu.updateDynamic(m,distantLitterMesh);else{if(distantLitterMesh)gpu.remove(distantLitterMesh);distantLitterMesh=m.build()}}
 else if(distantLitterMesh){gpu.remove(distantLitterMesh);distantLitterMesh=null}
 if(distantLitterMesh)gpu.draw(distantLitterMesh)
}
function drawGroundLitter(){
 if(litterGpu!==gpu){clearLitterChunks(false);litterGpu=gpu;litterMesh=distantLitterMesh=null;litterDirty=distantDirty=true}
 // Only changed 16m chunks are uploaded, immediately. A swept leaf is
 // removed from the static mesh on the same frame as its airborne copy.
 const groups=new Map();
 for(const entry of litterCells){const key=litterChunkKey(entry[0]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(entry)}
 for(const [key,mesh] of litterChunkMeshes)if(!groups.has(key)){if(mesh)gpu.remove(mesh);litterChunkMeshes.delete(key);litterChunkLod.delete(key)}
 for(const [key,entries] of groups){
   let mesh=litterChunkMeshes.get(key);
   const [cx,cz]=key.split(',').map(Number),span=LITTER_CELL*LITTER_CHUNK,d=hypot((cx+.5)*span-player.x,(cz+.5)*span-player.z);
   const previous=litterChunkLod.get(key),near=d<(previous?25:18);
   if(!litterChunkMeshes.has(key)||litterChunkDirty.has(key)||near!==previous){
     litterChunkLod.set(key,near);
     const m=makeLitterMesh(entries);
     if(m.indices.length){if(gpu.updateDynamic)mesh=gpu.updateDynamic(m,mesh);else{if(mesh)gpu.remove(mesh);mesh=gpu.upload(m)}}
     else{if(mesh)gpu.remove(mesh);mesh=null}
     litterChunkMeshes.set(key,mesh)
   }
   if(mesh)gpu.draw(mesh)
 }
 litterChunkDirty.clear();litterDirty=false;drawDistantLitter()
}
