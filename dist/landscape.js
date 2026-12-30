'use strict';
const mapBuildings=[];
const worldTiles=new Map(),TILE=96,TREE_KINDS=7;
const roadSurfaceCache=new Map();
const pineVariants=[
 {height:9.65,width:2.93,start:.86,leanX:.34,leanZ:-.26,tiers:9,shade:'35653e'},
 {height:11.1,width:2.38,start:1.26,leanX:-.47,leanZ:.14,tiers:8,shade:'39634b'},
 {height:8.6,width:3.12,start:.72,leanX:.56,leanZ:.49,tiers:9,shade:'466c38'},
 {height:10.35,width:2.70,start:1.86,leanX:.73,leanZ:-.58,tiers:7,shade:'305b46'}
];
const treeHash=(x,z)=>{const v=sin(x*12.9898+z*78.233)*43758.5453;return v-floor(v)};
function tileFor(x,z){
 const i=floor(x/TILE),j=floor(z/TILE),key=i+j*100;
 if(!worldTiles.has(key))worldTiles.set(key,{i,j,key,x:(i+.5)*TILE,z:(j+.5)*TILE,segments:[],roundabouts:[],props:[],breakables:[],breakableMesh:null,breakableLighting:null,breakLights:[],breakDirty:false,trees:Array.from({length:TREE_KINDS},()=>({data:[]})),built:false,lights:[]});
 return worldTiles.get(key)
}
function propFootprint(t,info){
 switch(t){
   case 'airportTerminal':case 'airportHangar':return [info.w*.5,info.l*.5];
   case 'airportTower':return [4,4];
   case 'airportPlane':return [10.7,12.4];
   case 'airportGuide':return [.24,.24];
   case 'warehouse':case 'house':case 'tower':return [info.w*.5,info.l*.5];
   case 'pagoda':return [5,5];
   case 'pitBox':return [3.25,2.65];
   case 'stall':return [1.64,1.275];
   case 'container':return [1.23,2.9];
   case 'parkcar':return [1.03,2.10];
   case 'vending':return [.53,.44];
   case 'bench':return [.97,.37];
   case 'cone':return [.30,.30];
   case 'roadSign':return [.16,.16];
   case 'workBarrier':return [.87,.25];
   case 'woodCrate':return [.47,.42];
   case 'roadBarrel':return [.34,.34];
   case 'streetBin':return [.34,.32];
   case 'tireStack':return [.68,.68];
   case 'timberStack':return [1.25,.64];
   case 'siteRack':return [1.38,.68];
   case 'billboardRack':return [2.65,.85];
   case 'cargoStack':return [1.35,2.8];
   case 'scaffoldTower':return [1.65,1.25];
   case 'roadFrame':return [1.28,.48];
   case 'timberShelter':return [3.4,2.8];
   case 'cargoCrane':return [2.45,2.9];
   case 'signGantry':return [3.9,1.15];
   case 'fuelStation':return null;
   case 'shrine':return [3.5,3.25];
   case 'viewpost':return [.85,.775];
   case 'crane':return [1.15,1.15];
   case 'poiSign':return [.16,.16];
   case 'lantern':return [.28,.28];
   case 'speedTrap':return [.24,.24];
   case 'lamp':return [.22,.22];
   case 'flag':case 'post':return [.15,.15];
   case 'pole':return [.29,.29];
   default:return null
 }
}
// Hall shared by workshop and spray shop: walls to the ground, framed door
// openings at both ends, roof with parapet and sign.
function garageShell(m,{len,half,door},o){
 const {localGround,groundTop,H}=o,out=half+.58,top=3.86;
 for(let i=-Math.ceil(half);i<Math.ceil(half);i++)for(let j=-len-2;j<len+2-.01;j+=1.6){
   const a=max(-half-.05,i),b=min(half+.05,i+1),z=min(j+1.6,len+2),V=(x,q)=>[x,groundTop(x,q)+.155,q];if(b>a)m.quad(V(a,j),V(b,j),V(b,z),V(a,z),o.floor,receiverMat(16))
 }
 for(const side of [-1,1]){
   for(let j=0;j<6;j++){const z=-len+(j+.5)*len/3,w=len/3,b=min(localGround(side*out,z-w/2),localGround(side*out,z+w/2),localGround(side*half,z));
     m.box(side*(half+.32),b,z,.52,H-b,w+.01,o.wall,32);m.box(side*(half+.04),b,z,.06,H-b-.05,w+.01,o.inner,121);
     m.box(side*(out+.02),b,z-w/2,.10,H-b,.22,o.frame,33);
     m.box(side*(out+.01),2.55,z,.06,.62,w*.62,'263744',34)}
   for(const end of [-1,1]){
     const z=end*len,b=min(localGround(side*out,z),localGround(side*door,z));
     // Jamb between door and side wall, guide rail and bollard.
     m.box(side*(door+out)/2,b,z,out-door,H-b,.42,o.wall,32);m.box(side*(door+.06),b,z,.16,top-b,.56,o.frame,33);
     const g=localGround(side*(door+.45),z+end*.75);m.tube([side*(door+.45),g,z+end*.75],[side*(door+.45),g+1.1,z+end*.75],.11,.11,'e9b33f',2,10);
   }
 }
 for(const end of [-1,1]){const z=end*len;m.box(0,top,z,door*2+.3,H-top,.42,o.wall,32);m.box(0,top-.10,z+end*.24,door*2+.3,.14,.10,o.glow,7);
   m.box(0,H+.30,z+end*.10,out*2+.2,1.15,.30,o.sign,32);
   if(!o.paint){m.box(0,H+.80,z+end*.28,.95,.20,.05,'ddfff0',6);m.box(0,H+.42,z+end*.28,.20,.95,.05,'ddfff0',6)}}
 m.box(0,H,0,out*2+.35,.30,len*2+.6,o.frame,33);m.box(0,H-.06,0,half*2,.05,len*2-.4,'aab4b8',121);
}
function propGround(x,z,a,s,foot){
 if(!foot)return height(x,z);
 let top=-Infinity;
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const u=i*foot[0]*s,v=j*foot[1]*s;
   top=max(top,visualGround(x+cos(a)*u-sin(a)*v,z+sin(a)*u+cos(a)*v))
 }
 return top+.012
}
// A tapered stone/concrete plinth extends to the actual visible ground under
// every rigid asset, sampled around the perimeter rather than at its centre.
function buildFoundation(m,p,foot,frame){
 const {t,s,y}=p;
 const size=t==='parkcar'?1.08:1.005,wx=foot[0]*size,wz=foot[1]*size;
 const top=t==='parkcar'?.036:t==='bench'?.015:t==='cargoStack'?.125:t==='container'?0:.008;
 const color=['parkcar','container','bench','stall','vending'].includes(t)?'777981':'69696b';
 const bottom=(u,v)=>{const q=transform(frame,[u,0,v]);return [u,(min(height(q[0],q[2]),terrainMeshHeight(q[0],q[2]))-y-.17)/s,v]};
 const side=(ax,az,bx,bz)=>{
   const n=max(1,Math.ceil(hypot(bx-ax,bz-az)*s/3));
   for(let j=0;j<n;j++){
     const u=mix(ax,bx,j/n),v=mix(az,bz,j/n),U=mix(ax,bx,(j+1)/n),V=mix(az,bz,(j+1)/n);
     m.quad(bottom(u,v),bottom(U,V),[U,top,V],[u,top,v],color,32)
   }
 };
 side(-wx,-wz,wx,-wz);side(wx,-wz,wx,wz);side(wx,wz,-wx,wz);side(-wx,wz,-wx,-wz);
 m.quad([-wx,top,-wz],[-wx,top,wz],[wx,top,wz],[wx,top,-wz],color,32)
}
function prop(t,x,z,a=0,s=1,info=0){
 let tile=tileFor(x,z);
 const foot=propFootprint(t,info),y=propGround(x,z,a,s,foot);
 const p={t,x,z,y,a,s,info,foot,tileKey:tile.key,broken:false};
 tile.props.push(p);
 if(['warehouse','house','tower','pagoda','shrine','airportTerminal','airportHangar','airportTower','pitBox','parkingHouse','shelter','carWash','repairShop','paintShop','fuelStation'].includes(t)){
   const f=foot|| (t==='parkingHouse'?[info.w,20]:t==='shelter'||t==='fuelStation'||t==='repairShop'?[info.w,info.l]:[4.5,5.5]);
   mapBuildings.push({x,z,a,w:f[0]*s,l:f[1]*s,major:!['house','tower'].includes(t)})
 }
 const cfg=roadsideTypes[t];
 if(cfg&&!stuntStrip(x,z)){
   p.breakable=true;tile.breakables.push(p);
   const w=cfg.l?abs(cos(a))*cfg.w+abs(sin(a))*cfg.l:cfg.w,l=cfg.l?abs(sin(a))*cfg.w+abs(cos(a))*cfg.l:0;
   addSolid(x,z,w*s,l*s,cfg.h*s,p);
 }
 if(t==='airportTerminal'||t==='airportHangar')addSolid(x,z,info.w/2,info.l/2,info.h+2);
 if(t==='airportTower')addSolid(x,z,4,4,19);
 if(t==='airportPlane'){
   // Only the fuselage, wheels and low engines are collidable. A passing car
   // can drive under the higher outer wing tips.
   addSolid(x,z,1.8,10.5,4.4);
   for(const side of [-1,1])addSolid(x+side*4.2,z+.9,1.1,2.7,2.65)
 }
 if(t==='house'||t==='tower'||t==='warehouse')addSolid(x,z,info.w/2,info.l/2,info.h+2);
 if(t==='pitBox')addSolid(x,z,abs(cos(a))*3.3+abs(sin(a))*2.7,abs(sin(a))*3.3+abs(cos(a))*2.7);
 if(t==='pagoda')addSolid(x,z,5*s,5*s,24.5*s);
 if(t==='pole')addSolid(x,z,.115,0,12.6*s);
 if((t==='lamp'||t==='lantern')&&!p.breakable)addSolid(x,z,t==='lamp'?.16:.27,0,(t==='lamp'?6.7:3.2)*s);
 if(t==='stall')addSolid(x,z,1.65,1.65);
 if(t==='container'||t==='parkcar'){const w=t==='container'?1.26:.94,l=t==='container'?2.9:2.05;addSolid(x,z,abs(cos(a))*w+abs(sin(a))*l,abs(sin(a))*w+abs(cos(a))*l,t==='container'?(info.stack?5.2:2.6):1.5)}
 if(t==='vending')addSolid(x,z,.59,.6);
 if(t==='shrine')addSolid(x,z,3.5,3.5);
 if(t==='viewpost')addSolid(x,z,.65);
 if(t==='crane')addSolid(x,z,1.4,1.4);
 if(t==='fuelStation'){
   for(const f of [-5.2,0,5.2]){
     // Local mesh Z is the negative of world forward; pump island footprint
     // (not an axis-aligned bounding box) is the only lower obstruction.
     const q=rampPoint(info,f,0);addLayerSolid(info,0,f,.625,.75,height(q.x,q.z)-.18,y+5.15,false,true)
   }
   const q=rampPoint(info,0,7.2);addLayerSolid(info,7.2,0,2.42,5.22,height(q.x,q.z)-.25,y+3.3,false,true);
   const signpost=rampPoint(info,9.6,-8.7);addLayerSolid(info,-8.7,9.6,.18,.18,height(signpost.x,signpost.z)-.2,y+4.2,false,true)
 }
 if(t==='repairShop'||t==='paintShop')registerGarage(info,y);
 if(t==='carWash')for(const side of [-1,1])for(const f of [-8,0,8]){
   const X=x+cos(a)*side*4.1+sin(a)*f,Z=z+sin(a)*side*4.1-cos(a)*f;
   addSolid(X,Z,.38,.38,4.7)
 }
 if(t==='gate')for(let side of [-1,1])addSolid(x+side*cos(a)*8.9*s,z+side*sin(a)*8.9*s,.38*s)
}
function putTree(x,z,scale,kind){
 // Reported collision at Sakura-Pass X -191 / Z 39 (trunk -192.85,39.89).
 if(hypot(x+192.85,z-39.89)<3.2)return;
 const tile=tileFor(x,z);
 // Stable per-placement variation without changing terrain or driving lines.
 if(kind===3){const hash=treeHash(x,z);kind=3+floor(hash*pineVariants.length);scale*=.88+.25*treeHash(z+11,x-9)}
 tile.trees[kind].data.push(x,min(height(x,z),terrainMeshHeight(x,z))-.16,z,scale);addSolid(x,z,.23*scale,0,kind>=3?pineVariants[kind-3].height*scale:6.4*scale)
}
function openLand(x,z,r){
 const n=nearest(x,z);
 if(reservedLand(x,z,r))return false;
 if(n.r&&n.d<n.r.width+r||hypot(x-plaza.x,z-plaza.z)<plaza.r+r)return false;
 for(const b of solidGrid.get(gridKey(x,z))||[]){
   if(abs(b.x-x)<r+b.w&&abs(b.z-z)<r+(b.l||b.w))return false;
 }
 return true
}
function town(x,z){return z>161&&z<584&&x<340&&x>-501}
function layoutWorld(){
 roadSurfaceCache.clear();snowDepthGrid.clear();
 const random=rng(42731);
 brokenRoadside.clear();mapBuildings.length=0;worldTiles.clear();solidGrid.clear();solids.length=0;accessPaths.length=0;accessGrid.clear();fuelStations.length=0;repairShops.length=0;planWashShops();planFuelStations();planRepairShops();prepareAccessPaths();planPotholes();
 for(let i=-11;i<=10;i++)for(let j=-11;j<=10;j++)tileFor(i*TILE,j*TILE);
 const limit=Math.ceil(WEDGE/TILE);
 for(let i=-limit;i<limit;i++)for(let j=-limit;j<limit;j++)if(i<-11||i>10||j<-11||j>10)tileFor(i*TILE,j*TILE);
 for(const seg of roadSegments){
   // At actual road crossings suppress painted center lines and barriers.
   const x=(seg.p.x+seg.q.x)/2,z=(seg.p.z+seg.q.z)/2,n=nearest(x,z,seg.r.id);
   seg.roundabout=roundaboutAt(x,z,5);
   seg.junction=!!seg.roundabout||!!junctionPad(x,z,2.5)||!!n.r&&n.d<n.r.width+1.8&&n.r.parent!==seg.r&&seg.r.parent!==n.r&&abs(roadLevel(n.r,n.s,x,z)-roadLevel(seg.r,(seg.p.s+seg.q.s)*.5,x,z))<2.5||seg.r===expressLink&&accessAt(x,z,seg.r.width)?.r.title==='Ostgrat Abflug · Anfahrt';
   const walkPad=town(x,z)&&!seg.r.ground&&!seg.r.highway&&!seg.r.airport?junctionPad(x,z,4.3):null;
   const rim=walkPad?junctionBoundary(walkPad,x,z).distance:-Infinity;
   seg.crosswalk=!seg.roundabout&&((walkPad&&walkPad.roads.has(seg.r)&&rim<-.6&&rim>-4.1)||(!junctionPad(x,z,1)&&!!n.r&&!n.r.ground&&!n.r.highway&&n.d>=n.r.width+1.9&&n.d<n.r.width+4.1&&abs(sin(seg.p.a-n.r.at(n.s).a))>.64));
   tileFor(seg.p.x,seg.p.z).segments.push(seg)
 }
 for(const b of bridges)for(const {p,q} of b.segments){
   const mid=b.route.at((p.s+q.s)*.5),length=dist2(p,q),deck=bridgeDeckHeight(b,mid.s,mid.x,mid.z);
   if(b.viaduct){
     const h=(b.route.ground?.086:.122)+roadLift(b.route);
     if(!junctionPad(mid.x,mid.z)?.deckY)for(const side of [-1,1]){
       const f=viaductWallFade(b,mid.s);if(f<=.23||viaductMergeOpen(b,p.s,q.s,side))continue;
       const w=b.width-.24,a=b.route.at(p.s,side*w),c=b.route.at(q.s,side*w);
       const center={x:(a.x+c.x)*.5,z:(a.z+c.z)*.5,a:atan2(c.x-a.x,a.z-c.z)};
       const y0=bridgeDeckHeight(b,p.s,a.x,a.z),y1=bridgeDeckHeight(b,q.s,c.x,c.z);
       addLayerSolid(center,0,0,.24,dist2(a,c)*.5+.045,min(y0,y1)+h,max(y0,y1)+h+b.wallHeight*f,false,true).viaductWall=b
     }
     if(floor(p.s/b.pierSpacing)!==floor(q.s/b.pierSpacing)&&deck-height(mid.x,mid.z)>1.8&&!pierBlocked(b,mid))
       addLayerSolid(mid,0,0,1.65,1.35,height(mid.x,mid.z)-.25,deck-.75,false,true)
   }else{
     for(const side of [-1,1])addLayerSolid(mid,side*(b.width-.21),0,.16,length*.5+.04,deck+.07,deck+1.04);
     if(floor(p.s/17)!==floor(q.s/17)&&deck-height(mid.x,mid.z)>1.2)addLayerSolid(mid,0,0,.69,1.05,height(mid.x,mid.z)-.25,deck-.58)
   }
 }
 // Access roads stream with their tiles, and all procedural scenery respects their buffer.
 for(const r of accessPaths)for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i];const tile=tileFor((a.x+b.x)/2,(a.z+b.z)/2);(tile.access??=[]).push({a,b,r})}
 // Construct the layered garage collision set before procedural placement.
 for(const p of parkingHouses){
   prop('parkingHouse',p.x,p.z,p.a,1,p);
   registerParkingSolids(p)
 }
 for(const w of hideWalls){
   prop('hideWall',w.x,w.z,w.a,1,w);
   registerHideWall(w)
 }
 // Central trees, stone lanterns and low shrubs make each island distinct.
 for(const j of junctionPads){
   j.meshBoundary=null;(tileFor(j.x,j.z).junctions??=[]).push(j);
   if(j.deckY!=null){
     for(const {p,q} of elevatedJunctionEdges(j)){
       const mid={x:(p.x+q.x)*.5,z:(p.z+q.z)*.5,a:atan2(q.x-p.x,p.z-q.z)};
       const y=junctionBaseHeight(j,mid.x,mid.z)+junctionSurfaceOffset(j,mid.x,mid.z);
       addLayerSolid(mid,0,0,.23,dist2(p,q)*.5+.045,y,y+1.58,false,true)
     }
     if(j.deckY-height(j.x,j.z)>2.6)addLayerSolid({x:j.x,z:j.z,a:0},0,0,1.8,1.8,height(j.x,j.z)-.25,j.deckY-.77,false,true)
   }
 }
 for(const q of roundabouts){
   tileFor(q.x,q.z).roundabouts.push(q);
   putTree(q.x,q.z,.82+q.style*.07,q.style===1?1:0);
   for(const side of [-1,1]){
     const a=q.style*1.8+side*PI/2,x=q.x+cos(a)*3.7,z=q.z+sin(a)*3.7;
     prop('lantern',x,z,a,.68);
   }
 }
 for(const tunnel of tunnels)for(let d=tunnel.start;d<tunnel.end;d+=2.0)for(const side of [-1,1]){
   const p=tunnel.route.at(d,side*(tunnel.route.width+1.2));addSolid(p.x,p.z,.66)
 }
 for(const sh of shelters){
   prop('shelter',sh.x,sh.z,sh.a,1,sh);
   for(const i of [-1,1])for(const j of [-1,1]){const x=sh.x+cos(sh.a)*i*sh.w+sin(sh.a)*j*sh.l,z=sh.z+sin(sh.a)*i*sh.w-cos(sh.a)*j*sh.l;addSolid(x,z,.46)}
 }
 // Original circuit pit complex, trackside flags and barriers kept clear of lanes.
 for(let i=0;i<8;i++){const p=osakaCircuit.at(28+i*8,-16);if(openLand(p.x,p.z,3.8))prop('pitBox',p.x,p.z,p.a,1,{i})}
 for(let i=0;i<5;i++){const p=osakaCircuit.at(95+i*13,20);if(openLand(p.x,p.z,2.1))prop('flag',p.x,p.z,p.a,1,i%2)}

 for(const [road,s,scale]of [[pass,68,1],[pass,1460,1.12],[gravel,100,.95],[gravel,1250,.94]]){
   let {x,z,a}=road.at(s);if(!stuntStrip(x,z)&&![-1,1].some(j=>stuntStrip(x+j*cos(a)*8.9*scale,z+j*sin(a)*8.9*scale)))prop('gate',x,z,a,scale)
 }
 for(const [path,s,lane,k]of [[pass,112,32,1.5],[pass,757,-34,.9],[gravel,690,44,1.25],[pass,1790,34,1.1],[pass,2980,41,1]]){
   let p=path.at(s,lane);if(openLand(p.x,p.z,6))prop('pagoda',p.x,p.z,0,k)
 }
 // Named destinations are protected from procedural trees and buildings.
 const addAt=(poi,t,dx,dz,info=0,scale=1)=>{
   const x=poi.x+cos(poi.a)*dx-sin(poi.a)*dz,z=poi.z+sin(poi.a)*dx+cos(poi.a)*dz;
   const near=nearest(x,z);if(near.r&&near.d<near.r.width+3.5||stuntStrip(x,z))return;
   prop(t,x,z,poi.a,scale,info)
 };
 for(const poi of landmarks){
   if(poi.type==='skyway')continue;
   if(poi.type==='fireflies'){
     // A modest trail marker at the glade entrance, without lighting up
     // the fireflies' dark habitat or blocking the gravel route.
     for(const side of [-1,1]){
       const q=gravel.at(poi.p.s+8,side*(gravel.width+3.8));
       if(openLand(q.x,q.z,.7))prop('poiSign',q.x,q.z,q.a,1,{index:landmarks.indexOf(poi)})
     }
     continue
   }
   if(poi.type==='speed'){
     const trap=speedTraps.find(t=>t.id===poi.id);
     for(const side of [-1,1]){
       const q=trap.road.at(trap.p.s,side*(trap.road.width+2.8));
       if(!openLand(q.x,q.z,.52))continue;prop('speedTrap',q.x,q.z,q.a+(side<0?PI:0),1,{target:trap.target});
     }
     continue;
   }
   if(poi.type==='leaves'){
     // The forest route stays open. No artificial parking pad on the trail.
     for(const side of [-1,1]){
       const path=poi.id==='yuki-rally'?yukiRally:poi.id==='snowbasin'?fujimiTrail:poi.id==='crimson'?touge:poi.id==='dunes'?coastRoad:hoshimiTrail;const q=path.at(poi.p.s-34,side*(path.width+3.8));
       if(openLand(q.x,q.z,.7))prop('poiSign',q.x,q.z,q.a,1,{index:landmarks.indexOf(poi)});
     }
     continue
   }
   prop('poiGround',poi.x,poi.z,poi.a,1,{type:poi.type});
   if(poi.type==='airport')continue;
   addAt(poi,'poiSign',0,-10,{index:landmarks.indexOf(poi)},1);
   if(poi.type==='market'){
     for(let i=-2;i<=2;i++){addAt(poi,'stall',i*4.8,1,{tone:(i+2)%4,sign:(i+11+16)%16});addAt(poi,'stall',i*4.8,7,{tone:(i+3)%4,sign:(i+5+16)%16})}
     for(let side of [-1,1]){addAt(poi,'vending',side*11,3,{tone:side===1?1:0});addAt(poi,'lantern',side*10,-5)}
     addAt(poi,'marketString',0,-2);addAt(poi,'marketString',0,10)
   }else if(poi.type==='view'){
     addAt(poi,'viewpost',0,3);for(let i=-1;i<=1;i++)addAt(poi,'bench',i*5,-1);
     for(let i=-2;i<=2;i++)addAt(poi,'lantern',i*4,7);
     addAt(poi,'vending',-8,1,{tone:0});
   }else if(poi.type==='harbor'){
     for(let i=-2;i<=2;i++)for(let j=0;j<2;j++)addAt(poi,'container',i*3.0,j*7,{tone:(i+2+j)%4,flip:0,stack:(i+j)%3===0?1:0});
     addAt(poi,'crane',-13,6);addAt(poi,'crane',13,5);addAt(poi,'parkcar',0,-7,{tone:2})
   }else if(poi.type==='circuit'){
     for(let i=-2;i<=2;i++){addAt(poi,'parkcar',i*4.5,3,{tone:(i+2)%5});addAt(poi,'flag',i*4.6,9,(i+4)%2)}
     addAt(poi,'stall',-8,-4,{tone:1,sign:10});addAt(poi,'vending',8,-5,{tone:0});
   }else if(poi.type==='meet'){
     for(let i=-2;i<=2;i++){addAt(poi,'parkcar',i*4.25,6.2,{tone:(i+2+landmarks.indexOf(poi))%5,meet:true});addAt(poi,'flag',i*4.3,10,(i+4)%2)}
     addAt(poi,'stall',-11,-6,{tone:1,sign:11});addAt(poi,'vending',11,-6,{tone:1});addAt(poi,'marketString',0,11)
   }else{
     addAt(poi,'shrine',0,5);for(let i of [-1,1]){addAt(poi,'lantern',i*5,-4,0,1.5);addAt(poi,'lantern',i*5,3,0,1.3)}
     addAt(poi,'bench',-6,0);addAt(poi,'bench',6,0)
   }
 }
 // Authored airport structures sit on the flattened apron. Separate terminal
 // modules stream with their own tiles; none straddles a taxiway or runway.
 for(const [i,x] of [-26,22,70].entries())prop('airportTerminal',x,866,0,1,{w:46,l:20,h:8.5,i});
 for(const x of [-302,-246,252])prop('airportHangar',x,864,0,1,{w:38,l:20,h:7.4});
 prop('airportTower',303,866);
 prop('airportPlane',-211,894,0,1,{tone:0});
 prop('airportPlane',174,892,0,1,{tone:1});
 for(const x of [-126,-94])for(const z of [909,935])prop('airportGuide',x,z,0,1,{color:'65bfff'});
 for(const x of [-320,-185,-55,105,217,308])prop('lamp',x,853,PI,1.4);
 // The drift pad has open entrances at each side.
 prop('pad',plaza.x,plaza.z);
 for(const r of ramps){
   prop('ramp',r.x,r.z,r.a,1,r);
   // Segment the approach/landing mesh by tile, so long courses never vanish
   // when the ramp's origin streams out behind a fast airborne vehicle.
   for(let f=r.name==='Ostgrat Abflug'?-30:-r.runup;f<r.l+r.landing;f+=3){
     const q=rampPoint(r,f+1.5);tileFor(q.x,q.z).stunt??=[];tileFor(q.x,q.z).stunt.push({r,f,to:min(r.l+r.landing,f+3)})
   }
   // Direction boards and amber runway edge lights stay outside the landing.
   for(const f of [-25,-8,r.l+20,r.l+44,r.l+73,r.l+104])for(const side of [-1,1]){
     const q=rampPoint(r,f,side*(stuntWidth(r,f)+1.0));prop('stuntMarker',q.x,q.z,r.a,1,{r,side,f})
   }
 }
 // Distinct jump sites: loading bays at the port, construction crates
 // in the city, Japanese lanterns by woodland approaches and race flags.
 for(const r of ramps.slice(1)){
   for(const side of [-1,1]){
     const q=rampPoint(r,-14,side*(stuntWidth(r,-14)+6));
     if(openLand(q.x,q.z,2.1)){
       if(r.kind==='urban')prop('container',q.x,q.z,r.a,1,{tone:r.x<-400?2:3,stack:0});
       else if(r.kind==='dirt')prop('lantern',q.x,q.z,r.a,1.15);
       else prop('flag',q.x,q.z,r.a,1,side===1?1:0)
     }
     const p=rampPoint(r,r.l+42,side*(stuntWidth(r,r.l+42)+6.7));
     if(openLand(p.x,p.z,2.3))prop(r.kind==='dirt'?'viewpost':'stuntBoard',p.x,p.z,r.a,1,{r,side,f:r.l+42});
   }
 }
 for(const shop of paintShops)prop('paintShop',shop.x,shop.z,shop.a,1,shop);
 for(const shop of washShops){prop('carWash',shop.x,shop.z,shop.a,1,shop);(tileFor(shop.x,shop.z).servicePads??=[]).push(shop)}
 for(const shop of fuelStations){prop('fuelStation',shop.x,shop.z,shop.a,1,shop);(tileFor(shop.x,shop.z).servicePads??=[]).push(shop)}
 for(const shop of repairShops)prop('repairShop',shop.x,shop.z,shop.a,1,shop);
 for(const hole of potholes)(tileFor(hole.x,hole.z).potholes??=[]).push(hole);
 for(let i=0;i<24;i++){
   if(i%6===0)continue;let a=i*TAU/24,x=plaza.x+sin(a)*73,z=plaza.z-cos(a)*73;
   if(openLand(x,z,.3))prop('flag',x,z,a,1,i%2)
 }
 // Dedicated parcels are placed before generic roadside scenery. Test
 // the entire rectangular footprint against roads, service pads and terrain.
 const parcelClear=(x,z,w,l)=>{
   let lo=Infinity,hi=-Infinity;
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
     const X=x+i*w*.5,Z=z+j*l*.5,h=height(X,Z);
     if(abs(X)>WEDGE-7||abs(Z)>WEDGE-7||!openLand(X,Z,2.5))return false;
     lo=min(lo,h);hi=max(hi,h)
   }
   for(const b of solidGrid.get(gridKey(x,z))||[])if(abs(b.x-x)<w*.5+b.w+1.5&&abs(b.z-z)<l*.5+(b.l||b.w)+1.5)return false;
   return hi-lo<4.5
 };
 const districtRng=rng(820117);
 for(const r of [northVillageWest,northVillageEast])for(let s=11;s<r.length-10;s+=15){
   for(const side of [-1,1]){
     const p=r.at(s,side*(r.width+10.6)),w=8+districtRng()*3,l=9+districtRng()*3;
     if(!parcelClear(p.x,p.z,w,l))continue;
     prop('house',p.x,p.z,0,1,{w,l,h:4.5+districtRng()*3.5,tone:floor(districtRng()*4),sign:floor(districtRng()*8)})
   }
 }
 // Freight depot: multiple corrugated warehouses with loading doors,
 // open paved drives and cargo yards, without obstructing the street grid.
 for(let z=850;z<=941;z+=21)for(let x=-590;x<=-482;x+=24){
   const w=16+districtRng()*5,l=12+districtRng()*4,h=6+districtRng()*2.5;
   if(parcelClear(x,z,w,l))prop('warehouse',x,z,0,1,{w,l,h,tone:floor(districtRng()*4)})
 }
 for(const [x,z,a] of [[-576,878,PI/2],[-575,883,PI/2],[-568,889,0],[-519,916,PI/2],[-523,922,PI/2],[-493,862,0],[-491,868,0]]){
   if(openLand(x,z,3.4))prop('container',x,z,a,1,{tone:floor(districtRng()*4),stack:districtRng()<.35?1:0})
 }
 for(const road of roads){
   if(road.airport||road.airportAccess||road.viaduct)continue;
   for(let s=3;s<road.length;s+=road.ground?32:23){
     let p=road.at(s),urban=town(p.x,p.z);
     for(let side of [-1,1]){
       let {x,z,a}=road.at(s,side*(road.width+2.35));
       if(!openLand(x,z,.6))continue;
       if(urban||road.highway)prop('lamp',x,z,a+(side===1?PI:0),1,side);
       else if(road===pass&&s<=350||random()<.28)prop('lantern',x,z,a,1.25);
       else if(side===1&&!road.ground)prop('post',x,z,a);
       else if(road.ground&&floor(s/32)%2===0)prop('flag',x,z,a,.73,0);
     }
   }
   for(let side of [-1,1])for(let s=6;s<road.length;s+=23+random()*15){
     let {x,z}=road.at(s,side*(road.width+13.8+random()*6));
     if(!openLand(x,z,10.3))continue;
     if(town(x,z)){
       const high=random()<.52;
       prop(high?'tower':'house',x,z,0,1,{w:12+random()*6,l:10+random()*8,h:high?13+random()*35:5+random()*5,sign:floor(random()*16),tone:floor(random()*4)})
     }else if(!road.ground&&(random()<.17||s<75)&&x<420)prop('house',x,z,0,1,{w:11,l:9,h:5+random()*3,sign:floor(random()*8),tone:floor(random()*4)})
   }
   // Low-cost street furniture and parked vehicles, only on clear verges.
   for(let s=28;s<road.length;s+=38){
     let at=road.at(s);
     if(!town(at.x,at.z)&&road!==harborRoad&&road!==coastRoad)continue;
     for(let side of [-1,1]){
       let q=road.at(s+side*4,side*(road.width+4.6+random()*2.2));
       if(!openLand(q.x,q.z,2.0))continue;
       const n=floor(random()*4),t=['vending','bench','parkcar','stall'][n];
       prop(t,q.x,q.z,q.a+(side>0?-PI/2:PI/2),1,{tone:floor(random()*4),sign:floor(random()*16)})
     }
   }
   for(let s=9;s<road.length;s+=9+random()*7){
     for(let side of [-1,1]){
       let {x,z}=road.at(s+random()*3,side*(road.width+3.4+random()*6.1));
       let urban=town(x,z);
       if(!openLand(x,z,1.55)||urban&&random()<.65||biomeWeight(duneCoast,x,z)>.53&&random()<.88)continue;
       putTree(x,z,.75+random()*.56,road.ground&&random()<.4?3:floor(random()*3))
     }
   }
 }
 // More housing in the two reported undeveloped city blocks.
 for(const [x,z] of [[-392,434],[-413,434],[-370,435],[-392,455],[-412,455],[-369,457],[-82,390],[-105,390],[-58,390],[-83,368],[-60,369],[-107,411]]){
   if(openLand(x,z,8.8))prop('house',x,z,0,1,{w:12,l:11,h:6+2*treeHash(x,z),tone:floor(treeHash(z,x)*4),sign:2})
 }
 for(let i=0;i<8200;i++){
   let x=random()*2040-1020,z=random()*2040-1020;
   if(!openLand(x,z,3)||town(x,z)||biomeWeight(duneCoast,x,z)>.47&&random()<.92)continue;
   let cluster=sin(.018*x)+cos(.025*z)+sin(.031*(x-z));
   if(cluster<.1&&random()<.82)continue;
   let pine=x<-265||z<-470||x>380;
   putTree(x,z,.85+random()*1.13,random()<(max(leafGroveWeight(x,z),biomeWeight(crimsonForest,x,z))>.4?.04:pine?.69:.20)?3:floor(random()*3));
 }
 // Seeded perimeter vegetation, independent of the established world.
 const outerRng=rng(761290);
 for(let i=0;i<9200;i++){
   const x=(outerRng()*2-1)*WEDGE,z=(outerRng()*2-1)*WEDGE;
   if(max(abs(x),abs(z))<1040||!openLand(x,z,4))continue;
   const cluster=sin(x*.021)+cos(z*.026)+sin((x-z)*.017);
   if(cluster<-.25&&outerRng()<.8)continue;
   putTree(x,z,.85+outerRng()*1.15,z<-980||x>1050?3:floor(outerRng()*3))
 }
 // A dense maple corridor, placed outside the usable road and stunt strips.
 // Own RNG means existing city layouts and traffic-side props are unchanged.
 const groveRng=rng(18429);
 for(let s=hoshimiTrail.length*.29;s<hoshimiTrail.length*.68;s+=5.8)for(const side of [-1,1]){
   const q=hoshimiTrail.at(s+(groveRng()-.5)*3,side*(hoshimiTrail.width+4.3+groveRng()*5.4));
   if(!openLand(q.x,q.z,1.6))continue;
   putTree(q.x,q.z,1.05+groveRng()*.62,floor(groveRng()*3))
 }
 // Mixed-height conifer corridor; no tree may occupy the driving line.
 const pineRng=rng(572719);
 for(let s=14;s<yukiRally.length-14;s+=6.2)for(const side of [-1,1])for(const row of [0,1]){
   const q=yukiRally.at(s+(pineRng()-.5)*4,side*(yukiRally.width+3.5+row*7+pineRng()*5));
   if(openLand(q.x,q.z,2.1))putTree(q.x,q.z,.85+pineRng()*.72,3)
 }
 // Hilltop pylons at the eastern ridge, clear of the rally line.
 const poles=[];
 for(let i=0;i<18;i++){
   let x=444+18*sin(i*.4),z=-660+60*i;
   for(const shift of [0,-9,9,-18,18,-27,27,-36,36]){
     const X=x+shift;if(!openLand(X,z,2)||lakeAt(X,z)||waterDepth(X,z)>.15)continue;
     const info={i,next:null};prop('pole',X,z,0,1,info);poles.push(tileFor(X,z).props.at(-1));break
   }
 }
 // No cables to missing/skipped poles. Endpoints use the next actual base.
 for(let i=0;i<poles.length-1;i++){const a=poles[i],b=poles[i+1],distance=dist2(a,b);if(distance>135)continue;
   const clear=[.15,.3,.5,.7,.85].every(t=>mix(a.y,b.y,t)+11.95-1.8*sin(t*PI)>visualGround(mix(a.x,b.x,t),mix(a.z,b.z,t))+5.5);
   if(clear)a.info.next=b
 }
 // Independent seed keeps all original scenery and plant positions unchanged.
 const vergeRng=rng(310471);
 for(const road of roads){
   if(road.airport||road.airportAccess)continue;
   for(let s=14+vergeRng()*14;s<road.length-12;s+=24+vergeRng()*20){
     const center=road.at(s),urban=town(center.x,center.z)&&!road.highway&&!road.ground&&!road.circuit;
     const choices=urban?['streetBin','cone','roadSign','workBarrier','woodCrate']:road.highway||road.circuit?['roadSign','cone','roadBarrel','workBarrier']:['roadSign','cone','workBarrier','roadBarrel','woodCrate'];
     const t=choices[floor(vergeRng()*choices.length)],cfg=roadsideTypes[t],radius=hypot(cfg.w,cfg.l||0);
     const side=vergeRng()<.5?-1:1,edge=road.width*(road.ground?1.13:1.09)+(urban?2.8:road.highway?1.4:.38)+radius;
     const p=road.at(s,side*(edge+vergeRng()*.65));
     if(!openLand(p.x,p.z,radius+.15))continue;
     const n=nearest(p.x,p.z);if(n.r!==road||n.d<road.width+radius+.12)continue;
     prop(t,p.x,p.z,p.a+(side<0?PI:0),1,{variant:floor(vergeRng()*4)});
     if(t==='workBarrier'||t==='cone'){
       for(const ds of [-2.3,2.7]){
         const q=road.at(s+ds,side*edge);
         if(openLand(q.x,q.z,.45))prop('cone',q.x,q.z,q.a,1)
       }
     }
   }
 }
 // Collapsible roadside worksites and loose obstacles. Keep every intact
 // structure off the traffic lanes and outside jump/airport approach strips.
 const hazardRng=rng(81941);
 for(const road of roads){
   if(road.airport||road.airportAccess||road.circuit)continue;
   for(let s=62+hazardRng()*45;s<road.length-42;s+=115+hazardRng()*70){
     const center=road.at(s),urban=town(center.x,center.z),t=(urban||road.highway)?(hazardRng()<.52?'siteRack':'roadFrame'):(hazardRng()<.57?'timberStack':'tireStack'),cfg=roadsideTypes[t],radius=hypot(cfg.w,cfg.l);
     for(const side of [hazardRng()<.5?-1:1,0]){
       if(!side)continue;
       const q=road.at(s,side*(road.width+radius+.8+(urban?1.15:0)));
       if(stuntStrip(q.x,q.z)||!openLand(q.x,q.z,radius+.25)||nearest(q.x,q.z).r!==road)continue;
       prop(t,q.x,q.z,q.a,1,{variant:floor(hazardRng()*4),collapseX:center.x-q.x,collapseZ:center.z-q.z});
       for(const off of [-3.2,3.1]){
         const o=road.at(s+off,side*(road.width+.80));
         if(openLand(o.x,o.z,.34))prop('cone',o.x,o.z,o.a,1)
       }break
     }
   }
  }
 // Large, collapsible worksites positioned on wide, accessible verges.
 const heavyRng=rng(44197),types=['billboardRack','cargoStack','scaffoldTower','timberShelter','signGantry','cargoCrane'],placedTypes=new Set();
 let built=0;
 for(const road of roads){
   if(road.airport||road.airportAccess||road.circuit||road.ground)continue;
   for(let d=95+heavyRng()*55;d<road.length-70&&built<52;d+=170+heavyRng()*90){
     const center=road.at(d),kind=types[built%types.length],industrial=center.z>630&&center.x<0||road===harborRoad||road===dock;const t=(kind==='cargoStack'||kind==='cargoCrane')&&!industrial?'timberShelter':kind,cfg=roadsideTypes[t],radius=hypot(cfg.w,cfg.l);
     for(const side of (heavyRng()<.5?[-1,1]:[1,-1])){
       const q=road.at(d,side*(road.width+radius+1.0));
       if(stuntStrip(q.x,q.z)||airportReserved(q.x,q.z,radius+4)||tunnelAt(q.x,q.z)>.1||!openLand(q.x,q.z,radius+.5)||nearest(q.x,q.z).r!==road)continue;
       prop(t,q.x,q.z,q.a,1,{collapseX:center.x-q.x,collapseZ:center.z-q.z});placedTypes.add(t);built++;break
     }
   }
 }
 // Route changes can alter the seeded success sequence. Keep the full
 // original destructible-object selection represented, in safe verges.
 for(const t of types)if(!placedTypes.has(t)){
   const cfg=roadsideTypes[t],radius=hypot(cfg.w,cfg.l);
   const candidates=t==='cargoStack'||t==='cargoCrane'?[harborRoad,dock,harborConnector]:[boulevard,expressway,harborRoad];
   outer:for(const road of candidates)for(let d=60;d<road.length-55;d+=17)for(const side of [-1,1]){
     const q=road.at(d,side*(road.width+radius+1.6)),center=road.at(d);
     if(stuntStrip(q.x,q.z)||airportReserved(q.x,q.z,radius+4)||tunnelAt(q.x,q.z)>.1||!openLand(q.x,q.z,radius+.5)||nearest(q.x,q.z).r!==road)continue;
     prop(t,q.x,q.z,q.a,1,{collapseX:center.x-q.x,collapseZ:center.z-q.z});break outer
   }
 }
}
// Rectangular 2D branch sprites use an actual branch axis. Rotating the
// width vector around that axis adds three-dimensional depth without opaque
// triangular foliage. The same endpoints are used by all three LODs.
function branchCard(m,base,tip,w,twist,col,mat){
 const axis=norm(vsub(tip,base)),right=norm(cross(axis,abs(axis[1])>.97?[0,0,1]:up)),other=cross(axis,right);
 const offset=right.map((v,k)=>(v*cos(twist)+other[k]*sin(twist))*w);
 const P=(p,d)=>p.map((v,k)=>v+offset[k]*d);
 m.quad(P(base,-1),P(base,1),P(tip,1),P(tip,-1),col,mat)
}
// Irregular, layered conifer branches. Distant crowns are no longer solid
// pyramidal whorls; even the shadow LOD uses cutout needles and real gaps.
function pineMesh(kind,lod=0){
 const v=pineVariants[kind-3],r=rng(7349+kind*913),m=new Mesh(),H=v.height;
 const trunkAt=t=>[v.leanX*t*t+.10*sin(t*7.2+kind)*t,H*t-.12,v.leanZ*t*t+.075*cos(t*8.1)*t];
 const trunkCol='594637',steps=lod===2?3:5;
 for(let i=0;i<steps;i++){
   const a=i/steps,b=(i+1)/steps;
   m.tube(trunkAt(a),trunkAt(b),.30*(1-a)**.85+.012,.30*(1-b)**.85+.012,tone(trunkCol,.91+.10*sin(i*2+kind)),37,lod===2?6:lod===1?9:14,false)
 }
 for(let i=0;i<v.tiers;i++){
   const t=i/(v.tiers-1),y=mix(v.start,H*.935,t)+(.07+r()*.36)*(i%2?-1:1)-.12;
   const reach=v.width*(1-t)**.73*(.84+r()*.26)+.30;
   const count=i===v.tiers-1?3:5+floor(r()*2),phase=r()*TAU+i*1.37;
   for(let j=0;j<count;j++){
     const a=phase+j*TAU/count+(r()-.5)*.58,L=reach*(.73+.34*r()),drop=(.20+r()*.18)*L;
     const spread=L*(.53+r()*.20),yy=y+(r()-.5)*.66,col=tone(v.shade,.88+r()*.35+t*.12),gap=r(),rot=(r()-.5)*.52;
     if(i<3&&gap<.07)continue;
     const origin=trunkAt(clamp(yy/H)),P=(f,off,h)=>[origin[0]+cos(a)*L*f-sin(a)*off,yy+h,origin[2]+sin(a)*L*f+cos(a)*off];
     const root=P(-.04,0,.10),end=P(1.13,0,-drop*.63+.10);
     if(lod<2)m.tube(root,P(.77,0,-drop*.42),.027+.025*(1-t),.010,trunkCol,37,lod===0?5:3,false);
     // The first two card planes match at every distance; a third near-only
     // spray provides extra volume and finer outer silhouettes.
     branchCard(m,root,end,spread,rot+.23,col,68);
     branchCard(m,P(.04,0,.03),P(1.10,0,-drop*.50),spread*.94,1.43+rot,tone(col,.90),68);
     // Small upright sprays break up the flat tiers and close the silhouette
     // without creating a solid hull at the lowest detail level.
     if(j%2===0)branchCard(m,P(.38,0,-drop*.21),P(.88,spread*.18,spread*.56-drop*.32),spread*.48,-.33+rot,tone(col,1.07),68);
     if(lod===0){
       const side=j%2===0?1:-1;
       branchCard(m,P(.16,0,.02),P(.94,spread*side*.45,-drop*.78),spread*.60,.5-rot,tone(col,1.04),68);
       branchCard(m,P(.30,0,-drop*.2),P(.86,-spread*side*.37,-drop*.24),spread*.45,-.52+rot,col,68)
     }
   }
 }
 const leader=trunkAt(1.038),base=trunkAt(.86);
 for(let j=0;j<3;j++)branchCard(m,base,leader,.23,j*PI/3,tone(v.shade,1.16),68);
 return m.build()
}
// Flat clusters intersect in three dimensions. The shader cuts each card
// into many small leaves and open gaps, so no solid spherical canopy remains.
function leafCard(m,x,y,z,w,h,a,tilt,col,mat=18){
 const u=[cos(a)*w,0,sin(a)*w],v=[-sin(a)*sin(tilt)*h,cos(tilt)*h,cos(a)*sin(tilt)*h];
 const p=(i,j)=>[x+u[0]*i+v[0]*j,y+v[1]*j,z+u[2]*i+v[2]*j];
 m.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),col,mat,[0,0,1,0,1,1,0,1])
}
function treeMesh(kind,far=false){
 const lod=far===true?2:far===1?1:0;
 if(kind>=3)return pineMesh(kind,lod);
 const m=new Mesh(),r=rng(3474+kind*217),trunk=['66534b','524039','685847'][kind],bend=(kind-1)*.75;
 const stem=[[0,-.19,0],[.04,1.3,.07],[.17,2.58,.16],[.18,3.7,.20],[bend*.29,5.08,.16]],radius=[.39,.31,.23,.135,.035];
 for(let i=1;i<stem.length;i++)m.tube(stem[i-1],stem[i],radius[i-1],radius[i],trunk,44,lod===2?6:lod===1?9:14,false);
 if(lod===0)for(let i=0;i<5;i++){const a=TAU*i/5+.52*sin(i*5+kind);m.tube([.01,.08,0],[.70*cos(a),.06,.70*sin(a)],.20,.07,trunk,44,8,false)}
 for(let i=0;i<8;i++){
   const a=i*2.4+kind*1.9,rad=1.48+1.43*r(),y=3.72+r()*1.58+(i===7?1.26:0),x=cos(a)*rad+bend,z=sin(a)*rad,kink=[x*.63,2.6+r()*.76,z*.48],root=[.12,1.35+.49*r(),.09];
   m.tube(root,kink,.149,.095,trunk,44,lod===2?4:lod===1?6:9,false);
   m.tube(kink,[x,y,z],.095,.039,trunk,44,lod===2?4:lod===1?6:9,false);
   for(let c=0;c<3;c++){
     // Generate the complete cluster layout independently of LOD.
     const xx=x+(r()-.5)*1.86,zz=z+(r()-.5)*1.79,yy=y+.10+r()*1.05;
     const flower=kind===0?.79+r()*.17:kind===1?.36+r()*.22:.57+r()*.29;
     const col=[.82+r()*.25,flower,.78+r()*.20],w=1.26+r()*.42,h=1.03+r()*.36,phase=r()*TAU;
     if(lod<2)m.tube([x,y-.35,z],[xx,yy,zz],.046,.012,trunk,44,lod===0?6:4,false);
     const n=lod===0?6:lod===1?4:3;
     for(let j=0;j<n;j++){
       const ang=phase+j*2.399,d=j<3?.22:.50,tilt=j%3===0?.82:j%3===1?-.45:1.12;
       leafCard(m,xx+cos(ang)*d,yy+(j%2?.12:-.10),zz+sin(ang)*d,w*(j<3?1.02:.82),h*(j<3?1.05:.87),ang,tilt,col,18)
     }
   }
 }
 return m.build()
}
// Draw all airport surfaces from one set of clipped rectangles, rather than
// generating hundreds of independent road meshes. Heights separate overlaps.
const airportSurfaceRects=[];
function airportRect(r,y,c,k=0){airportSurfaceRects.push({...r,y,c,k})}
function airportStripe(x0,x1,z0,z1,c='ece9dd',y=.198,k=0){airportRect({x0,x1,z0,z1},y,c,k)}
airportRect(airport.apron,.132,'aaa9a2',49);
airportRect(airport.taxi,.145,'777e85',16);
for(const r of airport.links)airportRect(r,.149,'777e85',16);
airportRect(airport.runway,.162,'757c85',16);
// Long edge lines, centre dashes, thresholds and touchdown zone bars.
for(const z of [944,982])airportStripe(-399,399,z-.22,z+.22);
for(let x=-337;x<353;x+=31)airportStripe(x,x+15,962.65,963.35);
for(const side of [-1,1]){
 const end=side*394;
 for(let z=948;z<=978;z+=4.2)airportStripe(min(end,end-side*14),max(end,end-side*14),z-.67,z+.67);
 for(const d of [88,143])for(const z of [952,974]){
   const x=side*(403-d);airportStripe(x-10,x+10,z-1.4,z+1.4);
 }
}
// Seven-segment runway numerals, rotated to face the approach at each end.
const airportDigits={0:[0,1,2,3,4,5],2:[0,1,6,4,3],7:[0,1,2],9:[0,1,2,3,5,6]};
for(const side of [-1,1]){
 const code=side<0?'09':'27';
 for(let i=0;i<2;i++){
   const z=963+(i-.5)*6.1*side,x=side*366;
   const segs=[[-4,4,-2.5,-1.85],[3.3,4,-2.5,0],[3.3,4,0,2.5],[-4,4,1.85,2.5],[-4,-3.3,0,2.5],[-4,-3.3,-2.5,0],[-.34,.34,-2.5,2.5]];
   for(const n of airportDigits[Number(code[i])]){
     const [u,U,v,V]=segs[n],a=x+side*v,b=x+side*V,c=z+side*u,d=z+side*U;
     airportStripe(min(a,b),max(a,b),min(c,d),max(c,d));
   }
 }
}
airportStripe(-385,385,921.87,922.13,'efc34d',.205);
for(const x of [-375,-110,375])airportStripe(x-.13,x+.13,922,942,'efc34d',.206);
for(const x of [-211,174]){
 for(const z of [878,909])airportStripe(x-12,x+12,z-.11,z+.11,'e8ba48',.17);
 for(const d of [-12,12])airportStripe(x+d-.11,x+d+.11,878,909,'e8ba48',.17);
 airportStripe(x-.12,x+.12,906,914,'e8ba48',.17);
}
// Discrete runway edge and taxi lamps use a small emissive cap instead of
// independent dynamic shadow-casting lights. Keep lighting cost predictable.
for(let x=-385;x<=385;x+=35)for(const z of [940.4,985.6])airportStripe(x-.24,x+.24,z-.24,z+.24,'d5eaff',.245,7);
for(const x of [-402,402])for(let z=946;z<982;z+=5)airportStripe(x-.24,x+.24,z-.24,z+.24,x<0?'55f8b1':'ff5149',.245,7);
for(let x=-360;x<=360;x+=40)for(const z of [912.8,931.2]){
 if([-375,-110,375].some(a=>abs(a-x)<12))continue;
 airportStripe(x-.18,x+.18,z-.18,z+.18,'468bff',.215,7)
}
function airportTileRects(tile,visit){
 const x=tile.i*TILE,z=tile.j*TILE;
 if(!airportReserved(tile.x,tile.z,TILE))return;
 for(const rect of airportSurfaceRects){
   const a=max(x,rect.x0),b=min(x+TILE,rect.x1),c=max(z,rect.z0),d=min(z+TILE,rect.z1);
   if(b>a&&d>c)visit(a,b,c,d,rect)
 }
}
function buildAirportSurface(m,tile){
 airportTileRects(tile,(a,b,c,d,r)=>{
   const y=airport.level+r.y,uv=r.k===16?[0,a,0,a,0,b,0,b]:[a*.15,c*.15,a*.15,d*.15,b*.15,d*.15,b*.15,c*.15];
   m.quad([a,y,c],[a,y,d],[b,y,d],[b,y,c],r.c,r.k,uv);
 })
}
// The upper bit preserves the original material/UVs without adding another
// vertex attribute, buffer, or draw call. Only the shadow pass ignores it.
const receiverMat=k=>k+128;
// Flexible median delineators and blue exit gantries ahead of every exit.
let exitGantries=null;
function motorwayGantries(){
 if(exitGantries)return exitGantries;
 exitGantries=[];
 for(const r of slipRoads)if(r.slip==='exit')for(const [ahead,arrow] of [[190,0],[14,1]])
   exitGantries.push({s:wrap(r.points[0].ringS-r.travelDir*ahead,ringway.length),dir:r.travelDir,arrow});
 return exitGantries
}
function buildMotorwayFurniture(m,b,p,q,h){
 const at=(s,lat,y)=>{const v=b.route.at(s,lat);return [v.x,bridgeDeckHeight(b,s,v.x,v.z)+h+y,v.z,v.a]},old=m.frame;
 for(let s=Math.ceil(p.s/7.2)*7.2;s<q.s;s+=7.2){
   const v=at(s,0,0);m.frame=matrix(v[0],v[1],v[2],v[3]);
   m.box(0,0,0,.09,.72,.09,'ef7a28',10);m.box(0,.46,0,.10,.10,.10,'fff4d8',10)
 }
 for(const sign of motorwayGantries()){
   if(!(sign.s>=p.s&&sign.s<q.s))continue;
   // The driving side of direction +1 has negative lateral offsets.
   const v=at(sign.s,0,0),side=-sign.dir,w=b.width;
   m.frame=matrix(v[0],v[1],v[2],v[3]);
   for(const x of [side*(w+.10),side*.0])m.box(x,x?-.55:0,0,.30,x?6.75:6.2,.30,'78838b',10);
   m.box(side*w*.5,6.0,0,w+.3,.24,.24,'78838b',10);m.box(side*w*.5,6.75,0,w+.3,.16,.16,'78838b',10);
   const cx=side*(w-4.4),face=sign.dir>0?.22:-.22,X=side*1;
   m.box(cx,5.15,face,5.4,2.35,.10,'f3f6f7',32);m.box(cx,5.22,face*1.30,5.18,2.21,.10,'1b5fb8',32);
   const z=face*1.30+sign.dir*.062,poly=pts=>{for(let i=1;i+1<pts.length;i++){
     const t=[pts[0],pts[i],pts[i+1]].map(([x,y])=>[cx+x,y,z]);const P=t.map(k=>[v[0]+cos(v[3])*k[0]-sin(v[3])*k[2],v[1]+k[1],v[2]+sin(v[3])*k[0]+cos(v[3])*k[2]]);
     const f=m.frame;m.frame=null;m.tri(...P,'f7fbff',7);m.frame=f}};
   // Straight-on shaft with a branch to the exit side.
   poly([[-X*.55-.13,5.5],[-X*.55+.13,5.5],[-X*.55+.13,6.9],[-X*.55-.13,6.9]]);
   poly([[-X*.55-.34,6.85],[-X*.55+.34,6.85],[-X*.55,7.28]]);
   poly([[-X*.55,5.75],[-X*.55,6.05],[X*.95,6.78],[X*.95,6.48]]);
   poly([[X*.78,6.95],[X*1.02,6.24],[X*1.55,6.88]]);
   if(sign.arrow)poly([[X*1.75,5.45],[X*2.30,5.45],[X*2.30,5.75],[X*1.75,5.75]])
 }
 m.frame=old
}
function buildBridgeSpan(m,b,p,q,h){
 const edge=(v,x,y=0)=>{const X=v.x+x*cos(v.a),Z=v.z+x*sin(v.a),Y=bridgeDeckHeight(b,v.s,X,Z);return [X,Y+h+y,Z]};
 const strip=(x0,y0,x1,y1,col,mat=32)=>m.quad(edge(p,x0,y0),edge(q,x0,y0),edge(q,x1,y1),edge(p,x1,y1),col,mat);
 const w=b.width,road=b.route.width*1.09;
 if(b.viaduct){
   // Reinforced box girder, solid parapets and concrete piers. No overlay
   // expansion-joint geometry: driving ribbon owns its own surface.
   strip(-w,-.72,w,-.72,'575f68',receiverMat(32));
   for(const side of [-1,1]){
     const fp=viaductWallFade(b,p.s),fq=viaductWallFade(b,q.s);
     // A parapet keeps its full height up to the opening: only segments that
     // lie completely within a merge are left out, so no notch remains.
     if(viaductMergeOpen(b,p.s,q.s,side)){
       // Paved filler just below both ribbons closes the slot at the gore.
       if(b.closed)strip(side*road*.995,-.02,side*(w+.86),-.02,'2c2e31',32);
       continue
     }
     strip(side*road,0,side*w,.015,'969da0',32);
     strip(side*w,.015,side*w,-.68,'7f858c',32);
     strip(side*w,-.68,side*(w-.65),-.80,'59616a',32);
     const wall=(v,x,y)=>edge(v,side*x,y*(v===p?fp:fq));
     const face=(x0,y0,x1,y1,col,mat=32)=>m.quad(wall(p,x0,y0),wall(q,x0,y0),wall(q,x1,y1),wall(p,x1,y1),col,mat,[0,p.s,0,q.s,1,q.s,1,p.s]);
     if(fp>0||fq>0){
       face(w-.48,.015,w-.41,.32,'a8aba9');
       face(w-.41,.32,w-.20,b.wallHeight-.07,'a0a6aa');
       face(w-.20,b.wallHeight-.07,w-.12,b.wallHeight,'bdc5c7');
       face(w-.12,b.wallHeight,w,b.wallHeight,'c2c8c9');
       face(w,b.wallHeight,w,.015,'7e8891');
       if(floor(p.s/21)!==floor(q.s/21)&&fp>.98){
         const a=wall(p,w-.43,.43),old=m.frame;
         m.frame=matrix(a[0],a[1],a[2],p.a);m.box(0,0,0,.085,.14,.28,'eac27a',10);m.frame=old
       }
     }
   }
   if(b.route.motorway)buildMotorwayFurniture(m,b,p,q,h);
   if(floor(p.s/b.pierSpacing)!==floor(q.s/b.pierSpacing)){
     const mid=b.route.at((p.s+q.s)*.5),base=height(mid.x,mid.z),deck=bridgeDeckHeight(b,mid.s,mid.x,mid.z)+h;
     if(deck-base>1.8&&!pierBlocked(b,mid)){
       const old=m.frame;m.frame=matrix(mid.x,base-.28,mid.z,mid.a);
       m.box(0,0,0,3.3,deck-base-.45,2.7,'858e94',32);
       m.box(0,deck-base-1.28,0,w*1.62,.64,3.15,'788189',32);
       m.box(0,0,0,4.5,.45,3.75,'686f74',32);m.frame=old
     }
   }
   return
 }
 // Reinforced deck slab, bevelled parapets, continuous steel beams.
 strip(-w,-.59,w,-.59,'686e72',receiverMat(32));
 for(const side of [-1,1]){
   strip(side*road,0,side*w,.04,'a2a4a1',49);
   strip(side*w,.04,side*w,-.58,'777f84',receiverMat(32));
   strip(side*w,-.58,side*(w-.48),-.59,'555c65',receiverMat(32));
   strip(side*(w-.32),-.08,side*(w-.08),-.43,b.style?'3b5862':'626e75',10);
   strip(side*(w-.24),.04,side*(w-.24),.25,'92999c');
   strip(side*(w-.25),.77,side*(w-.25),.89,b.style?'496d79':'d5d9db',10);
   strip(side*(w-.25),.36,side*(w-.25),.43,b.style?'547985':'a6b2b8',10);
   if(floor(p.s/3.5)!==floor(q.s/3.5)){
     const a=edge(p,side*(w-.25),.06),z=edge(p,side*(w-.25),.87);
     m.tube(a,z,.055,.055,'8c9ba0',10,6);
     m.box(a[0],a[1]+.26,a[2],.13,.48,.13,'8a9191',32);
   }
 }
 // A slender pier every 17 metres, grounded in the actual valley floor.
 if(floor(p.s/17)!==floor(q.s/17)){
   const mid=b.route.at((p.s+q.s)*.5),base=height(mid.x,mid.z),deck=bridgeDeckHeight(b,mid.s,mid.x,mid.z)+h;
   if(deck-base>1.20){
     const old=m.frame;m.frame=matrix(mid.x,base-.28,mid.z,mid.a);
     m.box(0,0,0,1.37,deck-base-.12,2.10,'929997',32);
     m.box(0,deck-base-.80,0,w*1.44,.47,2.24,'7a858a',32);
     m.frame=old
   }
 }
 // Short dark expansion joints across the deck are visible on both lanes.
 if(floor(p.s/17)!==floor(q.s/17)){
   const a=edge(p,-road,.009),b0=edge(p,road,.009),c=edge(p,road,.012),d=edge(p,-road,.012);
   c[0]+=sin(p.a)*.065;c[2]-=cos(p.a)*.065;d[0]+=sin(p.a)*.065;d[2]-=cos(p.a)*.065;
   m.quad(a,b0,c,d,'383d41',0)
 }
}
function buildWaterBasin(m,tile,level,region,bounds){
 const x0=max(tile.i*TILE,floor(bounds[0]/4)*4),x1=min((tile.i+1)*TILE,Math.ceil(bounds[1]/4)*4),
       z0=max(tile.j*TILE,floor(bounds[2]/4)*4),z1=min((tile.j+1)*TILE,Math.ceil(bounds[3]/4)*4);
 if(x0>=x1||z0>=z1)return;
 const vert=(x,z)=>[x,height(x,z),z];
 const clip=tri=>{
   const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3,cz=(tri[0][2]+tri[1][2]+tri[2][2])/3;
   if(!region(cx,cz))return;
   const poly=[];
   for(let i=0;i<3;i++){const a=tri[i],b=tri[(i+1)%3],ina=a[1]<=level,inb=b[1]<=level;
     if(ina)poly.push([a[0],level+.016,a[2]]);
     if(ina!==inb){const t=clamp((level-a[1])/(b[1]-a[1]));poly.push([mix(a[0],b[0],t),level+.016,mix(a[2],b[2],t)])}
   }
   for(let i=1;i<poly.length-1;i++)m.tri(poly[0],poly[i],poly[i+1],'ffffff',74,[[0,1,0],[0,1,0],[0,1,0]])
 };
 for(let x=x0;x<x1;x+=4)for(let z=z0;z<z1;z+=4){const a=vert(x,z),b=vert(x,z+4),c=vert(x+4,z+4),d=vert(x+4,z);clip([a,b,c]);clip([a,c,d])}
}
function buildCanal(m,tile){
 buildWaterBasin(m,tile,-.85,(x,z)=>x>-195&&x<-118&&abs(z-680)<15,[-196,-116,664,696]);
}
// A slip road starts with zero width at the motorway edge and widens there.
const slipEdge=(pos,t)=>pos.inner?pos.inner*min(t*pos.inner,pos.clip):t;
function roadRibbonPoint(r,pos,t,bridge=null){
 const h=(r.ground?.086:.122)+roadLift(r),width=r.width*(r.ground?1.13:1.09);
 const roughRoad=!r.highway&&!r.circuit,fading=r.bridge?1-(smooth(r.bridge.start-12,r.bridge.start,pos.s)*(1-smooth(r.bridge.end,r.bridge.end+12,pos.s))):1;
 const edgeScale=roughRoad?1+(r.ground?.035:.010)*sin(pos.s*.19+(t<0?1.71:4.36))*fading:1;
 t=slipEdge(pos,t);
 const X=pos.x+t*cos(pos.a)*width*edgeScale,Z=pos.z+t*sin(pos.a)*width*edgeScale;
 const Y=bridge?max(visualGround(X,Z),bridgeDeckHeight(bridge,pos.s,X,Z)):visualGround(X,Z);
 const y=Y+h+(roughRoad?roadRelief(X,Z,r.ground?1:0)*fading:0);
 return [X,r.ground&&!bridge?max(y,terrainMeshHeight(X,Z)+.105):y,Z]
}
// Cut the intersecting road ribbons at the exact polygon of the junction.
// This removes the overlapping triangles, rather than hiding them with a
// raised decal. A vertex stores x,y,z,u,v; clipping preserves its road UV.
function junctionGeometry(j){
 if(j.meshBoundary)return j.meshBoundary;
 const outline=j.outline.map(p=>{
   const y=junctionBaseHeight(j,p.x,p.z)+junctionSurfaceOffset(j,p.x,p.z);
   return [p.x,j.allDirt||j.mixed?max(y,terrainMeshHeight(p.x,p.z)+GRAVEL_GROUND_GAP):y,p.z]
 });
 const sectors=outline.map((a,i)=>{
   const b=outline[(i+1)%outline.length],c=[j.x,0,j.z];
   return {edges:[[c,a],[a,b],[b,c]],x0:min(c[0],a[0],b[0]),x1:max(c[0],a[0],b[0]),z0:min(c[2],a[2],b[2]),z1:max(c[2],a[2],b[2])}
 });
 return j.meshBoundary={outline,sectors}
}
function roadPolyArea(poly){
 let a=0;for(let i=1;i+1<poly.length;i++)a+=(poly[i][0]-poly[0][0])*(poly[i+1][2]-poly[0][2])-(poly[i][2]-poly[0][2])*(poly[i+1][0]-poly[0][0]);
 return abs(a)*.5
}
function splitRoadPoly(poly,a,b){
 const left=[],right=[],side=p=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
 for(let i=0;i<poly.length;i++){
   const p=poly[i],q=poly[(i+1)%poly.length],d=side(p),e=side(q);
   if(d>=-1e-8)left.push(p);if(d<=1e-8)right.push(p);
   if(d>1e-8&&e< -1e-8||d< -1e-8&&e>1e-8){const t=d/(d-e),v=p.map((n,k)=>mix(n,q[k],t));left.push(v);right.push(v)}
 }return [left,right]
}
// Split a road polygon at the actual four-metre terrain lattice. The
// minimum separation is then exact on the entire polygon, not just at
// its original vertices. Only the rare low faces are subdivided.
const GRAVEL_GROUND_GAP=.105;
function gravelTerrainPieces(poly,gap=GRAVEL_GROUND_GAP){
 const x0=min(...poly.map(p=>p[0])),x1=max(...poly.map(p=>p[0])),z0=min(...poly.map(p=>p[2])),z1=max(...poly.map(p=>p[2]));
 let pieces=[poly];
 const split=(a,b)=>{
   pieces=pieces.flatMap(p=>{
     const [l,r]=splitRoadPoly(p,a,b);
     return roadPolyArea(l)>1e-9&&roadPolyArea(r)>1e-9?[l,r]:[p]
   })
 };
 for(let x=floor(x0/4)*4+4;x<x1-1e-7;x+=4)split([x,0,z0-1],[x,0,z1+1]);
 for(let z=floor(z0/4)*4+4;z<z1-1e-7;z+=4)split([x0-1,0,z],[x1+1,0,z]);
 pieces=pieces.flatMap(p=>{
   const x=floor(p.reduce((n,q)=>n+q[0],0)/p.length/4)*4,z=floor(p.reduce((n,q)=>n+q[2],0)/p.length/4)*4;
   const [l,r]=splitRoadPoly(p,[x,0,z],[x+4,0,z+4]);
   return roadPolyArea(l)>1e-9&&roadPolyArea(r)>1e-9?[l,r]:[p]
 });
 if(pieces.every(p=>p.every(v=>v[1]>=terrainMeshHeight(v[0],v[2])+gap-1e-7)))return [poly];
 return pieces.map(p=>p.map(v=>{const q=v.slice();q[1]=max(v[1],terrainMeshHeight(v[0],v[2])+gap);return q}))
}
// The same corrected triangles are used by tyre marks and potholes.
// A small lazy cache keyed by the existing route segments avoids work
// on every wheel/leaf sample; the cache cannot grow beyond the map.
const gravelRibbonCache=new WeakMap();
function gravelRibbonTriangles(seg){
 if(gravelRibbonCache.has(seg))return gravelRibbonCache.get(seg);
 const {r,p,q}=seg,out=[];
 for(let k=0;k<4;k++){
   const l=k*.5-1,t=l+.5,A=roadRibbonPoint(r,p,l),B=roadRibbonPoint(r,p,t),C=roadRibbonPoint(r,q,t),D=roadRibbonPoint(r,q,l);
   for(const tri of [[A,B,C],[A,C,D]])for(const poly of (r.ground?gravelTerrainPieces(tri):[tri])){
     for(let i=1;i+1<poly.length;i++)if(roadPolyArea([poly[0],poly[i],poly[i+1]])>1e-8)out.push([poly[0],poly[i],poly[i+1]])
   }
 }
 gravelRibbonCache.set(seg,out);return out
}
function ribbonHeightAt(tris,x,z){
 let best=-Infinity;
 for(const [a,b,c] of tris){
   const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2],den=dx*ez-dz*ex;
   if(abs(den)<1e-9)continue;
   const u=((x-a[0])*ez-(z-a[2])*ex)/den,v=(dx*(z-a[2])-dz*(x-a[0]))/den;
   if(min(u,v,1-u-v)>=-1e-6)best=max(best,a[1]*(1-u-v)+b[1]*u+c[1]*v)
 }
 return best
}
function gravelRoadVisualHeight(x,z,n){
 const j=junctionPad(x,z);
 if(j)return max(terrainMeshHeight(x,z)+(j.allDirt||j.mixed?GRAVEL_GROUND_GAP:.06),visualGround(x,z)+junctionSurfaceOffset(j,x,z));
 if(n.segment){
   const y=ribbonHeightAt(gravelRibbonTriangles(n.segment),x,z);
   if(Number.isFinite(y))return y
 }
 // The nearest centreline can belong to the adjacent segment at a bend.
 let y=-Infinity;
 for(const seg of roadGrid.get(gridKey(x,z))||[]){
   if(seg===n.segment||seg.r!==n.r||min(dist2(seg.p,{x,z}),dist2(seg.q,{x,z}))>n.r.width+6)continue;
   y=max(y,ribbonHeightAt(gravelRibbonTriangles(seg),x,z))
 }
 return y
}
function cutRoadSector(poly,sec){
 if(poly.every(p=>p[0]<sec.x0)||poly.every(p=>p[0]>sec.x1)||poly.every(p=>p[2]<sec.z0)||poly.every(p=>p[2]>sec.z1))return [poly];
 let inside=poly;const outside=[];
 for(const [a,b] of sec.edges){
   const [left,right]=splitRoadPoly(inside,a,b);
   if(roadPolyArea(left)<1e-8)return [poly]; // no actual intersection
   if(roadPolyArea(right)>1e-8)outside.push(right);
   inside=left
 }
 return outside
}
function cutRoadJunction(poly,j){
 if(poly.every(p=>junctionBoundary(j,p[0],p[2]).distance>.04))return [];
 let out=[poly];for(const sec of junctionGeometry(j).sectors){
   out=out.flatMap(p=>cutRoadSector(p,sec));if(!out.length)break
 }
 return out
}
function junctionSeamHeight(j,x,z){
 const b=junctionBoundary(j,x,z);if(abs(b.distance)>.024)return null;
 const outline=junctionGeometry(j).outline,a=outline[b.index],q=outline[(b.index+1)%outline.length],dx=q[0]-a[0],dz=q[2]-a[2];
 const t=clamp(((x-a[0])*dx+(z-a[2])*dz)/max(1e-9,dx*dx+dz*dz));
 const y=mix(a[1],q[1],t);return j.allDirt||j.mixed?max(y,terrainMeshHeight(x,z)+GRAVEL_GROUND_GAP):y
}
function junctionRoadNormal(x,z){
 return norm([visualGround(x-.65,z)-visualGround(x+.65,z),1.3,visualGround(x,z-.65)-visualGround(x,z+.65)])
}
function roadFace(m,poly,mat,near,road){
 const jData=poly.map(v=>{let best=null;for(const j of near){const a=junctionAppearance(v[0],v[2],j);if(a&&(!best||a.dist>best.dist))best=a}return best});
 const mixed=mat!==47&&mat!==105&&jData.some(a=>a&&a.j.mixed&&a.blend>0);
 const id=mixed?101:mat===3?99:mat===47?100:mat===103?106:mat===104?107:mat===105?108:98;
 const prepared=poly.map((v,k)=>{
   const a=jData[k],p=v.slice(),blend=a?.blend||0;
   if(a){const y=junctionSeamHeight(a.j,p[0],p[2]);if(y!=null)p[1]=y;p[3]=(p[3]<0?-1:1)*mix(abs(p[3]),a.edge,blend)}
   p.push(blend,mix(road.ground?1:0,a?.gravel??(road.ground?1:0),blend));return p
 });
 const parts=road.ground||mixed?gravelTerrainPieces(prepared):[prepared];
 for(const part of parts)for(let i=1;i+1<part.length;i++){
   const t=[part[0],part[i],part[i+1]];
   if(roadPolyArea(t)<1e-8)continue;
   const n=norm(cross(vsub(t[1],t[0]),vsub(t[2],t[0]))),base=m.data.length/12;
   for(const v of t){
     const p=v.slice(0,3),blend=v[5],sn=blend>.001?junctionRoadNormal(p[0],p[2]):n;
     const nn=blend>.001?norm(n.map((c,i)=>mix(c,sn[i]*(n[1]<0?-1:1),blend))):n;
     m.vertex(p,nn,[blend,v[6],road.slip?.3:road.motorway?.6:1],id,v[3],v[4])
   }
   m.indices.push(base,base+1,base+2)
 }
}
function emitRoadQuad(m,points,uv,mat,road,near,paint='ffffff'){
 if(!near.length&&!road.ground){m.quad(...points,paint,mat,uv);return}
 const vertices=points.map((p,i)=>[...p,uv[i*2],uv[i*2+1]]);
 for(const tri of [[vertices[0],vertices[1],vertices[2]],[vertices[0],vertices[2],vertices[3]]]){
   let polys=[tri];
   for(const j of near)polys=polys.flatMap(p=>cutRoadJunction(p,j));
   if(near.length){for(const p of polys)roadFace(m,p,mat,near,road);continue}
   for(const poly of gravelTerrainPieces(tri))for(let i=1;i+1<poly.length;i++){
     const t=[poly[0],poly[i],poly[i+1]];if(roadPolyArea(t)<1e-8)continue;
     const n=norm(cross(vsub(t[1],t[0]),vsub(t[2],t[0]))),base=m.data.length/12;
     for(const v of t)m.vertex(v.slice(0,3),n,[1,1,1],mat,v[3],v[4]);
     m.indices.push(base,base+1,base+2)
   }
 }
}
function roadJunctions(p,q,width){
 const x=(p.x+q.x)*.5,z=(p.z+q.z)*.5;
 const nearby=junctionGrid.get(gridKey(x,z))||[];
 return nearby.filter(j=>hypot(x-j.x,z-j.z)<j.radius+width+9)
}
function buildRoadsRaw(m,tile){
 const ground=(x,z,offset=0)=>[x,(offset?visualGround(x,z):height(x,z))+offset,z];
 buildAirportSurface(m,tile);
 for(let {p,q,r,junction,crosswalk}of tile.segments){
   if(r.airport)continue;
   let h=(r.ground?.086:.122)+roadLift(r);
   if(inPlaza(p.x,p.z)&&inPlaza(q.x,q.z))continue;
   let width=r.width*(r.ground?1.13:1.09);
   const bridge=r.bridge&&p.s>=r.bridge.start-.001&&q.s<=r.bridge.end+.001?r.bridge:null;
   const tunnel=tunnels.find(t=>r===t.route&&p.s>=t.start&&q.s<=t.end);
   const point=(pos,t)=>roadRibbonPoint(r,pos,t,bridge);
   const near=tunnel?[]:roadJunctions(p,q,width).filter(j=>j.roads.has(r)&&(!bridge||j.skyway)&&(!j.deckY||bridge));
   // The paint pattern is part of the road material, not a second coplanar
   // mesh. Zebra crossings, curbs and shoulder dashes cannot z-fight.
   const roadMat=tunnel?77:r.ground?3:r.highway?(junction?47:105):
     crosswalk&&town(p.x,p.z)?103:r.circuit&&!junction?104:junction&&!near.length?16:2;
   // Paint layout in the vertex colour: blue selects the lane pattern, red and
   // green mark a dashed edge beside a slip road on the left or right.
   const open=side=>bridge?.gaps?.some(()=>viaductWallFade(bridge,(p.s+q.s)*.5,side)===0&&bridge.gaps.length)&&(r.motorway||r.slip);
   const paint=r.motorway||r.slip?(open(-1)?'80':'ff')+(open(1)?'80':'ff')+(r.motorway?'99':'4d'):'ffffff';
   for(let i=0;i<4;i++){
     let l=i*.5-1,t=l+.5;
     const a=slipEdge(p,l),b=slipEdge(p,t),c=slipEdge(q,t),d=slipEdge(q,l);
     if(r.slip&&abs(b-a)+abs(c-d)<.002)continue;
     emitRoadQuad(m,[point(p,l),point(p,t),point(q,t),point(q,l)],[a,p.s,b,p.s,c,q.s,d,q.s],roadMat,r,near,paint)
   }
   if(bridge){
     const x=(p.x+q.x)*.5,z=(p.z+q.z)*.5,j=bridge.viaduct?junctionPad(x,z,0):null;
     if(!j?.skyway||!j.roads.has(r))buildBridgeSpan(m,bridge,p,q,h)
   }
   if(!bridge&&!junction&&!crosswalk&&!tunnel&&!r.ground&&!r.highway&&!r.circuit&&town(p.x,p.z)&&town(q.x,q.z)&&![-1,1].some(side=>accessAt(p.x+cos(p.a)*side*(width+1),p.z+sin(p.a)*side*(width+1),2)||accessAt(q.x+cos(q.a)*side*(width+1),q.z+sin(q.a)*side*(width+1),2))){
     const path=(v,side,d,y)=>ground(v.x+side*cos(v.a)*(width+d),v.z+side*sin(v.a)*(width+d),h+y);
     for(const side of [-1,1]){
       const a=path(p,side,.04,.012),b=path(q,side,.04,.012),c=path(q,side,.14,.16),d=path(p,side,.14,.16);
       m.quad(a,b,c,d,'777a7b',49,[0,p.s,.0,q.s,.18,q.s,.18,p.s]);
       const e=path(p,side,2.55,.16),f=path(q,side,2.55,.16);
       m.quad(d,c,f,e,'a5a39c',49,[0,p.s,0,q.s,2.41,q.s,2.41,p.s]);
       // Low outer bevel lets freeroam cars traverse the pavement uninterrupted.
       m.quad(e,f,path(q,side,2.68,.01),path(p,side,2.68,.01),'737a70',49);
     }
   }

   if(tunnel){
     const w=r.width+1.15,style=tunnel.style;
     const level=v=>max(visualGround(v.x,v.z),visualGround(v.x-w*cos(v.a),v.z-w*sin(v.a)),visualGround(v.x+w*cos(v.a),v.z+w*sin(v.a)));
     const A=level(p),B=level(q);
     const cross=(v,x,y)=>{const X=v.x+cos(v.a)*x,Z=v.z+sin(v.a)*x;return [X,y===0?min(height(X,Z),terrainMeshHeight(X,Z))-.24:(v===p?A:B)+y,Z]};
     const band=(x0,y0,x1,y1,col,mat=32)=>m.quad(cross(p,x0,y0),cross(q,x0,y0),cross(q,x1,y1),cross(p,x1,y1),col,mat,[0,p.s,0,q.s,1,q.s,1,p.s]);
     // Concrete arch, chamfered shoulders, shallow lower tile courses and
     // continuous crown. All surfaces follow the road's grade.
     const arch=[[-w,0],[-w,1.25],[-w,4.55],[-w*.92,5.87],[-w*.72,6.84],[-w*.40,7.40],[0,7.56],[w*.40,7.40],[w*.72,6.84],[w*.92,5.87],[w,4.55],[w,1.25],[w,0]];
     for(let k=1;k<arch.length;k++){
       const [x0,y0]=arch[k-1],[x1,y1]=arch[k],lo=min(y0,y1),col=lo<1.3?'606875':lo<4.6?(style===2?'a8a9a1':'a5aeb7'):style===2?'81847e':'828c96';
       band(x0,y0,x1,y1,col);
     }
     for(const side of [-1,1]){
       band(side*(w-.042),.96,side*(w-.042),1.13,style===1?'b4d9e5':'dbc38c',59);
       band(side*(w-.065),3.05,side*(w-.065),3.12,'515962');
       band(side*(w-.10),3.14,side*(w-.10),3.23,'333c47');
       // Raised crash kerbs and sealed drainage channel.
       band(side*(w-.12),.20,side*(w-.65),.20,'a8a6a0',49);
       band(side*(w-.65),.20,side*(w-.65),.085,'888d91',receiverMat(32));
       if(floor(p.s/7)!==floor(q.s/7)){
         for(let y of [1.45,3.60]){
           const z=side*(w-.085),pp=cross(p,z,y),qq=cross(q,z,y);
           m.quad(pp,qq,cross(q,z,y+.06),cross(p,z,y+.06),'67717a',32)
         }
       }
     }
     // Paired recessed luminaires, dark housings and luminous diffusers.
     if(floor(p.s/12)!==floor(q.s/12)){
       for(const side of [-1,1]){
         const x=side*w*.43,yy=7.20,from=cross(p,x,yy),to=cross(q,x,yy);
         const lx=.42,span=.75;
         const pt=(c,u,d,y)=>[c[0]+u*cos(p.a)+sin(p.a)*d,c[1]+y,c[2]+u*sin(p.a)-cos(p.a)*d];
         m.quad(pt(from,-lx,-.15,0),pt(from,lx,-.15,0),pt(to,lx,-span,0),pt(to,-lx,-span,0),'46545e',32);
         m.quad(pt(from,-.28,0,-.028),pt(from,.28,0,-.028),pt(to,.28,-span,-.028),pt(to,-.28,-span,-.028),'deefff',7);
         tile.lights.push({p:cross(p,x,7.10),r:2.6,c:style===2?'ffe1bb':'b8e2ff'});
       }
     }
     // Portal rings cover both ends, without obstructing the opening.
     for(const [v,isStart] of [[p,abs(p.s-tunnel.start)<.01],[q,abs(q.s-tunnel.end)<.01]])if(isStart){
       const edge=(x,y)=>cross(v,x,y);
       for(let k=1;k<arch.length;k++){
         const [x,y]=arch[k-1],[X,Y]=arch[k];
         const outer=(a,b)=>edge(a===0?0:a*1.06,b===0?0:b+.57);
         m.quad(edge(x,y),edge(X,Y),outer(X,Y),outer(x,y),'b8babc',32);
       }
       const pos=edge(0,7.44),a=v.a;const at=(x,y)=>[pos[0]+cos(a)*x,pos[1]+y,pos[2]+sin(a)*x];
       m.quad(at(-1.95,.04),at(1.95,.04),at(1.95,.59),at(-1.95,.59),'465561',32);
       m.quad(at(-1.70,.13),at(1.70,.13),at(1.70,.42),at(-1.70,.42),style===2?'adcfab':'b8ebf4',7)
     }
   }
   if(!junction&&!tunnel&&!r.highway&&(r.ground||r.circuit||!town(p.x,p.z)||!town(q.x,q.z))){
     // Tiny graded road edge hides cracks when a curved road crosses a coarse
     // hillside triangle. Cars remain free to leave the road.
     for(const side of [-1,1]){
       const base=v=>{const x=v.x+cos(v.a)*side*(width+.48),z=v.z+sin(v.a)*side*(width+.48);return [x,min(height(x,z),terrainMeshHeight(x,z))-.02,z]};
       m.quad(point(p,side),point(q,side),base(q),base(p),'a8a39a',r.ground?3:16,[side,p.s,side,q.s,side*1.06,q.s,side*1.06,p.s])
     }
   }
   if(r.highway&&!bridge&&!junction&&!tunnel){
     // Flush shoulders and rumble paint, no walls or invisible collision.
     // They taper out at a bridge head and at the junctions of a feeder.
     const side=(v,k)=>ground(v.x+cos(v.a)*k,v.z+sin(v.a)*k,h+.012),span=r.bridge;
     const hard=v=>!span?1.8:1.8*smooth(0,12,max(span.start-v.s,v.s-span.end))*(junctionGrid.get(gridKey(v.x,v.z))||[]).reduce((w,j)=>j.roads.has(r)?min(w,smooth(1,13,-junctionBoundary(j,v.x,v.z).distance)):w,1);
     const wp=hard(p),wq=hard(q);
     for(const k of [-1,1]){
       m.quad(side(p,k*width),side(q,k*width),side(q,k*(width+wq)),side(p,k*(width+wp)),'a2a7a8',16);
       const base=(v,w)=>{const x=v.x+cos(v.a)*k*(width+w+.5),z=v.z+sin(v.a)*k*(width+w+.5);return [x,min(height(x,z),terrainMeshHeight(x,z))-.02,z]};
       m.quad(side(p,k*(width+wp)),side(q,k*(width+wq)),base(q,wq),base(p,wp),'95999b',16);
       // Rumble paint is evaluated in the road shader (material 105).
     }
   }
 }
 // The approach and landing share the terrain surface and are split by tile.
 for(const st of tile.stunt||[])buildStuntStrip(m,st);
 for(const {a,b,r} of tile.access||[]){
   const P=(q,l)=>{const x=q.x+cos(q.a)*l*r.width,z=q.z+sin(q.a)*l*r.width;return [x,visualGround(x,z)+.162,z]};
   const near=roadJunctions(a,b,r.width);
   for(let k=-1;k<1;k+=.5){const points=[P(a,k),P(a,k+.5),P(b,k+.5),P(b,k)],uv=[k,a.s,k+.5,a.s,k+.5,b.s,k,b.s];if(near.length)emitRoadQuad(m,points,uv,r.ground?3:2,r,near);else m.quad(...points,r.ground?'e3d3ba':'9da6b0',r.ground?3:16,uv)}
 }
 // Service forecourts are opaque asphalt owned by the same road union as
 // the driveway. No duplicate coplanar floor in the building prop.
 for(const p of tile.servicePads||[]){
   const w=p.w,l=p.l+1.2,N=Math.ceil(w),L=Math.ceil(l);
   const V=(u,f)=>{const q=rampPoint(p,f,u);return [q.x,visualGround(q.x,q.z)+.162,q.z]};
   for(let i=0;i<N;i++)for(let j=0;j<L;j++){
     const a=mix(-w,w,i/N),b=mix(-w,w,(i+1)/N),c=mix(-l,l,j/L),d=mix(-l,l,(j+1)/L);
     m.quad(V(a,c),V(a,d),V(b,d),V(b,c),'9ba0a3',receiverMat(49))
   }
 }
 for(const j of tile.junctions||[])buildJunctionPad(m,j);
 for(const q of tile.roundabouts)buildRoundabout(m,q)
}
// One visible opaque ground surface per horizontal position. Road ribbons,
// their junctions, shoulders, paved accesses, paint and pothole patches are
// clipped to deterministic tile ownership, then resolved as a planar union.
// Elevated bridge decks and genuinely vertical structures remain independent.
const ROAD_SURFACE_MATS=new Set([0,1,2,3,16,47,49,76,77,98,99,100,101,103,104,105,106,107,108]);
function surfaceBounds(poly){
 return {x0:min(...poly.map(p=>p[0])),x1:max(...poly.map(p=>p[0])),z0:min(...poly.map(p=>p[2])),z1:max(...poly.map(p=>p[2]))}
}
function surfaceSector(poly){
 let area=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];area+=a[0]*b[2]-a[2]*b[0]}
 const pts=area<0?[...poly].reverse():poly;
 return {...surfaceBounds(pts),edges:pts.map((a,i)=>[a,pts[(i+1)%pts.length]])}
}
function surfaceBins(bounds,fn){
 for(let x=floor(bounds.x0/4);x<=floor(bounds.x1/4);x++)for(let z=floor(bounds.z0/4);z<=floor(bounds.z1/4);z++)fn(x+','+z)
}
function surfaceCandidates(grid,poly){
 const list=new Set();
 surfaceBins(surfaceBounds(poly),key=>{for(const item of grid.get(key)||[])list.add(item)});
 return list
}
function surfaceIndex(grid,poly){
 const sec=surfaceSector(poly);
 surfaceBins(sec,key=>{let a=grid.get(key);if(!a)grid.set(key,a=[]);a.push(sec)})
}
function surfaceSubtract(poly,grid){
 let parts=[poly];
 for(const sec of surfaceCandidates(grid,poly)){
   parts=parts.flatMap(p=>cutRoadSector(p,sec));if(!parts.length)break
 }
 return parts
}
function emitGroundPolygon(mesh,poly,snow=false){
 if(roadPolyArea(poly)<1e-8)return;
 const base=mesh.data.length/12;
 for(const p of poly){
   if(snow){
     // Upper bits of this existing highp attribute carry depth in cm.
     // Lower byte preserves the original material (including blend).
     const depth=round(snowDepthAt(p[0],p[2])*100);
     const q=p.slice();q[9]+=256*depth;mesh.data.push(...q)
   }else mesh.data.push(...p)
 }
 for(let i=1;i+1<poly.length;i++)if(roadPolyArea([poly[0],poly[i],poly[i+1]])>1e-8)mesh.indices.push(base,base+i,base+i+1)
}
function appendGroundPolygon(mesh,poly){
 if(roadPolyArea(poly)<1e-8)return;
 const b=surfaceBounds(poly);
 if(b.x1<snowBasin.x-snowBasin.rx-2||b.x0>snowBasin.x+snowBasin.rx+2||b.z1<snowBasin.z-snowBasin.rz-2||b.z0>snowBasin.z+snowBasin.rz+2){emitGroundPolygon(mesh,poly);return}
 // Retain the original face plane and split on the common snow lattice.
 // Adjacent clipped road/terrain polygons therefore displace identically
 // along their shared boundaries, even at T-junctions or tile edges.
 const k=SNOW_SKIN_STEP;
 for(let i=1;i+1<poly.length;i++){
   let parts=[[poly[0],poly[i],poly[i+1]]];
   const split=(a,b)=>{
     parts=parts.flatMap(p=>{
       const [l,r]=splitRoadPoly(p,a,b);
       return roadPolyArea(l)>1e-8&&roadPolyArea(r)>1e-8?[l,r]:[p]
     })
   };
   for(let x=floor(b.x0/k)*k+k;x<b.x1-1e-8;x+=k)split([x,0,b.z0-1],[x,0,b.z1+1]);
   for(let z=floor(b.z0/k)*k+k;z<b.z1-1e-8;z+=k)split([b.x0-1,0,z],[b.x1+1,0,z]);
   for(const p of parts){
     const x=floor(p.reduce((n,v)=>n+v[0],0)/p.length/k)*k,z=floor(p.reduce((n,v)=>n+v[2],0)/p.length/k)*k;
     const [l,r]=splitRoadPoly(p,[x,0,z],[x+k,0,z+k]);
     if(roadPolyArea(l)>1e-8&&roadPolyArea(r)>1e-8){emitGroundPolygon(mesh,l,true);emitGroundPolygon(mesh,r,true)}
     else emitGroundPolygon(mesh,p,true)
   }
 }
}
// Ordinary 4m terrain cells are the vast majority of the snow basin.
 // Use nine shared vertices rather than allocating eight independent
 // triangles. The four sub-cells retain the original terrain diagonal.
function appendTerrainCell(mesh,a,b,c,d){
 const x=a[0],z=a[2];
 if(x+4<snowBasin.x-snowBasin.rx-2||x>snowBasin.x+snowBasin.rx+2||z+4<snowBasin.z-snowBasin.rz-2||z>snowBasin.z+snowBasin.rz+2){emitGroundPolygon(mesh,[a,b,c,d]);return}
 const depths=[];
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)depths.push(round(snowNode(x+i*2,z+j*2)*100));
 if(!depths.some(v=>v>0)){emitGroundPolygon(mesh,[a,b,c,d]);return}
 const base=mesh.data.length/12;
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
   const u=i/2,v=j/2,p=a.map((q,k)=>v>=u?q*(1-v)+b[k]*(v-u)+c[k]*u:q*(1-u)+c[k]*v+d[k]*(u-v));
   p[9]+=256*depths[i*3+j];mesh.data.push(...p)
 }
 for(let i=0;i<2;i++)for(let j=0;j<2;j++){
   const n=base+i*3+j;mesh.indices.push(n,n+1,n+4,n,n+4,n+3)
 }
}
function appendRawTriangle(mesh,verts){
 const base=mesh.data.length/12;
 for(const p of verts)mesh.data.push(...p);
 mesh.indices.push(base,base+1,base+2)
}
function appendGroundMesh(mesh,other){
 const base=mesh.data.length/12;
 for(const v of other.data)mesh.data.push(v);
 for(const i of other.indices)mesh.indices.push(base+i)
}
function clipSurfaceToTile(poly,rect){
 if(poly.every(p=>p[0]>=rect.x0&&p[0]<=rect.x1&&p[2]>=rect.z0&&p[2]<=rect.z1))return poly;
 const b=surfaceBounds(poly);
 if(b.x1<=rect.x0||b.x0>=rect.x1||b.z1<=rect.z0||b.z0>=rect.z1)return [];
 const corners=[[rect.x0,0,rect.z0],[rect.x1,0,rect.z0],[rect.x1,0,rect.z1],[rect.x0,0,rect.z1]];
 for(let i=0;i<4&&poly.length>=3;i++)poly=splitRoadPoly(poly,corners[i],corners[(i+1)%4])[0];
 return poly.length>=3?poly:[]
}
function rawRoadSurfaces(tile){
 const real=worldTiles.get(tile.key)===tile,old=real&&roadSurfaceCache.get(tile.key);
 if(old){roadSurfaceCache.delete(tile.key);roadSurfaceCache.set(tile.key,old);return old}
 const raw=new Mesh(),rest=new Mesh(),faces=[],copy={...tile,lights:[]},heights=new Map();
 buildRoadsRaw(raw,copy);buildPotholes(raw,copy);
 const groundHeight=p=>{
   const key=p[0]+','+p[2];let y=heights.get(key);
   if(y===undefined){y=terrainMeshHeight(p[0],p[2]);heights.set(key,y)}return y
 };
 for(let i=0;i<raw.indices.length;i+=3){
   const v=raw.indices.slice(i,i+3).map(j=>raw.data.slice(j*12,j*12+12)),mat=round(v[0][9]%128),area=roadPolyArea(v);
   // Close-to-ground horizontal road faces are the only layers included.
   // No cutting holes below elevated bridges, tunnels or buildings.
   if(!ROAD_SURFACE_MATS.has(mat)||area<1e-7){appendRawTriangle(rest,v);continue}
   const delta=v.map(p=>p[1]-groundHeight(p)),low=min(...delta),high=max(...delta);
   if(high>.72||low<-.32){appendRawTriangle(rest,v);continue}
   const paint=mat===0||mat===76;
   const priority=paint?7:mat===1?6:low<.015?0:mat===16||mat===49?2:mat>=98?5:4;
   const h=(delta[0]+delta[1]+delta[2])/3;
   faces.push({poly:v,priority,h,source:tile.key??0,order:i,bounds:surfaceBounds(v)})
 }
 const result={rest,faces,lights:copy.lights};
 if(real){roadSurfaceCache.set(tile.key,result);while(roadSurfaceCache.size>18)roadSurfaceCache.delete(roadSurfaceCache.keys().next().value)}
 return result
}
function buildRoads(m,tile){
 const startX=tile.i*TILE,startZ=tile.j*TILE,rect={x0:startX,x1:startX+TILE,z0:startZ,z1:startZ+TILE},real=worldTiles.get(tile.key)===tile;
 const own=rawRoadSurfaces(tile),faces=[];
 if(real){
   // All touching ribbons are assigned to this tile, including ones whose
   // centre-line segment belongs to a neighbour. No streaming seam overlap.
   for(let i=tile.i-1;i<=tile.i+1;i++)for(let j=tile.j-1;j<=tile.j+1;j++){
     const t=worldTiles.get(i+j*100);if(!t)continue;
     if(t!==tile&&!t.segments.length&&!t.roundabouts.length&&!t.access?.length&&!t.stunt?.length&&!t.junctions?.length&&!t.potholes?.length&&!t.servicePads?.length&&!airportReserved(t.x,t.z,96))continue;
     const raw=t===tile?own:rawRoadSurfaces(t);
     for(const f of raw.faces)if(f.bounds.x1>rect.x0&&f.bounds.x0<rect.x1&&f.bounds.z1>rect.z0&&f.bounds.z0<rect.z1)faces.push(f)
   }
 }else faces.push(...own.faces);
 faces.sort((a,b)=>b.priority-a.priority||b.h-a.h||a.source-b.source||a.order-b.order);
 const cover=new Map();
 for(const f of faces){
   const poly=real?clipSurfaceToTile(f.poly,rect):f.poly;if(roadPolyArea(poly)<1e-8)continue;
   // Keep only the part not yet owned by a higher-priority road or paint
   // patch. Even co-planar polygons have disjoint interiors afterwards.
   const parts=surfaceSubtract(poly,cover);
   for(const p of parts)appendGroundPolygon(m,p);
   if(parts.length)surfaceIndex(cover,poly)
 }
 // Build terrain out of its real 4m lattice, subtracting exactly the
 // accepted road footprints. Road and grass never occupy the same pixels.
 const n=TILE/4+1,H=Array.from({length:n+2},(_,i)=>Array.from({length:n+2},(_,j)=>height(startX+(i-1)*4,startZ+(j-1)*4)));
 const G=(i,j)=>{const p=[startX+i*4,H[i+1][j+1],startZ+j*4],N=norm([H[i][j+1]-H[i+2][j+1],8,H[i+1][j]-H[i+1][j+2]]);return [...p,...N,1,1,1,1,0,0]};
 for(let i=0;i<n-1;i++)for(let j=0;j<n-1;j++){
   const a=G(i,j),b=G(i,j+1),c=G(i+1,j+1),d=G(i+1,j);
   // Fast path for ordinary forest/mountain cells.
   if(!cover.has(floor(a[0]/4)+','+floor(a[2]/4))){appendTerrainCell(m,a,b,c,d);continue}
   for(const tri of [[a,b,c],[a,c,d]])for(const p of surfaceSubtract(tri,cover))appendGroundPolygon(m,p)
 }
 appendGroundMesh(m,own.rest);
 // Lights are generated once per owner tile, not for every neighbour.
 if(tile.lights)tile.lights.push(...own.lights)
}
function buildJunctionPad(m,j){
 const {outline}=junctionGeometry(j),N=outline.length,steps=6,mat=j.mixed?101:j.allDirt?99:98;
 // Cache shared vertices so every radial strip has precisely the same
 // normal and edge profile along its neighbours, including the centre.
 const rings=Array.from({length:N},(_,i)=>Array.from({length:steps+1},(_,k)=>{
   const t=k/steps,x=mix(j.x,outline[i][0],t),z=mix(j.z,outline[i][2],t);
   const y=k===steps?outline[i][1]:junctionBaseHeight(j,x,z)+junctionSurfaceOffset(j,x,z);
   const a=junctionAppearance(x,z,j),n=junctionRoadNormal(x,z);
   return {p:[x,y,z],n,u:a.edge,v:0,col:[1,a.gravel,1]}
 }));
 const face=(...v)=>{
   const packed=v.map(a=>[...a.p,a.u,a.v,...a.col]);
   const tris=v.length===4?[[packed[0],packed[1],packed[2]],[packed[0],packed[2],packed[3]]]:[packed];
   for(const tri of tris)for(const poly of (j.allDirt||j.mixed?gravelTerrainPieces(tri):[tri]))for(let k=1;k+1<poly.length;k++){
     const t=[poly[0],poly[k],poly[k+1]];if(roadPolyArea(t)<1e-8)continue;
     const base=m.data.length/12;for(const a of t){const p=a.slice(0,3),y=junctionSeamHeight(j,p[0],p[2]);if(y!=null)p[1]=y;m.vertex(p,junctionRoadNormal(p[0],p[2]),a.slice(5,8),mat,a[3],a[4])}m.indices.push(base,base+1,base+2)
   }
 };
 for(let i=0;i<N;i++){
   const a=rings[i],b=rings[(i+1)%N];
   face(a[0],b[1],a[1]);
   for(let k=2;k<=steps;k++)face(a[k-1],b[k-1],b[k],a[k]);
   // Only close the genuine roadside edge; where a road exits, the
   // cut ribbon and pad share the polygon edge and no skirt is needed.
   const A=a[steps],B=b[steps],mid=nearest((A.p[0]+B.p[0])*.5,(A.p[2]+B.p[2])*.5);
   if(!mid.r||mid.d>mid.r.width*(mid.r.ground?1.13:1.09)+.08){
     const low=v=>[v[0],j.deckY!=null?v[1]-.76:min(height(v[0],v[2]),terrainMeshHeight(v[0],v[2]))+.045,v[2]];
     const color=[1,(A.col[1]+B.col[1])*.5,1];m.quad(A.p,B.p,low(B.p),low(A.p),color,mat,[1,0,1,0,1,0,1,0])
   }
 }
 if(j.deckY!=null){
   const center=[j.x,j.deckY+j.topOffset-.76,j.z];
   const base=height(j.x,j.z),span=center[1]-base;
   if(span>2){
     const old=m.frame;m.frame=matrix(j.x,base-.24,j.z,0);
     m.box(0,0,0,3.6,span+.24,3.6,'879197',32);
     m.box(0,span-.52,0,10.4,.58,4.6,'77828a',32);m.frame=old
   }
   for(let i=0;i<N;i++){const a=outline[i],b=outline[(i+1)%N];m.tri(center,[a[0],a[1]-.76,a[2]],[b[0],b[1]-.76,b[2]],'626b72',receiverMat(32))}
   for(const {p,q} of elevatedJunctionEdges(j)){
     const at=v=>[v.x,junctionBaseHeight(j,v.x,v.z)+junctionSurfaceOffset(j,v.x,v.z),v.z];
     const a=at(p),b=at(q),dx=q.x-p.x,dz=q.z-p.z,l=max(.001,hypot(dx,dz)),nx=dz/l,nz=-dx/l;
     const off=(v,x,y)=>[v[0]+nx*x,v[1]+y,v[2]+nz*x];
     const band=(x,y,X,Y,c)=>m.quad(off(a,x,y),off(b,x,y),off(b,X,Y),off(a,X,Y),c,32);
     // Match the bevelled parapets on the motorway itself.
     band(-.24,.015,-.17,.32,'a8aba9');
     band(-.17,.32,.04,1.51,'a0a6aa');
     band(.04,1.51,.12,1.58,'bdc5c7');
     band(.12,1.58,.24,1.58,'c2c8c9');
     band(.24,1.58,.24,.015,'7e8891');
   }
 }
}
function buildStuntStrip(m,{r,f,to}){
 // Avoid duplicate pavement over the drift arena and let intersecting road
 // markings remain visible at the entry. The ramp's own deck is separate.
 const mid=rampPoint(r,(f+to)*.5),road=nearest(mid.x,mid.z);
 if(inPlaza(mid.x,mid.z))return;
 const p=(v,k,h=.112)=>{const q=rampPoint(r,v,k*stuntWidth(r,v));return [q.x,visualGround(q.x,q.z)+h,q.z]};
 const dirt=r.kind==='dirt',mat=dirt?3:16,col=dirt?'d3c0a0':'8f969d';
 for(let k=-1;k<.99;k+=.5){const q=rampPoint(r,(f+to)*.5,(k+.25)*stuntWidth(r,(f+to)*.5)),n=nearest(q.x,q.z);if(n.r&&n.d<n.r.width*.91)continue;m.quad(p(f,k),p(f,k+.5),p(to,k+.5),p(to,k),col,mat,[k,f,k+.5,f,k+.5,to,k,to])}
 if(f<0||f>=r.l){
   for(let side of [-1,1])m.quad(p(f,side*.80,.133),p(to,side*.80,.133),p(to,side*.835,.133),p(f,side*.835,.133),dirt?'dcc3a1':'e4d59e',0);
   if(!dirt&&floor((f+r.runup)/3)%2===0)m.quad(p(f,-.035,.135),p(f,.035,.135),p(to,.035,.135),p(to,-.035,.135),'dedbd1',0);
 }
 // Two clearly painted landing gates and a distance strip down the sides.
 if(f>=r.l+12&&floor(f/15)!==floor(to/15)){
   m.quad(p(f,-.95,.136),p(f,.95,.136),p(min(f+.42,to),.95,.136),p(min(f+.42,to),-.95,.136),'e2b05b',0);
 }
}
function buildRoundabout(m,q){
 const at=(x,z,h=.174)=>[x,height(x,z)+h,z],P=(a,r,h)=>at(q.x+cos(a)*r,q.z+sin(a)*r,h);
 const segments=100;
 for(let i=0;i<segments;i++){
   const a=TAU*i/segments,b=TAU*(i+1)/segments,mid=(a+b)*.5;
   // Asphalt annulus overlays straight junction geometry. The inner disk is landscaped.
   m.quad(P(a,q.inner),P(b,q.inner),P(b,q.outer),P(a,q.outer),'ffffff',16,[0,0,0,1,1,1,1,0]);
   for(let j=0;j<3;j++){const r0=(q.inner-.38)*j/3,r1=(q.inner-.38)*(j+1)/3;if(j===0)m.tri(P(a,0,.255),P(b,r1,.255),P(a,r1,.255),'ffffff',1);else m.quad(P(a,r0,.255),P(b,r0,.255),P(b,r1,.255),P(a,r1,.255),'ffffff',1)}
   m.quad(P(a,q.inner-.38,.255),P(b,q.inner-.38,.255),P(b,q.inner,.277),P(a,q.inner,.277),'b7b4ad',receiverMat(32));
   m.quad(P(a,q.inner,.277),P(b,q.inner,.277),P(b,q.inner,.174),P(a,q.inner,.174),'84858a',receiverMat(32));
   m.quad(P(a,q.inner+.32,.187),P(b,q.inner+.32,.187),P(b,q.inner+.47,.187),P(a,q.inner+.47,.187),'d8d9cb',0);
   if(q.arms.every(k=>abs(angle(mid-k))>.47)){
     m.quad(P(a,q.outer-.35,.187),P(b,q.outer-.35,.187),P(b,q.outer-.16,.187),P(a,q.outer-.16,.187),'dedfd5',0);
     m.quad(P(a,q.outer,.18),P(b,q.outer,.18),P(b,q.outer+.28,.10),P(a,q.outer+.28,.10),'888b8d',receiverMat(32));
   }
 }
 // Gentle flares into the circle and give-way teeth on the left-hand entries.
 for(const t of [...q.turns,...q.ends]){
   for(const pts of [t.enter,t.leave])for(let j=1;j<pts.length;j++){
     const a=pts[j-1],b=pts[j];if(max(dist2(a,q),dist2(b,q))<q.outer-2.5)continue;
     const edge=(p,k)=>at(p.x+cos(p.a)*k,p.z+sin(p.a)*k,.17);
     m.quad(edge(a,-3),edge(a,3),edge(b,3),edge(b,-3),'ffffff',16)
   }
   const e=t.enter.reduce((a,b)=>abs(dist2(a,q)-q.outer-.7)<abs(dist2(b,q)-q.outer-.7)?a:b);
   const local=(side,fwd)=>at(e.x+cos(e.a)*side+sin(e.a)*fwd,e.z+sin(e.a)*side-cos(e.a)*fwd,.193);
   for(let k=-2;k<=2;k++){const s=k*.83;m.tri(local(s-.30,-.04),local(s+.30,-.04),local(s,-.68),'e7e4d9',0)}
 }
 // Clockwise lane arrows, and compact gardens that do not obstruct the carriageway.
 for(let i=0;i<4;i++){
   const a=q.style*.19+PI/4+i*PI/2,p=roundPoint(q,a);
   const v=(s,f)=>at(p.x+cos(p.a)*s+sin(p.a)*f,p.z+sin(p.a)*s-cos(p.a)*f,.192);
   m.quad(v(-.14,-1.75),v(.14,-1.75),v(.14,.62),v(-.14,.62),'d8dcd5',0);
   m.tri(v(-.60,.41),v(.60,.41),v(0,1.15),'d8dcd5',0);
 }
 for(let j=0;j<8;j++){
   const a=TAU*j/8+q.style*.14,r=q.inner-2.25,x=q.x+cos(a)*r,z=q.z+sin(a)*r,y=min(height(x,z),terrainMeshHeight(x,z))+.18;
   for(let k=0;k<5;k++){const b=k*2.399+j*.49;leafCard(m,x+cos(b)*.32,y+.4+.13*sin(k*3.3),z+sin(b)*.32,.88,.65,b,.54*sin(k*2.3),[.62+.13*sin(j),.73,.49],43)}
   if(j%2===q.style%2)for(let k=0;k<3;k++)leafCard(m,x+.22,y+.65,z-.14,.68,.47,k*2.399+j,.43*sin(k*2.4),[.95,.56,.78],73)
 }
}
// Varied original Japanese hip roofs: curved eaves, tile skirts and a
// rounded ridge, with a broad platform only on multi-storey temple roofs.
function roof(m,y,w,d,h,terrace=false){
 const iw=terrace?max(.30,w-1.25):w>d?max(.31,w-d*.82):.13;
 const id=terrace?max(.30,d-1.25):d>=w?max(.31,d-w*.82):.13;
 const rings=[[0,.08],[.14,.053],[.34,.23],[.65,.63],[1,1]],n=6,tiles='3c414c';
 const P=(axis,side,i,j)=>{
   const [t,height]=rings[j],u=i/n*2-1,X=mix(w,iw,t),Z=mix(d,id,t);
   const lift=.12*(1-t)**2*abs(u)**3;
   return axis===0?[u*X,y+h*height+lift,side*Z]:[side*X,y+h*height+lift,u*Z]
 };
 for(let axis=0;axis<2;axis++)for(const side of [-1,1]){
   for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++){
     const a=P(axis,side,i,j-1),b=P(axis,side,i+1,j-1),c=P(axis,side,i+1,j),d=P(axis,side,i,j);
     const q=[a,b,c,d],normal=norm(cross(vsub(b,a),vsub(d,a)));
     if(normal[1]<0)q.reverse();
     m.quad(...q,j===1?'323843':tiles,33);
   }
   for(let i=0;i<n;i++){
     const a=P(axis,side,i,0),b=P(axis,side,i+1,0),A=[a[0],y-.12,a[2]],B=[b[0],y-.12,b[2]];
     m.quad(a,b,B,A,'292d38',35);m.tube(a,b,.072,.072,'343741',0,6,false);
   }
   // Hip ridge at the meeting of slopes; no floating decorative tusks.
   if(axis===0)for(const corner of [0,n])for(let j=1;j<rings.length;j++){
     const a=P(axis,side,corner,j-1),b=P(axis,side,corner,j);a[1]+=.040;b[1]+=.040;
     m.tube(a,b,.077,.067,'424852',0,7,false)
   }
 }
 if(terrace)m.box(0,y+h-.05,0,iw*2,.08,id*2,'373944',33);
 else{
   const alongX=iw>id;
   m.tube(alongX?[-iw,y+h+.037,0]:[0,y+h+.037,-id],alongX?[iw,y+h+.037,0]:[0,y+h+.037,id],.117,.117,'414853',0,10,true);
   for(const side of [-1,1])m.ellipsoid(alongX?side*iw:0,y+h+.055,alongX?0:side*id,.15,.16,.15,'3b424e',0,10,5)
 }
}
function parkingSolids(p,add){
 // All values use absolute world altitude. Roof parapets do not obstruct
 // cars driving below them, while the roof slab occludes aerial vision.
 const point=(s,f)=>rampPoint(p,f,s);
 const base=(s,f)=>{const q=point(s,f);return min(height(q.x,q.z),terrainMeshHeight(q.x,q.z))-.18};
 const box=(s,f,w,l,b,t,vision=false)=>add(s,f,w,l,b,t,vision);
 const middle=(p.entry+p.end)*.5;
 box(0,middle,p.w,(p.end-p.entry)*.5,p.top-.35,p.top+.15,true);
 for(const s of [-(p.w-1.25),p.w-1.25])for(const f of [-10,1,13,22])box(s,f,.43,.43,base(s,f),p.top+.13);
 for(const s of [-p.w*.48,p.w*.48])for(const f of [1,17])box(s,f,.34,.34,base(s,f),p.top-.24);
 for(const side of [-1,1]){
   // A partial solid lower-floor screen with open front/rear entrances.
   box(side*(p.w-.35),5.5,.25,11.2,base(side*(p.w-.35),5.5)-1.5,p.top-.28);
   box(side*(p.w-.27),middle,.30,(p.end-p.entry)*.5,p.top+.12,p.top+1.33);
   for(const f of [p.entry+.30,p.end-.30]){
     const s=side*(p.w+5.35)*.5,w=(p.w-5.35)*.5;
     box(s,f,w,.3,p.top+.12,p.top+1.33)
   }
   for(let f=p.start+2;f<p.entry;f+=3.0){
     const z=min(p.entry,f+1.5),q=point(side*4.88,z),h=parkingRampHeight(p,q.x,q.z,z);
     box(side*4.88,z,.17,min(1.5,p.entry-f),base(side*4.88,z)-.15,h+1.02)
   }
 }
}
function registerParkingSolids(p){parkingSolids(p,(s,f,w,l,b,t,vision)=>addLayerSolid(p,s,f,w,l,b,t,vision))}
function hideWallSections(w,fn){
 for(let f=-w.l;f<w.l;f+=2.75)fn(0,f+1.375,.29,1.375);
 for(let s=1.5;s<9;s+=3)fn(s,-w.l,.1+1.5,.29)
}
function registerHideWall(w){hideWallSections(w,(s,f,hw,hl)=>{
 const q=rampPoint(w,f,s),h=visualGround(q.x,q.z);addLayerSolid(w,s,f,hw,hl,h-.75,h+w.h)
})}
function buildHideWall(m,w){
 const frame=matrix(w.x,0,w.z,w.a);m.frame=frame;
 hideWallSections(w,(s,f,hw,hl)=>{
   const q=rampPoint(w,f,s),top=visualGround(q.x,q.z)+w.h;
   const b=min(...[-1,1].flatMap(a=>[-1,1].map(c=>{const v=rampPoint(w,f+c*hl,s+a*hw);return min(height(v.x,v.z),terrainMeshHeight(v.x,v.z))})))-.22;
   m.box(s,b,-f,hw*2,top-b,hl*2,'777b7d',32);
   m.box(s,top-.10,-f,hw*2+.15,.15,hl*2+.04,'a1a2a0',32);
   m.box(s+hw+.022,top-.62,-f,.045,.11,hl*1.96,'bd9d50');
   if(hw<hl)m.box(s,b,-f+hl-.04,hw*2+.10,top-b,.15,'62676b',32);
 });
 m.frame=null
}
function buildParkingHouse(m,p,lights,light){
 const frame=matrix(p.x,0,p.z,p.a),point=(s,f,y)=>{const q=rampPoint(p,f,s);return [q.x,y,q.z]};
 const ground=(s,f)=>{const q=rampPoint(p,f,s);return visualGround(q.x,q.z)};
 const low=(s,f)=>{const q=rampPoint(p,f,s);return min(height(q.x,q.z),terrainMeshHeight(q.x,q.z))-.24};
 const top=p.top,middle=(p.entry+p.end)*.5,len=p.end-p.entry;
 // Ground parking and access apron follows actual terrain triangles.
 m.frame=null;
 for(let f=p.entry-4;f<p.end+3;f+=2.5)for(let s=-p.w;s<p.w;s+=2.5){
   const F=min(f+2.5,p.end+3),S=min(s+2.5,p.w);
   const q=(s,f)=>point(s,f,ground(s,f)+.145);
   m.quad(q(s,f),q(S,f),q(S,F),q(s,F),'aeb2b9',receiverMat(16))
 }
 // Stretch the driveway onto the terrain behind the ramp entrance.
 for(let f=p.start-5;f<p.start;f+=1.25){
   const q=(s,f)=>point(s,f,ground(s,f)+.145);
   m.quad(q(-5.15,f),q(5.15,f),q(5.15,f+1.25),q(-5.15,f+1.25),'b3b6bd',receiverMat(16))
 }
 const rampY=(s,f)=>{const q=rampPoint(p,f,s);return parkingRampHeight(p,q.x,q.z,f)+.15};
 for(let f=p.start;f<p.entry;f+=1){
   const F=min(f+1,p.entry);
   const q=(s,f)=>point(s,f,rampY(s,f));
   m.quad(q(-p.rampW,f),q(p.rampW,f),q(p.rampW,F),q(-p.rampW,F),'a5abb3',receiverMat(16),[0,f,p.rampW*2,f,p.rampW*2,F,0,F]);
   // Closed, two-sided concrete underside with plausible thickness.
   const under=(s,f)=>point(s,f,rampY(s,f)-.42);
   m.quad(under(-p.rampW,F),under(p.rampW,F),under(p.rampW,f),under(-p.rampW,f),'747d85',32,[0,F,p.rampW*2,F,p.rampW*2,f,0,f]);
   for(const side of [-1,1]){
     const s=side*p.rampW;
     m.quad(point(s,f,low(s,f)),point(s,F,low(s,F)),q(s,F),q(s,f),'747d85',32);
     if(f>=p.start+2){
       const h=.85,s0=side*4.69,s1=side*5.02;
       m.quad(q(s0,f),q(s0,F),point(s0,F,rampY(s0,F)+h),point(s0,f,rampY(s0,f)+h),'46566a',32);
       m.quad(point(s0,f,rampY(s0,f)+h),point(s1,f,rampY(s1,f)+h),point(s1,F,rampY(s1,F)+h),point(s0,F,rampY(s0,F)+h),'dfad56',32)
     }
     m.quad(point(side*4.28-.06,f,rampY(side*4.28,f)+.013),point(side*4.28+.06,f,rampY(side*4.28,f)+.013),point(side*4.28+.06,F,rampY(side*4.28,F)+.013),point(side*4.28-.06,F,rampY(side*4.28,F)+.013),'ebe7da',receiverMat(0));
   }
 }
 m.frame=frame;
 // Horizontal concrete deck, girder bands and grounded supporting columns.
 for(let f=p.entry;f<p.end;f+=3)for(let s=-p.w;s<p.w;s+=3){const L=min(3,p.end-f),W=min(3,p.w-s);const start=m.data.length;m.box(s+W*.5,top-.35,-f-L*.5,W,.50,L,'9ca5ae',32);for(let i=start+4*12+9;i<start+8*12;i+=12)m.data[i]=receiverMat(32)}
 for(const f of [-10,1,13,22]){
   m.box(0,top-.67,-f,p.w*2,.32,.40,'555e68',32);
   for(const s of [-(p.w-1.25),p.w-1.25]){
     const b=low(s,f);m.box(s,b,-f,.86,top-b,.86,'79868f',32);m.box(s,b+.12,-f,1.03,.75,1.03,'465265',32);
     m.box(s,b+.93,-f,.89,.14,.89,'d0aa49');
   }
 }
 for(const s of [-p.w*.48,p.w*.48])for(const f of [1,17]){
   const b=low(s,f);m.box(s,b,-f,.68,top-b-.24,.68,'7d888f',32);m.box(s,b+.2,-f,.73,.6,.73,'c4a153')
 }
 for(const side of [-1,1]){
   const b=min(...[-5.7,5.5,16.7].map(f=>low(side*(p.w-.35),f)))-.15;
   m.box(side*(p.w-.35),b,-5.5,.50,top-b-.28,22.4,'727b87',32);
   m.box(side*(p.w-.27),top+.12,-middle,.60,1.21,len,'66707c',32);
   m.box(side*(p.w-.27),top+1.28,-middle,.71,.10,len,'bdc5c8',32);
   m.box(side*(p.w-.07),top-.23,-middle,.10,.19,len,p.color,32);
   for(const f of [p.entry+.3,p.end-.3]){
     const s=side*(p.w+5.35)*.5,w=p.w-5.35;
     m.box(s,top+.12,-f,w,1.21,.60,'66707c',32);m.box(s,top+1.28,-f,w,.10,.70,'bcc4c9',32)
   }
   for(let f=-10;f<22;f+=3.2){
     m.box(side*(p.w-3.2),top+.163,-f,5.8,.018,.10,'e8e3d2',receiverMat(0));
     m.box(side*(p.w-6.4),top+.163,-f-1.5,.11,.018,3.0,'e8e3d2',receiverMat(0))
   }
 }
 for(const f of [-8,4,16]){
   for(const s of [-5.8,5.8]){
     m.box(s,top-.49,-f,2.65,.08,.13,'d4f0ff',7);
     lights.push({p:point(s,f,top-.58),c:'c7e9ff',r:1.25});
   }
 }
 // Blue entrance sign and regional facade colors, warning stripes at ramp.
 m.box(0,top-.30,-p.entry-.28,12.0,.43,.17,p.color,6);
 m.box(10,top+.37,-p.entry-.28,.80,.82,.28,'e8f4f7',6);
 m.box(10.25,top+.46,-p.entry-.44,.16,.59,.04,p.color,0);m.box(10.04,top+.89,-p.entry-.44,.64,.13,.04,p.color,0);
 m.box(10.04,top+.65,-p.entry-.44,.64,.13,.04,p.color,0);
 // The exit is a real ascending 3D jump lip, not just a painted marker.
 m.frame=null;
 for(let f=p.end-8;f<p.end;f+=.5){
   const F=min(f+.5,p.end),q=(s,f)=>point(s,f,top+.15+parkingLip(p,f,s));
   const s=4.64;
   m.quad(q(-s,f),q(s,f),q(s,F),q(-s,F),'a8b7c3',receiverMat(16),[0,f,2*s,f,2*s,F,0,F]);
   for(const side of [-1,1])m.quad(point(side*s,f,top+.15),point(side*s,F,top+.15),q(side*s,F),q(side*s,f),'707a86',32);
   if(f>p.end-2.2){
     for(let i=-4;i<4;i++){
       const a=i*.78,b=a+.36,h=.025;
       m.quad(point(a,f,q(a,f)[1]+h),point(b,f,q(b,f)[1]+h),point(b,F,q(b,F)[1]+h),point(a,F,q(a,F)[1]+h),i%2?'e5aa43':'32363d',receiverMat(0))
     }
   }
 }
 m.quad(point(-4.64,p.end,top+.15),point(4.64,p.end,top+.15),point(4.64,p.end,top+.15+p.lip),point(-4.64,p.end,top+.15+p.lip),'646d77',32);
 for(let f=-6;f<16;f+=6.5){
   const y=top+.18;
   m.quad(point(-.16,f,y),point(.16,f,y),point(.16,f+2.9,y),point(-.16,f+2.9,y),'e1d7b5',receiverMat(0));
   m.tri(point(-.82,f+2.4,y),point(.82,f+2.4,y),point(0,f+3.65,y),'e1d7b5',receiverMat(0))
 }
 m.frame=null
}
// Regional terminal architecture and aircraft; original, non-branded meshes.
function buildAirportProp(m,p,lights){
 const {t,info}=p;
 const B=(x,y,z,w,h,l,c,k=32)=>m.box(x,y+.132,z,w,h,l,c,k);
 const pos=(x,y,z)=>transform(m.frame,[x,y,z]);
 if(t==='airportTerminal'){
   const {w,l,h,i}=info;
   B(0,0,0,w,h,l,'a9b3b9');B(0,0,0,w+.6,.32,l+.6,'6b747d');
   B(0,h,0,w+1,.46,l+1.4,'596674');B(0,h+.46,0,w-.30,.12,l-.30,'bac1c5');
   for(const side of [-1,1]){
     for(let x=-w/2+2.1;x<w/2-1;x+=3.1){
       B(x,1.05,side*(l*.5+.025),2.84,5.9,.12,'6998b1',34);
       B(x-1.5,.65,side*(l*.5+.085),.12,6.6,.18,'c2cdd2',32);
       B(x,3.7,side*(l*.5+.12),2.95,.13,.14,'c4ced2',32);
       B(x,1.3,side*(l*.5+.14),2.75,.085,.10,'def1ec',7);
     }
     B(0,7.05,side*(l/2+.03),w,.95,.18,'293a4b');
   }
   B(0,3.7,l/2+2.1,w+1.0,.24,4.8,'a4bbc8');
   for(const x of [-w*.39,0,w*.39])B(x,0,l/2+4,.24,3.7,.24,'b3c0c8');
   if(i===1){
     // Geometry-only terminal lettering stays crisp at night and avoids a
     // new texture or font atlas upload.
     const glyphs={
       S:['11111','10000','10000','11111','00001','00001','11111'],
       H:['10001','10001','10001','11111','10001','10001','10001'],
       I:['11111','00100','00100','00100','00100','00100','11111'],
       O:['01110','10001','10001','10001','10001','10001','01110'],
       A:['01110','10001','10001','11111','10001','10001','10001'],
       R:['11110','10001','10001','11110','10100','10010','10001'],
       P:['11110','10001','10001','11110','10000','10000','10000'],
       T:['11111','00100','00100','00100','00100','00100','00100']
     },label='SHIOSAI AIRPORT',pixel=.105;
     for(let i=0;i<label.length;i++){
       const glyph=glyphs[label[i]];if(!glyph)continue;
       for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(glyph[y][x]==='1'){
         const X=(i*6+x-(label.length*6-1)/2)*pixel,Y=7.91-y*pixel+.132,Z=l/2+.154;
         m.quad([X,Y,Z],[X,Y-pixel,Z],[X+pixel,Y-pixel,Z],[X+pixel,Y,Z],'c9efff',7)
       }
     }
   }
   for(let x=-w/2+3;x<w/2;x+=7)B(x,h+.58,-3,3.8,.34,2.2,'7f919a');
   lights.push({p:pos(0,4.1,l/2+2.4),r:6,c:'c2e8ff'});
 }else if(t==='airportHangar'){
   const {w,l,h}=info;
   B(0,0,0,w,h,l,'858d95');B(0,0,l/2+.01,w-.8,.42,.22,'c8ac68');
   B(0,.42,l/2+.06,w-4,h-.8,.15,'626e79');
   for(let x=-w/2+2;x<w/2-1;x+=2.4)B(x,.55,l/2+.18,.085,h-1.05,.10,'c3c8c9');
   for(let y=1;y<h-.4;y+=1.05)B(0,y,l/2+.17,w-4,.055,.09,'a2aeb4');
   for(const x of [-w/2+.7,w/2-.7])B(x,0,l/2+.18,.42,h,.44,'c1c7c8');
   const z=l/2+.45,v=h+.132;
   for(let side of [-1,1]){
     const roof=[[side*w/2,v,-z],[side*w/2,v,z],[0,v+2.25,z],[0,v+2.25,-z]];m.quad(...(side>0?roof.reverse():roof),'b1b9bf',0);
     m.tri([side*w/2,v,z],[0,v+2.25,z],[0,v,z],'9ea9ae',32);
     m.tri([0,v,-z],[0,v+2.25,-z],[side*w/2,v,-z],'9ea9ae',32);
   }
   B(0,h+.14,l/2+.28,5.4,.6,.18,'405568');B(0,h+.34,l/2+.4,2.9,.18,.10,'d9ecff',7);
 }else if(t==='airportTower'){
   B(0,0,0,8,.7,8,'7f898e');B(0,.7,0,4.8,11.8,4.8,'b5b9b4');
   for(let y=2;y<12;y+=2.1)B(0,y,2.44,1.1,.85,.10,'41687c',34);
   B(0,12,0,7.6,1.2,7.6,'53616b');
   B(0,13.2,0,7.25,3.1,7.25,'638ca3',34);
   for(const i of [-1,1])for(let x=-3;x<=3;x+=2){
     B(x,13.2,i*3.67,.11,3.1,.16,'b0c3cb');B(i*3.67,13.2,x,.16,3.1,.11,'b0c3cb')
   }
   B(0,16.3,0,8.2,.43,8.2,'a5b0b6');B(0,16.8,0,.2,2.25,.2,'9ba7b3');
   B(0,18.7,0,3.4,.32,.27,'d5dce1');B(0,19.08,0,.28,.24,.28,'ff454d',7);
   lights.push({p:pos(0,19.1,0),r:1.9,c:'ff414b'});
 }else if(t==='airportPlane'){
   const stripe=info.tone?'19768a':'a94261',white='e5e6df',aluminum='a6b3bd';
   // Lofted full-width passenger cabin, separately shaped nose and tapering
   // tail cone; no stretched ellipsoid. Different original airline colours.
   const rings=[[-11.7,.10,3.06],[-11.45,.43,3.21],[-10.93,.85,3.29],[-10.25,1.28,3.33],[-9.35,1.60,3.30],[-8.4,1.65,3.25],[-6,1.65,3.25],[-2,1.65,3.25],[2,1.65,3.25],[6,1.63,3.25],[7.7,1.42,3.35],[9.1,1.06,3.61],[10.2,.63,3.88],[11.4,.19,4.00],[11.7,.05,4.0]];
   const sample=z=>{
     let i=0;while(i<rings.length-2&&z>rings[i+1][0])i++;
     const a=rings[i],b=rings[i+1],f=clamp((z-a[0])/(b[0]-a[0]));return [mix(a[1],b[1],f),mix(a[2],b[2],f)]
   };
   const Q=(z,a,offset=0)=>{const [r,y]=sample(z);return [(r+offset)*cos(a),y+(r*.95+offset)*sin(a),z]};
   for(let j=1;j<rings.length;j++)for(let i=0;i<32;i++){
     const a=i*TAU/32,b=(i+1)*TAU/32,z0=rings[j-1][0],z1=rings[j][0];
     const normal=(k,a)=>{
       const L=rings[max(0,k-1)],R=rings[min(rings.length-1,k+1)],dz=max(.01,R[0]-L[0]),dr=(R[1]-L[1])/dz,dy=(R[2]-L[2])/dz;
       return norm([cos(a),sin(a)/.95,-dr-dy*sin(a)/.95])
     },color=sin((a+b)*.5)<-.55?'b8c2c8':white;
     m.quad(Q(z0,a),Q(z0,b),Q(z1,b),Q(z1,a),color,0,null,[normal(j-1,a),normal(j-1,b),normal(j,b),normal(j,a)]);
   }
   // Close the radome and tail cone and add panel seams along their true curves.
   for(const k of [0,rings.length-1])for(let i=0;i<32;i++){
     const [z,r,y]=rings[k],n=[0,0,k===0?-1:1];m.tri(Q(z,i*TAU/32),Q(z,(i+1)*TAU/32),[0,y,z],white,0,[n,n,n])
   }
   for(const z of [-9.75,8.48])for(let i=0;i<32;i++){
     const a=i*TAU/32,b=(i+1)*TAU/32;m.quad(Q(z-.014,a,.016),Q(z+.014,a,.016),Q(z+.014,b,.016),Q(z-.014,b,.016),'939da6',0)
   }
   // Continuous cheatline and individual flush cabin windows/door frames.
   for(const side of [-1,1]){
     const vert=(z,h,o=.020)=>{const [r,y]=sample(z),ang=Math.asin(clamp((h-y)/(r*.95),-.95,.95));return Q(z,side>0?ang:PI-ang,o)};
     const strip=(z0,z1,h0,h1,c,k=0)=>m.quad(vert(z0,h0),vert(z1,h0),vert(z1,h1),vert(z0,h1),c,k);
     for(let z=-8.85;z<8.6;z+=.55)strip(z,min(z+.55,8.6),2.83,3.01,stripe);
     for(let i=-7;i<=7;i++){
       const z=i*1.02;
       const pts=[[-.23,-.12],[-.15,-.20],[.15,-.20],[.23,-.12],[.23,.12],[.15,.20],[-.15,.20],[-.23,.12]];
       for(let j=0;j<8;j++){
         const k=(j+1)%8,P=(i,f,o)=>vert(z+pts[i][0]*f,3.71+pts[i][1]*f,o);
         m.quad(P(j,1,.027),P(k,1,.027),P(k,.80,.034),P(j,.80,.034),'929fa8',10);
         m.tri(P(j,.80,.034),P(k,.80,.034),vert(z,3.71,.034),'2a465c',9)
       }
     }
     for(const z of [-8.8,7.25]){
       const h0=2.48,h1=4.03;
       for(const k of [-.36,.36])strip(z+k-.017,z+k+.017,h0,h1,'9ea9ad');
       for(const h of [h0,h1])strip(z-.36,z+.36,h-.014,h+.014,'9ea9ad');
       strip(z+.20,z+.31,3.26,3.32,'485965')
     }
     // Four swept cockpit panes conform to the nose contour.
     for(let j=0;j<3;j++){
       const z=-10.63+j*.45;
       m.quad(vert(z,3.60+j*.10,.035),vert(z+.40,3.73+j*.12,.035),vert(z+.40,4.16+j*.085,.035),vert(z,3.99+j*.075,.035),'29495f',9)
     }
     // Real wing section: rounded leading edge, thick root, tapered tip,
     // trailing flaps and a separately extruded winglet.
     const spans=[[1.30,-3.10,4.3,2.50,.34],[4.3,-1.35,4.6,2.77,.25],[7.6,.40,4.0,3.04,.15],[10.65,2.1,3.4,3.29,.055]];
     const A=(s,u,t)=>{const [x,le,te,y,h]=spans[s];return [side*x,y+t*h*sin(PI*u)**.62,mix(le,te,u)]};
     for(let k=0;k<spans.length-1;k++)for(let i=0;i<10;i++){
       const u=i/10,U=(i+1)/10;
       for(const sign of [-1,1]){
         const f=[A(k,u,sign),A(k+1,u,sign),A(k+1,U,sign),A(k,U,sign)];
         if(side*sign>0)f.reverse();m.quad(...f,sign>0?white:aluminum,0);
       }
     }
     for(let k=0;k<spans.length-1;k++){
       const a=A(k,.76,1),b=A(k+1,.76,1);a[1]+=.016;b[1]+=.016;m.tube(a,b,.013,.013,'5e727e',0,5,false);
     }
     const tip=(x,y,z)=>[side*x,y,z];
     const tipR=d=>[tip(10.35+d,3.26,2.18),tip(10.69+d,3.29,3.38),tip(10.90+d,4.38,3.18),tip(10.70+d,4.40,2.67)];
     const wingletA=tipR(-.034),wingletB=tipR(.034);
     m.quad(...wingletA,stripe,0);m.quad(...wingletB.slice().reverse(),stripe,0);
     for(let i=0;i<4;i++){const j=(i+1)%4;m.quad(wingletA[i],wingletB[i],wingletB[j],wingletA[j],aluminum,10)}
     m.ellipsoid(side*10.67,3.32,3.34,.14,.11,.16,side<0?'ed424a':'55f8b8',7,10,5);
     // Engine pylon, nacelle, polished inlet and recessed visible turbine.
     const x=side*4.20;
     m.box(x,2.18,.36,.29,.72,1.55,'c3cbd0',0);
     m.tube([x,1.99,-1.80],[x,1.99,-1.38],.62,.96,white,0,24,false);
     m.tube([x,1.99,-1.38],[x,1.99,1.17],.96,.83,white,0,24,false);
     m.tube([x,1.99,1.17],[x,1.99,2.35],.83,.47,aluminum,0,24,false);
     m.tube([x,1.99,-1.85],[x,1.99,-1.76],.65,.61,'adbdc7',10,24,false);
     m.tube([x,1.99,-1.76],[x,1.99,-1.49],.57,.56,'26353c',0,24,true);
     for(let j=0;j<14;j++){
       const a=j*TAU/14,b=a+.24,P=(a,r,z)=>[x+cos(a)*r,1.99+sin(a)*r,z];
       m.quad(P(a,.13,-1.80),P(a+.13,.53,-1.80),P(b+.10,.53,-1.80),P(b,.13,-1.80),'7f919d',0);
     }
     m.ellipsoid(x,1.99,-1.84,.16,.16,.23,'a3b1bc',10,12,6);
     // Main landing gear with hydraulic section, brace and double wheels.
     m.tube([side*1.03,2.11,1.68],[side*1.50,.65,1.90],.105,.115,aluminum,10,10);
     m.tube([side*1.5,.65,1.9],[side*1.08,1.93,2.75],.065,.065,'929fa7',0,8);
     for(const dx of [-.18,.18]){
       const xx=side*1.50+dx;
       radialProfile(m,[[-.11,.18],[-.115,.31],[-.077,.37],[.077,.37],[.115,.31],[.11,.18]],1,'252b31',0,18,[xx,.51,1.90]);
       m.tube([xx-.117,.51,1.90],[xx+.117,.51,1.90],.166,.166,'aeb9c0',10,14);
       m.tube([xx+side*.116,.51,1.90],[xx+side*.140,.51,1.90],.092,.087,'788899',10,12)
     }
     // Swept horizontal stabilizer with separate elevator strip.
     m.quad(tip(.5,4.12,7.2),tip(4.30,4.38,9.4),tip(4.40,4.38,10.38),tip(.4,4.12,10.65),white,0);
     m.quad(tip(.5,4.11,9.98),tip(4.4,4.36,9.98),tip(4.4,4.36,10.38),tip(.4,4.11,10.65),stripe,0);
   }
   for(const x of [-.12,.12])m.quad([x,4,6.0],[x,8.8,9.0],[x,8.8,10.0],[x,4,10.7],stripe,0);
   m.quad([-.12,4,6],[.12,4,6],[.12,8.8,9],[-.12,8.8,9],stripe,0);
   m.ellipsoid(0,8.81,9.95,.12,.11,.18,'ff454c',7,10,5);
   m.tube([0,1.95,-7.5],[0,.56,-7.5],.12,.10,'9aa6ae',10,10);
   m.tube([-.25,.48,-7.5],[.25,.48,-7.5],.33,.33,'232930',0,18);
   m.tube([-.26,.48,-7.5],[.26,.48,-7.5],.15,.15,'aeb8c0',10,12);
 }else if(t==='airportGuide'){
   B(0,0,0,.39,.09,.39,'444f5b');B(0,.09,0,.22,.21,.22,info.color,7)
 }
}
function buildProp(m,p,light,lights){
 const {t,x,y,z,a,s,info}=p;const propFrame=matrix(x,y,z,a,s);m.frame=propFrame;
 if(p.broken){m.frame=null;return}
 if(t==='parkingHouse'){buildParkingHouse(m,info,lights,light);return}
 if(t==='hideWall'){buildHideWall(m,info);return}
 if(t.startsWith('airport')){buildAirportProp(m,p,lights);m.frame=null;return}
 if(p.foot)buildFoundation(m,p,p.foot,propFrame);
 // World-space parking markings still need the original transform after m.frame is cleared.
 const pos=(x,h,z)=>transform(propFrame,[x,h,z]);
 const localGround=(i,j)=>{const q=pos(i,0,j);return (min(height(q[0],q[2]),terrainMeshHeight(q[0],q[2]))-y)/s-.10};
 const groundTop=(i,j)=>{const q=pos(i,0,j);return (visualGround(q[0],q[2])-y)/s};
 const floorLamp=(left,fwd,radius,color)=>{
   const sample=(j,k)=>{let [u,,v]=pos(left+j*radius,0,fwd+k*radius);return [u,visualGround(u,v)+.194,v]};
   // Ground glow follows the same surface as the light's support. Tesselate
   // large glow decals so their corners cannot remain floating on uneven land.
   const n=max(1,Math.ceil(radius/4));
   for(let i=0;i<n;i++)for(let j=0;j<n;j++){const u=-1+2*i/n,v=-1+2*j/n,d=2/n;
     light.quad(sample(u,v),sample(u+d,v),sample(u+d,v+d),sample(u,v+d),color,21,[(u+1)*.5,(v+1)*.5,(u+d+1)*.5,(v+1)*.5,(u+d+1)*.5,(v+d+1)*.5,(u+1)*.5,(v+d+1)*.5])
   }
 };
 const lamp=(x,y,z,c,r)=>lights.push({p:pos(x,y,z),c,r,owner:p.breakable?p:null});
 if(t==='cone'){
   m.box(0,.035,0,.58,.07,.58,'33343b');
   m.tube([0,.07,0],[0,.67,0],.245,.035,'ef5e28',0,12);
   m.tube([0,.27,0],[0,.38,0],.181,.143,'efeee4',59,12);
 }else if(t==='roadSign'){
   m.tube([0,0,0],[0,2.18,0],.034,.027,'959da3',2,8);
   m.box(0,1.86,0,.70,.58,.048,'a7afb4',2);
   const color=info.variant%3===0?'b53b3b':info.variant%3===1?'315c9c':'d5a342';
   m.box(0,1.86,-.029,.63,.51,.012,color,58);
   if(info.variant%2===0){m.box(0,1.84,-.039,.33,.069,.008,'f3eee3',59);m.tri([.20,1.87,-.046],[.07,1.99,-.046],[.07,1.75,-.046],'f3eee3',59)}
   else{m.box(0,1.86,-.039,.065,.31,.008,'f5f1e7',59);m.box(0,1.69,-.039,.07,.056,.008,'f5f1e7',59)}
 }else if(t==='tireStack'){
   for(let side of [-1,1])for(let i=0;i<3;i++){
     const x=side*.34,y=.035+i*.32;
     m.tube([x,y,0],[x,y+.32,0],.345,.345,'20252c',0,18,false);
     m.tube([x,y+.019,0],[x,y+.301,0],.20,.20,'131a21',0,18,false);
     for(const H of [y+.018,y+.306])for(let k=0;k<18;k++){
       const a=k*TAU/18,b=(k+1)*TAU/18,P=(a,r)=>[x+cos(a)*r,H,sin(a)*r];
       m.quad(P(a,.20),P(a,.34),P(b,.34),P(b,.20),'323840');
     }
   }
 }else if(t==='timberStack'){
   for(let i=0;i<3;i++)for(let j=-2;j<=2;j++){
     const x=j*.245,z=(i%2)*.07;
     m.box(x,.12+i*.34,z,.229,.29,1.20,i%2?'a48b65':'ba986b',35);
     m.box(x,.15+i*.34,z-.606,.205,.24,.017,'c6ac81',32);
   }
   for(const side of [-1,1])m.box(side*.86,.04,0,.22,.11,1.28,'51504b',35)
 }else if(t==='billboardRack'||t==='scaffoldTower'||t==='cargoStack'){
   if(t==='cargoStack'){
     for(let k=0;k<2;k++){
       const y=.12+k*2.20,col=k?'996c43':'486b82';m.box(0,y,0,2.59,2.20,5.40,col,32);
       for(const side of [-1,1])for(let i=0;i<17;i++)m.box(side*1.306,y+.07,-2.5+i*.31,.045,2.06,.07,k?'bd8856':'7195a3',10);
       for(const side of [-1,1]){m.box(side*1.31,y+.07,0,.09,.15,5.49,'414951',10);m.box(side*1.31,y+2.14,0,.09,.15,5.49,'414951',10)}
     }
   }else{
     const billboard=t==='billboardRack',w=billboard?2.42:1.48,l=billboard?.68:1.05,H=billboard?4.85:5.3;
     for(const x of [-w,w])for(const z of [-l,l]){
       m.box(x,.11,z,.38,.22,.38,'4b525b',10);m.tube([x,.2,z],[x,H,z],.065,.055,'78868d',10,8)
     }
     for(let y=.7;y<H;y+=1.1)for(const z of [-l,l]){
       m.tube([-w,y,z],[w,y,z],.043,.043,'89949a',10,6);
       m.tube([-w,y,z],[w,min(H,y+1.1),z],.035,.035,'67717a',10,6);
     }
     if(billboard){
       m.box(0,3.75,0,5.20,1.85,.22,'28323f',32);m.box(0,3.75,-.125,4.98,1.62,.06,'315679',32);
       for(let i=0;i<5;i++)m.box(-1.95+i*.98,3.68,-.170,.44,.20,.018,'cedfe6',59);
       m.box(0,4.31,-.166,4.75,.10,.018,'d6ad67',59)
     }else for(const y of [1.55,3.15,4.9]){m.box(0,y,0,3.08,.11,2.13,'ab936b',35);for(const x of [-w,w])m.tube([x,y+.65,-l],[x,y+.65,l],.037,.037,'e3b64f',10,6)}
   }
 }else if(t==='siteRack'||t==='roadFrame'){
   const rack=t==='siteRack',top=rack?2.6:2.95;
   for(const side of [-1,1]){
     const x=side*1.10;
     m.box(x,.03,0,.38,.12,1.18,'444b54',35);
     m.tube([x,.10,0],[x,top,0],.066,.050,'727c80',10,10);
     m.tube([x,.18,side*.48],[x,1.25,0],.039,.039,'4d5961',10,8,false);
   }
   for(const y of [.55,1.38,top-.10])m.tube([-1.13,y,0],[1.13,y,0],.045,.045,'7b8285',10,8,false);
   if(rack){
     for(const side of [-1,1])m.tube([-1.1,.35,side*.10],[1.1,top-.21,side*.10],.025,.025,'bcc2bd',10,6,false);
     m.box(0,.65,0,2.1,1.25,.085,'e0d4a4',32);
     for(let i=0;i<7;i++)m.box(-.91+i*.305,.69,-.061,.15,1.17,.033,i%2?'d66832':'e7d8ac',59);
   }else{
     m.box(0,1.74,0,2.42,1.08,.16,'303a42',32);m.box(0,1.82,-.10,2.23,.91,.085,'dab15b',58);
     for(let i=0;i<7;i++)m.box(-.93+i*.31,2.04,-.157,.18,.29,.019,i%2?'343942':'f0e9d9',59);
     m.box(0,2.79,0,2.51,.095,.19,'e79a32',7)
   }
 }else if(t==='workBarrier'){
   for(const x of [-.65,.65]){m.box(x,.065,0,.16,.13,.48,'44454a');m.box(x,.42,0,.085,.71,.085,'b7b0a1')}
   m.box(0,.72,0,1.73,.24,.105,'e1dfd3',59);
   for(let i=0;i<5;i++)m.box(-.65+i*.32,.72,-.057,.17,.24,.012,'ec6830',58);
 }else if(t==='woodCrate'){
   m.box(0,.365,0,.89,.71,.79,'8c663b',32);
   for(const z of [-.408,.408])for(let i=0;i<5;i++)m.box(0,.085+i*.143,z,.92,.123,.037,i%2?'ab8255':'947044',32);
   for(const x of [-.46,.46])for(let i=0;i<4;i++)m.box(x,.365,-.295+i*.196,.035,.69,.174,'a27a4a',32);
   for(const x of [-.39,.39])for(const z of [-.415,.415])m.box(x,.36,z,.095,.72,.05,'684a30',32);
 }else if(t==='roadBarrel'){
   m.tube([0,.035,0],[0,.84,0],.315,.315,'df7434',2,12);
   for(const y of [.11,.41,.77])m.tube([0,y-.035,0],[0,y+.035,0],.337,.337,y===.41?'e7e4d8':'914d28',2,12);
   m.tube([0,.84,0],[0,.86,0],.315,.315,'464c52',2,12);
 }else if(t==='streetBin'){
   m.box(0,.42,0,.64,.81,.59,'426269',2);
   m.box(0,.81,0,.69,.13,.64,'283f44',2);
   m.box(0,.65,-.302,.36,.13,.017,'19282d',2);
   m.box(0,.17,-.302,.35,.055,.014,'cfdbcd');
   m.box(0,.903,0,.25,.054,.13,'777f80',2);
 }else if(t==='gate'){
   for(let j of [-1,1]){
     m.tube([j*8.9,localGround(j*8.9,0),0],[j*8.54,10.2,0],.43,.36,'d04224',0,12);
     m.tube([j*8.9,localGround(j*8.9,0)-.06,0],[j*8.86,1.44,0],.48,.46,'302435',0,12);
     m.tube([j*8.86,1.41,0],[j*8.85,1.55,0],.47,.47,'d6a65d',0,12);
     m.box(j*8.56,9.88,0,1.46,.23,1.4,'43283a');
     m.tube([j*8.90,10.68,0],[j*11.9,11.27,0],.51,.58,'281c2a',0,5);
     m.tube([j*9.19,10.32,0],[j*11.48,10.7,0],.30,.30,'ce381f',0,6);
     lamp(j*8.5,6.87,.68,'ff3e21',1.2);floorLamp(j*7,0,4.7,'ff4127')
   }
   m.box(0,7.3,0,20.1,.52,.52,'d64826');m.box(0,9.95,0,21,.64,.81,'d34427');
   m.box(0,10.48,0,19,.61,1.29,'231f32');m.box(0,7.8,0,1.75,2.21,.6,'e4b560');m.box(0,7.95,.31,1.43,1.92,.12,'2d2232');
   signFace(m,[-.61,9.78,.4],[.61,9.78,.4],[.61,8.06,.4],[-.61,8.06,.4],11);
   for(let i=-4;i<=4;i++){
     let h=6.35+.04*i*i;
     m.tube([i*1.72,h,.43],[(i+1)*1.72,6.35+.04*(i+1)**2,.43],.036,.036,'a68256',0,5,false);
     m.ellipsoid(i*1.72,h-.36,.43,.24,.36,.24,'fc662f',7,7,5)
   }
 }else if(t==='pagoda'){
   m.box(0,-1,0,10,2.5,10,'7b7080');
   for(let i=0;i<5;i++){
     let h=1.45+3.3*i,w=8.4-i*.99;
     m.box(0,h,0,w,2.65,w,'a62a24');m.box(0,h+.78,0,w+.1,1.19,w+.1,'ffc477',7);
     m.box(0,h+.15,0,w+1.7,.27,w+1.7,'842734');
     for(let j of [-1,1])for(let k=-2;k<=2;k++){
       m.box(w*.243*k,h+.33,j*.51*w,.18,2.3,.21,'bf3122');
       m.box(j*.51*w,h+.33,w*.243*k,.21,2.3,.18,'bf3122')
     }
     roof(m,h+2.47,w*.5+1.92,w*.5+1.92,1.01,true);
     lamp(0,h+1.3,w*.5+.3,'ff7124',3.4)
   }
   m.tube([0,17.9,0],[0,24.4,0],.24,.04,'c28b3f',0,8);
   for(let i=0;i<8;i++)m.tube([0,18+i*.57,0],[0,18.2+i*.57,0],.55-i*.04,.43-i*.04,'bf8550',0,9)
 }else if(t==='ramp'){
   const {l,w,h}=info;
   const point=(side,f,dy=0)=>{
     let xx=x+cos(a)*side+sin(a)*f,zz=z+sin(a)*side-cos(a)*f;
     return [side,visualGround(xx,zz)-y+dy,-f]
   };
   for(let f=0;f<l;f+=1){
     let q=min(l,f+1),ha=rampRise(info,f),hb=rampRise(info,q);
     for(let k=-1;k<.99;k+=.5)m.quad(point(w*k,f,ha+.105),point(w*(k+.5),f,ha+.105),point(w*(k+.5),q,hb+.105),point(w*k,q,hb+.105),info.kind==='dirt'?'997e61':'5c6371',receiverMat(info.kind==='dirt'?3:16));
     if(f%2===0&&info.kind!=='dirt')m.quad(point(-w*.94,f,ha+.12),point(w*.94,f,ha+.12),point(w*.94,f+.07,rampRise(info,f+.07)+.12),point(-w*.94,f+.07,rampRise(info,f+.07)+.12),'646a70',receiverMat(0));
     for(let side of [-1,1]){
       if(info.kind==='dirt'){
         // Sculpted earthen shoulders; the same tapered surface is driveable.
         for(let i=0;i<3;i++){const A=w+2.6*i/3,B=w+2.6*(i+1)/3;
           m.quad(point(side*A,f,ha*rampSide(info,A)+.105),point(side*B,f,ha*rampSide(info,B)+.105),point(side*B,q,hb*rampSide(info,B)+.105),point(side*A,q,hb*rampSide(info,A)+.105),'9e8868',receiverMat(3))
         }
       }else m.quad(point(side*w,f,-.20),point(side*w,q,-.20),point(side*w,q,hb+.105),point(side*w,f,ha+.105),'2f3446');
       m.quad(point(side*(w-.37),f,ha+.124),point(side*w,f,ha+.124),point(side*w,q,hb+.124),point(side*(w-.37),q,hb+.124),f%3?'ffad38':'282637',receiverMat(f%3?7:0));
     }
   }
   m.quad(point(-w,l,-.18),point(w,l,-.18),point(w,l,h+.105),point(-w,l,h+.105),info.kind==='dirt'?'9a7657':'bd7041');
   if(info.kind==='dirt')for(let side of [-1,1])for(let i=0;i<3;i++){const A=w+i*2.6/3,B=w+(i+1)*2.6/3;m.quad(point(side*A,l,-.18),point(side*B,l,-.18),point(side*B,l,h*rampSide(info,B)+.105),point(side*A,l,h*rampSide(info,A)+.105),'997856',receiverMat(3))}
   for(let i=0;i<3;i++){
     let f=l*(.32+.20*i),ha=rampRise(info,f)+.128;
     for(let side of [-1,1])m.quad(point(-side*1.6,f,ha),point(0,f+.93,rampRise(info,f+.93)+.128),point(0,f+1.38,rampRise(info,f+1.38)+.128),point(-side*1.6,f+.43,rampRise(info,f+.43)+.128),'fff3ce',receiverMat(7))
   }
   for(let side of [-1,1]){
     const anchor=point(side*(w-.32),l-.25,rampRise(info,l-.25)+.132);
     m.box(anchor[0],anchor[1],anchor[2],.26,.12,.24,'f2b85e',52);lamp(anchor[0],anchor[1]+.08,anchor[2],'ffb54b',1)
   }
 }else if(t==='stuntMarker'||t==='stuntBoard'){
   // Low, completely supported breakaway markers, not a wall or collision.
   const base=localGround(0,0),top=groundTop(0,0)+.70;
   m.box(0,base,0,.12,top-base,.15,'4a4d54',35);
   m.box(0,top-.22,0,.39,.26,.12,'e4b45b',52);
   if(t==='stuntBoard'){m.box(0,top+.12,0,1.22,.64,.13,'353a43');for(let i=-1;i<=1;i++)m.box(i*.32,top+.23,-.086,.21,.36,.035,i===0?'b7cfcf':'f5ba55',6);}
   if(info.f<0){m.box(0,top+.16,0,.70,.38,.15,'383d49');m.tri([-.25,top+.23,-.082],[.25,top+.23,-.082],[0,top+.49,-.082],'ffd486',7)}
 }else if(t==='fuelStation'){
   // Driveable forecourt follows terrain, a lit canopy with real clearance,
   // five-meter pitch pump islands, small convenience shop and price tower.
   const H=5.15;
   for(const f of [-5.2,0,5.2]){
     const pad=groundTop(0,f)+.162;
     m.box(0,localGround(0,f),f,1.25,pad+.18-localGround(0,f),1.50,'666d70',32);
     m.box(0,pad+.18,f,.80,1.46,.62,'b6bdc0',33);
     m.box(0,pad+1.34,f,.82,.28,.66,'dc6c37',33);
     for(const side of [-1,1]){
       m.box(side*.416,pad+.94,f,.025,.34,.42,'213e4a',34);
       m.tube([side*.44,pad+.86,f+.22],[side*.54,pad+.47,f+.31],.025,.025,'292d32',0,6);
       m.tube([side*.54,pad+.47,f+.31],[side*.44,pad+.70,f+.14],.025,.025,'292d32',0,6);
     }
     m.box(0,pad+1.66,f,.24,H-pad-1.66,.24,'8b9398',33);
   }
   m.box(0,H,0,11.8,.24,16.0,'b8c4c7',33);
   for(const side of [-1,1]){m.box(side*5.93,H+.03,0,.14,.38,16.12,'c04f33',33);m.box(side*5.86,H+.36,0,.10,.05,16.08,'ffe3b1',7)}
   for(const z of [-6.1,-2,2,6.1]){
     m.box(0,H-.07,z,10.6,.065,.17,'e6f4f7',7);
     if(z===-2||z===6.1)lamp(0,H-.12,z,'ffeacb',4.2)
   }
   m.box(7.2,localGround(7.2,0),0,4.8,3.1-localGround(7.2,0),10.4,'b8b5aa',32);
   m.box(7.2,3.1,0,5.0,.19,10.6,'394954',33);
   m.box(4.77,.55,0,.045,2.03,8.4,'768d9d',34);
   m.box(4.69,2.70,0,.14,.21,9.0,'d36937',7);
   for(let v=-3.6;v<=3.8;v+=1.8)m.box(4.72,.52,v,.08,2.08,.055,'303943',33);
   m.box(-8.7,localGround(-8.7,-9.6),-9.6,.30,4.1-localGround(-8.7,-9.6),.30,'6b747c');
   m.box(-8.7,2.65,-9.6,.85,1.37,1.12,'d36c38',33);
   for(let j=0;j<3;j++)m.box(-8.7,2.85+j*.30,-10.17,.6,.13,.035,'e5f4db',7);
 }else if(t==='timberShelter'||t==='cargoCrane'||t==='signGantry'){
   const cfg=roadsideTypes[t],w=cfg.w,l=cfg.l,h=cfg.h;
   if(t==='timberShelter'){
     for(const side of [-1,1])for(const f of [-1,1]){
       m.tube([side*w*.86,-.18,f*l*.86],[side*w*.86,h-.9,f*l*.86],.19,.16,'9a7750',35,8);
       m.tube([side*w*.86,1.7,f*l*.86],[side*w*.45,h-.95,f*l*.86],.105,.105,'9a7750',35,7);
     }
     for(let j=-2;j<=2;j++)m.tube([-w,h-1.05,j*l*.42],[w,h-1.05,j*l*.42],.13,.12,'826340',35,7);
     for(const side of [-1,1])m.quad([0,h,-l],[0,h,l],[side*w,h-.85,l],[side*w,h-.85,-l],'64686a',33);
   }else{
     for(const side of [-1,1]){
       m.box(side*w*.82,-.15,0,.54,h-.50,.66,t==='cargoCrane'?'c29143':'798e9c',33);
       m.box(side*w*.82,-.12,0,1.28,.55,l*1.65,'777c81',32);
       for(let j=0;j<4;j++)m.tube([side*w*.82,j*(h-1)/4,-l*.8],[side*w*.82,(j+1)*(h-1)/4,l*.8],.09,.09,'8d9ba4',33,6);
     }
     m.box(0,h-.64,0,2*w,.64,.78,t==='cargoCrane'?'d2a344':'768894',33);
     m.box(0,h-1.12,0,2*w,.18,.58,'444e57',33);
     if(t==='signGantry'){
       m.box(0,h-2.24,-.48,w*1.55,1.62,.19,'215775',33);
       m.box(0,h-1.35,-.59,w*1.28,.11,.035,'dce9e9',59);
       for(const side of [-1,1])m.box(side*w*.35,h-2.03,-.60,.56,.27,.035,'e3e8df',59)
     }else{
       m.box(0,h-.88,0,1.03,.51,.83,'49565f',33);
       m.tube([0,h-.93,0],[0,h-3.05,0],.035,.035,'393f42',0,6);
       m.box(0,h-3.18,0,1.40,.35,.59,'e3ae42',33)
     }
   }
 }else if(t==='repairShop'){
   // Closed hall with a roller door at each end; the floor follows the terrain.
   garageShell(m,garageSpec.repair,{localGround,groundTop,H:4.5,wall:'7d8f97',inner:'e9efef',frame:'2f3b44',floor:'59666b',line:'f8c76c',glow:'9af7cc',sign:'336b5b'});
   const wx=garageSpec.repair.half;
   for(const side of [-1,1]){
     // Work benches, drawers, tool board and tyre racks along the walls.
     for(const z of [-6.8,-2.6,2.6,6.8]){
       const g=groundTop(side*(wx-.3),z);
       if(z===-2.6*side||z===6.8*side){for(let j=0;j<2;j++)for(let k=0;k<3;k++)m.tube([side*(wx-.02),g+.55+j*.78,z-.75+k*.75],[side*(wx-.30),g+.55+j*.78,z-.75+k*.75],.33,.33,'20242a',0,14);for(const y of [.18,.96])m.box(side*(wx-.18),g+y,z,.36,.05,2.5,'8b979d',33)}
       else{
         m.box(side*(wx-.22),g+.10,z,.44,.82,2.5,'b3422f',33);m.box(side*(wx-.24),g+.92,z,.50,.07,2.6,'c9b48a',35);
         for(let k=0;k<3;k++)for(let j=0;j<3;j++)m.box(side*(wx-.45),g+.18+j*.25,z-.82+k*.82,.02,.20,.70,'d25a41',33);
         m.box(side*(wx-.03),g+1.35,z,.05,1.1,2.4,'2d3a43',33);
         for(let k=0;k<7;k++)m.box(side*(wx-.07),g+1.55+(k%2)*.22,z-1.0+k*.33,.03,.42+(k%3)*.10,.07,k%3?'cfd6da':'e2a53c',10)
       }
     }
     for(const z of [-7,-2.35,2.35,7])m.box(side*2.1,4.36,z,.42,.06,3.4,'f4fffb',120);for(const z of [-5.2,5.2])lamp(side*2.1,4.0,z,'f2fffa',7.5);
     for(let z=-9;z<9;z+=2){const V=(x,q)=>[x,groundTop(x,q)+.18,q];m.quad(V(side*2.75-.06,z),V(side*2.75+.06,z),V(side*2.75+.06,z+1.4),V(side*2.75-.06,z+1.4),'f8c76c',receiverMat(59))}
   }
 }else if(t==='paintShop'){
   garageShell(m,garageSpec.paint,{localGround,groundTop,H:4.5,wall:'5a6d9c',inner:'f1f4f7',frame:'1d2438',floor:'3a4256',line:'4ce7c7',glow:'4ce7c7',sign:'3c5a80',paint:true});
   const wx=garageSpec.paint.half;
   for(const side of [-1,1]){
     // Filter walls, paint shelves and light columns of the spray booth.
     for(const z of [-3.6,0,3.6]){const g=groundTop(side*(wx-.2),z);m.box(side*(wx-.06),g+.35,z,.10,2.5,2.3,'e7ebee',33);for(let k=0;k<5;k++)m.box(side*(wx-.13),g+.55+k*.46,z,.03,.06,2.2,'8f9ba6',33)}
     for(const z of [-5.6,5.6]){const g=groundTop(side*(wx-.35),z);m.box(side*(wx-.35),g+.1,z,.6,.06,1.9,'87929b',33);m.box(side*(wx-.35),g+.95,z,.6,.06,1.9,'87929b',33);
       for(let k=0;k<5;k++)for(const y of [.16,1.01])m.tube([side*(wx-.35),g+y,z-.72+k*.36],[side*(wx-.35),g+y+.30,z-.72+k*.36],.13,.13,['e0457a','39b6d8','f0b23c','7a5be0','43c98a'][(k+(y>1?2:0))%5],2,12)}
     for(const z of [-1.8,1.8])m.box(side*(wx-.12),1.0,z,.12,2.6,.16,'7dffd8',120);
     for(const z of [-4.2,0,4.2])m.box(side*3.0,4.36,z,.5,.06,3.2,'f1fffb',120);for(const z of [-3.6,3.6])lamp(side*3.0,4.0,z,'e6fff8',7.5);
     m.box(side*(wx+.60),1.0,0,.05,.32,13.4,'e0457a',2);m.box(side*(wx+.60),1.42,0,.05,.14,13.4,'4ce7c7',2)
   }
   for(const z of [-1,1])signFace(m,[-1.1*z,6.11,z*7.70],[1.1*z,6.11,z*7.70],[1.1*z,4.99,z*7.70],[-1.1*z,4.99,z*7.70],11);
 }else if(t==='carWash'){
   // Open drive-through bay. Drainage deck conforms to terrain; the lane
   // remains clear of posts, brushes and invisible collision planes.
   for(const side of [-1,1]){
     for(const f of [-8,0,8]){
       const base=localGround(side*4.1,f);
       m.box(side*4.1,base,f,.35,4.8-base,.35,'b1c4d3',32);
       m.box(side*4.1,.22,f,.48,1.25,.48,'247eaf',6)
     }
     for(let z=-11;z<11;z+=1.4){
       const f=z+1.2,point=(a,b)=>[a,groundTop(a,b)+.192,b];
       m.quad(point(side*2.82-.06,z),point(side*2.82+.06,z),point(side*2.82+.06,f),point(side*2.82-.06,f),'61d0ed',receiverMat(59));
       m.quad(point(side*3.55-.25,z),point(side*3.55+.25,z),point(side*3.55+.25,f),point(side*3.55-.25,f),'263f51',receiverMat(10))
     }
     for(const f of [-3,3]){
       // Soft rotating-brush appearance with multiple cylindrical bands.
       m.tube([side*3.33,.45,f],[side*3.33,3.55,f],.56,.56,'1c536e',32,16);
       for(let k=0;k<9;k++)m.tube([side*3.33,.48+k*.33,f],[side*3.33,.72+k*.33,f],.64,.64,k%2?'59a9d8':'2766a1',32,16)
     }
     lamp(side*3.75,4.35,0,'71d8ff',2.2)
   }
   m.box(0,4.70,0,9.6,.35,18.3,'36495b',32);
   for(const f of [-8.75,8.75]){
     m.box(0,4.98,f,9.25,.84,.20,'144f77',32);
     m.box(0,4.42,f,8.8,.13,.22,'5ed9f4',6);
     // A clear wash symbol (three blue droplets) visible at both entrances.
     for(let j=-1;j<=1;j++){
       m.ellipsoid(j*.53,5.32,f+sign(f)*.14,.16,.22,.055,'bcefff',6,10,5);
       m.tri([j*.53-.16,5.31,f+sign(f)*.195],[j*.53+.16,5.31,f+sign(f)*.195],[j*.53,5.67,f+sign(f)*.195],'bcefff',6)
     }
     for(let x=-2.7;x<3;x+=.68)m.box(x,4.14,f*.70,.18,.18,.17,'77c8e6',10)
   }
   m.box(0,4.32,0,8.2,.27,.4,'b9d4df',32)
 }else if(t==='pad'){
   // Radial mesh with small cells follows the hillside instead of using
   // one giant horizontal disk above the ground.
   const count=96,rings=18;
   const pt=(j,r,offset=.164)=>{const xx=sin(j/count*TAU)*r,zz=cos(j/count*TAU)*r;return [xx,groundTop(xx,zz)+offset,zz]};
   for(let i=0;i<count;i++){
     for(let ring=0;ring<rings;ring++){
       const r=ring*plaza.r/rings,R=(ring+1)*plaza.r/rings;
       if(ring===0)m.tri(pt(i,0),pt(i,R),pt(i+1,R),'343344',receiverMat(16));else m.quad(pt(i,r),pt(i,R),pt(i+1,R),pt(i+1,r),'343344',receiverMat(16))
     }
     for(let rad of [19,38,58])if(i%3!==0)m.quad(pt(i,rad,.185),pt(i,rad+.22,.185),pt(i+1,rad+.22,.185),pt(i+1,rad,.185),'cca171',receiverMat(0))
   }
 }else if(t==='warehouse'){
   const {w,l,h,tone}=info,c=['9da3a1','a3a09a','8599a4','b5b0a3'][tone];
   m.box(0,-.14,0,w,h+.14,l,c,32);
   for(const side of [-1,1]){
     if(side===-1)m.quad([-w*.53,h,-l*.54],[w*.53,h,-l*.54],[w*.53,h+1.2,0],[-w*.53,h+1.2,0],'65707b',33);
     if(side===1)m.quad([-w*.53,h+1.2,0],[w*.53,h+1.2,0],[w*.53,h,l*.54],[-w*.53,h,l*.54],'68747d',33);
     for(let u=-w*.42;u<w*.49;u+=3.4){
       m.box(u,h-1.05,side*(l*.5+.055),2.7,.65,.10,'435a68',34);
       m.box(u,h-.76,side*(l*.5+.12),2.85,.075,.18,'353e45',33)
     }
     for(const u of [-w*.29,0,w*.29]){
       m.box(u,.15,side*(l*.5+.06),3.5,min(3.7,h-.7),.12,'48555d',33);
       for(let f=.4;f<3.6;f+=.32)m.box(u,f,side*(l*.5+.13),3.4,.045,.07,'7e8a8e',33);
       m.box(u,3.8,side*(l*.5+.48),4.05,.19,.88,'35454f',33)
     }
     m.box(side*(w*.5+.03),0,0,.11,.42,l+.06,'596064',32)
   }
   for(const side of [-1,1])m.tri([side*w*.5,h,-l*.5],[side*w*.5,h+1.2,0],[side*w*.5,h,l*.5],c,32);
   m.box(0,h+1.18,0,w*1.06,.12,.25,'3f505a',33);
   for(const u of [-w*.28,w*.28])m.box(u,h+.76,0,2.1,.76,1.6,'849195',33);
 }else if(t==='house'||t==='tower'){
   const {w,h,l,tone:pick,sign:ad}=info;
   const facade=['aaa39b','938575','727e88','a19a93'][pick];
   const style=t==='tower'?(pick===2?50:pick===3?51:14):32;
   m.box(0,-.95,0,w,h+1.1,l,facade,style);
   if(t==='house'){
     roof(m,h,w/2+.91,l/2+.97,1.78);
     for(let j of [-1,1]){
       m.box(0,3.35,j*(l/2+.48),w+.77,.32,1.26,'353242');
       m.box(0,.41,j*(l/2+.04),w-.85,2.34,.12,'e79b59',34);
       for(let k=-4;k<=4;k++)m.box(k*(w-.64)/8,0,j*(l/2+.14),.14,3.31,.23,'412736',35);
       for(let k=-2;k<=2;k++){
         m.ellipsoid(k*w*.18,2.91,j*(l/2+.66),.23,.34,.23,'e33721',7,7,5);
         m.box(j*(w/2+.06),.82,k*l*.18,.12,1.62,l*.139,'c5895e',34)
       }
       m.box(0,.30,j*(l/2+.19),w-.52,.16,.36,'665046',35);
       m.box(0,2.78,j*(l/2+.23),w-.42,.14,.34,'3a2b29',35);
       if(h>5.1)for(let k=-2;k<=2;k++){
         const xx=k*w*.18,zz=j*(l/2+.12);
         m.box(xx,3.99,zz,w*.135,.94,.17,'2a2530',35);
         m.box(xx,4.05,zz+j*.09,w*.105,.80,.085,'b99e87',34);
         m.box(xx,3.92,zz+j*.18,w*.16,.10,.28,'463938',35);
         m.box(xx,4.05,zz+j*.15,.068,.80,.075,'51362d',35);
       }
       const doorX=(pick%2===0?-.22:.18)*w;
       m.box(doorX,.30,j*(l*.5+.21),w*.21,2.46,.10,'322e2d',35);
       m.box(doorX,.43,j*(l*.5+.274),w*.17,2.13,.045,'7c9e9d',34);
       for(let k=-1;k<=1;k++)m.box(doorX+k*w*.055,.45,j*(l*.5+.306),.054,2.07,.055,'493d35',35);
       m.box(doorX,1.36,j*(l*.5+.315),w*.17,.065,.062,'493d35',35);
       m.box(doorX,.27,j*(l*.5+.31),w*.245,.13,.32,'85817a',32);
       // Japanese street frontage: gutters, vertical drains, timber
       // overhang supports and varied window shutters.
       m.tube([-w*.52,3.69,j*(l*.5+.85)],[w*.52,3.69,j*(l*.5+.85)],.073,.073,'4f5353',35,10,false);
       m.tube([w*.47,3.67,j*(l*.5+.64)],[w*.47,.22,j*(l*.5+.21)],.047,.043,'656969',35,9,false);
       for(const k of [-1,1]){
         const xx=k*w*.36;
         m.tube([xx,2.93,j*(l*.5+.14)],[xx,3.45,j*(l*.5+.68)],.069,.069,'4b3b35',35,5,false);
       }
       if(pick%2===0){
         for(let k=0;k<11;k++){
           const yy=.60+k*.165;
           m.box(w*.29,yy,j*(l*.5+.12),w*.23,.032,.074,'545756',35);
         }
       }else{
         m.box(-w*.31,.37,j*(l*.5+.32),.68,.66,.34,'646664',32);
         for(let k=0;k<5;k++)m.box(-w*.31,.46+k*.091,j*(l*.5+.52),.51,.028,.04,'90918a',35);
       }
       lamp(0,2.1,j*(l/2+.51),'ffa057',2.25)
     }
   }else{
     m.box(0,h-.22,0,w+.48,.43,l+.48,'51575b',32);
     m.box(0,h,0,w*.56,1.47,l*.71,'666c70',32);
     m.box(0,h+1.46,0,w*.61,.16,l*.77,'424c52',32);
     m.box(-w*.13,h+1.62,l*.10,1.15,.55,1.27,'7e8789',32);
     m.box(w*.13,h+1.62,-l*.10,1.15,.55,1.27,'7e8789',32);
     for(let f=6.2;f<h-.8;f+=pick===3?3.35:6.3){
       m.box(0,f,0,w+.17,.105,l+.17,'777b7c',32);
       if(pick===3)for(const side of [-1,1]){
         m.box(0,f,side*(l*.5+.31),w*.73,.17,.67,'777a79',32);
         m.box(0,f+.18,side*(l*.5+.59),w*.73,.12,.075,'454f52',35);
         for(let k=-4;k<=4;k++)m.box(k*w*.085,f+.24,side*(l*.5+.59),.043,.53,.07,'51565a',35);
         m.box(0,f+.755,side*(l*.5+.59),w*.73,.055,.08,'454f52',35)
       }
     }
     // Plinth, dark glazed storefront, projecting canopy and vertical structural bays.
     m.box(0,-.28,0,w+.10,.57,l+.10,'54595d',32);
     for(const side of [-1,1]){
       m.box(0,.35,side*(l*.5+.022),w*.82,2.58,.095,'3f5864',34);
       m.box(side*(w*.5+.022),.35,0,.095,2.58,l*.81,'3f5864',34);
       m.box(0,3.03,side*(l*.5+.29),w*.91,.22,.68,'3f464b',32);
       m.box(side*(w*.5+.29),3.03,0,.68,.22,l*.90,'3f464b',32);
       m.box(0,3.00,side*(l*.5+.55),w*.65,.055,.08,'eee2ce',52);
       for(const c of [-1,1]){
         m.box(side*(w*.5+.055),3.3,c*l*.43,.14,h-3.49,.23,'59636a',32);
         m.box(c*w*.43,3.3,side*(l*.5+.055),.23,h-3.49,.14,'59636a',32);
       }
     }
     if(pick%2===0)m.box(0,3.36,0,w+.16,.064,l+.16,'b5c8cc',52);

   }
   let sw=t==='house'?1.15:1.84,sh=t==='house'?3.05:6.83;
   const pink=pick%2?'ef2871':'35a6fc';
   for(let j of [-1,1]){
     let X=j*(w/2+.3),Z=j*(l/2+.3),off=l*.25,dx=w*.25;
     m.box(X,2.85,off,.48,sh,sw,'212536');
     signFace(m,[X+j*.25,2.85+sh,off+sw/2*j],[X+j*.25,2.85+sh,off-sw/2*j],[X+j*.25,2.85,off-sw/2*j],[X+j*.25,2.85,off+sw/2*j],ad);
     m.box(dx,2.85,Z,sw,sh,.48,'232031');
     signFace(m,[dx-sw/2*j,2.85+sh,Z+j*.25],[dx+sw/2*j,2.85+sh,Z+j*.25],[dx+sw/2*j,2.85,Z+j*.25],[dx-sw/2*j,2.85,Z+j*.25],(ad+1)%9);
     if(t==='tower'){floorLamp(X*1.45,off,8,pink);floorLamp(dx,1.47*Z,8,pink)}
     lamp(X+j*.4,3.5+sh/2,off,pink,1.91)
   }
 }else if(t==='speedTrap'){
   m.tube([0,-.19,0],[0,2.21,0],.105,.062,'7b8992',35,12);
   m.box(0,2.07,0,.43,.58,.38,'596775',35);
   for(const z of [-.20,.20]){
     m.box(0,2.18,z,.36,.39,.035,'202b36',0);
     m.tube([0,2.43,z],[0,2.43,z*1.14],.101,.095,'343f49',10,20);
     m.tube([0,2.43,z*1.15],[0,2.43,z*1.19],.063,.063,'192f45',56,20,true);
     m.box(0,2.23,z,.19,.073,.022,'f4e3b8',59);
   }
   m.box(0,2.68,0,.50,.048,.47,'b0b9c0',35);
   for(let y=.39;y<1.7;y+=.32)m.box(0,y,0,.15,.11,.15,'eac250',59);
 }else if(t==='lamp'){
   let c=info===-1?'ffe0b7':'d8ebf4';
   m.tube([0,-.21,0],[0,6.28,0],.132,.061,'555d61',35,10);
   const arm=[[0,6.21,0],[.16,6.44,0],[.53,6.61,0],[1.06,6.68,0],[1.76,6.65,0],[2.36,6.56,0]];
   for(let i=1;i<arm.length;i++)m.tube(arm[i-1],arm[i],mix(.069,.052,(i-1)/5),mix(.069,.052,i/5),'555d61',35,8,false);
   coachBox(m,2.72,6.447,0,1.14,.145,.39,.068,'41494f',35);
   coachBox(m,2.72,6.409,0,.92,.049,.29,.02,c,52);
   m.box(.075,.22,0,.13,.36,.16,'30383e',35);
   lamp(2.72,6.41,0,c,1.90);floorLamp(2.6,0,6.1,c)
 }else if(t==='lantern'){
   m.tube([0,-.27,0],[0,.12,0],.27,.27,'77736d',38,12);
   m.tube([0,.12,0],[0,.29,0],.27,.16,'908778',38,12);
   m.tube([0,.29,0],[0,1.97,0],.103,.077,'643c38',44,12);
   for(const y of [.33,1.78,1.94])m.tube([0,y,0],[0,y+.07,0],.126,.126,'272b30',10,12);
   m.box(0,1.98,0,.72,.12,.72,'29272c',35);
   m.box(0,2.11,0,.47,.62,.47,'ffbf78',52);
   for(const x of [-.258,.258])for(const z of [-.258,.258])m.box(x,2.09,z,.047,.68,.047,'3a2329');
   for(const k of [-1,1]){m.box(0,2.12,k*.248,.52,.028,.027,'583b34');m.box(0,2.42,k*.248,.52,.021,.027,'583b34');m.box(0,2.68,k*.248,.52,.028,.027,'583b34');m.box(k*.248,2.12,0,.027,.028,.52,'583b34');m.box(k*.248,2.42,0,.027,.021,.52,'583b34');m.box(k*.248,2.68,0,.027,.028,.52,'583b34')}
   for(const k of [-1,1]){m.box(0,2.12,k*.252,.025,.56,.022,'583b34');m.box(k*.252,2.12,0,.022,.56,.025,'583b34')}
   m.tube([0,2.79,0],[0,2.88,0],.54,.43,'34353b',33,8);
   m.tube([0,2.88,0],[0,3.17,0],.43,.11,'35353b',33,8);
   m.ellipsoid(0,3.20,0,.089,.12,.089,'a89064',10,12,6);
   lamp(0,2.43,0,'ff812a',.87);floorLamp(0,0,3.5,'fe6622');
 }else if(t==='flag'||t==='post'){
   m.box(0,-.2,0,.10,1.28,.10,'dedbd1');m.box(0,.79,0,.13,.18,.13,'fa6432',6);
   if(t==='flag'){
     m.box(0,1,0,.062,3,.062,'e3d9cf');m.box(.42,1.44,0,.8,2.37,.045,info?'1ebdcf':'fc367a',7);
     m.box(.42,2.13,0,.83,.17,.065,'fff3d4')
   }
 }else if(t==='poiGround'){
   // Terrain-conforming approach and paved destination, with clear vehicle access.
   const at=(sx,f)=>{
     const [wx,,wz]=pos(sx,0,-f);return [wx,visualGround(wx,wz)+.087,wz]
   };
   const cells=[];
   for(let sx=-14;sx<14;sx+=3.5)for(let f=-12;f<12;f+=3)cells.push([at(sx,f),at(sx+3.5,f),at(sx+3.5,f+3),at(sx,f+3)]);
   for(let f=12;f<25;f+=3)cells.push([at(-3.7,f),at(3.7,f),at(3.7,min(25,f+3)),at(-3.7,min(25,f+3))]);
   m.frame=null;
   for(const points of cells)m.quad(...points,info.type==='harbor'?'777b82':'918777',38);
   if(info.type==='meet'){
     for(let i=-2;i<=2;i++)for(let side of [-1,1]){
       const p0=at(i*3.8+side*1.7,-6),p1=at(i*3.8+side*1.7,-11);
       p0[1]+=.024;p1[1]+=.024;m.tube(p0,p1,.042,.042,'ddd3ad',0,4,false);
     }
   }
   return;
 }else if(t==='stall'){
   const c=['a82d3e','254d72','277964','b66e38'][info.tone%4]||'693e55';
   m.box(0,-.2,0,3.28,.28,2.55,'56525a',32);
   m.box(0,.08,.35,3.0,1.12,1.25,'755345',35);
   m.box(0,1.20,.22,3.16,.13,1.58,'b89168',35);
   for(let sx of [-1,1])for(let sz of [-1,1])m.box(sx*1.44,.02,sz*1.12,.12,2.65,.12,'635341',35);
   m.box(0,2.48,0,3.48,.16,2.85,c);
   for(let i=-3;i<=3;i++)m.box(i*.46,2.26,-1.44,.455,.34,.065,i%2===0?'e8dabc':c);
   for(let i=-1;i<=1;i++){m.box(i*.76,1.32,.24,.50,.31,.45,['a88f4a','b8642d','6f8537'][i+1],35);m.ellipsoid(i*.88,2.12,-1.06,.14,.20,.14,'fbb05b',7,6,4)}
   // A tiny vendor behind the counter, safely tucked into the structure.
   m.ellipsoid(0,1.98,.62,.145,.174,.14,'d2b094',0,6,4);
   m.box(0,1.38,.63,.36,.47,.25,'3c5264');
   m.box(0,1.31,.46,.32,.38,.09,'d0b392');
   signFace(m,[-.49,2.46,-1.53],[.49,2.46,-1.53],[.49,1.94,-1.53],[-.49,1.94,-1.53],info.sign||2);
   lamp(0,2.12,-.8,'ffae69',1.02);floorLamp(0,-1.9,3.1,'f39150');
 }else if(t==='marketString'){
   for(let side of [-1,1]){const base=localGround(side*9,0);m.box(side*9,base,0,.12,4.2-base,.12,'353342')}
   for(let j=0;j<12;j++){
     const x=j*1.55-8.5,y=4.1-.57*sin(j/11*PI),xx=x+1.55,yy=4.1-.57*sin((j+1)/11*PI);
     m.tube([x,y,0],[xx,yy,0],.024,.024,'35323d',0,4,false);
     m.ellipsoid(x,y-.18,0,.13,.19,.13,j%2?'ffc073':'f75f91',7,5,4)
   }
 }else if(t==='vending'){
   const c=info.tone%2?'216fa2':'b63642';m.box(0,-.12,0,1.04,1.96,.78,c);
   m.box(0,.67,-.40,.84,1.09,.05,'273247',34);m.box(.40,.35,-.43,.11,.20,.05,'53e9d2',6);
   for(let i=0;i<3;i++)for(let j=-2;j<=2;j++)m.box(j*.143,.83+i*.27,-.452,.098,.17,.04,['f8d8a6','86c9cf','ee8b8a'][(i+j+6)%3],7);
   m.box(-.12,.25,-.43,.52,.12,.05,'1e2430');
   m.box(0,1.86,-.42,.88,.09,.05,'fff9e2',7);lamp(0,1.2,-.53,'c1eaff',.55);
 }else if(t==='bench'){
   for(let side of [-1,1])m.box(side*.70,-.03,0,.13,.48,.40,'383842');
   for(let j=0;j<3;j++)m.box(0,.43,j*.14-.14,1.80,.075,.12,'8e654b',35);
   for(let j=0;j<2;j++)m.box(0,.68+j*.14,.23,1.84,.11,.09,'936a51',35);
 }else if(t==='parkcar'){
   const variant=info.tone%5,c=['a6b2bf','743944','2a4863','cc9849','28635c'][variant]||'98a3ad',w=variant===3?.81:.88,l=variant===3?3.4:4.04;
   const roofY=[1.37,1.23,1.40,1.52,1.30][variant],wheelbase=l*.31,nose=-l*.5,tail=l*.5,front=variant===3?-.83:-.98,back=variant===2?1.55:variant===3?1.42:1.26;
   const zz=[nose,nose+.18,-wheelbase-.32,-wheelbase,-wheelbase+.32,0,wheelbase-.32,wheelbase,wheelbase+.32,tail-.18,tail];
   const pts=z=>{
     const d=abs(abs(z)-wheelbase),arch=d<.33?.31+sqrt(max(0,.33*.33-d*d)):.25,end=smooth(0,.20,min(z-nose,tail-z)),x=w*(.86+.14*end),top=mix(.75,.87,smooth(nose,tail,z));
     return [[-x*.94,min(.56,arch),z],[-x,top-.16,z],[-x*.77,top,z],[0,top+.03,z],[x*.77,top,z],[x,top-.16,z],[x*.94,min(.56,arch),z]]
   };
   const rows=zz.map(pts);
   for(let i=1;i<rows.length;i++)for(let k=0;k<6;k++)m.quad(rows[i-1][k],rows[i][k],rows[i][k+1],rows[i-1][k+1],c,0);
   for(const z of [nose,tail]){
     const A=pts(z),center=[0,.50,z];for(let j=1;j<A.length;j++)m.tri(A[j-1],A[j],center,c);m.tri(A[0],center,A.at(-1),c)
   }
   const stations=[[front,.81,w*.78],[-.28,roofY,w*.69],[variant===3?.93:variant===2?.91:.57,roofY-.018,w*.71],[back,.875,w*.82]];
   for(let j=1;j<stations.length;j++){
     const A=stations[j-1],B=stations[j],P=(q,u)=>[q[2]*u,q[1]+.036*(1-u*u),q[0]];
     for(let k=0;k<4;k++)m.quad(P(A,k/2-1),P(A,(k+1)/2-1),P(B,(k+1)/2-1),P(B,k/2-1),j===2?c:'314b5b',j===2?0:9);
     for(const side of [-1,1]){
       const a=P(A,side),b=P(B,side),d=[side*w*.84,.81,A[0]],e=[side*w*.84,.87,B[0]];
       m.quad(a,b,e,d,'304553',9);
       if(j===2){const Q=(p,q,t)=>p.map((v,k)=>mix(v,q[k],t)+(k===0?side*.011:0));m.quad(Q(a,b,.46),Q(a,b,.54),Q(d,e,.54),Q(d,e,.46),'26303a',0)}
     }
   }
   for(const side of [-1,1]){
     for(const z of [-wheelbase,wheelbase]){
       radialProfile(m,[[-.075,.22],[-.082,.28],[-.045,.31],[.045,.31],[.082,.28],[.081,.20]],side,'20252b',0,12,[side*w*.92,.31,z]);
       m.tube([side*(w*.92+.078),.31,z],[side*(w*.92+.090),.31,z],.19,.19,'a8b2bd',10,12,true);
       m.tube([side*(w*.92+.092),.31,z],[side*(w*.92+.098),.31,z],.067,.067,'4e5962',10,10,true)
     }
     m.box(side*w*.59,.58,nose-.025,.38,.12,.04,'c9eafb',7);
     m.box(side*w*.61,.65,tail+.025,.40,.10,.04,'fb5062',7);
     m.box(side*(w*.83+.048),.835,front+.22,.16,.075,.14,c);
   }
   m.box(0,.33,nose-.024,w*1.1,.14,.035,'252e38',55);
   m.box(0,.42,tail+.028,.30,.108,.018,'d3d6cd',0);
   m.box(0,.20,0,w*1.75,.10,l-.12,'242a31');
   if(info.meet){
     const neon=['fa63cf','74ddff','a4f76d','ffbc58','a18aff'][variant];
     m.box(0,.22,nose-.065,w*2.04,.085,.21,'252d38',25);
     for(const side of [-1,1]){
       m.box(side*w*.95,.21,0,.12,.12,l*.65,'29313a',25);
       m.box(side*w*.78,.17,0,.052,.04,l*.62,neon,7);
       if(variant!==3)m.box(side*w*.63,.83,tail-.22,.09,.35+variant*.025,.20,'272d31',25)
     }
     if(variant!==3)m.box(0,1.18+variant*.025,tail-.23,w*2.15,.095,.40,'30363e',25);
     floorLamp(0,0,2.25,neon)
   }
 }else if(t==='container'){
   const col=['405e76','9b4d40','47776a','b28d44'][info.tone%4],one=y=>{
     m.box(0,y,0,2.46,2.57,5.8,col,32);
     for(let side of [-1,1])for(let f=-5;f<=5;f++)m.box(side*1.245,y+.07,f*.48,.065,2.39,.07,'72727d',35);
     for(let sd of [-1,1])m.box(sd*.58,y+.18,-2.94,.061,2.2,.08,'323740');
     m.box(0,y+2.48,0,2.52,.09,5.87,'696970');
   };
   one(0);if(info.stack)one(2.59)
 }else if(t==='crane'){
   m.box(0,0,0,2.3,1.1,2.3,'5d5350',32);
   m.box(0,.8,0,.69,13.5,.69,'e29947',35);m.box(0,13.5,3,.52,.5,12,'e1a149');
   m.box(0,13.8,-2.5,1.7,1.05,1.7,'474b51');
   m.tube([0,14.,0],[0,14.04,8.5],.075,.075,'242735',0,4,false);
   m.tube([0,13.4,8.5],[0,7.2,8.5],.043,.043,'34373b',0,4,false);
   m.box(0,7.08,8.5,.45,.35,.45,'e3aa49');lamp(0,14.25,.8,'ffbc5c',1.1)
 }else if(t==='viewpost'){
   m.box(0,-.1,0,1.7,.48,1.55,'69636b',32);
   m.tube([0,.36,0],[0,1.25,0],.16,.13,'393e47',0,8);
   m.tube([0,1.31,-.45],[0,1.70,.45],.16,.24,'6e7887',10,10);
   m.box(0,.42,0,1.1,.07,1.0,'b1a69c');
 }else if(t==='shrine'){
   m.box(0,-.2,0,7.0,.46,6.5,'888583',32);
   m.box(0,.23,.6,5.45,3.0,4.4,'8a322c',35);m.box(0,.27,-1.69,2.8,2.6,.16,'563330',35);
   for(let j of [-1,1])m.box(j*1.31,.18,-1.84,.15,2.74,.17,'c94b32');
   for(let j of [-1,1])m.ellipsoid(j*1.91,2.28,-1.91,.22,.32,.22,'ff9c5d',7,7,4);
   roof(m,3.15,3.25,2.78,.92);
   m.box(0,.2,-3.05,2.5,.44,1.02,'69646a',32);lamp(0,2.24,-1.9,'ff9b54',1.3)
 }else if(t==='shelter'){
   const w=info.w,l=info.l;
   // Open-sided canopy: supports only at the corners, so a car may park inside.
   const level=max(...[-1,1].flatMap(i=>[-1,1].map(j=>groundTop(i*w,j*l))))+4.8;
   m.frame=null;
   for(let i=-1;i<1;i++)for(let j=-2;j<2;j++){
     const point=(a,b)=>{const q=pos(a*w,0,b*l/2);return [q[0],visualGround(q[0],q[2])+.17,q[2]]};
     m.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),'828894',receiverMat(16));
   }
   m.frame=propFrame;
   for(const i of [-1,1])for(const j of [-1,1]){
     const base=localGround(i*w,j*l);
     m.box(i*w,base,j*l,.44,level-base,.44,'6a747f',32);
     m.box(i*w,base,j*l,.52,.96,.52,'263345',32);
     lamp(i*(w-.55),level-.32,j*(l-.8),'b8e2fa',2.2)
   }
   m.box(0,level,0,w*2+.9,.33,l*2+1.0,'8898a6',33);
   for(const i of [-1,1])m.box(i*w,level-.20,0,.20,.22,l*2,'2d3548',32);
   for(let j=-l+2;j<l;j+=3.2)m.box(0,level-.30,j,w*1.85,.12,.09,'d6ebf4',7)
 }else if(t==='pitBox'){
   m.box(0,-.45,0,6.5,3.49,5.3,'6c7c88',32);
   m.box(0,3.04,0,6.9,.23,5.9,'263848',33);
   m.box(0,.18,-2.68,5.65,2.45,.08,'35424c',14);
   for(let j=0;j<7;j++)m.box(0,.3+j*.35,-2.73,5.65,.035,.035,'81909c');
   m.box(0,2.67,-2.82,6.3,.20,.09,info.i%2?'db3147':'3184c1',7)
 }else if(t==='poiSign'){
   m.box(0,-.1,0,.12,2.6,.12,'3f4755');m.box(0,2.12,0,1.65,.67,.14,'223a45');
   const index=info.index||0;signFace(m,[-.50,2.73,-.085],[.50,2.73,-.085],[.50,2.16,-.085],[-.50,2.16,-.085],([0,3,13,11,9,3,9,10,3][index]??0),true);
   m.box(0,2.69,0,1.67,.065,.16,'f0c765',7)
 }else if(t==='pole'){
   m.tube([0,-.3,0],[0,12.6,0],.255,.19,'5d5145',0,6);
   for(let h of [10.4,11.9])m.box(0,h,0,4.87,.14,.14,'5a5556');
   if(info?.next){
     const dx=info.next.x-x,dz=info.next.z-z,dy=info.next.y-y;
     for(let j of [-2,0,2]){
       const point=i=>[j+dx*i,11.95+dy*i-1.8*sin(i*PI),dz*i];
       for(let k=0;k<12;k++)m.tube(point(k/12),point((k+1)/12),.028,.028,'393343',0,3,false)
     }
   }
 }
 m.frame=null
}
let crowns=[],crownsLow=[],pineMids=[],tilesOnScreen=[],shadowTiles=[],lampList=[];
function invalidateLandscapeGPU(){
 stopLandscapeWorker();landscapeBytes=0;landscapeDetailCap=22;landscapeTileCap=78;
 for(const t of worldTiles.values()){
   t.built=t.nearBuilt=false;t.ground=t.geom=t.lighting=t.breakableMesh=t.breakableLighting=null;
   t.shrubs=t.grassChunks=null;t.lights.length=0;t.breakLights=[];
   for(const group of t.trees)group.buffer=null
 }
 crowns=[];crownsLow=[];pineMids=[];tilesOnScreen=[];shadowTiles=[];lampList=[];tileCullMemo=null;
}
function prepLandscape(reuseWorld=false){
 if(!reuseWorld||!sceneryReady)layoutWorld();
 crowns=Array.from({length:TREE_KINDS},(_,k)=>treeMesh(k));crownsLow=Array.from({length:TREE_KINDS},(_,k)=>treeMesh(k,true));pineMids=Array.from({length:TREE_KINDS},(_,k)=>treeMesh(k,1));
 sceneryReady=true;startLandscapeWorker()
}
function visualPlantClear(x,z){if(!town(x,z))return true;const n=nearest(x,z);return !n.r||n.r.ground||n.r.highway||n.r.circuit||n.d>n.r.width*1.09+2.56}
// Ferns are curved, two-sided frond ribbons, each with an individual
// leaflet silhouette and a central rib. Root and tip follow the real mesh
// on sloping ground. Far versions have fewer fronds and ribbon segments.
function groundFern(m,x,z,size,r,far=false){
 const n=far?4:6,steps=far?2:4,rot=r()*TAU,base=terrainMeshHeight(x,z)-.035;
 for(let j=0;j<n;j++){
   const a=rot+j*TAU/n+(r()-.5)*.38,dx=cos(a),dz=sin(a);
   const len=size*(.74+r()*.49),rise=size*(.27+r()*.29),spread=size*(.145+r()*.12),tone=.69+r()*.33;
   const point=(t,side)=>{
     const f=t*len,bow=sin(t*PI*.87),w=spread*Math.pow(max(.028,sin(PI*t)),.72);
     const xx=x+dx*f-dz*w*side,zz=z+dz*f+dx*w*side;
     const y=mix(base,terrainMeshHeight(x+dx*f,z+dz*f),smooth(.04,.77,t))+rise*bow+size*.045*t+(side?-.047*size*bow:0);
     return [xx,y,zz]
   };
   for(let k=0;k<steps;k++){
     const t=k/steps,u=(k+1)/steps;
     m.quad(point(t,-1),point(t,1),point(u,1),point(u,-1),[tone,.89,.54],63,[0,t,1,t,1,u,0,u]);
   }
 }
}
function groundCover(m,x,z,size,r,far=false){
 const n=far?4:7,rot=r()*TAU;
 for(let k=0;k<n;k++){
   const a=rot+k*2.399+r()*.5,d=size*(.12+r()*.72),xx=x+cos(a)*d,zz=z+sin(a)*d;
   const w=size*(.14+r()*.14),l=w*(1.28+r()*.63),dx=cos(a),dz=sin(a),y=terrainMeshHeight(xx,zz)+.045+w*.31;
   const p=(u,v)=>[xx+dx*l*v-dz*w*u,y+w*(.18+.38*v-.16*abs(u)),zz+dz*l*v+dx*w*u];
   m.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),[.63+r()*.36,.88,.52],64)
 }
}
// Large ground plants are fully 2D textured foliage cards, not spheres or
// isolated blades. Tilted crossing planes rise from the true terrain and
// overlap at different heights; this creates sheltered, shadowed undergrowth.
function plantPatch(m,x,z,radius,h,kind,r,far=false){
 const phase=r()*TAU,shade=.81+r()*.24,n=far?2:3;
 for(let k=0;k<n;k++){
   const a=phase+k*PI/n,dx=cos(a)*radius,dz=sin(a)*radius,lean=(r()-.5)*radius*.48;
   const bx=-sin(a)*lean,bz=cos(a)*lean;
   const root=(sign)=>{const xx=x+sign*dx,zz=z+sign*dz;return [xx,terrainMeshHeight(xx,zz)-.025,zz]};
   const top=(sign)=>{const xx=x+sign*dx*.92+bx,zz=z+sign*dz*.92+bz;return [xx,terrainMeshHeight(xx,zz)+h*(.85+.09*k),zz]};
   m.quad(root(-1),root(1),top(1),top(-1),[shade,.77,.49],kind)
 }
}
// Independent persistent layer, with large leaf beds beneath the trees and
// tall verge plants. This is reused at every graphics preset.
function plantBedClear(x,z,radius){
 const q=nearest(x,z),clearance=radius*1.46+.48;
 if(nearTunnelBounds(x,z,clearance+3))return false;
 if(q.r&&q.d<q.r.width*(q.r.highway?1.09:1)+1.85+clearance)return false;
 return surface(x,z)===2&&openLand(x,z,clearance)
}
function plantBeds(m,tile){
 const r=rng(78193+tile.key);
 for(let i=0;i<334;i++){
   let x=tile.x+(r()-.5)*TILE,z=tile.z+(r()-.5)*TILE;
   if(i%2===0&&tile.segments.length){
     const seg=tile.segments[floor(r()*tile.segments.length)],road=seg.r;
     if(road.airport||road.circuit||road.highway)continue;
     const side=r()<.5?-1:1,q=road.at(mix(seg.p.s,seg.q.s,r()),side*(road.width*(road.ground?1.13:1.09)+3.6+r()*7.4));
     x=q.x;z=q.z
   }
   if(abs(x-tile.x)>=TILE*.5-1.5||abs(z-tile.z)>=TILE*.5-1.5||town(x,z)||surface(x,z)!==2||biomeWeight(duneCoast,x,z)>.23||!visualPlantClear(x,z))continue;
   const grove=.5+.5*sin(x*.14+cos(z*.088)*2.9),moist=.5+.5*cos(z*.12+sin(x*.079)*3.1);
   if(grove<.31&&r()<.86)continue;
   const kind=moist>.61?(i%3?69:70):grove>.66?(i%4?72:[73,78,79][floor(r()*3)]):71;
   const radius=(kind===70? .77:kind===69?.69:kind===72?.58:.42)+r()*(kind===70?.52:.36),h=(kind===70?.48:kind===69?.67:kind===72?.95:kind===73?.72:.55)+r()*.50;
   if(!plantBedClear(x,z,radius))continue;
   plantPatch(m,x,z,radius,h,kind,r,true);
   // Clusters, not a uniform grid. A shorter companion layer fills in the
   // empty soil without adding lots of individual triangles.
   if(grove>.59&&i%2===0){
     const a=r()*TAU,d=radius*.90,xx=x+cos(a)*d,zz=z+sin(a)*d;
     if(abs(xx-tile.x)<TILE*.5-1&&abs(zz-tile.z)<TILE*.5-1&&plantBedClear(xx,zz,radius*.72))plantPatch(m,xx,zz,radius*.72,h*.59,kind===72?70:kind,r,true)
   }
 }
}
// Irregular rock geometry has stratified faces, not UV spheres. The lower
// ring is buried into the actual terrain so no floating stones appear.
function forestRock(m,x,z,rx,rz,h,r){
 const n=7+floor(r()*3),a=r()*TAU,y=terrainMeshHeight(x,z),ring=[];
 for(let k=0;k<n;k++){
   const t=a+k*TAU/n+(r()-.5)*.25,d=.78+r()*.38,dx=cos(t)*rx*d,dz=sin(t)*rz*d;
   const xx=x+dx,zz=z+dz;
   ring.push([[xx,terrainMeshHeight(xx,zz)-.10,zz],[x+dx*.88,y+h*(.30+r()*.28),z+dz*.88],[x+dx*.48,y+h*(.77+r()*.20),z+dz*.48]])
 }
 const c=[.47+r()*.14,.49+r()*.13,.45+r()*.13],top=[x+rx*.13,y+h,z-rz*.075];
 for(let k=0;k<n;k++){
   const A=ring[k],B=ring[(k+1)%n],col=tone(c,.84+r()*.25);
   m.quad(A[0],B[0],B[1],A[1],col,66);
   m.quad(A[1],B[1],B[2],A[2],tone(col,1.05),66);
   m.tri(A[2],B[2],top,tone(col,1.10),66)
 }
}
// Water is terrain-conforming, not a floating rectangular plane. Shared
// vertices at segment ends keep the two banks and stream surface continuous.
const creekRibbon=[];
for(let j=0;j<fujiStreamSegments.length;j++){
 const q=fujiStreamSegments[j],steps=Math.ceil(q.len/2.2);
 for(let i=0;i<steps;i++){
   const t=i/steps,x=mix(q.x,q.X,t),z=mix(q.z,q.Z,t),s=q.s+q.len*t;
   let dx=q.dx/q.len,dz=q.dz/q.len;
   if(i===0&&j>0){const p=fujiStreamSegments[j-1];[dx,,dz]=norm([dx+p.dx/p.len,0,dz+p.dz/p.len])}
   creekRibbon.push({x,z,s,dx,dz})
 }
}
{const q=fujiStreamSegments.at(-1);creekRibbon.push({x:q.X,z:q.Z,s:fujiStreamLength,dx:q.dx/q.len,dz:q.dz/q.len})}
function buildCreek(m,tile){
 if(tile.x<367||tile.x>604||tile.z<-763||tile.z>-382)return;
 const width=q=>max(.06,(2.10+.37*sin(q.s*.079)+.24*sin(q.s*.17))*smooth(0,8,q.s));
 const at=(q,u)=>{
   const x=q.x-q.dz*width(q)*u,z=q.z+q.dx*width(q)*u,center=terrainMeshHeight(q.x,q.z);
   // Side banks naturally clip the outer edge; keeping a small offset
   // relative to the drawn terrain prevents interference at coarse cells.
   const bank=terrainMeshHeight(x,z);
   return [x,clamp(mix(center+.30+.12*abs(u),fujiLake.level+.018,smooth(fujiStreamLength-32,fujiStreamLength-13,q.s)),bank+.025,bank+1.92),z]
 };
 const r=rng(61321+tile.key);
 for(let j=1;j<creekRibbon.length;j++){
   const a=creekRibbon[j-1],b=creekRibbon[j],x=(a.x+b.x)/2,z=(a.z+b.z)/2;
   if(floor(x/TILE)!==tile.i||floor(z/TILE)!==tile.j||lakeMetric(x,z)<.84)continue;
   for(let k=0;k<4;k++){
     const u=k*.5-1,v=u+.5;
     m.quad(at(a,u),at(a,v),at(b,v),at(b,u),'436f74',67,[u,a.s,v,a.s,v,b.s,u,b.s]);
   }
   // Irregular stones sit along each wet bank (mostly below the treadable height).
   if(j%3===0&&width(b)>1){
     const side=j%2===0?1:-1,u=side*(width(b)+.30+r()*.28),xx=b.x-b.dz*u,zz=b.z+b.dx*u;
     forestRock(m,xx,zz,.36+r()*.52,.30+r()*.51,.24+r()*.46,r)
   }
 }
}
// A level lake, with irregular shoreline and shared vertices. The basin
// carved into the heightfield ensures water cannot float above the banks.
function buildLake(m,tile){
 const q=fujiLake;buildWaterBasin(m,tile,q.level,(x,z)=>lakeMetric(x,z)<1.35,[q.x-38,q.x+38,q.z-32,q.z+32])
}
// Project pothole triangles onto the actual triangulated ribbon. Clipping
// at every road triangle boundary keeps the decal 24mm above the same
// surface, even on crests, curves and rough gravel. No floating facet or
// intersecting triangle can create a dark wedge at a change of grade.
function potholeRibbonTriangles(o){
 const out=[];
 for(const seg of roadGrid.get(gridKey(o.x,o.z))||[]){
   if(seg.r!==o.road||min(dist2(seg.p,o),dist2(seg.q,o))>o.road.width+5)continue;
   const {r,p,q}=seg,bridge=r.bridge&&p.s>=r.bridge.start-.001&&q.s<=r.bridge.end+.001?r.bridge:null;
   if(r.ground&&!bridge){out.push(...gravelRibbonTriangles(seg));continue}
   for(let k=0;k<4;k++){
     const l=k*.5-1,t=l+.5,A=roadRibbonPoint(r,p,l,bridge),B=roadRibbonPoint(r,p,t,bridge),C=roadRibbonPoint(r,q,t,bridge),D=roadRibbonPoint(r,q,l,bridge);
     out.push([A,B,C],[A,C,D])
   }
 }
 return out
}
function clipPotholeToTriangle(poly,tri){
 const [A,B,C]=tri,side=(a,b,p)=>(b[0]-a[0])*(p[1]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
 const area=side(A,B,[C[0],C[2]]);if(abs(area)<1e-7)return [];
 const orientation=sign(area);
 for(let k=0;k<3&&poly.length;k++){
   const a=tri[k],b=tri[(k+1)%3],next=[];
   for(let i=0;i<poly.length;i++){
     const p=poly[i],q=poly[(i+1)%poly.length],d=orientation*side(a,b,p),e=orientation*side(a,b,q);
     if(d>=-1e-7)next.push(p);
     if((d>=-1e-7)!==(e>=-1e-7)){
       const t=clamp(d/(d-e));next.push([mix(p[0],q[0],t),mix(p[1],q[1],t)])
     }
   }
   poly=next
 }
 return poly.map(p=>{
   const v=side(A,B,p)/area,u=side(C,A,p)/area;
   return [p[0],A[1]*(1-u-v)+B[1]*u+C[1]*v+.024,p[1]]
 })
}
function buildPotholes(m,tile){
 for(const o of tile.potholes||[]){
   const tris=potholeRibbonTriangles(o),road=o.road,pt=(a,r)=>{
     const rr=1+.09*sin(a*3+o.phase)+.045*cos(a*7-o.phase),u=cos(a)*o.rx*r*rr,v=sin(a)*o.rz*r*rr;
     return [o.x+cos(o.a)*u+sin(o.a)*v,o.z+sin(o.a)*u-cos(o.a)*v]
   },emit=(poly,color)=>{
     const bounds=[min(...poly.map(p=>p[0])),max(...poly.map(p=>p[0])),min(...poly.map(p=>p[1])),max(...poly.map(p=>p[1]))];
     for(const tri of tris){
       if(max(...tri.map(p=>p[0]))<bounds[0]||min(...tri.map(p=>p[0]))>bounds[1]||max(...tri.map(p=>p[2]))<bounds[2]||min(...tri.map(p=>p[2]))>bounds[3])continue;
       const q=clipPotholeToTriangle(poly,tri);if(q.length<3)continue;
       let n=norm(cross(vsub(tri[1],tri[0]),vsub(tri[2],tri[0])));if(n[1]<0)n=n.map(v=>-v);
       for(let i=1;i<q.length-1;i++){
         const cross2=(q[i][0]-q[0][0])*(q[i+1][2]-q[0][2])-(q[i][2]-q[0][2])*(q[i+1][0]-q[0][0]);
         if(abs(cross2)>1e-7)m.tri(q[0],q[i],q[i+1],color,76,[n,n,n])
       }
     }
   };
   for(let k=0;k<12;k++){
     const a=k*TAU/12,b=(k+1)*TAU/12;
     emit([pt(a,1.16),pt(b,1.16),pt(b,.75),pt(a,.75)],road.ground?'716755':'4a4a48');
     emit([pt(a,.75),pt(b,.75),[o.x,o.z]],road.ground?'524b3f':'303237')
   }
 }
}
function buildTile(tile){
 let ground=new Mesh(),objects=new Mesh(),light=new Mesh(),fragile=new Mesh(),fragileLight=new Mesh(),r=rng(27+tile.key);
 tile.lights.length=0;tile.breakLights=[];buildRoads(ground,tile);buildCreek(ground,tile);buildLake(ground,tile);buildCanal(ground,tile);plantBeds(ground,tile);
 // Multi-scale rocky accents on mountain slopes and rural verges. They are
 // decorative low stones, not invisible solid collision hazards.
 const rockRng=rng(43321+tile.key);
 for(let i=0;i<48;i++){
   const x=tile.x+(rockRng()-.5)*TILE,z=tile.z+(rockRng()-.5)*TILE;
   if(town(x,z)||surface(x,z)!==2||!openLand(x,z,.85)||biomeWeight(duneCoast,x,z)>.5)continue;
   const h=height(x,z),slope=hypot(height(x+2,z)-height(x-2,z),height(x,z+2)-height(x,z-2))/4;
   if(slope<.13&&rockRng()<.74)continue;
   const size=.22+rockRng()*.56+(slope>.36?.22:0);
   forestRock(ground,x,z,size,size*(.65+rockRng()*.38),size*(.26+rockRng()*.38),rockRng)
 }
 for(let p of tile.props)buildProp(p.breakable?fragile:objects,p,p.breakable?fragileLight:light,p.breakable?tile.breakLights:tile.lights);
 for(let i=0;i<440;i++){
   let x=tile.x+(r()-.5)*TILE,z=tile.z+(r()-.5)*TILE,y=height(x,z);
   if(reservedLand(x,z,.8)||inPlaza(x,z)||surface(x,z)!==2||!visualPlantClear(x,z)||biomeWeight(duneCoast,x,z)>.48&&r()<.92)continue;
   let w=.25+r()*.52,h=.15+r()*.52;
   let bush=i%13===0,flowers=i%5===0;
   // Persistent sparse undergrowth keeps the transition to the near flora natural.
   if(!town(x,z)&&i%19===3&&biomeWeight(duneCoast,x,z)<.26&&openLand(x,z,.85)){
     groundFern(ground,x,z,.45+r()*.25,r,true);
   }else if(i%17===6&&biomeWeight(duneCoast,x,z)<.30&&openLand(x,z,.62)){
     groundCover(ground,x,z,.34+r()*.34,r,true);
   }else if(bush){
     let tone=.56+r()*.24;
     const yy=min(y,terrainMeshHeight(x,z));
     plantPatch(ground,x,z,w*1.23+.24,h*.88+.52,43,r,true)
   }else if(flowers&&openLand(x,z,.48)){
     plantPatch(ground,x,z,w*.80+.16,h*.72+.32,[73,78,79][i%3],r,true)
   }else if(i%3===0&&openLand(x,z,.39)){
     plantPatch(ground,x,z,w*.68+.13,h*.64+.19,i%2?71:69,r,true)
   }

 }
 let uploaded=[];try{uploaded.push(ground.build());uploaded.push(objects.build());uploaded.push(light.build());uploaded.push(fragile.indices.length?fragile.build():null);uploaded.push(fragileLight.indices.length?fragileLight.build():null);[tile.ground,tile.geom,tile.lighting,tile.breakableMesh,tile.breakableLighting]=uploaded;tile.breakDirty=false;tile.built=true}catch(e){for(const mesh of uploaded)if(mesh)gpu.remove(mesh);tile.ground=tile.geom=tile.lighting=tile.breakableMesh=tile.breakableLighting=null;tile.lights.length=0;tile.breakLights=[];throw e}
}
function drawBreakables(tile,visible=null){
 if(!tile.breakables.length)return;
 if(tile.breakDirty&&tile.built){
   const m=new Mesh(),light=new Mesh(),sources=[];
   for(const p of tile.breakables)buildProp(m,p,light,sources);
   const fresh=m.indices.length?m.build():null,freshLight=light.indices.length?light.build():null;
   if(tile.breakableMesh)gpu.remove(tile.breakableMesh);if(tile.breakableLighting)gpu.remove(tile.breakableLighting);
   tile.breakableMesh=fresh;tile.breakableLighting=freshLight;tile.breakLights=sources;tile.breakDirty=false
 }
 if(tile.breakableMesh&&(!visible||visible(tile.breakableMesh)))gpu.draw(tile.breakableMesh)
}
function buildFlora(tile){
 if(tile.nearBuilt)return;
 let shrubs=new Mesh(),r=rng(12479+tile.key);
 const grassChunks=Array.from({length:4},(_,i)=>({x:tile.x+(i%2?1:-1)*24,z:tile.z+(i>=2?1:-1)*24,flora:new Mesh(),meadow:new Mesh()}));
 const chunk=(x,z)=>grassChunks[(x>=tile.x?1:0)+(z>=tile.z?2:0)];
 // A separate near-detail mesh keeps dense vegetation out of distant draw calls.
 const grassBlade=(x,y,z,a,w,h,bend,c)=>{
   const flora=chunk(x,z).flora;
   const dx=cos(a)*w,dz=sin(a)*w,bx=cos(a+PI/2)*bend,bz=sin(a+PI/2)*bend;
   flora.quad([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx*.45+bx*.47,y+h*.55,z+dz*.45+bz*.47],[x-dx*.45+bx*.47,y+h*.55,z-dz*.45+bz*.47],c,29,[0,0,1,0,1,.55,0,.55]);
   flora.quad([x-dx*.45+bx*.47,y+h*.55,z-dz*.45+bz*.47],[x+dx*.45+bx*.47,y+h*.55,z+dz*.45+bz*.47],[x+bx,y+h,z+bz],[x+bx,y+h,z+bz],c,29,[0,.55,1,.55,.5,1,.5,1])
 };
 for(let i=0;i<1540;i++){
   let x=tile.x+(r()-.5)*TILE,z=tile.z+(r()-.5)*TILE;
   // Taller grass is concentrated along the shoulder and in natural patches.
   if(i%3===0&&tile.segments.length){
     const seg=tile.segments[floor(r()*tile.segments.length)],q=seg.r.at(mix(seg.p.s,seg.q.s,r()),(r()>.5?1:-1)*(seg.r.width+2.5+r()*3.8));
     x=q.x;z=q.z;
   }
   if(surface(x,z)!==2||reservedLand(x,z,1.05)||!openLand(x,z,.36)||!visualPlantClear(x,z)||biomeWeight(duneCoast,x,z)>.40&&r()<.91)continue;
   const field=.5+.5*sin(x*.11+cos(z*.075)*2.6),y=height(x,z);
   if(field<.21&&r()<.72)continue;
   const h=.21+r()*.54+(i%7===0?.28:0),c=[.65+r()*.4,.72+r()*.28,.4+r()*.27];
   if(i%17===0){
     // Layered woody shrubs with leaves, stems and natural translucent gaps.
     const size=.74+r()*.76;
     if(openLand(x,z,size*1.25+.29)){
       plantPatch(shrubs,x,z,size,size*.92+.37,43,r);
       const a=r()*TAU,xx=x+cos(a)*size*.53,zz=z+sin(a)*size*.53;
       if(openLand(xx,zz,size*.7+.20))plantPatch(shrubs,xx,zz,size*.74,size*.63+.25,43,r,true)
     }
   }else if((i%19===0||(!town(x,z)&&i%11===0&&field>.54))&&biomeWeight(duneCoast,x,z)<.27&&openLand(x,z,.91)){
     groundFern(chunk(x,z).flora,x,z,.40+r()*.44,r);
   }else if(i%21===0&&biomeWeight(duneCoast,x,z)<.30&&openLand(x,z,.65)){
     groundCover(chunk(x,z).flora,x,z,.26+r()*.36,r);
   }else {
     if(i%5===0){
       for(let j=0;j<4;j++){
         const xx=x+(r()-.5)*.26,zz=z+(r()-.5)*.26;
         grassBlade(xx,height(xx,zz)-.025,zz,r()*TAU,.024+r()*.027,h*(.55+r()*.45),h*(.19+r()*.25),c)
       }
     }else if(openLand(x,z,.46)){
       plantPatch(chunk(x,z).flora,x,z,.24+r()*.25,h*1.12,71,r,i%4!==0)
     }
   }
 }
 // Fern colonies follow moist roadside forest edges instead of distributing
 // every plant uniformly. A bounded, seeded strip adds visible clusters
 // close to the camera while retaining the cached four-chunk LOD.
 const fernRng=rng(44891+tile.key);
 if(tile.segments.length){
   for(let i=0;i<76;i++){
     const seg=tile.segments[floor(fernRng()*tile.segments.length)],road=seg.r;
     if(road.airport||road.highway||road.circuit)continue;
     const side=fernRng()<.5?-1:1,q=road.at(mix(seg.p.s,seg.q.s,fernRng()),side*(road.width*(road.ground?1.13:1.09)+1.8+fernRng()*3.55));
     const x=q.x,z=q.z;if(abs(x-tile.x)>=TILE*.5||abs(z-tile.z)>=TILE*.5||town(x,z)||surface(x,z)!==2||biomeWeight(duneCoast,x,z)>.23||!openLand(x,z,1.10)||!visualPlantClear(x,z))continue;
     const patch=.5+.5*sin(x*.21+sin(z*.17)*2.1);if(patch<.36)continue;
     const size=.60+fernRng()*.43;
     groundFern(chunk(x,z).flora,x,z,size,fernRng);
     if(i%2===0&&openLand(x,z,size*1.16+.28))plantPatch(chunk(x,z).flora,x,z,size*.90,size*.84+.23,i%4===0?70:69,fernRng);
     if(i%3===0)groundCover(chunk(x,z).flora,x+.17,z-.19,.35+fernRng()*.30,fernRng)
   }
 }
 // A second, shorter grass carpet gives the ground continuous detail nearby.
 // Each clump uses three inexpensive tapered blades; dense patches continue
 // into the shoulder where the low-poly terrain previously appeared bare.
 for(let i=0;i<4160;i++){
   let x=tile.x+(r()-.5)*TILE,z=tile.z+(r()-.5)*TILE;
   if(i%3===0&&tile.segments.length){
     const seg=tile.segments[floor(r()*tile.segments.length)];
     const q=seg.r.at(mix(seg.p.s,seg.q.s,r()),(r()>.5?1:-1)*(seg.r.width+1.9+r()*6.2));
     x=q.x;z=q.z;
   }
   if(surface(x,z)!==2||reservedLand(x,z,.65)||!openLand(x,z,.27)||!visualPlantClear(x,z)||biomeWeight(duneCoast,x,z)>.40&&r()<.91)continue;
   const patch=.5+.5*sin(x*.23+sin(z*.13)*2.6);
   if(patch<.12&&r()<.64)continue;
   const h=.18+r()*.36+patch*.19,base=height(x,z)-.03;
   if(i%42===0&&patch>.40&&!town(x,z)&&biomeWeight(duneCoast,x,z)<.25&&openLand(x,z,.56)){
     groundCover(chunk(x,z).meadow,x,z,.22+r()*.28,r,true);continue
   }
   if(i%3===0&&openLand(x,z,.43)){
     plantPatch(chunk(x,z).meadow,x,z,.20+r()*.20,h*.92,71,r,true)
   }else {
     for(let j=0;j<3;j++){
       const a=r()*TAU,w=.043+r()*.043,dx=cos(a)*w,dz=sin(a)*w;
       const bx=-sin(a)*h*.32,bz=cos(a)*h*.32,c=[.60+r()*.52,.65+r()*.35,.35+r()*.2];
       chunk(x,z).meadow.tri([x-dx,base,z-dz],[x+dx,base,z+dz],[x+bx,base+h*(.62+r()*.38),z+bz],c,29)
     }
   }
 }
 const uploaded=[];try{const upload=m=>{const out=m.build();uploaded.push(out);return out};tile.grassChunks=grassChunks.map(c=>({x:c.x,z:c.z,flora:upload(c.flora),meadow:upload(c.meadow)}));tile.shrubs=upload(shrubs);tile.nearBuilt=true}catch(e){for(const mesh of uploaded)gpu.remove(mesh);tile.grassChunks=null;tile.shrubs=null;tile.nearBuilt=false;throw e}
}
function releaseFlora(t){
 if(!t.nearBuilt)return;
 gpu.remove(t.shrubs);for(const c of t.grassChunks||[]){gpu.remove(c.flora);gpu.remove(c.meadow)}
 t.nearBuilt=false;t.grassChunks=null;t.shrubs=null;
}
function releaseTile(t){
 releaseFlora(t);
 if(!t.built)return;
 for(let o of [t.geom,t.ground,t.lighting,t.breakableMesh,t.breakableLighting])if(o)gpu.remove(o);
 for(let g of t.trees)if(g.buffer){gpu.gl.deleteBuffer(g.buffer);g.buffer=null}
 t.geom=t.ground=t.lighting=t.breakableMesh=t.breakableLighting=null;t.lights.length=0;t.breakLights=[];t.built=false;
}
// One worker job and one bounded upload staged at a time; viewport changes
// invalidate abandoned results rather than filling a background queue.
let landscapeWorker=null,landscapeWorkerReady=false,landscapeWorkerDisabled=false,landscapeJob=null,landscapeJobId=0,landscapeWorkerStart=0;
let desiredTiles=new Set(),desiredFlora=new Set();
const terrainStreamStats={requested:0,completed:0,discarded:0,uploaded:0,failures:0};
function clearLandscapeJob(release=true){
 const job=landscapeJob;if(!job)return;
 if(release&&gpu&&!gpu.fallback)for(const mesh of [...(job.uploaded||[]),...(job.partial||[])])if(mesh)gpu.remove(mesh);
 if(job.packet&&!job.completed)terrainStreamStats.discarded++;
 landscapeJob=null
}
function stopLandscapeWorker(){
 landscapeWorker?.terminate();landscapeWorker=null;landscapeWorkerReady=false;clearLandscapeJob();desiredTiles.clear();desiredFlora.clear()
}
function startLandscapeWorker(){
 if(landscapeWorker||landscapeWorkerDisabled||typeof Worker==='undefined')return;
 try{
   const worker=new Worker('terrain-worker.js?v=131');
   landscapeWorker=worker;landscapeWorkerStart=typeof performance!=='undefined'?performance.now():0;
   const failed=()=>{
     if(landscapeWorker!==worker)return;
     terrainStreamStats.failures++;landscapeWorkerDisabled=true;stopLandscapeWorker();tileCullMemo=null
   };
   worker.onerror=failed;worker.onmessageerror=failed;
   worker.onmessage=({data})=>{
     if(landscapeWorker!==worker)return;
     if(data.ready){landscapeWorkerReady=true;tileCullMemo=null;return}
     const job=landscapeJob;
     if(!job||data.id!==job.id)return;
     if(data.error||data.key!==job.key||data.kind!==job.kind||!Array.isArray(data.meshes)){failed();return}
     job.packet=data;job.uploaded=[];job.next=0;job.part=0;job.partial=[]
   }
 }catch(e){landscapeWorkerDisabled=true;terrainStreamStats.failures++}
}
function requestLandscapeBuild(t,kind){
 if(!landscapeWorkerReady||landscapeJob)return false;
 const broken=kind==='tile'?t.breakables.flatMap((p,i)=>p.broken?[i]:[]):[];
 landscapeJob={key:t.key,kind,id:++landscapeJobId,broken,packet:null,started:typeof performance!=='undefined'?performance.now():0};
 try{landscapeWorker.postMessage({key:t.key,kind,id:landscapeJob.id,broken});terrainStreamStats.requested++;return true}
 catch(e){landscapeWorkerDisabled=true;terrainStreamStats.failures++;stopLandscapeWorker();return false}
}
function sameBrokenState(t,job){return t.breakables.every((p,i)=>!!p.broken===job.broken.includes(i))}
function advanceLandscapeUpload(){
 const job=landscapeJob;
 if(landscapeWorker&&typeof performance!=='undefined'&&(!landscapeWorkerReady&&performance.now()-landscapeWorkerStart>25000||job&&!job.packet&&performance.now()-job.started>25000)){
   terrainStreamStats.failures++;landscapeWorkerDisabled=true;stopLandscapeWorker();tileCullMemo=null;return
 }
 if(!job?.packet||gpu?.fallback)return;
 const t=worldTiles.get(job.key),base=job.kind==='tile',want=base?desiredTiles:desiredFlora;
 if(!t||!want.has(t.key)||(base?t.built:!t.built||t.nearBuilt)){
   clearLandscapeJob();tileCullMemo=null;return
 }
 const packet=job.packet,began=typeof performance!=='undefined'?performance.now():0;
 // At most two small buffers (or one part of an oversized mesh) per frame.
 // Do not expose half a tile to any scene, reflection or shadow pass.
 try{
   let units=0;
   while(job.next<packet.meshes.length&&units<2){
     const m=packet.meshes[job.next];
     if(m?.parts){
       const part=m.parts[job.part++],uploaded=gpu.upload(part);
       if(uploaded)job.partial.push(uploaded);
       units++;terrainStreamStats.uploaded++;
       if(job.part===m.parts.length){job.uploaded.push({parts:job.partial,n:job.partial.reduce((n,p)=>n+p.n,0),bytes:job.partial.reduce((n,p)=>n+(p.bytes||0),0),bounds:m.bounds||unionMeshBounds(job.partial)});job.partial=[];job.part=0;job.next++}
     }else{
       job.uploaded.push(m?gpu.upload(m):null);job.next++;if(m){units++;terrainStreamStats.uploaded++}
     }
     if(units&&typeof performance!=='undefined'&&performance.now()-began>1.25)break
   }
   if(job.next<packet.meshes.length)return;
   if(base){
     const resolve=list=>list.map(l=>({...l,owner:t.props[l.owner]}));
     [t.ground,t.geom,t.lighting,t.breakableMesh,t.breakableLighting]=job.uploaded;
     t.lights=resolve(packet.lights);t.breakLights=resolve(packet.breakLights);
     t.breakDirty=!sameBrokenState(t,job);t.built=true
   }else {
     t.shrubs=job.uploaded[0];
     t.grassChunks=packet.chunks.map((c,i)=>({...c,flora:job.uploaded[1+i*2],meadow:job.uploaded[2+i*2]}));
     t.nearBuilt=true
   }
   job.completed=true;terrainStreamStats.completed++;landscapeJob=null;tileCullMemo=null
 }catch(e){
   terrainStreamStats.failures++;landscapeWorkerDisabled=true;stopLandscapeWorker();tileCullMemo=null
 }
}
let tileCullMemo=null,landscapeBytes=0,landscapeDetailCap=22,landscapeTileCap=78;
function landscapeMeshBytes(m){return m?.bytes??(m?.parts?m.parts.reduce((n,p)=>n+landscapeMeshBytes(p),0):0)}
function measureLandscapeBytes(){
 let bytes=0;
 for(const t of worldTiles.values()){
   if(t.built){for(const m of [t.ground,t.geom,t.lighting,t.breakableMesh,t.breakableLighting])bytes+=landscapeMeshBytes(m);for(const g of t.trees)if(g.buffer)bytes+=g.data.length*4}
   if(t.nearBuilt){bytes+=landscapeMeshBytes(t.shrubs);for(const c of t.grassChunks||[])bytes+=landscapeMeshBytes(c.flora)+landscapeMeshBytes(c.meadow)}
 }
 return bytes
}
function landscapeMemoryLimit(){return (mobilePerf?[74,96,128,160]:[112,164,224,300])[profile.quality]*1024*1024}
function terrainStreamingLabel(){
 const mode=landscapeWorkerReady?'Worker':landscapeWorker?'Worker startet':'Synchron';
 return mode+(landscapeJob?' · lädt':'')+' · Gelände '+Math.round(landscapeBytes/(1024*1024))+'/'+Math.round(landscapeMemoryLimit()/(1024*1024))+' MiB · '+landscapeCullCount+' außerhalb Sichtfeld'
}
function chooseTiles(cam,hero,force=false){
 advanceLandscapeUpload();
 const x=cam.eye[0],z=cam.eye[2],dx=cam.target[0]-x,dz=cam.target[2]-z,h=hypot(dx,dz)||1,budget=effectiveBudget(),reach=budget>=3?240:budget===2?290:profile.quality===0?275:profile.quality===1?365:profile.quality===3?470:405;
 const fast=profile.fast120!==false,memo=tileCullMemo,ax=dx/h,az=dz/h,hx=hero.x,hz=hero.z;
 if(!force&&fast&&memo&&memo.q===profile.quality&&memo.budget===budget&&wall>=memo.at&&wall-memo.at<.052&&hypot(x-memo.x,z-memo.z)<4.5&&hypot(hx-memo.hx,hz-memo.hz)<4.5&&ax*memo.ax+az*memo.az>.984)return;
 tileCullMemo={x,z,hx,hz,ax,az,at:wall,q:profile.quality,budget};
 tilesOnScreen.length=0;shadowTiles.length=0;lampList.length=0;
 const nearReach=budget>=3?100:budget===2?125:profile.quality===0?105:profile.quality===1?157:profile.quality===3?227:205;
 const normalNearCap=budget>=3?7:budget===2?10:profile.quality===0?9:profile.quality===1?15:22;
 landscapeBytes=measureLandscapeBytes();
 const memoryLimit=landscapeMemoryLimit();
 if(landscapeBytes>memoryLimit){
   if(landscapeDetailCap>4)gfxNote('Speicher','Gelände über der Grenze von '+round(memoryLimit/1048576)+' MiB, Pflanzen reduziert');
   landscapeDetailCap=max(2,min(landscapeDetailCap,normalNearCap)-2);
   if(landscapeDetailCap<=4)landscapeTileCap=max(18,min(landscapeTileCap,worldTiles.size)-4)
 }else if(landscapeBytes<memoryLimit*.65){landscapeDetailCap=min(22,landscapeDetailCap+1);landscapeTileCap=min(78,landscapeTileCap+2)}
 const nearCap=min(normalNearCap,landscapeDetailCap);
 const tileCap=min(landscapeTileCap,budget>=3?29:budget===2?39:profile.quality===0?36:profile.quality===1?65:78);
 const candidates=[],warm=[],details=[];
 for(const t of worldTiles.values()){
   const a=t.x-x,b=t.z-z,d=hypot(a,b),heroDist=hypot(t.x-hx,t.z-hz),front=a*ax+b*az;
   t.d=d;t.heroDist=heroDist;
   // The car's immediate 3x3 neighbourhood is retained even if the camera turns away.
   const core=heroDist<119||d<121;
   const visible=core||d<=reach&&(d<155||front>=max(-76,.41*d-85));
   // Keep a small hysteretic band, including the cubemap neighbourhood.
   const resident=visible||heroDist<145||t.built&&d<reach+75;
   if(!resident)continue;
   const score=core?-1000+min(d,heroDist):visible?d-30:(d+180)-(t.built?30:0);
   warm.push({t,score,core,visible});
   if(visible)candidates.push(t);
   if((visible&&d<nearReach)||t.nearBuilt&&d<nearReach+46&&resident)details.push({t,score:d-(t.nearBuilt?35:0)});
 }
 warm.sort((a,b)=>a.score-b.score);details.sort((a,b)=>a.score-b.score);
 const kept=warm.slice(0,tileCap),keep=new Set(kept.map(v=>v.t.key)),nearKeep=new Set(details.filter(v=>keep.has(v.t.key)).slice(0,nearCap).map(v=>v.t.key));
 desiredTiles=keep;desiredFlora=nearKeep;
 // Release everything outside the bounded cache first, before allocating new tiles.
 for(const t of worldTiles.values()){
   if(t.built&&!keep.has(t.key))releaseTile(t);
   else if(t.nearBuilt&&!nearKeep.has(t.key))releaseFlora(t);
 }
 // A memory-pressure pass drops distant foliage before scenery. It is an
 // estimate of geometry bytes, not a claim to know driver VRAM usage.
 landscapeBytes=measureLandscapeBytes();
 if(landscapeBytes>memoryLimit){
   for(const {t} of [...kept].reverse()){
     if(landscapeBytes<=memoryLimit)break;
     if(t.heroDist<145||t.d<145||!t.built)continue;
     if(t.nearBuilt){releaseFlora(t);nearKeep.delete(t.key)}
     releaseTile(t);keep.delete(t.key);landscapeTileCap=max(18,min(landscapeTileCap,keep.size));
     landscapeBytes=measureLandscapeBytes()
   }
 }
  let quota=force?15:1,detailQuota=force?5:1;
 const async=!!landscapeWorker;
 for(const {t,core} of kept){
   if(!keep.has(t.key))continue;
   // Keep the actual driving surface available on teleport and at tile
   // boundaries; distant details can wait for the worker, never the car.
   const urgent=min(t.d,t.heroDist)<68;
   if(!t.built&&(!async?(core||quota>0):force?(core||quota>0):urgent||!landscapeWorkerReady&&quota>0)){buildTile(t);quota--}
   if(!t.built)continue;
   if(!async&&!t.nearBuilt&&nearKeep.has(t.key)&&(detailQuota>0||t.d<65)){buildFlora(t);detailQuota--}
 }
 if(async&&landscapeWorkerReady&&!landscapeJob){
   // First guarantee nearby ground, then fill high-detail vegetation.
   const base=kept.find(({t})=>keep.has(t.key)&&!t.built&&(t.heroDist<145||t.d<170));
   const detail=details.find(({t})=>t.built&&!t.nearBuilt&&nearKeep.has(t.key));
   const distant=kept.find(({t})=>keep.has(t.key)&&!t.built);
   if(base)requestLandscapeBuild(base.t,'tile');
   else if(detail)requestLandscapeBuild(detail.t,'flora');
   else if(distant)requestLandscapeBuild(distant.t,'tile')
 }
 candidates.sort((a,b)=>a.d-b.d);
 for(const t of candidates){
   if(!t.built||!keep.has(t.key))continue;
   if(min(t.d,t.heroDist??t.d)<157)shadowTiles.push(t);
   if(t.d<167)lampList.push(...t.lights,...(t.breakLights||[]).filter(l=>!l.owner?.broken));
   tilesOnScreen.push(t)
 }
}

function treeGroupBounds(group){
 if(group.bounds||!group.data.length)return group.bounds||null;
 const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity],d=group.data;
 // Enclose every tree, including the largest pine and wind sway.
 for(let i=0;i<d.length;i+=4){const x=d[i],y=d[i+1],z=d[i+2],s=d[i+3],r=s*9;
   b[0]=min(b[0],x-r);b[1]=min(b[1],y-s);b[2]=min(b[2],z-r);b[3]=max(b[3],x+r);b[4]=max(b[4],y+s*17);b[5]=max(b[5],z+r)}
 return group.bounds=b
}
// Reuse the list of tree draw groups, sorted by LOD mesh. This preserves
// the existing ANGLE instance buffers and avoids repeated mesh binds.
const treeDrawGroups=Array.from({length:TREE_KINDS*3},()=>[]);
let landscapeCullCount=0;
function drawTerrain(shadow,shadowView=null){
 const budget=effectiveBudget(),cam=gpu.cam,eye=cam?.eye||[player.x,player.y,player.z],dir=cam?norm(vsub(cam.target,eye)):[0,0,-1];
 const tall=budget>=3?47:budget===2?65:budget===1?87:profile.quality===0?73:profile.quality===1?116:profile.quality===3?194:162;
 const short=budget>=3?23:budget===2?39:budget===1?59:profile.quality===0?45:profile.quality===1?88:profile.quality===3?166:143;
 const far=shadow==='far',plants=!shadow&&typeof meadowActive==='function'&&meadowActive()?meadowRadius[gfxLevel('plantLevel')]:0;
 const planes=shadow?null:frustumPlanes(gpu.vp);
 if(!shadow){landscapeCullCount=0;for(const list of treeDrawGroups)list.length=0}
 const visible=m=>{const off=outsideFrustum(m?.bounds,planes);if(off)landscapeCullCount++;return !off};
 const drawVisible=m=>{if(m&&visible(m))gpu.draw(m)};

 // Distant casters use already-resident coarse tiles; no additional LOD
 // allocations or streaming radius changes for the optional cascade.
 for(let tile of far?worldTiles.values():shadow?shadowTiles:tilesOnScreen){
   if(!tile.built||far&&min(tile.d??999,tile.heroDist??999)>240)continue;
   // The light-space horizontal axis is level, so a conservative projected
   // tile extent (including trees and props at its edges) safely culls
   // static shadow submissions without sampling height or adding streaming.
   if(shadow&&shadowView){
     const vp=shadowView.vp,margin=(TILE*.5+22)*(abs(vp[0])+abs(vp[8]));
     if(abs(vp[0]*tile.x+vp[8]*tile.z+vp[12])>1+margin)continue
   }
   if(!shadow){
     drawVisible(tile.ground);
     if(tile.d<tall+40)drawVisible(tile.shrubs);
     // Cull grass in 48-metre blocks instead of submitting whole 96-metre tiles.
     for(const c of tile.grassChunks||[]){
       const dx=c.x-eye[0],dz=c.z-eye[2],d=hypot(dx,dz),forward=dx*dir[0]+dz*dir[2];
       if(d>tall+33||d>40&&forward<d*.20-28)continue;
       drawVisible(c.flora);
       if(d<short+29&&!(plants&&d<plants-26))drawVisible(c.meadow)
     }
   }
   if(shadow){gpu.draw(tile.geom);drawBreakables(tile)}else{drawVisible(tile.geom);drawBreakables(tile,visible)}
   const detail=budget>=3?63:budget===2?76:budget===1?94:profile.fast120!==false?(profile.quality===3?183:profile.quality===2?145:profile.quality===1?111:75):(profile.quality?148:82);
   for(let i=0;i<tile.trees.length;i++){
     let g=tile.trees[i];if(!g.data.length)continue;
     let model=crownsLow[i];
     if(!shadow){
       const limit=detail+(i%3-1)*7,near=profile.turbo120?24:budget>=2?35:budget===1?45:profile.quality===3?76:58,prev=g.lod??2;
       const d=tile.d,farLimit=limit+(prev<2?10:0);
       let lod=d<farLimit?d<near+(prev===0?8:0)?0:1:2;
       g.lod=lod;model=lod===0?crowns[i]:lod===1?pineMids[i]:crownsLow[i];
       if(outsideFrustum(treeGroupBounds(g),planes,4)){landscapeCullCount++;continue}
       treeDrawGroups[i*3+lod].push(g)
     }else gpu.draw(model,ID,g)
   }
 }
 if(!shadow)for(let i=0;i<TREE_KINDS;i++)for(let lod=0;lod<3;lod++){
   const model=lod===0?crowns[i]:lod===1?pineMids[i]:crownsLow[i];
   for(const group of treeDrawGroups[i*3+lod])gpu.draw(model,ID,group)
 }
}
// The cone is selected relative to the actual light, never the chase
// camera: even a wall just outside the player's screen can cast a shadow.
function headShadowBounds(x,z,extent,eye,dir,reach=72){
 const dx=x-eye[0],dz=z-eye[2],len=hypot(dir[0],dir[2]);
 if(hypot(max(0,abs(dx)-extent),max(0,abs(dz)-extent))>reach)return false;
 if(len<.16)return true;
 const fx=dir[0]/len,fz=dir[2]/len,bound=extent*(abs(fx)+abs(fz));
 const forward=dx*fx+dz*fz,lateral=abs(dx*fz-dz*fx);
 return forward+bound>=-.6&&forward-bound<=reach&&lateral-bound<max(1,forward+bound)*.77+2.2
}
function drawHeadlightTerrain(eye,dir){
 for(const tile of worldTiles.values()){
   if(!tile.built||!headShadowBounds(tile.x,tile.z,TILE*.5,eye,dir))continue;
   // The mixed ground batch also contains tunnel walls and bridge structures.
   // All terrain and road layers are receivers only in this depth pass.
   const loc=gpu.loc?.uHeadGroundBatch;
   if(loc!=null)gpu.gl.uniform1f(loc,1);
   try{gpu.draw(tile.ground)}finally{if(loc!=null)gpu.gl.uniform1f(loc,0)}
   gpu.draw(tile.geom);drawBreakables(tile);
   // HEADLIGHTS: no vegetation submissions at all. Trees retain their
   // ordinary sunlight/moonlight shadows in drawTerrain, not spot shadows.
   // The shared ground buffer has a second vertex+fragment plant guard.
 }
}
function streetLightPass(){
 if(daylight().day>.97)return;
 let g=gpu.gl;transparentBlend(g,'light');
 for(const t of tilesOnScreen)if(t.d<(effectiveBudget()>=2?106:172)){gpu.draw(t.lighting);if(t.breakableLighting)gpu.draw(t.breakableLighting)}
 endTransparent(g)
}
function drawReflectionWorld(hero,dir){
 // Render nearby actual buildings and landscape into each cube face.
 for(const tile of worldTiles.values()){
   const dx=tile.x-hero.x,dz=tile.z-hero.z,d=hypot(dx,dz);
   if(d>(effectiveBudget()===1?145:185))continue;
   if(abs(dir[1])<.5&&dx*dir[0]+dz*dir[2]<-74)continue;
   if(!tile.built)continue;
   gpu.draw(tile.ground);gpu.draw(tile.geom);drawBreakables(tile);
   for(let i=0;i<tile.trees.length;i++)if(tile.trees[i].data.length)gpu.draw(crownsLow[i],ID,tile.trees[i])
 }
}

function drawRoadMirrorWorld(hero,cam){
 const dx=cam.target[0]-cam.eye[0],dz=cam.target[2]-cam.eye[2],n=hypot(dx,dz)||1;
 for(const tile of tilesOnScreen){
   const x=tile.x-hero.x,z=tile.z-hero.z,d=hypot(x,z);
   if(d>(effectiveBudget()>0?155:225)||(x*dx+z*dz)/n<-85&&d>112)continue;
   gpu.draw(tile.geom);drawBreakables(tile);
   for(let i=0;i<tile.trees.length;i++)if(tile.trees[i].data.length)gpu.draw(crownsLow[i],ID,tile.trees[i])
 }
}
