'use strict';
const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const vdot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(a)=>{const l=hypot(...a)||1;return a.map(v=>v/l)};
const up=[0,1,0],colorCache={};
function rgb(h){
 if(typeof h!=='string')return h;
 if(!colorCache[h]){let i=parseInt(h.replace('#',''),16);colorCache[h]=[(i>>16)/255,(i>>8&255)/255,(i&255)/255]}
 return colorCache[h]
}
function tone(c,k){return rgb(c).map(v=>v*k)}
const colorMix=(c,d,k)=>rgb(c).map((v,i)=>mix(v,rgb(d)[i],k));
// A continuous 24-hour cinematography palette. Values are authored in the
// renderer's working colour space. Nighttime ground illumination stays low;
// the richer blue sky / horizon does not brighten the road artificially.
const atmosphereKeys=[
 // hour, zenith, horizon, skylight, sun/moon key, golden glow
 [0,'07101f','111e32',[.027,.040,.066],[.018,.025,.047],0],
 [4,'0b172c','263650',[.034,.052,.089],[.023,.031,.054],0],
 [5.1,'253f70','756c8d',[.075,.105,.172],[.087,.073,.103],.10],
 [6.3,'608fc4','f2bba0',[.28,.35,.46],[.78,.52,.34],.86],
 [8,'478bc2','c6dce6',[.45,.53,.63],[.99,.89,.78],.27],
 [11,'377cb8','c3dce8',[.49,.57,.67],[1.02,.99,.94],.035],
 [14,'4887bb','c9dce4',[.49,.56,.64],[1.02,.96,.88],.08],
 [16.8,'668cbb','f6c9a6',[.43,.48,.57],[1.08,.77,.50],.92],
 [18.2,'6b659e','ec9e91',[.22,.26,.39],[.77,.37,.25],1],
 [19.25,'304a83','827ba5',[.10,.139,.234],[.09,.11,.19],.22],
 [20.4,'132743','324866',[.045,.066,.116],[.026,.043,.078],.025],
 [22,'07101f','111e32',[.027,.040,.066],[.018,.025,.047],0],
 [24,'07101f','111e32',[.027,.040,.066],[.018,.025,.047],0]
];
const sunsetLooks=[
 {sky:'668cbb',mist:'f7bd95',fill:[.43,.40,.43],key:[1.08,.72,.46],cloud:[1,.70,.50]},
 {sky:'8d719e',mist:'f0a7ab',fill:[.41,.32,.43],key:[1.05,.53,.48],cloud:[1,.50,.61]},
 {sky:'716eb0',mist:'ddb1d5',fill:[.35,.33,.49],key:[.98,.60,.72],cloud:[.91,.58,1]},
 {sky:'699fb6',mist:'ffdb98',fill:[.44,.47,.47],key:[1.10,.83,.53],cloud:[1,.84,.45]}
];
// Low mist gathers around dawn, late evening and after rain; wind clears it.
function groundMistLevel(weather){
 const h=wrap(weather.hour,24),dawn=smooth(3.6,5.4,h)*(1-smooth(7.4,9.3,h)),evening=smooth(17.6,19.4,h)*(1-smooth(22.6,24,h)*.45)*.88,night=h<4.5?.48:0;
 const damp=clamp((weather.wet||0)*(1-(weather.rain||0)))*.35;
 return clamp(max(dawn,evening,night)+damp)*(1-.7*clamp(weather.wind||0))*(1-.8*clamp(weather.rain||0))*(1-clamp(weather.storm||0))
}
function atmosphereLook(hour,weather={},seasons=[1,0,0,0],studio=false){
 const h=studio?13:wrap(hour,24);
 let a=atmosphereKeys[0],b=atmosphereKeys[1];
 for(let i=1;i<atmosphereKeys.length;i++){b=atmosphereKeys[i];a=atmosphereKeys[i-1];if(h<=b[0])break}
 const t=smooth(0,1,(h-a[0])/(b[0]-a[0]));
 let sky=colorMix(a[1],b[1],t),mist=colorMix(a[2],b[2],t),fill=colorMix(a[3],b[3],t),key=colorMix(a[4],b[4],t),warm=mix(a[5],b[5],t);
 // Sunset palettes are chosen per game day, and blended only in the late
 // afternoon. The sky, haze, reflected colour and key light stay coherent.
 const style=clamp(weather.sunsetStyle??0,0,3),si=floor(style),st=style-si,
 A=sunsetLooks[si],B=sunsetLooks[min(3,si+1)],sunset=studio?0:smooth(15.4,17.05,h)*(1-smooth(18.7,20.2,h));
 const tint=colorMix(A.cloud,B.cloud,st);
 if(sunset>0){
   sky=colorMix(sky,colorMix(A.sky,B.sky,st),sunset*.65);
   mist=colorMix(mist,colorMix(A.mist,B.mist,st),sunset*.68);
   fill=colorMix(fill,colorMix(A.fill,B.fill,st),sunset*.32);
   key=colorMix(key,colorMix(A.key,B.key,st),sunset*.46)
 }
 const daylight=smooth(-.20,.42,sin((h-6)*PI/12));
 const rain=studio?0:clamp(weather.rain||0),cloud=studio?.12:clamp(weather.cloud??.18),fog=studio?0:clamp(weather.fog||0);
 const storm=studio?0:clamp(max(weather.storm||0,weather.extreme||0)),snow=studio?0:clamp(max(weather.snow||0,seasons[3]||0));
 const overcast=clamp(smooth(.28,.94,cloud)*.71+rain*.23+storm*.22);
 const coldCloud=colorMix([.050,.075,.125],[.51,.63,.73],daylight);
 const stormCloud=colorMix([.028,.047,.081],[.29,.39,.50],daylight);
 const cloudTint=colorMix(coldCloud,stormCloud,storm*.76+rain*.12);
 sky=colorMix(sky,cloudTint,overcast*.71);
 mist=colorMix(mist,colorMix([.075,.11,.18],[.69,.78,.82],daylight),clamp(fog*.66+overcast*.36));
 mist=colorMix(mist,cloudTint,storm*.21);
 // Diffuse cloud light fills shadow detail while retaining real dark nights.
 fill=colorMix(fill,colorMix([.027,.040,.066],[.57,.64,.70],daylight),overcast*.47);
 key=key.map((v,i)=>v*(1-overcast*.64)*(1-fog*.26)*(1-storm*.16));
 const seasonTint=[1+.035*(seasons[2]||0)-.025*snow,1+.018*snow,1+.04*snow];
 fill=fill.map((v,i)=>v*seasonTint[i]);
 warm*=1-overcast*.68;
 const visibility=clamp(1-overcast*.82-fog*.30);
 const solar=sin((h-6)*PI/12);
 const rainbow=studio?0:smooth(.045,.18,rain)*(1-smooth(.48,.80,rain))*(1-smooth(.40,.76,cloud))*(1-fog*.90)*(1-storm)*(1-clamp(weather.snow||0))*smooth(.0,.28,solar);
 return {sky,mist,fill,key,mood:[warm,visibility,rainbow,overcast],sunsetTint:[...tint,sunset*(1-overcast*.65)]}
}
function matrix(x=0,y=0,z=0,a=0,s=1){
 const c=cos(a)*s,d=sin(a)*s;
 return new Float32Array([c,0,d,0,0,s,0,0,-d,0,c,0,x,y,z,1]);
}
const ID=matrix(), Xrot=a=>new Float32Array([1,0,0,0,0,cos(a),sin(a),0,0,-sin(a),cos(a),0,0,0,0,1]);
const Zrot=a=>new Float32Array([cos(a),sin(a),0,0,-sin(a),cos(a),0,0,0,0,1,0,0,0,0,1]);
function look(eye,target,vertical=up){
 const z=norm(vsub(eye,target)),x=norm(cross(vertical,z)),y=cross(z,x);
 return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-vdot(x,eye),-vdot(y,eye),-vdot(z,eye),1])
}
function mul(a,b){let o=new Float32Array(16);for(let j=0;j<4;j++)for(let i=0;i<4;i++)o[4*j+i]=a[i]*b[4*j]+a[4+i]*b[4*j+1]+a[8+i]*b[4*j+2]+a[12+i]*b[4*j+3];return o}
function perspective(f,ratio,near=.19,far=750){
 let q=1/Math.tan(f/2);
 return new Float32Array([q/ratio,0,0,0,0,q,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);
}
function project(m,p){
 let x=p[0],y=p[1],z=p[2],d=m[3]*x+m[7]*y+m[11]*z+m[15];
 if(d<.2)return null;
 return [((m[0]*x+m[4]*y+m[8]*z+m[12])/d+1)*.5,(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*.5,d]
}
function transform(m,[x,y,z]){
 return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]
}
// Conservative world-space AABBs. Test the support vertex of each
// clip plane, with padding for shader wind and terrain displacement.
function meshBounds(data){
 if(!data?.length)return null;
 let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
 for(let i=0;i<data.length;i+=12){const x=data[i],y=data[i+1],z=data[i+2],snow=floor(data[i+9]/256)*.01;x0=min(x0,x);y0=min(y0,y);z0=min(z0,z);x1=max(x1,x);y1=max(y1,y+snow);z1=max(z1,z)}
 return [x0,y0,z0,x1,y1,z1]
}
function unionMeshBounds(parts){
 let b=null;for(const m of parts){if(!m?.bounds)return null;if(!b)b=[...m.bounds];else for(let i=0;i<3;i++){b[i]=min(b[i],m.bounds[i]);b[i+3]=max(b[i+3],m.bounds[i+3])}}return b
}
function frustumPlanes(vp){
 if(!vp||vp.length!==16)return null;
 const planes=[];
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
   const a=vp[3]+sign*vp[axis],b=vp[7]+sign*vp[axis+4],c=vp[11]+sign*vp[axis+8],d=vp[15]+sign*vp[axis+12];
   const scale=hypot(a,b,c)||1;planes.push([a/scale,b/scale,c/scale,d/scale])
 }
 return planes
}
function outsideFrustum(bounds,planes,padding=2.5){
 if(!bounds||!planes)return false;
 for(const [a,b,c,d] of planes){
   if(a*bounds[a>=0?3:0]+b*bounds[b>=0?4:1]+c*bounds[c>=0?5:2]+d < -padding)return true
 }
 return false
}
// RGB uses normal source-over coverage; alpha is the inverse reflectivity mask.
// A smoke pixel can only attenuate an existing reflection, never create one.
// Additive lamps/boost preserve the mask exactly.
function transparentBlend(g,mode='coverage'){
 g.enable(g.BLEND);
 const src=mode==='light'?g.ONE:g.SRC_ALPHA,dst=mode==='coverage'?g.ONE_MINUS_SRC_ALPHA:g.ONE;
 if(g.blendFuncSeparate)g.blendFuncSeparate(src,dst,mode==='coverage'?g.ONE:g.ZERO,mode==='coverage'?g.ONE_MINUS_SRC_ALPHA:g.ONE);
 else g.blendFunc(src,dst);
 g.depthMask(false)
}
function endTransparent(g){g.depthMask(true);g.disable(g.BLEND)}
// Set while a car is built: keeps its source meshes for the distance versions.
let meshTap=null;
class Mesh {
 constructor(){this.data=[];this.indices=[];this.frame=null}
 vertex(p,n,c,k,u=0,v=0) {
   if(this.frame){
     const a=this.frame;p=transform(a,p);
     const [x,y,z]=n;n=[a[0]*x+a[4]*y+a[8]*z,a[1]*x+a[5]*y+a[9]*z,a[2]*x+a[6]*y+a[10]*z]
   }
   this.data.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],k,u,v)
 }
 tri(a,b,c,col,k=0,ns=null) {
   let f=rgb(col),n=ns?null:norm(cross(vsub(b,a),vsub(c,a))),i=this.data.length/12;
   this.vertex(a,ns?ns[0]:n,f,k);this.vertex(b,ns?ns[1]:n,f,k,1);this.vertex(c,ns?ns[2]:n,f,k,0,1);this.indices.push(i,i+1,i+2)
 }
 quad(a,b,c,d,col,k=0,uv=null,ns=null){
   let f=rgb(col),n=ns?null:norm(cross(vsub(b,a),vsub(c,a))),i=this.data.length/12;
   this.vertex(a,ns?ns[0]:n,f,k,uv?uv[0]:0,uv?uv[1]:0);this.vertex(b,ns?ns[1]:n,f,k,uv?uv[2]:1,uv?uv[3]:0);
   this.vertex(c,ns?ns[2]:n,f,k,uv?uv[4]:1,uv?uv[5]:1);this.vertex(d,ns?ns[3]:n,f,k,uv?uv[6]:0,uv?uv[7]:1);
   this.indices.push(i,i+1,i+2,i,i+2,i+3)
 }
 box(x,y,z,w,h,l,col,k=0){
   let a=x-w*.5,b=x+w*.5,c=y,d=y+h,e=z-l*.5,f=z+l*.5;
   let p=[[a,c,e],[b,c,e],[b,c,f],[a,c,f],[a,d,e],[b,d,e],[b,d,f],[a,d,f]];
   for(let [i,j,r,t] of [[0,1,2,3],[7,6,5,4],[3,7,4,0],[1,5,6,2],[0,4,5,1],[2,6,7,3]])
     this.quad(p[i],p[j],p[r],p[t],col,k)
 }
 tube(a,b,ra,rb,col,k=0,n=8,caps=true){
   const edge=norm(vsub(b,a)),u=norm(cross(edge,abs(edge[1])>.9?[1,0,0]:up)),v=cross(edge,u);
   let dir=i=>[0,1,2].map(j=>u[j]*cos(TAU*i/n)+v[j]*sin(TAU*i/n)),pt=(p,r,h)=>p.map((val,j)=>val+h[j]*r);
   let h=dir(0),p=pt(a,ra,h),q=pt(b,rb,h);
   for(let i=1;i<=n;i++){
     let t=dir(i),pp=pt(a,ra,t),qq=pt(b,rb,t);
     this.quad(p,pp,qq,q,col,k,null,n>=8?[h,t,t,h]:null);
     if(caps){this.tri(b,q,qq,col,k);this.tri(a,pp,p,col,k)}
     h=t;p=pp;q=qq;
   }
 }
 ellipsoid(x,y,z,w,h,d,c,k=0,n=10,rows=6){
   let pts=[],base=this.data.length/12;const f=rgb(c);
   for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
     let u=i*TAU/n,v=j*PI/rows,l=sin(v)*cos(u),m=cos(v),o=sin(v)*sin(u);
     this.vertex([x+w*l,y+h*m,z+d*o],norm([l/w,m/h,o/d]),f,k,i/n,j/rows);
     if(j){let a=base+(j-1)*n+i,b=base+(j-1)*n+(i+1)%n;this.indices.push(a,b,b+n,a,b+n,a+n)}
   }
 }
 build(){const out=gpu.upload(this);if(out&&meshTap)meshTap.set(out,this);return out}
}
// Retained CPU-side typed storage. Resetting only the logical length keeps
// the backing arrays alive; capacity grows geometrically on rare peaks.
class StreamingVector {
 constructor(Type,capacity){this.Type=Type;this.array=new Type(capacity);this.length=0}
 push(){
   const end=this.length+arguments.length;
   // Preserve indices if an unusually large producer reaches the chunking path.
   if(this.Type===Uint16Array){for(let i=0;i<arguments.length;i++)if(arguments[i]>65535){const next=new Uint32Array(this.array.length);next.set(this.array);this.array=next;this.Type=Uint32Array;break}}
   if(end>this.array.length){
     let capacity=this.array.length;while(capacity<end)capacity*=2;
     const next=new this.Type(capacity);next.set(this.array);this.array=next
   }
   for(let i=0;i<arguments.length;i++)this.array[this.length++]=arguments[i];
 }
 view(){return this.array.subarray(0,this.length)}
 [Symbol.iterator](){return this.view()[Symbol.iterator]()}
 every(fn){return this.view().every(fn)}
}
class StreamingMesh extends Mesh {
 constructor(){super();this.data=new StreamingVector(Float32Array,1536);this.indices=new StreamingVector(Uint16Array,192)}
 reset(){this.data.length=this.indices.length=0;this.frame=null;return this}
}
// Indexed surface of revolution: normals follow the actual radial/axial
// slope (including the shoulder and near-vertical sidewall), not a cylinder.
function radialProfile(m,profile,side,col,mat,segments=40,origin=[0,0,0]){
 const start=m.data.length/12,c=rgb(col);
 for(let j=0;j<profile.length;j++){
   const [x,r]=profile[j],a=profile[max(0,j-1)],b=profile[min(profile.length-1,j+1)],dx=b[0]-a[0],dr=b[1]-a[1];
   for(let i=0;i<segments;i++){
     const t=TAU*i/segments,ny=cos(t),nz=sin(t);
     m.vertex([origin[0]+side*x,origin[1]+r*ny,origin[2]+r*nz],norm([-side*dr,dx*ny,dx*nz]),c,mat,i/segments,j/max(1,profile.length-1));
     if(j){const A=start+(j-1)*segments+i,B=start+(j-1)*segments+(i+1)%segments,C=B+segments,D=A+segments;
       if(side>0)m.indices.push(A,B,C,A,C,D);else m.indices.push(A,C,B,A,D,C)}
   }
 }
}
// Chamfered body volume (x/z corners and top/bottom bevel); works with
// the existing base-height convention of Mesh.box.
function coachBox(m,x,y,z,w,h,l,r,c,mat=0){
 const R=min(r,w*.22,l*.22,h*.35),contour=[[-1,-1],[1,-1],[1,1],[-1,1]];
 const ring=(yy,offset)=>{
   const a=w*.5-offset,b=l*.5-offset,q=max(R-offset*.4,.006),arr=[];
   for(const [sx,sz] of contour){
     const a0=sx<0?(sz<0?PI:PI*.5):(sz>0?0:-PI*.5);
     for(let j=0;j<=2;j++){const t=a0+PI*.5*j/2;arr.push([x+sx*(a-q)+q*cos(t),yy,z+sz*(b-q)+q*sin(t)])}
   }return arr;
 };
 const rings=[ring(y,R*.52),ring(y+R*.52,0),ring(y+h-R*.60,0),ring(y+h,R*.60)];
 for(let j=1;j<rings.length;j++)for(let i=0;i<rings[j].length;i++){
   const k=(i+1)%rings[j].length,a=rings[j-1][i],b=rings[j-1][k],d=rings[j][i],e=rings[j][k];
   const N=(idx,ring)=>{const t=PI+floor(idx/3)*PI*.5+(idx%3)*PI*.25;return norm([cos(t),ring===0?-.85:ring===3?.85:0,sin(t)])};
   m.quad(d,e,b,a,c,mat,null,[N(i,j),N(k,j),N(k,j-1),N(i,j-1)]);
 }
 for(let j of [0,3])for(let i=0;i<rings[j].length;i++){
   const n=[0,j===0?-1:1,0];m.tri(rings[j][i],rings[j][(i+1)%rings[j].length],[x,j===0?y:y+h,z],c,mat,[n,n,n])
 }
}
const worldVertex=`
precision highp float;
attribute vec3 aPos,aNorm,aColor,aMat;
attribute vec4 aInstance;
uniform mat4 uModel,uVP,uLight;
uniform float uTime,uDamage;
uniform highp vec4 uDamageZones,uState;
uniform highp float uDepthLinear,uHeadGroundBatch;
#ifdef GRASS_PRESS
uniform sampler2D uPress;uniform highp float uPressTime;uniform highp vec3 uEye;
#endif
varying highp vec3 vWorld,vMaterial,vLight;
varying mediump vec3 vCol;
varying highp vec3 vNormal,vPanel,vPanelNormal;
void main(){
 vPanel=aPos;vPanelNormal=aNorm;
 vec3 p=aPos*aInstance.w+aInstance.xyz;
 vec3 n=aNorm;
 // Reserve bit 7 of the material ID for a light-receiving, non-casting surface.
 float rawMat=mod(aMat.x,256.),snowDepth=floor(aMat.x/256.)*.01;
 float k=mod(rawMat,128.),treeTone=1.;
 // Same face, different height: seasonal snow never competes in depth.
 p.y+=snowDepth*uState.w;
 if(abs(k-36.)<.1||abs(k-37.)<.1||abs(k-18.)<.1||abs(k-44.)<.1||abs(k-68.)<.1){
   // A shared variant mesh is rotated and tinted differently for each tree.
   float hash=fract(aInstance.x*.139+aInstance.z*.173+fract(aInstance.x*.812)*.53);
   float a=hash*6.2831853,c=cos(a),s=sin(a);
   vec2 local=vec2(aPos.x*c-aPos.z*s,aPos.x*s+aPos.z*c);
   p.xz=local*aInstance.w+aInstance.xz;
   n.xz=vec2(aNorm.x*c-aNorm.z*s,aNorm.x*s+aNorm.z*c);
   treeTone=.84+.29*hash;
   if(abs(k-36.)<.1||abs(k-68.)<.1){
     float tip=smoothstep(.22,2.4,length(local));
     p.x+=sin(uTime*1.44+aInstance.x*.12+p.y*.63)*tip*.080*aInstance.w;
     p.z+=cos(uTime*1.18+aInstance.z*.14+p.y*.42)*tip*.064*aInstance.w;
   }
 }
 if(abs(k-29.)<.1||abs(k-63.)<.1||(k>=69.&&k<=73.)||k==78.||k==79.){
#ifdef GRASS_PRESS
   // Taller plants give way to the wheels like the meadow does.
   if(uPressTime>.5&&aMat.z>.01&&distance(p.xz,uEye.xz)<55.){
     vec4 t=texture2D(uPress,p.xz/128.);
     if(t.r+t.g>0.){
       float age=mod(uPressTime-1.-floor(t.b*255.+.5)*.05-floor(t.a*255.+.5)*12.8+3276.8,3276.8);
       vec2 way=(t.rg*255.-128.)/127.;float lay=min(1.,length(way)*1.25)*(1.-smoothstep(75.,180.,age));
       p.xz+=way*aMat.z*.50*lay;p.y-=aMat.z*.62*lay;treeTone=1.-.22*lay;
     }
   }
#endif
   p.x+=.075*sin(uTime*2.3+p.x*.45+p.z*.35)*aMat.z;
   p.z+=.053*cos(uTime*1.8+p.z*.37)*aMat.z;
   // Winter snow buries the blades. A continuous field keeps each blade intact
   // and lets only scattered tufts show their tips.
   if(abs(k-29.)<.1){float tuft=.5+.25*sin(aPos.x*1.31+2.*sin(aPos.z*.83))+.25*cos(aPos.z*1.57+aPos.x*.41);p.y-=uState.w*mix(.15,.62,smoothstep(.18,.62,tuft));}
 }else if(abs(k-4.)<.1||abs(k-18.)<.1){
   p.x+=.105*sin(uTime*1.55+p.z*.6+p.y*.49)+.045*cos(p.x*2.+uTime*2.5);
   p.z+=.064*cos(uTime*1.8+p.y+p.x*.33);
 }
 if(uDamage>.001){
   float nose=smoothstep(.75,1.92,-p.z),tail=smoothstep(.76,1.95,p.z),side=smoothstep(.48,.95,abs(p.x));
   float front=uDamageZones.x,rear=uDamageZones.y,zone=p.x<0.?uDamageZones.z:uDamageZones.w;
   float dent=side*zone*(.18+.075*sin(p.z*7.1+p.y*5.3))*mix(.55,1.,1.-smoothstep(.85,1.42,p.y));
   p.z+=front*nose*(.44+.12*sin(p.x*6.3))-rear*tail*(.38+.09*cos(p.x*5.8));
   p.y-=(front*nose*.19+rear*tail*.15)*(1.-smoothstep(.38,1.18,p.y));
   p.y+=(front*nose+rear*tail*.70)*smoothstep(.53,.82,p.y)*(.08+.06*sin(p.x*8.));
   p.x-=sign(p.x)*dent;p.y-=side*zone*.065*(.55+.45*cos(p.z*5.2));
 }
 vec4 w=uModel*vec4(p,1.);
 vCol=aColor*treeTone;vMaterial=vec3(rawMat,aMat.yz);vNormal=mat3(uModel)*n;vWorld=w.xyz;
 vLight=(uLight*w).xyz*.5+.5;
 // Reject all road/terrain layers, regardless of the triangle's slope.
 // The ground batch contains a few genuine structures, which still cast.
 float roadKey=floor(k+.5);
 bool groundReceiver=uHeadGroundBatch>.5&&(roadKey==0.||roadKey==1.||roadKey==2.||roadKey==3.||roadKey==7.||roadKey==16.||roadKey==38.||roadKey==47.||roadKey==49.||roadKey==62.||roadKey==67.||roadKey==74.||roadKey==76.||roadKey==77.||roadKey==96.||(roadKey>=97.&&roadKey<=101.)||(roadKey>=103.&&roadKey<=108.));
 if(uDepthLinear>0.&&(rawMat>=128.||groundReceiver||k==4.||k==18.||k==29.||k==36.||k==37.||k==42.||k==43.||k==44.||k==63.||k==64.||k==68.||(k>=69.&&k<=73.)||k==78.||k==79.)){
   gl_Position=vec4(2.,2.,2.,1.);return;
 }
 gl_Position=uVP*w;
}`;
const depthFragment=`
precision highp float;
varying highp vec3 vWorld,vMaterial,vNormal;
varying mediump vec3 vCol;
uniform highp vec4 uState,uSeasons;
uniform highp float uDepthLinear,uHeadGroundBatch;
uniform sampler2D uSurface;
vec4 samplePlant(float mat,vec2 uv){
 float slot=mat==18.?2.:mat==68.?3.:mat==43.?6.:mat==78.?13.:mat==79.?14.:mat-62.;
 vec2 cell=vec2(mod(slot,4.),floor(slot/4.));
 return texture2D(uSurface,(cell+mix(vec2(.022),vec2(.978),clamp(uv,0.,1.)))*.25);
}
float leafHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float needleMask(vec2 uv){
 vec2 q=uv*2.-1.;float x=abs(q.x),y=abs(q.y);
 float branch=1.-smoothstep(.37,.87,abs(fract((uv.y+uv.x*.32)*13.)-.5)*2.);
 return min(1.-length(q*vec2(1.02,.92)),max(.095,.21+.76*branch)*(1.-y*.55)-x);
}
void main(){
 float k=vMaterial.x;
 // Explicitly tagged drivable surfaces and markings never cast shadows.
 if(k>=128.)discard;
 // Ground vegetation receives lighting in the world pass but is never a
 // shadow occluder in any depth region. Keep the tree-specific material
 // IDs (18, 36, 37, 44, 68) for full-size trunks and crowns.
 if(k==4.||k==29.||k==42.||k==43.||k==63.||k==64.||(k>=69.&&k<=73.)||k==78.||k==79.)discard;
 // Material 18 is also used by the tiny flowers in roundabout gardens.
 if(uHeadGroundBatch>.5&&k==18.)discard;
 // Separate vegetation meshes are excluded by submission and vertex
 // clipping; keep this guard for every headlight depth region.
 if(uDepthLinear>0.&&(k==18.||k==36.||k==37.||k==44.||k==68.))discard;
 // Headlights are nearly parallel to asphalt. The nearest shadow texel
 // can sample metres of the same road, turning a triangle into a striped
 // self-shadow. Only the merged landscape batch is filtered here; the
 // same material IDs can occur in cars, buildings and separate props.
 if(uDepthLinear>0.&&uHeadGroundBatch>.5){
   // Roads, shoulder strips, puddles, pothole overlays, snow and paint
   // receive light but never occlude it. Real tunnel and bridge walls
   // have their own materials and retain full shadow casting.
   float roadKey=floor(k+.5);
   if(roadKey==0.||roadKey==1.||roadKey==2.||roadKey==3.||roadKey==7.||roadKey==16.||roadKey==38.||roadKey==47.||roadKey==49.||roadKey==62.||roadKey==67.||roadKey==74.||roadKey==76.||roadKey==77.||roadKey==96.||(roadKey>=97.&&roadKey<=101.)||(roadKey>=103.&&roadKey<=108.))discard;
 }
 if(abs(k-62.)<.1&&uState.w<.72)discard;
 if(k==18.||k==68.){
   float cut=samplePlant(k,vMaterial.yz).a;
   if(k==18.)cut=mix(cut,samplePlant(74.,vMaterial.yz).a,smoothstep(.58,.85,vCol.g)*uSeasons.x);
   if(cut<.30||(k==18.&&uSeasons.w>.70&&cut<.70))discard;
 }
 float depth=uDepthLinear>0.?clamp(uDepthLinear/gl_FragCoord.w,0.,1.):gl_FragCoord.z;
 float t=depth*255.;gl_FragColor=vec4(floor(t)/255.,fract(t),.0,1.);
}
`;
const worldFragment=`
precision highp float;
varying highp vec3 vWorld,vMaterial,vLight;
varying mediump vec3 vCol;
varying highp vec3 vNormal,vPanel,vPanelNormal;
uniform highp vec3 uEye,uSky,uMist,uSun,uGrass,uLeaf,uPetal,uCar,uPaint,uAccent,uTrimPaint,uGlow,uSpot,uHeroLamp,uLampDir;
uniform highp vec3 uKeyLight,uFillLight;
uniform highp float uAmbientAdjust,uScenePixelAngle;
uniform highp vec4 uMood;
uniform highp vec4 uHeadA,uHeadB,uTailA,uTailB;
uniform highp vec4 uWear;
uniform highp vec4 uNpcA,uNpcB,uNpcC,uNpcDirA,uNpcDirB,uNpcDirC,uAtmosphere;
uniform highp vec4 uNpcRearA,uNpcRearB,uNpcRearC,uNpcSpreadA,uNpcSpreadB,uNpcSpreadC,uNpcRearDirA,uNpcRearDirB,uNpcRearDirC;
uniform highp vec4 uSeasons;
uniform highp vec4 uState,uParams,uRoadPlane,uWeather,uLampTune;uniform float uWrapScale;
uniform highp mat4 uRoadVP,uLight,uHeadVPA,uHeadVPB,uFarLight;
uniform highp vec4 uShadowLayout,uHeadAtlas,uVehicleShadow,uVehicleShadowUV,uFarShadow;
uniform highp vec3 uHeadEyeA,uHeadEyeB;
uniform highp float uHeadMode,uVehicleHeadReceive;
uniform highp vec4 uDamageZones;
uniform highp float uDamage,uBudget,uTime,uShadow,uBrake,uVehicle,uGhost,uLivery,uFinish,uAccentFinish,uTrimFinish,uReflect,uSiren,uRoadOn,uRoadPass,uHDRScene,uTraceMask;
uniform highp vec4 uSoftNear;
uniform sampler2D uNoise,uMap,uSigns,uRoadMirror,uSurface,uPhotoAtlas,uFreePaint;
uniform highp vec4 uPaintSize,uBrushPreview,uWindowColor,uBrushStyle,uBrushColor;uniform float uFreePaintOn;
uniform float uAtlasReady,uAtlasPacked,uNormalStrength;
// Parts that are not needed are left out of the program. Many drivers would
// otherwise calculate them for every pixel, even behind a closed branch.
#ifdef STUDIO
uniform float uStudio;
#else
#define uStudio 0.
#endif
uniform highp vec4 uLampA,uLampB,uLampC,uAirLamp,uAirSource;
uniform mediump vec3 uLampColorA,uLampColorB,uLampColorC;
uniform highp vec4 uPoliceBlueA,uPoliceRedA,uPoliceBlueB,uPoliceRedB;
uniform samplerCube uEnv;
// Ground relief shares the repeat-wrapped noise texture in its spare GBA
// channels. Hardware repeating/mipmapping has continuous derivatives and
// cannot pick up transparent foliage pixels at an atlas seam.
vec4 sampleSurface(vec2 uv){
 vec4 tex=texture2D(uNoise,uv);
 float coarse=texture2D(uNoise,uv*.27+vec2(.39,.71)).g;
 return vec4(tex.gba,coarse);
}
vec4 samplePlant(float mat,vec2 uv){
 float slot=mat==18.?2.:mat==68.?3.:mat==43.?6.:mat==78.?13.:mat==79.?14.:mat-62.;
 vec2 cell=vec2(mod(slot,4.),floor(slot/4.));
 return texture2D(uSurface,(cell+mix(vec2(.022),vec2(.978),clamp(uv,0.,1.)))*.25);
}
float sat(float t){return clamp(t,0.,1.);}
vec3 safeUnit(vec3 n,vec3 fallback){float q=dot(n,n);return q>.0000001?n*inversesqrt(q):fallback;}
bool groundPlantMat(float m){return m==4.||m==29.||m==42.||m==43.||m==63.||m==64.||(m>=69.&&m<=73.)||m==78.||m==79.;}
bool foliageMat(float m){return m==4.||m==18.||m==29.||m==36.||m==42.||m==43.||m==63.||m==64.||m==68.||(m>=69.&&m<=73.)||m==78.||m==79.;}
bool groundMat(float m){return m==1.||m==2.||m==3.||m==16.||m==47.||m==77.||m==76.||m==49.||m==67.||m==74.||m==96.;}

 // Four photographed-style albedo surfaces share one texture unit. Sample well
 // inside each tile, and fade the high-frequency layer with distance.
 vec3 albedoDetail(vec2 uv,vec2 quadrant,float detail){
   if(uAtlasReady<.5||uBudget>1.5||detail<.04)return vec3(.5);
   vec2 coord=(quadrant+mix(vec2(.025),vec2(.975),fract(uv)))*.5;
   vec2 scale=vec2(.475,.475*mix(1.,.5,uAtlasPacked)),atlasUV=vec2(coord.x,coord.y*mix(1.,.5,uAtlasPacked));
   #ifdef ATLAS_GRADIENTS
   // Unwrapped UV derivatives: crossing a repeat boundary cannot select
   // a completely different, unrelated mip level of the material atlas.
   return texture2DGradEXT(uPhotoAtlas,atlasUV,dFdx(uv)*scale,dFdy(uv)*scale).rgb;
   #else
   vec2 f=fract(uv);float border=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
   return mix(vec3(.5),texture2D(uPhotoAtlas,atlasUV).rgb,smoothstep(.001,.016,border));
   #endif
 }
 // The lower atlas contains actual tangent-space normals generated from each
 // material's height approximation. Tangents are projected onto the geometry.
 vec3 photoNormal(vec3 n,vec2 uv,vec2 quadrant,float detail,float strength,float wall){
   if(uAtlasPacked<.5||uNormalStrength<.01||uBudget>=2.||detail<.10)return n;
   vec2 coord=(quadrant+mix(vec2(.025),vec2(.975),fract(uv)))*.5;
   vec2 fracUV=fract(uv);float border=min(min(fracUV.x,1.-fracUV.x),min(fracUV.y,1.-fracUV.y));
   vec2 normalCoord=vec2(coord.x,.5+coord.y*.5);
   #ifdef ATLAS_GRADIENTS
   vec3 slope=texture2DGradEXT(uPhotoAtlas,normalCoord,dFdx(uv)*vec2(.475,.2375),dFdy(uv)*vec2(.475,.2375)).rgb*2.-1.;
   #else
   vec3 slope=texture2D(uPhotoAtlas,normalCoord).rgb*2.-1.;
   #endif
   slope.xy*=smoothstep(.004,.026,border);
   vec3 t=wall>.5&&abs(n.x)>abs(n.z)?vec3(0.,0.,1.):vec3(1.,0.,0.);
   vec3 b=wall>.5?vec3(0.,1.,0.):vec3(0.,0.,1.);
   vec3 tangent=t-n*dot(t,n),bitangent=b-n*dot(b,n);
   vec3 perturb=tangent*slope.x+bitangent*slope.y;
   return safeUnit(n+perturb*strength*min(1.65,uNormalStrength)*detail/max(.65,slope.z),n);
 }
 float luminance(vec3 c){return dot(c,vec3(.299,.587,.114));}
 vec3 highlightRollOff(vec3 c){
   float peak=max(c.r,max(c.g,c.b));
   float target=.74+.26*(1.-exp(-max(0.,peak-.74)/.34));
   return c*min(1.,target/max(.001,peak));
 }
vec3 reliefXZ(vec3 n,vec4 t,float amount){
 return safeUnit(n+vec3(t.g-.5,0.,t.b-.5)*amount*min(1.65,uNormalStrength),n);
}
vec3 reliefWall(vec3 n,vec4 t,float amount){
 vec3 T=abs(n.x)>abs(n.z)?vec3(0.,0.,1.):vec3(1.,0.,0.);
 return safeUnit(n+(T*(t.g-.5)+vec3(0.,t.b-.5,0.))*amount*min(1.65,uNormalStrength),n);
}
vec3 pointLight(vec4 lamp,vec3 tint,vec3 p,vec3 n,vec3 v,vec3 base,float shine){
 vec3 delta=lamp.xyz-p;
 float d2=dot(delta,delta),r2=lamp.w*lamp.w;
 if(d2>=r2||r2<.01)return vec3(0.);
 float falloff=1.-d2/r2;falloff=falloff*falloff/(1.+d2*.028);
 vec3 dir=delta*inversesqrt(max(.045,d2));
 float diffuse=.16+.84*max(.0,dot(n,dir));
 float gloss=pow(max(0.,dot(n,safeUnit(dir+v,n))),22.)*shine;
 return tint*falloff*(base*diffuse*1.38+gloss*.75);
}
// Two nearest active roof lightbars, with bounded falloff on world
// surfaces. The pulse lives in lamp.w, so the same RGB light reaches wet
// asphalt, vehicles, vegetation, walls and airborne smoke without new passes.
vec3 policePoint(vec4 lamp,vec3 tint,vec3 p,vec3 n,vec3 v,vec3 base,float shine){
 if(lamp.w<.003)return vec3(0.);
 vec3 delta=lamp.xyz-p;
 float d2=dot(delta,delta);
 if(d2>=484.)return vec3(0.);
 float fall=1.-d2/484.;fall=fall*fall/(1.+d2*.016);
 vec3 L=delta*inversesqrt(max(.045,d2));
 float diffuse=max(0.,dot(n,L));
 float glossy=pow(max(0.,dot(n,safeUnit(L+v,n))),18.)*shine;
 return tint*lamp.w*fall*((base*.95+vec3(.12))*(.12+1.65*diffuse)+glossy*.72);
}
vec3 policeBounce(vec3 p,vec3 n,vec3 v,vec3 base,float shine){
 vec3 blue=vec3(.075,.29,1.),red=vec3(1.,.045,.10);
 vec3 light=policePoint(uPoliceBlueA,blue,p,n,v,base,shine)+policePoint(uPoliceRedA,red,p,n,v,base,shine);
 if(uBudget<1.5)light+=policePoint(uPoliceBlueB,blue,p,n,v,base,shine)+policePoint(uPoliceRedB,red,p,n,v,base,shine);
 return light;
}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 uv){return texture2D(uNoise,uv/256.).r;}
float needleMask(vec2 uv){
 vec2 q=uv*2.-1.;float x=abs(q.x),y=abs(q.y);
 float branch=1.-smoothstep(.37,.87,abs(fract((uv.y+uv.x*.32)*13.)-.5)*2.);
 return min(1.-length(q*vec2(1.02,.92)),max(.095,.21+.76*branch)*(1.-y*.55)-x);
}
float fernSilhouette(vec2 uv){
 float x=abs(uv.x*2.-1.),t=uv.y;
 float tooth=abs(fract(t*10.5-x*.79)-.5)*2.;
 return max(.075,.16+.84*(1.-smoothstep(.16,.83,tooth)))-x;
}
float groundLeafSilhouette(vec2 uv){
 vec2 p=uv*2.-1.;
 return 1.-length(vec2(p.x*(1.18+.28*abs(p.y)),p.y*.94))-.10*abs(p.x*p.y);
}
// A single organic mask at metre and centimetre scales. No separate
// ground geometry or repeated moss decal squares.
float mossCoverage(vec2 p,float broad,float micro){
 float moist=noise(p*.072+vec2(31.,-43.))*.65+(uBudget>=2.?broad:noise(p*.28+vec2(-12.,18.)))*.35;
 return smoothstep(.30,.73,moist*.56+broad*.32+micro*.12);
}
vec3 mossTint(float grain,float fine,float season){
 return mix(vec3(.105,.155,.053),vec3(.36,.44,.15),smoothstep(.15,.84,grain*.61+fine*.39))
        *mix(vec3(.87,1.0,.83),vec3(1.13,.88,.72),season*.60);
}
vec3 ggxLight(vec3 n,vec3 v,vec3 l,float rough,vec3 F0){
 vec3 h=safeUnit(v+l,n);
 float nv=max(.03,dot(n,v)),nl=max(0.,dot(n,l)),nh=max(0.,dot(n,h)),vh=max(0.,dot(v,h));
 float a=max(.023,rough*rough),a2=a*a,den=nh*nh*(a2-1.)+1.;
 float D=a2/(3.14159265*max(.00001,den*den));
 float k=(rough+1.)*(rough+1.)*.125;
 float G=(nv/(nv*(1.-k)+k))*(nl/(nl*(1.-k)+k));
 vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
 return min(vec3(2.6),D*G*F*nl/max(.08,4.*nv*nl));
}
// Shadow-atlas depth is packed RG; interpolate *comparison results*,
// never packed depths. A fixed, texel-aligned 2x2 PCF kernel makes
// sub-texel camera and vehicle movement continuous instead of jumping.
float lightPass(vec2 pixel,float z,float bias,vec4 region,vec2 origin){
 vec2 q=clamp((pixel+.5)/region.x,vec2(.5/region.x),vec2(1.-.5/region.x));
 vec2 depth=texture2D(uMap,q*region.yz+origin).rg;
 return step(z-bias,dot(depth,vec2(1.,1./255.)));
}
float stableShadowPCF(vec3 uv,vec4 region,float bias,vec2 origin){
 vec2 px=uv.xy*region.x-.5,base=floor(px),f=fract(px);
 float a=lightPass(base,uv.z,bias,region,origin);
 float b=lightPass(base+vec2(1.,0.),uv.z,bias,region,origin);
 float c=lightPass(base+vec2(0.,1.),uv.z,bias,region,origin);
 float d=lightPass(base+vec2(1.,1.),uv.z,bias,region,origin);
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
#ifdef SOFT_SHADOWS
// Soft shadows with distance, always sixteen reads and no branches. Twelve
// samples around the point tell how far away the caster is; the same samples,
// limited to the matching radius, then give the soft edge.
float softShadowPCF(vec3 uv,vec4 region,float bias,vec2 origin,vec4 soft,vec3 n){
 float turn=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float ndl=max(.12,dot(n,uSun)),slope=min(2.2,sqrt(max(0.,1.-ndl*ndl))/ndl)*soft.w*soft.z;
 vec2 dir=vec2(cos(turn),sin(turn)),lo=vec2(.5/region.x),hi=vec2(1.-.5/region.x),k=vec2(1.,1./255.);
 const mat2 golden=mat2(-.7373688,.6754903,-.6754903,-.7373688);
 vec4 qa=vec4(.2041,.3536,.4564,.5401),qb=vec4(.6124,.6770,.7360,.7906),qc=vec4(.8416,.8898,.9354,.9789),za,zb,zc;
 #define TAP(q) dot(texture2D(uMap,clamp(uv.xy+dir*(q)*soft.z,lo,hi)*region.yz+origin).rg,k);dir=golden*dir
 za.x=TAP(qa.x);za.y=TAP(qa.y);za.z=TAP(qa.z);za.w=TAP(qa.w);
 zb.x=TAP(qb.x);zb.y=TAP(qb.y);zb.z=TAP(qb.z);zb.w=TAP(qb.w);
 zc.x=TAP(qc.x);zc.y=TAP(qc.y);zc.z=TAP(qc.z);zc.w=TAP(qc.w);
 float limit=uv.z-bias;vec4 one=vec4(1.),ha=step(za,vec4(limit)-qa*slope),hb=step(zb,vec4(limit)-qb*slope),hc=step(zc,vec4(limit)-qc*slope);
 float hits=dot(ha,one)+dot(hb,one)+dot(hc,one),mean=(dot(ha,za)+dot(hb,zb)+dot(hc,zc))/max(1.,hits);
 float reach=clamp((uv.z-mean)*soft.y/soft.z,0.,1.)*step(.5,hits);
 vec4 wa=1.-smoothstep(reach-.12,reach+.20,qa),wb=1.-smoothstep(reach-.12,reach+.20,qb),wc=1.-smoothstep(reach-.12,reach+.20,qc);
 float wide=1.-(dot(wa,ha)+dot(wb,hb)+dot(wc,hc))/max(.001,dot(wa,one)+dot(wb,one)+dot(wc,one));
 return mix(stableShadowPCF(uv,region,bias,origin),wide,smoothstep(.10,.34,reach));
}
#endif
float nearStaticShadow(vec3 n){
 vec2 t=abs(vLight.xy-.5);
 float edge=max(t.x,t.y);
 if(edge>=.499||vLight.z<0.||vLight.z>1.)return 1.;
 float bias=mix(.00073,.00078,uStudio)+mix(.00125,.00190,uStudio)*(1.-max(0.,dot(n,uSun)));
 #ifdef SOFT_SHADOWS
 return softShadowPCF(vLight,vec4(uShadow,uShadowLayout.xy,0.),bias,vec2(0.),uSoftNear,n);
 #else
 return stableShadowPCF(vLight,vec4(uShadow,uShadowLayout.xy,0.),bias,vec2(0.));
 #endif
}
// Every secondary region uses the same fixed filter and guarded rectangle.
float regionalShadow(vec3 uv,vec4 region,float bias){
 float edge=max(abs(uv.x-.5),abs(uv.y-.5));
 if(edge>=.499||uv.z<=0.||uv.z>=1.)return 1.;
 float l=stableShadowPCF(uv,region,bias,vec2(region.w,uShadowLayout.y));
 return mix(l,1.,smoothstep(.405,.49,edge));
}
float shadow(vec3 n){
 if(uShadow<1.)return 1.;
 float edge=max(abs(vLight.x-.5),abs(vLight.y-.5));
 float blendFar=smoothstep(.36,.49,edge);
 float farLit=1.;
 if(uFarShadow.x>0.&&blendFar>.001){
   vec3 vFar=(uFarLight*vec4(vWorld,1.)).xyz*.5+.5;
   float bias=.0011+.0014*(1.-max(0.,dot(n,uSun)));
   farLit=regionalShadow(vFar,uFarShadow,bias);
 }
 float staticLit=mix(nearStaticShadow(n),farLit,blendFar);
 if(uVehicleShadow.x>0.){
   vec3 local=vec3(vLight.xy*uVehicleShadowUV.x+uVehicleShadowUV.yz,vLight.z);
   float bias=mix(.00034,.00060,uStudio)+mix(.00058,.00170,uStudio)*(1.-max(0.,dot(n,uSun)));
   staticLit=min(staticLit,regionalShadow(local,uVehicleShadow,bias));
 }
 return staticLit;
}
vec3 env(vec3 r,float day,float dusk){
 float line=smoothstep(-.08,.07,r.y);
 vec3 sky=mix(uMist,uSky,smoothstep(.0,.72,r.y));
 vec3 tint=mix(vec3(.07,.081,.105),sky,line);
 tint+=mix(vec3(.76,.86,1.),vec3(1.,.66,.40),uMood.x)*pow(max(0.,dot(r,uSun)),60.)*(.06+day*.53+uMood.x*.42)*uMood.y;
 return tint;
}
vec3 reflection(vec3 r,float day,float dusk,float rough){
 vec3 fallback=env(r,day,dusk);
 if(uStudio>.5){
   float upper=smoothstep(-.18,.78,r.y);
   fallback=mix(vec3(.13,.13,.11),vec3(.46,.45,.39),upper);
   float panel=smoothstep(.38,.79,r.y)*(1.-smoothstep(.18,.36,abs(abs(r.x)-.42)));
   fallback+=vec3(.52,.47,.36)*panel*(1.-rough*.52);
 }
 if(uReflect<.5)return fallback;
 // Traffic takes a softer, cheaper level of the same picture.
 float traffic=uVehicle>.5?smoothstep(3.0,4.2,distance(vWorld,uCar)):0.;
 vec3 captured=textureCube(uEnv,r,rough*uReflect+traffic*2.5).rgb;
 return mix(fallback,captured,uStudio>.5?.74:.92);
}
// Local coordinates keep decals fixed to the shell as the suspension moves.
float blossom(vec2 p){
 float a=atan(p.y,p.x)+.21;
 float r=length(p);
 float petal=.75+.25*cos(5.*a)-.19*pow(.5+.5*cos(5.*a),18.);
 return (1.-smoothstep(petal-.06,petal,r))*smoothstep(.08,.15,r);
}
// Police marking on white paint: uTrimPaint is black, uAccent gold.
vec3 policePaint(vec3 p,vec3 white){
 float x=abs(p.x),y=p.y,z=p.z;vec3 black=uTrimPaint,c=black;
 if(uLivery<113.5){ // patrol: white doors and roof
   if(y>1.30||(y<.985&&z>-.80+.12*(y-.5)&&z<.90+.12*(y-.5)))c=white;
   if(y<.985&&abs(y-.42)<.012&&c.r>.5)c=uAccent;
 }else if(uLivery<114.5){ // interceptor: white, dark sill sweep and roof
   c=white;float sweep=y-.33-.11*(z+.7);
   if(sweep<0.||y>1.10)c=black;
   if(abs(sweep-.022)<.009)c=uAccent;
   if(y<.90&&y>.45&&x>.6&&abs(z-1.02-.8*(y-.6))<.045)c=black;
 }else if(uLivery<115.5){ // rare: black with white shards
   float a=y-.30-1.05*abs(fract(z*.42+.23)-.5),b=y-.52-.75*abs(fract(z*.42+.23)-.5);
   if(x>.62&&y<.98&&z<1.25&&a<.16&&b<.05&&a>-.10)c=white;
   if(z<-1.0&&x<.62&&abs(x-.10-.42*(-z-1.0))<.05+.05*(-z-1.0))c=white;
   if(z>1.45&&x<.70&&abs(x-.50*(z-1.40))<.07)c=white;
   if(y>1.10&&x<.50)c=white;
 }else if(uLivery<116.5){ // cruiser: raked door, three bars, bonnet wedge
   float q=z-.34*(y-.55);
   if(y<.965&&q>-.62&&q<.62)c=white;
   if(y<.44&&q>.70&&q<1.12&&fract((q-.70)/.14)<.58)c=white;
   if(z<-1.02&&y>.70&&x<.56-.20*(-z-1.02))c=white;
   if(y>1.18)c=white;
 }else if(uLivery<117.5){ // highway: leaning white field and gold bars
   float q=z-.55*(y-.5);
   if(y<.90&&y>.30&&q>-.72&&q<.52)c=white;
   if(y<.90&&y>.30&&((q>.58&&q<.66)||(q>.72&&q<.77)))c=uAccent;
   if(z<-1.25&&abs(x-.43)<.014)c=uAccent;
 }else{ // utility: white doors including pillars, white roof
   if(z>-.98&&z<.98&&y<1.80)c=white;
   if(y>1.80)c=white;
   if(z>-.98&&z<.98&&abs(y-.80)<.011)c=uAccent;
 }
 return c;
}
#ifdef EXTRA_WRAPS
// Wraps of v125. q is metres along and up (sides) or along and across (top).
vec3 newWrap(vec2 q,float side,vec3 c,vec3 first,vec3 second){
 float v=q.y,aa=.012;vec2 t=side>.5?q:vec2(q.x,q.y+.55);
 if(uLivery<13.5){ // diagonal split with a double seam
   float d=q.x+(side>.5?-.75*(v-.55):.55*abs(v));
   c=mix(c,first,smoothstep(.10-aa,.10+aa,d));c=mix(c,second,(1.-smoothstep(.055,.055+aa,abs(d-.02)))+(1.-smoothstep(.016,.016+aa,abs(d+.12))));
 }else if(uLivery<14.5){ // low poly facets fading to the front
   vec2 g=vec2(t.x*3.2+t.y*1.6,t.y*3.6),cell=floor(g),f=fract(g);float n=hash(cell+step(f.x,f.y)*17.),fade=smoothstep(-2.1,1.7,q.x);
   c=mix(c,first,step(1.05-fade,n));c=mix(c,second,step(1.42-fade*.55,n+hash(cell+3.)*.4));
 }else if(uLivery<15.5){ // halftone dots growing to the rear
   vec2 g=mat2(.866,-.5,.5,.866)*t*15.,f=fract(g)-.5;float grow=smoothstep(-1.7,1.9,q.x)*.74;
   c=mix(c,first,1.-smoothstep(grow-.06,grow+.03,length(f)+.02));c=mix(c,second,smoothstep(1.52,1.56,q.x));
 }else if(uLivery<16.5){ // contour lines
   float h=noise(t*1.7+3.)+.45*noise(t*4.1+9.),l=abs(fract(h*7.)-.5);
   c=mix(c,first,1.-smoothstep(.055,.115,l));c=mix(c,second,(1.-smoothstep(.055,.115,l))*step(.72,fract(floor(h*7.+.5)*.25)));
 }else if(uLivery<17.5){ // claw marks
   for(int i=0;i<4;i++){float k=float(i),x0=.55+k*.17-.42*(t.y-.5),w=.052*(1.-smoothstep(.12,.46,abs(t.y-.56-k*.02)))*(.72+.5*noise(vec2(t.y*13.,k*7.)));
     c=mix(c,second,1.-smoothstep(w+.018,w+.026,abs(q.x-x0)));c=mix(c,first,1.-smoothstep(w,w+.008,abs(q.x-x0)));}
 }else if(uLivery<18.5){ // seigaiha: overlapping waves
   vec2 g=t*3.6;float row=floor((g.y-.5)/.25)+1.,best=9.; // lowest circle that covers the point lies in front
   for(int i=0;i<4;i++){float k=row+float(i),shift=mod(k,2.)*.5,d=length(g-vec2(floor(g.x-shift+.5)+shift,k*.25));if(best>8.&&d<.5)best=d;}
   float ringv=abs(fract(best*7.)-.5),fade=1.-smoothstep(.62,.80,t.y);c=mix(c,first,(1.-smoothstep(.20,.30,ringv))*fade*step(best,.5));c=mix(c,second,(1.-smoothstep(.02,.05,abs(t.y-.74)))*side);
 }else if(uLivery<19.5){ // honeycomb
   vec2 g=t*6.,s=vec2(1.,1.732),a=mod(g,s)-s*.5,b=mod(g-s*.5,s)-s*.5,h=dot(a,a)<dot(b,b)?a:b,id=g-h;h=abs(h);float d=max(dot(h,s*.5),h.x),n=hash(floor(id*3.+.5));
   float on=step(.42,n+.36*smoothstep(-1.8,1.8,q.x));c=mix(c,mix(c,first,.85),on*(1.-smoothstep(.40,.425,d)));c=mix(c,second,step(.93,n)*(1.-smoothstep(.40,.425,d)));
 }else if(uLivery<20.5){ // blossom shower
   for(int i=0;i<3;i++){float k=float(i),sc=2.1+k*1.5;vec2 g=t*sc+k*5.3,cell=floor(g),o=vec2(hash(cell+k*7.),hash(cell+31.+k))*.5+.25;
     float a=hash(cell+9.)*6.28,on=step(.44-.10*k,hash(cell+53.+k))*smoothstep(-2.2,.6,q.x+hash(cell+5.)*1.6);vec2 d=(fract(g)-o)/.27;d=mat2(cos(a),-sin(a),sin(a),cos(a))*d;float f=blossom(d)*on;c=mix(c,mix(first,second,step(.62,hash(cell+77.))),f);}
 }else if(uLivery<21.5){ // paint splashes
   float n=noise(t*2.6+4.)*.62+noise(t*7.4+1.)*.30+noise(t*19.)*.16,m=noise(t*3.1+21.)*.62+noise(t*8.3+7.)*.30+noise(t*21.+3.)*.16;
   c=mix(c,first,smoothstep(.605,.625,n));c=mix(c,second,smoothstep(.665,.685,m));
 }else if(uLivery<22.5){ // blade along the flank
   float top=side>.5?.66+.05*q.x:.30,low=side>.5?.30+.13*(q.x+1.6):-.30,d=side>.5?min(top-v,v-low):.34-.10*q.x-abs(v);
   c=mix(c,first,smoothstep(0.,aa,d));c=mix(c,second,1.-smoothstep(.013,.013+aa,abs(d+.035)));
 }else if(uLivery<23.5){ // glitch blocks
   float row=floor(t.y*26.),len=1.5+5.*hash(vec2(row,3.)),x=t.x*len+hash(vec2(row,9.))*7.,n=hash(vec2(floor(x),row)),fade=.25+.5*smoothstep(-1.8,1.9,q.x);
   c=mix(c,first,step(1.-fade*.72,n));c=mix(c,second,step(1.-fade*.20,hash(vec2(floor(x*1.7),row+40.))));
 }else{ // flames from the front
   float w=.10*sin(q.x*7.+t.y*9.)+.16*noise(vec2(q.x*2.3,t.y*7.))+.22*abs(fract(t.y*3.6+.12*sin(q.x*5.))-.5)*4.,edge=.35-w*2.0-abs(t.y-.52)*.7,d=edge-q.x*.62-.42;
   c=mix(c,second,smoothstep(0.,.02,d));c=mix(c,first,smoothstep(.10,.13,d));c=mix(c,mix(first,vec3(1.),.45),smoothstep(.62,.95,d));
 }
 return c;
}
#endif
vec3 wrapPaint(vec3 p,vec3 c){
 if(uLivery>99.5)return policePaint(p,c);
 // The two user-selected secondary colours define every wrap accent.
 vec3 first=uAccent,second=uTrimPaint;
 float x=abs(p.x),y=p.y,z=p.z;
 if(uLivery<.5)return c;
 if(uLivery<1.5){
    float stripe=x;
    if(x>.9&&y<.68)stripe=y-.21;
    if(stripe>.037&&stripe<.198)c=first;
    if(stripe>.216&&stripe<.25)c=second;
 }else if(uLivery<2.5){
    float line=x>.82&&y<.914?y-.21*z:abs(p.x-.40*z)*.55;
    if(line<.32)c=first;
    if(line>.33&&line<.50)c=second;
    if(line>.50&&line<.565)c=mix(first,second,.55);
    if(x>.82&&length(vec2(z+.105,y-.61))<.225)c=first;
    if(x>.82&&length(vec2(z+.105,y-.61))<.137)c=second;
 }else if(uLivery<3.5){
    vec2 q=x>.81?vec2(z,y):vec2(p.x,(abs(z)-1.6)*sign(z)+.53);
    float sweep=q.y-.52-.23*q.x-.096*sin(q.x*3.7);
    c=mix(c,first,1.-smoothstep(-.136,-.09,sweep));
    if(sweep>-.115&&sweep<-.077)c=second;
    float f=blossom((q-vec2(-.016,.535))/.366);
    c=mix(c,second,f);
    f=max(blossom((q-vec2(.404,.754))/.162),blossom((q-vec2(-.411,.297))/.172));
    f=max(f,blossom((q-vec2(.41,.378))/.093));
    c=mix(c,mix(second,first,.25),f);
 }else {
   vec2 q=x>.80?vec2(z,y):vec2(z,p.x);
   if(uWrapScale>.1)q=(q-vec2(0.,x>.80?.55:0.))/uWrapScale+vec2(0.,x>.80?.55:0.);
   float side=step(.80,x),v=q.y;
   if(uLivery<4.5){ // Wave
     float wave=v-.42-.16*sin(q.x*2.2)-.07*sin(q.x*7.);
     c=mix(c,first,1.-smoothstep(-.02,.04,wave));
     c=mix(c,second,1.-smoothstep(.02,.065,abs(wave-.02)));
   }else if(uLivery<5.5){ // heritage stripes
     float band=side>.5?abs(v-.48):abs(p.x);
     if(band<.23)c=first;if(band>.14&&band<.20)c=second;
   }else if(uLivery<6.5){ // digital camo
     vec2 cell=floor(q*vec2(12.,16.));float n=hash(cell);
     c=mix(c,first,step(.53,n));c=mix(c,second,step(.84,n));
   }else if(uLivery<7.5){ // grid
     vec2 f=fract(q*vec2(5.,9.));float line=1.-smoothstep(.045,.09,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));
     c=mix(c,first,line*.92);c=mix(c,second,step(.85,hash(floor(q*5.)))*line);
   }else if(uLivery<8.5){ // mountain chevrons
     float line=abs(v-.5)-.31*abs(q.x-.35);
     c=mix(c,first,1.-smoothstep(.015,.08,abs(line)));c=mix(c,second,1.-smoothstep(.018,.065,abs(line-.12)));
   }else if(uLivery<9.5){ // sunburst
     vec2 pos=q-vec2(-.42,.48);float a=atan(pos.y,pos.x),rad=length(pos);
     c=mix(c,first,step(.1,sin(a*12.))*(1.-smoothstep(.45,.92,rad)));c=mix(c,second,1.-smoothstep(.16,.20,rad));
   }else if(uLivery<10.5){ // shiro racing
     float band=mod(q.x*.35+q.y*3.,1.);c=mix(c,first,step(.60,band));c=mix(c,second,step(.88,band));
   }else if(uLivery<11.5){ // Night flash
     float zig=q.y-.38-.21*q.x-.12*abs(sin(q.x*4.6));c=mix(c,first,1.-smoothstep(.036,.10,abs(zig)));c=mix(c,second,1.-smoothstep(.015,.05,abs(zig+.11)));
   #ifdef EXTRA_WRAPS
   }else if(uLivery>12.5){c=newWrap(q,side,c,first,second);
   #endif
   }else { // Shiden: original asymmetric sweeping circuit stripes.
     float band=side>.5?v-.46-.145*q.x:abs(p.x+.16*z);
     if(side>.5){
       c=mix(c,first,1.-smoothstep(.12,.15,band));
       c=mix(c,second,1.-smoothstep(.014,.031,abs(band-.16)));
       c=mix(c,first,1.-smoothstep(.015,.033,abs(band-.225)));
     }else{
       c=mix(c,first,1.-smoothstep(.30,.32,band));
       c=mix(c,second,1.-smoothstep(.015,.031,abs(band-.347)));
     }
   }
 }
 return c;
}
float airShadow(vec3 p){
 if(uShadow<1.)return 1.;
 vec3 l=(uLight*vec4(p,1.)).xyz*.5+.5;
 if(max(abs(l.x-.5),abs(l.y-.5))>.49||l.z<0.||l.z>1.)return 1.;
 vec2 v=texture2D(uMap,l.xy*uShadowLayout.xy).rg;return step(l.z-.002,dot(v,vec2(1.,1./255.)));
}
vec4 freePaintLayer(vec3 p,vec3 n){
 float zone,u,v;float w=max(.01,uPaintSize.x),roof=max(.01,uPaintSize.w),zlong=clamp((p.z-uPaintSize.y)/max(.01,uPaintSize.z-uPaintSize.y),0.,1.);
 if(n.y>.58&&abs(n.y)>=abs(n.x)&&abs(n.y)>=abs(n.z)){zone=2.;u=zlong;v=.5-p.x/(2.*w);}
 else if(abs(n.x)>abs(n.z)||abs(p.z)<max(-uPaintSize.y,uPaintSize.z)*.48){zone=p.x<0.?0.:1.;u=p.x<0.?zlong:1.-zlong;v=1.-p.y/roof;}
 else{zone=p.z<0.?3.:4.;u=.5+(p.z<0.?-p.x:p.x)/(2.*w);v=1.-p.y/roof;}
 vec2 tile=vec2(mod(zone,3.),floor(zone/3.));
 vec4 ink=uFreePaintOn>.5?texture2D(uFreePaint,(tile+vec2(1.5/uFreePaintOn)+clamp(vec2(u,v),0.,1.)*(1.-3./uFreePaintOn))/vec2(3.,2.)):vec4(0.);
 if(uBrushPreview.w>0.&&abs(zone-uBrushPreview.x)<.1){
   vec2 d=(vec2(u,v)-uBrushPreview.yz)/vec2(zone<3.?.48:.87,1.);
   vec2 q=d/uBrushPreview.w;float a=uBrushStyle.y;
   q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;float r=length(q),stamp=uBrushStyle.x;
   float mask=1.10-r;
   if(stamp>.5&&stamp<1.5)mask=.70+.24*cos(5.*atan(q.y,q.x))-r;
   else if(stamp<2.5&&stamp>1.5)mask=.91-abs(q.x)-abs(q.y);
   else if(stamp>2.5&&stamp<3.5)mask=min(.22-abs(q.x+.43*q.y+(q.y>0.?.22:-.22)),.90-abs(q.y));
   else if(stamp>3.5)mask=min(.93-r,mod(floor((q.x+1.)*3.)+floor((q.y+1.)*3.),2.)>.5?1.:-1.);
   float ring=1.-smoothstep(.035,.125,abs(mask));
   float fill=smoothstep(0.,.075,mask)*.35;
   if(r<1.25)ink=mix(ink,vec4(mix(uBrushColor.rgb,vec3(1.),ring*.55),1.),max(fill,ring*.86));

 }
 return ink;
}
// Interleaved gradient noise, centred on zero and stable between frames.
float ditherNoise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))))-.5;}
float lampBeam(vec4 lamp,vec3 world){
 vec3 delta=world-lamp.xyz;
 float reach=dot(delta,uLampDir);
 if(reach<.05||reach>65.||lamp.w<.005)return 0.;
 vec3 axis=delta-uLampDir*reach;
 float crossDist=length(axis.xz);
 float width=.48+reach*.108;
 float cone=1.-smoothstep(width,width*2.5,crossDist);
 // The lamp axis dips about 0.1 per metre, so a flat road rises towards the
 // cutoff with distance. Widen it with reach to avoid a hard edge near 23 m.
 float cutoff=1.-smoothstep(.48+reach*.042,1.1+reach*.092,delta.y-uLampDir.y*reach);
 return lamp.w*cone*cutoff*smoothstep(.1,2.1,reach)*(1.-smoothstep(16.,65.,reach));
}
// Shared atlas: keep the sun's pixels and both spotlights strictly inside
// their own rectangles. Each spotlight stores linear distance, not the
// non-linear perspective depth. A local receiver plane removes acne on
// shallow roads and hills while retaining shadows of nearby objects.
float headDepthTap(vec2 pix,vec2 uv,float z,vec3 n,vec3 ray,vec3 rowX,vec3 rowY,float index){
 float size=uHeadAtlas.x;
 vec2 tap=(clamp(pix,vec2(0.),vec2(size-1.))+.5)/size;
 vec2 aUV=vec2(tap.x*uHeadAtlas.y+index*uHeadAtlas.y,uHeadAtlas.w+tap.y*uHeadAtlas.z);
 vec2 d=texture2D(uMap,aUV).rg;
 float stored=dot(d,vec2(1.,1./255.))*70.;
 vec2 diff=tap-uv;
 vec3 shift=2.*(rowX*(diff.x/max(.01,dot(rowX,rowX)))+rowY*(diff.y/max(.01,dot(rowY,rowY))));
 float denom=dot(n,ray+shift),num=dot(n,ray);
 float receiver=z,alignment=abs(num)/max(.01,length(ray));
 // Near-grazing receiver planes are ill-conditioned. Limit correction to a
 // fraction of a metre instead of a large fraction of the entire ray.
 float range=.09+z*.009;
 if(abs(denom)>.065&&alignment>.065&&denom*num>0.)
   receiver=mix(z,clamp(z*num/denom,z-range,z+range),smoothstep(.065,.22,alignment));
 float bias=.11+.0048*z+(1.-smoothstep(.035,.30,alignment))*.23;
 float feather=.055+z*.0017;
 return smoothstep(receiver-bias-feather,receiver-bias+feather,stored);
}
float headVisibility(vec3 world,float lampIndex,vec3 normal,float soft){
 if(uHeadMode<.5||uHeadAtlas.x<2.)return 1.;
 float index=(uHeadMode>1.5&&lampIndex>.5)?1.:0.;
 mat4 m=index>.5?uHeadVPB:uHeadVPA;
 vec3 origin=index>.5?uHeadEyeB:uHeadEyeA;
 vec4 clip=m*vec4(world,1.);
 if(clip.w<.19||clip.w>=70.)return 1.;
 vec2 uv=clip.xy/clip.w*.5+.5;
 if(min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y))<.001)return 1.;
 vec2 px=uv*uHeadAtlas.x-.5,base=floor(px),f=fract(px);
 vec3 ray=(world-origin)/clip.w;
 vec3 rowX=vec3(m[0][0],m[1][0],m[2][0]),rowY=vec3(m[0][1],m[1][1],m[2][1]);
 float lit;
 if(soft<.5)lit=headDepthTap(floor(px+.5),uv,clip.w,normal,ray,rowX,rowY,index);
 else{
   float a=headDepthTap(base,uv,clip.w,normal,ray,rowX,rowY,index);
   float b=headDepthTap(base+vec2(1.,0.),uv,clip.w,normal,ray,rowX,rowY,index);
   float c=headDepthTap(base+vec2(0.,1.),uv,clip.w,normal,ray,rowX,rowY,index);
   float d=headDepthTap(base+vec2(1.,1.),uv,clip.w,normal,ray,rowX,rowY,index);
   lit=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
 }
 // Fade only at the outer projection boundary, not behind blockers.
 float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
 return mix(1.,lit,smoothstep(.001,.032,edge));
}
float headBeam(vec4 lamp,vec3 world,float index){
 float beam=lampBeam(lamp,world);
 if(beam<.001)return beam;
 if(uVehicleHeadReceive>.5)return beam*clamp(uVehicleHeadReceive-1.,0.,1.);
 if(uHeadMode<.5)return beam;
 float m=mod(floor(vMaterial.x+.5),128.);if(m>=97.&&m<=101.)m=3.;
 vec3 n=safeUnit(vNormal,vec3(0.,1.,0.));
 if(groundMat(m))n=n.y<0.?-n:n;
 if(foliageMat(m))n=vec3(0.,1.,0.);
 float visible=headVisibility(world,index,n,1.);
 return beam*mix(visible,1.,foliageMat(m)?.31:0.);
}
float headBeamAir(vec4 lamp,vec3 world,float index){
 float beam=lampBeam(lamp,world);
 if(beam<.001||uHeadMode<.5)return beam;
 return beam*headVisibility(world,index,vec3(0.),0.);
}
float retroReturn(vec4 lamp,vec3 world,vec3 normal,vec3 eye,float index){
 vec3 source=normalize(lamp.xyz-world);
 return headBeam(lamp,world,index)*pow(max(0.,dot(source,eye)),18.)*pow(max(0.,dot(normal,source)),.58);
}
// Three nearby traffic lights share the ordinary world pass, not three
// additional shadow-map renders. CPU clearance trims their range at walls.
vec3 npcHeadlight(vec4 source,vec4 direction,vec3 p,vec3 N,vec3 V,vec3 base,float shine){
 if(source.w<.015||direction.w<2.)return vec3(0.);
 vec3 d=p-source.xyz;float distance=length(d);
 if(distance<.85||distance>direction.w)return vec3(0.);
 vec3 ray=d/max(.01,distance);
 float cone=smoothstep(.85,.975,dot(ray,direction.xyz));
 float cutoff=1.-smoothstep(.035,.24,ray.y-direction.y);
 float fall=(1.-smoothstep(direction.w*.62,direction.w,distance))/(1.+distance*distance*.0043);
 float incidence=.25+.75*max(0.,dot(N,-ray));
 float ground=max(0.,N.y)*.25;
 float glint=pow(max(0.,dot(reflect(ray,N),V)),18.)*shine;
 return vec3(.82,.91,1.)*cone*cutoff*fall*source.w*((.055+base*1.12)*(incidence+ground)+glint*.44);
}
// Two real lamp origins per axle; rear cones are short and red.
vec3 npcDualLights(vec4 src,vec4 dir,vec4 rear,vec4 spread,vec4 rearDir,vec3 p,vec3 N,vec3 V,vec3 base,float shine){
 if(src.w<.015&&rear.w<.015)return vec3(0.);
 vec3 c=vec3(0.);
 if(length(p.xz-src.xz)<dir.w+2.){
   c+=npcHeadlight(vec4(src.xyz+spread.xyz,src.w*.72),dir,p,N,V,base,shine);
   c+=npcHeadlight(vec4(src.xyz-spread.xyz,src.w*.72),dir,p,N,V,base,shine);
 }
 if(length(p.xz-rear.xz)<rearDir.w+2.){
   vec3 axis=normalize(vec3(-rearDir.z,0.,rearDir.x))*spread.w;
   vec3 red=npcHeadlight(vec4(rear.xyz+axis,rear.w*.70),rearDir,p,N,V,base,shine)+npcHeadlight(vec4(rear.xyz-axis,rear.w*.70),rearDir,p,N,V,base,shine);
   c+=red*vec3(1.,.035,.055);
 }
 return c;
}
// Area coverage of printed stripes and periodic dashes; their average
// brightness stays stable even when they are narrower than a render pixel.
float roadBand(float x,float center,float halfWidth,float footprint){
 float w=max(.0005,footprint);
 return clamp((min(x+.5*w,center+halfWidth)-max(x-.5*w,center-halfWidth))/w,0.,1.);
}
float dashPrimitive(float t,float start){return floor(t)*(1.-start)+max(0.,fract(t)-start);}
float roadDash(float t,float start,float footprint){
 float w=max(.001,footprint);
 return clamp((dashPrimitive(t+.5*w,start)-dashPrimitive(t-.5*w,start))/w,0.,1.);
}
void main(){
 float rawId=floor(vMaterial.x+.5);
 float mat=mod(rawId,128.);
 // Distant static leaf LOD never remains under the active lifted-leaf pool.
 if(mat==102.){if(length(vWorld.xz-uCar.xz)<12.)discard;mat=30.;}
 bool mixedJunction=mat==97.||mat==101.;
 bool crosswalkPaint=mat==103.||mat==106.;
 bool circuitPaint=mat==104.||mat==107.;
 bool rumblePaint=mat==105.||mat==108.;
 // Blue vertex channel: 1 ordinary road, .6 six-lane motorway, .3 slip road.
 bool motorwayPaint=rumblePaint&&vCol.b>.45&&vCol.b<.8,slipPaint=rumblePaint&&vCol.b<=.45;
 bool openEdge=(motorwayPaint||slipPaint)&&mat==105.&&abs(vMaterial.y)<1.002&&(vMaterial.y<0.?vCol.r:vCol.g)<.75;
 bool stableJunction=(mat>=98.&&mat<=101.)||(mat>=106.&&mat<=108.);
 // A constant integer varying is not bit-exact after raster
 // interpolation. fract(2.9999998) returns almost 1, falsely turning
 // an ordinary gravel/asphalt pixel into a fully blended junction.
 // Decode relative to the rounded ID instead: no triangle-shaped speckle,
 // disappearing lane paint, or flickering verge when the camera moves.
 float materialBlend=clamp(vMaterial.x-rawId,0.,.49);
 float junctionBlend=stableJunction?clamp(vCol.r,0.,1.):(mat==2.||mat==3.||mat==47.||mixedJunction)?clamp(materialBlend/.4,0.,1.):0.;
 float roadGravel=mat==101.?clamp(vCol.g,0.,1.):mat==97.?1.-junctionBlend:mat==3.||mat==99.?1.:0.;
 if(mat==98.||crosswalkPaint||circuitPaint)mat=2.;else if(mat==99.)mat=3.;else if(mat==100.||rumblePaint)mat=47.;
 else if(mixedJunction)mat=roadGravel<.005?2.:3.;
 vec2 uv=vMaterial.yz;
 // Depth-tested, emissive world-space light sprites: not a screen overlay.
 if(mat==80.){
   // Original Yurei silhouette, flowing robe, dark hair and soft fading hem.
   vec2 q=uv;float x=(q.x-.5)*2.,y=q.y;
   float head=1.-smoothstep(.82,1.,length(vec2(x/.19,(y-.795)/.104)));
   float hair=1.-smoothstep(.82,1.,length(vec2(x/.29,(y-.745)/.205)));
   float shoulder=.22+.15*smoothstep(.62,.71,y);
   float robeWidth=mix(.47,shoulder,smoothstep(.08,.67,y));
   float drift=.045*sin(y*15.+uTime*.76)*(1.-y);
   float robe=(1.-smoothstep(robeWidth-.10,robeWidth,abs(x+drift)))*smoothstep(.03,.18,y)*(1.-smoothstep(.67,.74,y));
   float folds=.64+.36*sin((x+drift)*24.+y*5.);
   float arms=(1.-smoothstep(.075,.135,abs(abs(x)-(.27+.14*(.68-y)))))*smoothstep(.27,.36,y)*(1.-smoothstep(.63,.70,y));
   float face=head*(.80+.20*smoothstep(.1,.2,abs(x)));
   float eyes=(1.-smoothstep(.018,.036,abs(abs(x)-.075)))*(1.-smoothstep(.012,.027,abs(y-.81)));
   float figure=max(max(robe*folds,arms*.70),max(face*(1.-eyes*.82),hair*.11));
   if(figure<.015)discard;
   gl_FragColor=vec4(mix(vCol*vec3(.53,.76,.88),vec3(.89,.98,1.),face),figure*materialBlend/.45*.86);return;
 }
 if(mat==75.){
   float edge=1.-smoothstep(.0,1.,abs(uv.x*2.-1.));
   float fade=smoothstep(0.,.06,uv.y)*(1.-smoothstep(.75,1.,uv.y));
   float density=.56+.44*noise(vWorld.xz*.49+vec2(uTime*.2,vWorld.y*.1));
   gl_FragColor=vec4(vCol,materialBlend/.45*pow(edge,1.85)*fade*density);return;
 }
 if(mat==57.){
   float cross=1.-smoothstep(0.,1.,abs(uv.x*2.-1.));
   float lengthMask=(1.-smoothstep(.32,1.,uv.y))*smoothstep(0.,.055,uv.y);
   float power=materialBlend/.45;
   if(cross*lengthMask<.006)discard;
   gl_FragColor=vec4(vCol,power*pow(cross,1.35)*lengthMask);return;
 }
 if(mat==48.){gl_FragColor=vec4(vCol,materialBlend/.45*(.40+.25*uWeather.z+.17*uState.x)*sin(3.14159*uv.y));return;}
 if(mat==45.){
   float r=length(uv*2.-1.);if(r>=1.)discard;
   vec2 rel=vWorld.xz-uCar.xz;float ahead=dot(rel,uSpot.xy),side=abs(dot(rel,vec2(-uSpot.y,uSpot.x)));
   float dark=clamp(max(uState.z+.38*uState.y,uWeather.w),0.,1.);
   float beam=sat(.70*(headBeamAir(uHeadA,vWorld,0.)+headBeamAir(uHeadB,vWorld,1.)));
   float strength=clamp(dark*beam,0.,1.);
   if(strength<.015)discard;
   gl_FragColor=vec4(vec3(.73,.85,1.)*vCol,materialBlend/.45*strength*pow(1.-r,1.7));return;
 }
 if(mat==41.){
   float r=length(uv*2.-1.);
   if(r>=1.)discard;
   float a=materialBlend/.45;
   float falloff=pow(max(0.,1.-r),2.6);
   vec3 tint=mix(vCol,vec3(1.),.24*(1.-smoothstep(0.,.22,r)));
   gl_FragColor=vec4(tint,a*falloff);
   return;
 }
 float day=uState.x,dusk=uState.y,night=uState.z,winter=uState.w;
 vec3 p=vWorld,V=uEye-p;
 if(uRoadPass>.5&&dot(p,uRoadPlane.xyz)<uRoadPlane.w+.035)discard;
 float dist=length(V);
 V/=max(.001,dist);
 vec3 geo=safeUnit(vNormal,vec3(0.,1.,0.));
 // Upward terrain never flips when a camera grazes a hillside. Foliage is
 // translucent and two-sided: do not let faces switch abruptly at grazing angles.
 if(groundMat(mat))geo=geo.y<0.?-geo:geo;
 else if(foliageMat(mat))geo=safeUnit(vec3(geo.x*.38,max(.48,abs(geo.y)),geo.z*.38),vec3(0.,1.,0.));
 else if(dot(geo,V)<0.)geo=-geo;
 vec3 N=geo;
 float pixelFootprint=dist*max(.00065,uScenePixelAngle)/max(.14,abs(dot(geo,V)));
 vec3 R=reflect(-V,N);
 vec3 base=vCol;
 vec3 glow=vec3(0.);
 float shine=0.,skyLight=.0,opacity=1.;
 float specPower=40.,detail=1.-smoothstep(26.,115.,dist);
 vec3 specF0=vec3(.04);float pbrRough=.42,pbr=0.,clearCoat=0.;
 float roadWhite=0.;
 float leafThin=0.; // how much sunlight passes through this leaf
 vec2 g=p.xz;
 vec2 groveDelta=(g-vec2(-909.,-233.))/vec2(102.,96.);
 float grove=1.-smoothstep(.50,1.,dot(groveDelta,groveDelta));
 vec2 coldDelta=(g-vec2(-395.,-868.))/vec2(405.,235.),coldEast=(g-vec2(-155.,-855.))/vec2(220.,205.);
 vec2 redDelta=(g-vec2(-780.,-675.))/vec2(135.,116.),sandDelta=(g-vec2(806.,678.))/vec2(142.,112.);
 float coldA=1.-smoothstep(.16,1.,dot(coldDelta,coldDelta)),coldB=1.-smoothstep(.18,1.,dot(coldEast,coldEast));
 float powder=(coldA+coldB-coldA*coldB)*winter;
 float crimson=1.-smoothstep(.39,1.,dot(redDelta,redDelta));
 float sand=1.-smoothstep(.39,1.,dot(sandDelta,sandDelta));
 vec2 toCar=g-uCar.xz;
 float along=dot(toCar,uSpot.xy),side=abs(dot(toCar,vec2(-uSpot.y,uSpot.x)));
 if(mat==1.){
   vec4 turf=sampleSurface(g*.23);
   float patch=noise(g*.108)*.68+turf.a*.32;
   float clumps=noise(g*2.28);
   vec3 groundTex=albedoDetail(g*.28,vec2(1.,0.),detail);
   float groundGrain=clamp(luminance(groundTex),.17,.88);
   float field=noise(g*.038);
   base=uGrass*(.43+patch*.49+clumps*.29+field*.16+(turf.r-.5)*.26*detail);
   base*=1.+(groundGrain-.5)*detail*.85;
   if(uAtlasReady>.5&&uBudget<2.)base*=mix(vec3(1.),clamp(groundTex/max(.16,groundGrain),.66,1.35),detail*.42*(1.-night*.72));
   base=mix(base,base*vec3(1.13,1.02,.79),smoothstep(.50,.79,field)*.28*(1.-winter));
   base=mix(base,vec3(.28,.23,.13),(1.-smoothstep(.04,.22,patch))*.33*(1.-winter));
   base=mix(base,vec3(.90,.938,.978),winter*(.62+.34*smoothstep(.22,.62,patch)));
   // Exposed strata on real slopes and alpine snow above the tree line.
   float slope=1.-abs(N.y),strata=noise(vec2(g.x*.055+g.y*.022,p.y*.32))*.68+noise(g*.21)*.32;
   float rock=smoothstep(.085,.27,slope)*smoothstep(16.,51.,p.y)*(.50+.50*smoothstep(.26,.71,strata));
   float alpine=smoothstep(77.,122.,p.y+12.*(strata-.5))*(1.-smoothstep(.32,.68,slope));
   vec3 stone=mix(vec3(.26,.29,.29),vec3(.54,.53,.49),strata);
   stone*=.82+.18*noise(vec2(g.x*.22,p.y*2.5))*detail;
   base=mix(base,stone,rock);
   base=mix(base,vec3(.86,.90,.94)*(.83+.17*strata),alpine*(.47+.50*winter));
   vec3 leafBed=mix(vec3(.22,.095,.036),vec3(.51,.205,.066),clumps);
   vec3 groveBed=mix(mix(vec3(.37,.22,.22),leafBed,uSeasons.z),vec3(.20,.32,.13),uSeasons.y);
   base=mix(base,groveBed,grove*(.34+.27*patch)*(1.-winter)*(.38+.62*(uSeasons.x+uSeasons.z)));
   float growth=noise(g*.047+vec2(25.,39.)), meadow=noise(g*.31)*.65+noise(g*.73)*.35;
   base=mix(base,base*mix(vec3(.66,.87,.62),vec3(1.27,1.12,.76),meadow),smoothstep(.30,.72,growth)*.56*(1.-winter));
   float urban=step(161.,g.y)*(1.-step(584.,g.y))*step(-501.,g.x)*(1.-step(340.,g.x));
   float moss=mossCoverage(g,patch,clumps)*(1.-winter*.96)*(1.-sand)*(1.-alpine)*(1.-rock*.75)*(1.-urban*.74);
   float mossFibre=(detail>.12&&uBudget<2.?noise(g*15.):clumps)*.58+turf.r*.42;
   vec3 humus=mix(vec3(.115,.100,.062),vec3(.285,.245,.145),turf.a);
   base=mix(base,humus, (1.-smoothstep(.27,.50,meadow))*.46*(1.-winter)*(1.-sand)*(1.-rock)*(1.-urban*.60));
   base=mix(base,mossTint(turf.a,mossFibre,uSeasons.z)*(.68+.40*turf.r),smoothstep(.18,.70,moss)*.90);
   N=reliefXZ(N,turf,detail*moss*.32);
   float ripple=.5+.5*sin(g.x*1.34+g.y*.61+noise(g*.17)*6.);
   vec3 dune=vec3(.72,.59,.36)*(.81+.17*turf.r+.11*ripple);
   base=mix(base,dune,sand*(1.-winter*.32));
   base=mix(base,vec3(.90,.955,.99)*(.89+.11*patch+.05*clumps),powder*.98);
   N=normalize(N+vec3(.075*cos(g.x*1.34+g.y*.61),0.,.036*cos(g.x*1.34+g.y*.61))*sand*detail);
   // Snow fills the grass relief; broad wind drifts take its place.
   float snowFill=max(winter*.90,powder*.87);
   if(detail>.04&&uBudget<2.)N=reliefXZ(N,turf,detail*.40*(1.-snowFill*.85));
   N=photoNormal(N,g*.28,vec2(1.,0.),detail,.40*(1.-snowFill),0.);
   if(winter>.05&&uBudget<2.){
     vec2 wind=vec2(g.x*.82+g.y*.57,g.y*.82-g.x*.57)*vec2(.16,.42);
     float h0=noise(wind),hx=noise(wind+vec2(.35,0.)),hz=noise(wind+vec2(0.,.35));
     N=safeUnit(N+vec3(h0-hx,0.,h0-hz)*winter*.42*(1.-smoothstep(60.,150.,dist)),geo);
     base*=1.-winter*.055*(1.-h0);
   }
   N=safeUnit(mix(N,geo,powder*.72),geo);
 }else if(mat==2.||mat==3.||mat==16.||mat==47.||mat==77.){
   float gravel=roadGravel;
   // Both frequency bands keep independent, world-anchored UVs; mixing
   // the scale would sweep/misalign them at a blended junction.
   vec4 surface=gravel>.999?sampleSurface(g*.40):sampleSurface(g*.92);
   if(gravel>.001&&gravel<.999)surface=mix(surface,sampleSurface(g*.40),gravel);
   float gravelAA=1.-smoothstep(.018,.115,pixelFootprint);
   float asphaltAA=1.-smoothstep(.020,.145,pixelFootprint);
   float asphaltDetail=detail*asphaltAA;
   float gravelDetail=detail*mix(asphaltAA,gravelAA,gravel);
   vec2 tex=surface.rg;
   float macro=noise(g*.16);
   vec2 asphaltUV=g*.54;
   // A bounded height-parallax offset at grazing view angles, only at
   // high detail. Road geometry and painted lines remain on the true surface.
   if(uBudget<1.5&&gravel<.999&&dist<25.&&uNormalStrength>.01){
     asphaltUV-=V.xz/max(.32,abs(V.y))*(surface.r-.44)*.026*asphaltDetail*uNormalStrength;
   }
   vec3 photo=gravel>.999?vec3(.5):mix(vec3(.5),albedoDetail(asphaltUV,vec2(0.,0.),asphaltDetail),asphaltAA);
   if(gravel>.001)photo=mix(photo,mix(vec3(.5),albedoDetail(g*.40,vec2(1.,0.),detail),gravelAA),gravel);
   float aggregate=surface.r-.48;
   float shoulders=noise(g*.57+vec2(39.,-21.));
   float chipped=detail>.12&&uBudget<2.?noise(g*17.4+vec2(6.,23.)):surface.r;
   float grit=aggregate*.16+(surface.a-.5)*.11+(macro-.5)*.083+(luminance(photo)-.45)*detail*.28;
   grit+=(chipped-.5)*gravelDetail*.047;
   float edge=abs(uv.x);
   if(detail>.04)N=reliefXZ(N,surface,gravelDetail*mix(.18,.30,gravel));
   // Blend sampled normals, never the atlas cell coordinates. Sliding
   // between cells samples the unrelated atlas seam instead of either material.
   vec3 roadNormal=N;
   if(gravel<.999)N=photoNormal(roadNormal,asphaltUV,vec2(0.,0.),asphaltDetail,.22*(1.-.45*uWeather.x),0.);
   if(gravel>.001){
     vec3 dirtNormal=photoNormal(roadNormal,g*.40,vec2(1.,0.),gravelDetail,.34*(1.-.45*uWeather.x),0.);
     N=gravel>.999?dirtNormal:safeUnit(mix(N,dirtNormal,gravel),roadNormal);
   }
   R=reflect(-V,N);
   vec3 gravelBase=vec3(0.),gravelNormal=N,commonNormal=N;
   float gravelShine=.034,gravelPower=19.;
   if(gravel>.001){
     float wander=(macro-.5)*.14+(surface.a-.5)*.075;
     float rut=(1.-smoothstep(.034,.19,abs(abs(uv.x)-.37+wander)))*(1.-junctionBlend);
     float shoulder=smoothstep(.55,1.02,edge)*(1.-junctionBlend*.74);
     base=vec3(.43,.306,.204)+vec3(grit-.065);
     base*=1.-.32*rut+.22*shoulder;
     base=mix(base,base*vec3(.70,.78,.76),smoothstep(.52,.78,shoulders)*rut*.42);
     N=safeUnit(N+vec3((surface.g-.5)*.16,0.,(surface.b-.5)*.14)*(1.-smoothstep(22.,65.,dist))*(.22+.44*gravel)*gravelAA,geo);
     R=reflect(-V,N);
     base+=vec3(.11,.09,.065)*smoothstep(.58,.82,surface.r)*gravelDetail*.55;
     base=mix(base,vec3(.36,.245,.155)+vec3((surface.r-.5)*.075),smoothstep(.79,1.03,edge+.12*(surface.a-.5))*(1.-junctionBlend*.84));
     shine=.034;specPower=19.;
     gravelBase=base;gravelNormal=N;
   }
   if(gravel<.999){
     N=commonNormal;R=reflect(-V,N);
     base=vec3(.194,.198,.202)+vec3(grit-.047);
     // Broad resurfaced sections, smaller repair islands and weathered seams.
     float repair=noise(g*vec2(.071,.017));
     float repairFine=uBudget>=2.?surface.a:noise(g*.68+vec2(18.,-7.));
     float repairMask=smoothstep(.50,.62,repair*.65+repairFine*.35);
     base=mix(base,base*vec3(.65,.70,.74),repairMask*.68);
     float wearPatch=smoothstep(.42,.73,macro*.60+surface.a*.40);
     base*=.91+.17*wearPatch;
     base*=.93+.15*smoothstep(.24,.74,macro);
     float sealed=detail>.10&&uBudget<2.?1.-smoothstep(.010,.042,abs(noise(g*.54+vec2(17.,4.))-.5)):0.;
     float hairline=sealed*smoothstep(.58,.79,shoulders)*(1.-repairMask*.68);
     base=mix(base,vec3(.075,.073,.072)*(1.+aggregate*.24),hairline*detail*.32);
     float grooves=(mat==16.?0.:1.-smoothstep(.027,.14,abs(edge-.36)))*(1.-junctionBlend);
     base*=1.-.21*grooves+.065*macro;
     float shoulderDust=(mat==16.?0.:smoothstep(.73,.96,edge))*(.25+.75*surface.a)*(1.-junctionBlend*.75);
     base=mix(base,base*vec3(1.36,1.25,1.08),shoulderDust*.43);
     if(mat!=16.&&mat!=47.){
       float shoulderMoss=smoothstep(.95,1.025,edge+(.5-shoulders)*.085)*mossCoverage(g,macro,surface.a)*(1.-winter)*(1.-sand);
       base=mix(base,mossTint(surface.a,chipped,uSeasons.z)*.80,shoulderMoss*.65*(1.-junctionBlend*.88));
     }
     float wet=clamp(.022+.055*night+.035*dusk+uWeather.x*.91,0.,1.);
     // Road surfaces use a dedicated planar image of the real street.
     // A vehicle's local cube map must never be projected across every road.
     vec3 sky=mix(mix(uMist,uSky,smoothstep(.0,.78,max(.0,R.y))),vec3(.19,.23,.29),uWeather.w);
     sky+=vec3(1.,.82,.63)*pow(max(0.,dot(R,uSun)),52.)*(.21+.6*day);
     float fresnel=.036+.77*pow(1.-sat(dot(N,V)),4.);
     float puddle=smoothstep(.40,.76,macro*.62+shoulders*.23+surface.a*.15);
     // Standing water collects in the hollows once the road is really wet.
     puddle=max(puddle*.80,smoothstep(.50,.63,macro*.58+shoulders*.30+surface.a*.12)*smoothstep(.30,.80,uWeather.x));
     float polish=wet*(.09+fresnel*.80)*(.22+puddle*.92);
     base*=1.-wet*(.16+puddle*.15);
     base+=sky*polish*.26;
     if(uRoadOn>.5){
       vec4 m=uRoadVP*vec4(p,1.);
       vec2 suv=m.xy/max(.001,m.w)*.5+.5;
       float edgeFade=smoothstep(.0,.045,min(min(suv.x,suv.y),min(1.-suv.x,1.-suv.y)));
       float planeFade=1.-smoothstep(.16,1.35,abs(dot(p,uRoadPlane.xyz)-uRoadPlane.w));
       float normalFade=smoothstep(.91,.997,abs(dot(normalize(vNormal),uRoadPlane.xyz)));
       float locality=1.-smoothstep(52.,145.,length(toCar));
       if(m.w>0.&&edgeFade>0.&&planeFade>0.&&locality>0.){
         vec2 blur=(surface.gb-.5)*vec2(.015,.008)*(1.-puddle*.69);
         vec3 a=texture2D(uRoadMirror,clamp(suv+blur,.002,.998)).rgb;
         vec3 b=uBudget>.5?a:texture2D(uRoadMirror,clamp(suv-blur,.002,.998)).rgb;
         vec3 refl=(a+b)*.5;
         #ifdef FINE_MIRRORS
         {
           // Rough asphalt stretches the picture, puddles keep it clear.
           float smear=(.020+.012*surface.r)*(1.-puddle*.92);
           for(int k=0;k<4;k++){float o=(float(k)-1.5)*.5;refl+=texture2D(uRoadMirror,clamp(suv+vec2(blur.x*o*1.6,smear*o),.002,.998)).rgb;}
           refl*=.2;
         }
         #endif
         float f=polish*edgeFade*planeFade*normalFade*locality;
         // Reflection is additive with Fresnel and local surface roughness.
         glow+=refl*f*(.62+night*.34);
       }
     }
     base=mix(base,vec3(.58,.62,.66),mat==77.?0.:winter*.26);
     shine=.07+wet*.36;specPower=18.;
     if(mat==2.||mat==47.||mat==77.){
       // Derivative-based footprint where supported; the conservative
       // screen-space estimate remains available on older WebGL devices.
       vec2 roadPixel=vec2(pixelFootprint*.13,pixelFootprint);
       #ifdef ROAD_DERIVATIVES
       roadPixel=vec2(fwidth(uv.x),fwidth(uv.y));
       #endif
       roadPixel=clamp(roadPixel,vec2(.004,.024),vec2(.36,24.));
       float wear=mix(.49,.87,smoothstep(.32,.65,surface.r+surface.a*.12));
       wear*=1.-smoothstep(.65,.94,chipped)*detail*.20;
       wear=mix(wear,.72,smoothstep(.018,.14,pixelFootprint))*(1.-junctionBlend);
       float line=roadBand(edge,motorwayPaint?.921:.86,motorwayPaint?.0065:.012,roadPixel.x)*wear;
       if(openEdge)line*=slipPaint?0.:roadDash(uv.y/6.,.50,roadPixel.y/6.);
       base=mix(base,vec3(.93,.89,.79),line);
       float centre=roadBand(uv.x,0.,.012,roadPixel.x)*roadDash(uv.y/8.5,.45,roadPixel.y/8.5)*wear;
       if(motorwayPaint||slipPaint)centre=0.;
       base=mix(base,vec3(.99,.69,.25),centre);
       if(motorwayPaint){
         // 0.7 m median edge and lane lines at 4.2 m and 7.7 m of 12.2 m.
         float lanes=(roadBand(edge,.344,.0065,roadPixel.x)+roadBand(edge,.631,.0065,roadPixel.x))*roadDash(uv.y/14.,.40,roadPixel.y/14.);
         base=mix(base,vec3(.98,.98,.95),lanes*wear*(1.-junctionBlend));
         base=mix(base,vec3(.98,.80,.36),roadBand(edge,.058,.0075,roadPixel.x)*wear*(1.-junctionBlend));
         base=mix(base,base*.72+vec3(.035,.04,.045),(1.-smoothstep(.044,.050,edge))*(1.-junctionBlend));
       }else if(mat==47.&&!slipPaint){
         float lanes=roadBand(edge,.45,.010,roadPixel.x)*roadDash(uv.y/12.,.42,roadPixel.y/12.);
         base=mix(base,vec3(.98,.98,.95),lanes*(1.-junctionBlend));
         base=mix(base,vec3(.98,.89,.66),roadBand(uv.x,0.,.021,roadPixel.x)*(1.-junctionBlend));
       }
       base=mix(base,vec3(.5,.47,.43),smoothstep(.91,.94,edge)*(1.-junctionBlend)*(openEdge?0.:1.));
       base=mix(base,mat==47.?vec3(.39,.41,.43):uGrass*.91,smoothstep(.97,1.03,edge+tex.g*.04)*(1.-junctionBlend)*(openEdge?0.:1.));
       if(crosswalkPaint){
         float bars=roadDash((uv.x+.07)/.235+.405,.405,roadPixel.x/.235)*roadBand(uv.x,0.,.778,roadPixel.x);
         base=mix(base,vec3(.86,.87,.82),bars*(.70+.22*wear)*(1.-junctionBlend*.40));
       }
       if(circuitPaint){
         float kerb=roadBand(edge,.93,.05,roadPixel.x)*(1.-junctionBlend);
         float pattern=roadDash(uv.y/8.,.50,roadPixel.y/8.);
         base=mix(base,mix(vec3(.70,.065,.078),vec3(.87,.89,.87),pattern),kerb);
       }
       if(rumblePaint&&!openEdge&&!motorwayPaint){
         float rumble=roadBand(edge,.963,.012,roadPixel.x)*roadDash(uv.y/6.,.50,roadPixel.y/6.)*(1.-junctionBlend);
         base=mix(base,vec3(.84,.82,.72),rumble);
       }
     }
     if(gravel>.001){base=mix(base,gravelBase,gravel);N=safeUnit(mix(N,gravelNormal,gravel),geo);R=reflect(-V,N);shine=mix(shine,gravelShine,gravel);specPower=mix(specPower,gravelPower,gravel);glow*=1.-gravel;}
     float city=smoothstep(130.,215.,p.z)*(1.-smoothstep(220.,340.,p.x));
     float smear=pow(.5+.5*sin(dot(g,vec2(.76,.038))+tex.r*.72),9.)*.85;
     glow+=city*(night+.15*dusk)*sky*.016*smear;
   }
   // Snow follows the real world position and the continuous carriageway
   // edge, never the default triangle UV. Paired lanes dissolve into
   // irregular compacted snow across the entire crossing.
   float roadSnow=mat==77.?0.:clamp(max(winter,uAtmosphere.z*.92),0.,1.);
   if(roadSnow>.005){
     float straightTracks=1.-smoothstep(.035,.14,min(abs(edge-.24),abs(edge-.64)));
     float crossing=mat==16.?1.:junctionBlend;
     float tracks=straightTracks;
     if(crossing>.001){float patchTracks=smoothstep(.23,.77,noise(g*.25+vec2(12.8,7.4))*.65+macro*.35)*.55;tracks=mix(straightTracks,patchTracks,crossing);}
     float drifts=smoothstep(.20,.78,macro*.62+shoulders*.22+surface.a*.16);
     float snowEdge=mat==16.?0.:smoothstep(.68,.96,edge);
     float white=roadSnow*(.27+.46*drifts+.20*snowEdge)*(1.-tracks*(mat==47.?.69:.52));
     if(mat==47.)white*=.83;
     // Gravel remains a properly snow-covered rally in winter. Snow is
     // integrated into the same road material, with compacted tyre ruts.
     float packedSnow=roadSnow*(.79+.13*drifts+.08*snowEdge)*(1.-tracks*.28);
     white=clamp(mix(white,packedSnow,gravel),0.,.96);
     base=mix(base,vec3(.86,.92,.97)*(.94+.06*surface.r),white);
     roadWhite=white;
     // Snow buries high-frequency gravel/asphalt normal detail.
     N=safeUnit(mix(N,geo,white*.76),geo);R=reflect(-V,N);
     glow*=1.-white*.78;shine=mix(shine,.15,white);
   }
 }else if(mat==76.){
   vec4 gravel=sampleSurface(g*2.8);base*=.68+.54*gravel.r+.24*gravel.a;
   base=mix(base,vec3(.72,.79,.84),max(winter,uAtmosphere.z)*.55);
   shine=.075+uWeather.x*.24;specPower=24.;N=reliefXZ(N,gravel,.22*detail);
 }else if(mat==4.||mat==18.||mat==36.||mat==68.||mat==42.||mat==43.||(mat>=69.&&mat<=73.)||mat==78.||mat==79.){
   bool deciduous=mat==4.||mat==18.,evergreen=mat==36.||mat==68.,bush=mat==42.||mat==43.;
   bool card=mat==18.||mat==68.||mat==43.||mat>=69.;
   vec4 plant=card?samplePlant(mat,uv):vec4(.70,.45,.50,1.);
   float flowers=deciduous?smoothstep(.58,.85,vCol.g)*uSeasons.x:0.;
   if(mat==18.&&flowers>.01)plant=mix(plant,samplePlant(74.,uv),flowers);
   float threshold=mix(.33,.235,smoothstep(35.,145.,dist));
   if(deciduous)threshold+=uSeasons.w*.36*(1.-crimson*.40);
   if(plant.a<threshold||(mat>=69.&&(winter>.85||powder>.65)))discard;
   float variation=.90+.18*noise(g*.18+vec2(p.y*.10,p.y*.04));
   vec3 tint;
   if(deciduous){
     float blossom=clamp((vCol.g-.34)*1.43,0.,.93);
     tint=mix(uLeaf,uPetal,blossom*(1.-uSeasons.x*.70));
     tint=mix(tint,uPetal,clamp(flowers*.52+smoothstep(.57,.89,plant.b)*flowers*.62,0.,1.));
     tint=mix(tint,mix(vec3(.39,.068,.042),vec3(.86,.29,.082),plant.g),max(crimson*.91,grove*uSeasons.z*.90)*(1.-winter*.18));
     tint=mix(tint,vec3(.96,.70,.79),grove*uSeasons.x*.44);
   }else if(evergreen){
     tint=vCol*mix(vec3(.79,.95,1.01),vec3(1.14,1.12,.84),plant.g)*1.32;
     tint=mix(tint,vec3(.84,.89,.93),winter*smoothstep(.25,.80,plant.r)*.81);
   }else {
     vec3 darkLeaf=mix(vec3(.15,.28,.16),vec3(.22,.36,.22),plant.g);
     vec3 herb=mix(vec3(.20,.36,.18),vec3(.48,.56,.24),plant.g);
     if(mat==69.)herb=mix(vec3(.13,.29,.15),vec3(.37,.53,.22),plant.g);
     if(mat==70.)herb=mix(vec3(.19,.33,.22),vec3(.42,.57,.33),plant.g);
     if(mat==71.)herb=mix(uGrass*vec3(.50,.70,.40),uGrass*vec3(1.02,1.20,.60),plant.g);
     if(mat==72.)herb=mix(vec3(.16,.30,.17),vec3(.41,.49,.23),plant.g);
     tint=bush?mix(darkLeaf,uGrass*.85,.28):herb;
     tint=mix(tint,vec3(.48,.33,.16),uSeasons.z*(mat==71.?.64:.36));
     tint=mix(tint,vec3(.64,.11,.066),crimson*(bush?.62:.15));
     if(mat==73.||mat==78.||mat==79.){
       vec3 petals=mat==78.?mix(vec3(.88,.91,.85),vec3(.97,.96,.87),plant.g):mat==79.?mix(vec3(.40,.23,.74),vec3(.83,.53,.90),plant.g):mix(vec3(.92,.53,.66),vec3(.97,.76,.83),plant.g);
       tint=mix(tint,petals,smoothstep(.80,.90,plant.b));
       tint=mix(tint,vec3(.94,.72,.22),smoothstep(.67,.78,plant.b)*(1.-smoothstep(.80,.87,plant.b)));
     }
     if(mat==71.)tint=mix(tint,vec3(.62,.60,.34),smoothstep(.65,.78,plant.b)*.6);
     tint=mix(tint,vec3(.78,.82,.84),winter*.63);
   }
   // Baked leaf shading and veins vary between leaves but stay stable in LOD.
   float stem=1.-smoothstep(.17,.36,plant.b);
   base=mix(tint,vec3(.28,.23,.18),stem*.85)*(.45+plant.r*.88)*variation*(evergreen?1.:.72+.40*vCol.r);
   if(mat>=69.)base*=.73+.27*smoothstep(.02,.76,uv.y);
   N=normalize(mix(N,vec3(N.x*.46,max(.23,abs(N.y)),N.z*.46),card?.48:.17));
   skyLight=.105;shine=mat==70.?.055:.021;specPower=19.;
   // Stems block light, bright leaf areas are thin, needles are dense.
   leafThin=(1.-stem)*(card?.55+.45*plant.r:.55)*(evergreen?.38:bush?.70:1.)*(1.-winter*.78)*(1.-powder*.7);
 }else if(mat==63.||mat==64.){
   float cut=mat==63.?fernSilhouette(uv):groundLeafSilhouette(uv);
   if(cut<0.||winter>.85||powder>.65)discard;
   float blade=abs(uv.x*2.-1.),rib=1.-smoothstep(.023,.12,blade);
   float vein=1.-smoothstep(.04,.15,abs(fract(uv.y*(mat==63.?10.5:5.5)-blade*.79)-.5));
   float fleck=noise(g*12.+uv*11.);
   vec3 fern=mix(vec3(.10,.22,.083),vec3(.31,.50,.17),uv.y*.61+fleck*.39);
   fern=mix(fern,vec3(.42,.35,.13),uSeasons.z*.52);
   base=fern*(.73+.51*vCol.r)*(.77+.22*uv.y+.17*fleck)+vec3(.095,.12,.046)*(rib*.78+vein*.19);
   base=mix(base,vec3(.71,.77,.79),winter*.52);
   skyLight=.14;shine=.017;specPower=12.;leafThin=.75*(1.-rib*.55);
 }else if(mat==38.){
   vec4 stone=sampleSurface(g*.42);
   vec2 cell=fract(g*1.32+vec2(step(.5,fract(g.y*.66))*.5,0.));
   float seam=1.-smoothstep(.022,.064,min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y)));
   base*=.70+.30*stone.r+.11*stone.a-.18*seam;
   float moss=mossCoverage(g,stone.a,stone.r)*(1.-winter)*(.14+.62*seam);
   base=mix(base,mossTint(stone.a,stone.r,uSeasons.z)*.72,moss);
   base=mix(base,vec3(.82,.88,.95),winter*.52);
   if(detail>.04)N=reliefXZ(N,stone,.32*detail);
   shine=.07;
 }else if(mat==37.||mat==44.){
   vec2 q=vec2(p.x+p.z*.75,p.y);
   float bark=noise(q*vec2(22.,2.7));
   vec4 wood=sampleSurface(q*vec2(.89,.13));
   base*=.49+.56*bark+.22*wood.r;
   float moss=mossCoverage(q,wood.a,bark)*(1.-winter)*(.24+.76*(1.-smoothstep(.4,2.1,vPanel.y)));
   base=mix(base,mossTint(wood.a,bark,uSeasons.z)*.78,moss*.68);
   base*=1.+(luminance(albedoDetail(q*vec2(.44,.18),vec2(1.,1.),detail))-.5)*detail*.75;N=reliefWall(N,wood,.58*detail);N=photoNormal(N,q*vec2(.44,.18),vec2(1.,1.),detail,.48,1.);
 }else if(mat==5.)base=mix(base,vec3(.76,.84,.89),winter*smoothstep(.08,.9,N.y));
 else if(mat==6.)glow+=base*(.20+night*1.22+dusk*.28+uStudio*.30);
 else if(mat==122.){shine=.30;specPower=34.;} // satin aircraft paint
 else if(mat==120.)glow+=base*1.05; // workshop tubes, lit all day
 else if(mat==121.)glow+=base*(.30+.22*night); // walls lit by them
 else if(mat==7.)glow+=base*(.13+night*.78+dusk*.20+uStudio*.22);
 else if(mat>=124.&&mat<=127.){
   // Rim surfaces: 124 lacquer, 125 brushed metal, 126 candy, 127 colour shift.
   float f=pow(1.-sat(dot(N,V)),5.),facing=sat(dot(N,V)),radius=length(vPanel.yz);
   vec3 tint=base;float metal=mat==124.?0.:mat==125.?.92:.62;
   pbr=1.;pbrRough=mat==124.?.12:mat==125.?.42:.18;clearCoat=mat==125.?0.:.72;
   if(mat==125.){
     float line=noise(vec2(radius*900.,atan(vPanel.z,vPanel.y)*1.6))*.5+noise(vec2(radius*2100.,3.))*.5;
     tint*=.83+.32*mix(.5,line,1.-smoothstep(3.,11.,dist));
   }else if(mat==126.){
     float spark=step(.90,hash(floor(vPanel.yz*720.)))*(1.-smoothstep(1.5,6.,dist));
     tint=mix(tint*tint*1.25,tint,facing)+tint*spark*.55;
   }else if(mat==127.)tint=mix(tint,mix(vec3(.10,.82,.78),vec3(.72,.16,.95),smoothstep(.25,.95,facing)),.62);
   vec3 mirror=reflection(R,day,dusk,pbrRough);
   specF0=mix(vec3(.045),max(vec3(.10),tint),metal);
   base=tint*(1.-metal*.72);
   glow+=mirror*(specF0+(1.-specF0)*f)*(mat==125.?.62:.80)+mirror*clearCoat*(.04+.22*f)+tint*(.02+.03*night);
   shine=mat==125.?.55:.95;specPower=mat==125.?34.:150.;
 }
 else if(mat==8.||mat==9.||mat==10.||mat==39.||mat==40.){
   float f=pow(1.-sat(dot(N,V)),5.);
   bool painted=mat==8.||mat==39.||mat==40.;
   float finish=mat==39.?uAccentFinish:mat==40.?uTrimFinish:uFinish;
   float rough=finish==1.?.80:finish==2.?.20:finish==3.?.06:finish==4.?.55:finish==5.?.14:.30;
   // Tiny orange-peel normal variation prevents the plastic-perfect look;
   // high frequency is faded before it can sparkle at racing distances.
   if(painted&&uVehicle>.5&&finish!=1.&&uBudget<1.5&&dist<8.){
     vec2 flake=vPanel.xz*135.+vPanel.y*vec2(147.,93.);
     vec2 micro=vec2(noise(flake),noise(flake+31.))-.5;
     N=normalize(N+vec3(micro.x,.13*(micro.x+micro.y),micro.y)*.037*(1.-smoothstep(3.,8.,dist)));
     R=reflect(-V,N);
   }
   vec3 reflectTint=reflection(R,day,dusk,painted?rough:mat==9.?.08:.17);
   if(painted){
     vec3 paint=mat==40.?uTrimPaint:mat==39.&&uLivery<.5?uAccent:wrapPaint(vPanel,uPaint);
     if(finish==5.)paint=mix(paint,mix(vec3(.12,.87,.75),vec3(.76,.13,.95),smoothstep(.05,.92,f)),.70);
     if(uVehicle>.5){
       if(uFreePaintOn>.5||uBrushPreview.w>0.){vec4 ink=freePaintLayer(vPanel,normalize(vPanelNormal));paint=mix(paint,ink.rgb,ink.a);}
     }
     if(finish==4.){
       vec2 q=vPanel.xz*135.+vPanel.xy*110.;
       float carbon=step(.5,fract(q.x+step(.5,fract(q.y))*.5));
       paint=mix(vec3(.055,.064,.075),paint*.29,carbon*.52);
     }
     float metal=finish==2.?.38:finish==3.?.96:0.;
     if(finish==2.){paint*=.96+.07*noise(vPanel.xz*90.);reflectTint=mix(reflectTint,vec3(dot(reflectTint,vec3(.299,.587,.114))),uStudio>.5?.65:.30);}
     pbr=1.;pbrRough=rough;
     specF0=mix(vec3(.045),max(vec3(.12),paint),metal);
     clearCoat=finish==1.||finish==4.?0.:finish==3.?.10:.68;
     vec3 fresnel=specF0+(1.-specF0)*f;
     base=paint*base*(.92+.055*N.y)*(1.-metal)*(finish==1.?1.1:1.);
     // A smooth clear coat above the paint: sharp picture, strong at the edge.
     #ifdef FINE_MIRRORS
     // One read with the sharper level serves the coat of the own car.
     vec3 coatTint=mix(reflectTint,textureCube(uEnv,R,.1).rgb,step(.3,clearCoat)*step(distance(p,uCar),4.2)*step(.5,uReflect)*.9);
     glow+=reflectTint*fresnel*(1.-rough*.52)+coatTint*(vec3(.08+.42*f))*clearCoat;
     #else
     glow+=reflectTint*(fresnel*(1.-rough*.52)+vec3(.045+.26*f)*clearCoat);
     #endif
     glow+=paint*(.025+.040*night)*(1.-metal);
     shine=mix(.61,1.08,metal)*(1.-.65*rough);specPower=mix(190.,25.,rough);
     if(uVehicle>.5&&finish!=1.&&finish!=4.){
       float coat=pow(1.-sat(dot(N,V)),5.);
       glow+=reflectTint*coat*.04;
       if(uBudget<1.5&&dist<9.&&finish==2.)base*=.985+.03*noise(vPanel.xy*225.);
     }
     // Individual droplets follow panel coordinates; their narrow reflected rim and dark core read as beads.
     if(max(uWeather.x,uWear.y)>.08&&uBudget<2.&&uParams.x>=1.&&dist<28.){
       vec2 ds=vPanel.xz*57.+vec2(vPanel.y*83.,vPanel.y*18.);vec2 cell=floor(ds);
       vec2 droplet=fract(ds)-vec2(.5+.20*(hash(cell)-.5),.5+.18*(hash(cell+11.)-.5));
       float rad=length(droplet*vec2(1.,.72)),chance=step(hash(cell+3.),max(uWeather.x,uWear.y)*.48);
       float rim=(1.-smoothstep(.13,.23,rad))*smoothstep(.05,.13,rad)*chance;float core=(1.-smoothstep(.05,.16,rad))*chance;
       base*=1.-core*.21;glow+=reflectTint*rim*.22+vec3(.93,.96,1.)*rim*max(0.,dot(N,uSun))*.095;
     }
   }else if(mat==9.){
     pbr=1.;pbrRough=.095;specF0=vec3(.055);clearCoat=.25;
     float windowDepth=smoothstep(.72,1.35,vPanel.y);
     base*=.52+windowDepth*.20;glow+=reflectTint*(.24+.69*f);shine=.52;specPower=140.;
     if(uVehicle>.5){base=mix(base,uWindowColor.rgb*.53,.83)*(1.-uWindowColor.a*.65);glow*=mix(.95,.42,uWindowColor.a);}
   }else{
     pbr=1.;pbrRough=.18;specF0=vec3(.62,.66,.71);glow+=reflectTint*.65;base*=.48;shine=1.1;specPower=80.;
   }
 }else if(mat==11.){
   float led=.76+.24*noise(vPanel.xy*95.);
   base*=.86;glow+=base*led*(.28+.66*night+.36*uStudio+uBrake*1.51);
   shine=.19;specPower=62.;
 }else if(mat==123.){
   // Infinity mirror: lit frames between two mirrors, repeated into the depth.
   // vPanel-like data: uv = position in metres, vCol = half width, half height, rear flag.
   vec3 T=normalize(cross(vec3(0.,1.,0.),N)),B=cross(N,T);vec2 look=vec2(dot(V,T),dot(V,B))/max(.28,dot(N,V)),size=vCol.xy;
   float sum=0.,soft=.0016+.00075*length(vWorld-uEye),fade=1.;
   for(int i=1;i<9;i++){
     float k=float(i);vec2 q=(uv-look*k*.030)/(1.-k*.088),a=abs(q)-size+.022;
     float d=abs(length(max(a,0.))+min(max(a.x,a.y),0.)-.022);
     fade*=.80;sum+=fade*(1.-smoothstep(.0035,.0035+soft,d))*step(-size.x-.01,uv.x-look.x*k*.030);
   }
   float glassTint=uLampTune.z,back=step(.5,vCol.b);
   vec3 tint=glassTint<.5?vec3(.78,.93,1.):glassTint<1.5?vec3(.55,.62,.72):glassTint<2.5?vec3(1.,.66,.24):glassTint<3.5?vec3(.42,.74,1.):vec3(.78,.42,1.);
   base=vec3(.012,.016,.021);
   glow+=mix(tint*(.85+max(night,uWeather.w)*.95)*(.62+.36*uLampTune.w),vec3(1.,.10,.13)*(.58+.62*night+uBrake*1.25),back)*sum;
   shine=.55;specPower=120.;
 }else if(mat==12.){
   float pattern=uLampTune.x;vec3 tint=pattern<.5?vec3(1.):pattern<1.5?vec3(.65,.86,1.):pattern<2.5?vec3(1.,.78,.36):vec3(.83,.93,1.);
   float led=uVehicle>.5?1.:pattern>6.5?.18+.82*(1.-smoothstep(.06,.17,abs(length(uv-.5)-.31))):pattern>5.5?.24+.76*max(step(.77,uv.y),step(.83,uv.x)):pattern>4.5?.25+.75*step(.28,fract(uv.x*7.))*step(.2,fract(uv.y*3.)):pattern>2.5?.28+.72*step(.30,fract(uv.x*4.)):1.;
   float glassTint=uLampTune.z;tint*=glassTint<.5?vec3(1.):glassTint<1.5?vec3(.62,.68,.76):glassTint<2.5?vec3(1.,.68,.27):glassTint<3.5?vec3(.56,.80,1.):vec3(.8,.48,1.);
   float lensRim=.82+.18*smoothstep(.25,.43,length(uv-.5));
   glow+=base*tint*led*lensRim*(.27+uStudio*.28+max(night,uWeather.w)*1.53)*(.62+.36*uLampTune.w);
   shine=.25;specPower=100.;
 }
 else if(mat==13.)glow+=uGlow*1.7;
 else if(mat==14.){
   // Concrete panel grid and recessed, reflective glass. Use the dominant
   // facade axis so texture scale is stable on all four walls.
   float axis=abs(N.x)>=abs(N.z)?p.z:p.x;
   vec2 q=vec2(axis*.43,p.y*.37);
   vec2 cell=fract(q),id=floor(q);
   vec4 wallTex=sampleSurface(vec2(axis,p.y)*.52);
   float streak=noise(vec2(axis*2.4,p.y*.31));
   float photo=luminance(albedoDetail(vec2(axis,p.y)*.32,vec2(0.,1.),detail));
   float concrete=.44+.35*wallTex.r+.14*wallTex.a+.17*streak+(photo-.5)*detail*.55;
   N=reliefWall(N,wallTex,.36*detail);
   if(abs(N.y)<.5)N=photoNormal(N,vec2(axis,p.y)*.32,vec2(0.,1.),detail,.36,1.);
   float joint=min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y));
   base*=concrete*(.68+.32*smoothstep(.016,.045,joint));
   if(abs(N.y)<.45){
     vec2 inset=abs(cell-vec2(.5,.54));
     float edge=max(inset.x/.40,inset.y/.37);
     float bevel=1.-smoothstep(.89,1.01,edge);
     base=mix(base,base*.43,bevel);
     if(edge<.87){
       float frame=step(.78,edge)+step(abs(cell.x-.5),.017)+step(abs(cell.y-.54),.014);
       float recess=smoothstep(.14,.30,cell.y)*smoothstep(.08,.17,cell.x);
       float lit=hash(id+floor(p.x*.04)+floor(p.z*.04)*17.);
       float skyRefl=smoothstep(.06,.91,cell.y);
       vec3 glass=mix(vec3(.026,.038,.049),env(reflect(-V,N),day,dusk)*.78+vec3(.049,.057,.066),skyRefl)*(.61+.39*lit);
       float lintel=1.-smoothstep(.0,.12,abs(cell.y-.83));
       glass*=1.-lintel*.19;
       float interior=step(.69,lit);
       glass=mix(glass,vec3(.27,.18,.09),night*interior*.72);
       float blind=step(.58,lit)*step(.5,fract(cell.y*17.));
       glass*=.83+.17*recess-.09*blind;
       base=mix(glass,vec3(.14,.17,.19),clamp(frame,0.,1.));
       glow+=interior*(1.-clamp(frame,0.,1.))*vec3(1.,.61,.27)*(.035+night*.75+dusk*.16);
       shine=.24;specPower=55.;
     }
   }
 }else if(mat==49.){
   // Pavement slabs, bevelled joints & speckled concrete; curb is separate geometry.
   vec2 q=vec2(uv.x*.84,uv.y*.72);
   vec2 cell=fract(q);float joint=min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y));
   vec4 wallTex=sampleSurface(g*.65);
   float photo=luminance(albedoDetail(g*.38,vec2(0.,1.),detail));
   float edge=1.-smoothstep(.035,.072,joint);
   base*=.77+.23*wallTex.r+.15*wallTex.a-.26*edge+(photo-.5)*detail*.67;
   base*=.89+.19*hash(floor(q));
   N=reliefXZ(N,wallTex,detail*.36);N=photoNormal(N,g*.38,vec2(0.,1.),detail,.42,0.);shine=.07+uWeather.x*.15;specPower=22.;
 }else if(mat==50.||mat==51.){
   // An office curtain wall vs residential facade: modules cast recessed
   // shadow, window tint and lit interiors vary by building cell.
   float axis=abs(N.x)>abs(N.z)?p.z:p.x;
   vec2 q=vec2(axis*(mat==50.?.67:.37),p.y*(mat==50.?.285:.315));
   vec2 c=fract(q),k=floor(q);float seed=hash(k+floor(p.xz*.04)*7.);
   float edgeX=min(c.x,1.-c.x),edgeY=min(c.y,1.-c.y);
   float frame=max(1.-smoothstep(.032,.058,edgeX),1.-smoothstep(.045,.077,edgeY));
   float sill=1.-smoothstep(.0,.065,abs(c.y-.14));
   float inset=smoothstep(.07,.14,edgeY)*smoothstep(.065,.13,edgeX);
   vec3 reflected=env(reflect(-V,N),day,dusk);
   vec3 glass=mix(vec3(.025,.045,.061),reflected*.68+vec3(.034,.045,.055),smoothstep(.03,.94,c.y));
   glass*=.70+.28*seed;glass*=.83+.17*inset;
   float blind=step(.68,seed)*step(.51,fract(c.y*15.));
   glass*=1.-blind*.13;
   float inside=step(.70,seed);vec3 warm=mix(vec3(.94,.69,.43),vec3(.67,.83,.92),step(.88,seed));
   glow+=warm*inside*(.045+night*.61+dusk*.12)*(1.-frame)*inset;
   vec3 masonry=base*(.76+.19*noise(vec2(axis,p.y)*1.8));
   if(mat==51.){float panel=1.-smoothstep(.22,.26,edgeX);frame=max(frame,panel*.92);}
   base=mix(glass,masonry,clamp(frame+sill*.42,0.,1.));
   if(frame>.55||sill>.55)N=photoNormal(N,vec2(axis,p.y)*.32,vec2(0.,1.),detail,.32,1.);
   shine=.19*(1.-frame);specPower=67.;
 }else if(mat==52.){
   // Diffused luminaire housing with neutral lens in daylight.
   float power=max(max(night,dusk*.45),max(uWeather.w,uStudio));
   base=mix(base*.63,vec3(.88,.90,.91),.44);
   glow+=vCol*(.065+1.2*power);
   shine=.17;specPower=55.;
 }else if(mat==55.){
   // Anodised perforated intake: staggered apertures with metal ridges.
   vec2 q=vPanel.xy*37.;
   q.x+=step(.5,fract(q.y*.5))*.5;
   float hole=1.-smoothstep(.28,.39,length(fract(q)-.5));
   base=mix(base*1.25,vec3(.012,.014,.019),hole);
   shine=.22*(1.-hole);specPower=62.;
 }else if(mat==56.){
   // Dark optical housing with angular reflections behind the lamp modules.
   float f=pow(1.-sat(dot(N,V)),3.);
   base*=.34;
   glow+=reflection(R,day,dusk,.09)*(.23+.42*f);
   shine=.68;specPower=130.;
 }else if(mat==54.){
   float radius=length(vPanel.yz),angle=atan(vPanel.z,vPanel.y),across=abs(vPanel.x);
   float shoulder=smoothstep(.28,.34,radius),crown=smoothstep(.84,.98,abs(dot(normalize(vPanelNormal),vec3(0.,vPanel.yz/max(.001,radius)))));
   float treadBand=crown*shoulder;
   float longGroove=1.-smoothstep(.032,.077,abs(fract(across*22.)-.5));
   float block=1.-smoothstep(.045,.117,abs(fract(angle*8.912+across*13.+.10*sin(across*68.))-.5));
   float groove=max(longGroove*.92,block*.72)*treadBand;
   float sidewall=(1.-treadBand)*smoothstep(.09,.15,across);
   float rings=1.-smoothstep(.035,.075,abs(fract(radius*90.)-.5));
   float rib=smoothstep(.67,.89,noise(vec2(angle*57.,radius*180.)))*sidewall;
   base=mix(vec3(.049,.051,.055),vec3(.017,.019,.023),groove);
   base*=.87+.20*noise(vPanel.yz*135.)+.12*rib-.11*rings*sidewall;
   shine=.048+uWeather.x*.09;specPower=22.;
 }else if(mat==65.){
   // vMaterial.y runs from the inner to the outer edge of the friction ring,
   // vMaterial.z selects the pattern: drilled, drilled and slotted, race slots.
   float ringPos=clamp(vMaterial.y,0.,1.),kind=vMaterial.z,turn=atan(vPanel.z,vPanel.y)/6.2831853;
   float grain=.5+.5*sin(ringPos*150.+noise(vPanel.yz*63.)*2.);
   float row=ringPos*4.-.5,lane=floor(row),count=kind>.5?22.:18.;
   vec2 cell=vec2((fract(turn*count+lane*.34)-.5)*(.72+ringPos*.5)*(kind>.5?1.5:1.8),fract(row)-.5);
   float inside=step(0.,lane)*step(lane,2.);
   float holes=inside*(1.-smoothstep(.13,.24,length(cell)));
   float slotPhase=fract(turn*(kind>1.5?12.:8.)+ringPos*(kind>1.5?.62:.40));
   float slots=step(.5,kind)*(1.-smoothstep(.022,.042,abs(slotPhase-.5)))*smoothstep(.06,.11,ringPos)*(1.-smoothstep(.89,.94,ringPos));
   if(kind>1.5)holes*=.0;
   float swept=smoothstep(.03,.07,ringPos)*(1.-smoothstep(.945,.975,ringPos)),cut=max(holes,slots*.85);
   base=mix(mix(vec3(.17,.155,.145),vec3(.40,.42,.44)*(.90+.18*grain),swept),vec3(.022,.026,.030),cut);
   shine=mix(.14,.62,swept)*(1.-cut);specPower=46.;
 }else if(mat==53.){
   // Polished workshop concrete, trowel marks and restrained environment reflection.
   vec4 surface=sampleSurface(g*.58);
   float photo=luminance(albedoDetail(g*.40,vec2(0.,1.),detail));
   vec2 cell=fract(g*.24);float seam=1.-smoothstep(.008,.021,min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y)));
   base*=.70+.28*surface.r+.14*surface.a-.17*seam+(photo-.5)*detail*.52;
   N=reliefXZ(N,surface,detail*.15);N=photoNormal(N,g*.40,vec2(0.,1.),detail,.27,0.);R=reflect(-V,N);
   glow+=reflection(R,day,dusk,.69)*(.055+.14*pow(1.-sat(dot(N,V)),3.));
   shine=.23;specPower=48.;
 }else if(mat==32.||mat==34.){
   float axis=abs(N.x)>abs(N.z)?p.z:p.x;
   vec2 q=vec2(axis,p.y);
   if(mat==32.){
     // Plaster/stucco, masonry seams, age stains and darker foundation.
     float brick=fract(q.y*3.2);
     float brickX=fract(q.x*2.15+floor(q.y*3.2)*.5);
     float mortar=1.-smoothstep(.024,.05,min(min(brick,1.-brick),min(brickX,1.-brickX)));
     vec4 plaster=sampleSurface(q*.71);
     float stains=noise(q*vec2(.75,.14));
     float grain=plaster.r*.28+plaster.a*.18+stains*.15;
     base*=.57+grain+(luminance(albedoDetail(q*.36,vec2(0.,1.),detail))-.5)*detail*.54;
     N=reliefWall(N,plaster,.67*detail);N=photoNormal(N,q*.36,vec2(0.,1.),detail,.62,1.);
     base=mix(base,base*vec3(.65,.79,.65),smoothstep(.44,.77,stains)*.22);
     base=mix(base,base*.70,mortar*.38);
     base*=.78+.22*smoothstep(.02,.18,fract(q.y*.16));
   }else{
     // Shop glazing has muntins, dim interior silhouettes and sky reflections.
     vec2 f=fract(q*vec2(.72,.68));
     float frame=max(smoothstep(.87,.95,f.x),smoothstep(.85,.95,f.y));
     float dim=.56+.44*noise(vec2(floor(q.x*2.1),floor(q.y*1.7))*8.);
     vec3 glass=mix(vec3(.055,.081,.102),uSky*.70+vec3(.08,.10,.12),.32+.56*f.y);
     base=mix(glass*dim,vec3(.135,.10,.087),frame);
     glow+=vec3(.88,.53,.27)*(1.-frame)*(.07+night*.56+dusk*.25)*dim;
     shine=.18;specPower=47.;
   }
 }else if(mat==33.){
   // Ribbed ceramic Japanese roof tiles, with alternating courses.
   vec2 q=vec2(p.x+p.z*.16,p.z+p.y*.68);
   float rib=.5+.5*cos(q.x*6.2831853*3.4);
   float course=smoothstep(.035,.10,fract(q.y*2.55));
   vec4 ceramic=sampleSurface(q*.67);
   base*=.54+.37*rib+.18*ceramic.r+.15*course;
   N=reliefXZ(N,ceramic,detail*.48);N=photoNormal(N,q*.67,vec2(0.,1.),detail,.25,0.);shine=.15+.29*rib;specPower=48.;
 }else if(mat==35.){
   float axis=abs(N.x)>abs(N.z)?p.z:p.x;
   float grain=noise(vec2(axis*5.,p.y*.19))*.58+noise(vec2(axis*37.,p.y*.8))*.42;
   base*=.64+.53*grain;
   N=photoNormal(N,vec2(axis*.40,p.y*.24),vec2(1.,1.),detail,.42,1.);
 }else if(mat==31.){
   // Soft three-dimensional smoke billboards, tested against the scene depth.
   vec2 q=uv*2.-1.;float radius=length(q);
   float cloud=noise((uv*47.+p.xz*.4+vec2(uTime*2.,-uTime*1.5)))*.54+noise(uv*93.+p.xz*.8)*.46;
   float rimNoise=noise(uv*31.+vec2(uTime*.9,-uTime*.6));
   float alpha=(1.-smoothstep(.07,.96,radius+(cloud-.48)*.33))*(.31+.69*cloud);
   alpha*=.82+.18*rimNoise;
   alpha*=materialBlend*2.24*.58;
   if(alpha<.003)discard;
   float volumeShade=.75+.25*smoothstep(-.42,.64,q.y+(cloud-.5)*.95);
   vec3 c=base*mix(vec3(.31,.35,.46),vec3(1.08,1.05,1.02),day+dusk*.28)*volumeShade;
   c+=vec3(.14,.09,.045)*dusk;
   float dark=sat(max(night+.38*dusk,uWeather.w));
   float beam=sat(.70*(headBeamAir(uHeadA,p,0.)+headBeamAir(uHeadB,p,1.)));
   float under=(1.-smoothstep(.2,2.2,side))*(1.-smoothstep(1.2,4.1,abs(along)))*(1.-smoothstep(.35,2.,abs(p.y-uCar.y)));
   vec3 local=pointLight(uLampA,uLampColorA,p,vec3(0.,1.,0.),V,vec3(.86),0.)+
              pointLight(uLampB,uLampColorB,p,vec3(0.,1.,0.),V,vec3(.86),0.);
   if(uBudget<1.5)local+=pointLight(uLampC,uLampColorC,p,vec3(0.,1.,0.),V,vec3(.86),0.);
   float tail=(1.-smoothstep(.20,2.7,length(p-uTailA.xyz)))*uTailA.w+(1.-smoothstep(.20,2.7,length(p-uTailB.xyz)))*uTailB.w;
   c+=dark*(uHeroLamp*vec3(.76,.89,1.12)*beam*.77+local*.58+uGlow*under*.50+vec3(.45,.035,.033)*tail*(.20+uBrake*.32));
   c+=policeBounce(p,vec3(0.,1.,0.),V,vec3(.65),0.)*.60;
   c=highlightRollOff(max(vec3(0.),c));
   alpha*=1.+dark*beam*.32;
   gl_FragColor=vec4(mix(c,uMist,smoothstep(.0,160.,dist)*.23),min(.88,alpha));return;
 }else if(mat==15.||mat==60.){
   vec3 signColor=texture2D(uSigns,uv).rgb;
   if(mat==60.){base=signColor*.88;shine=.18;}else{base=signColor*.65;glow+=signColor*(.46+night*.65);}
 }else if(mat==66.){
   vec2 q=vec2(p.x*.52+p.z*.31,p.y*.57+p.z*.20);
   vec4 grit=sampleSurface(q);
   float grain=noise(q*8.)*.5+grit.a*.5;
   float stratum=.5+.5*sin(p.y*12.+p.x*.53+p.z*.37+noise(q*2.)*4.);
   base*=.56+.48*grain+.13*stratum;
   float moss=mossCoverage(g,grain,grit.r)*smoothstep(-.12,.75,N.y)*(1.-winter);
   base=mix(base,mossTint(grit.a,grit.r,uSeasons.z)*.75,moss*.85);
   base=mix(base,vec3(.77,.84,.89),smoothstep(.10,.85,N.y)*winter*.75);
   N=reliefWall(N,grit,.29*detail);shine=.055;
 }else if(mat==67.){
   // Flowing stream: moving ripples, shallow banks and foam on steep rapids.
   vec2 flow=vec2(uv.x*5.,uv.y*.44-uTime*1.4);
   float wave=noise(flow*4.)*.60+noise(flow*11.+vec2(uTime*.32,0.))*.40;
   N=normalize(N+vec3((wave-.5)*.15,.0,(noise(flow*5.+13.)-.5)*.18));
   float bank=smoothstep(.60,1.,abs(uv.x)),fresnel=.025+.54*pow(1.-sat(dot(N,V)),4.);
   float rapid=smoothstep(.14,.62,1.-abs(N.y));
   float foam=smoothstep(.58,.84,wave)*(.19+rapid*.80)+bank*.20*smoothstep(.52,.75,wave);
   base=mix(vec3(.045,.19,.20),vec3(.24,.32,.23),bank*.70);
   base*=.82+.24*wave;
   #ifdef FINE_MIRRORS
   glow+=mix(env(reflect(-V,N),day,dusk),reflection(reflect(-V,N),day,dusk,.12),.70)*fresnel*.86;
   #else
   glow+=env(reflect(-V,N),day,dusk)*fresnel*.78;
   #endif
   base=mix(base,vec3(.78,.88,.89),foam*.74);
   base=mix(base,vec3(.67,.79,.85),winter*.23);
   shine=.37;specPower=70.;
 }else if(mat==74.){
   // Lake waves stay in world coordinates across all streamed tile borders.
   vec2 w=p.xz;float t=uTime;
   float warp=noise(w*3.7+vec2(t*.25,-t*.16));
   float a=sin(dot(w,vec2(.85,.61))+t*1.51+warp*3.6);
   float b=sin(dot(w,vec2(-1.14,.43))-t*1.09+noise(w*2.3)*4.3);
   float c=sin(dot(w,vec2(2.35,1.82))+t*2.14+warp*5.1);
   vec4 rip=sampleSurface(w*.19+vec2(t*.021,-t*.016));
   vec2 cells=fract(w*.71)-.5;
   float rainRing=sin(length(cells)*62.-t*8.+noise(floor(w*.71))*7.);
   float rain=smoothstep(.30,.88,uWeather.x);
   N=safeUnit(vec3((a+b*.43+c*.16)*.027+(rip.g-.5)*.11+rain*rainRing*.055,1.,(b+a*.20-c*.22)*.037+(rip.b-.5)*.11),vec3(0.,1.,0.));
   float bank=length((w-vec2(482.,-472.))/vec2(27.,22.));
   float shallows=smoothstep(.61,1.06,bank);
   float f=.065+.83*pow(1.-sat(dot(N,V)),4.);
   float foam=smoothstep(.86,.99,bank)*smoothstep(.35,.82,rip.a+.12*a)*(.20+.22*rain);
   vec3 mirrorSky=env(reflect(-V,N),day,dusk);
   #ifdef FINE_MIRRORS
   mirrorSky=mix(mirrorSky,reflection(reflect(-V,N),day,dusk,.10),.72);
   #endif
   base=mix(vec3(.029,.13,.155),vec3(.16,.31,.28),shallows)*(.96+.037*a+.021*c);
   base=mix(base,vec3(.63,.82,.83),foam);
   glow+=mirrorSky*f*(1.04-.18*rain)+vec3(.12,.22,.25)*day*smoothstep(.86,1.,a*.5+.5)*shallows*.16;
   shine=.59;specPower=105.;
 }else if(mat==62.){
   if(winter<.72)discard;
   float sparkle=noise(g*31.),snowgrain=noise(g*5.1);
   base*=.93+.09*snowgrain+.04*sparkle;
   N=normalize(N+vec3(sparkle-.5,0.,snowgrain-.5)*.14);shine=.16;specPower=52.;
 }else if(mat==61.){
   // Fine leather grain and indirect dashboard fill inside the shaded cabin.
   base*=.89+.15*noise(vPanel.xy*85.);glow+=base*.16;shine=.11;specPower=32.;
 }else if(mat==58.||mat==59.){
   // Reflective microbeads: subtle in daylight, intensely returned toward
   // the illuminating car at night (not a self-emissive material).
   base*=.88+.14*noise(vWorld.xz*125.+vWorld.y*69.);
   shine=.16;specPower=98.;
 }else if(mat==17.)glow+=base*(.64+.38*sin(uTime*4.));
 else if(mat==29.){
   // Season-coloured, two-sided grass with dark roots and sunlit tips.
   float tip=smoothstep(.02,1.,uv.y);
   base=uGrass*vCol.r*(.53+.63*tip)*mix(vec3(.86,1.,.68),vec3(1.13,1.08,.72),vCol.g);
   float species=noise(g*.56),blade=noise(g*16.+uv.y*2.);
   base*=mix(vec3(.78,1.01,.83),vec3(1.18,.96,.69),species)*(.83+.30*blade);
   if(powder>.58&&tip<.63)discard;
   base=mix(base,vec3(.86,.91,.96),winter*(.50+.45*tip));skyLight=.13;
 }else if(mat==30.){
   skyLight=.15;
   base*=.91+.12*day;
 }else if(mat==19.){
   base=mix(uGrass*1.12,vec3(.9,.94,1.),winter*.35)*vCol.r;
 }else if(mat==20.){
   vec2 q=abs(uv*2.-1.);
   float chassis=1.-smoothstep(.54,1.,max(q.x,q.y*.82)+q.y*q.y*.16);
   float tyre=1.-smoothstep(.085,.33,length(vec2((q.x-.55)*1.28,q.y-.48)));
   float falloff=max(chassis*.70,tyre*.82);
   gl_FragColor=vec4(.014,.010,.019,.82*falloff);return;
 }else if(mat==21.){
   float t=1.-smoothstep(.05,1.,length(uv*2.-1.));
   gl_FragColor=vec4(base*t*t*(.045+.39*night+.18*dusk),1.);return;
 }else if(mat==26.||mat==27.||mat==28.){
   float edge=clamp(smoothstep(.0,.18,uv.x)*(1.-smoothstep(.82,1.,uv.x)),.0,1.);
   float across=abs(uv.x-.5);
   float groove=fract(uv.y/0.205+across*.94);
   float lug=smoothstep(.075,.19,groove)*(1.-smoothstep(.65,.79,groove));
   float shoulder=smoothstep(.30,.33,across);
   float lanes=smoothstep(.115,.145,across)*(1.-smoothstep(.185,.215,across));
   float treadDetail=1.-smoothstep(.022,.15,pixelFootprint);
   float block=mix(.42,max(lug*.84,lanes*.48),treadDetail);
   float grain=mix(.5,noise(g*52.),treadDetail);
   if(mat==26.){
     // Longitudinal rubber streaks stretch with sliding or straight braking.
     float line=.72+.27*noise(vec2(uv.x*180.,uv.y*2.7));
     base*=line*(.86+.14*grain);
     opacity=edge*(.84+.11*grain);
   }else if(mat==27.){
     // Crushed vegetation and displaced gravel, with repeating tyre blocks.
     base*=.80+.31*grain-.22*block;
     base+=vec3(.07,.048,.018)*shoulder;
     opacity=edge*(.78+.17*block);
   }else{
     // Pressed tyre channel with walls and crumbly raised rims. vCol.rg holds
     // the direction across the track, so relief follows the real sun.
     float x=(uv.x-.5)*2.,sideSign=x<0.?-1.:1.;
     float crumb=noise(g*7.3)*.62+noise(g*23.)*.38;
     float a=abs(x)+(crumb-.5)*.17;
     vec3 acrossDir=safeUnit(vec3(vCol.r*2.-1.,0.,vCol.g*2.-1.),vec3(1.,0.,0.)),alongDir=vec3(-acrossDir.z,0.,acrossDir.x);
     float floorMask=1.-smoothstep(.47,.60,a);
     float wall=smoothstep(.44,.55,a)*(1.-smoothstep(.57,.70,a)),outer=smoothstep(.70,.80,a)*(1.-smoothstep(.86,1.,a));
     float rim=smoothstep(.55,.70,a)*(1.-smoothstep(.76,.98,a));
     // Slanted tread blocks in the channel; filtered away in the distance.
     float phase=fract(uv.y/.17+abs(x)*.55),treadFade=1.-smoothstep(.012,.075,pixelFootprint);
     float lugUp=smoothstep(.10,.24,phase)*(1.-smoothstep(.24,.38,phase)),lugDown=smoothstep(.55,.69,phase)*(1.-smoothstep(.69,.83,phase));
     float lugTop=smoothstep(.17,.31,phase)*(1.-smoothstep(.62,.76,phase));
     float relief=.35+.65*treadFade;
     N=safeUnit(geo-acrossDir*sideSign*(wall*1.25-outer*.55)*relief+alongDir*(lugDown-lugUp)*floorMask*treadFade*.46+(acrossDir*(crumb-.5)+alongDir*(noise(g*19.+5.)-.5))*rim*.7*treadFade,geo);
     // The sunward wall shades part of the channel floor at low sun.
     float sunAcross=dot(acrossDir,uSun),toward=x*(sunAcross<0.?-1.:1.);
     float reach=clamp(abs(sunAcross)/max(.14,uSun.y)*.34,0.,.85);
     float wallShade=smoothstep(.52-reach,.64-reach,toward)*floorMask*day;
     float tamped=mix(.5,lugTop,treadFade)*floorMask;
     base=mix(vec3(.80,.86,.93),vec3(.55,.64,.76),floorMask);
     base=mix(base,vec3(.70,.78,.88),tamped*.55);
     base=mix(base,vec3(.95,.975,1.),rim*(.55+.45*crumb));
     base*=(1.-.42*wall)*(1.-.24*smoothstep(.22,.50,a)*floorMask)*(1.-.40*wallShade)*(.95+.09*crumb);
     opacity=smoothstep(.12,.52,winter)*(1.-smoothstep(.80,1.,a))*mix(.94,.90,rim);
     skyLight=.07;shine=.10;specPower=30.;
   }
 }else if(mat==24.){base=mix(base,vec3(.98,.97,.96),winter*.50);skyLight=.13;}
 else if(mat==25.){
   float carbon=step(.5,fract((vPanel.x+vPanel.y)*130.+step(.5,fract(vPanel.z*130.))*.5));
   base=vec3(.044,.056,.073)+vec3(.037)*carbon;
   glow+=reflection(R,day,dusk,.5)*(.15+.32*pow(1.-sat(dot(N,V)),3.));shine=.34;specPower=50.;
 }else if(mat==22.){base*=1.-.77*smoothstep(.84,.99,uDamage);glow+=base*(.10+uSiren*(.30+smoothstep(-.12,.12,sin(uTime*13.)*(vCol.b>vCol.r?-1.:1.))*1.6));}
 if(uVehicle>.5&&(mat==8.||mat==9.||mat==10.||mat==13.||mat==39.||mat==40.||mat==25.||mat>=124.&&mat<=127.)){
   float paintMask=mat==9.?.28:1.;
   float fineDetail=1.-smoothstep(12.,45.,dist);
   vec2 local=vPanel.xz+vec2(vPanel.y*.73,vPanel.y*.36);
   float front=smoothstep(.70,2.15,-vPanel.z),rear=smoothstep(.82,2.25,vPanel.z);
   float damageSide=(vPanel.x<0.?uDamageZones.z:uDamageZones.w)*smoothstep(.37,.92,abs(vPanel.x));
   float impactZone=clamp(front*uDamageZones.x+rear*uDamageZones.y+damageSide,0.,1.);
   // Multi-resolution scuffs, torn paint and long, narrow scratches.
   if(impactZone>.005){
     float cluster=noise(local*21.)*.66+noise(local*62.+7.)*.34;
     float scrape=smoothstep(.43,.78,cluster)*smoothstep(.025,.67,impactZone);
     float scratches=smoothstep(.73,.93,noise(vec2(local.x*34.+local.y*8.,vPanel.y*178.+local.y*9.)))*fineDetail;
     float edge=smoothstep(.57,.87,noise(local*118.))*fineDetail;
     vec3 chipped=mix(vec3(.16,.17,.18),vec3(.60,.62,.63),scratches*.75+edge*.18);
     base=mix(base,chipped,clamp(scrape*.73+scratches*impactZone*.58,0.,.80)*paintMask);
     shine*=1.-scrape*.61;pbrRough=mix(pbrRough,.51,scrape*.65);clearCoat*=1.-scrape*.70;
   }
   float dirt=clamp(uWear.x,0.,1.),wet=clamp(uWear.y,0.,1.);
   if(dirt>.01){
     float low=1.-smoothstep(.30,1.27,vPanel.y);
     float arch=exp(-abs(abs(vPanel.z)-1.22)*1.50)*low;
     float broad=noise(local*13.+3.)*.57+noise(local*37.-8.)*.43;
     float speck=noise(local*162.+vPanel.y*31.);
     float streak=noise(vec2(local.x*77.+local.y*21.,vPanel.y*8.));
     float deposit=smoothstep(.29,.82,broad*.70+low*.32+arch*.13)*dirt;
     float grains=smoothstep(.66,.90,speck)*dirt*(.25+.75*low)*fineDetail;
     float grime=clamp((deposit*.82+grains*.34+streak*low*dirt*.12)*paintMask,0.,.94);
     vec3 soil=mix(vec3(.46,.36,.25),vec3(.19,.135,.088),wet*.86);
     soil*=.77+.40*broad+.13*speck;
     base=mix(base,soil,grime);glow*=1.-grime*.79;
     pbrRough=mix(pbrRough,mix(.84,.42,wet),grime);clearCoat*=1.-grime*.84;shine*=1.-grime*.61;
   }
   if(wet>.04){shine=min(.90,shine+wet*.13);pbrRough=mix(pbrRough,max(.085,pbrRough*.72),wet*.69);}
   if(mat==9.)base=mix(base,vec3(.25,.27,.28),smoothstep(.54,.96,impactZone)*.62);
 }
 if(uDamage>.01&&(mat==11.||mat==12.||mat==22.||mat==123.)){
   float lampZone=max(vPanel.z<0.?uDamageZones.x:uDamageZones.y,(vPanel.x<0.?uDamageZones.z:uDamageZones.w)*.72);
   glow*=1.-.95*smoothstep(.28,1.,lampZone);
 }
 // Close-range material microstructure: correlated albedo and roughness,
 // filtered by view distance so thin detail does not shimmer at speed.
 if(mat==0.&&uVehicle<.5){
   vec2 q=abs(geo.y)>.65?g:vec2(abs(geo.x)>abs(geo.z)?p.z:p.x,p.y);
   vec4 sc=sampleSurface(q*.92);float age=uBudget>=2.?sc.a:noise(q*.15),stain=smoothstep(.43,.76,age);
   base*=.82+.26*sc.r+.11*sc.a+.07*age;
   base=mix(base,base*vec3(.73,.82,.78),stain*.24);
   if(uBudget<2.)N=reliefWall(N,sc,.26*detail);
   shine=.055+.035*sc.r;specPower=20.;
 }
 if(uBudget<1.5&&uNormalStrength>.01&&dist<42.){
   bool road=mat==2.||mat==16.||mat==47.||mat==77.||mat==76.||mat==49.;
   bool mineral=mat==32.||mat==34.||mat==42.||mat==44.;
   bool wood=mat==35.,rubber=mat==54.;
   bool paint=mat==8.||mat==39.||mat==40.,metal=mat==10.;
   if(road||mineral||wood||rubber||paint||metal){
     vec2 uv=uVehicle>.5?vPanel.xz+vec2(vPanel.y*.73,vPanel.y*.41):p.xz;
     if(uVehicle<.5&&abs(geo.y)<.5)uv=vec2(abs(geo.x)>abs(geo.z)?p.z:p.x,p.y);
     float frequency=road?91.:mineral?66.:wood?38.:rubber?110.:145.;
     float fade=(1.-smoothstep(road?12.:7.,road?42.:25.,dist))*min(1.35,uNormalStrength);
     vec2 coord=uv*frequency;
     if(wood)coord*=vec2(1.4,.14);
     float grain=noise(coord),adjacent=noise(coord+vec2(.83,.49));
     float relief=(grain-adjacent)*fade;
     float variance=paint?.035:metal?.055:road?.14:.19;
     base*=1.+(grain-.5)*variance*fade;
     float roughDelta=(grain-.45)*(paint?.085:metal?.12:.25)*fade;
     pbrRough=clamp(pbrRough+roughDelta,.075,.93);
     shine*=clamp(1.-roughDelta*1.6,.68,1.18);
     specPower=clamp(specPower*(1.-roughDelta),8.,160.);
     vec3 tangent=safeUnit(cross(geo,abs(geo.y)>.88?vec3(0.,0.,1.):vec3(0.,1.,0.)),vec3(1.,0.,0.));
     vec3 bitangent=cross(geo,tangent);
     N=safeUnit(N+(tangent*relief+bitangent*(grain-.5)*fade)*(paint?.014:metal?.025:road?.065:.09),geo);
   }
 }
 // Dark environments retain a stable physical normal. Bump detail is less
 // contrasty in a narrow moving lamp beam than in full daylight.
 N=safeUnit(mix(N,geo,night*(groundMat(mat)?.52:foliageMat(mat)?.56:.15)),geo);
 R=reflect(-V,N);
 float sh=mix(shadow(groundMat(mat)?geo:N),1.,max(uVehicle*.22,night*.61));
 float skyFacing=clamp(.5+.5*N.y,0.,1.);
 // The same light colours illuminate the sky, reflected scenery and
 // physical materials. Keep some cool skylight under warm directional light.
 vec3 skylight=uFillLight;
 vec3 groundTint=mix(vec3(.65,.59,.52),uGrass*.78+.28,.58);
 vec3 bounce=skylight*groundTint*(.69+.12*uMood.w);
 bounce+=vec3(.039,.020,.010)*uMood.x;
 vec3 ambient=mix(bounce,skylight,skyFacing)+vec3(skyLight*.48*(.10+.90*day));
 vec3 light=uKeyLight;
 R=reflect(-V,N);
 float direct=max(0.,dot(N,uSun));
   // Animated low-frequency cloud shadows, aligned with the sky/wind;
   // only sample when direct daylight can actually reach the surface.
   float cloudShadow=1.;
   if(uStudio<.5&&uBudget<2.&&day>.15){
     vec2 cloudUV=(g+uSun.xz*115./max(.21,uSun.y))*.023+vec2(uTime*.0068,-uTime*.0031);
     float cover=noise(cloudUV)*.65+noise(cloudUV*.51+17.)*.35;
     cloudShadow=1.-smoothstep(.58-uAtmosphere.x*.24,.82-uAtmosphere.x*.25,cover)*(.16+.24*uAtmosphere.x)*day;
     light*=cloudShadow;ambient*=.91+.09*cloudShadow;
   }
 float transmit=(mat==4.||mat==18.||mat==29.||mat==36.||mat==42.||mat==43.||mat==63.||mat==64.||mat==68.||(mat>=69.&&mat<=73.)||mat==78.||mat==79.)?max(0.,dot(-N,uSun))*.27:0.;
 ambient*=1.-.27*uWeather.y;light*=1.-.22*uWeather.y;
 if(uWeather.w>.02){ambient=mix(ambient,vec3(.13,.15,.20),uWeather.w*.86);light*=1.-uWeather.w*.90;}
 if(uStudio>.5){
   // Daylight through the two roof lights: the openings are projected along
   // the sun direction, so bars and beams lie exactly on floor and car.
   vec2 at=p.xz+uSun.xz*max(0.,6.6-p.y)/max(.2,uSun.y);
   float soft=.05+.02*max(0.,6.6-p.y),stripA=smoothstep(-3.95-soft,-3.95+soft,at.x)*(1.-smoothstep(-1.55-soft,-1.55+soft,at.x)),stripB=smoothstep(-8.6-soft,-8.6+soft,at.x)*(1.-smoothstep(-6.8-soft,-6.8+soft,at.x));
   float bar=abs(fract((at.y+7.)/1.4+.5)-.5)*1.4,bars=smoothstep(.0,.05+soft*.8,bar)*.62+.38,open=(stripA+stripB)*bars*(1.-smoothstep(6.9,7.1,abs(at.y)));
   float high=clamp(p.y/5.6,0.,1.),edge=smoothstep(6.5,10.6,max(abs(p.x),abs(p.z)));
   ambient=mix(vec3(.150,.165,.150),vec3(.315,.335,.300),skyFacing)*(1.-edge*.22)*(.80+.20*high);
   // Pendant lamps in the corners and warm office windows on the north side.
   for(int i=0;i<4;i++){vec3 d=vec3(i<2?-6.4:6.4,3.5,i==0||i==2?-6.:6.)-p;float q=dot(d,d);ambient+=vec3(1.,.70,.38)*1.15/(1.+q*.42)*(.35+.65*max(0.,dot(N,d/sqrt(q+.01))));}
   {vec3 d=vec3(clamp(p.x,-6.,6.),1.9,-10.2)-p;float q=dot(d,d);ambient+=vec3(1.,.80,.50)*.30/(1.+q*.10)*max(0.,dot(N,d/sqrt(q+.01)));}
   {vec3 d=vec3(-10.3,3.55,0.)-p;float q=dot(d,d);ambient+=vec3(1.,.28,.50)*.55/(1.+q*.16)*(.3+.7*max(0.,dot(N,d/sqrt(q+.01))));}
   float corner=(1.-smoothstep(0.,1.1,p.y))*smoothstep(8.6,10.6,max(abs(p.x),abs(p.z)));ambient*=1.-corner*.35;
   light=vec3(1.,.925,.77)*(.26+(uVehicle>.5?.56:1.02)*open);
   if(uVehicle>.5)light+=vec3(.16,.16,.15);

 }
 ambient*=clamp(1.+uAmbientAdjust,.25,2.5);
 // Snow: cool light in shadow and single glittering crystals near the camera.
 float snowCover=mat==1.?max(winter,powder)*(1.-sand):mat==28.?winter:roadWhite;
 if(snowCover>.05&&uStudio<.5){
   ambient*=mix(vec3(1.),vec3(.90,1.,1.13),snowCover*(1.-direct*sh)*day);
   if(uBudget<1.5&&dist<26.&&day>.05){
     vec2 cell=floor(g*46.);
     vec3 facet=vec3(fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453),fract(sin(dot(cell,vec2(39.346,11.135)))*24634.6345),fract(sin(dot(cell,vec2(73.156,52.235)))*17431.231));
     float point=1.-smoothstep(.10,.42,length(fract(g*46.)-.5));
     float glint=step(.955,facet.z)*pow(sat(dot(safeUnit(vec3(facet.x-.5,.75,facet.y-.5),geo),safeUnit(uSun+V,geo))),46.);
     glow+=light*glint*point*snowCover*sh*day*2.6*(1.-smoothstep(9.,26.,dist));
   }
 }
 vec3 color=base*(ambient*(uStudio>.5?.69+.31*sh:.84+.16*sh)+light*(direct+transmit)*sh)+glow;
 // Leaf translucency: thin-surface approximation of subsurface scattering.
 // Leaf normals are bent upwards for stable shading, so dot(-N,sun) alone is
 // almost always zero. Use the view towards the light and leaf thickness.
 if(leafThin>.01&&uStudio<.5&&uBudget<2.&&night<.95){
   float towards=sat(dot(-V,safeUnit(uSun-N*.22,uSun)));
   float through=.10+.95*towards*towards*towards;
   vec3 leafColor=max(vec3(0.),mix(vec3(luminance(base)),base,1.30))*vec3(1.12,1.06,.86);
   color+=leafColor*light*leafThin*through*(.30+.70*sh)*(1.-night);
 }
 if(uStudio>.5){
   if(uVehicle<.5&&p.y<.25){
     float contactAO=exp(-pow(abs(side)/1.24,2.)-pow(abs(along)/2.28,4.));
     color*=1.-contactAO*.29;
   }
 }
 if(uStudio>.5&&uVehicle>.5){
   vec3 rim=normalize(vec3(.63,.40,.80));
   color+=base*vec3(.56,.66,.70)*max(0.,dot(N,rim))*.26;
   color+=vec3(.82,.88,.96)*pow(max(0.,dot(R,rim)),mix(29.,72.,clamp(shine,0.,1.)))*shine*.25;
 }
 color+=base*uWeather.z*.48;
 if(pbr>.5&&uBudget<2.){
   color+=light*sh*(ggxLight(N,V,uSun,pbrRough,specF0)*.66+ggxLight(N,V,uSun,.115,vec3(.038))*clearCoat*.54);
 }else color+=shine*light*sh*pow(sat(dot(R,uSun)),specPower);
 float dark=sat(max(night+.38*dusk,uWeather.w));
 if(uVehicle<.5&&uVehicleHeadReceive<.5&&(mat==96.||mat==47.||mat==77.||mat==76.||mat<6.||mat==14.||mat==16.||mat==18.||mat==19.||mat==28.||mat==29.||mat==30.||mat==32.||mat==33.||mat==34.||mat==35.||mat==36.||mat==37.||mat==38.||mat==42.||mat==43.||mat==44.||mat==49.||mat==50.||mat==51.||mat==53.||mat==62.||mat==63.||mat==64.||mat==66.||mat==67.||mat==74.||mat==68.||(mat>=69.&&mat<=73.)||mat==78.||mat==79.)){
    if(dark>.03&&along>0.&&along<68.&&side<23.){
      float beam=.70*(headBeam(uHeadA,p,0.)+headBeam(uHeadB,p,1.));
      float incidence=.40+.60*max(0.,dot(groundMat(mat)||foliageMat(mat)?geo:N,safeUnit(vec3(-toCar.x,.85,-toCar.y),vec3(0.,1.,0.))));
      color+=uHeroLamp*vec3(.83,.94,1.)*beam*dark*(.48+base*.69)*incidence;
      if(mat==2.||mat==16.||mat==77.)color+=uHeroLamp*vec3(.72,.86,1.)*beam*dark*shine*.34*pow(1.-sat(dot(N,V)),2.);
    }
    float under=(1.-smoothstep(.5,2.35,side))*(1.-smoothstep(1.6,3.85,abs(along)))*(1.-smoothstep(.35,1.45,abs(p.y-uCar.y)));
    color+=uGlow*under*(uStudio>.5?.85:.055+.43*dark);
    float tail=(1.-smoothstep(.24,2.0,length(p-uTailA.xyz)))*uTailA.w+(1.-smoothstep(.24,2.0,length(p-uTailB.xyz)))*uTailB.w;
    tail*=smoothstep(0.,.85,-along);
    color+=vec3(.92,.023,.04)*tail*(.035+.22*dark+uBrake*.29);
 }
 if((uVehicle>.5||uVehicleHeadReceive>.5)&&uStudio<.5&&dark>.025&&along>2.7&&along<68.&&side<22.){
   vec3 source=(uHeadA.xyz+uHeadB.xyz)*.5;
   vec3 L=safeUnit(source-p,geo);
   float beam=headBeam(uHeadA,p,0.)+headBeam(uHeadB,p,1.);
   color+=uHeroLamp*beam*dark*(base*(.30+.85*max(0.,dot(mix(geo,N,.45),L)))+shine*.23*pow(max(0.,dot(R,L)),16.))*.82;
 }
 if(dark>.02&&uVehicle<.5&&(mat==58.||mat==59.||mat==60.)&&dist<100.&&along>0.&&along<68.&&side<23.){
   float reflected=retroReturn(uHeadA,p,N,V,0.)+retroReturn(uHeadB,p,N,V,1.);
   float intensity=mat==59.?4.6:mat==60.?3.1:2.0;
   color+=uHeroLamp*base*dark*reflected*intensity;
 }
 if(dark>.025&&uRoadPass<.5&&dist<(uBudget>1.5?58.:95.)){
   vec3 local=pointLight(uLampA,uLampColorA,p,N,V,base,shine)+pointLight(uLampB,uLampColorB,p,N,V,base,shine);
   if(uBudget<1.5)local+=pointLight(uLampC,uLampColorC,p,N,V,base,shine);
   color+=local*dark;
 }
 if(uStudio<.5&&uRoadPass<.5&&dist<86.){
   vec3 lampN=groundMat(mat)||foliageMat(mat)?geo:N;
   vec3 npc=npcDualLights(uNpcA,uNpcDirA,uNpcRearA,uNpcSpreadA,uNpcRearDirA,p,lampN,V,base,shine);
   npc+=npcDualLights(uNpcB,uNpcDirB,uNpcRearB,uNpcSpreadB,uNpcRearDirB,p,lampN,V,base,shine);
   if(uBudget<1.5)npc+=npcDualLights(uNpcC,uNpcDirC,uNpcRearC,uNpcSpreadC,uNpcRearDirC,p,lampN,V,base,shine);
   color+=npc;
   color+=policeBounce(p,lampN,V,base,shine);
 }
 // A finite spotlight cone from the moving helicopter to its delayed
 // search position. It illuminates vehicle surfaces as well as terrain.
 if(uAirLamp.w>.01&&uRoadPass<.5&&uStudio<.5){
   vec3 ray=p-uAirSource.xyz,axis=safeUnit(uAirLamp.xyz-uAirSource.xyz,vec3(0.,-1.,0.));
   float reach=dot(ray,axis),width=length(ray-axis*reach);
   float cone=(1.-smoothstep(.055,.15,width/max(1.,reach)))*smoothstep(.1,3.,reach);
   float span=length(uAirLamp.xyz-uAirSource.xyz);
   cone*=1.-smoothstep(span+3.,span+12.,reach);
   float diffuse=.20+.80*sat(dot(N,-safeUnit(ray,vec3(0.,-1.,0.))));
   float cover=uVehicle>.5?uAirSource.w:1.;
   vec3 tint=vec3(.78,.90,1.);
   color+=tint*cone*uAirLamp.w*cover*(base*(.40+diffuse*.72)+shine*.32*pow(max(0.,dot(R,-axis)),22.));
 }
 // Gentle shoulder preserves emissive colours instead of clipping every highlight.
 color=max(vec3(0.),color);
 color=color*(1.06+.18*color)/(1.+.37*color);
 if(uHDRScene<.5)color=highlightRollOff(color);
 if(uGhost>.5){
   if(mod(gl_FragCoord.x+gl_FragCoord.y,3.)<1.)discard;
   color=mix(vec3(.018,.32,.42),vec3(.52,1.,1.),.21+.62*pow(1.-sat(dot(N,V)),2.)+.19*direct);
 }
 // Height-dependent aerial perspective and soft forward-scattered sunset haze.
 float nearGround=exp(-max(0.,p.y-uCar.y-2.)*.075);
 float density=.00000110+night*.0000016+uMood.x*.0000019+pow(uWeather.y,1.55)*.000026;
 float fog=1.-exp(-dist*dist*density-dist*(.00025+nearGround*(.00050+uMood.x*.00060+night*.00045+pow(uWeather.y,1.4)*.0090)));
 float sunGlow=pow(max(0.,dot(-V,uSun)),8.)*(day*.055+uMood.x*.21)*uMood.y;
 vec3 hz=mix(uMist,uSky,clamp(-V.y*1.5,0.,.58))+mix(vec3(.76,.86,1.),vec3(1.,.56,.31),uMood.x)*sunGlow;
 // Four bounded ray samples approximate volumetric scattering, using the shadow map to make shafts.
 if(uWeather.y>.12&&uBudget<1.5&&uParams.x>=2.){
   float scatter=0.,beams=0.;float ray=min(dist,94.);
   for(int j=0;j<4;j++){
     float t=(float(j)+.5)*.25;vec3 qp=uEye-V*ray*t;
     scatter+=airShadow(qp)*exp(-max(0.,qp.y-uCar.y)*.037);
     vec2 rel=qp.xz-uCar.xz;float f=dot(rel,uSpot.xy),s=abs(dot(rel,vec2(-uSpot.y,uSpot.x)));
     float cone=sat(.70*(headBeamAir(uHeadA,qp,0.)+headBeamAir(uHeadB,qp,1.)));
     beams+=cone;
   }
   hz+=vec3(1.,.80,.58)*scatter*.25*(.09+.32*pow(max(0.,dot(-V,uSun)),5.))*uWeather.y*day*(1.-uWeather.w);
   color+=uHeroLamp*vec3(.64,.82,1.)*beams*.25*max(night,uWeather.w)*uWeather.y*.36;
 }
 hz=mix(hz,vec3(.12,.14,.19),uWeather.w*.83);
 vec3 result=max(vec3(0.),mix(color,hz,fog));
 // Drifting ground mist: three bounded samples through a thin layer around
 // the player's road height. Distance keeps the car and near road readable.
 if(uParams.y>.02&&uBudget<2.&&uStudio<.5&&uRoadPass<.5){
   float path=min(dist,150.),thick=0.,shine2=0.;
   for(int k=0;k<3;k++){
     float t=(float(k)+.62)/3.;vec3 q=uEye-V*path*t;
     float layer=exp(-max(0.,q.y-uCar.y-1.1)*.42)*smoothstep(5.,26.,path*t);
     vec2 flow=q.xz*.021+vec2(uTime*.011,-uTime*.007);
     float wisp=smoothstep(.30,.78,noise(flow*3.1)*.62+noise(flow*8.3+vec2(uTime*.02,3.))*.38);
     thick+=layer*(.22+1.15*wisp);
     shine2+=layer*sat(.70*(headBeamAir(uHeadA,q,0.)+headBeamAir(uHeadB,q,1.)));
   }
   float veil=(1.-exp(-path*.026*thick*.333))*uParams.y*(1.-uWeather.w);
   vec3 mistColor=mix(uMist,vec3(luminance(uMist)),.35)*(1.12+.12*day)+vec3(.075,.092,.125)*night+vec3(.10,.105,.12)*(dusk+day)+uKeyLight*.16*pow(max(0.,dot(-V,uSun)),4.)*(1.-night);
   mistColor+=uHeroLamp*vec3(.64,.82,1.)*shine2*.10*max(night,dusk*.4);
   result=mix(result,mistColor,min(.80,veil));
 }
 if(uHDRScene>.5)result=mix(result,vec3(.65)+vec3(.33)*(1.-exp(-max(vec3(0.),result-.65)/.8)),step(vec3(.65),result));
 // The main opaque post buffer shares its alpha with the inverse
 // reflectance mask. Reserve 1.0 for plants/sky (no contact occlusion);
 // solids use 0.88 down to 0.158, preserving the whole reflectivity range.
 // Transparent coverage can only attenuate reflections and occlusion.
 if(uTraceMask>.5&&opacity>.999){
   float reflectance=0.;
   if(mat==2.||mat==16.||mat==47.||mat==77.)reflectance=.035+.64*uWeather.x;
   if(mat==8.||mat==39.||mat==40.){
     float finish=mat==39.?uAccentFinish:mat==40.?uTrimFinish:uFinish;
     reflectance=finish==1.||finish==4.?.055:finish==3.?.82:finish==2.?.55:.35;
   }
   if(mat==9.||mat==10.||mat==34.||mat==56.)reflectance=mat==10.?.72:.58;
   if(mat==67.||mat==74.)reflectance=mat==74.?.55:.36;
   opacity=groundPlantMat(mat)?1.:.88*(1.-reflectance);
 }
 // Sub-LSB noise hides 8-bit steps in dark sky, fog and light falloffs.
 result+=ditherNoise(gl_FragCoord.xy)/255.;
 gl_FragColor=vec4(result,opacity);
}
`;
const skyVertex=`
attribute vec2 aPos;
varying mediump vec2 vUV;
void main(){vUV=aPos;gl_Position=vec4(aPos,1.,1.);}`;
const skyFragment=`
precision highp float;
varying mediump vec2 vUV;
uniform highp vec3 uSky,uMist,uRight,uUp,uFwd,uDisc;
uniform highp vec4 uSunsetTint,uMeteor;
uniform highp vec4 uState,uWeather,uAtmosphere,uMood;
uniform highp float uTime;
uniform float uBudget;
uniform sampler2D uNoise;
// Interleaved gradient noise, centred on zero and stable between frames.
float ditherNoise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))))-.5;}
float noise(vec2 x){return texture2D(uNoise,x/256.).r;}
float fbm(vec2 x){
 if(uBudget>=2.)return .67*noise(x)+.33*noise(x*2.2);
 if(uBudget>=1.)return .53*noise(x)+.29*noise(x*2.2)+.18*noise(x*4.7);
 return .5*noise(x)+.25*noise(x*2.2)+.15*noise(x*4.7)+.1*noise(x*9.);
}
uniform float uHDRScene;
void main(){
 vec3 r=normalize(uFwd+uRight*vUV.x+uUp*vUV.y);
 float day=uState.x,dusk=uState.y,night=uState.z;
 vec3 sky=mix(uMist,uSky,smoothstep(-.052,.55,r.y));
 float cloudsCover=clamp(uAtmosphere.x,.10,1.);
 float veil=clamp(uWeather.y*.31+cloudsCover*.16+uAtmosphere.w*.31,0.,.80);
 sky=mix(sky,mix(uMist,uSky,.62),veil*.24);
 vec2 clouds=r.xz/max(.065,r.y+.072)*2.12,wind=vec2(.0063+.0129*uAtmosphere.y,-.0033)*uTime;
 float field=fbm(clouds+wind),upper=fbm(clouds*.44+vec2(-uTime*.0033,4.1));
 float billow=fbm(clouds*2.8+wind*1.18+vec2(2.7,1.3));
 float cover=mix(.66,.30,cloudsCover);
 // A broad cloud body and smaller billows give a defined silhouette,
 // rather than the same grey noise spread across the entire sky.
 float shaped=field*.76+billow*.24;
 float cloudMask=smoothstep(cover-.039,cover+.063,shaped)*smoothstep(-.015,.16,r.y);
 float thickness=smoothstep(cover+.025,cover+.23,shaped);
 float sunward=uBudget>=2.?noise(clouds+wind+uDisc.xz*.29):fbm(clouds+wind+uDisc.xz*.29);
 float edge=clamp((field-sunward)*6.+.57,0.,1.);
 float facing=pow(max(0.,dot(r,uDisc)),5.);
 vec3 shade=mix(vec3(.031,.053,.088),vec3(.40,.53,.68),day);
 shade=mix(shade,vec3(.23,.29,.40)*(.13+.87*day),uMood.w*.74);
 vec3 lit=mix(vec3(.09,.15,.25),vec3(.98,.98,.96),day);
 lit=mix(lit,mix(vec3(1.,.68,.53),uSunsetTint.rgb,uSunsetTint.a)*(.34+.66*facing),uMood.x*.75);
 lit=mix(lit,vec3(.46,.55,.68)*(.12+.88*day),uMood.w*.54);
 float cloudLight=clamp(edge*.56+(1.-thickness)*.34+billow*.16,0.,1.);
 vec3 cloudTint=mix(shade,lit,cloudLight*(.60+.40*uMood.y));
 cloudTint+=vec3(1.,.77,.48)*uMood.x*uMood.y*edge*facing*(1.-thickness)*.19;
 float upperMask=smoothstep(.54,.72,upper)*smoothstep(.025,.24,r.y)*(1.-cloudMask)*(.20+.31*cloudsCover);
 vec3 cirrus=mix(vec3(.09,.14,.22),vec3(.82,.89,.97),day);
 cirrus=mix(cirrus,mix(vec3(.98,.66,.57),uSunsetTint.rgb,uSunsetTint.a),uMood.x*.50);
 sky=mix(sky,cirrus,upperMask*(.48+.52*uMood.y));
 sky=mix(sky,cloudTint,cloudMask*(.84+.14*cloudsCover));
 sky+=vec3(.24,.30,.46)*uWeather.z;
 float warmHorizon=exp(-max(0.,r.y)*7.)*(.15+.85*facing);
 sky+=mix(vec3(.42,.19,.075),uSunsetTint.rgb*.42,uSunsetTint.a)*warmHorizon*uMood.x*uMood.y*.66;
 float d=length(uDisc-r);
 vec3 disc=mix(vec3(1.,.82,.60),vec3(.72,.85,1.),night*(1.-uMood.x));
 float visibleDisc=(1.-cloudMask*.96)*uMood.y;
 // Compact solar disc, soft forward haze and a second broader halo.
 sky+=disc*visibleDisc*(.96*(1.-smoothstep(.022,.025,d))+.32*exp(-d*12.)+(.055+.10*uMood.x)*exp(-d*3.4));
 // Light rain with sunshine behind the camera can reveal a broad,
 // subdued 42-degree rainbow. The arc is tied to the world, not the HUD.
 if(uMood.z>.008&&r.y>.015){
   float angle=dot(r,-uDisc);
   // Red is the outer (42-degree) edge, violet the inner edge. A much
   // fainter secondary bow sits outside it with the reversed spectrum.
   float k=clamp((angle-.739)/.034,0.,1.);
   float arch=smoothstep(.735,.743,angle)*(1.-smoothstep(.768,.778,angle))*smoothstep(.012,.085,r.y);
   vec3 spectral=mix(vec3(1.,.16,.10),vec3(1.,.91,.20),smoothstep(.0,.32,k));
   spectral=mix(spectral,vec3(.19,.94,.45),smoothstep(.27,.60,k));
   spectral=mix(spectral,vec3(.31,.50,1.),smoothstep(.59,.83,k));
   spectral=mix(spectral,vec3(.68,.31,.96),smoothstep(.83,1.,k));
   float second=smoothstep(.597,.612,angle)*(1.-smoothstep(.635,.651,angle))*smoothstep(.02,.11,r.y);
   vec3 secondary=mix(vec3(.48,.32,1.),vec3(1.,.24,.15),smoothstep(.608,.644,angle));
   sky+=(spectral*arch*.56+secondary*second*.13)*uMood.z*(1.-cloudMask*.38);
 }
 // Celestial sphere rotates continuously around a tilted world-space axis.
 if(night>.22&&r.y>.025){
 float theta=uTime*.00175,ct=cos(theta),st=sin(theta);
 vec3 pole=normalize(vec3(.15,.77,-.62));
 vec3 sr=r*ct+cross(pole,r)*st+pole*dot(pole,r)*(1.-ct);
 vec2 starUV=vec2(atan(sr.x,-sr.z)*148.,asin(clamp(sr.y,-1.,1.))*148.);
 vec2 id=floor(starUV),cell=fract(starUV)-.5;
 float hash=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453);
 vec2 offset=vec2(fract(hash*37.17),fract(hash*83.31))*.66-.33;
 float point=1.-smoothstep(.035,.23,length(cell-offset));
 float twinkle=.72+.28*sin(uTime*.73+hash*96.);
 if(hash>.974)sky+=vec3(.74,.84,1.)*point*twinkle*smoothstep(.25,.94,night)*(1.-day)*(1.-cloudMask*.94)*smoothstep(.025,.31,r.y)*(1.-veil);
 }
 // Soft northern lights: folded curtains, moving vertical rays and a
 // subdued violet edge. Cloud cover and daylight naturally hide them.
 float az=atan(r.x,-r.z),north=exp(-az*az*.57);
 float skyClear=(1.-cloudMask*.94)*(1.-uAtmosphere.w*.86)*(1.-uAtmosphere.x*.63);
 float auroraStrength=smoothstep(.55,1.,night)*(1.-day)*(.28+.72*uState.w);
 if(auroraStrength>.015&&north>.035&&r.y>.045){
   float curtain=0.,violet=0.;
   for(int k=0;k<3;k++){
     if(uBudget>=2.&&k>0)break;
     float j=float(k),x=az*2.5+j*1.9;
     float h=.20+j*.075+.052*sin(x+uTime*.019)+.024*sin(x*2.8-uTime*.025+j);
     float y=r.y-h;
     float ripple=.62+.38*noise(vec2(az*130.+uTime*.93,j*17.5+y*12.));
     float band=smoothstep(-.027,.009,y)*(1.-smoothstep(.017,.22,y));
     float lower=exp(-abs(y)*55.);
     curtain+=(band*.53+lower*.34)*ripple*(.72+.28*sin(x*4.+uTime*.042));
     violet+=smoothstep(.045,.12,y)*(1.-smoothstep(.12,.255,y))*ripple*.38;
   }
   sky+=(vec3(.055,.47,.245)*curtain+vec3(.31,.095,.38)*violet)*north*auroraStrength*skyClear*.66;
 }
 // Distant civilian airliners represented only by position lights and
 // two contrails. They move across the sky, not along a camera overlay.
 float elevation=asin(clamp(r.y,-1.,1.));
 // A brief world-space meteor; the glowing wake decays behind the head,
 // and local cloud opacity masks both. Frame time stops in photo mode.
 if(uMeteor.z>=0.&&night>.4&&r.y>.07){
   float t=uMeteor.z,direction=uMeteor.w<0.?-1.:1.;
   float headAz=uMeteor.x+direction*(t*.36),headEl=uMeteor.y-t*.17;
   float dx=atan(sin(az-headAz),cos(az-headAz))*cos(headEl);
   vec2 q=vec2(dx,elevation-headEl),axis=normalize(vec2(direction*.36*cos(headEl),-.17));
   float behind=-dot(q,axis),across=abs(q.x*axis.y-q.y*axis.x);
   float lengthTail=.045+.095*smoothstep(0.,.45,t);
   float taper=(1.-smoothstep(.0,lengthTail,max(0.,behind)));
   float streak=exp(-across*570./max(.24,taper))*taper*taper*smoothstep(-.004,.003,behind);
   float nucleus=exp(-length(q)*440.),halo=exp(-length(q)*125.)*.20;
   float envelope=smoothstep(0.,.12,t)*(1.-smoothstep(.76,1.,t));
   sky+=vec3(.82,.91,1.)*(nucleus*1.5+streak*.8+halo)*envelope*skyClear*smoothstep(.4,.85,night)*(1.-uWeather.y*.8);
 }
 for(int k=0;k<2;k++){
   float j=float(k),phase=fract(uTime/(168.+j*67.)+.17+j*.49);
   float dir=k==0?1.:-1.;
   float head=dir*(-2.52+phase*5.04);
   float behind=dir*(head-az),alt=.48+j*.19+.04*sin(head*.73+j);
   if(abs(az-head)<.79&&abs(elevation-alt)<.10){
   float traceAlt=alt+(az-head)*(.034+j*.016),dy=elevation-traceAlt;
   float f=1.-smoothstep(.44,.76,behind);
   float streak=(exp(-abs(dy-.0027)*430.)+exp(-abs(dy+.0027)*430.))*.5;
   float contrail=streak*smoothstep(.012,.048,behind)*f*(.72+.28*noise(vec2(az*170.,uTime*.095+j*14.)));
   float edge=min(smoothstep(0.,.08,phase),1.-smoothstep(.92,1.,phase));
   float visible=skyClear*edge*smoothstep(.1,.23,r.y);
   sky+=vec3(.76,.84,.92)*contrail*visible*(.44*day+.11*dusk+.045*night);
   vec2 uv=vec2(az-head,elevation-alt);
   float red=exp(-length(uv-vec2(0.,-.004))*405.);
   float green=exp(-length(uv-vec2(0.,.004))*405.);
   float flash=pow(max(0.,sin(uTime*4.8+j*3.)),24.)*exp(-length(uv)*260.);
   sky+=(vec3(1.,.15,.10)*red+vec3(.12,1.,.43)*green+vec3(.87,.93,1.)*flash)*visible*(.16+.84*night+.43*dusk);
   }
 }
 if(r.y<.33){
 float yaw=atan(r.x,-r.z);
 float ridge=.005+fbm(vec2(yaw*7.,2.))*.132;
 float farRidge=.045+fbm(vec2(yaw*4.5,22.))*.143;
 vec3 distant=mix(uMist,mix(vec3(.047,.070,.115),vec3(.38,.49,.61),day),.28*(1.-uWeather.y*.72));
 sky=mix(sky,distant,(1.-smoothstep(farRidge-.003,farRidge+.003,r.y)));
 float fx=abs(yaw-.038);
 float fuji=.275-.194*pow(max(0.,fx-.031)*3.1,.78);
 float grain=fbm(vec2(yaw*126.,r.y*81.));
 fuji+=.012*(grain-.5);
 if(r.y<fuji){
   float ribs=noise(vec2(yaw*153.*(.32+r.y*3.)+r.y*14.,r.y*41.));
   float ravine=noise(vec2((yaw-.038)/max(.085,.32-r.y)*22.,r.y*41.));
   float sn=smoothstep(.150,.169,r.y-.070*(ravine-.5)-.045*(ribs-.5));
   vec3 rock=mix(vec3(.025,.042,.081),vec3(.38,.43,.51),day)+grain*(.013+.061*day);
   sky=mix(mix(rock,vec3(.93,.95,1.)*(.065+.73*day+.14*ribs*day+.11*grain*day)+uMood.x*vec3(.12,.047,.028),sn),uMist,.27+.33*(1.-smoothstep(.051,.21,r.y)));
 }
 sky=mix(sky,mix(uMist,vec3(.24,.31,.43)*(.095+day*.905),(.36+grain*.17)*(1.-uWeather.y*.60)),1.-smoothstep(ridge-.003,ridge+.003,r.y));
 float hill=.009+.070*fbm(vec2(19.*yaw,13.));
 sky=mix(sky,mix(uMist,vec3(.16,.27,.36)*(.075+day*.925),(.47+grain*.15)*(1.-uWeather.y*.6)),1.-smoothstep(hill-.002,hill+.002,r.y));
 }
 if(uHDRScene>.5)sky=mix(sky,vec3(.65)+vec3(.33)*(1.-exp(-max(vec3(0.),sky-.65)/.8)),step(vec3(.65),sky));
 sky+=ditherNoise(gl_FragCoord.xy)/255.;
 gl_FragColor=vec4(sky,1.);
}`;
// Periodic, mipmapped material data. R = aggregate, G/B = relief slopes,
// A = coarse coverage. Precompute once instead of running stone/noise loops per pixel.
function buildSurfacePixels(size=256){
 const rnd=rng(61937),n=size,mask=n-1, h=new Float32Array(n*n),a=new Float32Array(n*n),out=new Uint8Array(n*n*4);
 const smoothT=t=>t*t*(3-2*t);
 const grids=[8,32,64].map(k=>({k,v:Float32Array.from({length:k*k},()=>rnd())}));
 const value=(g,x,y)=>{
   const fx=x*g.k/n,fy=y*g.k/n,ix=floor(fx),iy=floor(fy),u=smoothT(fx-ix),v=smoothT(fy-iy),m=g.k-1;
   const at=(j,k)=>g.v[(j&m)+(k&m)*g.k];
   return mix(mix(at(ix,iy),at(ix+1,iy),u),mix(at(ix,iy+1),at(ix+1,iy+1),u),v)
 };
 const cells=64,cm=cells-1,points=Array.from({length:cells*cells},()=>[.18+rnd()*.64,.18+rnd()*.64,.25+rnd()*.74]);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const px=x*cells/n,py=y*cells/n,ix=floor(px),iy=floor(py);
   let d=4,d2=5,stone=.4;
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
     const q=points[((ix+i)&cm)+(((iy+j)&cm)*cells)];
     const dx=ix+i+q[0]-px,dy=iy+j+q[1]-py,ds=dx*dx+dy*dy;
     if(ds<d){d2=d;d=ds;stone=q[2]}else if(ds<d2)d2=ds
   }
   const coarse=value(grids[0],x,y),fine=value(grids[1],x,y),micro=value(grids[2],x,y);
   const chip=clamp((Math.sqrt(d2)-Math.sqrt(d))*4.9),facet=clamp(1-Math.sqrt(d)*1.42);
   const grain=rnd();
   const buried=smooth(.36,.70,stone);
   const k=y*n+x;h[k]=clamp(.24+chip*(.11+.21*buried)+facet*.095*buried+.19*micro+.10*grain);
   a[k]=clamp(.52*coarse+.31*fine+.17*micro);
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const k=y*n+x,i=k*4;
   const dx=(h[y*n+((x-1)&mask)]-h[y*n+((x+1)&mask)])*.64;
   const dy=(h[((y-1)&mask)*n+x]-h[((y+1)&mask)*n+x])*.64;
   out[i]=Math.round(h[k]*255);out[i+1]=Math.round(clamp(.5+dx)*255);
   out[i+2]=Math.round(clamp(.5+dy)*255);out[i+3]=Math.round(a[k]*255)
 }
 return out
}
// A texture atlas of original, seeded two-dimensional botanical illustrations.
// The 256px periodic surface is repeated in a reserved 512px quadrant; the
// other cells are independent cutout species, safely inset for mipmapping.
// RGB = leaf luminance, warm/cool variation, stem/flower selector; A = coverage.
function buildNoiseSurface(surface=buildSurfacePixels()){
 const rand=rng(428),pixels=new Uint8Array(256*256*4);
 for(let i=0;i<pixels.length;i++)pixels[i]=floor(rand()*256);
 for(let i=0;i<pixels.length;i+=4){pixels[i+1]=surface[i];pixels[i+2]=surface[i+1];pixels[i+3]=surface[i+2]}
 return pixels
}
const PLANT_ATLAS_SIZE=1024;
function buildPlantAtlas(surface=buildSurfacePixels()){
 const N=PLANT_ATLAS_SIZE,T=256,bytes=new Uint8Array(N*N*4);
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const k=((y&255)*256+(x&255))*4;bytes.set(surface.subarray(k,k+4),(y*N+x)*4)
 }
 const slots=[2,3,6,7,8,9,10,11,12,13,14];
 for(let id=0;id<slots.length;id++){
   const slot=slots[id],ox=(slot%4)*T,oy=floor(slot/4)*T,r=rng(13807+id*1097);
   // Neutral RGB in empty pixels prevents black fringes after mipmapping.
   for(let y=0;y<T;y++)for(let x=0;x<T;x++){const k=((oy+y)*N+ox+x)*4;bytes[k]=152;bytes[k+1]=128;bytes[k+2]=128}
   function pixel(x,y,a,l,w,b){
     if(x<5||y<5||x>=T-5||y>=T-5||a<=0)return;
     const k=((oy+y)*N+ox+x)*4,da=bytes[k+3]/255,na=a+da*(1-a);
     bytes[k]=round((clamp(l)*a+bytes[k]/255*da*(1-a))/na*255);
     bytes[k+1]=round((clamp(w)*a+bytes[k+1]/255*da*(1-a))/na*255);
     bytes[k+2]=round((clamp(b)*a+bytes[k+2]/255*da*(1-a))/na*255);bytes[k+3]=round(na*255);
   }
   function line(x,y,X,Y,width,light=.46,selector=.12){
     const ax=x*T,ay=y*T,bx=X*T,by=Y*T,dx=bx-ax,dy=by-ay,n=dx*dx+dy*dy||1,W=max(.6,width*T);
     for(let j=max(5,floor(min(ay,by)-W-1));j<min(T-5,Math.ceil(max(ay,by)+W+1));j++)for(let i=max(5,floor(min(ax,bx)-W-1));i<min(T-5,Math.ceil(max(ax,bx)+W+1));i++){
       const t=clamp(((i+.5-ax)*dx+(j+.5-ay)*dy)/n),d=hypot(i+.5-ax-t*dx,j+.5-ay-t*dy);
       pixel(i,j,clamp(W+.65-d),light*(.81+.19*(1-clamp(d/W))),.60,selector)
     }
   }
   // Spine from base to sharp tip. Serrated outline, asymmetric leaf halves,
   // fine lateral veins and a soft brightness gradient give flat cards relief.
   function leaf(x,y,X,Y,width,light=.75,teeth=0,selector=.50){
     const ax=x*T,ay=y*T,bx=X*T,by=Y*T,dx=bx-ax,dy=by-ay,L=hypot(dx,dy)||1,W=width*T;
     const rx=-dy/L,ry=dx/L,seed=r(),warm=.20+r()*.65,curve=(r()-.5)*.30;
     for(let j=max(5,floor(min(ay,by)-W-2));j<min(T-5,Math.ceil(max(ay,by)+W+2));j++)for(let i=max(5,floor(min(ax,bx)-W-2));i<min(T-5,Math.ceil(max(ax,bx)+W+2));i++){
       const px=i+.5-ax,py=j+.5-ay,t=(px*dx+py*dy)/(L*L);
       if(t<=0||t>=1)continue;
       const bow=sin(PI*t),s=(px*rx+py*ry)/max(.4,W)-curve*bow;
       const edge=bow**.69*(.92+.08*cos(t*PI))*(1.-teeth*.13*(.5+.5*sin(t*PI*23.+seed*5.)));
       const a=clamp((edge-abs(s))*W+.52);if(a<.015)continue;
       const vein=1.-smooth(.025,.15,abs(s));
       const sideVeins=1.-smooth(.04,.18,abs((t*7.-abs(s)*1.14)%1.-.5));
       const noise=(sin(i*9.17+j*13.63+seed*83.)*.5+.5)*.07;
       const lit=light*(.69+.22*t+.13*(1.-abs(s))+.10*s)+.075*vein+.044*sideVeins*bow+noise;
       pixel(i,j,a,lit,warm,selector)
     }
   }
   function branch(x,y,X,Y,n,scale=.8,serr=.25){
     line(x,y,X,Y,.0055,.46);
     const dx=X-x,dy=Y-y,L=hypot(dx,dy)||1,ux=dx/L,uy=dy/L;
     for(let j=0;j<n;j++){
       const t=.13+.81*(j+.33)/n,xx=x+dx*t,yy=y+dy*t;
       for(const side of [-1,1]){
         const len=scale*(.085+.06*r())*(1.-.25*t),swing=side*(.74+.34*r());
         leaf(xx,yy,xx+len*(ux*.47-uy*swing),yy+len*(uy*.47+ux*swing),len*(.25+.09*r()),.57+.33*r(),serr)
       }
     }
     leaf(X-ux*.045,Y-uy*.045,X+ux*.035,Y+uy*.035,scale*.034,.84,serr)
   }
   if(id===0||id===2){
     const bush=id===2,base=.10;
     // Arched, overlapping twig sprays with distinct rather than circular edges.
     for(let j=0;j<(bush?10:9);j++){
       const a=(j/((bush?10:9)-1)-.5)*2.06,xx=.5+sin(a)*(.38+.04*r()),yy=.37+cos(a)*(.49+.045*r());
       const x=.5+(r()-.5)*.09,y=base+r()*.15;
       branch(x,y,xx,yy,5+floor(r()*3),bush?.98:.86,bush?.22:.40);
     }
     for(let j=0;j<15;j++){
       const a=r()*TAU,rad=.10+r()*.245,x=.5+sin(a)*rad,y=.54+cos(a)*rad*.85;
       const L=.105+r()*.10;leaf(x,y,x+sin(a)*L,y+cos(a)*L,L*.31,.59+r()*.35,.32)
     }
   }else if(id===1){
     // Layered evergreen needle sprays with irregular side branches. The
     // transparent gaps and fine silhouette survive the atlas mip chain.
     line(.5,.055,.5,.94,.0075,.39);
     for(let j=0;j<15;j++){
       const y=.10+j*.052,reach=(.363*(1.-j/15.)**.81+.024)*(.82+.29*r());
       for(const side of [-1,1]){
         if(j>2&&r()<.065)continue;
         const ex=.5+side*reach,ey=y+.10+(r()-.5)*.068;
         line(.5,y,ex,ey,.0041,.44);
         const n=7+floor(r()*5);
         for(let k=0;k<n;k++){
           const t=(k+.25)/n,x=mix(.5,ex,t),Y=mix(y,ey,t),len=(.070+.064*r())*(1.-.42*t);
           for(const fan of [-1,1]){
             const X=x+side*len*(.32+.34*r()),Z=Y+fan*len*(.53+.47*r());
             line(x,Y,X,Z,.0033,.51+r()*.25,.52);
             for(let m=0;m<4;m++){
               const f=.14+m*.21,px=mix(x,X,f),py=mix(Y,Z,f),L=len*(.28+.20*r())*(1.-f*.46);
               line(px,py,px+side*L*(.56+.32*r()),py+fan*L*(.60+.32*r()),.0026+r()*.0012,.49+r()*.37,.52);
               line(px,py,px-side*L*.44,py+fan*L*.82,.0025+r()*.0013,.44+r()*.28,.52)
             }
           }
         }
       }
     }
   }else if(id===3){
     // Layered sword ferns; each frond is made from many separate pinnae.
     for(let j=0;j<7;j++){
       const a=(j-3)*.39+(r()-.5)*.12,dx=sin(a),dy=cos(a),len=.57+.19*r(),X=.5+dx*len*.65,Y=.105+dy*len;
       line(.5,.06,X,Y,.0049,.55);
       for(let k=1;k<=12;k++){
         const t=k/13,x=mix(.5,X,t),y=mix(.06,Y,t),L=(.08+.045*sin(t*PI))*(1.-t*.75);
         for(const sign of [-1,1])leaf(x,y,x+(-dy*sign+dx*.40)*L,y+(dx*sign+dy*.40)*L,L*.19,.58+r()*.31,.42)
       }
     }
   }else if(id===4){
     // Butterbur / hosta-like large broad leaves. Silhouettes remain clear
     // at distance, and overlap to create a thick lower vegetation layer.
     for(let j=0;j<11;j++){
       const a=(j-5)*.23+(r()-.5)*.26,h=.28+r()*.48,d=(j-5)*.067;
       const x=.5+d*.38,y=.08,xx=.5+d,yy=.08+h*.58;
       line(x,y,xx,yy,.0048,.52);
       leaf(xx,yy,clamp(xx+sin(a)*(.22+r()*.11),.067,.934),min(.93,yy+.25+r()*.17),.095+r()*.052,.60+r()*.31,.19)
     }
   }else if(id===5){
     // Tall and short grass blades and warm seed heads in a single cutout.
     for(let j=0;j<36;j++){
       const x=.5+(r()-.5)*.41,y=.045+r()*.065,h=.29+r()*.63,end=clamp(x+(r()-.5)*.62,.055,.945);
       leaf(x,y,end,y+h,.008+r()*.014,.51+r()*.43,.02);
       if(j%7===0){line(x,y,end,y+h,.003,.56);leaf(end,y+h*.91,end+.012,min(.96,y+h+.09),.013,.80,.16,.78)}
     }
   }else if(id===6){
     // Japanese sasa / bamboo grass: angled stems and long lanceolate leaves.
     for(let j=0;j<9;j++){
       const a=(j-4)*.24,ex=.5+sin(a)*.40,ey=.24+cos(a)*(.57+.07*r());
       branch(.5+(r()-.5)*.19,.06,ex,ey,5,.87,.08)
     }
   }else if(id===8){
     // Sakura branches with actual five-petal silhouettes. Small groups of
     // blossoms replace foliage on the blossom-prone trees in spring.
     for(let j=0;j<10;j++){
       const a=(j-4.5)*.238,x=.5+sin(a)*(.37+.025*r()),y=.26+cos(a)*(.62+.035*r());
       line(.5,.085,x,y,.0048,.47);
       for(let k=0;k<8;k++){
         const t=.18+k*.106,xx=mix(.5,x,t),yy=mix(.085,y,t),side=k%2?1:-1;
         for(let f=0;f<3;f++){
           const ang=r()*TAU,L=.045+r()*.045,fx=xx+side*.035+cos(ang)*L,fy=yy+sin(ang)*L;
           line(xx,yy,fx,fy,.0028,.57);
           const size=.028+r()*.027;
           for(let i=0;i<5;i++){
             const q=i*TAU/5+ang;leaf(fx,fy,fx+cos(q)*size,fy+sin(q)*size,size*.43,.79+.20*r(),.03,.95)
           }
           line(fx,fy,fx+.001,fy+.001,.0055,.74,.79)
         }
       }
     }
   }else{
     // Three independent floral cutouts: cosmos, white daisies and violet
     // bellflower clusters. Each petal has a vein, soft shading and a contour.
     const count=id===10?12:id===9?7:9;
     for(let j=0;j<count;j++){
       const x=.33+.34*r(),ex=clamp(x+(r()-.5)*.42,.12,.88),ey=.29+.57*r();
       line(x,.055,ex,ey,.0038+.003*r(),.45);
       for(let k=1;k<5;k++)for(const side of [-1,1]){
         const t=k*.17,xx=mix(x,ex,t),yy=mix(.055,ey,t);
         leaf(xx,yy,xx+side*(.065+.045*r()),yy+.06+.05*r(),.018+.008*r(),.58+.22*r(),.37,.20)
       }
       const L=(id===9?.056:id===10?.043:.068)*(.75+.48*r()),petals=id===9?12:id===10?5:8,rot=r()*TAU;
       for(let k=0;k<petals;k++){
         const a=k*TAU/petals+rot;
         leaf(ex+cos(a)*L*.17,ey+sin(a)*L*.17,ex+cos(a)*L,ey+sin(a)*L,L*(id===9?.18:.38),.77+.20*r(),id===9?.05:.19,.96);
       }
       line(ex,ey,ex+.001,ey+.001,L*(id===9?.31:.21),.73,.76);
       for(let k=0;k<6;k++){const a=r()*TAU,rr=L*.18*r();line(ex+cos(a)*rr,ey+sin(a)*rr,ex+cos(a)*rr+.001,ey+sin(a)*rr,.0023,.91,.79)}
     }

   }
 }
 return bytes
}
// Pack four RGB material tiles and four tangent-space normal tiles into one
// power-of-two atlas. Normal derivation is tile-local, avoiding atlas seams.
function buildMaterialNormalAtlas(source,size=1024){
 if(size%2||source.length!==size*size*4)throw Error('Materialatlas ungültig');
 const n=size,half=n/2,area=n*n,out=new Uint8Array(area*8),h=new Float32Array(area);
 out.set(source,0);
 for(let i=0;i<area;i++)h[i]=(.299*source[i*4]+.587*source[i*4+1]+.114*source[i*4+2])/255;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const x0=floor(x/half)*half,y0=floor(y/half)*half,x1=x0+half-1,y1=y0+half-1;
   const a=clamp(x-1,x0,x1),b=clamp(x+1,x0,x1),c=clamp(y-1,y0,y1),d=clamp(y+1,y0,y1);
   // Sobel slope, including a little of the neighboring row/column.
   const dx=(h[y*n+a]-h[y*n+b])*.5+(h[c*n+a]-h[c*n+b]+h[d*n+a]-h[d*n+b])*.25;
   const dy=(h[c*n+x]-h[d*n+x])*.5+(h[c*n+a]-h[d*n+a]+h[c*n+b]-h[d*n+b])*.25;
   const strength=[2.15,2.6,2.05,2.8][(y>=half?2:0)+(x>=half?1:0)];
   const sx=clamp(dx*strength,-.88,.88),sy=clamp(dy*strength,-.88,.88),l=sqrt(1+sx*sx+sy*sy),k=(area+y*n+x)*4;
   out[k]=round((sx/l*.5+.5)*255);out[k+1]=round((sy/l*.5+.5)*255);out[k+2]=round((.5/l+.5)*255);out[k+3]=255;
 }
 return out
}
function materialFilterConfig(mode,maxAnisotropy=1){
 const m=clamp(round(Number(mode)||0),0,6);
 return {bilinear:m===1,nearest:m===2,anisotropy:m>=3?min(maxAnisotropy,2**(m-2)):1}
}
// Edge-adaptive screen-space antialiasing. Only the composited 3D frame
// is filtered; HUD, maps and the garage UI remain crisp at display resolution.
function lampColor(t={}){
 const color=([ [1,1,1],[.69,.88,1],[1,.83,.48],[.83,.95,1],[.82,.95,1],[.73,.91,1],[.88,.96,1],[.83,.91,1] ][t.headlight||0]||[1,1,1]);
 const tint=([[1,1,1],[.65,.70,.78],[1,.70,.35],[.56,.80,1],[.82,.53,1]][t.lampTint||0]||[1,1,1]);
 const strength=([.62,1,1.22,1.45][t.lampPower??1]||1)*(1+(t.rallyLights||0)*.07+(t.roofLights||0)*.06);
 return color.map((c,i)=>c*tint[i]*strength)
}
const aaNames=['Aus','Automatisch','FXAA · Schnell','FXAA · Hoch','TAA 2F · Stabil'];
function sceneAspect(gl){
 const cssW=typeof width==='number'?width:0,cssH=typeof heightPx==='number'?heightPx:0;
 return cssW>0&&cssH>0?cssW/cssH:Math.max(1,gl.drawingBufferWidth)/Math.max(1,gl.drawingBufferHeight)
}
function activeAA(){
 if(graphicsSafety)return 0;
 const mode=profile.antialias??1;
 const budget=effectiveBudget();
 if(mode===4)return budget>=3?1:budget>=2||gpu&&!gpu.sceneDepthExtension||(gpu?.sceneSize?gpu.sceneSize():[gpu?.gl?.drawingBufferWidth||0,gpu?.gl?.drawingBufferHeight||0]).reduce((a,b)=>a*b)>4200000||
   (typeof webgpuFrameActive==='function'&&webgpuFrameActive()&&gpuPostState?.hdr)?2:3;
 if(mode!==1)return mode===2?1:mode===3?2:0;
 if(budget>=3)return 0;
 return profile.quality>=2&&budget===0?2:1
}
function temporalCameraMeta(cam,hero,ratio,quality,budget){
 return {eye:[...cam.eye],heading:norm(vsub(cam.target,cam.eye)),fov:cam.fov,shift:cam.shift||0,shiftY:cam.shiftY||0,ratio,quality,budget,stage,id:hero.id,wall}
}
function temporalCameraStable(old,now){
 return !!old&&old.stage===now.stage&&old.id===now.id&&old.quality===now.quality&&old.budget===now.budget&&now.wall>=old.wall&&now.wall-old.wall<.10&&
   hypot(...vsub(old.eye,now.eye))<.0025&&vdot(old.heading,now.heading)>.99999995&&abs(old.fov-now.fov)<.00015&&
   abs(old.shift-now.shift)<.00001&&abs(old.shiftY-now.shiftY)<.00001&&abs(old.ratio-now.ratio)<.0001
}
function aaStatus(){
 const mode=profile.antialias??1;
 if(mode===0)return aaNames[0];
 if(gpu?.fallback)return aaNames[mode]+' (Canvas)';
 if(gpu&&(gpu.aaUnavailable||gpu.aaFailed))return aaNames[mode]+' (nicht verfügbar)';
 const actual=activeAA();
 return mode===1?aaNames[mode]+' · '+['Aus','Schnell','Hoch'][actual]:mode===4?(aaNames[mode]+(actual===0?' · Schutzmodus (Aus)':actual===1?' · FXAA Schnell':actual===3&&gpu?.temporalInUse?' · Verlauf':' · FXAA Hoch')):aaNames[mode]
}
// Lens radii are render pixels, never fractions of the framebuffer. The road
// stays readable on a 1080p, 1440p or 4K monitor and an in-car camera.
function sceneExposureTarget(day,dusk,night,tunnel,weather,studio){
 if(studio)return 0;
 return clamp(-.10*day+.10*dusk+.015*night+.15*(weather.fog||0)+.11*(weather.rain||0)+.21*tunnel,-.18,.32)
}
function exposureEase(previous,target,dt){return expTo(previous,target,target>previous?1.7:2.5,clamp(dt,0,.25))}
function lensBlurValues(hero,cam,photo,budget,w,h){
 const scale=clamp(h/1080,.65,1.12);
 const motionMode=clamp(round(profile.motionBlur||0),0,2),depthMode=clamp(round(profile.depthOfField||0),0,2);
 const motion=!hero.showroom&&!photo&&!cam.inside&&budget<2?[0,1.65,3.10][motionMode]*scale*smooth(14,51,abs(hero.speed||0)):0;
 const dof=(budget===0||photo)&&!cam.inside?(photo?[0,1.7,3.25]:[0,.65,1.35])[depthMode]*scale:0;
 return {motion,dof}
}
const aaVertex=`
attribute vec2 aPos;
varying vec2 vUV;
void main(){gl_Position=vec4(aPos,0.,1.);vUV=aPos*.5+.5;}
`;
// Scales the finished picture to the screen. Sixteen samples are weighted
// along the local edge, so lines stay thin and do not turn into steps.
const upscaleFragment=`
precision highp float;
uniform sampler2D uScene;
uniform vec2 uPixel;
uniform float uSharpen;
varying vec2 vUV;
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){
 vec2 pos=vUV/uPixel-.5,base=floor(pos),f=pos-base,at=(base+.5)*uPixel;
 float l=luma(texture2D(uScene,vUV+vec2(-1.,0.)*uPixel).rgb),r=luma(texture2D(uScene,vUV+vec2(1.,0.)*uPixel).rgb);
 float u=luma(texture2D(uScene,vUV+vec2(0.,1.)*uPixel).rgb),d=luma(texture2D(uScene,vUV+vec2(0.,-1.)*uPixel).rgb);
 float a=luma(texture2D(uScene,vUV+vec2(-1.,1.)*uPixel).rgb),b=luma(texture2D(uScene,vUV+vec2(1.,1.)*uPixel).rgb);
 float c=luma(texture2D(uScene,vUV+vec2(-1.,-1.)*uPixel).rgb),e=luma(texture2D(uScene,vUV+vec2(1.,-1.)*uPixel).rgb);
 vec2 grad=vec2((b+2.*r+e)-(a+2.*l+c),(a+2.*u+b)-(c+2.*d+e));
 float power=length(grad),edge=smoothstep(.06,.55,power);vec2 n=power>.001?grad/power:vec2(1.,0.);
 vec3 sum=vec3(0.),lo=vec3(9.),hi=vec3(-9.);float total=0.;
 for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){
   vec2 cell=vec2(float(x),float(y)),o=cell-f;vec3 s=texture2D(uScene,at+cell*uPixel).rgb;
   float across=dot(o,n),along=dot(o,vec2(-n.y,n.x));
   float q=min(4.,mix(dot(o,o),across*across*1.22+along*along*.52,edge));
   // Windowed polynomial close to Lanczos 2, slightly negative outside.
   float k=.4*q-1.,w=.25*q-1.,weight=(1.5625*k*k-.5625)*w*w;
   sum+=s*weight;total+=weight;
   if(x>=0&&x<=1&&y>=0&&y<=1){lo=min(lo,s);hi=max(hi,s);}
 }
 vec3 color=sum/max(.001,total);
 vec3 blur=(texture2D(uScene,vUV+vec2(.75,.25)*uPixel).rgb+texture2D(uScene,vUV+vec2(-.25,.75)*uPixel).rgb+texture2D(uScene,vUV+vec2(-.75,-.25)*uPixel).rgb+texture2D(uScene,vUV+vec2(.25,-.75)*uPixel).rgb)*.25;
 vec3 room=(hi-lo)*.12*uSharpen;
 color=clamp(color+(color-blur)*uSharpen,lo-room,hi+room);
 gl_FragColor=vec4(clamp(color,0.,1.),1.);
}`;
// Quarter-resolution highlight extraction and separable Gaussian bloom.
const bloomFragment=`
precision mediump float;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uPass;
varying vec2 vUV;
vec3 highlight(vec3 c){
 float peak=max(c.r,max(c.g,c.b));
 float knee=smoothstep(.68,.94,peak);
 return c*knee*max(0.,peak-.60)*1.7;
}
void main(){
 vec3 c;
 if(uPass<.5){
   vec2 p=uTexel*1.65;
   c=highlight(texture2D(uSource,vUV).rgb)*.36;
   c+=(highlight(texture2D(uSource,vUV+vec2(p.x,p.y)).rgb)+highlight(texture2D(uSource,vUV+vec2(-p.x,p.y)).rgb)+highlight(texture2D(uSource,vUV+vec2(p.x,-p.y)).rgb)+highlight(texture2D(uSource,vUV-p).rgb))*.16;
 }else{
   vec2 p=uPass<1.5?vec2(uTexel.x,0.):vec2(0.,uTexel.y);
   c=texture2D(uSource,vUV).rgb*.227027;
   c+=(texture2D(uSource,vUV+p*1.384615).rgb+texture2D(uSource,vUV-p*1.384615).rgb)*.316216;
   c+=(texture2D(uSource,vUV+p*3.230769).rgb+texture2D(uSource,vUV-p*3.230769).rgb)*.070270;
 }
 gl_FragColor=vec4(c,1.);
}`;
// Light shafts: march from each pixel towards the projected sun and collect
// unobstructed sky. Added to the reduced bloom buffer before its two blurs,
// so no extra texture, target or full-resolution pass is needed.
const shaftFragment=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uSource,uDepth;
uniform vec4 uShaft; // sun UV, strength, aspect
uniform vec3 uShaftTint;
varying vec2 vUV;
void main(){
 vec2 delta=uShaft.xy-vUV;
 float span=length(delta*vec2(uShaft.w,1.));
 float reach=min(1.,.62/max(.001,span));
 float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float light=0.,weight=1.,total=0.;
 for(int i=0;i<20;i++){
   vec2 uv=vUV+delta*reach*(float(i)+jitter)/20.;
   if(min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y))>0.){
     float open=smoothstep(.9996,.99995,texture2D(uDepth,uv).r);
     vec2 q=(uv-uShaft.xy)*vec2(uShaft.w,1.);
     light+=weight*open*exp(-dot(q,q)*4.2);
   }
   total+=weight;weight*=.965;
 }
 // Open sky is already bright: keep its colour and light the silhouettes.
 float own=smoothstep(.9996,.99995,texture2D(uDepth,vUV).r);
 light=light/total*(1.-smoothstep(.55,1.25,span))*mix(1.,.24,own);
 light/=1.+light*.9;
 gl_FragColor=vec4(uShaftTint*light*uShaft.z,1.);
}`;
const aaFragment=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uScene;
uniform vec2 uPixel;
uniform float uQuality;
uniform sampler2D uSceneDepth;
uniform vec4 uFx; // motion radius px, focus radius px, color look, bloom
uniform vec4 uFocus; // projected car center, distance in view space, depth availability
uniform float uAO;
uniform sampler2D uBloomTex;
uniform float uBloomReady;
uniform vec4 uLens; // vignette, grain, chromatic dispersion, flare
uniform vec4 uHeat; // ambient, exhaust, simulation time, aspect
uniform vec4 uHeatSource; // projected exhaust UV, view depth, radius
uniform vec4 uOptics; // sun UV, exposure in stops, grain time
uniform vec4 uTraceProjection; // projection scale and optical offsets
uniform vec2 uDepthRange; // near/far of the actual scene projection
uniform float uTraceStrength; // optional depth-buffer screen-space ray tracing
uniform sampler2D uHistory;
uniform float uHistoryReady,uSharpen;
uniform vec4 uLook; // golden day, cold night, haze, vignette

varying vec2 vUV;
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 antiAlias(vec3 m){
 if(uQuality<.5)return m;
 vec3 nw=texture2D(uScene,vUV+vec2(-1.,1.)*uPixel).rgb;
 vec3 ne=texture2D(uScene,vUV+vec2(1.,1.)*uPixel).rgb;
 vec3 sw=texture2D(uScene,vUV+vec2(-1.,-1.)*uPixel).rgb;
 vec3 se=texture2D(uScene,vUV+vec2(1.,-1.)*uPixel).rgb;
 float lm=luma(m),a=luma(nw),b=luma(ne),c=luma(sw),d=luma(se);
 float lo=min(lm,min(min(a,b),min(c,d))),hi=max(lm,max(max(a,b),max(c,d)));
 float contrast=hi-lo;
 // Avoid blurring flat regions or subtle texture details.
 if(contrast<max(uQuality>1.5?.024:.042,hi*(uQuality>1.5?.095:.15))){return m;}
 vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d));
 float reduction=max((a+b+c+d)*(.25*.125),.0078125);
 float span=uQuality>1.5?8.:4.;
 dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduction),vec2(-span),vec2(span))*uPixel;
 vec3 first=.5*(texture2D(uScene,vUV-dir/6.).rgb+texture2D(uScene,vUV+dir/6.).rgb);
 if(uQuality<1.5){return first;}
 vec3 second=first*.5+.25*(texture2D(uScene,vUV-.5*dir).rgb+texture2D(uScene,vUV+.5*dir).rgb);
 float l=luma(second);
 vec3 result=l<lo||l>hi?first:second;
 // Mild subpixel correction for isolated thin edges, not a whole-frame blur.
 float average=(a+b+c+d)*.25;
 float sub=clamp(abs(lm-average)/max(contrast,.001),0.,1.);
 result=mix(result,(nw+ne+sw+se)*.25,sub*sub*.17);
 return result;
}
float sceneDistance(vec2 uv){
 float d=texture2D(uSceneDepth,uv).r;
 float n=uDepthRange.x>0.?uDepthRange.x:.19,f=uDepthRange.y>n?uDepthRange.y:750.;
 return n*f/max(n,f-d*(f-n));
}
vec3 tracePosition(vec2 uv,float d){
 vec2 xy=((uv*2.-1.+uTraceProjection.zw)/uTraceProjection.xy)*d;
 return vec3(xy,-d);
}
vec2 traceUV(vec3 p){return .5*vec2(p.x*uTraceProjection.x/max(.19,-p.z)-uTraceProjection.z,p.y*uTraceProjection.y/max(.19,-p.z)-uTraceProjection.w)+.5;}
// Reconstruct surface normals from the nearby depth samples. At a
// silhouette take the same-surface neighbour instead of crossing the edge.
vec3 screenRayReflection(vec3 base,float strength,float d){
 if(d<.32||d>62.||strength<.085)return base;
 vec2 tx=vec2(uPixel.x*2.,0.),ty=vec2(0.,uPixel.y*2.);
 float l=sceneDistance(vUV-tx),r=sceneDistance(vUV+tx),b=sceneDistance(vUV-ty),t=sceneDistance(vUV+ty);
 if(min(abs(l-d),abs(r-d))>max(.095,d*.032)||min(abs(b-d),abs(t-d))>max(.095,d*.032))return base;
 vec3 p=tracePosition(vUV,d);
 vec3 dx=abs(l-d)<abs(r-d)?p-tracePosition(vUV-tx,l):tracePosition(vUV+tx,r)-p;
 vec3 dy=abs(b-d)<abs(t-d)?p-tracePosition(vUV-ty,b):tracePosition(vUV+ty,t)-p;
 vec3 N=normalize(cross(dx,dy));if(dot(N,-p)<0.)N=-N;
 vec3 incident=normalize(p),ray=reflect(incident,N);
 float fresnel=.30+.70*pow(1.-clamp(dot(-incident,N),0.,1.),3.);
 float weight=strength*fresnel*uTraceStrength*(1.-smoothstep(34.,62.,d));
 if(weight<.025)return base;
 vec3 start=p+N*max(.035,d*.0015);
 float last=.08;float lastDelta=-.04;
 for(int i=0;i<16;i++){
   float f=float(i),distance=.16+.13*f+.085*f*f;
   vec3 samplePoint=start+ray*distance;
   if(samplePoint.z>-.23)break;
   vec2 uv=traceUV(samplePoint);
   if(min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y))<.015)break;
   float depth=sceneDistance(uv),delta=-samplePoint.z-depth;
   if(depth<735.&&delta>=0.&&lastDelta<0.&&distance>.29){
     float low=last,high=distance;
     // Refine the first depth crossing. Reject implausible intersections and
     // the initial surface, rather than reflecting the whole frame.
     for(int j=0;j<4;j++){
       float mid=(low+high)*.5;vec3 q=start+ray*mid;
       vec2 hitUV=traceUV(q);float sd=sceneDistance(hitUV);
       if(-q.z>sd)high=mid;else low=mid;
     }
     vec3 q=start+ray*high;vec2 hitUV=traceUV(q);
     float sd=sceneDistance(hitUV),error=abs(-q.z-sd);
     if(error<max(.22,sd*.025)&&length((hitUV-vUV)/uPixel)>3.&&sd<735.){
       float fade=smoothstep(.015,.13,min(min(hitUV.x,hitUV.y),min(1.-hitUV.x,1.-hitUV.y)))*(1.-smoothstep(11.,24.,high));
       vec3 reflected=texture2D(uScene,hitUV).rgb;
       return mix(base,reflected,clamp(weight*fade*.82,0.,.7));
     }
   }
   last=distance;lastDelta=delta;
 }
 // The existing dynamic environment/road reflection is the off-screen fallback.
 return base;
}
// Keep FXAA as the displayed result. Only add a tiny, clipped difference
// from the previous raw frame when camera and car are almost stationary.
// No reprojected edges, alternating render targets, or history in HDR.
vec3 temporalResolve(vec3 cur){
 if(uHistoryReady<.5)return cur;
 vec3 raw=texture2D(uScene,vUV).rgb,prior=texture2D(uHistory,vUV).rgb;
 vec3 delta=prior-raw;
 float agree=1.-smoothstep(.012,.062,length(delta));
 return clamp(cur+clamp(delta,vec3(-.035),vec3(.035))*.28*agree,0.,1.);
}
// Read the material flag at the same nearest texel as the depth
// texture, not a blended leaf/road alpha at the edge of a sprite.
bool contactMask(vec2 uv){
 vec2 center=(floor(uv/uPixel)+.5)*uPixel;
 return texture2D(uScene,center).a>.94;
}
vec3 contactOcclusion(vec3 c,float d){
 if(uAO<.001||uFocus.w<.5||d<.45||d>62.)return c;
 vec2 tx=vec2(uPixel.x,0.),ty=vec2(0.,uPixel.y);
 float lx=sceneDistance(vUV-tx),rx=sceneDistance(vUV+tx),by=sceneDistance(vUV-ty),tyd=sceneDistance(vUV+ty);
 vec3 p=tracePosition(vUV,d);
 vec3 dx=abs(lx-d)<abs(rx-d)?p-tracePosition(vUV-tx,lx):tracePosition(vUV+tx,rx)-p;
 vec3 dy=abs(by-d)<abs(tyd-d)?p-tracePosition(vUV-ty,by):tracePosition(vUV+ty,tyd)-p;
 if(min(abs(lx-d),abs(rx-d))>max(.095,d*.032)||min(abs(by-d),abs(tyd-d))>max(.095,d*.032)||length(dx)<.0001||length(dy)<.0001)return c;
 vec3 n=normalize(cross(dx,dy));if(dot(n,-p)<0.)n=-n;
 float occ=0.;
 float radius=clamp(22./max(1.6,d),1.6,6.2),reach=clamp(d*.061,.26,1.10);
 for(int i=0;i<6;i++){
   float a=float(i)*1.04719755+.52;
   vec2 uv=vUV+uPixel*radius*vec2(cos(a),sin(a));
   // Ignore visible grass, ferns, shrubs and sky as occluders, even
   // though their normal scene depth is still used for proper visibility.
   if(contactMask(uv))continue;
   float sd=sceneDistance(uv);
   vec3 delta=tracePosition(uv,sd)-p;
   float distance=length(delta);
   if(distance>.025&&distance<reach){
     float cosine=max(0.,dot(n,delta/max(.01,distance))-.10);
     occ+=cosine*(1.-smoothstep(reach*.20,reach,distance));
   }
 }
 return c*(1.-min(.34,occ*.26*uAO)*(1.-smoothstep(33.,62.,d)));
}
// Two film looks as real grading, not a colour sheet over the picture: deep
// blacks, split tones, and lamps that keep their own colour.
vec3 filmLook(vec3 c,float d){
 float day=uLook.x,cold=uLook.y,lamp=smoothstep(.16,.46,c.r-max(c.g*1.04,c.b));
 // Golden day: green turns to autumn, light to amber, shade to umber.
 vec3 a=c;float green=max(0.,a.g-max(a.r,a.b));a.r+=green*1.55;a.g-=green*.16;a.b*=1.-min(.6,green*2.2);
 float haze=(1.-exp(-d*.0060))*uLook.z;a=mix(a,vec3(.84,.64,.40)*(.42+.72*luma(a)),haze);
 a=max(vec3(0.),a-.022)*1.05;a=mix(a,a*a*(3.-2.*a),.50);
 float l=luma(a);vec3 split=l*mix(vec3(1.16,.87,.56),vec3(1.12,.99,.76),smoothstep(.10,.80,l));
 a=mix(a*vec3(1.07,.96,.80),split,.46*(1.-.72*lamp));
 // Cold night: grey violet road, ink black sky, warm windows stay warm.
 vec3 b=c;float warm=smoothstep(.05,.30,b.r-b.b),lb=luma(b);b*=1.+.85*smoothstep(.012,.07,lb)*(1.-smoothstep(.10,.42,lb));lb=luma(b);
 b=mix(vec3(lb)*vec3(.99,.95,1.10),b,mix(.42,1.,max(warm,lamp)));
 b=max(vec3(0.),b-.011)*1.08;b=mix(b,b*b*(3.-2.*b),.34);b+=vec3(.20,.09,.0)*warm*lb;
 c=mix(mix(c,a,day),b,cold);
 vec2 q=vUV-.5;return c*(1.-uLook.w*smoothstep(.16,.62,dot(q,q)*1.75));
}
void main(){
 vec4 source=texture2D(uScene,vUV);
 vec3 c=antiAlias(source.rgb);
 if(uHistoryReady>.5)c=temporalResolve(c);
 if(uTraceStrength>.01&&uFocus.w>.5&&source.a<.81)c=screenRayReflection(c,1.-source.a/.88,sceneDistance(vUV));
 vec2 centered=vUV-uFocus.xy;
 vec2 aspect=vec2(uPixel.y/uPixel.x,1.);
 float heroMask=smoothstep(.37,.83,length(centered*aspect));
 float d=0.;
 if(uFocus.w>.5&&(uFx.y>.0||uFx.x>.0||uAO>.0||uHeat.x+uHeat.y>.001))d=sceneDistance(vUV);
 // Reconstructed view-space normals suppress depth-edge halos while
 // preserving wheel, bumper and building contact shading, not low plants.
 if(uAO>.001&&uFocus.w>.5&&source.a<.94)c=contactOcclusion(c,d);
 if(uSharpen>.005){
   vec3 a=texture2D(uScene,vUV+vec2(uPixel.x,0.)).rgb,b=texture2D(uScene,vUV-vec2(uPixel.x,0.)).rgb;
   vec3 e=texture2D(uScene,vUV+vec2(0.,uPixel.y)).rgb,f=texture2D(uScene,vUV-vec2(0.,uPixel.y)).rgb;
   vec3 mean=(a+b+e+f)*.25,lo=min(c,min(min(a,b),min(e,f))),hi=max(c,max(max(a,b),max(e,f)));
   float edge=length(hi-lo);c=clamp(c+(c-mean)*uSharpen*(1.-smoothstep(.28,.83,edge)),lo-.012,hi+.012);
 }
 // Heat refraction only samples background at a similar scene depth.
 // This keeps the car silhouette and foreground obstacles stable.
 if(uFocus.w>.5&&uHeat.x+uHeat.y>.001){
   float ground=smoothstep(.035,.18,vUV.y)*(1.-smoothstep(.50,.70,vUV.y));
   float ambient=uHeat.x*ground*smoothstep(27.,48.,d)*(1.-smoothstep(135.,210.,d));
   vec2 delta=(vUV-uHeatSource.xy)*vec2(uHeat.w,1.);
   delta.y-=uHeatSource.w*.42;
   float plume=uHeat.y*(1.-smoothstep(.05,1.,length(delta/vec2(max(.01,uHeatSource.w*.64),max(.01,uHeatSource.w*1.35)))))*smoothstep(uHeatSource.z+.18,uHeatSource.z+1.3,d);
   float strength=clamp(ambient+plume,0.,1.);
   if(strength>.015){
     float t=uHeat.z;
     vec2 wave=vec2(sin(vUV.y*205.-t*5.7+sin(vUV.x*67.+t*1.2)*2.)+sin(vUV.y*353.-t*7.8+vUV.x*95.)*.33,cos(vUV.x*158.+vUV.y*89.-t*4.1)*.40);
     vec2 refracted=clamp(vUV+wave*uPixel*strength*2.2,vec2(.002),vec2(.998));
     float sd=sceneDistance(refracted);
     float safe=1.-smoothstep(max(.16,d*.012),max(.36,d*.037),abs(sd-d));
     c=mix(c,texture2D(uScene,refracted).rgb,safe*strength*.66);
   }
 }
 // Bounded pixel-space motion blur, not a resolution-dependent smear.
 // A wide sharp centre protects the car and the road ahead, even without depth.
 if(uFx.x>.001){
   float mask=heroMask;
   if(uFocus.w>.5)mask*=mix(.40,1.,smoothstep(uFocus.z*.85,uFocus.z*2.8,d));
   vec2 radial=centered/uPixel;
   vec2 v=radial/max(1.,length(radial))*uPixel*uFx.x*mask;
   if(mask>.035)c=mix(c,texture2D(uScene,vUV-v*.55).rgb*.25+texture2D(uScene,vUV+v*.35).rgb*.40+texture2D(uScene,vUV+v).rgb*.35,.36*mask);
 }
 // Broad plane of focus in driving mode, slight distant softness. Photo
 // mode may use its own higher radius, but depth discontinuities stay crisp.
 if(uFx.y>.0&&uFocus.w>.5){
   float delta=abs(d-uFocus.z)/max(uFocus.z,1.);
   float coc=smoothstep(.38,4.2,delta);
   float radius=coc*uFx.y;
   if(radius>.32){
     vec2 px=uPixel*radius;
     vec3 sum=c*3.;float total=3.;
     for(int i=0;i<6;i++){
       float a=float(i)*1.0471976;
       vec2 uv=vUV+px*vec2(cos(a),sin(a));
       float sd=sceneDistance(uv);
       float weight=exp(-abs(sd-d)/max(.35,d*.14));
       sum+=texture2D(uScene,uv).rgb*weight;total+=weight;
     }
     c=mix(c,sum/total,smoothstep(.32,1.7,radius)*.70);
   }
 }
 // Very small chromatic separation at the lens edge; the centre stays clear.
 if(uLens.z>.001){
   vec2 off=(vUV-.5)*uPixel*uLens.z*2.4;
   float edge=smoothstep(.18,.69,length((vUV-.5)*aspect));
   vec3 dispersed=vec3(texture2D(uScene,vUV+off).r,c.g,texture2D(uScene,vUV-off).b);
   c=mix(c,dispersed,edge*.67);
 }
 // Actual defocused highlight buffer, with local fallback on older devices.
 if(uFx.w>.001&&uBloomReady>.5){c+=texture2D(uBloomTex,vUV).rgb*uFx.w;}
 else if(uFx.w>.001){
   vec2 px=uPixel*4.5;
   vec3 bright=max(vec3(0.),texture2D(uScene,vUV+vec2(px.x,0.)).rgb-.76);
   bright+=max(vec3(0.),texture2D(uScene,vUV-vec2(px.x,0.)).rgb-.76);
   bright+=max(vec3(0.),texture2D(uScene,vUV+vec2(0.,px.y)).rgb-.76);
   bright+=max(vec3(0.),texture2D(uScene,vUV-vec2(0.,px.y)).rgb-.76);
   c+=bright*uFx.w*.25;
 }
 if(uFx.z>.001){
   float l=luma(c);
   vec3 film=mix(vec3(l),c,1.025-.10*smoothstep(.64,1.,l));
   film+=vec3(.004,.006,.010)*smoothstep(.015,.13,l)*(1.-smoothstep(.15,.58,l));
   film=mix(film,film*film*(3.-2.*film),.10);
   film+=vec3(.012)*sin(clamp(l,0.,1.)*3.14159);
   c=mix(c,film,uFx.z);
 }
 if(uLook.x+uLook.y>.001)c=filmLook(clamp(c,0.,1.),uFocus.w>.5?min(260.,sceneDistance(vUV)):0.);
 // Lens flare from the actual projected solar disc, depth tested with
 // neighbouring samples so it smoothly disappears at trees and building edges.
 if(uLens.w>.001){
   vec2 sun=clamp(uOptics.xy,vec2(.002),vec2(.998));
   float vis=0.;
   for(int i=0;i<5;i++){
     float a=float(i)*1.256637;
     vec2 uv=clamp(sun+uPixel*4.*vec2(cos(a),sin(a)),vec2(.002),vec2(.998));
     float depth=texture2D(uSceneDepth,uv).r;
     vec3 sunColor=texture2D(uScene,uv).rgb;
     vis+=uFocus.w>.5?smoothstep(.99983,.99998,depth)*smoothstep(.40,.76,luma(sunColor)):smoothstep(.73,.97,luma(sunColor));
   }
   float visible=vis*.2;
   vec2 q=(vUV-uOptics.xy)*aspect;
   float rad=length(q);
   float halo=exp(-rad*7.)*.21+exp(-dot(q,q)*255.)*.27;
   float ring=exp(-pow(abs(rad-.087)*29.,2.))*.034;
   float streak=exp(-abs(q.y)*315.)*exp(-abs(q.x)*3.3)*.115;
   vec2 axis=vec2(.5)-uOptics.xy;
   vec2 ghost1=(vUV-(vec2(.5)+axis*.44))*aspect;
   vec2 ghost2=(vUV-(vec2(.5)+axis*1.13))*aspect;
   vec2 ghost3=(vUV-(vec2(.5)-axis*.24))*aspect;
   float a=length(ghost1),b=length(ghost2),e=length(ghost3);
   float ghosts=exp(-pow(abs(a-.041)*47.,2.))*.048+exp(-dot(ghost2,ghost2)*96.)*.033;
   vec3 optic=vec3(1.,.74,.42)*(halo+streak+ring)+vec3(.35,.82,1.)*ghosts+vec3(.82,.38,.24)*exp(-e*16.)*.025;
   c+=optic*visible*uLens.w;
 }
 if(abs(uOptics.z)>.001){
   // Shoulder protects bright paint and skies as exposure is raised.
   float gain=exp2(uOptics.z);
   c=c*gain/max(vec3(1.),vec3(1.)+(gain-1.)*c*.72);
 }
 if(uLens.x>.001)c*=1.-uLens.x*smoothstep(.48,1.34,length((vUV-.5)*2.));
 if(uLens.y>.001){
   float n=fract(sin(dot(floor(gl_FragCoord.xy)+uOptics.w,vec2(12.9898,78.233)))*43758.5453)-.5;
   c+=n*uLens.y*(.45+.55*(1.-luma(c)));
 }
 gl_FragColor=vec4(clamp(c,0.,1.),1.);
}
`;
let gpu;
// Budgeted shared depth atlas. Full darkness does not reserve a large
// unused sun map. Day and dusk retain their normal directional shadows.
function headShadowPlan(dark,quality,budget,enabled=true,studio=false){
 if(!enabled||studio||dark<.025)return {mode:0,size:0};
 const size=[256,384,512,768][clamp(quality,0,3)]||384;
 return {mode:budget>=3?0:quality===0||budget>=2||quality===1&&budget===1?1:2,size}
}
function sunShadowPlan(quality,budget,studio,mobile,enabled,farEnabled=true,fine=false){
 if(!enabled)return {vehicle:0,far:0,reach:24};
 const vehicle=budget===1?384:studio?(fine?1536:768):fine?2048:[0,512,768,1024][quality]||0;
 const far=farEnabled&&!studio&&!mobile&&quality===3&&budget===0?(fine?1536:768):0;
 return {vehicle,far,reach:studio?8.5:budget===1?19:quality===3?27:24}
}
function shadowAtlasLayout(limit,requested,headRequested=0,withSun=true,vehicleRequested=0,farRequested=0){
 limit=max(0,floor(limit));const head=headRequested?min(headRequested,floor(limit/3)):0;
 // Additional maps share the row beneath the environment map. Limit them
 // before allocating; never consume an extra texture unit or exceed GPU caps.
 let vehicle=withSun?min(vehicleRequested,max(0,limit-head*2),max(0,limit-512)):0;
 vehicle=vehicle>=256?floor(vehicle):0;
 let far=withSun&&vehicle?min(farRequested,max(0,limit-head*2-vehicle),max(0,limit-512)):0;
 far=far>=512?floor(far):0;
 const row=max(head,vehicle,far),sun=withSun||!head?min(requested,limit-row):0;
 const w=max(sun,head*2+vehicle+far),h=sun+row;
 return vehicle||far?{sun,head,w,h,vehicle,far,vehicleX:head*2,farX:head*2+vehicle}:{sun,head,w,h}
}
// Snap the directional view in light space in whole texels, not in world X/Z.
// Keeping z untouched preserves the original depth and slope bias.
function snapShadowVP(vp,size){
 if(size>0){const step=2/size;vp[12]=round(vp[12]/step)*step;vp[13]=round(vp[13]/step)*step}
 return vp
}
function directionalShadowVP(target,dir,reach,distance,size){
 const eye=target.map((v,i)=>v+dir[i]*distance);
 const ortho=new Float32Array([1/reach,0,0,0,0,1/reach,0,0,0,0,-1/distance,0,0,0,-1,1]);
 return snapShadowVP(mul(ortho,look(eye,target)),size)
}
// Crop the cached near projection around the current vehicle. Both depth maps
// use exactly the same light direction and normalized depth, so a cheap UV
// transform in the fragment shader replaces an additional varying and matrix.
function vehicleShadowProjection(base,nearReach,reach,center,size){
 const scale=nearReach/reach,clip=transform(base,center),vp=new Float32Array(base);
 for(const i of [0,1,4,5,8,9,12,13])vp[i]*=scale;
 vp[12]-=clip[0]*scale;vp[13]-=clip[1]*scale;snapShadowVP(vp,size);
 const uv=[scale,(1-scale+vp[12]-scale*base[12])*.5,(1-scale+vp[13]-scale*base[13])*.5,0];
 return {vp,uv}
}
function atlasSunRegion(atlas,kind){
 const size=atlas[kind]||0;
 return size?[size,size/atlas.w,size/atlas.h,atlas[kind+'X']/atlas.w]:[0,0,0,0]
}
function headShadowCamera(lights,mode,index){
 const a=lights[0],b=lights[1],one=index?b:a;
 const position=mode===1?a.head.map((v,k)=>(v+b.head[k])*.5):one.head;
 const direction=mode===1?norm(a.forward.map((v,k)=>v+b.forward[k])):one.forward;
 // The projector starts a little ahead of the physical optic, so its
 // near plane never intersects the damaged or vibrating lamp housing.
 const eye=position.map((v,i)=>v+direction[i]*.075),target=eye.map((v,i)=>v+direction[i]*20);
 const vertical=abs(direction[1])>.96?[0,0,1]:up;
 return {eye,dir:direction,vp:mul(perspective(1.22,1,.18,70),look(eye,target,vertical))}
}
function npcLampAnchors(v){
 if(!v.truck)return vehicleLightAnchors(v,v.body,vehicleBodyFrame(v),false);
 const frame=truckFrame(v.truckPose||tractorPose(v)),direction=norm(vsub(transform(frame,[0,1.03,-3]),transform(frame,[0,1.11,-2])));
 const lights=[-1,1].map(side=>({head:transform(frame,[side*.87,1.08,-2.05]),tail:transform(v.trailer?truckFrame(v.trailer):frame,[side*(v.trailer?.91:.86),v.trailer?1.24:.93,v.trailer?5.215:2.41]),strength:1,backStrength:1}));
 return {lights,direction}
}
function npcLightClearance(v,p,direction,limit,key="front"){
 const cache=v.npcClearances||(v.npcClearances={}),old=cache[key];
 const jump=!old||wall<old.updated||hypot(old.x-p[0],old.z-p[2])>13;
 const needs=jump||wall-old.at>.16||hypot(old.x-p[0],old.z-p[2])>2.4||abs(angle(v.a-old.a))>.13;
 let current=old;
 if(needs){
   const a={x:p[0],y:p[1],z:p[2]};
   const blocked=range=>{
     const b={x:a.x+direction[0]*range,y:a.y+clamp(direction[1]+.045,-.20,.14)*range,z:a.z+direction[2]*range};
     if(sightBlocked(a,b,0,0))return true;
     for(const f of [.33,.66,1])if(height(mix(a.x,b.x,f),mix(a.z,b.z,f))>mix(a.y,b.y,f)+.25)return true;return false
   };
   let lo=2,hi=limit;
   if(blocked(hi)){for(let i=0;i<5;i++){const m=(lo+hi)*.5;if(blocked(m))hi=m;else lo=m}hi=max(2,lo)}
   current=cache[key]={at:wall,updated:wall,x:p[0],z:p[2],a:v.a,target:hi,range:jump?hi:old.range};
 }
 current.range=expTo(current.range,current.target,current.target<current.range?18:9,clamp(wall-(old?.updated??wall),0,.16));
 current.updated=wall;return current.range
}
const trafficLightHistory=new WeakMap(),headlightReceiverHistory=new WeakMap();
function npcHeadlightSelection(hero,cam,budget,dark){
 const count=budget>=2?2:3,chosen=[],previous=trafficLightHistory.get(hero)||[];
 if(hero.showroom||dark<.035||typeof opponents==='undefined')return [];
 for(const v of opponents){
   if(v===hero||v.finished||v.wreck||v.crashed)continue;
   const d=hypot(v.x-cam.eye[0],v.z-cam.eye[2]);
   if(d>72)continue;
   const score=d+abs(v.y-cam.eye[1])*.9-(previous.includes(v)?6:0);
   let i=chosen.length;while(i>0&&chosen[i-1].score>score)i--;
   if(i<count){chosen.splice(i,0,{v,score});if(chosen.length>count)chosen.pop()}
 }
 trafficLightHistory.set(hero,chosen.map(c=>c.v));
 return chosen.map(({v})=>{
   const fade=1-smooth(59,72,hypot(v.x-cam.eye[0],v.z-cam.eye[2]));
   const a=npcLampAnchors(v),p=a.lights[0].head.map((x,i)=>(x+a.lights[1].head[i])*.5),strength=(a.lights[0].strength+a.lights[1].strength)*.5;
   const range=min(...a.lights.map((l,i)=>npcLightClearance(v,l.head,a.direction,v.truck?37:33,'front'+i)));
   const rear=a.lights[0].tail.map((x,i)=>(x+a.lights[1].tail[i])*.5),rearA=v.truck&&v.trailer?v.trailer.a:v.a,rd=norm([-sin(rearA),-.12,cos(rearA)]);
   const rr=min(...a.lights.map((l,i)=>npcLightClearance(v,l.tail,rd,10,'rear'+i)));
   const spread=a.lights[0].head.map((x,i)=>(x-a.lights[1].head[i])*.5),half=hypot(a.lights[0].tail[0]-a.lights[1].tail[0],a.lights[0].tail[2]-a.lights[1].tail[2])*.5;
   return {source:[...p,dark*fade*strength*(v.police?1.13:1)],direction:[...a.direction,range],rear:[...rear,dark*fade*(v.braking?1.65:.75)*(a.lights[0].backStrength+a.lights[1].backStrength)*.5],spread:[...spread,half],rearDir:[...rd,rr]};
 })
}
function policeBeaconPulse(side,at=wall){
 return .14+.86*smooth(-.12,.12,sin(at*13)*side)
}
function policeBeaconAnchor(v,side,frame=vehicleBodyFrame(v)){
 const spot=v.body?.beacon,local=spot?[spot[0]*side,spot[1],spot[2]]:v.carrier?[.72*side,2.38,-1.02]:v.armoredTruck?[.44*side,2.66,-.38]:v.heavyPolice?[.39*side,2.18,.18]:[.36*side,(v.body?.roof??1.35)+.20,.2];
 return vehicleAnchor(v,local,frame)
}
function policeBeaconSelection(hero,cam,budget,dark,at=wall){
 if(hero.showroom||typeof opponents==='undefined')return [];
 const count=budget>=2?1:2,chosen=[];
 for(const v of opponents){
   if(v===hero||!v.police||v.patrol||v.wreck||v.finished)continue;
   const d=hypot(v.x-cam.eye[0],v.z-cam.eye[2]);
   if(d>48)continue;
   const score=d+abs((v.y??0)-cam.eye[1])*.65;
   let i=chosen.length;while(i>0&&chosen[i-1].score>score)i--;
   if(i<count){chosen.splice(i,0,{v,score});if(chosen.length>count)chosen.pop()}
 }
 return chosen.map(({v})=>{
   const frame=vehicleBodyFrame(v),blue=policeBeaconAnchor(v,-1,frame),red=policeBeaconAnchor(v,1,frame);
   // A cheap cached line of sight reduction prevents most obvious
   // light leakage from unseen cars behind buildings. Real surfaces
   // still get directional diffuse and wet specular illumination.
   const s={x:(blue[0]+red[0])*.5,y:(blue[1]+red[1])*.5,z:(blue[2]+red[2])*.5};
   const c={x:cam.eye[0],y:cam.eye[1],z:cam.eye[2]},old=v.beaconVisibility;
   let visibility=1;
   if(old&&at-old.at<.16&&at>=old.at&&hypot(old.x-v.x,old.z-v.z)<2&&hypot(old.cx-c.x,old.cz-c.z)<3)visibility=old.value;
   else{
     if(hypot(s.x-c.x,s.z-c.z)>7&&sightBlocked(s,c,0,0)&&sightBlocked(s,hero,0,1.1))visibility=.08;
     v.beaconVisibility={at,x:v.x,z:v.z,cx:c.x,cz:c.z,value:visibility}
   }
   const strength=visibility*(.34+1.40*clamp(dark));
   return {v,blue:[...blue,strength*policeBeaconPulse(-1,at)],red:[...red,strength*policeBeaconPulse(1,at)]}
 })
}
// A deterministic, sparse schedule for a natural sky event. No new meshes,
// textures, timers or particles; the same event is visible in all sky views.
function meteorSkyState(at,night,w,studio=false){
 if(studio||night<.42||(w.cloud||0)>.78||(w.rain||0)>.2||(w.fog||0)>.6||(w.snow||0)>.32)return [0,0,-1,1];
 const period=64,cycle=floor(at/period),random=rng((cycle*16777619+79461)>>>0);
 const start=7+random()*42,az=(random()-.5)*TAU,elevation=.36+random()*.52,side=random()<.5?-1:1,duration=1.25+random()*.58;
 const t=(at-cycle*period-start)/duration;
 return [az,elevation,t>=0&&t<=1?t:-1,side]
}
// The receiver is deliberately not in its own dynamic depth comparison.
// Static buildings and hills still occlude the player's lights through a
// bounded, smoothed LOS check. Road and other object shadows stay in the atlas.
function vehicleHeadlightVisibility(v,hero,source,enabled,at=wall){
 if(!source||v===hero||hero.showroom)return 0;
 const dx=v.x-hero.x,dz=v.z-hero.z,d=hypot(dx,dz);
 const along=dx*source.direction[0]+dz*source.direction[2],side=abs(dx*source.direction[2]-dz*source.direction[0]);
 if(d>72||along<-3||side>8+max(0,along)*.33)return 0;
 if(!enabled)return 1;
 const old=headlightReceiverHistory.get(v),origin=source.lights[0].head,target={x:v.x,y:v.y+(v.truck?1.35:.87),z:v.z};
 const reset=!old||old.hero!==hero||at<old.updated||hypot(v.x-old.x,v.z-old.z)>18||hypot(origin[0]-old.ox,origin[2]-old.oz)>18;
 const refresh=reset||at-old.at>.095||hypot(v.x-old.x,v.z-old.z)>.85||hypot(origin[0]-old.ox,origin[2]-old.oz)>.85;
 let state=old;
 if(refresh){
   let visible=0;
   for(const l of source.lights){
     const a={x:l.head[0],y:l.head[1],z:l.head[2]};
     let blocked=sightBlocked(a,target,0,0);
     if(!blocked)for(const f of [.22,.44,.66,.85]){
       if(height(mix(a.x,target.x,f),mix(a.z,target.z,f))>mix(a.y,target.y,f)+.26){blocked=true;break}
     }
     if(!blocked)visible+=.5;
   }
   state={hero,at,updated:at,x:v.x,z:v.z,ox:origin[0],oz:origin[2],target:visible,value:reset?visible:old.value};headlightReceiverHistory.set(v,state);
 }
 const dt=clamp(at-(old?.updated??at),0,.15);state.value=expTo(state.value,state.target,14,dt);state.updated=at;
 return state.value
}
function setVehicleHeadlightReceiver(v){
 if(gpu?.loc?.uVehicleHeadReceive==null)return;
 const ctx=gpu.vehicleHeadlightContext;
 gpu.gl.uniform1f(gpu.loc.uVehicleHeadReceive,v&&ctx?1+vehicleHeadlightVisibility(v,ctx.hero,ctx.source,ctx.enabled):v?2:0)
}
// Letters of a version: G garage, S soft shadows, M fine mirrors, W new wraps.
const solidParts={G:'STUDIO',S:'SOFT_SHADOWS',M:'FINE_MIRRORS',W:'EXTRA_WRAPS'};
const solidSource=(header,key)=>header+[...key].map(k=>'#define '+solidParts[k]+' 1\n').join('')+worldFragment;
function solidVersion(garage){
 if(typeof graphicsTrial!=='undefined'&&graphicsTrial?.version!=null)return garage?'G':graphicsTrial.version;
 const full=effectiveBudget()===0&&!mobilePerf;
 return (garage?'G':'')+(full&&gfxLevel('shadowLevel')>=2?'S':'')+(full&&gfxLevel('reflectLevel')>=2?'M':'')
}
class Graphics {
 constructor(canvas){
   let gl=this.gl=canvas.getContext('webgl',{antialias:false,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
   if(!gl)throw new Error('WebGL nicht verfügbar');
   this.inst=gl.getExtension('ANGLE_instanced_arrays');
   this.wide=gl.getExtension('OES_element_index_uint');
   this.sceneDepthExtension=gl.getExtension('WEBGL_depth_texture');
   this.defaultDepthBits=gl.getParameter(gl.DEPTH_BITS)||16;
   this.aniso=gl.getExtension('EXT_texture_filter_anisotropic')||gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic')||gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
   this.maxAnisotropy=this.aniso?max(1,gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||1):1;this.materialFilterKey=-1;
   const unit=(i)=>gl.activeTexture(gl.TEXTURE0+i);
   this.gpuTimer=gl.getExtension("EXT_disjoint_timer_query");this.gpuPassResults={};this.gpuPassPending=[];this.gpuPassLast={};
   this.programs={};
   this.programs.sky=this.program(skyVertex,skyFragment);
   const headers=[];
   // WebGL 1 optional screen-space derivatives, with a compatible fallback.
   // Compile the original shader if the driver rejects the extension.
   if(gl.getExtension('OES_standard_derivatives')){
     const derivatives='#extension GL_OES_standard_derivatives : enable\n';
     // Most capable header first; the first that compiles is kept for all versions.
     if(gl.getExtension('EXT_shader_texture_lod'))headers.push(derivatives+'#extension GL_EXT_shader_texture_lod : enable\n#define ROAD_DERIVATIVES 1\n#define ATLAS_GRADIENTS 1\n');
     headers.push(derivatives+'#define ROAD_DERIVATIVES 1\n')
   }
   headers.push('');this.grassPress=typeof pressReady==='function'&&pressReady(gl);this.solidKey=typeof profile==='undefined'?'':solidVersion(false);this.solidPrograms={};
   for(const key of new Set([this.solidKey,''])){
     for(const header of headers)try{this.solidPrograms[key]=this.programs.solid=this.program(this.solidVertex(),solidSource(header,key));this.solidHeader=header;break}catch(e){if(header===''&&key==='')throw e}
     if(this.programs.solid){this.solidKey=key;break}
   }
   this.programs.depth=this.program(worldVertex,depthFragment);
   // Optional shader failure must never disable the 3D renderer.
   try{this.programs.aa=this.program(aaVertex,aaFragment)}catch(e){this.aaUnavailable=true}
   try{this.programs.bloom=this.program(aaVertex,bloomFragment)}catch(e){this.bloomUnavailable=true}
   try{this.programs.shaft=this.program(aaVertex,shaftFragment)}catch(e){}
   try{this.programs.up=this.program(aaVertex,upscaleFragment)}catch(e){}
   if(typeof meadowFragment==='function')try{this.programs.meadow=this.program((this.grassPress?'#define GRASS_PRESS\n':'')+meadowVertex,meadowFragment())}catch(e){console.warn('Wiese',e)}
   this.skyBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.skyBuffer);
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
   unit(0);
   const terrainPixels=buildSurfacePixels();
   this.noise=this.texture(256,256,buildNoiseSurface(terrainPixels),true);
   unit(5);this.surface=this.texture(PLANT_ATLAS_SIZE,PLANT_ATLAS_SIZE,buildPlantAtlas(terrainPixels),true);
   unit(6);this.photoAtlas=this.texture(1,1,new Uint8Array([128,128,128,255]),false);this.atlasReady=false;this.normalAtlasReady=false;
   unit(7);this.freePaintTex=this.texture(1,1,new Uint8Array(4),false);this.freePaintKey=null;this.freePaintUpdate=-999;
   unit(0);this.loadPhotoAtlas();this.applyMaterialFilter(true);
   unit(2);this.signs=this.signAtlas();
   if(document.fonts?.ready)document.fonts.ready.then(()=>{
     if(gpu!==this)return;
     unit(2);const old=this.signs;this.signs=this.signAtlas();gl.deleteTexture(old);unit(0)
   }).catch(()=>{});
   this.shadowLimit=min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),8192);
   this.fbo=gl.createFramebuffer();this.shadowSize=0;this.resizeShadow(min(graphicsSafety?512:1536,this.shadowLimit));
   this.initReflection();this.initRoadMirror();unit(0);
   gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
   gl.disableVertexAttribArray(4);gl.vertexAttrib4f(4,0,0,0,1);
 }
 releaseBloom(){
   const g=this.gl;
   for(const t of this.bloomTargets||[]){if(t.tex)g.deleteTexture(t.tex);if(t.fbo)g.deleteFramebuffer(t.fbo)}
   this.bloomTargets=null;this.bloomSize=null;
 }
 renderBloom(w,h,quality,shaft=null){
   const g=this.gl,program=this.programs.bloom;
   if(!program||this.bloomUnavailable||!quality){if(this.bloomTargets)this.releaseBloom();return null}
   const divisor=quality>1?4:6,bw=max(1,Math.ceil(w/divisor)),bh=max(1,Math.ceil(h/divisor)),key=bw+'x'+bh;
   if(this.bloomFailed===key)return null;
   try{
     if(this.bloomSize!==key){
       this.releaseBloom();this.bloomTargets=[];g.activeTexture(g.TEXTURE0+6);
       for(let i=0;i<2;i++){
         const target={};this.bloomTargets.push(target);
         target.tex=this.texture(bw,bh,null,false);target.fbo=g.createFramebuffer();
         if(!target.tex||!target.fbo)throw Error('Bloom target');
         g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
         g.bindFramebuffer(g.FRAMEBUFFER,target.fbo);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,target.tex,0);
         if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Bloom framebuffer');
       }
       this.bloomSize=key;this.bloomFailed=null;
     }
     g.disable(g.DEPTH_TEST);g.disable(g.BLEND);g.useProgram(program.p);
     for(let i=1;i<=4;i++)g.disableVertexAttribArray(i);
     g.bindBuffer(g.ARRAY_BUFFER,this.skyBuffer);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
     g.viewport(0,0,bw,bh);g.activeTexture(g.TEXTURE0+6);g.uniform1i(program.uniforms.uSource,6);
     let source=this.aaTex;
     for(let pass=0;pass<3;pass++){
       const target=this.bloomTargets[pass%2];g.bindFramebuffer(g.FRAMEBUFFER,target.fbo);g.bindTexture(g.TEXTURE_2D,source);
       g.uniform1f(program.uniforms.uPass,pass);g.uniform2f(program.uniforms.uTexel,pass?1/bw:1/w,pass?1/bh:1/h);
       g.drawArrays(g.TRIANGLES,0,3);source=target.tex;
       if(pass===0&&shaft&&this.programs.shaft&&this.aaDepthTex){
         const s=this.programs.shaft;g.useProgram(s.p);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE);
         g.activeTexture(g.TEXTURE0+7);g.bindTexture(g.TEXTURE_2D,this.aaDepthTex);g.uniform1i(s.uniforms.uDepth,7);
         g.uniform4fv(s.uniforms.uShaft,shaft.sun);g.uniform3fv(s.uniforms.uShaftTint,shaft.tint);g.drawArrays(g.TRIANGLES,0,3);
         g.disable(g.BLEND);g.activeTexture(g.TEXTURE0+6);g.useProgram(program.p)
       }
     }
     return source;
   }catch(e){this.releaseBloom();this.bloomFailed=key;return null}
   finally{g.bindTexture(g.TEXTURE_2D,null);g.bindFramebuffer(g.FRAMEBUFFER,null);g.activeTexture(g.TEXTURE0)}
 }
 releaseTemporal(){
   const t=this.aaHistory;if(t?.tex)this.gl.deleteTexture(t.tex);
   this.aaHistory=null;this.temporalInUse=false
 }
 prepareTemporal(w,h){
   const g=this.gl,key=w+'x'+h;
   if(typeof g.copyTexSubImage2D!=='function'||this.temporalFailed===key)return false;
   if(this.aaHistory?.key===key)return true;
   this.releaseTemporal();let tex=null;
   try{
     g.activeTexture(g.TEXTURE0+3);tex=this.texture(w,h,null,false);
     if(!tex)throw Error('TAA history texture');
     g.bindTexture(g.TEXTURE_2D,tex);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST);
     this.aaHistory={tex,key,meta:null};this.temporalFailed=null;return true
   }catch(e){if(tex)g.deleteTexture(tex);this.temporalFailed=key;return false}
   finally{g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0)}
 }
 rememberTemporal(w,h,meta){
   const g=this.gl,t=this.aaHistory;
   if(!t||!this.aaFbo)return false;
   // Copy the raw current scene only AFTER it was presented. The scene
   // always renders to the same color/depth framebuffer; no feedback loop.
   try{
     g.bindFramebuffer(g.FRAMEBUFFER,this.aaFbo);g.activeTexture(g.TEXTURE0+3);g.bindTexture(g.TEXTURE_2D,t.tex);
     g.copyTexSubImage2D(g.TEXTURE_2D,0,0,0,0,0,w,h);
     if(!t.verified&&typeof g.getError==='function'){const error=g.getError();if(typeof error==='number'&&error!==0)throw Error('TAA copy');t.verified=true}
     t.meta=meta;return true
   }catch(e){this.temporalFailed=t.key;this.releaseTemporal();return false}
   finally{g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0);g.bindFramebuffer(g.FRAMEBUFFER,null)}
 }
 releaseAA(){
   const g=this.gl;
   this.releaseBloom();this.releaseTemporal();
   if(this.aaTex)g.deleteTexture(this.aaTex);
   if(this.aaDepth)g.deleteRenderbuffer(this.aaDepth);
   if(this.aaDepthTex)g.deleteTexture(this.aaDepthTex);this.aaDepthTex=null;
   if(this.aaFbo)g.deleteFramebuffer(this.aaFbo);
   this.aaTex=this.aaDepth=this.aaFbo=null;this.aaWidth=this.aaHeight=0
 }
 beginAA(mode,w,h,post=false,wantDepth=false){
   if(!this.programs?.aa||this.aaUnavailable)return false;
   const g=this.gl;
   if(!mode&&!post){if(this.aaFbo)this.releaseAA();this.aaFailed=null;return false}
   if(!w||!h)return false;
   const depth=!!(wantDepth&&this.sceneDepthExtension);
   const key=w+'x'+h+(depth?'d':'');
   if(this.aaFailed===key)return false;
   if(this.aaFbo&&this.aaWidth===w&&this.aaHeight===h&&this.aaDepthWanted===depth){
     g.bindFramebuffer(g.FRAMEBUFFER,this.aaFbo);return true
   }
   this.releaseAA();this.aaFailed=null;
   try{
     this.aaFbo=g.createFramebuffer();
     if(!this.aaFbo)throw Error('AA buffer');
     g.activeTexture(g.TEXTURE0+6);
     this.aaTex=this.texture(w,h,null,false);if(!this.aaTex)throw Error('AA texture');
     g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);
     g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
     g.bindFramebuffer(g.FRAMEBUFFER,this.aaFbo);
     g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.aaTex,0);
     if(depth){
       this.aaDepthTex=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.aaDepthTex);
       g.texImage2D(g.TEXTURE_2D,0,g.DEPTH_COMPONENT,w,h,0,g.DEPTH_COMPONENT,g.UNSIGNED_INT||g.UNSIGNED_SHORT,null);
       g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST);
       g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
       g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,this.aaDepthTex,0);
       if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE){
         g.texImage2D(g.TEXTURE_2D,0,g.DEPTH_COMPONENT,w,h,0,g.DEPTH_COMPONENT,g.UNSIGNED_SHORT,null);
         if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE){g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,null,0);g.deleteTexture(this.aaDepthTex);this.aaDepthTex=null}
       }
     }
     if(!this.aaDepthTex){
       this.aaDepth=g.createRenderbuffer();if(!this.aaDepth)throw Error('depth buffer');
       g.bindRenderbuffer(g.RENDERBUFFER,this.aaDepth);
       g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,w,h);
       g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,this.aaDepth);
     }
     if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('AA framebuffer');
     this.aaWidth=w;this.aaHeight=h;this.aaDepthWanted=depth;
     return true
   }catch(e){
     g.bindFramebuffer(g.FRAMEBUFFER,null);this.releaseAA();this.aaFailed=key;return false
   }finally{
     g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0);
     g.bindRenderbuffer(g.RENDERBUFFER,null)
   }
 }
 // Size of the scene picture; smaller than the canvas while scaling up.
 sceneSize(){
   const g=this.gl,W=g.drawingBufferWidth,H=g.drawingBufferHeight,want=typeof sceneHeight==='number'?sceneHeight:0;
   if(!want||want>=H*.97||graphicsSafety||!this.programs?.up||this.aaUnavailable||this.upFailed)return [W,H];
   return [max(1,round(W*want/H)),want]
 }
 beginUpscale(w,h){
   const g=this.gl;if(this.upTex&&this.upWidth===w&&this.upHeight===h)return true;
   this.releaseUpscale();this.upFbo=g.createFramebuffer();g.activeTexture(g.TEXTURE0+6);this.upTex=this.texture(w,h,null,false);
   g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
   g.bindFramebuffer(g.FRAMEBUFFER,this.upFbo);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.upTex,0);
   const ok=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;this.upWidth=w;this.upHeight=h;
   g.bindTexture(g.TEXTURE_2D,null);g.bindFramebuffer(g.FRAMEBUFFER,null);g.activeTexture(g.TEXTURE0);
   if(!ok){this.releaseUpscale();this.upFailed=true}return ok
 }
 releaseUpscale(){const g=this.gl;if(this.upTex)g.deleteTexture(this.upTex);if(this.upFbo)g.deleteFramebuffer(this.upFbo);this.upTex=this.upFbo=null;this.upWidth=this.upHeight=0}
 finishAA(mode,w,h,fx=[0,0,0,0],focus=[.5,.5,7,0],ao=0,post={}){
   const g=this.gl,{p,uniforms}=this.programs.aa;
   const bloom=this.renderBloom(w,h,fx[3]>0?post.bloomQuality||0:0,post.shaft);
   const scale=!!post.upscale&&this.beginUpscale(w,h);
   if(!post.upscale&&this.upTex)this.releaseUpscale();
   g.bindFramebuffer(g.FRAMEBUFFER,scale?this.upFbo:null);g.viewport(0,0,w,h);
   g.disable(g.DEPTH_TEST);g.disable(g.BLEND);g.useProgram(p);
   g.activeTexture(g.TEXTURE0+6);g.bindTexture(g.TEXTURE_2D,this.aaTex);
   g.uniform1i(uniforms.uScene,6);g.uniform2f(uniforms.uPixel,1/w,1/h);if(uniforms.uDepthRange!=null)g.uniform2f(uniforms.uDepthRange,...(post.depthRange||[.19,750]));g.uniform1f(uniforms.uQuality,mode);g.uniform1f(uniforms.uAO,ao);g.uniform1f(uniforms.uTraceStrength,this.aaDepthTex?post.trace||0:0);
   g.activeTexture(g.TEXTURE0+5);g.bindTexture(g.TEXTURE_2D,bloom||this.aaTex);g.uniform1i(uniforms.uBloomTex,5);g.uniform1f(uniforms.uBloomReady,bloom?1:0);
   g.activeTexture(g.TEXTURE0+7);g.bindTexture(g.TEXTURE_2D,this.aaDepthTex||this.aaTex);g.uniform1i(uniforms.uSceneDepth,7);
   const history=post.history;
   g.uniform1f(uniforms.uHistoryReady,history?1:0);g.uniform1f(uniforms.uSharpen,post.sharpen||0);
   g.activeTexture(g.TEXTURE0+3);g.bindTexture(g.TEXTURE_2D,history?.tex||this.aaTex);g.uniform1i(uniforms.uHistory,3);

   if(g.uniform4fv){g.uniform4fv(uniforms.uFx,fx);g.uniform4fv(uniforms.uFocus,[focus[0],focus[1],focus[2],this.aaDepthTex?1:0]);g.uniform4fv(uniforms.uLens,post.lens||[0,0,0,0]);if(uniforms.uLook!=null)g.uniform4fv(uniforms.uLook,post.look||[0,0,0,0]);g.uniform4fv(uniforms.uHeat,post.heat||[0,0,0,1]);g.uniform4fv(uniforms.uHeatSource,post.heatSource||[.5,.5,0,.01]);g.uniform4fv(uniforms.uOptics,post.optics||[.5,.5,0,0]);g.uniform4fv(uniforms.uTraceProjection,post.traceProjection||[1,1,0,0])}
   for(let i=1;i<=4;i++)g.disableVertexAttribArray(i);
   g.bindBuffer(g.ARRAY_BUFFER,this.skyBuffer);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
   g.drawArrays(g.TRIANGLES,0,3);
   if(scale){
     const up=this.programs.up;g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,g.drawingBufferWidth,g.drawingBufferHeight);g.useProgram(up.p);
     g.activeTexture(g.TEXTURE0+6);g.bindTexture(g.TEXTURE_2D,this.upTex);g.uniform1i(up.uniforms.uScene,6);g.uniform2f(up.uniforms.uPixel,1/w,1/h);
     g.uniform1f(up.uniforms.uSharpen,[0,.55,1.0][profile.sharpen??1]??.55);g.drawArrays(g.TRIANGLES,0,3)
   }
   g.activeTexture(g.TEXTURE0+3);g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0+4);g.bindTexture(g.TEXTURE_2D,this.roadTex||null);
   g.activeTexture(g.TEXTURE0+7);g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0+6);g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0+5);g.bindTexture(g.TEXTURE_2D,this.surface||null);g.activeTexture(g.TEXTURE0);
   g.enable(g.DEPTH_TEST);this.last=null;this.current=null
 }
 resizeShadow(requested,headRequested=0,withSun=true,vehicleRequested=0,farRequested=0){
   const g=this.gl,key=[requested,headRequested,withSun,vehicleRequested,farRequested].join(':');
   if(this.shadowExtraFailure?.key===key){
     if(this.shadowExtraFailure.drop==='far')farRequested=0;else vehicleRequested=farRequested=0
   }
   if(this.shadowAtlasFailure===key)headRequested=0;
   const layout=shadowAtlasLayout(this.shadowLimit,requested,headRequested,withSun,vehicleRequested,farRequested);
   if(!layout.w||!layout.h)return;
   if(this.shadowAtlas&&this.shadowAtlas.sun===layout.sun&&this.shadowAtlas.head===layout.head&&this.shadowAtlas.w===layout.w&&this.shadowAtlas.h===layout.h&&this.shadowAtlas.vehicle===layout.vehicle&&this.shadowAtlas.far===layout.far)return;
   this.shadowAtlas=layout;this.shadowSize=layout.sun;this.headSize=layout.head;
   this.headCache=null;this.shadowVP=null;this.farVP=null;this.farOrigin=null;
   g.activeTexture(g.TEXTURE0+1);g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);
   if(this.depthTex)g.deleteTexture(this.depthTex);
   if(this.shadowDepth)g.deleteRenderbuffer(this.shadowDepth);
   this.depthTex=this.texture(layout.w,layout.h,null,false);
   g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.depthTex,0);
   this.shadowDepth=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,this.shadowDepth);
   g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,layout.w,layout.h);
   g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,this.shadowDepth);
   this.canShadow=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;
   g.bindFramebuffer(g.FRAMEBUFFER,null);g.activeTexture(g.TEXTURE0);
   if(!this.canShadow&&(layout.vehicle||layout.far)){
     // Recover car shadows first; distant shadows are optional.
     const drop=layout.far?'far':'all';
     this.shadowExtraFailure={key,drop};
     this.resizeShadow(requested,headRequested,withSun,drop==='all'?0:vehicleRequested,0);
     if(drop==='far'&&!this.shadowAtlas?.vehicle)this.shadowExtraFailure={key,drop:'all'}
   }else if(!this.canShadow&&layout.head){
     // A failed optional atlas never breaks the normal renderer.
     this.shadowAtlasFailure=key;this.resizeShadow(requested,0,true)
   }else if(!this.canShadow&&layout.sun>1536){this.shadowLimit=min(this.shadowLimit,1536);this.resizeShadow(1536,0,true)}
 }
 // Optional hardware profiling. Queries are asynchronous, per-pass,
 // rate-limited and bounded; never block the game waiting on the GPU.
 pollGpuPassTimers(){
   const timer=this.gpuTimer,pending=this.gpuPassPending;
   if(!timer||!pending?.length)return;
   let invalid=profile.gpuTiming!==true;
   try{invalid=invalid||!!this.gl.getParameter(timer.GPU_DISJOINT_EXT)}catch{invalid=true}
   for(let i=pending.length-1;i>=0;i--){
     const q=pending[i];
     try{
       if(!invalid&&!timer.getQueryObjectEXT(q.query,timer.QUERY_RESULT_AVAILABLE_EXT))continue;
       if(!invalid){
         const elapsed=Number(timer.getQueryObjectEXT(q.query,timer.QUERY_RESULT_EXT))/1e6;
         const result=this.gpuPassResults[q.label];
         if(result&&result.at===q.at&&Number.isFinite(elapsed)&&elapsed>=0)result.gpu=elapsed
       }
       timer.deleteQueryEXT(q.query)
     }catch{}
     pending.splice(i,1)
   }
   if(invalid)this.gpuPassResults={}
 }
 measureGpuPass(label,draw){
   if(profile.gpuTiming!==true||typeof clockMs!=='function')return draw();
   const at=clockMs();this.gpuPassLast??={};this.gpuPassResults??={};this.gpuPassPending??=[];
   if(at-(this.gpuPassLast[label]??-Infinity)<650)return draw();
   this.gpuPassLast[label]=at;const timer=this.gpuTimer;let query=null;
   if(timer&&this.gpuPassPending.length<12){
     try{query=timer.createQueryEXT();if(query)timer.beginQueryEXT(timer.TIME_ELAPSED_EXT,query)}catch{if(query)try{timer.deleteQueryEXT(query)}catch{}query=null}
   }
   const start=clockMs();
   try{return draw()}
   finally{
     const result={at,cpu:max(0,clockMs()-start),gpu:null};this.gpuPassResults[label]=result;
     if(query){
       try{timer.endQueryEXT(timer.TIME_ELAPSED_EXT);this.gpuPassPending.push({label,at,query})}
       catch{try{timer.deleteQueryEXT(query)}catch{}}
     }
   }
 }
 gpuTimingText(){
   if(profile.gpuTiming!==true)return '';
   const now=typeof clockMs==='function'?clockMs():0,results=this.gpuPassResults||{};
   const labels={scene:'3D-Szene',static:'Umgebung',vehicle:'Autoschatten',far:'Fernschatten',head:'Scheinwerfer'};
   const values=Object.entries(labels).filter(([k])=>results[k]&&now-results[k].at<2000);
   const hasGPU=values.some(([k])=>results[k].gpu!=null);
   if(!values.length)return 'GPU-Profil · Messung läuft …';
   const line=values.map(([k,name])=>name+' '+(hasGPU?(results[k].gpu==null?'–':results[k].gpu.toFixed(2)+' ms'):results[k].cpu.toFixed(2)+' ms')).join(' · ');
   return (hasGPU?'GPU · ':'CPU-Submission · ')+line+(hasGPU?'':this.gpuTimer?' (GPU-Messung ausstehend)':' (GPU-Timer nicht verfügbar)')
 }
 shadowRegion(x,y,size,values,draw){
   if(!size)return;
   const g=this.gl,atlas=this.shadowAtlas;
   const label=values.uDepthLinear>0?'head':y===0?'static':atlas?.far&&x===atlas.farX?'far':'vehicle';
   return this.measureGpuPass(label,()=>{
     g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);g.viewport(x,y,size,size);
     g.enable(g.SCISSOR_TEST);g.scissor(x,y,size,size);
     try{
       g.clearColor(1,1,1,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
       this.use('depth',values);draw()
     }finally{
       g.disable(g.SCISSOR_TEST);g.bindFramebuffer(g.FRAMEBUFFER,null)
     }
   })
 }
 refreshHeadlightShadows(hero,source,uniforms,mode){
   const atlas=this.shadowAtlas;
   if(!mode||!source||!atlas?.head||!this.canShadow||typeof drawHeadlightCasters!=='function'){
     this.headCache=null;return false
   }
   const active=mode===2?2:1;
   if(!source.lights.some(l=>l.strength>.005)){this.headCache=null;return false}
   const cache=this.headCache;
   const next=Array.from({length:active},(_,i)=>headShadowCamera(source.lights,mode,i));
   const invalid=!cache||cache.mode!==mode||cache.hero!==hero||cache.meta.length!==active||cache.meta.some((m,i)=>!m||hypot(...vsub(next[i].eye,m.eye))>4.5||vdot(next[i].dir,m.dir)<.90);
   if(invalid)this.headCache={mode,hero,meta:Array(active).fill(null)};
   const state=this.headCache,meta=state.meta;
   // Stagger independent left/right maps so 120 Hz does not cause two
   // extra full passes every frame. Large position/heading changes bypass
   // the delay, including teleports and respawns.
   const candidates=[],budget=effectiveBudget(),cadence=budget>=2?.10:budget===1?.065:.042,travel=budget>=2?1.35:budget===1?.85:.55;
   for(let i=0;i<active;i++){
     const old=meta[i],cam=next[i],age=wall-(old?.wall??-99);
     const movement=old?hypot(...vsub(cam.eye,old.eye)):99,turn=old?vdot(cam.dir,old.dir):-1;
     if(!old||age>=cadence||movement>travel||turn<.9992)candidates.push({i,rank:age+movement*.09+(1-turn)*.5})
   }
   candidates.sort((a,b)=>b.rank-a.rank);
   for(const {i} of (invalid?candidates:candidates.slice(0,1))){
     const cam=next[i],values={...uniforms,uVP:cam.vp,uTime:0,uDepthLinear:1/70,uHeadGroundBatch:0,uDamage:0};
     this.shadowRegion(i*atlas.head,atlas.sun,atlas.head,values,()=>drawHeadlightCasters(hero,cam.eye,cam.dir));
     meta[i]={...cam,wall}
   }
   if(!meta.every(Boolean))return false;
   uniforms.uHeadMode=mode;uniforms.uHeadAtlas=[atlas.head,atlas.head/atlas.w,atlas.head/atlas.h,atlas.sun/atlas.h];
   uniforms.uHeadVPA=meta[0].vp;uniforms.uHeadEyeA=meta[0].eye;
   uniforms.uHeadVPB=(meta[1]||meta[0]).vp;uniforms.uHeadEyeB=(meta[1]||meta[0]).eye;
   return true
 }
 initReflection(){
   const g=this.gl;
   this.envSize=this.envSize||128;this.envFrame=0;this.envFace=0;this.envReady=false;this.envOrigin=null;this.envShop=null;
   g.activeTexture(g.TEXTURE0+3);
   const makeCube=size=>{
     const t=g.createTexture();g.bindTexture(g.TEXTURE_CUBE_MAP,t);
     for(let i=0;i<6;i++)g.texImage2D(g.TEXTURE_CUBE_MAP_POSITIVE_X+i,0,g.RGBA,size,size,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(size*size*4));
     g.texParameteri(g.TEXTURE_CUBE_MAP,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
     g.texParameteri(g.TEXTURE_CUBE_MAP,g.TEXTURE_MAG_FILTER,g.LINEAR);
     g.texParameteri(g.TEXTURE_CUBE_MAP,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_CUBE_MAP,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
     g.generateMipmap(g.TEXTURE_CUBE_MAP);return t
   };
   this.envDummy=makeCube(1);this.envCube=makeCube(this.envSize);
   this.envFbo=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.envFbo);
   const depth=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,depth);
   g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,this.envSize,this.envSize);
   g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,depth);
   g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_CUBE_MAP_POSITIVE_X,this.envCube,0);
   this.canReflect=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;
   g.bindFramebuffer(g.FRAMEBUFFER,null);g.activeTexture(g.TEXTURE0)
 }
 initRoadMirror(){
   const g=this.gl;
   this.roadWidth=this.roadWidth||512;this.roadHeight=this.roadWidth/2;this.roadFrame=0;this.roadReady=false;this.roadVP=ID;this.roadPlane=[0,1,0,0];
   g.activeTexture(g.TEXTURE0+4);
   this.roadDummy=this.texture(1,1,new Uint8Array([0,0,0,255]),false);
   this.roadTex=this.texture(this.roadWidth,this.roadHeight,null,false);
   g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
   this.roadFbo=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.roadFbo);
   const dep=this.roadDepth=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,dep);
   g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,this.roadWidth,this.roadHeight);
   g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,dep);
   g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.roadTex,0);
   this.canRoadMirror=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;
   g.bindFramebuffer(g.FRAMEBUFFER,null);g.activeTexture(g.TEXTURE0)
 }
 // Reflection levels: size of the car picture and of the wet road picture.
 resizeReflections(){
   if(!this.envCube||!this.roadTex)return;
   const level=gfxLevel('reflectLevel'),fine=!mobilePerf&&effectiveBudget()===0,limit=this.shadowLimit||2048;
   const env=fine?[128,128,256,512][level]:128,road=min(limit,fine?[512,512,768,1024][level]:512),g=this.gl;
   if(env!==this.envSize){
     for(const t of [this.envCube,this.envDummy])if(t)g.deleteTexture(t);
     if(this.envFbo)g.deleteFramebuffer(this.envFbo);this.envSize=env;this.initReflection();g.activeTexture(g.TEXTURE0)
   }
   if(road!==this.roadWidth){
     for(const t of [this.roadTex,this.roadDummy])if(t)g.deleteTexture(t);
     if(this.roadFbo)g.deleteFramebuffer(this.roadFbo);if(this.roadDepth)g.deleteRenderbuffer(this.roadDepth);this.roadWidth=road;this.initRoadMirror()
   }
 }
 refreshRoadMirror(cam,hero,uniforms,projection){
   if(graphicsSafety||!this.canRoadMirror||gfxLevel('reflectLevel')===0||profile.reflections===false||hero.showroom||tunnelAt(hero.x,hero.z)>.10||parkingAt(hero.x,hero.z)||effectiveBudget()>=3){this.roadReady=false;return false}
   const nroad=nearest(hero.x,hero.z),pad=inPlaza(hero.x,hero.z),airfield=airportPavementOffset(hero.x,hero.z);
   if(!pad&&airfield==null&&(!nroad.r||nroad.d>22||nroad.r.ground)){this.roadReady=false;return false}
   const p=pad||airfield!=null?hero:nroad.r.at(nroad.s),x=p.x,z=p.z;
   const h=airfield!=null?airport.level+airfield:pad?visualGround(x,z)+.164:visualGround(x,z)+.122+(nroad.r?.id||0)*.004;
   const normal=norm([-(height(x+3,z)-height(x-3,z))/6,1,-(height(x,z+3)-height(x,z-3))/6]);
   const plane=[...normal,vdot(normal,[x,h,z])],heightOver=vdot(normal,cam.eye)-plane[3];
   if(heightOver<.35){this.roadReady=false;return false}
   const origin=this.roadOrigin,hard=!this.roadReady||!origin||hypot(x-origin.x,z-origin.z)>13;
   const fast=profile.fast120!==false,eyeWas=this.roadEye;
   if(!hard&&eyeWas&&hypot(...vsub(cam.eye,eyeWas))<4&&wall-(this.roadLast??-1)<max(2.5/max(20,typeof currentFps==='number'&&currentFps||120),effectiveBudget()>=2?.13:effectiveBudget()===1?.115:(weatherState.wet||0)<.06&&(weatherState.rain||0)<.06?.14:gfxLevel('reflectLevel')===3&&!mobilePerf?.032:gfxLevel('reflectLevel')===2?.05:fast?.075:.018))return true;
   // Car and road picture take turns, so no frame has to draw both.
   if(!hard&&eyeWas&&this.envLast===wall&&wall-(this.roadLast??-1)<.03)return true;
   const flip=(xyz,dir=false)=>{const d=2*(vdot(normal,xyz)-(dir?0:plane[3]));return xyz.map((v,i)=>v-normal[i]*d)};
   const eye=flip(cam.eye),target=flip(cam.target),vertical=flip([0,1,0],true);
   const view=look(eye,target,vertical),vp=mul(projection,view),g=this.gl;
   g.activeTexture(g.TEXTURE0+4);g.bindTexture(g.TEXTURE_2D,this.roadDummy);g.activeTexture(g.TEXTURE0);
   g.bindFramebuffer(g.FRAMEBUFFER,this.roadFbo);g.viewport(0,0,this.roadWidth,this.roadHeight);
   g.clearColor(.12,.16,.23,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
   const values={...uniforms,uVP:vp,uEye:eye,uRoadPlane:plane,uRoadVP:vp,uRoadOn:0,uRoadPass:1,uShadow:0,uReflect:0,uBrake:0,uGlow:[0,0,0],uSpot:[0,0,0]};
   this.skyPass(values,view,projection);this.use('solid',values);
   drawRoadMirrorWorld(hero,cam);
   if(gfxLevel('reflectLevel')>=2&&effectiveBudget()===0){
     for(const o of opponents)if(!o.finished&&dist2(o,hero)<65)renderVehicle(o,false,false,true);
     renderVehicle(hero,false)
   }
   g.bindFramebuffer(g.FRAMEBUFFER,null);g.activeTexture(g.TEXTURE0+4);g.bindTexture(g.TEXTURE_2D,this.roadTex);g.activeTexture(g.TEXTURE0);
   this.roadPlane=plane;this.roadVP=vp;this.roadOrigin={x,z};this.roadEye=[...cam.eye];this.roadLast=wall;this.roadReady=true;return true
 }
 skyPass(uniforms,view,projection){
   const g=this.gl,row=(n,k)=>[view[n]*k,view[n+4]*k,view[n+8]*k];
   const right=row(0,1/projection[0]),up=row(1,1/projection[5]),forward=row(2,-1);
   for(let i=0;i<3;i++)forward[i]+=right[i]*projection[8]+up[i]*projection[9];
   this.use('sky',{...uniforms,uRight:right,uUp:up,uFwd:forward});
   for(let i=1;i<4;i++)g.disableVertexAttribArray(i);
   g.bindBuffer(g.ARRAY_BUFFER,this.skyBuffer);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
   g.disable(g.DEPTH_TEST);g.drawArrays(g.TRIANGLES,0,3);g.enable(g.DEPTH_TEST)
 }
 refreshReflection(hero,uniforms){
   const slow=2.5/max(20,typeof currentFps==='number'&&currentFps||120);
   if(!this.canReflect||gfxLevel('reflectLevel')===0||profile.reflections===false||effectiveBudget()>=2)return false;
   const g=this.gl,shop=!!hero.showroom,eye=[hero.x,hero.y+1.45,hero.z];
   const origin=this.envOrigin;
   const hard=!this.envReady||shop!==this.envShop||!origin||hypot(eye[0]-origin[0],eye[2]-origin[2])>88;
   const interval=effectiveBudget()===1?.35:shop?.14:gfxLevel('reflectLevel')===3&&!mobilePerf?.045:gfxLevel('reflectLevel')===2?.08:profile.fast120!==false?.13:.03;
   if(!hard&&wall-(this.envLast??-1)<max(interval,slow))return this.envReady;
   const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
   const ups=[[0,-1,0],[0,-1,0],[0,0,1],[0,0,-1],[0,-1,0],[0,-1,0]];
   g.activeTexture(g.TEXTURE0+3);g.bindTexture(g.TEXTURE_CUBE_MAP,this.envDummy);g.activeTexture(g.TEXTURE0);
   g.bindFramebuffer(g.FRAMEBUFFER,this.envFbo);
   let count=hard?6:1;
   for(let j=0;j<count;j++){
     const face=this.envFace++%6,dir=dirs[face],view=look(eye,eye.map((v,i)=>v+dir[i]),ups[face]),proj=perspective(PI/2,1,.2,410);
     const capture={...uniforms,uEye:eye,uVP:mul(proj,view),uShadow:0,uReflect:0,uFinish:0,uVehicle:0,uBrake:0,uGlow:[0,0,0],uSpot:[0,0,0]};
     g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_CUBE_MAP_POSITIVE_X+face,this.envCube,0);
     g.viewport(0,0,this.envSize,this.envSize);g.clearColor(.08,.11,.18,1);g.clear(g.DEPTH_BUFFER_BIT|g.COLOR_BUFFER_BIT);
     this.skyPass(capture,view,proj);this.use('solid',capture);
     if(shop){gpu.draw(showFloor);if(typeof studioCeiling!=='undefined')gpu.draw(studioCeiling)}else{
       drawReflectionWorld(hero,dir);
       // Other cars pass by in the paint of the own car.
       if(gfxLevel('reflectLevel')===3&&effectiveBudget()===0)for(const o of opponents)if(!o.finished&&!o.ghost&&o!==hero&&dist2(o,hero)<42&&(o.x-hero.x)*dir[0]+(o.z-hero.z)*dir[2]>-4)renderVehicle(o,false,false,true)
     }
   }
   g.bindFramebuffer(g.FRAMEBUFFER,null);g.activeTexture(g.TEXTURE0+3);g.bindTexture(g.TEXTURE_CUBE_MAP,this.envCube);
   g.generateMipmap(g.TEXTURE_CUBE_MAP);g.activeTexture(g.TEXTURE0);
   this.envReady=true;this.envLast=wall;this.envOrigin=eye;this.envShop=shop;return true
 }
 loadPhotoAtlas(){
   if(typeof Image==='undefined')return;
   const img=new Image(),normal=new Image(),g=this.gl,canPack=g.getParameter(g.MAX_TEXTURE_SIZE)>=2048;
   let colorReady=false,normalReady=false,normalDone=!canPack;
   const upload=()=>{
     if(!colorReady||!normalDone||gpu!==this||g.isContextLost?.())return;
     try{
       const packed=canPack&&normalReady,c=document.createElement('canvas');
       c.width=1024;c.height=packed?2048:1024;const ctx=c.getContext('2d');
       ctx.drawImage(img,0,0,1024,1024);if(packed)ctx.drawImage(normal,0,1024,1024,1024);
       g.activeTexture(g.TEXTURE0+6);g.bindTexture(g.TEXTURE_2D,this.photoAtlas);
       g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,c);
       g.generateMipmap(g.TEXTURE_2D);
       g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
       g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
       g.activeTexture(g.TEXTURE0);this.atlasReady=true;this.normalAtlasReady=packed;this.applyMaterialFilter(true);
     }catch(e){this.atlasReady=false;this.normalAtlasReady=false;g.activeTexture(g.TEXTURE0)}
   };
   img.onload=()=>{colorReady=true;upload()};img.onerror=()=>{this.atlasReady=false};
   if(canPack){normal.onload=()=>{normalReady=true;normalDone=true;upload()};normal.onerror=()=>{normalDone=true;upload()};normal.src='assets/environment-normals.webp'}
   img.src='assets/environment-materials.webp';
 }
 applyMaterialFilter(force=false){
   const mode=profile.textureFilter||0,budget=effectiveBudget(),key=mode+":"+budget;
   if(!force&&key===this.materialFilterKey)return;
   this.materialFilterKey=key;
   const g=this.gl,conf=materialFilterConfig(mode,budget>=2?min(2,this.maxAnisotropy):this.maxAnisotropy);
   for(const [unit,texture,ready] of [[5,this.surface,true],[6,this.photoAtlas,this.atlasReady]]){
     if(!texture||!ready)continue;
     g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,texture);
     g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,conf.nearest?g.NEAREST_MIPMAP_NEAREST:conf.bilinear?g.LINEAR_MIPMAP_NEAREST:g.LINEAR_MIPMAP_LINEAR);
     g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,conf.nearest?g.NEAREST:g.LINEAR);
     if(this.aniso)g.texParameterf(g.TEXTURE_2D,this.aniso.TEXTURE_MAX_ANISOTROPY_EXT,mode===0?min(4,budget>=2?2:this.maxAnisotropy):conf.anisotropy)
   }
   g.activeTexture(g.TEXTURE0)
 }
 program(v,f){
   const gl=this.gl,p=gl.createProgram();
   for(const [type,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
     let sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
     if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));
     gl.attachShader(p,sh);gl.deleteShader(sh)
   }
   ;['aPos','aNorm','aColor','aMat','aInstance'].forEach((attr,i)=>gl.bindAttribLocation(p,i,attr));
   gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
   const uniforms={};
   for(const name of new Set((v+f).match(/\bu[A-Z][a-zA-Z]+/g)))uniforms[name]=gl.getUniformLocation(p,name);
   return {p,uniforms};
 }
 texture(w,h,pixels,smooth){
   let g=this.gl,T=g.TEXTURE_2D,t=g.createTexture();g.bindTexture(T,t);
   g.texImage2D(T,0,g.RGBA,w,h,0,g.RGBA,g.UNSIGNED_BYTE,pixels);
   if(smooth)g.generateMipmap(T);
   g.texParameteri(T,g.TEXTURE_MIN_FILTER,smooth?g.LINEAR_MIPMAP_LINEAR:g.NEAREST);
   g.texParameteri(T,g.TEXTURE_MAG_FILTER,smooth?g.LINEAR:g.NEAREST);
   for(let mode of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(T,mode,smooth?g.REPEAT:g.CLAMP_TO_EDGE);
   return t
 }
 signAtlas(){
   let g=this.gl,c=document.createElement('canvas');c.width=c.height=1024;
   let t=c.getContext('2d');t.textAlign='center';t.textBaseline='middle';
   let words=['桜通り','居酒屋','ラーメン','富士山','カラオケ','珈琲','駐車場','山道','夜明け','峠','86-07','LACK','港食堂','電器','温泉','鮨'];
   let colors=['#f52f6b','#2278ce','#d83826','#107573','#ac258c','#ed862b','#1745aa','#232235'];
   for(let i=0;i<16;i++){
     let x=i%4*256,y=floor(i/4)*256;
     const paper=i===10?'#eae6d6':colors[i%8];
     t.fillStyle=paper;t.fillRect(x,y,256,256);
     if(i!==10){
       const shade=t.createLinearGradient(x,y,x+256,y+256);shade.addColorStop(0,'#ffffff22');shade.addColorStop(.43,'#ffffff00');shade.addColorStop(1,'#00000048');t.fillStyle=shade;t.fillRect(x,y,256,256);
       t.fillStyle='#11182070';t.fillRect(x,y+239,256,17);
       t.fillStyle='#ffffff19';for(let j=1;j<7;j++)t.fillRect(x+16,y+j*33,224,1);
     }
     t.fillStyle=t.strokeStyle=i===10?'#19382f':'#fff1db';t.lineWidth=5;t.strokeRect(x+9,y+9,238,238);
     let v=words[i];
     if(i===11){
       t.font='bold 60px sans-serif';t.fillText('LACK',x+128,y+84);
       t.font='bold 76px Signage, sans-serif';t.fillText('塗装',x+128,y+170,214)
     }else if(i===10){
       t.font='bold 42px Signage, sans-serif';t.fillText('山梨  330',x+128,y+64);
       t.font='bold 90px sans-serif';t.fillText(v,x+128,y+165,214)
     }else{
       t.font='bold '+min(190,floor(218/v.length))+'px Signage, sans-serif';
       for(let n=0;n<v.length;n++)t.fillText(v[n],x+128,y+19+(n+.5)*(218/v.length))
     }
   }
   let tex=g.createTexture();g.bindTexture(g.TEXTURE_2D,tex);
   g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,c);g.generateMipmap(g.TEXTURE_2D);
   g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);return tex
 }
 upload(mesh){
   if(mesh.data instanceof StreamingVector)mesh={data:mesh.data.view(),indices:mesh.indices.view()};
   if(!mesh.indices.length)return null;
   // Never depend on a 32-bit index extension for a large scenery tile.
   // Chunk on triangle boundaries, remapping shared vertices into local indices.
   if(mesh.data.length/12>=60000){
     const parts=[];let data=[],indices=[],map=new Map();
     const flush=()=>{if(indices.length)parts.push(this.upload({data,indices}));data=[];indices=[];map=new Map()};
     try{
       for(let i=0;i<mesh.indices.length;i+=3){
         if(map.size>=59996)flush();
         for(let j=0;j<3;j++){
           const src=mesh.indices[i+j];let dst=map.get(src);
           if(dst===undefined){dst=map.size;map.set(src,dst);for(let k=0;k<12;k++)data.push(mesh.data[src*12+k])}
           indices.push(dst)
         }
       }
       flush();return {parts,n:parts.reduce((sum,q)=>sum+q.n,0),bytes:parts.reduce((sum,q)=>sum+(q.bytes||0),0),bounds:mesh.bounds||unionMeshBounds(parts)}
     }catch(e){for(const q of parts)this.remove(q);throw e}
   }
   let g=this.gl,vb=null,ib=null;this.last=null;
   try{
     vb=g.createBuffer();ib=g.createBuffer();
     if(!vb||!ib)throw Error('Grafikspeicher');
     g.bindBuffer(g.ARRAY_BUFFER,vb);g.bufferData(g.ARRAY_BUFFER,mesh.data instanceof Float32Array?mesh.data:new Float32Array(mesh.data),g.STATIC_DRAW);
     g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,ib);g.bufferData(g.ELEMENT_ARRAY_BUFFER,mesh.indices instanceof Uint16Array?mesh.indices:new Uint16Array(mesh.indices),g.STATIC_DRAW);
     return {vb,ib,n:mesh.indices.length,type:g.UNSIGNED_SHORT,bytes:mesh.data.length*4+mesh.indices.length*2,bounds:mesh.bounds||meshBounds(mesh.data)}
   }catch(e){if(vb)g.deleteBuffer(vb);if(ib)g.deleteBuffer(ib);throw e}
 }
 updateDynamic(mesh,m){
   if(!mesh.indices.length){if(m)m.n=0;return m}
   if(mesh.data.length/12>=60000||m?.parts){
     if(m)this.remove(m);return this.upload(mesh)
   }
   const g=this.gl;
   if(!m)m={vb:g.createBuffer(),ib:g.createBuffer()};
   if(!m.vb||!m.ib){this.remove(m);throw Error('Dynamischer Grafikspeicher')}
   // Reallocate GPU storage only when a high-water mark is exceeded.
   // Other dynamic mesh producers can also reuse their typed staging buffers.
   const stream=(source,Type,buffer,target,capacityKey,stagingKey)=>{
     let view;
     if(source instanceof StreamingVector&&source.Type===Type)view=source.view();
     else{
       let stage=m[stagingKey];
       if(!stage||stage.length<source.length){
         let n=max(256,stage?.length||0);while(n<source.length)n*=2;
         stage=m[stagingKey]=new Type(n)
       }
       stage.set(source instanceof StreamingVector?source.view():source,0);view=stage.subarray(0,source.length)
     }
     g.bindBuffer(target,buffer);
     if(typeof g.bufferSubData!=='function'){g.bufferData(target,view,g.DYNAMIC_DRAW);return}
     if((m[capacityKey]||0)<view.byteLength){
       let n=max(1024,m[capacityKey]||0);while(n<view.byteLength)n*=2;
       g.bufferData(target,n,g.DYNAMIC_DRAW);m[capacityKey]=n
     }
     g.bufferSubData(target,0,view)
   };
   stream(mesh.data,Float32Array,m.vb,g.ARRAY_BUFFER,'vertexCapacity','vertexStage');
   stream(mesh.indices,Uint16Array,m.ib,g.ELEMENT_ARRAY_BUFFER,'indexCapacity','indexStage');
   m.n=mesh.indices.length;m.type=g.UNSIGNED_SHORT;this.last=null;
   return m
 }
 remove(m){if(m){this.last=null;if(m.parts){for(const q of m.parts)this.remove(q);return}
   if(m.vb)this.gl.deleteBuffer(m.vb);if(m.ib)this.gl.deleteBuffer(m.ib)
 }}
 // Free paint texture: three by two surfaces, only changed ones are uploaded.
 bindFreePaint(strokes,assets,enabled=true){
   const g=this.gl,loc=this.loc,active=!!(enabled&&strokes?.length&&this.freePaintTex);
   if(loc.uPaintSize!=null&&assets)g.uniform4fv(loc.uPaintSize,[assets.w,assets.nose,assets.tail,assets.roof]);
   if(!active){if(loc.uFreePaintOn!=null)g.uniform1f(loc.uFreePaintOn,0);return}
   g.activeTexture(g.TEXTURE0+7);g.bindTexture(g.TEXTURE_2D,this.freePaintTex);
   if(this.freePaintKey!==strokes&&(stage!=='garage'||wall-this.freePaintUpdate>.03||!this.freePaintKey)){
     const params=()=>{g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR)};
     const sharp=typeof PaintRaster==='function'&&typeof g.texSubImage2D==='function',T=sharp?paintResolution(g.getParameter?.(g.MAX_TEXTURE_SIZE)||4096):PAINT_TILE;
     if(sharp&&this.paintRaster?.T!==T){this.paintRaster=new PaintRaster(T);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,T*3,T*2,0,g.RGBA,g.UNSIGNED_BYTE,null);params()}
     const changed=sharp?this.paintRaster.update(strokes):null;
     if(changed)for(const z of changed)g.texSubImage2D(g.TEXTURE_2D,0,z%3*T,floor(z/3)*T,g.RGBA,g.UNSIGNED_BYTE,this.paintRaster.tiles[z]);
     else{g.texImage2D(g.TEXTURE_2D,0,g.RGBA,PAINT_ATLAS_W,PAINT_ATLAS_H,0,g.RGBA,g.UNSIGNED_BYTE,cachedPaintAtlas(strokes));params();this.paintRaster=null}
     this.freePaintSize=changed?T:PAINT_TILE;this.freePaintKey=strokes;this.freePaintUpdate=wall;
   }
   if(loc.uFreePaintOn!=null)g.uniform1f(loc.uFreePaintOn,this.freePaintSize||PAINT_TILE);
   g.activeTexture(g.TEXTURE0)
 }
 // Program for the features in use; compiled when first needed.
 solidVertex(){return (this.grassPress?'#define GRASS_PRESS\n':'')+worldVertex}
 // Starts a version without waiting. Some drivers need half a minute for it;
 // until it is there the nearest finished version draws the picture.
 prepareSolid(key){
   if(!this.solidPrograms||this.solidPrograms[key])return !!this.solidPrograms?.[key];
   const gl=this.gl,ext=this.parallel??=gl.getExtension('KHR_parallel_shader_compile')||false,jobs=this.solidJobs??={};
   if(!ext)return false;
   let job=jobs[key];
   if(!job){
     const p=gl.createProgram(),source=solidSource(this.solidHeader||'',key),vertex=this.solidVertex(),shaders=[];
     for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,source]]){const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);gl.attachShader(p,sh);shaders.push(sh)}
     ;['aPos','aNorm','aColor','aMat','aInstance'].forEach((attr,i)=>gl.bindAttribLocation(p,i,attr));gl.linkProgram(p);
     jobs[key]={p,source,shaders,at:clockMs()};return false
   }
   if(job.failed)return false;
   if(!gl.getProgramParameter(job.p,ext.COMPLETION_STATUS_KHR))return false;
   for(const sh of job.shaders)gl.deleteShader(sh);
   if(!gl.getProgramParameter(job.p,gl.LINK_STATUS)){job.failed=true;gl.deleteProgram(job.p);this.solidPrograms[key]=this.programs.solid;return true}
   const uniforms={};for(const name of new Set((this.solidVertex()+job.source).match(/\bu[A-Z][a-zA-Z]+/g)))uniforms[name]=gl.getUniformLocation(job.p,name);
   this.solidPrograms[key]={p:job.p,uniforms};delete jobs[key];
   if(typeof gfxNote==='function')gfxNote('Shader','Fassung '+(key||'Grund')+' · '+((clockMs()-job.at)/1000).toFixed(1)+' s im Hintergrund');return true
 }
 solidProgram(){
   const key=this.solidKey||'',made=this.solidPrograms?.[key];if(made){this.solidLast=key;return made}if(!this.solidPrograms)return this.programs.solid;
   if(this.prepareSolid(key))return this.solidPrograms[key];
   if(this.parallel){const garage=key.includes('G'),near=Object.keys(this.solidPrograms).filter(k=>k.includes('G')===garage);return this.solidPrograms[near.includes(this.solidLast)?this.solidLast:near[0]]||this.programs.solid}
   let program=this.programs.solid;
   try{program=this.program(this.solidVertex(),solidSource(this.solidHeader||'',key));if(typeof gfxNote==='function')gfxNote('Shader','Fassung '+(key||'Grund'))}catch(e){console.warn('Shader '+key,e)}
   return this.solidPrograms[key]=program
 }
 use(type,values){
   const g=this.gl;let {p,uniforms}=type==='solid'?this.solidProgram():this.programs[type];if(type==='solid')this.solidValues=values;this.loc=uniforms;this.current=type;g.useProgram(p);
   if(type==='solid'&&this.depthTex){g.activeTexture(g.TEXTURE0+1);g.bindTexture(g.TEXTURE_2D,this.depthTex);g.activeTexture(g.TEXTURE0)}
   if(type==='solid'&&this.photoAtlas){g.activeTexture(g.TEXTURE0+6);g.bindTexture(g.TEXTURE_2D,this.photoAtlas);if(this.freePaintTex){g.activeTexture(g.TEXTURE0+7);g.bindTexture(g.TEXTURE_2D,this.freePaintTex)}g.activeTexture(g.TEXTURE0)}
   for(let name in values){
     const l=uniforms[name];if(l==null)continue;
     const v=values[name];
     if(name==='uMap'||name==='uNoise'||name==='uSigns'||name==='uEnv'||name==='uRoadMirror'||name==='uSurface'||name==='uPhotoAtlas'||name==='uFreePaint'||name==='uPress')g.uniform1i(l,v);
     else if(typeof v==='number')g.uniform1f(l,v);
     else if(v.length===16)g.uniformMatrix4fv(l,false,v);
     else if(v.length===3)g.uniform3fv(l,v);
     else g.uniform4fv(l,v)
   }
   this.last=null;this.modelIdentity=false;
 }
 draw(m,world=ID,group=null){
   if(!m||m.n===0)return;
   if(m.parts){for(const part of m.parts)this.draw(part,world,group);return}
   let g=this.gl;
   if(world!==ID||!this.modelIdentity){g.uniformMatrix4fv(this.loc.uModel,false,world);this.modelIdentity=world===ID}
   if(m!==this.last){
     g.bindBuffer(g.ARRAY_BUFFER,m.vb);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,m.ib);
     for(let i=0;i<4;i++){
       g.enableVertexAttribArray(i);g.vertexAttribPointer(i,3,g.FLOAT,false,48,i*12)
     }
     this.last=m;
   }
   if(group){
     const ext=this.inst;
     if(ext){
       if(!group.buffer){
         group.buffer=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,group.buffer);
         g.bufferData(g.ARRAY_BUFFER,new Float32Array(group.data),g.STATIC_DRAW)
       }
       g.bindBuffer(g.ARRAY_BUFFER,group.buffer);g.enableVertexAttribArray(4);g.vertexAttribPointer(4,4,g.FLOAT,false,16,0);
       ext.vertexAttribDivisorANGLE(4,1);ext.drawElementsInstancedANGLE(g.TRIANGLES,m.n,m.type,0,group.data.length/4);
       ext.vertexAttribDivisorANGLE(4,0);g.disableVertexAttribArray(4)
     }else{
       for(let i=0;i<group.data.length;i+=4){
         g.vertexAttrib4f(4,group.data[i],group.data[i+1],group.data[i+2],group.data[i+3]);g.drawElements(g.TRIANGLES,m.n,m.type,0)
       }
     }
     g.vertexAttrib4f(4,0,0,0,1)
   }else g.drawElements(g.TRIANGLES,m.n,m.type,0)
 }
 refreshSunShadows(hero,uniforms,drawObjects,lightDir,target,lightDistance,shadowReach,plan,budget,quality){
   const atlas=this.shadowAtlas,nearSize=this.shadowSize;
   if(!uniforms.uShadow||!atlas||!nearSize)return;
   const old=this.shadowOrigin,split=!!atlas.vehicle,moved=old?hypot(hero.x-old[0],hero.z-old[1]):Infinity;
   // The static map holds no moving parts and keeps its own matrix. Sun and
   // distance are checked below, so a parked car hardly needs a new one.
   const interval=split?(moved>.5?.14:.6):budget===1?.13:profile.fast120!==false?(quality>=2?.042:.075):.020;
   const refresh=!this.shadowVP||!old||this.shadowShop!==!!hero.showroom||!this.shadowDir||
     vdot(this.shadowDir,lightDir)<.9995||moved>(split?5:1.1)||(!(hero.showroom&&split)&&wall-(this.shadowLast??-1)>=interval)||this.shadowReach!==shadowReach;
   if(refresh){
     const vp=directionalShadowVP(target,lightDir,shadowReach,lightDistance,nearSize);
     this.shadowVP=vp;this.shadowDir=lightDir;this.shadowOrigin=[hero.x,hero.z];this.shadowShop=!!hero.showroom;this.shadowLast=wall;this.shadowReach=shadowReach;
     this.shadowRegion(0,0,nearSize,{...uniforms,uVP:vp,uTime:0,uDepthLinear:0,uDamage:0},()=>drawObjects(split?'static':true,{vp,reach:shadowReach}))
   }
   uniforms.uLight=this.shadowVP;
   if(split){
     const center=[hero.x,hero.y+.5,hero.z],car=vehicleShadowProjection(this.shadowVP,shadowReach,plan.reach,center,atlas.vehicle);
     this.shadowRegion(atlas.vehicleX,atlas.sun,atlas.vehicle,{...uniforms,uVP:car.vp,uDepthLinear:0,uDamage:0},()=>drawObjects('vehicles',{vp:car.vp,reach:plan.reach}));
     uniforms.uVehicleShadow=atlasSunRegion(atlas,'vehicle');uniforms.uVehicleShadowUV=car.uv;
   }
   if(atlas.far&&!hero.showroom){
     // Static distant cascade is reused across frames. Keep its own light
     // matrix, including depth extent, so the near map may move independently.
     const farReach=124,old=this.farOrigin;
     if(!this.farVP||!old||!this.farDir||vdot(this.farDir,lightDir)<.9985||hypot(hero.x-old[0],hero.z-old[1])>16||wall-(this.farLast??-99)>(moved>.5?.45:1.2)){
       this.farVP=directionalShadowVP(target,lightDir,farReach,250,atlas.far);this.farOrigin=[hero.x,hero.z];this.farDir=lightDir;this.farLast=wall;
       this.shadowRegion(atlas.farX,atlas.sun,atlas.far,{...uniforms,uVP:this.farVP,uTime:0,uDepthLinear:0,uDamage:0},()=>drawObjects('far',{vp:this.farVP,reach:farReach}))
     }
     uniforms.uFarLight=this.farVP;uniforms.uFarShadow=atlasSunRegion(atlas,'far')
   }
 }
 drawScene(cam,hero,drawObjects){
   this.pollGpuPassTimers();
   if(this.surface||this.photoAtlas)this.applyMaterialFilter();
   const g=this.gl,ratio=sceneAspect(g),sky=daylight(),w=weights(weatherState.season),groundWeights=weights(),winter=groundWeights[3];
   const depthNear=cam.hide||hero.showroom||stage==='photo'?.19:.46,depthFar=750;
   const {day,dusk,night}=hero.showroom?{day:.87,dusk:.05,night:0}:sky,view=look(cam.eye,cam.target),projection=perspective(cam.fov,ratio,depthNear,depthFar);
   // Off-axis showroom framing leaves the garage workbench unobstructed.
   projection[8]=-(cam.shift||0);projection[9]=-(cam.shiftY||0);
   const baseProjection=new Float32Array(projection);
   this.solidKey=solidVersion(!!hero.showroom);
   if(this.solidPrograms&&(this.solidTick=(this.solidTick||0)+1)%20===0&&this.solidTick>60)this.prepareSolid(solidVersion(!hero.showroom));
   const size=this.sceneSize(),upscale=size[1]<g.drawingBufferHeight,temporalKey=size[0]+'x'+size[1];
   const temporal=activeAA()===3&&!!this.sceneDepthExtension&&this.temporalFailed!==temporalKey&&
     (hero.showroom||stage==='photo'||(hero.speed||0)<.22);
   // History reprojection and FXAA use a stable pixel grid. Previously the
   // alternating projection offset moved the whole scene even at rest,
   // including frames whose temporal buffer could not be allocated.
   const vp=mul(projection,view);this.vp=vp;this.cam=cam;
   const palette=(cols,blend=w)=>cols.map(rgb).reduce((v,c,i)=>v.map((x,j)=>x+c[j]*blend[i]),[0,0,0]);
   const clock=weatherState.hour,theta=(clock-6)*PI/12;
   const mood=atmosphereLook(clock,weatherState,w,!!hero.showroom);
   const ambientScale=sceneAmbientScale(day,!!hero.showroom),skyScale=sqrt(ambientScale);
   mood.sky=mood.sky.map(v=>v*skyScale);mood.mist=mood.mist.map(v=>v*skyScale);

   const elevation=max(.045,abs(sky.el)),disc=norm([.90*cos(theta),elevation,-.62]);
   // The visible sun/moon and the shadow map share a direction.
   const lightDir=hero.showroom?GARAGE_LIGHT:disc;
   const target=hero.showroom?[hero.x,hero.y+.5,hero.z]:[hero.x+sin(hero.a)*13,hero.y,hero.z-cos(hero.a)*13];
   const lightDistance=hero.showroom?24:125;
   const budget=effectiveBudget(),quality=profile.quality;
   const tunnelFog=hero.showroom?0:tunnelAt(hero.x,hero.z),dark=max(night+.38*dusk,tunnelFog);
   const plan=headShadowPlan(dark,quality,budget,profile.headlightShadows!==false&&!graphicsSafety,!!hero.showroom);
   const shade=gfxLevel('shadowLevel'),fine=shade===3&&budget===0&&!mobilePerf&&this.shadowLimit>=8192;
   const sunWanted=shade>0&&budget<2&&night<.90;
   const sunPlan=sunShadowPlan(shade,budget,!!hero.showroom,mobilePerf,sunWanted,profile.farShadows!==false,fine);
   if(this.shadowLimit){
     const resolution=graphicsSafety?512:shade===0||budget>=2?1024:budget===1?1536:fine?4096:shade===3?(mobilePerf?2048:3072):shade===2?2048:1536;
     this.resizeShadow(resolution,plan.size,sunWanted||!plan.size,sunPlan.vehicle,sunPlan.far)
   }
   const shadowReach=hero.showroom?15.0:budget===0&&shade>=2?44:budget<=1?56:64;
   const lightVP=this.shadowVP||directionalShadowVP(target,lightDir,shadowReach,lightDistance,this.shadowSize||1);
   let shadow=this.canShadow&&sunWanted&&this.shadowSize>0;
   const nearby=[],distances=[];
   if(!hero.showroom&&dark>.025){
     // Select only nearby lamps without sorting and allocating the entire district every frame.
     const count=budget>=2?2:3;
     for(const l of lampList){
       if(l.owner?.broken)continue;
       const dx=l.p[0]-hero.x,dz=l.p[2]-hero.z,d=dx*dx+dz*dz;
       if(d>43*43||nearby.length===count&&d>=distances[count-1])continue;
       let i=distances.length;while(i>0&&d<distances[i-1])i--;
       distances.splice(i,0,d);nearby.splice(i,0,l);
       if(nearby.length>count){nearby.pop();distances.pop()}
     }
   }
   const lamp=i=>nearby[i]?[...nearby[i].p,clamp(nearby[i].r*6.1,8,20)]:[0,0,0,0];
   const tint=i=>nearby[i]?rgb(nearby[i].c):[0,0,0];
   const sourceLights=hero.showroom?null:vehicleLightAnchors(hero,hero.tune&&gpu?.upload?carAssets(hero):hero.body,vehicleBodyFrame(hero),false);
   this.vehicleHeadlightContext={hero,source:sourceLights,enabled:!!plan.mode};
   const lightSource=(i,rear=false)=>sourceLights?[...(rear?sourceLights.lights[i].tail:sourceLights.lights[i].head),rear?sourceLights.lights[i].backStrength:sourceLights.lights[i].strength]:[0,0,0,0];
   const trafficLights=npcHeadlightSelection(hero,cam,budget,max(dark,(weatherState.cloud||0)*(weatherState.rain||0)*.48,(weatherState.snow||0)*.30));
   const npcSrc=i=>trafficLights[i]?.source||[0,0,0,0],npcDir=i=>trafficLights[i]?.direction||[0,0,0,0],npcData=(i,k)=>trafficLights[i]?.[k]||[0,0,0,0];
   const policeLights=policeBeaconSelection(hero,cam,budget,dark);
   const beacon=(i,k)=>policeLights[i]?.[k]||[0,0,0,0];
   const atlas=this.shadowAtlas,shadowLayout=atlas?[atlas.sun/atlas.w,atlas.sun/atlas.h,1/atlas.w,1/atlas.h]:[1,1,1/max(1,this.shadowSize||1),1/max(1,this.shadowSize||1)];
   const uniforms={uSoftNear:[0,0,0,0],uShadowLayout:shadowLayout,uVehicleShadow:[0,0,0,0],uVehicleShadowUV:[1,0,0,0],uFarShadow:[0,0,0,0],uFarLight:ID,uDepthLinear:0,uHeadGroundBatch:0,uHeadMode:0,uVehicleHeadReceive:0,uHeadAtlas:[0,0,0,0],uHeadVPA:ID,uHeadVPB:ID,uHeadEyeA:[0,0,0],uHeadEyeB:[0,0,0],uFreePaint:7,uFreePaintOn:0,uBrushPreview:[0,0,0,0],uBrushStyle:[0,0,0,0],uBrushColor:[1,1,1,1],uWindowColor:[.16,.23,.29,.35],uPaintSize:[1,-2.2,2.2,1.4],uNpcA:npcSrc(0),uNpcB:npcSrc(1),uNpcC:npcSrc(2),uNpcDirA:npcDir(0),uNpcDirB:npcDir(1),uNpcDirC:npcDir(2),uNpcRearA:npcData(0,"rear"),uNpcRearB:npcData(1,"rear"),uNpcRearC:npcData(2,"rear"),uNpcSpreadA:npcData(0,"spread"),uNpcSpreadB:npcData(1,"spread"),uNpcSpreadC:npcData(2,"spread"),uNpcRearDirA:npcData(0,"rearDir"),uNpcRearDirB:npcData(1,"rearDir"),uNpcRearDirC:npcData(2,"rearDir"),uAtmosphere:hero.showroom?[.12,0,0,0]:[weatherState.cloud??.18,weatherState.wind||0,weatherState.snow||0,weatherState.extreme||0],uHeadA:lightSource(0),uHeadB:lightSource(1),uTailA:lightSource(0,true),uTailB:lightSource(1,true),uLampDir:sourceLights?.direction||[sin(hero.a),-.05,-cos(hero.a)],uHDRScene:0,uTraceMask:0,uDamage:0,uDamageZones:[0,0,0,0],uWear:[0,0,0,0],uBudget:budget,uVP:vp,uModel:ID,uVehicle:0,uGhost:0,uLivery:0,uFinish:0,uSiren:0,uReflect:0,uEnv:3,uRoadMirror:4,uRoadPass:0,uRoadOn:0,uRoadPlane:[0,1,0,0],uRoadVP:ID,uEye:cam.eye,uLight:lightVP,uTime:wall,uMeteor:meteorSkyState(wall,night,weatherState,!!hero.showroom),uNoise:0,uMap:1,uSigns:2,uSurface:5,uPhotoAtlas:6,uAtlasReady:this.atlasReady?1:0,uAtlasPacked:this.normalAtlasReady?1:0,uNormalStrength:[0,.95,1.43,2.0][profile.normalDetail??1]*(budget>=2?.58:1),uStudio:hero.showroom?1:0,
    uAirLamp:(!hero.showroom&&stage!=='garage'&&typeof helicopter!=='undefined'&&helicopter?.aim)?[helicopter.aim.x,helicopter.aim.y,helicopter.aim.z,(helicopter.lampPower||0)*(.08+night*1.55+dusk*.55)]:[0,0,0,0],uAirSource:(!hero.showroom&&typeof helicopter!=='undefined'&&helicopter?.aim)?[helicopter.x,helicopter.y-1.0,helicopter.z,helicopter.covered?0:1]:[0,0,0,0],uPoliceBlueA:beacon(0,"blue"),uPoliceRedA:beacon(0,"red"),uPoliceBlueB:beacon(1,"blue"),uPoliceRedB:beacon(1,"red"),uLampA:lamp(0),uLampB:lamp(1),uLampC:lamp(2),uLampColorA:tint(0),uLampColorB:tint(1),uLampColorC:tint(2),
    uHeroLamp:lampColor(hero.tune),uParams:[quality,hero.showroom?0:groundMistLevel(weatherState)*[0,1,1.7][profile.groundMist??1],!mobilePerf&&budget===0?gfxLevel('reflectLevel'):0,0],uWeather:hero.showroom?[0,0,0,0]:[max(weatherState.wet||0,weatherState.rain||0),weatherState.fog||0,weatherState.flash||0,tunnelFog],uLampTune:[0,0,0,0],uWrapScale:1,uState:[day,dusk,night,winter],uSeasons:w,uSky:mood.sky,uMist:mood.mist,uKeyLight:mood.key,uFillLight:mood.fill,uAmbientAdjust:ambientScale-1,uScenePixelAngle:2*Math.tan(cam.fov*.5)/max(1,size[1]),uMood:mood.mood,
    uSun:lightDir,uDisc:disc,uSunsetTint:mood.sunsetTint,uGrass:palette(['799260','608052','a28a59','dce6ed'],groundWeights),
    uLeaf:palette(['59865c','427752','a96135','959895']),uPetal:palette(['f2c0d1','9bb67a','e3a957','e1e8ed']),
    uCar:[hero.x,hero.y,hero.z],uSpot:[sin(hero.a),-cos(hero.a),abs(hero.body?.lampAnchors?.[0]?.[0]??.62)],
    uGlow:rgb(neonHex(hero.tune)||'000000'),uPaint:rgb(paintHex(hero.tune)),uAccent:rgb(paintHex(hero.tune,1)),uTrimPaint:rgb(paintHex(hero.tune,2)),uAccentFinish:finishZone(hero.tune,1),uTrimFinish:finishZone(hero.tune,2),uBrake:hero.braking?1:0,uShadow:shadow?this.shadowSize:0};
   this.refreshHeadlightShadows(hero,sourceLights,uniforms,plan.mode);
   this.vehicleHeadlightContext.enabled=uniforms.uHeadMode>0;
   this.resizeReflections();
   uniforms.uReflect=this.refreshReflection(hero,uniforms)?4+Math.log2(this.envSize/128):0;
   uniforms.uRoadOn=this.refreshRoadMirror(cam,hero,uniforms,baseProjection)?1:0;
   if(uniforms.uRoadOn){uniforms.uRoadPlane=this.roadPlane;uniforms.uRoadVP=this.roadVP}
   // Without shadows the reading radius stays harmless.
   uniforms.uSoftNear=[1,.1,.004,.1];
   if(shadow&&shade>=2&&budget===0){
     // Spread per metre of distance to the caster, longest radius in metres.
     const soft=(range,reach,spread,longest)=>[1,range*spread/(2*reach),longest/(2*reach),2*reach/range*.55],shop=!!hero.showroom;
     uniforms.uSoftNear=soft(2*lightDistance,shadowReach,shop?.055:.040,shop?.30:.62);
   }
   if(shadow)this.refreshSunShadows(hero,uniforms,drawObjects,lightDir,target,lightDistance,shadowReach,sunPlan,budget,shade);
   // HDR highlights are extended in the WebGPU finishing pass only. The
   // WebGL base, exposure, reflection captures and compositing remain SDR,
   // so a dropped HDR frame can never change the tone curve of the scene.
   uniforms.uHDRScene=0;
   const hybrid=typeof webgpuFrameActive==='function'&&webgpuFrameActive();
   const hdrActive=hybrid&&!!gpuPostState?.hdr,hybridSDR=hybrid&&!hdrActive;
   const aa=activeAA();let [width,height]=size;
   // Keep the costly lens effects off when the adaptive performance budget is strained.
   const photo=stage==='photo',{motion,dof}=lensBlurValues(hero,cam,photo,budget,width,height);
   // Tone controls are cheap; keep them independent of adaptive load tiers.
   const grade=graphicsSafety?0:(profile.colorGrade||0)*.45;
   const sdr=budget<3;
   const bloom=sdr&&budget<2?(profile.postBloom??1)*.46:0;
   const vignette=hybridSDR?0:([0,.30,.55][profile.postVignette??1]||0),grain=sdr&&budget===0?(profile.postGrain||0)*.018:0;
   const chromatic=sdr&&budget<2?(profile.postChromatic||0)*.70:0;
   const exposureTarget=profile.autoExposure===false?0:sceneExposureTarget(day,dusk,night,tunnelFog,weatherState,hero.showroom);
   const exposureDt=wall-(this.exposureAt??wall);this.exposureAt=wall;
   this.eyeExposure=hero.showroom?0:exposureEase(this.eyeExposure??exposureTarget,exposureTarget,exposureDt);
   const exposure=graphicsSafety?0:(profile.postExposure||0)*.35+this.eyeExposure;
   const scale=typeof renderScale==='number'?renderScale:1;
   const sharpen=budget<2&&!hybridSDR?([0,.16,.31][profile.sharpen??1]||0)*clamp((1-scale)*2.9,0,1):0;
   const sun=project(vp,cam.eye.map((v,i)=>v+disc[i]*600));
   const flare=budget<2&&!hero.showroom&&sun&&sun[0]>-.035&&sun[0]<1.035&&sun[1]>-.035&&sun[1]<1.035?(profile.postFlare??1)*.91*(day+dusk*.5)*(1-(weatherState.fog||0)*.84)*(1-(weatherState.rain||0)*.90)*(1-tunnelFog):0;
   const trace=profile.rayTracing&&this.sceneDepthExtension&&budget<2?(budget===1?.72:1):0;
   const film=typeof filmLookValues==='function'?filmLookValues(night,!!hero.showroom,tunnelFog):[0,0,0,0];
   const post={upscale,look:film,trace,sharpen,depthRange:[depthNear,depthFar],traceProjection:[projection[0],projection[5],projection[8],projection[9]],bloomQuality:budget===0?2:1,lens:[vignette,grain,chromatic,flare],optics:[sun?.[0]??.5,1-(sun?.[1]??.5),exposure,floor(wall*24)%4096]};
   // Shafts fade before the sun leaves the screen and with cloud, rain and tunnels.
   if(sun&&budget<2&&!hero.showroom&&!graphicsSafety&&bloom>0&&(profile.lightShafts??1)>0){
     const sx=sun[0],sy=1-sun[1],edge=clamp((.32-max(-sx,sx-1,-sy,sy-1,0))/.32),low=1-smooth(.35,.95,sky.el);
     const power=edge*edge*(day+dusk*.6)*(.10+.90*low*low)*(1-.75*clamp(weatherState.cloud||0))*(1-(weatherState.rain||0))*(1-tunnelFog)*[0,3.7,5.8][profile.lightShafts??1];
     if(sun[2]>0&&power>.02)post.shaft={sun:[sx,sy,power,width/max(1,height)],tint:mood.key.map((v,i)=>mix(v,[1,.70,.40][i],.45*low))}
   }
   const heatMode=profile.heatHaze??1,heatScale=budget<2&&!hero.showroom?([0,.23,.62][heatMode]||0):0;
   const dry=(1-clamp(weatherState.rain||0))*(1-clamp(weatherState.snow||0))*(1-clamp(winter))*(1-clamp(tunnelFog));
   const engineHeat=hero.speed>7||hero.boosting?.72:.36;
   const outlet=heatScale&&typeof exhaustPoint==='function'?exhaustPoint(hero,1):null;
   const hot=outlet?project(vp,outlet):null;
   const visible=hot&&hot[0]>-.1&&hot[0]<1.1&&hot[1]>-.1&&hot[1]<1.1&&hot[2]>1.2&&hot[2]<22.;
   post.heat=[heatScale*dry*max(0,day),visible?heatScale*engineHeat*(1-.60*(weatherState.rain||0)):0,elapsedSim%(TAU*100),width/max(1,height)];
   post.heatSource=visible?[hot[0],1-hot[1],hot[2],clamp(.75/hot[2],.025,.16)]:[.5,.5,0,.01];
   const hasHeat=post.heat[0]+post.heat[1]>.001;
   const fx=[motion,dof,grade,bloom],focusPoint=[hero.x,hero.y+.75,hero.z],fwd=norm(vsub(cam.target,cam.eye));
   const distance=cam.drone?max(4,vdot(vsub(cam.target,cam.eye),fwd)):max(.6,vdot(vsub(focusPoint,cam.eye),fwd));
   const [px,py,pz]=focusPoint,cw=vp[3]*px+vp[7]*py+vp[11]*pz+vp[15],hp=transform(vp,focusPoint),focus=[clamp(hp[0]/max(.01,cw)*.5+.5,.15,.85),clamp(hp[1]/max(.01,cw)*.5+.5,.15,.85),distance];
   const ao=profile.contactAO!==false&&budget===0&&(quality>=2||hero.showroom||photo)?(quality===3?.72:.52):0;
   const depthBufferNeeded=!graphicsSafety&&!mobilePerf&&this.defaultDepthBits<24&&!!this.sceneDepthExtension;
   const filtered=this.beginAA(aa,width,height,!graphicsSafety&&(upscale||film[0]+film[1]>0||depthBufferNeeded||trace>0||ao>0||fx.some(x=>x>0)||post.lens.some(x=>x>0)||exposure!==0||sharpen>0||hasHeat),!graphicsSafety&&(depthBufferNeeded||trace>0||dof>0||ao>0||flare>0||hasHeat||(!mobilePerf&&budget<3)));
   if(!filtered&&upscale){width=g.drawingBufferWidth;height=g.drawingBufferHeight}
   const meta=filtered&&temporal?temporalCameraMeta(cam,hero,ratio,quality,budget):null;
   const stable=!!(meta&&temporalCameraStable(this.temporalCandidateMeta,meta));
   this.temporalCandidateMeta=meta;
   const historyReady=stable&&this.prepareTemporal(width,height);
   if(!meta&&this.aaHistory)this.releaseTemporal();
   else if(!historyReady&&this.aaHistory)this.aaHistory.meta=null;
   this.temporalInUse=!!(historyReady&&temporalCameraStable(this.aaHistory.meta,meta));
   if(this.temporalInUse)post.history=this.aaHistory;

   uniforms.uTraceMask=filtered&&this.aaDepthTex&&(trace>0||ao>0)?1:0;
   g.viewport(0,0,width,height);
   g.clearColor(.13,.14,.21,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
   this.skyPass(uniforms,view,projection);
   this.measureGpuPass('scene',()=>{const pressed=this.grassPress&&!hero.showroom&&pressUpload(cam.eye);if(this.grassPress)uniforms.uPress=PRESS_UNIT;uniforms.uPressTime=pressed?elapsedSim%PRESS_WRAP+1:0;this.sceneUniforms=uniforms;this.use('solid',uniforms);drawObjects(false)});
   if(filtered)this.finishAA(aa===3?2:aa,width,height,fx,focus,ao,post);
   if(historyReady)this.rememberTemporal(width,height,meta)
 }
}
function signFace(m,a,b,c,d,id,reflective=false){
 id=Number.isFinite(id)?wrap(round(id),16):0;
 const u=(id%4)*.25,v=floor(id/4)*.25;
 m.quad(a,b,c,d,'ffffff',reflective?60:15,[u+.002,v+.002,u+.248,v+.002,u+.248,v+.248,u+.002,v+.248]);
}
