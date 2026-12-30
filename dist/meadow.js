'use strict';
// Dense ground cover around the camera: flower meadow and wild growth in turn.
// Small patch meshes are instanced; positions are cached in 12 m blocks.
const MEADOW_CELL=1.5,MEADOW_SIDE=8,MEADOW_BLOCK=MEADOW_CELL*MEADOW_SIDE,MEADOW_KINDS=6,MEADOW_CACHE=520;
const meadowRadius=[0,28,42,58];
const meadowBlocks=new Map();
let meadowMeshes=null,meadowOwner=null,meadowGroups=null,meadowScratch=null,meadowDrawn=0,meadowEye=null;
// 0 = flower meadow, 1 = wild growth. Fields of 60 to 120 m with soft borders.
function meadowWild(x,z){
 const f=sin(x*.031+2.1*sin(z*.023))*cos(z*.027+1.3*sin(x*.019))+.25*sin(x*.13+z*.09);
 return smooth(-.22,.22,f)
}
// Attributes: position, (root x, side, root z), colour, (type, tip, seed).
// Type 0 blade, 1 petal, 2 broad leaf, 3 seed head.
function meadowPatch(kind,far){
 const m=new Mesh(),r=rng(7411+kind*97),area=.95;
 const push=(p,root,side,c,type,tip,seed)=>{const i=m.data.length/12;m.data.push(...p,root[0],side,root[1],...c,type,tip,seed);return i};
 const spot=()=>[(r()*2-1)*area,(r()*2-1)*area];
 const blade=(root,h,w,bend,c,type=0)=>{
   const seed=r(),a=seed*TAU,dx=cos(a)*w,dz=sin(a)*w,b=r()*TAU,bx=cos(b)*bend,bz=sin(b)*bend,[x,z]=root;
   const at=(t,s)=>push([x+bx*t*t+dx*s*(1-t*.55),h*t*(1-.12*t*bend),z+bz*t*t+dz*s*(1-t*.55)],root,s*(1-t*.55),c,type,t,seed);
   if(far){const p=at(0,-1),q=at(0,1),e=at(1,0);m.indices.push(p,q,e);return}
   const p=at(0,-1),q=at(0,1),u=at(.5,-1),v=at(.5,1),e=at(1,0);m.indices.push(p,q,v,p,v,u,u,v,e)
 };
 const flower=(root,h,size,c,petals,eye,tilt=.35)=>{
   const seed=r(),lean=(r()-.5)*.10,cx=root[0]+lean,cz=root[1]+lean*.6,o=r()*TAU;blade(root,h*.98,.008,abs(lean),[.62,.9,.55]);
   const mid=push([cx,h,cz],root,0,eye,1,1,seed),n=far?3:petals;
   for(let i=0;i<n;i++){const a=o+i*TAU/n,g=PI/n*.86,R=far?size*1.55:size,up=size*tilt;
     m.indices.push(mid,push([cx+cos(a-g)*R*.92,h+up,cz+sin(a-g)*R*.92],root,0,c,1,1,seed),push([cx+cos(a+g)*R*.92,h+up,cz+sin(a+g)*R*.92],root,0,c,1,1,seed));
     if(!far)m.indices.push(m.data.length/12-2,push([cx+cos(a)*R*1.12,h+up*1.1,cz+sin(a)*R*1.12],root,0,c,1,1,seed),m.data.length/12-2)}
 };
 const leaf=(root,len,w,rise,c)=>{
   const seed=r(),a=seed*TAU,dx=cos(a),dz=sin(a),[x,z]=root,P=(t,s)=>push([x+dx*len*t-dz*w*s,rise*sin(t*2.3)+.015,z+dz*len*t+dx*w*s],root,0,c,2,.25+.75*t,seed);
   const p=P(0,0),q=P(.45,-1),e=P(.45,1),t=P(1,0);m.indices.push(p,q,e,q,t,e)
 };
 const plume=(root,h,c)=>{blade(root,h,.007,.14,[.95,.95,.7]);const seed=r();for(let i=0;i<(far?1:3);i++){const a=seed*TAU+i*TAU/6,w=far?.020:.011,l=.11,[x,z]=root,y=h*.90;
   const p=push([x-cos(a)*w,y,z-sin(a)*w],root,0,c,3,.9,seed),q=push([x+cos(a)*w,y,z+sin(a)*w],root,0,c,3,.9,seed),t=push([x,y+l,z],root,0,c,3,1,seed),b=push([x,y-l*.6,z],root,0,c,3,.85,seed);m.indices.push(p,q,t,q,p,b)}};
 const tone=()=>[.82+r()*.36,.84+r()*.32,.75+r()*.4],many=n=>far?round(n*.34):n,wide=far?1.9:1;
 const grass=(n,lo,hi,w,bend)=>{for(let i=0;i<many(n);i++){const h=lo+(hi-lo)*r();blade(spot(),h,(w+r()*w*.6)*wide,bend*(.4+r()),tone())}};
 const white=[.98,.97,.92],gold=[1,.80,.20],pink=[.97,.56,.72],rose=[.90,.30,.46],blue=[.42,.52,.96],lilac=[.74,.58,.95],butter=[1,.88,.34];
 if(kind===0){grass(300,.13,.31,.014,.14)}
 if(kind===1){grass(230,.11,.26,.014,.13);for(let i=0;i<(far?14:26);i++)flower(spot(),.19+r()*.13,.040+r()*.014,white,7,gold,.12);for(let i=0;i<(far?5:22);i++){const p=spot();for(let j=0;j<3;j++)leaf(p,.055,.026,.045,[.55,.95,.55])}}
 if(kind===2){grass(220,.15,.34,.014,.16);const set=[pink,blue,butter,lilac,rose,pink];for(let k=0;k<6;k++){const p=spot(),c=set[k%set.length];for(let i=0;i<(far?4:7);i++)flower([p[0]+(r()-.5)*.55,p[1]+(r()-.5)*.55],.25+r()*.20,.044+r()*.022,c,5+floor(r()*2),c===butter?gold:white,.45)}}
 if(kind===3){grass(120,.16,.36,.015,.18);grass(105,.32,.72,.015,.36);for(let i=0;i<(far?6:11);i++)plume(spot(),.62+r()*.32,[.92,.82,.58])}
 if(kind===4){grass(130,.18,.46,.015,.24);for(let k=0;k<(far?4:7);k++){const p=spot(),n=far?4:8,l=.26+r()*.20;for(let i=0;i<n;i++)leaf(p,l*(.7+r()*.5),.05+r()*.035,.15+r()*.14,[.62+r()*.2,.88,.52])}for(let i=0;i<(far?2:4);i++)flower(spot(),.40+r()*.18,.045,lilac,6,butter,.7)}
 if(kind===5){grass(110,.10,.24,.014,.13);for(let i=0;i<(far?26:80);i++){const p=spot();for(let j=0;j<(far?2:3);j++)leaf(p,.075+r()*.04,.038,.05+r()*.03,[.58+r()*.2,.95,.60])}for(let i=0;i<(far?3:9);i++)flower(spot(),.12+r()*.06,.026,i%3?white:pink,6,white,.9)}
 return m
}
function meadowSetup(){
 if(meadowOwner===gpu&&meadowMeshes)return;
 meadowOwner=gpu;meadowMeshes=[];
 for(let k=0;k<MEADOW_KINDS;k++)meadowMeshes.push([meadowPatch(k,false).build(),meadowPatch(k,true).build()]);
 meadowGroups=Array.from({length:MEADOW_KINDS*2},()=>({buffer:gpu.gl.createBuffer(),data:{length:0},size:0}));
 meadowScratch=Array.from({length:MEADOW_KINDS*2},()=>new Float32Array(4096))
}
// Six bits per slope axis and six for the scale share one float exactly.
const meadowPack=(scale,gx,gz)=>clamp(round((scale-.5)*50),0,63)+64*clamp(round(gx*40+32),0,63)+4096*clamp(round(gz*40+32),0,63);
function meadowStart(ix,iz){return {ix,iz,r:rng(((ix*73856093)^(iz*19349663))>>>0),kinds:Array.from({length:MEADOW_KINDS},()=>[]),lo:Infinity,hi:-Infinity,i:0}}
// One row of eight cells; a block is spread over several pictures.
function meadowRow(b){
 const x0=b.ix*MEADOW_BLOCK,z0=b.iz*MEADOW_BLOCK,{r,kinds}=b,i=b.i++;
 for(let j=0;j<MEADOW_SIDE;j++){
   let x=x0+(i+.5)*MEADOW_CELL+(r()-.5)*.36,z=z0+(j+.5)*MEADOW_CELL+(r()-.5)*.36,small=false;const pick=r(),size=r(),gate=r();
   const free=(x,z,d)=>openLand(x,z,d)&&surface(x,z)===2&&visualPlantClear(x,z);
   if(!free(x,z,.78)){
     // Along kerbs, walls and roads a half-size patch closes the gap.
     const spot=[[0,0],[.5,.5],[-.5,-.5],[.5,-.5],[-.5,.5]].find(([a,b])=>free(x+a,z+b,.40));
     if(!spot)continue;x+=spot[0];z+=spot[1];small=true
   }
   const sand=biomeWeight(duneCoast,x,z),snow=snowAreaWeight(x,z),grove=leafGroveWeight(x,z);
   if(sand>.30&&gate<sand*1.4||snow>.35||grove>.4&&gate<grove*.55)continue;
   const y=terrainMeshHeight(x,z),gx=(terrainMeshHeight(x+.7,z)-terrainMeshHeight(x-.7,z))/1.4,gz=(terrainMeshHeight(x,z+.7)-terrainMeshHeight(x,z-.7))/1.4;
   if(abs(gx)>.75||abs(gz)>.75||y>112)continue;
   const wild=meadowWild(x,z),drift=.5+.5*sin(x*.37+1.7*sin(z*.29))*cos(z*.33),city=town(x,z);
   let k;
   if(city)k=pick<.62?0:pick<.86?1:5;
   else if(gate<wild)k=pick<.40?3:pick<.66?4:pick<.86?0:2;
   else k=drift>.62?(pick<.74?2:1):drift<.30?(pick<.55?5:0):pick<.44?0:pick<.80?1:2;
   const scale=small?.50+size*.10:(city?.68:.84)+size*.42+(k===3?.08:0);
   if(small&&k===3)k=0;
   kinds[k].push(x,y-.02,z,meadowPack(scale,gx,gz));b.lo=min(b.lo,y);b.hi=max(b.hi,y)
 }
}
function meadowFinish(b){
 const x0=b.ix*MEADOW_BLOCK,z0=b.iz*MEADOW_BLOCK;
 return {x:x0+MEADOW_BLOCK/2,z:z0+MEADOW_BLOCK/2,kinds:b.kinds.map(a=>new Float32Array(a)),bounds:[x0-.8,b.lo-.3,z0-.8,x0+MEADOW_BLOCK+.8,b.hi+1.4,z0+MEADOW_BLOCK+.8],empty:!Number.isFinite(b.lo)}
}
function meadowBuild(ix,iz){const b=meadowStart(ix,iz);while(b.i<MEADOW_SIDE)meadowRow(b);return meadowFinish(b)}
let meadowOpen=null;
function meadowReset(){meadowBlocks.clear();meadowEye=null;meadowOpen=null}
// Builds at most a few blocks per picture, nearest first.
function meadowStream(eye,radius,limitMs=.7){
 const cx=floor(eye[0]/MEADOW_BLOCK),cz=floor(eye[2]/MEADOW_BLOCK),n=Math.ceil(radius/MEADOW_BLOCK),start=clockMs();
 const jump=!meadowEye||hypot(eye[0]-meadowEye[0],eye[2]-meadowEye[2])>60;meadowEye=[eye[0],eye[1],eye[2]];
 const allowed=jump?90:limitMs;
 for(let ring=0;ring<=n;ring++)for(let i=-ring;i<=ring;i++)for(let j=-ring;j<=ring;j++){
   if(max(abs(i),abs(j))!==ring)continue;
   const ix=cx+i,iz=cz+j;
   // Corners of the square lie outside the visible circle.
   if(hypot((ix+.5)*MEADOW_BLOCK-eye[0],(iz+.5)*MEADOW_BLOCK-eye[2])>radius+18)continue;
   const key=ix+','+iz;if(meadowBlocks.has(key))continue;
   if(meadowOpen?.key!==key)meadowOpen={key,block:meadowStart(ix,iz)};
   while(meadowOpen.block.i<MEADOW_SIDE){if(clockMs()-start>allowed)return false;meadowRow(meadowOpen.block)}
   meadowBlocks.set(key,meadowFinish(meadowOpen.block));meadowOpen=null
 }
 if(meadowBlocks.size>MEADOW_CACHE)for(const [key,b] of meadowBlocks)if(hypot(b.x-eye[0],b.z-eye[2])>radius+40)meadowBlocks.delete(key);
 return true
}
// Pressed grass. A 128 m window around the camera with 25 cm cells remembers
// when and in which direction a wheel went over; the vertex shader lays the
// blades down and lets them rise again. World tiles outside the window stay in
// memory until they have recovered, so a trail is still there on the way back.
const PRESS_CELL=.25,PRESS_TILE=64,PRESS_SIDE=8,PRESS_METRES=PRESS_CELL*PRESS_TILE,PRESS_HOLD=75,PRESS_RISE=105,PRESS_LIFE=PRESS_HOLD+PRESS_RISE+25,PRESS_WRAP=3276.8,PRESS_UNIT=9,PRESS_MAX=600;
const pressTiles=new Map(),pressLast=new WeakMap();
let pressTexture=null,pressOwner=null,pressSlots=[],pressPruned=0;
const pressEmpty=new Uint8Array(PRESS_TILE*PRESS_TILE*4);
const pressReady=gl=>!!gl.getParameter&&gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)>0&&gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)>PRESS_UNIT;
function pressReset(){for(const t of pressTiles.values())t.data.fill(0),t.dirty=true;pressTiles.clear();pressSlots=pressSlots.map(()=>null)}
// One wheel from a to b: a capsule of cells, direction in two bytes, time in two.
function pressLine(ax,az,bx,bz,r,dx,dz,force=1){
 const now=round((elapsedSim%PRESS_WRAP)*20)%65536,R=clamp(round(dx*force*127+128),1,255),G=clamp(round(dz*force*127+128),1,255),lx=bx-ax,lz=bz-az,ll=lx*lx+lz*lz||1;
 const i0=floor((min(ax,bx)-r)/PRESS_CELL),i1=floor((max(ax,bx)+r)/PRESS_CELL),j0=floor((min(az,bz)-r)/PRESS_CELL),j1=floor((max(az,bz)+r)/PRESS_CELL);
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   const x=(i+.5)*PRESS_CELL,z=(j+.5)*PRESS_CELL,k=clamp(((x-ax)*lx+(z-az)*lz)/ll);
   if(hypot(x-ax-lx*k,z-az-lz*k)>r)continue;
   const tx=floor(i/PRESS_TILE),tz=floor(j/PRESS_TILE),key=tx+','+tz;let t=pressTiles.get(key);
   if(!t){if(pressTiles.size>=PRESS_MAX)pressTiles.delete(pressTiles.keys().next().value);pressTiles.set(key,t={data:new Uint8Array(PRESS_TILE*PRESS_TILE*4)})}
   const o=((j-tz*PRESS_TILE)*PRESS_TILE+i-tx*PRESS_TILE)*4,d=t.data;
   // The underbody only brushes the tips; fresh wheel marks stay as they are.
   if(force<.9&&d[o]+d[o+1]>0&&((now-d[o+2]-d[o+3]*256)&65535)<100&&hypot(d[o]-128,d[o+1]-128)>120)continue;
   d[o]=R;d[o+1]=G;d[o+2]=now&255;d[o+3]=now>>8;t.last=elapsedSim;t.dirty=true
 }
}
function pressGrass(v){
 if(!v)return;
 if(v.flip||v.air>0){pressLast.delete(v);return}
 let last=pressLast.get(v);
 if(last&&hypot(last.x-v.x,last.z-v.z)<.16)return;
 if(last&&hypot(last.x-v.x,last.z-v.z)>9)last=null;
 const shape=vehicleShape(v.id,v.tune||profile.cars[v.id]||standard(v.id)),sa=sin(v.a),ca=cos(v.a),wheels=[];
 for(let i=0;i<4;i++){
   const front=i<2,side=(i%2===0?-1:1)*(front?shape.frontHalf:shape.rearHalf),zoff=(front?-1:1)*v.spec.base*.5,x=v.x+ca*side-sa*zoff,z=v.z+sa*side+ca*zoff,w=surface(x,z)===2?[x,z]:null;
   wheels.push(w);const p=last?.wheels[i];if(!w||!p)continue;
   const l=hypot(x-p[0],z-p[1])||1;pressLine(p[0],p[1],x,z,.13*(front?shape.frontTyreScale:shape.rearTyreScale)+.19,(x-p[0])/l,(z-p[1])/l)
 }
 if(last&&wheels[2]&&wheels[3]){const l=hypot(v.x-last.x,v.z-last.z)||1;pressLine(last.x,last.z,v.x,v.z,max(.2,shape.rearHalf-.30),(v.x-last.x)/l,(v.z-last.z)/l,.52)}
 pressLast.set(v,{x:v.x,z:v.z,wheels})
}
// Keeps the window centred; only changed tiles are uploaded.
function pressUpload(eye){
 const g=gpu.gl;if(!gpu.grassPress)return false;
 if(!pressTiles.size&&!pressTexture)return false;
 g.activeTexture(g.TEXTURE0+PRESS_UNIT);
 if(pressOwner!==gpu||!pressTexture){
   pressOwner=gpu;pressTexture=g.createTexture();g.bindTexture(g.TEXTURE_2D,pressTexture);const n=PRESS_TILE*PRESS_SIDE;
   g.texImage2D(g.TEXTURE_2D,0,g.RGBA,n,n,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(n*n*4));
   for(const k of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,k,g.NEAREST);
   for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.REPEAT);
   pressSlots=new Array(PRESS_SIDE*PRESS_SIDE).fill(null)
 }else g.bindTexture(g.TEXTURE_2D,pressTexture);
 if(elapsedSim-pressPruned>4||elapsedSim<pressPruned){pressPruned=elapsedSim;for(const [key,t] of pressTiles)if(elapsedSim-t.last>PRESS_LIFE)pressTiles.delete(key)}
 g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 const x0=round(eye[0]/PRESS_METRES)-PRESS_SIDE/2,z0=round(eye[2]/PRESS_METRES)-PRESS_SIDE/2;
 for(let j=0;j<PRESS_SIDE;j++)for(let i=0;i<PRESS_SIDE;i++){
   const tx=x0+i,tz=z0+j,u=((tx%PRESS_SIDE)+PRESS_SIDE)%PRESS_SIDE,v=((tz%PRESS_SIDE)+PRESS_SIDE)%PRESS_SIDE,s=v*PRESS_SIDE+u,t=pressTiles.get(tx+','+tz)||null;
   if(pressSlots[s]===t&&!t?.dirty)continue;
   g.texSubImage2D(g.TEXTURE_2D,0,u*PRESS_TILE,v*PRESS_TILE,PRESS_TILE,PRESS_TILE,g.RGBA,g.UNSIGNED_BYTE,t?t.data:pressEmpty);
   pressSlots[s]=t;if(t)t.dirty=false
 }
 g.activeTexture(g.TEXTURE0);return true
}
function meadowActive(){return !!(gpu&&!gpu.fallback&&gpu.programs?.meadow&&gpu.inst&&gfxLevel('plantLevel')>0)}
function drawMeadow(){
 meadowDrawn=0;if(!meadowActive()||!gpu.cam||!gpu.sceneUniforms)return;
 const level=gfxLevel('plantLevel'),radius=meadowRadius[level],eye=gpu.cam.eye,g=gpu.gl;
 if((weatherState.snow||0)>.9&&weights()[3]>.9)return;
 meadowSetup();meadowStream(eye,radius);
 const planes=frustumPlanes(gpu.vp),near=[0,10,15,20][level],counts=new Array(MEADOW_KINDS*2).fill(0);
 for(const b of meadowBlocks.values()){
   if(b.empty)continue;const d=hypot(b.x-eye[0],b.z-eye[2]);
   if(d>radius+9||outsideFrustum(b.bounds,planes,.4))continue;
   const lod=d<near+6?0:1;
   for(let k=0;k<MEADOW_KINDS;k++){const src=b.kinds[k];if(!src.length)continue;
     const s=k*2+lod;let dst=meadowScratch[s];
     if(counts[s]+src.length>dst.length){const grown=new Float32Array(max(dst.length*2,counts[s]+src.length));grown.set(dst);dst=meadowScratch[s]=grown}
     dst.set(src,counts[s]);counts[s]+=src.length}
 }
 if(!counts.some(Boolean))return;
 // Blades overlap many times: they take the small shadow filter.
 gpu.use('meadow',{...gpu.sceneUniforms,uMeadow:[radius,near,.55+.75*(weatherState.wind||0),0]});
 for(let s=0;s<counts.length;s++){
   if(!counts[s])continue;const q=meadowGroups[s];q.data.length=counts[s];
   g.bindBuffer(g.ARRAY_BUFFER,q.buffer);
   if(q.size<counts[s]){q.size=meadowScratch[s].length;g.bufferData(g.ARRAY_BUFFER,q.size*4,g.DYNAMIC_DRAW)}
   g.bufferSubData(g.ARRAY_BUFFER,0,meadowScratch[s].subarray(0,counts[s]));
   gpu.draw(meadowMeshes[s>>1][s&1],ID,q);meadowDrawn+=counts[s]/4
 }
 gpu.use('solid',gpu.sceneUniforms)
}
const meadowVertex=`
precision highp float;
attribute vec3 aPos,aNorm,aColor,aMat;
attribute vec4 aInstance;
uniform mat4 uModel,uVP,uLight;
uniform vec3 uEye,uCar;
uniform float uTime;
uniform vec4 uMeadow,uState;
#ifdef GRASS_PRESS
uniform sampler2D uPress;uniform float uPressTime;
#endif
varying highp vec3 vWorld,vMaterial,vLight;
varying mediump vec3 vCol;
varying highp vec3 vNormal,vPanel,vPanelNormal;
void main(){
 float w=aInstance.w,scale=.5+mod(w,64.)*.02,gx=(mod(floor(w/64.),64.)-32.)*.025,gz=(floor(w/4096.)-32.)*.025;
 float hash=fract(sin(dot(aInstance.xz,vec2(12.9898,78.233)))*43758.5453),a=hash*6.2831853,c=cos(a),s=sin(a);
 float part=step(.63,scale);scale*=mix(1.45,1.,part);
 vec2 root=mix(.46,1.,part)*vec2(aNorm.x*c-aNorm.z*s,aNorm.x*s+aNorm.z*c),local=vec2(aPos.x*c-aPos.z*s,aPos.x*s+aPos.z*c);
 local=root+(local-vec2(aNorm.x*c-aNorm.z*s,aNorm.x*s+aNorm.z*c));
 vec2 at=aInstance.xz+root;float d=distance(at,uEye.xz),far=smoothstep(uMeadow.x*.62,uMeadow.x,d+hash*5.);
 // Blades thin out one by one; the survivors become wider.
 float keep=step(far,fract(aMat.z*7.31+hash));
 float grow=(1.-far*.45)*keep*scale*(1.-.74*uState.w*step(.12,1.-fract(aMat.z*3.7)));
 float tip=aMat.y;
 vec2 bend=(local-root)*grow;
 float sa=aMat.z*6.2831853+a;
 bend+=vec2(cos(sa),sin(sa))*aNorm.y*(.0009*d+.006*far)*(1.-tip);
 float y=aPos.y*grow;
 // Slow gusts travel over the field, light flutter follows the seed.
 float gust=.5+.5*sin(at.x*.21+at.y*.13-uTime*1.35+1.4*sin(at.y*.17+uTime*.31)),flutter=sin(uTime*(3.1+aMat.z*2.3)+aMat.z*40.+at.x);
 float sway=tip*tip*uMeadow.z*(.045+.19*gust+.028*flutter);
 bend+=vec2(.82,.57)*sway*y*1.5;y*=1.-sway*sway*.4;
 // Tyres and bodywork press the plants down.
 float pressedDown=0.;vec3 tone=vec3(1.);
 vec2 car=at-uCar.xz;float press=(1.-smoothstep(1.05,1.95,length(car)))*step(abs(uCar.y-aInstance.y),1.8);
 y*=1.-.82*press;bend+=normalize(car+vec2(.001))*press*.16*tip;
#ifdef GRASS_PRESS
 if(uPressTime>.5&&d<55.){
   // Every blade keeps its own pace, so a trail closes unevenly.
   vec4 t=texture2D(uPress,(at+(vec2(fract(aMat.z*17.3),fract(aMat.z*31.7))-.5)*.14)/128.);
   if(t.r+t.g>0.){
     float age=mod(uPressTime-1.-floor(t.b*255.+.5)*.05-floor(t.a*255.+.5)*12.8+3276.8,3276.8);
     float lay=(1.-smoothstep(75.,180.,age+(fract(aMat.z*9.7+hash)-.5)*45.))*(.86+.14*fract(aMat.z*5.3));
     vec2 way=(t.rg*255.-128.)/127.;
     lay*=min(1.,length(way));way=normalize(way+vec2(-way.y,way.x)*(fract(aMat.z*23.1)-.5)*.9+vec2(.0001));
     bend=mix(bend,bend*.6+way*y*.92,lay);y=mix(y,.018+y*.07,lay);pressedDown=lay;tone=mix(vec3(1.),vec3(.52,.50,.34),lay);
   }
 }
#endif
 vec3 p=vec3(at.x+bend.x,aInstance.y+gx*root.x+gz*root.y+y,at.y+bend.y);
 vCol=aColor*tone;vMaterial=vec3(aMat.x,tip*(1.-.55*pressedDown),fract(aMat.z*13.7+hash));vWorld=p;
 vNormal=normalize(vec3(-gx+bend.x*1.6,1.,-gz+bend.y*1.6));vPanel=vec3(at,y);vPanelNormal=vNormal;
 vLight=(uLight*vec4(p,1.)).xyz*.5+.5;
 gl_Position=keep*(1.-press*.0)>.0?uVP*uModel*vec4(p,1.):vec4(2.,2.,2.,1.);
}`;
// Shares every light function with the world shader, but skips its materials.
const meadowFragment=()=>worldFragment.slice(0,worldFragment.indexOf('void main(){'))+`
void main(){
 float type=vMaterial.x,tip=vMaterial.y,seed=vMaterial.z;
 vec3 p=vWorld,V=normalize(uEye-p),N=normalize(vNormal);vec2 g=vPanel.xy;float dist=length(uEye-p);
 float day=uState.x,dusk=uState.y,night=uState.z,winter=uState.w;
 float field=noise(g*.045),clump=noise(g*.37),fine=noise(g*1.9);
 vec3 root=uGrass*vec3(.55,.70,.46),lush=uGrass*mix(vec3(.80,1.00,.64),vec3(1.10,1.14,.74),clump);
 lush=mix(lush,uGrass*vec3(1.30,1.14,.76),smoothstep(.56,.84,field)*.55);
 lush=mix(lush,uGrass*vec3(.60,.92,.74),smoothstep(.50,.18,field)*.50);
 vec3 blade=mix(root,lush*(.84+.30*seed),smoothstep(0.,.85,tip))*mix(vec3(1.),vCol,.50)+vec3(.050,.046,.030)*tip*tip;
 vec3 base=blade;
 if(type>.5&&type<1.5){
   if(winter>.5)discard;
   base=vCol*(.88+.16*seed);base=mix(base,base*vec3(1.05,.72,.38),uSeasons.z*.62);
 }else if(type>1.5&&type<2.5)base=mix(root,lush*vec3(.76,1.,.80),.30+.70*tip)*(.85+.3*seed);
 else if(type>2.5)base=mix(vCol*.86,uGrass*1.35,.28)*(.86+.28*seed);
 base=mix(base,vec3(.84,.89,.94),winter*(.35+.50*tip));
 float ao=mix(.60,1.,smoothstep(0.,.70,tip))*(.90+.10*fine);
 float sh=mix(shadow(vec3(0.,1.,0.)),1.,night*.61);
 vec3 skylight=uFillLight,ambient=mix(skylight*(uGrass*.78+.28)*.72,skylight,.5+.5*N.y)+vec3(.075*(.10+.90*day)),light=uKeyLight;
 if(uBudget<2.&&day>.15){
   vec2 cloudUV=(g+uSun.xz*115./max(.21,uSun.y))*.023+vec2(uTime*.0068,-uTime*.0031);
   float cover=noise(cloudUV)*.65+noise(cloudUV*.51+17.)*.35;
   light*=1.-smoothstep(.58-uAtmosphere.x*.24,.82-uAtmosphere.x*.25,cover)*(.16+.24*uAtmosphere.x)*day;
 }
 ambient*=1.-.27*uWeather.y;light*=1.-.22*uWeather.y;
 float direct=max(0.,dot(N,uSun))*.78+.16;
 vec3 color=base*ao*(ambient*(.74+.26*sh)+light*direct*sh);
 // Sun behind the blades lets the tips glow.
 float towards=sat(dot(-V,uSun));color+=base*vec3(1.10,1.08,.62)*light*sh*tip*(.07+.62*towards*towards*towards)*(1.-night)*(type>.5&&type<1.5?.55:1.);
 color+=base*uWeather.z*.48;
 float dark=sat(max(night+.38*dusk,uWeather.w));
 vec2 toCar=p.xz-uCar.xz;float along=dot(toCar,uSpot.xy),side=abs(dot(toCar,vec2(-uSpot.y,uSpot.x)));
 if(dark>.03&&along>0.&&along<68.&&side<23.)color+=uHeroLamp*vec3(.83,.94,1.)*.70*(headBeam(uHeadA,p,0.)+headBeam(uHeadB,p,1.))*dark*(.10+base*.95)*ao*.85;
 float under=(1.-smoothstep(.5,2.35,side))*(1.-smoothstep(1.6,3.85,abs(along)))*(1.-smoothstep(.35,1.45,abs(p.y-uCar.y)));
 color+=uGlow*under*(.055+.43*dark);
 if(dark>.025&&dist<70.){color+=(pointLight(uLampA,uLampColorA,p,N,V,base,0.)+pointLight(uLampB,uLampColorB,p,N,V,base,0.)+pointLight(uLampC,uLampColorC,p,N,V,base,0.))*dark*ao;
   color+=npcDualLights(uNpcA,uNpcDirA,uNpcRearA,uNpcSpreadA,uNpcRearDirA,p,N,V,base,0.)+policeBounce(p,N,V,base,0.);}
 color=max(vec3(0.),color);color=color*(1.06+.18*color)/(1.+.37*color);color=highlightRollOff(color);
 float nearGround=exp(-max(0.,p.y-uCar.y-2.)*.075),density=.00000110+night*.0000016+uMood.x*.0000019+pow(uWeather.y,1.55)*.000026;
 float fog=1.-exp(-dist*dist*density-dist*(.00025+nearGround*(.00050+uMood.x*.00060+night*.00045+pow(uWeather.y,1.4)*.0090)));
 vec3 hz=mix(uMist,uSky,clamp(-V.y*1.5,0.,.58));
 gl_FragColor=vec4(mix(color,hz,fog)+ditherNoise(gl_FragCoord.xy)/255.,1.);
}`;
