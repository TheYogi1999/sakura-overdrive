'use strict';
// Body panels, wheels and lamps are separate meshes. All cars use real metre scale.
const vehicles=new Map();
// Each range is independently authored and can be extracted without adjacent geometry.
// The final GPU assembly is batched to one body draw, including damage/shadows.
function vehiclePart(m,name,fn){const start=m.data.length/12;fn();markVehiclePart(m,name,start*12)}
function markVehiclePart(m,name,start){if(m.data.length>start)(m.moduleRanges??=[]).push({name,start:start/12,end:m.data.length/12})}
function assembleVehicleBody(m){
 const ranges=m.moduleRanges||[],groups={base:[]};
 for(const r of ranges)groups[r.name]??=[];
 const tags=new Array(m.data.length/12).fill('base');for(const r of ranges)tags.fill(r.name,r.start,r.end);
 for(let i=0;i<m.indices.length;i+=3){const name=tags[m.indices[i]];groups[name].push(m.indices[i],m.indices[i+1],m.indices[i+2])}
 const assembled=new Mesh(),modules={};
 for(const [name,indices] of Object.entries(groups)){
   const start=assembled.data.length/12,indexStart=assembled.indices.length,remap=new Map();
   for(const idx of indices){if(!remap.has(idx)){remap.set(idx,assembled.data.length/12);for(let j=0;j<12;j++)assembled.data.push(m.data[idx*12+j])}assembled.indices.push(remap.get(idx))}
   modules[name]={start,end:assembled.data.length/12,indexStart,indexEnd:assembled.indices.length}
 }
 return {body:assembled.build(),modules};
}
function addRearLip(m,t,tail,w,endShape,fit=1){
 if(!t.rearLip)return;
 const start=m.data.length,type=t.rearLip,width=w*.92*tuneValue(t,'rearLipWidth')/100,depth=(.09+type*.033)*tuneValue(t,'rearLipDepth')/100,dy=tuneValue(t,'rearLipHeight')/100;
 const P=(u,k)=>{const x=u*width,z=endShape(x,tail),rise=.024*sin(PI*abs(u)),diff=type>=3?.028:0;
   return [[x,.208+dy+rise,z-.13],[x,.175+dy+rise,z+.015],[x,.122+dy+rise+diff,z+depth*(.77+.23*abs(u))],[x,.098+dy+rise+diff,z+depth*.78]][k]};
 for(let i=0;i<24;i++){const a=-1+i/12,b=a+1/12;for(let k=0;k<3;k++)m.quad(P(a,k),P(b,k),P(b,k+1),P(a,k+1),k===1?'ffffff':'272e37',k===1?40:25)}
 if(type>=3)for(let i=0;i<type+1;i++){const u=(i-(type/2))/(type+1)*1.6,q=P(u,2);m.box(q[0],q[1]-.064,q[2]-.075,.024,.10,.17*fit,'262c34',25)}
 markVehiclePart(m,'rearLip',start)
}

const tyreBlack='171823',trim='141621',rubber='0c0e16',polished='b9c2d2',windowTint='293b4b';
function scalePart(m,start,sx=1,sy=1,sz=1,pz=0){
 for(let i=start;i<m.data.length;i+=12){
   m.data[i]*=sx;m.data[i+1]*=sy;m.data[i+2]=pz+(m.data[i+2]-pz)*sz;
   const n=norm([m.data[i+3]/sx,m.data[i+4]/sy,m.data[i+5]/sz]);
   for(let k=0;k<3;k++)m.data[i+3+k]=n[k]
 }
}
// Tip profiles in metres: round, large titanium, square, rectangular,
// oval, twin barrel and centre-mounted rectangular race outlet.
const exhaustStyles=[
 {shape:'round',x:.645,w:.075,h:.075,y:.227},
 {shape:'round',x:.70,w:.090,h:.090,y:.25},
 {shape:'round',x:.49,w:.118,h:.118,y:.25},
 {shape:'square',x:.66,w:.102,h:.102,y:.25},
 {shape:'rect',x:.61,w:.155,h:.076,y:.25},
 {shape:'oval',x:.67,w:.145,h:.087,y:.25},
 {shape:'twin',x:.58,w:.066,h:.066,y:.25},
 {shape:'center',x:.22,w:.175,h:.072,y:.24},
 // Side exits: ahead of the rear wheel, full-length pipe, behind the front wheel.
 {shape:'round',side:'rear',w:.062,h:.062,y:.205,dx:.74},
 {shape:'round',side:'rear',w:.047,h:.047,y:.205,dx:.74,offsets:[-.062,.062]},
 {shape:'rect',side:'rear',w:.105,h:.050,y:.205,dx:.74},
 {shape:'round',side:'long',w:.054,h:.054,y:.185,dx:.70},
 {shape:'round',side:'front',w:.038,h:.038,y:.215,dx:.80,offsets:[-.098,0,.098]}
];
function exhaustDimensions(id,t){
 const tail=[2.245,2.03,2.356,1.91,2.085,2.18,2.125,2.23,1.96,2.26,1.68,1.67,1.70,1.70,...Object.values(newCars).map(d=>d.tail)][id]??policeShapes[id]?.tail,shape=vehicleShape(id,t),style=exhaustStyles[t.exhaust]||exhaustStyles[0];
 if(style.side){const e=sideExhaust(id,t);return {x:e.x*shape.bodyScale,y:e.y,z:e.z,size:tuneValue(t,'exhaustDiameter')/100*style.w/.075,side:true,dx:e.dx,dz:e.dz}}
 return {dx:0,dz:1,x:style.x*shape.bodyScale,y:style.y,z:tail+(t.exhaust?.197*tuneValue(t,'exhaustLength')/100:.115),size:t.exhaust?tuneValue(t,'exhaustDiameter')/100:1}
}
// Outlet of a side exhaust before the body width factor: sill outline of the
// car including its kit, clear of the wheel arches. dx/dz is the flow direction.
function sideExhaust(id,t){
 const style=exhaustStyles[t.exhaust],shape=vehicleShape(id,t),ext=kitExtension(id,t),half=shape.width/shape.bodyScale-ext,wb=(policeShapes[id]||models[id]).base*.5,truck=isPickup(id),skirt=truck&&(ext||id!==12);
 const face=truck?half+(skirt?.025+ext*.65:-.045):style.side==='long'?half-.020+ext*.36:half-.030+max(0,ext-.09)*.45;
 const L=tuneValue(t,'exhaustLength')/100,dx=style.dx,dz=sqrt(1-dx*dx),k=tuneValue(t,'exhaustDiameter')/100,arch=.445*(truck?.92:1);
 const reach=style.side==='long'?.075:.030+.028*L,spread=(style.offsets?abs(style.offsets[0]):0)+style.w*k;
 const front=-wb+arch*shape.frontWheelScale+.10,rear=wb-arch*shape.rearWheelScale-.10;
 return {x:face+reach,y:style.y,z:style.side==='front'?front+spread+.06:rear-spread-.02,front:front+.06,face,dx,dz,k}
}
// Polished tip in any horizontal direction, cut towards the body side.
function sideTip(m,o,side,dx,dz,len,w,h,kind,color,cut=.7){
 const n=kind==='rect'?8:24,d=[side*dx,0,dz],R=[side*dz,0,-dx],oct=[[1,.76],[.76,1],[-.76,1],[-1,.76],[-1,-.76],[-.76,-1],[.76,-1],[1,-.76]];
 const P=(i,k,back)=>{const a=i*TAU/n,[u,v]=kind==='rect'?oct[i%n]:[cos(a),sin(a)],s=-back-(back<len?u*w*k*dz/dx*cut:0);return [o[0]+R[0]*u*w*k+d[0]*s,o[1]+v*h*k,o[2]+R[2]*u*w*k+d[2]*s]};
 const N=(i,s)=>{const a=(i+.5)*TAU/n;return norm([R[0]*cos(a)*s,sin(a)*s,R[2]*cos(a)*s])};
 for(let i=0;i<n;i++){const j=i+1;
   m.quad(P(i,.94,len),P(j,.94,len),P(j,1,0),P(i,1,0),color,10,null,Array(4).fill(N(i,1)));
   m.quad(P(i,1,0),P(j,1,0),P(j,.80,.004),P(i,.80,.004),'d2d8de',10,null,Array(4).fill(norm([side,.1,dz*.4])));
   m.quad(P(i,.80,.004),P(j,.80,.004),P(j,.78,.10),P(i,.78,.10),'3f454c',0,null,Array(4).fill(N(i,-1)));
   m.tri(P(i,.78,.10),P(j,.78,.10),[o[0]-d[0]*.10,o[1],o[2]-d[2]*.10],'070911',0)}
}
function buildSideExhaust(m,id,t){
 const s=exhaustStyles[t.exhaust],e=sideExhaust(id,t),w=s.w*e.k,h=s.h*e.k,steel='aab3bb',long=s.side==='long';
 for(const side of [-1,1]){
   for(const q of s.offsets||[0]){
     const o=[side*(e.x-(s.offsets?.004*abs(q)/.06:0)),e.y,e.z+q],len=long?.15:.20;
     sideTip(m,o,side,e.dx,e.dz,len,w,h,s.shape,s.side==='front'?'8794b8':steel,long?.5:.7);
     if(!long)m.tube([o[0]-side*e.dx*len,o[1],o[2]-e.dz*len],[o[0]-side*(e.dx*len+.22),o[1]-.01,o[2]-e.dz*len-.06],min(w,h)*.80,min(w,h)*.80,'5b646b',10,10,false)
   }
   if(long){
     // Pipe along the sill with a slotted heat shield, collectors and brackets.
     const X=side*(e.face+.014),y=e.y,r=.047*e.k,z0=e.front+.02,z1=e.z-e.dz*.15,E=[side*(e.x-e.dx*.15),y,z1];
     m.tube([side*(e.face-.16),y+.03,z0-.02],[X,y,z0+.10],r*.86,r,steel,10,14,false);m.tube([X,y,z0+.09],[X,y,z1-.09],r,r,steel,10,18,false);m.tube([X,y,z1-.10],E,r,w*.94,steel,10,18,false);
     for(const z of [z0+.11,z1-.11])m.tube([X,y,z-.016],[X,y,z+.016],r*1.16,r*1.16,'7d868e',10,18);
     const a0=z0+.17,a1=z1-.17,R=r*1.20,A=(k,z)=>{const a=mix(-.75,1.35,k/5);return [X+side*cos(a)*R,y+sin(a)*R,z]};
     for(let k=0;k<5;k++){const a=mix(-.75,1.35,(k+.5)/5);m.quad(A(k,a0),A(k+1,a0),A(k+1,a1),A(k,a1),'c3cad0',10,null,[k,k+1,k+1,k].map(j=>{const b=mix(-.75,1.35,j/5);return [side*cos(b),sin(b),0]}))}
     const slots=max(4,round((a1-a0)/.075));for(let i=0;i<slots;i++){const z=mix(a0,a1,(i+.5)/slots),q=(a,b)=>[X+side*cos(a)*R*1.03,y+sin(a)*R*1.03,z+b];m.quad(q(.02,-.012),q(.02,.012),q(.62,.026),q(.62,.002),'15191d',0,null,Array(4).fill(norm([side,.3,0])))}
     for(const k of [.15,.85]){const z=mix(a0,a1,k);m.box(side*(e.face-.05),y+.012,z,.15,.022,.030,'3a4249',10)}
   }
 }
}
function customTip(m,x,y,start,end,w,h,kind,color){
 const square=kind==='square'||kind==='rect'||kind==='center',n=square?8:28;
 const outline=(i,scale,z)=>{
   const a=i*TAU/n;
   if(square){
     // Chamfer the corners of the square/rectangular polished tube.
     const oct=[[1,.76],[.76,1],[-.76,1],[-1,.76],[-1,-.76],[-.76,-1],[.76,-1],[1,-.76]][i%n];
     return [x+oct[0]*w*scale,y+oct[1]*h*scale,z]
   }
   return [x+cos(a)*w*scale,y+sin(a)*h*scale,z]
 };
 for(let i=0;i<n;i++){
   let j=(i+1)%n,A=outline(i,1,end),B=outline(j,1,end),C=outline(j,.77,end),D=outline(i,.77,end);
   m.quad(outline(i,.93,start),outline(j,.93,start),B,A,color,10);
   m.quad(A,B,C,D,'c2c8d5',10);
   m.quad(D,C,outline(j,.77,end-.12),outline(i,.77,end-.12),'454956',0);
   m.tri(outline(i,.77,end-.12),outline(j,.77,end-.12),[x,y,end-.12],'070911',0)
 }
}
// Fitted multi-layer optical unit. All bevels are actual meshes; the dark
// reflector and light elements remain separately shadeable.
function lampBezel(m,P,side,poly,body='222b35',inner='526675',direction=-1){
 const n=[0,0,direction],A=(i,k,d)=>P(poly[i][0]*k,poly[i][1]*k,d);
 const face=(q,color,mat)=>{if(side*direction<0)q.reverse();m.quad(...q,color,mat)};
 for(let i=0;i<poly.length;i++){
   const j=(i+1)%poly.length;
   face([A(i,1.04,-.017),A(j,1.04,-.017),A(j,1,.005),A(i,1,.005)],body,0);
   face([A(i,1,.005),A(j,1,.005),A(j,.93,.016),A(i,.93,.016)],'9aa4ad',10);
   face([A(i,.93,.016),A(j,.93,.016),A(j,.86,.011),A(i,.86,.011)],'202b34',0);
   m.tri(A(i,.86,.011),A(j,.86,.011),P(0,0,.011),inner,56,[n,n,n]);
 }
}
const lampSlant=[[-.50,-.30],[-.42,-.50],[.46,-.50],[.50,-.40],[.28,.45],[.21,.50],[-.42,.50],[-.50,.30]];
const lampOct=[[-.50,-.27],[-.40,-.50],[.36,-.50],[.50,-.28],[.50,.27],[.40,.50],[-.36,.50],[-.50,.29]];
// Headlight unit. Works in metres around the lamp centre (x outwards, y up) so
// that round parts stay round on every car. d is the height above the nose:
// the housing is a real tray with the light elements standing inside it.
function headOptic(m,P,side,mode,poly,tint=0,scale=1){
 const dist=(a,b)=>hypot((a[0]-b[0])*scale,a[1]-b[1],a[2]-b[2]),su=dist(P(-.5,0),P(.5,0)),sv=dist(P(0,-.5),P(0,.5)),out=[],E=12;
 const Q=(x,y,d)=>P(x/su,y/sv,d),N=(x,y,z=1)=>norm([side*x,y,-z]),flat=N(0,0),k=min(1,sv/.13),X=su/2-.026*k,Y=sv/2-.026*k;
 const O=roundedOutline(poly.map(([u,v])=>[u*su,v*sv]),.20,3).filter((q,i,a)=>dist2D(q,a[(i+1)%a.length])>1e-5),n=O.length;
 let area=0;for(let i=0;i<n;i++){const a=O[i],b=O[(i+1)%n];area+=a[0]*b[1]-b[0]*a[1]}
 const nor=O.map((q,i)=>{const a=O[(i+n-1)%n],b=O[(i+1)%n],l=hypot(b[0]-a[0],b[1]-a[1])||1,s=sign(area);return [(b[1]-a[1])/l*s,-(b[0]-a[0])/l*s]});
 const rim=(i,o,d)=>Q(O[i][0]+nor[i][0]*o*k,O[i][1]+nor[i][1]*o*k,d);
 const wall=(o0,d0,o1,d1,col,mat,face)=>{for(let i=0;i<n;i++){const j=(i+1)%n,a=N(nor[i][0]*face[0],nor[i][1]*face[0],face[1]),b=N(nor[j][0]*face[0],nor[j][1]*face[0],face[1]);m.quad(rim(i,o0,d0),rim(j,o0,d0),rim(j,o1,d1),rim(i,o1,d1),col,mat,null,[a,b,b,a])}};
 // Seal, dark frame with a fine bright edge, inner wall and tray.
 wall(.008,-.030,.006,.022,'161b20',0,[1,.15]);wall(.006,.022,-.002,.034,'262d34',0,[.7,.7]);wall(-.002,.034,-.005,.034,'aeb8bf',10,[0,1]);
 wall(-.005,.034,-.017,.006,'2b333b',0,[-1,.5]);
 const inner=['6d8494','2b3640','8a7450','587890','6d5c80'][tint]||'6d8494';
 for(let i=0;i<n;i++)m.tri(rim(i,-.017,.006),rim((i+1)%n,-.017,.006),Q(0,0,.006),inner,56,[flat,flat,flat]);
 const add=(x,y,size,weight=1)=>out.push({p:Q(x,y,.050),size,weight});
 const ring=(x,y,r0,d0,r1,d1,c0,mat,face,c1=c0,seg=20)=>{for(let i=0;i<seg;i++){const a=i*TAU/seg,b=(i+1)*TAU/seg,G=(q,r,d)=>Q(x+cos(q)*r,y+sin(q)*r,d),na=N(cos(a)*face,sin(a)*face),nb=N(cos(b)*face,sin(b)*face);
   if(r1<1e-4)m.tri(G(a,r0,d0),G(b,r0,d0),G(a,0,d1),c0,mat,[na,nb,flat]);else m.quad(G(a,r0,d0),G(b,r0,d0),G(b,r1,d1),G(a,r1,d1),c0,mat,null,[na,nb,nb,na])}};
 // Projector: shroud, chrome ring and a domed lens, brightest in the middle.
 const projector=(x,y,r,weight=1)=>{
   ring(x,y,r*1.20,.006,r*1.12,.026,'20272e',0,1.2);ring(x,y,r*1.12,.026,r*1.02,.031,'c2ccd3',10,.6);ring(x,y,r*1.02,.031,r*.92,.016,'12161a',0,-1);
   ring(x,y,r*.92,.016,r*.80,.026,'41596a',E,1.4);ring(x,y,r*.80,.026,r*.58,.034,'86a8bd',E,.8);ring(x,y,r*.58,.034,r*.32,.039,'cfe6f4',E,.4);ring(x,y,r*.32,.039,0,.041,'ffffff',E,.2);
   add(x,y,clamp(r*1.35,.07,.17),weight)};
 const halo=(x,y,r,w=.012)=>{ring(x,y,r+w*.5,.014,r+w*.2,.030,'a9d2ea',E,1);ring(x,y,r+w*.2,.030,r-w*.2,.030,'f6fcff',E,0);ring(x,y,r-w*.2,.030,r-w*.5,.014,'a9d2ea',E,-1)};
 // Light guide: half round bar along a line with mitred corners.
 const guide=(line,w,weight=1,lit=true,col=null)=>{
   // Short steps keep long bars on the curved front.
   const pts=[line[0]];for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],c=max(1,round(hypot(b[0]-a[0],b[1]-a[1])/.05));for(let j=1;j<=c;j++)pts.push([mix(a[0],b[0],j/c),mix(a[1],b[1],j/c)])}
   const L=pts.length,off=pts.map((q,i)=>{const a=pts[max(0,i-1)],b=pts[min(L-1,i+1)],d1=norm2(q,i?a:b,i?-1:1),d2=norm2(q,i<L-1?b:a,i<L-1?1:-1),tx=d1[0]+d2[0],ty=d1[1]+d2[1],l=hypot(tx,ty)||1,nx=-ty/l,ny=tx/l,c=max(.5,abs(-d1[1]*nx+d1[0]*ny));return [nx/c,ny/c]});
   const S=[[-.5,.008],[-.34,.022],[-.12,.027],[.12,.027],[.34,.022],[.5,.008]],C=col||['8fbcd6','d8eefa','ffffff','d8eefa','8fbcd6'];
   for(let i=0;i<L-1;i++)for(let s=0;s<5;s++){const G=(j,q)=>Q(pts[j][0]+off[j][0]*S[q][0]*w,pts[j][1]+off[j][1]*S[q][0]*w,S[q][1]),v=j=>N(off[j][0]*(s-2)*.5,off[j][1]*(s-2)*.5);
     m.quad(G(i,s),G(i+1,s),G(i+1,s+1),G(i,s+1),C[s],lit?E:56,null,[v(i),v(i+1),v(i+1),v(i)])}
   if(lit&&weight)for(let i=0;i<line.length-1;i++){const a=line[i],b=line[i+1],l=hypot(b[0]-a[0],b[1]-a[1]);if(l<.03)continue;const c=l>.26?2:1;for(let j=0;j<c;j++){const f=(j+.5)/c;add(mix(a[0],b[0],f),mix(a[1],b[1],f),clamp(l/c*.42+w*.4,.055,.12),weight)}}};
 const norm2=(a,b,s)=>{const x=(b[0]-a[0])*s,y=(b[1]-a[1])*s,l=hypot(x,y)||1;return [x/l,y/l]};
 // Bevelled LED tile with its own dark frame.
 const tile=(x0,x1,y0,y1,weight=.5,c='eef8ff',glow=true)=>{
   const b=min(.007,(x1-x0)*.16,(y1-y0)*.16),R=(e,d)=>[[x0+e,y0+e],[x1-e,y0+e],[x1-e,y1-e],[x0+e,y1-e]].map(q=>Q(q[0],q[1],d)),A=R(-b*.7,.010),B=R(0,.012),C=R(b,.024),D=[N(0,-1),N(1,0),N(0,1),N(-1,0)];
   m.quad(...A,'151a1f',0,null,Array(4).fill(flat));for(let i=0;i<4;i++){const j=(i+1)%4;m.quad(B[i],B[j],C[j],C[i],'8fb4c9',E,null,Array(4).fill(D[i]))}m.quad(...C,c,E,null,Array(4).fill(flat));
   if(glow)add((x0+x1)/2,(y0+y1)/2,clamp((x1-x0)*.55+(y1-y0)*.2,.05,.15),weight)};
 // Fluted glass or reflector: upright convex ribs.
 const ribs=(x0,x1,y0,y1,c,mat,d=.018,clip=null)=>{const c0=max(3,round((x1-x0)/.017));for(let i=0;i<c0;i++){const a=mix(x0,x1,i/c0),b=mix(x0,x1,(i+1)/c0),h=(a+b)/2,H=q=>clip?clip(q):[y0,y1];
   for(const [p,q,s] of [[a,h,-1],[h,b,1]]){const dp=p===h?d+.007:d,dq=q===h?d+.007:d,v=N(s*.55,0);m.quad(Q(p,H(p)[0],dp),Q(q,H(q)[0],dq),Q(q,H(q)[1],dq),Q(p,H(p)[1],dp),mat===E&&s>0?shade(c):c,mat,null,[v,v,v,v])}}};
 const shade=c=>tone(c,.86);
 const sealed=(x,y,r,weight=1)=>{ring(x,y,r*1.10,.006,r*1.06,.028,'2a323a',0,1);ring(x,y,r*1.06,.028,r*.97,.030,'c9d2d8',10,.4);ring(x,y,r*.97,.030,r*.93,.014,'6c7a85',10,-1);
   const w=q=>{const h=sqrt(max(0,(r*.94)**2-(q-x)**2));return [y-h,y+h]};ribs(x-r*.93,x+r*.93,0,0,'dcecf6',E,.018,w);ring(x,y,r*.30,.027,0,.031,'ffffff',E,.3);add(x,y,clamp(r*1.1,.07,.19),weight)};
 const pair=(r,fn)=>{const c=clamp(X-r*1.2,r*1.15,X*.56);fn(-c,0,r);fn(c,0,r)},R=min(Y*1.02,X*.43);
 // Stepped metal reflector over the whole tray behind single light elements.
 const span=q=>{let lo=9,hi=-9;for(let i=0;i<n;i++){const a=O[i],b=O[(i+1)%n];if((a[0]-q)*(b[0]-q)<=0&&a[0]!==b[0]){const y=mix(a[1],b[1],(q-a[0])/(b[0]-a[0]));lo=min(lo,y);hi=max(hi,y)}}return [lo+.019*k,hi-.019*k]};
 if([0,4,6,7,10,11,12,13].includes(mode)){const rows=max(4,round(Y*2/.016)),cols=8,ex=su/2-.022*k,metal=['76838d','323b43','7d6e50','5d7488','6c6180'][tint]||'76838d';
   for(let i=0;i<cols;i++){const a=mix(-ex,ex,i/cols),b=mix(-ex,ex,(i+1)/cols),A=span(a),B=span(b);for(let j=0;j<rows;j++){const v=N(0,j%2?.55:-.45),da=j%2?.007:.012,db=j%2?.012:.007;m.quad(Q(a,mix(...A,j/rows),da),Q(b,mix(...B,j/rows),da),Q(b,mix(...B,(j+1)/rows),db),Q(a,mix(...A,(j+1)/rows),db),j%2?metal:tone(metal,.62),0,null,[v,v,v,v])}}}
 switch(mode){
   case 0:{const r=min(Y*.66,X*.30),y=-Y+r*1.24;guide([[-X,Y*.62],[X*.86,Y*.74],[X,Y*.40],[X*.98,-Y*.10]],.017*k,.55);projector(X*.42,y,r);projector(X*.42-r*2.6,y,r*.86,.8);ribs(-X,X*.42-r*3.9,-Y*.80,Y*.18,'93a8b5',56);break}
   case 1:for(let i=0;i<4;i++){const w=X*2/4;tile(-X+i*w+w*.09,-X+(i+1)*w-w*.09,-Y*.80,Y*.80,.75)}break;
   case 2:ribs(-X,X,-Y*.86,Y*.86,'ffe3a0',E,.014);for(const x of [-X*.5,X*.5]){ring(x,0,Y*.42,.026,0,.032,'fff6da',E,.4);add(x,0,.13,1)}guide([[0,-Y*.9],[0,Y*.9]],.010,0,false,Array(5).fill('4a4030'));break;
   case 3:for(let i=0;i<3;i++){const y=(i-1)*Y*.62;guide([[-X,y-Y*.10],[X*.80,y],[X,y+Y*.10]],min(.024,Y*.36),.5)}break;
   case 4:{const r=min(R,.105);pair(r,(x,y)=>projector(x,y,r*.86));guide([[-X*.05,-Y*.98],[X*.05,-Y*.98]],.006,0,false);break}
   case 5:for(let row=0;row<3;row++)for(let i=0;i<7;i++){const w=X*2/7,h=Y*1.80/3;tile(-X+i*w+w*.10,-X+(i+1)*w-w*.10,-Y*.90+row*h+h*.10,-Y*.90+(row+1)*h-h*.10,.4,'eef8ff',row===1)}break;
   case 6:{const r=min(Y*.70,X*.32);guide([[-X,Y*.78],[X*.90,Y*.78],[X*.94,-Y*.82]],.022*k,.8);projector(X*.28,-Y+r*1.22,r);projector(X*.28-r*2.55,-Y+r*1.22,r*.80,.6);break}
   case 7:{const r=min(R,.105)*.96;pair(r,(x,y)=>{halo(x,y,r*.95,.013*k);projector(x,y,r*.56)});break}
   case 8:for(let i=0;i<3;i++){const w=X*2/3,a=-X+i*w+w*.04,b=-X+(i+1)*w-w*.04;tile(a,b,-Y*.90,Y*.90,0,'33404b',false);ribs(a+.004,b-.004,-Y*.18,Y*.84,'e6f3fb',E,.024);ribs(a+.004,b-.004,-Y*.84,-Y*.30,'b9c7d0',56,.024);add((a+b)/2,Y*.30,.10,.8)}break;
   case 9:guide([[-su/2+.012,0],[0,0],[X,0]],min(.026,Y*1.5),1);break;
   case 10:{const r=min(Y*.84,X*.27);for(const x of [-1,0,1])projector(x*min(X-r*1.2,r*2.7),0,r)}break;
   case 11:for(const x of [-X*.50,X*.36])guide([[x-X*.42,-Y*.82],[x,Y*.72],[x+X*.32,Y*.72]],.026*k,.9);break;
   case 12:{const r=min(Y*.62,X*.27);guide([[-X,Y*.80],[X,Y*.80]],.020*k,.6);for(const x of [-1,0,1]){const c=x*min(X-r*1.15,r*2.5);halo(c,-Y+r*1.15,r,.010*k);projector(c,-Y+r*1.15,r*.50,.8)}break}
   case 13:guide([[-X,-Y*.80],[-X*.24,Y*.78],[X*.24,Y*.78],[X,-Y*.80]],.028*k,.8);guide([[-X*.56,-Y*.80],[-X*.10,Y*.18],[X*.10,Y*.18],[X*.56,-Y*.80]],.013*k,.3);break;
   case 16:{
     // Infinity mirror: one real light frame, the reflections come from the shader.
     const loop=O.map((q,i)=>[q[0]-nor[i][0]*.028*k,q[1]-nor[i][1]*.028*k]),inner=O.map((q,i)=>[q[0]-nor[i][0]*.031*k,q[1]-nor[i][1]*.031*k]);const line=loop.reduce((l,q)=>{if(!l.length||dist2D(q,l.at(-1))>.020*k&&dist2D(q,l[0])>.020*k)l.push(q);return l},[]),mid=line[0].map((v,i)=>(v+line.at(-1)[i])/2);guide([mid,...line,mid],.011*k,0);
     const c=[max(...inner.map(q=>q[0]))-.002,max(...inner.map(q=>q[1]))-.002,0],uv=q=>[-side*q[0],q[1]];
     for(let i=0;i<n;i++){const a=inner[i],b=inner[(i+1)%n];m.quad(Q(a[0],a[1],.014),Q(b[0],b[1],.014),Q(0,0,.014),Q(0,0,.014),c,123,[...uv(a),...uv(b),0,0,0,0],Array(4).fill([0,0,-1]))}
     for(const x of [-.62,0,.62])add(x*X,Y*.70,.095,.6);for(const x of [-.4,.4])add(x*X,-Y*.70,.085,.5);break}
   case 14:sealed(0,0,min(X,Y)*1.02);if(X>Y*1.5)for(const s of [-1,1])ribs(s>0?Y*1.22:-X,s>0?X:-Y*1.22,-Y*.70,Y*.70,'9fb1bd',56);break;
   case 15:for(const s of [-1,1]){const x=s*X*.52,w=X*.45;tile(x-w,x+w,-Y*.88,Y*.88,0,'2b343c',false);ribs(x-w+.004,x+w-.004,-Y*.80,Y*.80,'e4f1fa',E,.024);ring(x,0,Y*.30,.033,0,.037,'ffffff',E,.3);add(x,0,.13,1)}break;
   default:tile(-X,X,-Y*.85,Y*.85,0,'2b2620',false);ribs(-X,X,-Y*.80,Y*.80,'c98a3c',56,.024)
 }
 // Small amber side marker at the outer edge, unlit.
 if(mode<14&&mode!==9&&sv>.10)ribs(X*.72,X*.95,-sv/2+.019*k,-sv/2+.027*k,'c08a45',56,.010);
 return out
}
const dist2D=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
// Each optical element produces its own local-space emitter, so the bloom
// and damage transforms use the very same positions as the visible lenses.
function lampPattern(m,P,side,mode,front,poly=lampOct,tint=0,scale=1){
 if(front)return headOptic(m,P,side,mode,poly,tint,scale);
 const d=1,mat=11,col='ff3048',out=[];
 if(mode===18)poly=lampSlant;
 lampBezel(m,P,side,poly,'301c25','572230',d);
 const quad=(x0,x1,y0,y1,c=col,material=mat,depth=.035)=>{
   const q=[P(x0,y0,depth),P(x1,y0,depth),P(x1,y1,depth),P(x0,y1,depth)];
   m.quad(...q,c,material,null,Array(4).fill([0,0,d]))
 };
 const add=(u,v,size,weight=1)=>out.push({p:P(u,v,.054),size,weight});
 const bar=(lo,hi,b,t,c=col,weight=1)=>{const mid=(lo+hi)/2;quad(lo,mid,b,t,c);quad(mid,hi,b,t,c);add(mid,(b+t)/2,clamp((hi-lo)*.24+(t-b)*.085,.055,.23),weight)};
 const disc=(u,v,rx,ry,ring=false)=>{
   for(let i=0;i<20;i++){
     const a=i*TAU/20,b=(i+1)*TAU/20,q=(a,k)=>P(u+rx*cos(a)*k,v+ry*sin(a)*k,.038);
     if(ring)m.quad(q(a,1),q(b,1),q(b,.64),q(a,.64),col,mat,null,Array(4).fill([0,0,d]));
     else m.tri(P(u,v,.038),q(a,1),q(b,1),col,mat,Array(3).fill([0,0,d]))
   }
   add(u,v,clamp(rx*.6,.07,.19),1)
 };
 const line=(u,v,x,y,w=.060)=>{const dx=x-u,dy=y-v,L=hypot(dx,dy),a=-dy/L*w*.5,b=dx/L*w*.5;
   m.quad(P(u+a,v+b,.037),P(x+a,y+b,.037),P(x-a,y-b,.037),P(u-a,v-b,.037),col,mat,null,Array(4).fill([0,0,d]));
   add((u+x)/2,(v+y)/2,.105,.7)
 };
 switch(mode){
   case 0: bar(-.42,.42,.10,.32);bar(-.35,.13,-.24,-.10);disc(.27,-.07,.10,.19);break;
   case 1: for(let i=0;i<4;i++)bar(-.43+i*.22,-.25+i*.22,-.25,.26);break;
   case 2: bar(-.43,.43,-.39,-.27);bar(-.43,.43,.27,.39);bar(-.43,-.33,-.27,.27);bar(.33,.43,-.27,.27);break;
   case 3: for(let i=0;i<3;i++)bar(-.42,.42,-.34+i*.28,-.20+i*.28);break;
   case 4: for(const u of [-.22,.22])disc(u,0,.18,.34,true);break;
   case 5: for(let row=0;row<2;row++)for(let i=0;i<5;i++)bar(-.41+i*.17,-.29+i*.17,-.28+row*.32,-.07+row*.32,col,.4);break;
   case 6: bar(-.42,.42,.19,.35);bar(.30,.42,-.33,.19);break;
   case 7: bar(-.42,.42,-.13,.14,'de2c46');break;
   case 8: // Retro rectangular segmented optics with separate reflector cells
     for(let i=0;i<3;i++){bar(-.43+i*.29,-.17+i*.29,-.03,.31);quad(-.43+i*.29,-.17+i*.29,-.32,-.13,'a43a43',56)}
     break;
   case 9: bar(-.49,.49,-.105,.105);break;
   case 10: for(const u of [-.275,0,.275])disc(u,0,.105,.32);break;
   case 11: for(const u of [-.23,.23]){line(u-.16,-.27,u+.09,.30,.13);line(u+.09,.30,u+.16,.30,.13)}break;
   case 12: bar(-.43,.43,.22,.35);for(const u of [-.27,0,.27])disc(u,-.12,.10,.17,true);break;
   case 13: line(-.43,-.29,-.09,.29,.16);line(-.09,.29,.09,.29,.16);line(.09,.29,.43,-.29,.16);break;
   case 14: disc(0,0,.38,.39);bar(-.38,.38,-.40,-.31);break;
   case 15: for(const u of [-.23,.23]){bar(u-.18,u+.18,-.32,.32);quad(u-.12,u+.12,-.24,.24,'c85960',56,.042)}break;
   case 16:{
     // Block lamp: two courses of moulded lenses, laid like bricks.
     const lens=(u0,u1,v0,v1,c,lit)=>{const e=.10*(v1-v0),g=.016,A=[[u0+g,v0+g],[u1-g,v0+g],[u1-g,v1-g],[u0+g,v1-g]],B=[[u0+g+e*.4,v0+g+e],[u1-g-e*.4,v0+g+e],[u1-g-e*.4,v1-g-e],[u0+g+e*.4,v1-g-e]],n=[[0,-1],[side,0],[0,1],[-side,0]],dim=tone(c,.62),k=lit?mat:56;
       for(let i=0;i<4;i++){const j=(i+1)%4;m.quad(P(...A[i],.026),P(...A[j],.026),P(...B[j],.044),P(...B[i],.044),dim,k,null,Array(4).fill(norm([n[i][0],n[i][1],.8])))}
       const ribs=max(3,round((u1-u0)/.045));for(let i=0;i<ribs;i++){const a=mix(B[0][0],B[1][0],i/ribs),b=mix(B[0][0],B[1][0],(i+1)/ribs),h=(a+b)/2;for(const [p,q,dp,dq,s] of [[a,h,.044,.048,-1],[h,b,.048,.044,1]])m.quad(P(p,B[0][1],dp),P(q,B[0][1],dq),P(q,B[2][1],dq),P(p,B[2][1],dp),s>0?tone(c,.88):c,k,null,Array(4).fill(norm([side*s*.45,0,1])))}
       if(lit)add((u0+u1)/2,(v0+v1)/2,clamp((u1-u0)*.32,.06,.12),.6)};
     lens(-.43,-.15,.02,.38,col,true);lens(-.15,.15,.02,.38,col,true);lens(.15,.43,.02,.38,col,true);
     lens(-.43,-.29,-.38,.02,'c9d0d2',false);lens(-.29,.01,-.38,.02,col,true);lens(.01,.27,-.38,.02,col,true);lens(.27,.43,-.38,.02,'c9782a',false);break}
   case 18:{
     // Slanted grid: upright at the inner end, leaning further with every column.
     const cols=7,rows=3,U=(i,v)=>mix(-.42,mix(.395,.20,(v+.38)/.76),i/cols),V=j=>-.38+j*.76/rows;
     for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
       const g=.010,b=V(j)+.022,t=V(j+1)-.022,q=[[U(i,b)+g,b],[U(i+1,b)-g,b],[U(i+1,t)-g,t],[U(i,t)+g,t]],u=(q[0][0]+q[1][0]+q[2][0]+q[3][0])/4,v=(b+t)/2,r0=rgb('ff2f3c'),r1=rgb('ff3fa6'),c=r0.map((x,k)=>mix(x,r1[k],i/(cols-1)));
       for(let k=0;k<4;k++){const a=q[k],z=q[(k+1)%4],s=[[0,-1],[side,0],[0,1],[-side,0]][k];m.tri(P(...a,.026),P(...z,.026),P(u,v,.046),tone(c,[.70,.86,1.08,.92][k]),mat,Array(3).fill(norm([s[0]*.6,s[1]*.6,1])))}
     }
     for(const v of [-.25,.25])for(const i of [1.2,3.5,5.8])add(U(i,v),v,.09,.55);break}
   case 17:{
     const span=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),su=span(P(-.5,0),P(.5,0)),sv=span(P(0,-.5),P(0,.5)),S=o=>lampOct.map(([u,v])=>[u*(.88-2*o/su),v*(.80-2*o/sv)]),A=S(0),B=S(.011),C=S(.014),flat=Array(4).fill([0,0,1]);
     const c=[max(...C.map(q=>q[0]))*su-.002,max(...C.map(q=>q[1]))*sv-.002,1],uv=q=>[side*q[0]*su,q[1]*sv];
     for(let i=0;i<8;i++){const j=(i+1)%8;m.quad(P(...A[i],.036),P(...A[j],.036),P(...B[j],.036),P(...B[i],.036),'ff4358',mat,null,flat);m.quad(P(...C[i],.028),P(...C[j],.028),P(0,0,.028),P(0,0,.028),c,123,[...uv(C[i]),...uv(C[j]),0,0,0,0],flat)}
     for(const u of [-.28,0,.28])add(u,.32,.10,.6);for(const u of [-.18,.18])add(u,-.32,.09,.5);break}
 }
 // Integrated amber reflector is deliberately not an always-on red/white source.
 if(mode!==9&&mode<16)quad(.34,.43,-.41,-.34,'a74c22',56,.024);
 return out
}
function attachEmitters(m,front,side,items,scale=1,adjust=null){
 const list=front?(m.frontEmitters??=[]):(m.rearEmitters??=[]);
 for(const e of items){const q=adjust?adjust(e.p):e.p;list.push({...e,p:[q[0]*scale,q[1],q[2]],side})}
}
function lampGroups(items,fallback){
 return [-1,1].map((side,i)=>{
   const group=(items||[]).filter(e=>e.side===side),weight=group.reduce((n,e)=>n+e.weight,0);
   return weight?Array.from({length:3},(_,k)=>group.reduce((n,e)=>n+e.p[k]*e.weight,0)/weight):fallback[i]
 })
}
function frontOpticMode(id,t){
 if(t.headlight)return t.headlight;
 if(t.lampHousing===1)return 4;if(t.lampHousing===2)return 5;if(t.lampHousing===3)return 6;
 return bodyDesign(id)?.fl??([4,0,0,8,4,8,0,4,6,4,8,8,8,8][id]||0)
}
function rearOpticMode(id,t){return t.taillight||bodyDesign(id)?.rl||[4,3,9,8,7,8,6,4,2,12,8,3,8,8][id]||1}
// Round driving lamp: turned bowl, chrome ring, stepped reflector, lit bulb
// glass and a stone guard. scale undoes the later body width scaling.
function roundSpot(m,x,y,z,r,scale,side,n=20){
 const ring=(k,rad,d)=>{const a=k*TAU/n;return [x+cos(a)*rad/scale,y+sin(a)*rad,z+d]};
 const band=(r0,d0,r1,d1,col,mat,forward=0)=>{for(let k=0;k<n;k++){
   const nn=q=>{const a=q*TAU/n;return norm([cos(a)*(1-abs(forward)),sin(a)*(1-abs(forward)),forward||(d1-d0>0?.35:-.35)])};
   m.quad(ring(k,r0,d0),ring(k+1,r0,d0),ring(k+1,r1,d1),ring(k,r1,d1),col,mat,null,[nn(k),nn(k+1),nn(k+1),nn(k)])}};
 band(r*.34,.105,r*.74,.080,'23292f',0,.6);band(r*.74,.080,r*.98,.030,'262c33',0);band(r*.98,.030,r*1.03,.004,'2c333a',0);
 for(let k=0;k<n;k++)m.tri(ring(k,r*.34,.105),ring(k+1,r*.34,.105),[x,y,z+.110],'23292f',0,Array(3).fill([0,0,1]));
 band(r*1.03,.004,r*1.02,-.010,'c3cbd1',10);band(r*1.02,-.010,r*.90,-.012,'d3dade',10,-1);
 band(r*.90,-.012,r*.86,.012,'59636c',10);band(r*.86,.012,r*.60,.020,'b9c6cf',56,-1);
 for(let k=0;k<n;k++)m.tri(ring(k,r*.60,.006),ring(k+1,r*.60,.006),[x,y,z-.004],'e9f6ff',12,Array(3).fill([0,0,-1]));
 for(const d of [-.34,.34])m.box(x,y+d*r-.004,z-.013,r*1.72/scale,.008,.006,'2a3138',0);
 (m.frontEmitters??=[]).push({p:[x*scale,y,z-.022],size:.115,weight:.45,side})
}
// Compact LED element: rounded housing, cooling fins and separate lit cells.
function ledModule(m,x,y,z,w,h,cols,rows,scale,side,bow=0,glow=1){
 const F=(u,v,d)=>[x+u*w,y+v*h,z+bow*u*u+d],face=Array(4).fill([0,0,-1]),n=max(1,bow?10:1);
 for(let k=0;k<n;k++){
   const a=k/n-.5,b=(k+1)/n-.5;
   m.quad(F(a,-.5,0),F(b,-.5,0),F(b,.5,0),F(a,.5,0),'1b2026',0,null,face);
   for(const v of [-.5,.5]){m.quad(F(a,v,0),F(b,v,0),F(b,v*.86,.075),F(a,v*.86,.075),'2b3239',0,null,Array(4).fill([0,sign(v),0]));m.quad(F(a,v,-.007),F(b,v,-.007),F(b,v*.86,-.007),F(a,v*.86,-.007),'8d979f',10,null,face);m.quad(F(a,v,-.007),F(b,v,-.007),F(b,v,.004),F(a,v,.004),'8d979f',10,null,Array(4).fill([0,sign(v),0]))}
   m.quad(F(a,-.43,.075),F(b,-.43,.075),F(b,.43,.075),F(a,.43,.075),'20262c',0,null,Array(4).fill([0,0,1]))
 }
 for(const u of [-.5,.5]){m.quad(F(u,-.5,0),F(u,.5,0),F(u,.43,.075),F(u,-.43,.075),'2b3239',0,null,Array(4).fill([sign(u),0,0]));m.quad(F(u,-.5,-.007),F(u,.5,-.007),F(u*(1-.03/w),.5,-.007),F(u*(1-.03/w),-.5,-.007),'8d979f',10,null,face)}
 const fins=clamp(round(w/.045),3,22);for(let k=0;k<fins;k++){const u=(k+.5)/fins-.5,q=F(u,0,.082);m.box(q[0],q[1]-h*.36,q[2],.010,h*.72,.022,'353d45',0)}
 for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
   const u=((i+.5)/cols-.5)*.93,v=((j+.5)/rows-.5)*.80,du=.93/cols*.42,dv=.80/rows*.42;
   m.quad(F(u-du,v-dv,-.003),F(u+du,v-dv,-.003),F(u+du,v+dv,-.003),F(u-du,v+dv,-.003),'a9b8c2',56,null,face);
   m.quad(F(u-du*.66,v-dv*.66,-.006),F(u+du*.66,v-dv*.66,-.006),F(u+du*.66,v+dv*.66,-.006),F(u-du*.66,v+dv*.66,-.006),'e9f6ff',12,null,face)
 }
 for(let k=0;k<glow;k++){const u=((k+.5)/glow-.5)*.88,q=F(u,0,-.02);(m.frontEmitters??=[]).push({p:[q[0]*scale,q[1],q[2]],size:.10,weight:.40,side:side||(q[0]<0?-1:1)})}
}
function accessoryLamps(m,t,nose,roof,w,scale,roofZ=-.18){
 const start=m.data.length;
 if(t.rallyLights){
   // Lamps sit above the number plate on a tube with two stays to the nose.
   const n=[0,2,4,6][t.rallyLights],r=n===2?.105:n===4?.092:.078,step=min(n===2?.46:r*2.28/scale,w*1.62/n),y=.500+r,z=nose-.165,barY=y-r-.012,half=(n-1)*step/2+r*.9/scale;
   m.tube([-half,barY,z+.045],[half,barY,z+.045],.014,.014,'2a3037',0,8);
   for(const side of [-1,1]){
     const x=side*max(.24,half*.62);m.tube([x,barY,z+.045],[x*.96,barY-.012,nose+.05],.012,.012,'2a3037',0,7);
     m.tube([x,y+r*.55,z+.075],[x*.96,y+r*.35,nose+.05],.009,.009,'2a3037',0,6)
   }
   for(let i=0;i<n;i++){
     const x=(i-(n-1)/2)*step;
     m.box(x,barY,z+.045,.030,r*.42,.030,'323940',0);roundSpot(m,x,y,z,r,scale,x<0?-1:1)
   }
 }
 if(t.roofLights){
   const wid=w*.60,z=roofZ,y=roof+.045;
   for(const side of [-1,1]){m.box(side*wid*.90,roof-.055,z,.055,.10,.10,'272d34',0);m.box(side*wid*.90,roof+.030,z,.075,.014,.13,'3a424a',0)}
   if(t.roofLights===2){
     // Two stacked, slightly bowed LED bars.
     for(const k of [0,1])ledModule(m,0,y+.045+k*.082,z-.045+k*.018,wid*2.02,.066,18,1,scale,0,.10,6);
     for(const side of [-1,1])m.box(side*wid*.90,roof+.035,z+.010,.028,.155,.045,'323940',0)
   }else{
     m.tube([-wid,y,z],[wid,y,z],.017,.017,'2a3037',0,8);
     if(t.roofLights===1)for(let i=0;i<4;i++){const x=(i-1.5)*wid*.56;m.box(x,y,z,.030,.045,.030,'323940',0);roundSpot(m,x,y+.105,z-.055,.086,scale,x<0?-1:1)}
     else for(let i=0;i<6;i++){const x=(i-2.5)*wid*.375;m.box(x,y,z,.028,.030,.030,'323940',0);ledModule(m,x,y+.068,z-.055,.112/scale,.094,2,2,scale,x<0?-1:1)}
   }
 }
 markVehiclePart(m,'auxLights',start)
}
// Pop-up headlamp. The painted shell is hinged at the back, its lower edge
// follows the bonnet, and the lamp is set into the dark front opening.
// top(x,z) is the bonnet height. Closed lamps are a flush panel with a gap.
function popupLamp(m,side,x,z0,length,mode,open,top,tint,scale,size=1,wide=9){
 const W=min(wide,(mode===15?.35:mode===14?.27:.225)*size/scale)*.5,H=(mode===15?.135:mode===14?.155:.17)*size;
 if(!open){
   const P=(a,b,k=1,lift=.004)=>{const X=x+(a-.5)*2*W*k,Z=z0+length/2+(b-.5)*length*k;return [X,top(X,Z)+lift,Z]};
   skinGrid(m,(a,b)=>P(a,b,1.05,.0035),8,6,'20262c',0,()=>[0,1,0]);
   skinGrid(m,(a,b)=>P(a,b,1,.0065),8,6,'ffffff',8,()=>[0,1,0]);return null
 }
 // Front outline: flat foot, rounded shoulders.
 const n=20,outline=a=>{const q=a*2-1,e=abs(q)<.42?0:(abs(q)-.42)/.58,c=.30;
   if(!e)return [q/.42*(1-c),1];const f=min(1,e/.45),g=clamp((e-.45)/.55);
   return [sign(q)*(1-c+c*sin(f*PI/2)),g?mix(1-c*1.05,0,g):1-c*1.05*(1-cos(f*PI/2))]};
 const lean=.10,shell=(a,s)=>{
   const [u,v]=outline(a),X=x+u*W*(1-.10*s*s),Z=z0+length*s+lean*H*v*(1-s),h=H*(1-s)**.72*(1-.10*s)+.006;
   return [X,mix(top(X,Z)-.020,top(X,Z)+h,v),Z]
 };
 skinGrid(m,shell,n,9,'ffffff',8,q=>[(q[0]-x)*2,.12,-.02]);
 // Dark lip and recessed front plate.
 const front=(a,k,d)=>{const q=shell(a,0),cy=top(x,z0)+H*.47;return [mix(x,q[0],k),mix(cy,q[1],k),q[2]+d]};
 const N=Array(4).fill([0,0,-1]);
 for(let i=0;i<n;i++){const a=i/n,b=(i+1)/n;
   m.quad(front(a,1,0),front(b,1,0),front(b,.93,-.003),front(a,.93,-.003),'ffffff',8,null,N);
   m.quad(front(a,.93,-.003),front(b,.93,-.003),front(b,.90,.022),front(a,.90,.022),'15191e',0);
   m.tri(front(a,.90,.022),front(b,.90,.022),[x,top(x,z0)+H*.47,z0+.024],'1a1f25',0,N.slice(1))
 }
 // Gap around the lid in the bonnet.
 for(const s of [-1,1])for(let k=0;k<6;k++){const a=k/6,b=(k+1)/6,Q=c=>{const X=x+s*W*(1.05-.10*c*c),Z=z0+length*c;return [X,top(X,Z)+.003,Z]};m.tube(Q(a),Q(b),.004,.004,'20262c',0,4,false)}
 // Lens area keeps true proportions; single lamps are round.
 const lh=H*.74,lw=mode===16?lh/scale:mode===14?W*1.66:W*1.72,cy=top(x,z0)+H*.50;
 const poly=mode===16?Array.from({length:18},(_,i)=>[.5*cos(i*TAU/18),.5*sin(i*TAU/18)]):lampOct;
 return lampPattern(m,(u,v,d=0)=>[x+side*u*lw,cy+v*lh,z0+.012+lean*H*(v*.74+.5)-d*.55],side,mode,true,poly,tint,scale)
}
// Shared by rotor and caliper: brake upgrades use a larger disc.
const rotorRadius=(rimRadius,level=0)=>min(rimRadius-.049,[.180,.192,.204][level]||.180);
// Ventilated two-plate rotor with vanes, bell and friction surface (material
// 65 draws the drilling and slots; uv holds ring position and pattern).
function brakeRotor(m,side,rim,level,hubX){
 const R=rotorRadius(rim,level),inner=R*.545,n=48,x=side,x0=.032,x1=.058,hat=min(.092,hubX-.014),N=s=>Array(4).fill([s,0,0]);
 const P=(d,r,a)=>[x*d,r*cos(a),r*sin(a)];
 for(let i=0;i<n;i++){
   const a=i*TAU/n,b=(i+1)*TAU/n,rn=q=>[0,cos(q),sin(q)],edge=[rn(a),rn(b),rn(b),rn(a)],uv=[0,level,0,level,1,level,1,level];
   for(const [d,s] of [[x1,x],[x0,-x]])m.quad(P(d,inner,a),P(d,inner,b),P(d,R,b),P(d,R,a),'858b91',65,uv,N(s));
   // Outer rims of both plates; the dark slot between them shows the vanes.
   m.quad(P(x1,R,a),P(x1,R,b),P(x1-.009,R,b),P(x1-.009,R,a),'6d747a',10,null,edge);
   m.quad(P(x0,R,a),P(x0,R,b),P(x0+.009,R,b),P(x0+.009,R,a),'6d747a',10,null,edge);
   m.quad(P(x0+.009,R-.012,a),P(x0+.009,R-.012,b),P(x1-.009,R-.012,b),P(x1-.009,R-.012,a),'15181c',0,null,edge);
   if(i%2===0)m.quad(P(x0+.009,R-.012,a),P(x0+.009,R-.001,a),P(x1-.009,R-.001,a),P(x1-.009,R-.012,a),'555c62',0)
 }
 // Bell: aluminium as standard, anodised two-piece bell for racing brakes.
 const bell=level===2?'b98a3c':level===1?'3a4148':'9299a0';
 m.tube([x*(x1-.002),0,0],[x*hat,0,0],inner+.004,inner*.80,bell,level===1?0:10,28,true);
 if(level)for(let i=0;i<10;i++){const a=i*TAU/10,r=inner-.001;m.tube(P(x1-.001,r,a),P(x1+.006,r,a),.0062,.0055,'c8ced3',10,6,true)}
}
// Fixed caliper: one shaped body around the rotor with pistons, bridge bolts,
// pads, a cooling window and a hose. It does not turn with the wheel.
function brakeCaliper(side,rim,level,color,angle){
 const m=new Mesh(),R=rotorRadius(rim,level),half=[.36,.45,.56][level]||.36,n=10,x=side;
 const section=u=>{const e=abs(u)**4,lo=R-mix(.056,.040,e),hi=R+mix(.018,.006,e),w=mix(.030,.024,e),c=.045;
   return [[c+w*.86,lo],[c+w,lo+.010],[c+w,hi-.013],[c+w*.70,hi],[c-w*.70,hi],[c-w,hi-.013],[c-w,lo+.010],[c-w*.86,lo]]};
 const P=(d,r,u)=>{const a=angle+u*half;return [x*d,r*cos(a),r*sin(a)]},S=(u,k)=>P(...section(u)[k%8],u);
 for(let i=0;i<n;i++)for(let k=0;k<8;k++){
   const a=i/n*2-1,b=(i+1)/n*2-1,q=[S(a,k),S(b,k),S(b,k+1),S(a,k+1)],mid=[0,1,2].map(j=>(q[0][j]+q[2][j])/2),am=angle+(a+b)/2*half,core=[x*.045,(R-.02)*cos(am),(R-.02)*sin(am)];
   let v=norm(cross(vsub(q[1],q[0]),vsub(q[3],q[0])));if(v[0]*(mid[0]-core[0])+v[1]*(mid[1]-core[1])+v[2]*(mid[2]-core[2])<0)v=v.map(c=>-c);
   m.quad(...q,color,0,null,Array(4).fill(v))
 }
 for(const u of [-1,1]){const a=angle+u*half,o=[0,-sin(a)*u,cos(a)*u];for(let k=1;k<7;k++)m.tri(S(u,0),S(u,k),S(u,k+1),color,0,Array(3).fill(o))}
 // Piston housings on the visible outer face.
 const pistons=[1,2,3][level]||1;
 for(let i=0;i<pistons;i++){
   const u=pistons===1?0:mix(-.60,.60,i/(pistons-1)),r=R-.024,c=P(.073,r,u),d=P(.0795,r,u),size=pistons===1?.0185:.0155;
   m.tube(c,d,size,size*.88,color,0,14,true);m.tube(d,P(.0808,r,u),size*.50,size*.46,tone(color,.62),0,10,true)
 }
 // Light name bar without any brand, bolts, window, pads, hose.
 const bar=(u0,u1,r0,r1,d,col,mat)=>{for(let i=0;i<4;i++){const a=mix(u0,u1,i/4),b=mix(u0,u1,(i+1)/4);m.quad(P(d,r0,a),P(d,r0,b),P(d,r1,b),P(d,r1,a),col,mat,null,Array(4).fill([x,0,0]))}};
 if(level)bar(-.36,.36,R-.003,R+.002,.0757,color==='#e5e6e7'?'2b3138':'eef1f3',0);
 for(const u of [-.86,.86]){m.tube(P(.071,R-.006,u),P(.0785,R-.006,u),.0062,.0055,'cbd1d6',10,6,true);m.tube(P(.020,R+.006,u*.8),P(.070,R+.006,u*.8),.0060,.0060,'aab1b7',10,6,true)}
 for(let i=0;i<4;i++){const a=mix(-.30,.30,i/4),b=mix(-.30,.30,(i+1)/4),r=R+.0188;m.quad(P(.035,r,a),P(.055,r,a),P(.055,r,b),P(.035,r,b),'14171b',0,null,Array(4).fill([0,cos(angle),sin(angle)]))}
 for(const d of [.0275,.0625])for(let i=0;i<4;i++){const a=mix(-.62,.62,i/4),b=mix(-.62,.62,(i+1)/4),g=[P(d-.004,R-.066,a),P(d-.004,R-.066,b),P(d+.004,R-.066,b),P(d+.004,R-.066,a)];
   m.quad(...g,'8d6a48',0);m.quad(P(d+.004,R-.066,a),P(d+.004,R-.066,b),P(d+.004,R-.045,b),P(d+.004,R-.045,a),'2a2e33',0,null,Array(4).fill([x,0,0]))}
 m.tube(P(.018,R-.015,-.5),P(-.045,R-.050,-.7),.0055,.0055,'1b1e22',0,6);m.tube(P(-.045,R-.050,-.7),P(-.10,R-.085,-.4),.0055,.0055,'1b1e22',0,6);
 return m
}
// Printed tyre: rings and curved lettering follow the outer side wall profile.
const tyreSideWall=[[.145,.250],[.150,.289],[.148,.316],[.137,.339],[.116,.352]];
const tyreWallBands=(style,k)=>[[],[[.08,.08+.07*k]],[[.04,.04+.15*k]],[[.04,.04+.30*k]],[[.04,.04+.50*k]],[[0,.98]],[[.06,.06+.08*k],[.06+.16*k,.06+.24*k]],[[.05,.05+.07*k],[.05+.14*k,.05+.21*k],[.05+.28*k,.05+.35*k]],[[.04,.04+.28*k],[.04+.36*k,.04+.43*k]],[[1-.13*k,1]]][style]||[];
function tyreDecor(t){return {wall:t.tyreWall||0,wallColor:validHex(t.customTyreWall)?t.customTyreWall:tyrePalette[t.tyreWallColor]?.color||tyrePalette[0].color,text:tyreLabel(t),textColor:validHex(t.customTyreText)?t.customTyreText:tyrePalette[t.tyreTextColor]?.color||tyrePalette[0].color,width:tuneValue(t,'tyreStripeWidth')/100,size:tuneValue(t,'tyreTextSize')/100}}
// Side wall squeezed between rim edge and tread for any rim size.
const tyreRadius=(q,r,r0)=>q>=.362?q:.362-(.362-q)*(.362-r)/(.362-r0);
const rimScale=(t,axle)=>tuneValue(t,axle+'RimSize')/100;
const rimColorHex=t=>validHex(t?.customRimColor)?t.customRimColor:rimColors[(t?.rimColor||0)-1]?.color||null;
const rimLook=t=>({color:rimColorHex(t),lip:validHex(t?.customRimLip)?t.customRimLip:rimColors[(t?.rimLipColor||0)-1]?.color||null});
function printTyre(m,side,r,d,r0=r){
 if(!d||!d.wall&&!d.text)return;
 const a=r+.007,S=.341-a,R=f=>a+S*f,bands=tyreWallBands(d.wall,d.width).map(q=>[clamp(q[0]),clamp(q[1])]).filter(q=>q[1]-q[0]>.01);
 const tyreSide=tyreSideWall.map(([x,q])=>[x,tyreRadius(q,r,r0)]);
 const X=q=>{for(let i=1;i<tyreSide.length;i++)if(q<=tyreSide[i][1]){const [x0,r0]=tyreSide[i-1],[x1,r1]=tyreSide[i];return mix(x0,x1,(q-r0)/(r1-r0))}return .116};
 const N=(q,t)=>{const g=(X(q+.004)-X(q-.004))/.008;return norm([side,-g*cos(t),-g*sin(t)])},P=(q,t,o)=>[side*(X(q)+o),q*cos(t),q*sin(t)];
 for(const [f0,f1] of bands){
   const cuts=[R(f0),...tyreSide.map(q=>q[1]).filter(q=>q>R(f0)+.002&&q<R(f1)-.002),R(f1)],n=84;
   for(let j=1;j<cuts.length;j++)for(let i=0;i<n;i++){const t=i*TAU/n,u=(i+1)*TAU/n,p=cuts[j-1],q=cuts[j];m.quad(P(p,t,.0030),P(p,u,.0030),P(q,u,.0030),P(q,t,.0030),d.wallColor,0,null,[N(p,t),N(p,u),N(q,u),N(q,t)])}
 }
 if(!d.text)return;
 // Letters use the free part of the wall, or sit on top of a full white wall.
 const outer=d.wall===9,edge=bands.length?outer?bands[0][0]:bands.at(-1)[1]:0;
 let lo=outer||!bands.length?.10:edge+.05,hi=outer?edge-.05:.96,color=d.textColor;
 if(hi-lo<.32){lo=.14;hi=.88;if(d.textColor===d.wallColor)color='17191c'}
 const h=min((hi-lo)*S,min((hi-lo)*S*.90,.048)*d.size),mid=R((lo+hi)/2),count=d.text.length;
 let w=h*.66,step=w*1.36;const room=2.75*mid;if(count*step>room){w*=room/(count*step);step=w*1.36}
 const bold=min(h*.17,w*.26);
 for(const turn of [0,PI])for(let i=0;i<count;i++)for(const line of plateFont[d.text[i]]||[]){
   const x0=(i-(count-1)/2)*step-w/2,pts=line.map(([u,v])=>[x0+u/4*w,(v/6-.5)*(h-bold)]);
   const Q=(x,y)=>{const t=-side*(x/mid+turn);return P(mid+y,t,.0046)};
   // Short pieces, so that every stroke hugs the curved wall.
   for(let j=1;j<pts.length;j++){const A=pts[j-1],B=pts[j],l=hypot(B[0]-A[0],B[1]-A[1])||1,dx=(B[0]-A[0])/l*bold/2,dy=(B[1]-A[1])/l*bold/2,n=max(1,Math.ceil(l/.012)),at=k=>{const e=k===0?-.55:k===n?.55:0;return [mix(A[0],B[0],k/n)+dx*e,mix(A[1],B[1],k/n)+dy*e]};
     for(let k=0;k<n;k++){const p=at(k),q=at(k+1);m.quad(Q(p[0]-dy,p[1]+dx),Q(q[0]-dy,q[1]+dx),Q(q[0]+dy,q[1]-dx),Q(p[0]+dy,p[1]-dx),color,0,null,Array(4).fill(N(mid+p[1],-side*(p[0]/mid+turn))))}
   }
 }
}
function wheelGeometry(which,side,shape={tyreScale:1,wheelScale:1},finish=0){
 const m=new Mesh(),cfg=rimStyles[which]||rimStyles[0],f=rimFinishes[finish]||rimFinishes[0],r0=cfg.r,r=r0*(shape.rim||1),look=shape.look||{},x=side,n=cfg.n;
 const color=look.color||f.color||cfg.color,metal=f.metal===null?(which!==0&&cfg.style!=='steel'&&cfg.style!=='beadlock'):f.metal,mat=f.mat??(metal?10:0),lipColor=look.lip||polished,lipMat=look.lip?124:10;
 const style=cfg.style,dish=style==='dish'||style==='concave',hubX=style==='dish'?.094:style==='concave'?.075:.146;
 const tube=(x1,x2,ra,rb,c,k=0,steps=32,caps=false)=>m.tube([x*x1,0,0],[x*x2,0,0],ra,rb,c,k,steps,caps);
 const pt=(x1,r1,a)=>[x*x1,r1*cos(a),r1*sin(a)];
 radialProfile(m,[[-.140,r0],[-.149,.291],[-.144,.320],[-.134,.339],[-.112,.352],[-.080,.360],[-.042,.362],[.042,.362],[.085,.360],[.116,.352],[.137,.339],[.148,.316],[.150,.289],[.144,r0]].map(([q,v])=>[q,tyreRadius(v,r,r0)]),side,tyreBlack,54,42);
 printTyre(m,side,r,shape.tyre,r0);
 // Rim barrel, polished stepped lip and a recessed brake rotor.
 radialProfile(m,[[.075,r-.019],[.140,r-.006],[.148,r],[.155,r-.001],[.160,r-.007],[.160,r-.014],[.152,r-.021]],side,style==='beadlock'&&!look.lip?color:lipColor,style==='beadlock'&&!look.lip?mat||10:lipMat,44);
 if(dish)tube(hubX,.151,r-.046,r-.014,style==='dish'?'cdd3da':color,10,36);
 // Open barrel with a real depth: the brake sits inside, the dark back plate
 // closes the wheel towards the car.
 radialProfile(m,[[.004,r-.026],[.030,r-.021],[.078,r-.019]],side,'59616a',10,40);
 tube(.002,.005,r-.026,r-.026,'14171b',0,32,true);
 brakeRotor(m,side,r,shape.brakes||0,hubX);
 // Sculpted, tapered radial spokes. The x-depth follows the dish, giving genuine 3D concavity.
 const blade=(a,b,ra,rb,wa,wb,xa,xb)=>{
   const A=pt(xa,ra,a-wa/ra),B=pt(xa,ra,a+wa/ra),C=pt(xb,rb,b+wb/rb),D=pt(xb,rb,b-wb/rb);
   const E=[A[0]-x*.023,A[1],A[2]],F=[B[0]-x*.023,B[1],B[2]],G=[C[0]-x*.023,C[1],C[2]],H=[D[0]-x*.023,D[1],D[2]];
   m.quad(A,D,C,B,color,mat);m.quad(A,E,H,D,tone(color,.65),mat);m.quad(B,C,G,F,tone(color,.72),mat);
   m.quad(A,B,F,E,color,mat);m.quad(D,H,G,C,color,mat)
 };
 const ring=(ra,rb,ax,step,skip)=>{
   for(let i=0;i<step;i++){if(skip&&skip(i))continue;const a=i*TAU/step,b=(i+1)*TAU/step;
     m.quad(pt(ax,ra,a),pt(ax,rb,a),pt(ax,rb,b),pt(ax,ra,b),color,mat)
   }
 };
 if(style==='steel'||style==='aero'){
   const count=style==='aero'?48:60;
   tube(.124,.150,r*(style==='aero'?.72:.53),r*(style==='aero'?.72:.53),color,mat,32,true);
   ring(r*.53,r-.016,.151,count,i=>style==='aero'?i%8===4||i%8===5:i%6===2||i%6===3);
 }else for(let i=0;i<n;i++){
   const a=i*TAU/n,tip=r-.015,b=a+side*(style==='turbine'?.40:style==='concave'?.13:0);
   if(style==='split'){
     blade(a,a,.060,.117,cfg.w*1.12,cfg.w*.85,hubX,.145);
     for(const k of [-1,1])blade(a,a+k*.16,.112,tip,cfg.w*.60,cfg.w*.62,.145,.153)
   }else if(style==='mesh'||style==='wire'){
     for(const k of [-1,1]){
       const off=k*(style==='wire'?.27:.19),start=style==='wire'?.067:.083;
       if(style==='wire')m.tube(pt(hubX,start,a),pt(.153,tip,a+off),cfg.w,cfg.w*.69,color,mat,5,false);
       else{blade(a,a+off*.55,start,r*.68,cfg.w*.67,cfg.w*.63,hubX,.145);blade(a+off*.55,a+off*1.5,r*.66,tip,cfg.w*.68,cfg.w*.66,.145,.153)}
     }
   }else if(style==='turbine'){
     blade(a,a+side*.14,.062,r*.66,cfg.w*.65,cfg.w*1.35,hubX,.146);
     blade(a+side*.14,b,r*.65,tip,cfg.w*1.35,cfg.w*.61,.146,.153)
   }else blade(a,b,.055,tip,cfg.w*(style==='star'?1.13:1),cfg.w*(style==='star'?.66:.78),hubX,dish?.146:.153)
 }
 tube(hubX-.007,hubX+.020,.065,.056,color,mat,20,true);
 if(style==='centerlock'){
   tube(hubX+.017,.191,.046,.039,'aa5c46',10,6,true);
 }else{
   for(let i=0;i<5;i++){const a=i*TAU/5; m.tube(pt(hubX+.022,.039,a),pt(hubX+.031,.039,a),.009,.009,polished,10,6,true)}
   tube(hubX+.019,hubX+.033,.022,.022,style==='steel'?color:'b8bec6',metal?10:0,14,true)
 }
 if(style==='beadlock'||style==='dish'){
   for(let i=0;i<24;i++){const a=i*TAU/24; m.tube(pt(.159,r-.013,a),pt(.165,r-.013,a),.006,.006,polished,10,5,true)}
 }
 m.tube(pt(.151,r-.03,.72),pt(.178,r-.020,.72),.0065,.0055,'34373b',0,7,true);
 scalePart(m,0,shape.tyreScale,shape.wheelScale,shape.wheelScale);return m.build()
}
// Keep CPU anchors in exact agreement with the vertex-shader deformation.
function damageZones(v){
 const d=clamp(v.damage||0),z=[v.frontDamage||0,v.rearDamage||0,v.leftDamage||0,v.rightDamage||0].map(x=>clamp(x));
 return z.some(x=>x>.001)?z:[d,d,d*.30,d*.30]
}
function deformVehiclePoint(point,damage=0,zones=null){
 let [x,y,z]=point;damage=clamp(damage,0,1);
 if(damage<=.001)return [x,y,z];
 const [front,rear,left,right]=zones||[damage,damage,damage*.30,damage*.30];
 const nose=smooth(.75,1.92,-z),tail=smooth(.76,1.95,z),side=smooth(.48,.95,abs(x)),zone=x<0?left:right;
 const dent=side*zone*(.18+.075*sin(z*7.1+y*5.3))*mix(.55,1,1-smooth(.85,1.42,y));
 z+=front*nose*(.44+.12*sin(x*6.3))-rear*tail*(.38+.09*cos(x*5.8));
 y-=(front*nose*.19+rear*tail*.15)*(1-smooth(.38,1.18,y));
 y+=(front*nose+rear*tail*.70)*smooth(.53,.82,y)*(.08+.06*sin(x*8));
 x-=sign(x)*dent;y-=side*zone*.065*(.55+.45*cos(z*5.2));
 return [x,y,z]
}
function lampCentres(m,material,front){
 return [-1,1].map(side=>{
   // Use the true visible light geometry rather than a body-width estimate.
   let sum=[0,0,0],n=0;
   for(let i=0;i<m.data.length;i+=12){
     const [x,y,z]=m.data.slice(i,i+3);
     if(m.data[i+9]!==material||x*side<.18||(front?z>-.95:z<1.22)||y<.47)continue;
     sum[0]+=x;sum[1]+=y;sum[2]+=z;n++
   }
   return n?sum.map(x=>x/n):null
 })
}
function sculptMirror(m,side,x,y,z,retro=false,paint=8,size=1){
 const w=(retro?.245:.285)*size,h=(retro?.123:.137)*size,depth=(retro?.144:.186)*size;
 const contour=retro?[[-.50,-.26],[-.38,-.50],[.28,-.50],[.46,-.32],[.50,.16],[.36,.46],[-.32,.50],[-.50,.29]]:[[-.51,-.23],[-.46,-.40],[-.28,-.49],[.18,-.47],[.40,-.34],[.51,-.12],[.50,.14],[.38,.34],[.19,.48],[-.25,.50],[-.43,.40],[-.51,.20]];
 const P=(i,k,scale=1)=>{let [u,v]=contour[i%contour.length];return [side*(x+u*w*scale),y+v*h*scale,z+k*depth+u*.035*(1-smooth(.28,.445,k))]};
 const face=(a,b,c,d,col,mat)=>m.quad(...(side>0?[a,b,c,d]:[d,c,b,a]),col,mat);
 for(let i=0;i<contour.length;i++){
   const j=(i+1)%contour.length;
   face(P(i,-.68,.56),P(j,-.68,.56),P(j,-.32),P(i,-.32),'e1e6eb',paint);
   face(P(i,-.32),P(j,-.32),P(j,.28),P(i,.28),'eeeeee',paint);
   face(P(i,.28),P(j,.28),P(j,.43,.92),P(i,.43,.92),'242b34',0);
   face(P(i,.43,.92),P(j,.43,.92),P(j,.445,.80),P(i,.445,.80),'292f38',0);
   m.tri(P(i,.445,.80),P(j,.445,.80),[side*x,y,z+depth*.445],'b3c4d3',10,[[0,0,1],[0,0,1],[0,0,1]]);
   m.tri(P(i,-.68,.56),P(j,-.68,.56),[side*x,y,z-depth*.68],'e1e6eb',paint,[[0,0,-1],[0,0,-1],[0,0,-1]])
 }
}
// Aerodynamic wing: convex airfoil, tapered ends and purposeful camber.
// ---------- Front lips. body(u) runs around the bumper from wheel arch to wheel
// arch: u in -1..1, corners at |u|=c.turn. Everything is offset from that line, so
// lip, splitter plate and fins stay in contact with the bodywork.
function buildFrontLip(m,style,c){
 if(!style)return;
 const L=c.length,mat=c.mat,Y=c.low||0,out=u=>{const a=c.body(max(-1,u-.05)),b=c.body(min(1,u+.05)),dx=b[0]-a[0],dz=b[2]-a[2],l=hypot(dx,dz)||1;return [dz/l,0,-dx/l]};
 const at=(u,o,y)=>{const p=c.body(u),n=out(u);return [p[0]+n[0]*o,y,p[2]+n[2]*o]};
 const N=44;
 const end=u=>1-smooth(.80,1,abs(u)),chin=u=>smooth(.30,.68,abs(u))*end(u);
 const strip=(P,n,col,k,dir)=>skinGrid(m,(a,v)=>P(a*2-1,v),N,n,col,k,dir);
 const race=style===2;
 // Section of the painted lip: rises from the bumper skin, rolls outwards and
 // drops to a thin edge.
 const S=race?[[-.012,.232],[.012,.222],[.026,.196],[.032,.160],[.034,.112]]:[[-.012,.236],[.014,.226],[.034,.198],[.050,.162],[.072,.132],[.084,.118]];
 const section=(u,v)=>{const f=v*(S.length-1),i=min(S.length-2,floor(f)),q=f-i,G=k=>S[clamp(k,0,S.length-1)],e=.30+.70*end(u);
   const [o,y]=[0,1].map(k=>.5*(2*G(i)[k]+(G(i+1)[k]-G(i-1)[k])*q+(2*G(i-1)[k]-5*G(i)[k]+4*G(i+1)[k]-G(i+2)[k])*q*q+(3*G(i)[k]-G(i-1)[k]-3*G(i+1)[k]+G(i+2)[k])*q**3));
   return at(u,o>0?o*e*(race?1:mix(1,L,v)):o,y+Y-chin(u)*.010*v)};
 const low=u=>section(u,1),dirs=p=>[p[0]*.6,.3,-1];
 strip(section,10,'ffffff',mat,dirs);
 if(!race){
   // Dark edge strip and closed underside.
   strip((u,v)=>{const p=low(u);return [p[0],p[1]-.016*v,p[2]]},1,'252b32',0,dirs);
   strip((u,v)=>{const p=low(u),q=at(u,-.09,p[1]-.016);return [mix(p[0],q[0],v),p[1]-.016,mix(p[2],q[2],v)]},1,'1c2127',0,()=>[0,-1,0]);
 }else{
   // Carbon plate with rounded nose, wider at the corners.
   const y=.098+Y,reach=u=>(.105+.030*smooth(.35,.72,abs(u)))*mix(L,1+(L-1)*.35,smooth(.45,.75,abs(u)))*(.22+.78*(1-smooth(.80,1,abs(u))**2)),edge=[[-.16,.007],[-.02,.007],[.6,.007],[.94,.007],[1,.0045],[1,-.0045],[.94,-.007],[-.16,-.007]];
   strip((u,v)=>{const f=v*(edge.length-1),i=min(edge.length-2,floor(f)),q=f-i,a=edge[i],b=edge[i+1],o=mix(a[0],b[0],q);return at(u,o<0?o:o*reach(u),y+mix(a[1],b[1],q))},14,'d2d6da',25,p=>[0,p[1]-y,-.02]);
   for(const s of [-1,1]){
     // Support rods between plate and bumper.
     const u=s*c.rod,a=at(u,reach(u)*.80,y+.006),b=at(u,c.rodOut,.300+Y);
     m.tube(a,b,.0075,.0075,'c4ccd2',10,8,true);
     m.ellipsoid(a[0],a[1]+.005,a[2],.014,.008,.014,'3a4149',10,8,4);
     const h=at(u,-.01,.300+Y);m.tube(h,b,.013,.011,'2a3037',0,8,true);
     // Upright fence on the outer end of the plate.
     const F=.90,q=k=>at(s*mix(c.turn*.98,F,k),reach(s*mix(c.turn*.98,F,k))*.90,y),top=k=>.075*sin(PI*min(1,.12+k*.75))**.7;
     for(const side of [0,.008])skinGrid(m,(k,v)=>{const p=q(k);return [p[0]-s*side,p[1]+top(k)*v,p[2]]},8,2,'d2d6da',25,()=>[side?-s:s,0,0]);
     skinGrid(m,(k,v)=>{const p=q(k);return [p[0]-s*.008*v,p[1]+top(k),p[2]]},8,1,'d2d6da',25,()=>[0,1,0]);
     // Two dive planes on the side of the bumper.
     for(let i=0;i<2;i++){
       const ya=.315+i*.085+Y,rise=.055,g=(k,v,d)=>{const w=s*mix(c.turn*.97,.95,k),o=v*.062*L*sin(PI*(.10+.62*k))**.6,yy=ya+rise*k*k,p=c.body(w),n=out(w);return [p[0]+n[0]*(o-.004),yy+v*.012-d,p[2]+n[2]*(o-.004)]};
       for(const d of [0,.007])skinGrid(m,(k,v)=>g(k,v,d),8,2,'ffffff',d?25:mat,()=>[0,d?-1:1,0]);
       skinGrid(m,(k,v)=>g(k,1,.007*v),8,1,'ffffff',mat,()=>[s,0,-.4]);
     }
   }
 }
 // Closed ends in front of the wheels.
 for(const s of [-1,1])skinGrid(m,(a,v)=>{const p=section(s,v),q=at(s,-.03,p[1]);return [mix(p[0],q[0],a),p[1],mix(p[2],q[2],a)]},1,10,'ffffff',mat,()=>[0,0,1])
}
// ---------- Spoilers. Every part takes its position from the body it is mounted
// on: deck(x,z) is the boot height, edge(x) the tail line, roof the upper rim of
// the rear window. Width, height, depth and angle are applied while building,
// so mounts keep touching the car.
function wingFoil(m,o){
 // Closed airfoil with rounded nose, camber and smooth normals.
 const ns=o.ns||18,U=[1,.82,.6,.4,.22,.10,.03,0,.03,.10,.22,.4,.6,.82,1],n=U.length-1,white='ffffff';
 const th=u=>o.thick*2.6*(.2969*sqrt(u)-.126*u-.3516*u*u+.2843*u**3-.1036*u**4),cam=u=>o.camber*(u*u-.55*u)*o.chord;
 const centre=s=>[s*o.w,o.y+(o.line?o.line(s):(o.arch||0)*(1-s*s))],ang=(o.angle||0)*PI/180;
 const P=(s,j)=>{
   const c=centre(s),a=centre(max(-1,s-.01)),b=centre(min(1,s+.01)),l=hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/l,ny=(b[0]-a[0])/l;
   const k=(o.taper==null?1:1-o.taper*s*s)*o.chord,u=U[j],v=cam(u)+(j<7?1:-1)*th(u)*k/o.chord,zc=(u-.32)*k,h=v*cos(ang)+zc*sin(ang);
   return [c[0]+nx*h,c[1]+ny*h,o.z+(o.sweep||0)*s*s+zc*cos(ang)-v*sin(ang)]
 };
 const pts=[];for(let i=0;i<=ns;i++){pts.push([]);const s=i/ns*2-1;for(let j=0;j<=n;j++)pts[i].push(P(s,j))}
 const N=(i,j)=>{const A=pts[min(ns,i+1)][j],B=pts[max(0,i-1)][j],C=pts[i][min(n,j+1)],D=pts[i][max(0,j-1)];let v=norm(cross(vsub(A,B),vsub(C,D)));const core=pts[i][7],mid=pts[i][4].map((x,k)=>(x+pts[i][10][k])/2),d=vsub(pts[i][j],mid);
   if(j===7)return norm(vsub(core,mid));return v[0]*d[0]+v[1]*d[1]*3+v[2]*d[2]*.2<0?v.map(x=>-x):v};
 for(let i=0;i<ns;i++)for(let j=0;j<n;j++)m.quad(pts[i][j],pts[i+1][j],pts[i+1][j+1],pts[i][j+1],white,o.mat,null,[N(i,j),N(i+1,j),N(i+1,j+1),N(i,j+1)]);
 for(const i of [0,ns])for(let j=0;j<7;j++)m.quad(pts[i][j],pts[i][j+1],pts[i][n-j-1],pts[i][n-j],white,o.mat,null,Array(4).fill([i?1:-1,0,0]));
 if(o.gurney)for(let i=0;i<ns;i++){const a=pts[i][0],b=pts[i+1][0],up=p=>[p[0],p[1]+o.gurney,p[2]+.003];m.quad(a,b,up(b),up(a),'262c33',0,null,Array(4).fill([0,0,1]));m.quad([a[0],a[1],a[2]-.004],[b[0],b[1],b[2]-.004],up(b),up(a),'262c33',0,null,Array(4).fill([0,0,-1]))}
 return s=>centre(s)
}
// Flat part cut from sheet: outline in (z,y), extruded in x, optional lean.
function wingPlate(m,x,outline,thick,col,mat,lean=0,trimmed=true){
 const n=outline.length,y0=min(...outline.map(p=>p[1])),X=(p,s)=>x+lean*(p[1]-y0)+s*thick/2,P=(i,s)=>{const p=outline[(i+n)%n];return [X(p,s),p[1],p[0]]};
 const c=[outline.reduce((a,p)=>a+p[0],0)/n,outline.reduce((a,p)=>a+p[1],0)/n];
 for(const s of [-1,1])for(let i=0;i<n;i++)m.tri(P(i,s),P(i+1,s),[X(c,s),c[1],c[0]],col,mat,Array(3).fill([s,0,0]));
 for(let i=0;i<n;i++){const a=P(i,-1),b=P(i+1,-1),dz=b[2]-a[2],dy=b[1]-a[1],l=hypot(dz,dy)||1;let q=[0,-dz/l,dy/l];if(q[1]*((a[1]+b[1])/2-c[1])+q[2]*((a[2]+b[2])/2-c[0])<0)q=q.map(v=>-v);m.quad(a,b,P(i+1,1),P(i,1),trimmed?tone(col,.8):col,mat,null,Array(4).fill(q))}
}
// Rounded outline through the given corners.
function roundedOutline(p,r=.3,k=4){
 const out=[],n=p.length;for(let i=0;i<n;i++){const a=p[(i+n-1)%n],b=p[i],c=p[(i+1)%n],A=[mix(b[0],a[0],r),mix(b[1],a[1],r)],C=[mix(b[0],c[0],r),mix(b[1],c[1],r)];
   for(let j=0;j<=k;j++){const f=j/k;out.push([mix(mix(A[0],b[0],f),mix(b[0],C[0],f),f),mix(mix(A[1],b[1],f),mix(b[1],C[1],f),f)])}}return out
}
function wingEndPlate(m,side,x,y,z,len,up,down,mat,style=0){
 const o=style===1?[[-.50,-.55],[-.42,.70],[.10,1],[.50,1],[.50,-.15],[.30,-1],[-.20,-1]]:style===2?[[-.50,-1],[-.36,.55],[-.05,1],[.50,1],[.50,-1]]:[[-.50,-.40],[-.34,.60],[.02,1],[.50,1],[.46,-.20],[.24,-1],[-.24,-.90]];
 const pts=roundedOutline(o.map(([a,b])=>[z+a*len,y+(b>0?b*up:b*down)]),.22,3);
 wingPlate(m,side*x,pts,.012,'ffffff',mat);
 for(const a of [-.16,.16])m.tube([side*(x+.006),y,z+a*len],[side*(x+.011),y,z+a*len],.008,.007,'c4ccd2',10,8,true);
 if(style)for(let i=0;i<3;i++){const h=y+up*(.30+.20*i);m.box(side*(x+.007),h,z+len*.22,.003,.012,len*.30,'1a1f24',0)}
}
// Foot plate with two bolts lying on the bodywork.
function wingFoot(m,x,z,len,deck,wide=.055){
 const P=(a,b,l)=>{const X=x+a*wide/2,Z=min(z+b*len/2,deck.edge(X)-.008);return [X,deck(X,Z)+l,Z]},up4=Array(4).fill([0,1,0]);
 for(let i=0;i<4;i++){const a=i/2-1,b=a+.5;m.quad(P(-1,a,.010),P(1,a,.010),P(1,b,.010),P(-1,b,.010),'2a3037',0,null,up4);for(const s of [-1,1])m.quad(P(s,a,.010),P(s,b,.010),P(s,b,-.012),P(s,a,-.012),'2a3037',0,null,Array(4).fill([s,0,0]))}
 for(const s of [-1,1])m.quad(P(-1,s,.010),P(1,s,.010),P(1,s,-.012),P(-1,s,-.012),'2a3037',0,null,Array(4).fill([0,0,s]));
 for(const b of [-.72,.72]){const q=P(0,b,.010);m.tube(q,[q[0],q[1]+.007,q[2]],.008,.007,'c4ccd2',10,8,true)}
}
function wingPylon(m,side,x,xt,zb,zt,yt,deck,chord=.16,col='2a3037',mat=0,thick=.016){
 const X=side*x,yb=deck(X,zb),h=yt-yb;wingFoot(m,X,zb,chord*1.25,deck,thick+.040);
 const top=chord*.60,o=roundedOutline([[zb-chord/2,yb-.004],[mix(zb,zt,.55)-chord*.34,yb+h*.55],[zt-top/2,yt],[zt+top/2,yt],[mix(zb,zt,.45)+chord*.36,yb+h*.42],[zb+chord/2,yb-.004]],.16,3);
 wingPlate(m,X,o,thick,col,mat,side*(xt-x)/max(.05,h),false);
 // Lightening hole.
 if(h>.17&&thick<.03){const cz=mix(zb,zt,.42),cy=yb+h*.44,r=min(chord*.17,h*.13),lx=side*(xt-x)/max(.05,h)*(cy-yb);for(const s of [-1,1]){for(let i=0;i<14;i++){const a=i*TAU/14,b=(i+1)*TAU/14,q=(g,k)=>[X+lx+s*(thick/2+.0012),cy+sin(g)*r*1.5*k,cz+cos(g)*r*k];m.tri(q(a,1),q(b,1),q(0,0),'0f1317',0,Array(3).fill([s,0,0]))}}}
}
// Swan neck: sheet arm that rises in front of (or behind) the blade and holds
// it from above, leaving the lower side free.
function wingSwan(m,side,x,zb,z,y,deck,dir=1,chord=.28){
 const X=side*x,yb=deck(X,zb),top=y+.085,front=z-dir*chord*.78,W=.075;
 wingFoot(m,X,zb,W*2.2,deck);
 const path=[[zb,yb-.004],[mix(zb,front,.55),mix(yb,top,.45)],[front,mix(yb,top,.86)],[mix(front,z,.42),top],[z,top-.022],[z+dir*.030,y+.008]];
 const C=u=>{const f=u*(path.length-1),i=min(path.length-2,floor(f)),q=f-i,a=path[max(0,i-1)],b=path[i],c=path[i+1],d=path[min(path.length-1,i+2)];return [0,1].map(k=>.5*(2*b[k]+(c[k]-a[k])*q+(2*a[k]-5*b[k]+4*c[k]-d[k])*q*q+(3*b[k]-a[k]-3*c[k]+d[k])*q**3))};
 const n=18,L=[],R=[];for(let i=0;i<=n;i++){const u=i/n,a=C(max(0,u-.02)),b=C(min(1,u+.02)),p=C(u),l=hypot(b[0]-a[0],b[1]-a[1])||1,w=mix(W,.034,smooth(.05,.8,u));L.push([p[0]-(b[1]-a[1])/l*w*.5,p[1]+(b[0]-a[0])/l*w*.5]);R.push([p[0]+(b[1]-a[1])/l*w*.5,p[1]-(b[0]-a[0])/l*w*.5])}
 for(let i=0;i<n;i++)for(const s of [-1,1]){const e=X+s*.007,P=q=>[e,q[1],q[0]],O=q=>[X-s*.007,q[1],q[0]];
   m.quad(P(L[i]),P(L[i+1]),P(R[i+1]),P(R[i]),'9aa3aa',10,null,Array(4).fill([s,0,0]));
   if(s>0)for(const [E,g] of [[L,1],[R,-1]]){const dz=E[i+1][0]-E[i][0],dy=E[i+1][1]-E[i][1],l=hypot(dz,dy)||1;m.quad(P(E[i]),P(E[i+1]),O(E[i+1]),O(E[i]),'7d868d',10,null,Array(4).fill([0,g*dz/l,-g*dy/l]))}}
}
// Lips grow out of the boot lid and run out to nothing at both ends.
function wingLip(m,c,half,len,rise,out,power,mat){
 const fade=s=>1-abs(s)**9,at=(s,v)=>{const x=s*half,e=c.edge(x),z=mix(e-len,e+out,v),y=c.deck(x,min(z,e-.004));return [x,y+.004+rise*fade(s)*v**power,z]},under=(s,v)=>{const a=at(s,1),x=s*half,e=c.edge(x);return [x,mix(a[1]-.010*fade(s),c.deck(x,e-.004)-.045,v),mix(a[2],e-.006,v**.7)]};
 skinGrid(m,(a,v)=>at(a*2-1,v),24,8,'ffffff',mat,()=>[0,1,-.1]);
 skinGrid(m,(a,v)=>{const s=a*2-1,p=at(s,1);return [p[0],p[1]-.010*fade(s)*v,p[2]+.002*v]},24,1,'f0f0f0',mat,()=>[0,0,1]);
 skinGrid(m,(a,v)=>under(a*2-1,v),24,3,'c9ced2',mat,()=>[0,-.5,1])
}
// Roof spoiler, attached to the rim above the rear window.
function wingRoof(m,c,o){
 const r=c.roof,half=r.w*o.w,base=u=>r.at(clamp(u*o.w,-1,1)),L=o.len,top=(u,v)=>{const p=base(u);return [u*half*(1-.03*v),p[1]+.004+o.lift*smooth(0,.35,v)*(1-.25*u*u)-o.drop*v+o.kick*v**3,p[2]-.045+(L+.045)*v*(1-.09*u*u)]};
 const thick=v=>.030*sqrt(max(0,1-v))+.007,low=(u,v)=>{const p=top(u,v);return [p[0],p[1]-thick(v)*(v<.08?v/.08:1),p[2]]};
 skinGrid(m,(a,v)=>top(a*2-1,v),18,8,'ffffff',o.mat,()=>[0,1,0]);skinGrid(m,(a,v)=>low(a*2-1,v),18,8,'d4d8db',o.mat,()=>[0,-1,0]);
 skinGrid(m,(a,v)=>{const u=a*2-1,p=top(u,1),q=low(u,1);return p.map((x,k)=>mix(x,q[k],v))},18,1,'ffffff',o.mat,()=>[0,0,1]);
 for(const s of [-1,1]){
   skinGrid(m,(a,v)=>{const p=top(s,a),q=low(s,a);return p.map((x,k)=>mix(x,q[k],v))},8,1,'ffffff',o.mat,()=>[s,0,0]);
   // Cheeks close the wedge down to the window frame.
   if(o.cheeks){const foot=v=>{const p=low(s,v),g=r.glass(p[2]);return [p[0]*1.004,max(g-.012,p[1]-.115),p[2]]};
     for(const f of [0,.014])skinGrid(m,(a,v)=>{const u=a*.93,p=low(s,u),q=foot(u),k=v*(1-a**3*.75);return [mix(p[0],q[0],k)-s*f,mix(p[1],q[1],k),p[2]]},8,3,'ffffff',o.mat,()=>[f?-s:s,0,0])}
 }
 if(o.lift>.02)for(const u of [-.72,0,.72]){const p=base(u),q=top(u,.30);wingPlate(m,q[0],roundedOutline([[q[2]-.055,p[1]-.012-.02*u*u],[q[2]-.030,q[1]-.012],[q[2]+.045,q[1]-.012],[q[2]+.050,p[1]-.030-.02*u*u]],.2,3),.030,'2a3037',0,0,false)}
 if(o.fins)for(const u of [-.62,-.31,.31,.62]){const a=top(u,.40),b=top(u,.97);wingPlate(m,a[0],[[a[2],a[1]-.004],[b[2],b[1]+.030],[b[2]+.004,b[1]-.004]],.008,'262c33',0,0,false)}
}
function buildSpoiler(m,t,c){
 const type=t.wing;if(!type)return;
 const W=tuneValue(t,'wingWidth')/100,H=tuneValue(t,'wingHeight')/100,D=tuneValue(t,'wingDepth')/100,A=tuneValue(t,'wingTilt'),mat=[c.trim,25,10,c.accent][t.wingMaterial||0]??c.trim,b=c.half,z=c.z,mount=c.mount,deck=Object.assign((x,Z)=>c.deck(x,Z),{edge:c.edge}),yd=deck(0,z);
 const post=x=>c.post||b*x,G=(w,rise,chord,o={})=>{const f={w:max(b*w*W,c.post?c.post+.03:0),y:yd+rise+H,z:z+(o.dz||0),chord:chord*D,thick:.030,camber:.26,angle:8+A,mat,...o};wingFoil(m,f);return f};
 const plates=(f,len,up,down,style=0)=>{for(const s of [-1,1])wingEndPlate(m,s,f.w+.004,f.y,f.z+f.chord*.18+(f.sweep||0),len*D,up,down,mat,style)};
 const pylons=(f,x,o={})=>{for(const s of [-1,1]){const X=c.post||min(b*x,f.w*.88);const chord=min(o.chord||.16,c.shelf+.07);wingPylon(m,s,X,min(f.w*.90,X+(o.lean||0)),min(mount,c.edge(X)-chord*.5-.012),f.z,f.y-.004,deck,chord,o.col,o.mat,o.thick)}};
 let f;
 switch(type){
 case 1:f=G(.93,.27,.27,{sweep:.03,gurney:.012});plates(f,.30,.085,.10);pylons(f,.46);break;
 case 2:wingLip(m,c,b*min(.93,.88*W),min(c.shelf,.14*D),.034+max(-.02,H),.030*D,1.7,mat);break;
 case 3:wingLip(m,c,b*min(.96,.94*W),min(c.shelf,.26*D),.092+max(-.04,H),.065*D,2.1,mat);break;
 case 4:f=G(.97,.34,.29,{sweep:.02,gurney:.010});plates(f,.34,.07,.16,1);for(const s of [-1,1])wingSwan(m,s,post(.44),mount,f.z,f.y,deck,1,f.chord);break;
 case 5:f=G(.89,.32,.25,{dz:.03});G(.87,.32-.135,.21,{dz:-.035,angle:4+A});plates(f,.36,.06,.21,2);pylons(f,.50);break;
 case 6:wingLip(m,c,b*min(.95,.93*W),min(c.shelf,.09*D),.016+max(-.008,H),.040*D,1.3,mat);break;
 case 7:wingRoof(m,c,{w:min(1.02,.96*W),len:.25*D,lift:max(0,H),drop:.018-A*.0015,kick:.022,cheeks:H<.03,mat});break;
 case 8:f=G(.91,.42,.29,{gurney:.014});plates(f,.38,.12,.13,2);pylons(f,.52,{chord:.19});
   if(!c.post)for(const s of [-1,1]){const X=s*min(b*.30,f.w*.6),q=deck(X,mount-.02);m.tube([X,q+.004,mount-.02],[s*f.w*.80,f.y-.015,f.z],.009,.009,'9aa3aa',10,8,true)}break;
 case 9:f=G(1.05,.50,.31,{sweep:.025});G(1.045,.50+.052,.13,{dz:.255*D+.02,angle:24+A,thick:.017});plates(f,.52,.17,.19,1);pylons(f,.48,{chord:.21,thick:.014});break;
 case 10:f=G(.84,.15,.42,{camber:.10,angle:3+A,thick:.034,dz:-.02});for(const s of [-1,1]){const X=f.w+.004,l=.64*D,g=k=>deck(s*min(X,c.halfAt(f.z+k*l)*.9),min(f.z+k*l,c.edge(X)-.01));
   wingPlate(m,s*X,roundedOutline([[f.z-l*.52,g(-.52)-.006],[f.z-l*.30,f.y+.02],[f.z+l*.10,f.y+.12],[f.z+l*.56,f.y+.13],[f.z+l*.56,f.y-.06],[min(f.z+l*.34,c.edge(X)-.02),g(.34)-.006]],.14,3),.012,'ffffff',mat)}
   pylons(f,.30,{chord:.13});break;
 case 11:f=G(.86,.145,.215,{line:s=>-.055*abs(s)**5,taper:.18,thick:.036,camber:.18});pylons(f,.52,{chord:.17,thick:.062,col:'ffffff',mat:c.trim,lean:.03});break;
 case 12:f=G(.95,.31,.29,{sweep:-.03,gurney:.010});plates(f,.32,.08,.14);for(const s of [-1,1])wingSwan(m,s,post(.42),min(mount+.05,c.edge(post(.42))-.05),f.z,f.y,deck,-1,f.chord);break;
 case 13:f=G(.94,.19,.29,{gurney:.012});plates(f,.44,.11,.16,1);pylons(f,.42,{chord:.18});break;
 case 14:wingRoof(m,c,{w:min(1,.90*W),len:.20*D,lift:.050+max(-.02,H),drop:.012-A*.0015,kick:.018,cheeks:false,fins:true,mat});break;
 case 15:f=G(1.03,.58,.32,{sweep:.02});G(1.02,.58-.20,.27,{dz:-.05,angle:5+A});plates(f,.50,.13,.31,2);pylons(f,.25,{chord:.24,thick:.018});break;
 case 16:{const rise=.175+H,w=min(b*.90*W,c.halfAt(c.tail-.1)*.93),zz=min(z+.02,c.tail-.10),end=deck(w,zz)-yd;f=G(.9,0,.20,{w,z:zz,y:yd,line:s=>mix(rise,end-.012,abs(s)**5),ns:30,thick:.040,taper:-.20,camber:.14,angle:5+A});break}
 case 17:{const X=c.post||min(b*.90*W,c.halfAt(c.tail-.08)*.93),foot=min(.30*D,c.shelf+.09),zf=min(mount,c.edge(X)-foot*.5-.012);wingHoop(m,{x:X,base:deck(X,zf),top:yd+.27+H,foot,blade:.215*D,zFoot:zf,zTop:zf+.075,mat,tilt:3+A,deck});break}
 }
}
// One-piece hoop: broad feet on the rear corners flow into a flat blade.
function wingHoop(m,o){
 const {x:X,top,base,foot,blade,zFoot,zTop,mat,tilt}=o,path=[],half=[];
 const bend=min(.085,(top-base)*.42),lean=.035;
 for(let i=0;i<=5;i++){const t=i/5;half.push({x:X-lean*t,y:mix(base,top-bend,t),t:t*.80})}
 for(let i=1;i<=5;i++){const a=i/5*PI/2;half.push({x:X-lean-bend*(1-cos(a)),y:top-bend+bend*sin(a),t:.80+.20*i/5})}
 for(let i=1;i<=6;i++){const t=i/6;half.push({x:(X-lean-bend)*(1-t),y:top+.010*(1-(1-t)**2),t:1})}
 for(const q of half)path.push(q);for(let i=half.length-2;i>=0;i--)path.push({...half[i],x:-half[i].x});
 const ring=[[.50,0],[.18,.50],[-.24,.62],[-.44,.30],[-.50,0],[-.44,-.24],[-.24,-.42],[.18,-.36],[.50,0]],n=path.length-1,sa=sin(tilt*PI/180);
 const centre=[],P=(u,v)=>{
   const i=round(u*n),j=round(v*8),q=path[i],a=path[max(0,i-1)],b=path[min(n,i+1)],l=hypot(b.x-a.x,b.y-a.y)||1,N=[(b.y-a.y)/l*1,-(b.x-a.x)/l],e=smooth(0,1,q.t),chord=mix(foot,blade,e),thick=mix(.060,.040,e),z=mix(zFoot,zTop,q.t**.85)+ring[j][0]*chord,h=ring[j][1]*thick;
   let y=q.y+N[1]*h+(q.t===1?-ring[j][0]*chord*sa*-1:0);if(i===0||i===n)y=o.deck(q.x+N[0]*h,z)-.012;
   return [q.x+N[0]*h,y,z]};
 for(let i=0;i<=n;i++){const c=[0,0,0];for(let j=0;j<8;j++)P(i/n,j/8).forEach((v,k)=>c[k]+=v/8);centre.push(c)}
 skinGrid(m,P,n,8,'ffffff',mat,p=>{let best=0,d=9;for(let i=0;i<=n;i++){const k=hypot(p[0]-centre[i][0],p[1]-centre[i][1]);if(k<d){d=k;best=i}}const c=centre[best];return [p[0]-c[0],p[1]-c[1],(p[2]-c[2])*.25]})
}
// Compact cab-over utility pickups: open ribbed cargo bed rather than a
// hatchback with its roof removed. The street variant has painted skirts.
// Continuous panel from a point grid, with averaged outward normals.
function skinGrid(m,P,nu,nv,col,mat,out){
 const pts=[];for(let i=0;i<=nu;i++){pts.push([]);for(let j=0;j<=nv;j++)pts[i].push(P(i/nu,j/nv))}
 const normal=(i,j)=>{
   const n=cross(vsub(pts[min(nu,i+1)][j],pts[max(0,i-1)][j]),vsub(pts[i][min(nv,j+1)],pts[i][max(0,j-1)]));
   if(hypot(...n)<1e-9)return norm(out(pts[i][j]));
   const q=norm(n),o=out(pts[i][j]);return q[0]*o[0]+q[1]*o[1]+q[2]*o[2]<0?q.map(x=>-x):q
 };
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++)m.quad(pts[i][j],pts[i+1][j],pts[i+1][j+1],pts[i][j+1],col,typeof mat==='function'?mat((i+.5)/nu,(j+.5)/nv):mat,null,[normal(i,j),normal(i+1,j),normal(i+1,j+1),normal(i,j+1)])
}
// Closed wheel house: tunnel from the arch edge inwards plus the inner wall,
// so that nothing behind the car is visible above the tyre.
function keiWheelHouse(m,side,axle,R,cy,edge,depth,n=14,roof=null){
 const at=(k,x)=>{const a=k*PI/n,z=axle+R*cos(a),y=cy+R*sin(a);return [side*x,roof?min(y,roof(z,x)):y,z]},floor=.17;
 for(let k=0;k<n;k++){
   const a=(k+.5)*PI/n,inward=[0,-sin(a),-cos(a)];
   m.quad(at(k,edge(at(k,0)[2])),at(k+1,edge(at(k+1,0)[2])),at(k+1,depth),at(k,depth),'15181d',0,null,Array(4).fill(inward));
   const p=at(k,depth),q=at(k+1,depth);m.quad(p,q,[q[0],floor,q[2]],[p[0],floor,p[2]],'101318',0,null,Array(4).fill([side,0,0]))
 }
 for(const d of [-1,1]){const z=axle+d*R,x=edge(z);m.quad([side*x,floor,z],[side*depth,floor,z],[side*depth,cy,z],[side*x,cy,z],'15181d',0,null,Array(4).fill([0,0,-d]))}
}
// Kei trucks. 12: work truck with a separate drop-side bed. 13: street truck
// with one-piece flanks, skirts and body coloured bumpers.
function buildKeiPickup(id,t,low=false){
 const m=new Mesh(),shape=vehicleShape(id,t),work=id===12,w=work?.87:.90,wb=models[id].base*.5,nose=-1.70,tail=1.70,roof=work?1.74:1.64,paint=8,accent=39,trim=40,white='eeeeee';
 const cabEnd=-.27,bedStart=-.20,bedFloor=.655,bedTop=work?.985:.93,belt=work?.99:.95,bedEnd=1.655;
 const archR=axle=>.405*(axle<0?shape.frontWheelScale:shape.rearWheelScale),archY=axle=>axle<0?shape.frontRadius:shape.rearRadius;
 const flare=kitExtension(id,t);
 // ---------- cab shell: one ring of rows shared by front, corners and doors
 const rows=[[.24,-.030,.020],[.34,-.008,.004],[.50,0,0],[.68,.004,.004],[.84,.018,.022],[belt-.03,-.004,.055],[belt,-.030,.085]];
 const row=v=>{const f=clamp(v)*(rows.length-1),k=min(rows.length-2,floor(f)),q=f-k;return rows[k].map((x,n)=>mix(x,rows[k+1][n],q))};
 const corner=.13,faceAt=y=>{let v=0;for(let k=1;k<rows.length;k++)if(y>rows[k-1][0])v=(k-1+clamp((y-rows[k-1][0])/(rows[k][0]-rows[k-1][0])))/(rows.length-1);return v};
 const frontZ=(u,back)=>nose+back+corner*abs(u)**4;
 const nU=low?4:12,nV=low?3:12;
 skinGrid(m,(a,v)=>{const u=a*2-1,[y,dx,back]=row(v);return [u*(w+dx),y,frontZ(u,back)]},nU*2,nV,white,paint,q=>[q[0]*.6,0,-1]);
 const arch=(z,y)=>{let lo=y;for(const axle of [-wb,wb]){const R=archR(axle),d=abs(z-axle);if(d<R)lo=max(lo,archY(axle)+sqrt(max(0,R*R-d*d)))}return lo};
 const stations=(from,to,step)=>{
   const zs=[from,to];for(let z=from+step;z<to-.02;z+=step)zs.push(z);
   for(const axle of [-wb,wb]){const R=archR(axle),n=low?6:20;for(let k=0;k<=n;k++)zs.push(axle-R*cos(PI*k/n))}
   return zs.filter(z=>z>=from-1e-6&&z<=to+1e-6).sort((a,b)=>a-b).filter((z,k,a)=>!k||z-a[k-1]>.004||k===a.length-1)
 };
 const flank=(side,list,height,wide,open)=>{
   // height(v,z) gives the row height, wide(v,z) its half width.
   const n=low?3:12;
   for(let k=1;k<list.length;k++){
     const at=(z,v)=>{const y=height(v,z),q=open?max(y,min(arch(z,y),height(1,z)-.012)):y;return [side*wide(v,z,q),q,z]};
     const nn=(z,v)=>{const a=at(z,max(0,v-.04)),b=at(z,min(1,v+.04)),dy=b[1]-a[1];return dy<1e-4?[side,0,0]:norm([side*dy,-(abs(b[0])-abs(a[0])),0])};
     for(let v=0;v<n;v++){
       const a=v/n,b=(v+1)/n,za=list[k-1],zb=list[k],q=[at(za,a),at(zb,a),at(zb,b),at(za,b)];
       if(q[3][1]-q[0][1]<1e-4&&q[2][1]-q[1][1]<1e-4)continue;
       m.quad(...q,white,v===0?trim:paint,null,[nn(za,a),nn(zb,a),nn(zb,b),nn(za,b)])
     }
   }
 };
 const cabWide=(v,z,y)=>{const [,dx]=row(faceAt(y));return w+dx};
 for(const side of [-1,1]){
   // The first station follows the corner line of the front, row by row.
   const list=stations(nose+corner+.10,cabEnd,.16);
   skinGrid(m,(a,v)=>{const [y,dx,back]=row(v);return [side*(w+dx),y,mix(frontZ(1,back),nose+corner+.10,a)]},1,low?3:12,white,paint,()=>[side,0,0]);
   flank(side,list,v=>row(v)[0],cabWide,true)
 }
 // Cab rear wall and cowl in front of the windscreen.
 skinGrid(m,(a,v)=>{const [y,dx]=row(v);return [(a*2-1)*(w+dx),y,cabEnd]},2,low?2:6,white,paint,()=>[0,0,1]);
 const base=.20,cowlY=belt+.022;
 skinGrid(m,(a,v)=>{const u=a*2-1,[y,dx,back]=rows.at(-1),z0=frontZ(u,back),z1=nose+base+.055*u*u;return [u*mix(w+dx,w*.925,v),mix(y,cowlY,v),mix(z0,max(z0,z1),v)]},low?4:12,low?1:3,white,paint,()=>[0,1,-.3]);
 // Narrow shoulder between door skin and side glass.
 const A={z:nose+base+.055,x:w*.925},D={z:-1.20,x:w*.80},B={z:cabEnd-.005,x:w*.925},C={z:cabEnd-.075,x:w*.80},topY=roof-.075;
 for(const side of [-1,1]){const [,dx]=rows.at(-1),z0=frontZ(1,rows.at(-1)[2]);m.quad([side*(w+dx),belt,z0],[side*(w+dx),belt,cabEnd],[side*B.x,cowlY,B.z],[side*A.x,cowlY,A.z],white,paint,null,Array(4).fill(norm([side*.5,1,0])))}
 // ---------- greenhouse: painted frames with inset glass, closed at every edge
 const bil=(q,u,v)=>q[0].map((_,k)=>mix(mix(q[0][k],q[1][k],u),mix(q[3][k],q[2][k],u),v));
 const pane=(q,l,r,b,tp,out)=>{
   const n0=norm(cross(vsub(q[1],q[0]),vsub(q[3],q[0]))),n=n0[0]*out[0]+n0[1]*out[1]+n0[2]*out[2]<0?n0.map(x=>-x):n0,N=Array(4).fill(n);
   const I=[[l,b],[1-r,b],[1-r,1-tp],[l,1-tp]],O=[[0,0],[1,0],[1,1],[0,1]],deep=p=>p.map((x,k)=>x-n[k]*.014);
   for(let k=0;k<4;k++){const h=(k+1)%4,a=bil(q,...I[k]),c=bil(q,...I[h]);
     m.quad(bil(q,...O[k]),bil(q,...O[h]),c,a,white,paint,null,N);
     m.quad(a,c,deep(c),deep(a),'1b2128',0);
     if(!low)m.tube(a,c,.006,.006,'20262d',0,4,false)}
   const g=I.map(k=>deep(bil(q,...k)));
   m.quad(...g,'718a9b',9,null,N);return (u,v,off=0)=>bil(q,mix(l,1-r,u),mix(b,1-tp,v)).map((x,k)=>x+n[k]*off)
 };
 const screen=pane([[-A.x,cowlY,A.z],[A.x,cowlY,A.z],[D.x,topY,D.z],[-D.x,topY,D.z]],.045,.045,.07,.05,[0,.3,-1]);
 pane([[-B.x,cowlY,B.z],[B.x,cowlY,B.z],[C.x,topY,C.z],[-C.x,topY,C.z]],.10,.10,.16,.10,[0,.2,1]);
 // Fill between the curved cowl and the straight foot of the windscreen.
 skinGrid(m,(a,v)=>{const u=a*2-1,z1=nose+base+.055*u*u;return [u*A.x,cowlY,mix(z1,A.z,v)]},low?2:8,1,white,paint,()=>[0,1,0]);
 for(const side of [-1,1]){
   pane([[side*A.x,cowlY,A.z],[side*B.x,cowlY,B.z],[side*C.x,topY,C.z],[side*D.x,topY,D.z]],.075,.085,.055,.075,[side,.2,0]);
   if(!low){m.tube([side*A.x,cowlY,A.z],[side*D.x,topY,D.z],.018,.018,white,paint,8,false);m.tube([side*B.x,cowlY,B.z],[side*C.x,topY,C.z],.016,.016,white,paint,8,false)}
 }
 const roofAt=(a,v,lift=0)=>{const u=a*2-1,e=(1-u**4)*clamp(sin(PI*clamp(v)))**.34;return [u*D.x*(1+.012*(1-abs(u))),topY+.075*e+lift,mix(D.z-.012,C.z+.012,v)]};
 skinGrid(m,(a,v)=>roofAt(a,v),low?4:14,low?3:12,white,paint,q=>[q[0]*.4,1,0]);
 // ---------- load bed
 const bedX=work?w+.012:w-.004;
 if(work){
   // Drop sides, floor frame, side rails and black guards above the wheels.
   for(const side of [-1,1]){
     m.box(side*(bedX-.024),bedFloor-.02,(bedStart+bedEnd)/2,.048,bedTop-bedFloor+.02,bedEnd-bedStart,white,paint);
     m.box(side*(bedX-.030),bedFloor-.085,(bedStart+bedEnd)/2,.060,.065,bedEnd-bedStart,'30363d',0);
     if(!low){
       for(const y of [bedFloor+.06,bedFloor+.19])m.box(side*(bedX+.001),y,(bedStart+bedEnd)/2,.006,.008,bedEnd-bedStart-.10,'8b9298',0);
       for(const z of [.12,.72,1.33]){m.box(side*(bedX+.007),bedFloor-.045,z,.016,.095,.055,'9ca5ab',10)}
       m.box(side*(bedX+.010),bedTop-.105,bedStart+.045,.018,.075,.045,'9ca5ab',10);m.box(side*(bedX+.010),bedTop-.105,bedEnd-.045,.018,.075,.045,'9ca5ab',10)
     }
     const n=low?6:16,R=archR(wb)-.012,cy=archY(wb),H=k=>{const a=k*PI/n;return [cy+R*sin(a),wb+R*cos(a)]};
     for(let k=0;k<n;k++){const [y,z]=H(k),[y2,z2]=H(k+1);m.quad([side*(w-.30),y,z],[side*(w-.30),y2,z2],[side*(w+.004+flare*.6),y2,z2],[side*(w+.004+flare*.6),y,z],'20252b',0);
       if(!low)m.tube([side*(w+flare*.6),y,z],[side*(w+flare*.6),y2,z2],.013,.013,'262c32',0,6,false)}
     // Underbody between cab and rear wheel: rail, fuel tank and tool box.
     m.box(side*(w-.13),.31,.24,.20,.235,.60,side<0?'3a4148':'4b545c',side<0?0:33);
     m.box(side*w*.42,.30,.70,.085,.16,1.90,'262b31',0);
     m.box(side*(w-.10),.25,bedEnd-.10,.17,.30,.022,'1d2126',0)
   }
 }else{
   const low0=.245;
   for(const side of [-1,1]){
     const list=stations(bedStart,bedEnd,.18);
     flank(side,list,(v,z)=>mix(low0,bedTop,v),(v,z,y)=>bedX-.030*smooth(.42,.25,y)-.016*smooth(bedTop-.09,bedTop,y)+.012*Math.exp(-((z-wb)**2)/.12),true);
     m.box(side*(bedX-.075),bedFloor-.02,(bedStart+bedEnd)/2,.040,bedTop-bedFloor+.012,bedEnd-bedStart,white,paint);
     m.quad([side*(bedX-.016),bedTop,bedStart],[side*(bedX-.016),bedTop,bedEnd],[side*(bedX-.095),bedTop,bedEnd],[side*(bedX-.095),bedTop,bedStart],white,paint,null,Array(4).fill([0,1,0]))
   }
   for(const side of [-1,1])m.quad([side*bedX*.97,low0,bedStart],[side*bedX,bedTop,bedStart],[0,bedTop,bedStart],[0,low0,bedStart],'2a3037',0)
 }
 const inner=work?bedX-.048:bedX-.095;
 m.box(0,bedFloor-.055,(bedStart+bedEnd)/2,inner*2,.055,bedEnd-bedStart,'59636a',33);
 m.box(0,bedFloor-.055,bedStart+.022,bedX*2-.02,bedTop-bedFloor+.055,.044,white,paint);
 m.box(0,work?bedFloor-.02:.60,bedEnd-.022,bedX*2-.012,bedTop-(work?bedFloor-.02:.60),.044,white,paint);
 if(!low)for(let k=-5;k<=5;k++)m.box(k*inner*.17,bedFloor,(bedStart+bedEnd)/2,.034,.014,bedEnd-bedStart-.10,'818c95',33);
 // ---------- floor, wheel houses, bumpers
 m.box(0,.19,0,w*1.30,.13,tail-nose-.30,'20252b',0);
 for(const side of [-1,1])for(const axle of [-wb,wb]){
   keiWheelHouse(m,side,axle,archR(axle),archY(axle),z=>(axle<0?cabWide(0,z,.6):bedX)-.006,w-.34,low?6:20);
   if(!low&&(axle<0||!work)){
     // Rolled arch edge; wider when a body kit is fitted.
     const start=m.data.length,n=20,R=archR(axle),X=(axle<0?w:bedX)+.002,P=(k,r,x)=>{const a=k*PI/n;return [side*x,archY(axle)+r*sin(a),axle+r*cos(a)]};
     for(let k=0;k<n;k++){
       const O=j=>X+.010+flare*.9*(.35+.65*sin(j*PI/n)),o=O(k),o2=O(k+1),a=(k+.5)*PI/n;
       m.quad(P(k,R,o),P(k+1,R,o2),P(k+1,R+.040,o2-.002),P(k,R+.040,o-.002),white,flare?trim:paint,null,Array(4).fill([side,0,0]));
       m.quad(P(k,R+.040,o-.002),P(k+1,R+.040,o2-.002),P(k+1,R+.062,X-.006),P(k,R+.062,X-.006),white,flare?trim:paint,null,Array(4).fill(norm([side,sin(a),cos(a)])));
       m.quad(P(k,R,o),P(k+1,R,o2),P(k+1,R,X-.03),P(k,R,X-.03),'1b1f24',0)
     }
     markVehiclePart(m,'bodykit',start)
   }
 }
 const bumperMat=work?0:paint,bumperCol=work?'383f47':white;
 const bumper=(z,d,y0,y1,out,wide)=>{
   const F=(u,v)=>{const x=u*wide,edge=corner*.85*abs(u)**4;return [x,mix(y0,y1,v),z+d*(out*(sin(PI*clamp(v,.12,.88))**.35)-edge)]};
   skinGrid(m,(a,v)=>F(a*2-1,v),low?6:16,low?2:6,bumperCol,bumperMat,q=>[q[0]*.5,0,d]);
   for(const v of [0,1])skinGrid(m,(a,k)=>{const p=F(a*2-1,v);return [p[0],p[1],mix(p[2],z+d*(-corner*abs(a*2-1)**4-.03),k)]},low?6:16,1,bumperCol,bumperMat,()=>[0,v?1:-1,0]);
   for(const s of [-1,1])m.quad(F(s,0),F(s,1),[s*(wide-.012),y1,z-d*.34],[s*(wide-.012),y0,z-d*.34],bumperCol,bumperMat,null,Array(4).fill([s,0,0]))
 };
 bumper(nose,-1,.225,.455,.062,w+.016);
 bumper(tail-.03,1,.255,.475,.055,w+(work?-.03:.006));
 // Dark lamp panel across the tail and a filler behind the cab.
 m.box(0,.465,tail-.043,w*(work?1.78:1.90),work?.185:.17,.060,'23292f',0);
 m.box(0,work?.40:.26,(cabEnd+bedStart)/2,w*(work?1.55:1.88),work?.50:bedTop-.30,bedStart-cabEnd+.02,'20262c',0);
 if(!low){
   m.box(0,.255,nose-.068,work?.62:.98,work?.055:.085,.018,'1c2126',55);
   if(!work)for(const s of [-1,1])m.box(s*.62,.262,nose-.050,.17,.075,.024,'20262c',55)
 }
 // ---------- lamps and grille follow the curved face
 const onFace=(x,y,off)=>{const v=faceAt(y),[,dx,back]=row(v);return [x,y,frontZ(clamp(x/(w+dx),-1,1),back)-off]};
 for(const d of [-1,1]){
   const start=m.data.length;
   for(const side of [-1,1]){
     const cy=d<0?.665:.575,lw=min(d<0?.36:.27,(d<0?.36:.27)*tuneValue(t,'lampSize')/100),lh=d<0?.185:.135,cx=side*(d<0?w-.235:w-.17);
     const mode=d<0?frontOpticMode(id,t):rearOpticMode(id,t),bar=mode===9;
     const P=(u,v,off=0)=>{const x=bar?side*(u+.5)*w*.92:cx+side*u*lw,y=cy+v*(bar?.10:lh);return d<0?onFace(x,y,.020+off):[x,y,tail+.006+off]};
     if(low){const a=[P(-.5,-.5),P(.5,-.5),P(.5,.5),P(-.5,.5)],b=[P(-.42,-.38,.012),P(.42,-.38,.012),P(.42,.38,.012),P(-.42,.38,.012)];m.quad(...a,'27313a',0,null,Array(4).fill([0,0,d]));m.quad(...b,d<0?'effbff':'fc3d48',d<0?12:11,null,Array(4).fill([0,0,d]));continue}
     let optics;
     if(d<0&&isPopupLamp(t)){
       // On the short cowl between front panel and windscreen.
       const top=(X,Z)=>{const u=X/(w+.0),q=rows.at(-1),a=frontZ(u,q[2]),b=nose+base+.055*u*u;return mix(belt,cowlY,clamp((Z-a)/max(.01,b-a)))};
       const slim=(u,v,off=0)=>P(u*.86,v*.40,off),raised=popupLamp(m,side,side*(w-.215),nose+.135,.125,t.headlight,t.popupMode!==1,top,t.lampTint,shape.bodyScale,.80);
       if(raised){optics=raised;headOptic(m,slim,side,17,lampOct,0,shape.bodyScale)}
       else optics=lampPattern(m,slim,side,9,true,lampOct,t.lampTint,shape.bodyScale)
     }else optics=lampPattern(m,P,side,mode,d<0,lampOct,t.lampTint,shape.bodyScale);
     attachEmitters(m,d<0,side,optics,shape.bodyScale);
   }
   if(!low)markVehiclePart(m,d<0?'headlights':'taillights',start)
 }
 if(!low){
   // Slim grille between the headlights with a badge.
   const g=(u,v,off)=>onFace(u*(w-.46),.665+v*(work?.052:.070),off);
   for(let k=0;k<8;k++){const a=k/4-1,b=a+.25;m.quad(g(a,-1,.012),g(b,-1,.012),g(b,1,.012),g(a,1,.012),'20262c',55,null,Array(4).fill([0,0,-1]));for(const v of [-1,1])m.tube(g(a,v,.013),g(b,v,.013),.009,.009,work?'8f999f':'2a3037',work?10:0,6,false)}
   m.ellipsoid(0,.665,onFace(0,.665,.020)[2],.040,.026,.012,'c9d0d5',10,14,6);
   // Door cut lines, handle and drip rail lie on the actual door skin.
   for(const side of [-1,1]){
     const skin=(z,y,off=.003)=>[side*(cabWide(0,z,y)+off),y,z],line=(z0,y0,z1,y1,n=7)=>{for(let k=0;k<n;k++){const a=k/n,b=(k+1)/n;m.tube(skin(mix(z0,z1,a),mix(y0,y1,a)),skin(mix(z0,z1,b),mix(y0,y1,b)),.0032,.0032,'2f363e',0,4,false)}};
     const rear=cabEnd-.055,frontD=nose+corner+.13,axle=-wb,R=archR(axle);
     line(rear,.30,rear,belt-.012);line(frontD,max(.52,arch(frontD,0)+.03),frontD,belt-.012);line(axle+R+.06,.30,rear,.30);
     const hz=rear-.12,hy=belt-.115;
     m.quad(skin(hz-.085,hy-.024,.004),skin(hz+.085,hy-.024,.004),skin(hz+.085,hy+.024,.004),skin(hz-.085,hy+.024,.004),'1e242a',0,null,Array(4).fill([side,0,0]));
     m.tube(skin(hz-.07,hy+.005,.018),skin(hz+.07,hy+.005,.018),.011,.011,work?'30373e':white,work?0:paint,8);
     m.tube([side*(D.x+.006),topY+.004,D.z+.03],[side*(C.x+.006),topY+.004,C.z-.03],.011,.011,work?'39424a':white,work?0:paint,8);
     // Mirror arm grows out of the front corner of the window.
     m.tube([side*(A.x-.004),cowlY+.07,A.z+.035],[side*(w+.105),cowlY+.12,A.z+.02],.017,.014,'2a3138',0,7);
     sculptMirror(m,side,w+.155,cowlY+.135,A.z+.01,true,work?0:8,.74);
     if(work&&side>0)m.box(w+.004,.80,cabEnd-.03,.006,.10,.10,'d9dee1',paint);
     // Indicator repeater on the front corner.
     m.box(side*(w+.006),.60,nose+corner+.045,.012,.045,.075,'d98b32',56)
   }
   // Wipers rest on the glass instead of standing in front of it.
   for(const u of [.24,.70]){m.tube(screen(u,0,.012),screen(u+.20,.17,.020),.007,.006,'20262c',0,6);m.tube(screen(u+.045,.075,.021),screen(u+.30,.115,.021),.006,.006,'181d22',0,6)}
   // Headboard guard behind the rear window.
   const gy=work?roof-.16:roof-.30;
   if(work){for(const y of [bedTop+.10,(bedTop+gy)/2+.05,gy])m.tube([-w*.80,y,bedStart+.022],[w*.80,y,bedStart+.022],.012,.012,'343b43',0,8);for(const s of [-1,1])m.tube([s*w*.80,bedTop-.01,bedStart+.022],[s*w*.80,gy+.01,bedStart+.022],.016,.016,'343b43',0,8)}
   else{for(const s of [-1,1]){m.tube([s*w*.76,bedTop-.01,bedStart+.05],[s*w*.68,gy,bedStart+.05],.024,.024,'b9c2ca',10,10);m.tube([s*w*.68,gy-.01,bedStart+.05],[s*w*.72,bedTop-.01,bedStart+.42],.019,.019,'b9c2ca',10,10)}m.tube([-w*.68,gy,bedStart+.05],[w*.68,gy,bedStart+.05],.024,.024,'b9c2ca',10,10)}
   for(const side of [-1,1])for(const z of [.10,.60,1.10,1.50])m.tube([side*(inner-.006),bedTop-.07,z-.045],[side*(inner-.006),bedTop-.07,z+.045],.008,.008,'9ca5ab',10,7);
   m.box(0,bedTop-.085,bedEnd+.006,.24,.045,.018,'2a3138',0);
   if(work){for(const y of [bedFloor+.06,bedFloor+.19])m.box(0,y,bedEnd+.001,bedX*1.80,.008,.006,'8b9298',0);for(const s of [-1,1])m.box(s*(bedX-.12),bedFloor-.055,bedEnd+.008,.05,.10,.018,'9ca5ab',10)}
   // ---------- tuning parts
   const kitStart=m.data.length,kit=t.kit||0;
   if(kit||!work){
     const kW=flare+(kit?0:.018),kY=kit?tuneValue(t,'kitHeight')/100:0,kL=kit?tuneValue(t,'kitLength')/100:1,kZ=kit?tuneValue(t,'kitOffset')/100:0,z0=-wb+archR(-wb)+.03,z1=wb-archR(wb)-.03,mid=(z0+z1)/2+clamp(kZ,-.05,.05),L=min(z1-z0,(z1-z0)*kL);
     for(const side of [-1,1]){
       const lip=w+.012+kW*.75;
       m.quad([side*(w-.035),.265+kY,mid-L/2],[side*(w-.035),.265+kY,mid+L/2],[side*lip,.215+kY,mid+L/2-.02],[side*lip,.215+kY,mid-L/2+.02],white,accent,null,Array(4).fill(norm([side*.5,1,0])));
       m.box(side*(lip-.045),.165+kY,mid,.090,.052,L-.04,white,accent);
       for(let k=0;k<kit;k++){const z=mid-L*.42+L*.84*(k+.5)/kit;m.box(side*(lip+.002),.175+kY,z,.012,.034,min(.07,L/kit*.6),'414b52',55)}
     }
   }
   markVehiclePart(m,'bodykit',kitStart);
   const wingStart=m.data.length;
   if(t.wing){
     const rail=bedX-(work?.024:.055);
     buildSpoiler(m,t,{deck:()=>bedTop,edge:()=>bedEnd,tail:bedEnd,shelf:.042,mount:bedEnd-.20,post:rail,half:w,halfAt:()=>bedX,z:bedEnd-.16,trim,accent,
       roof:{w:C.x,at:u=>[u*C.x,topY+.075*(1-u**4)*.42,C.z],glass:()=>topY-.10}})
   }
   markVehiclePart(m,'wing',wingStart);
   addRearLip(m,t,tail,w,(x,z)=>z,kitFit[id][3]);
   if(t.splitter)vehiclePart(m,'frontLip',()=>{
     const turnAt=.74,last=min(-wb-archR(-wb)-.012,nose+.33),W=w+.016,front=u=>nose-.058+corner*.85*u**4;
     buildFrontLip(m,t.splitter,{length:tuneValue(t,'splitterLength')/100,mat:trim,turn:turnAt,rod:.36,rodOut:.006,low:.045,body(u){
       const s=sign(u),v=abs(u);
       return v<=turnAt?[s*v/turnAt*W,0,front(v/turnAt)]:[s*(W-.004),0,mix(front(1),last,(v-turnAt)/(1-turnAt))]
     }})
   });
   // Pipe runs back below the bumper from the frame.
   const exhaustStart=m.data.length,e=exhaustDimensions(id,t),ex=exhaustStyles[t.exhaust]||exhaustStyles[0],size=t.exhaust?1:.72;
   if(ex.side)buildSideExhaust(m,id,t);
   else for(const side of t.exhaust||!work?[-1,1]:[1]){const x=side*e.x/shape.bodyScale*(t.exhaust?1:.80),y=t.exhaust?e.y:.205;m.tube([x*.9,y,tail-.62],[x,y,tail-.10],.030,.030,'5b646b',10,8);customTip(m,x,y,tail-.16,e.z-(t.exhaust?0:.045),ex.w*e.size*size,ex.h*e.size*size,ex.shape,'a5b2ba')}
   markVehiclePart(m,'exhaust',exhaustStart)
 }else{
   for(const side of [-1,1])m.box(side*(w+.045),cowlY+.05,A.z+.03,.25,.10,.07,work?'3a4249':white,work?0:paint)
 }
 if(t.neon!==5)for(const side of [-1,1])m.box(side*(w-.16),.16,0,.035,.025,1.30,'ffffff',13);
 const primaryFront=[...(m.frontEmitters||[])];if(!low)accessoryLamps(m,t,nose-.045,roof,w,shape.bodyScale,-.80);
 scalePart(m,0,shape.bodyScale);
 const mk=(tyre,wheelScale,rim)=>[-1,1].map(side=>{
   if(!low)return wheelGeometry(t.rim,side,{...shape,wheelScale,tyreScale:tyre,rim,look:rimLook(t),brakes:t.brakes,tyre:tyreDecor(t)},t.rimFinish);
   const q=new Mesh();radialProfile(q,[[-.14,.23],[-.14,.31],[-.085,.36],[.085,.36],[.14,.31],[.14,.23]],side,'20262d',54,12);
   q.tube([side*.14,0,0],[side*.151,0,0],.24,.24,'9ca8af',10,12,true);scalePart(q,0,tyre,wheelScale,wheelScale);return q.build()
 });
 const wheels=mk(shape.frontTyreScale,shape.frontWheelScale,rimScale(t,'front')),rearWheels=rimScale(t,'front')===rimScale(t,'rear')&&shape.rearTyreScale===shape.frontTyreScale&&shape.frontWheelScale===shape.rearWheelScale?wheels:mk(shape.rearTyreScale,shape.rearWheelScale,rimScale(t,'rear'));
 const dims={wheels,rearWheels,nose,tail,wb,w:shape.width,roof,frontHalf:shape.frontHalf,rearHalf:shape.rearHalf,frontWheelRadius:shape.frontRadius,rearWheelRadius:shape.rearRadius,wheelRadius:shape.radius,wheelHalf:shape.half};
 if(low)return {body:m.build(),rollHull:policeSupportHull(m,shape,wb),lampAnchors:lampCentres(m,12,true),tailAnchors:lampCentres(m,11,false),...dims};
 const calipers=(tyre,wheelScale,color,axle)=>[-1,1].map(side=>{const q=brakeCaliper(side,(rimStyles[t.rim]||rimStyles[0]).r*rimScale(t,axle>0?'front':'rear'),t.brakes||0,brakeHex(t,axle>0?'front':'rear'),axle*1.12);scalePart(q,0,tyre,wheelScale,wheelScale);return q.build()});
 const frontCalipers=calipers(shape.frontTyreScale,shape.frontWheelScale,t.frontBrakeColor,1),rearCalipers=calipers(shape.rearTyreScale,shape.rearWheelScale,t.rearBrakeColor,-1);
 return {...assembleVehicleBody(m),rollHull:policeSupportHull(m,shape,wb),lampAnchors:lampGroups(primaryFront,lampCentres(m,12,true)),tailAnchors:lampGroups(m.rearEmitters,lampCentres(m,11,false)),frontEmitters:m.frontEmitters,rearEmitters:m.rearEmitters,frontCalipers,rearCalipers,...dims}
}
// Bonnet parts. at(t,x,h) returns a point above the crowned bonnet: t=0 is the
// leading edge, t=1 the edge in front of the windscreen, x and h are metres.
function buildHoodPart(m,style,{at,L,half}){
 const paint=39,carbon=25,mesh=55,metal=10,dark='0c0f12',white='ffffff',up=()=>[0,1,0];
 const dt=l=>l/L;
 const face=(q,col,mat,out=[0,1,0])=>{let n=cross(vsub(q[1],q[0]),vsub(q[2],q[0]));n=norm(n);if(n[0]*out[0]+n[1]*out[1]+n[2]*out[2]<0)n=n.map(v=>-v);m.quad(q[0],q[1],q[2],q[3]||q[2],col,mat,null,Array(4).fill(n))};
 // Superellipse section over the bonnet, u=0..1 from left to right.
 const arch=(u,w,h,e=.5)=>{const c=-cos(u*PI),s=sin(u*PI);return [w*sign(c)*abs(c)**e,h*max(0,s)**e]};
 // Scoop with a real mouth: rim, tunnel and mesh. l<0 opens towards the windscreen.
 const scoop=({x=0,t,l,w,w1=w*.8,h,rake=.35,col=white,mat=paint,rim=col,rimMat=mat,lift=0,divider=0})=>{
   const dir=sign(l),P=(u,v,k=1,back=0)=>{const H=h*(1-smooth(.12,1,v))+.002,W=mix(w,w1,v),[X,Y]=arch(u,W*k,H*k);return at(t+dt(l*v+dir*(rake*Y*(1-v)+back)),x+X,Y+lift+(k<1?.003:0))};
   skinGrid(m,(u,v)=>P(u,v),16,9,col,mat,p=>[(p[0]-x)*3,1,0]);
   const k=.84,n=16;
   for(let i=0;i<n;i++){const a=i/n,b=(i+1)/n;
     face([P(a,0),P(b,0),P(b,0,k),P(a,0,k)],rim,rimMat,[0,.3,-dir]);
     face([P(a,0,k),P(b,0,k),P(b,0,k,.09),P(a,0,k,.09)],dark,0,[0,-1,0]);
     const c=(a+b)/2,B=u=>{const p=P(u,0,k,.09),q=at(t+dt(dir*.09),x,lift+.004);return [p[0],q[1],q[2]]};face([P(a,0,k,.09),P(b,0,k,.09),B(b),B(a)],'14181c',mesh,[0,0,-dir])}
   for(let i=1;i<=divider;i++){const X=x+w*k*(i/(divider+1)*2-1);face([at(t+dt(dir*.012),X,lift),at(t+dt(dir*.09),X,lift),at(t+dt(dir*(.09+rake*h*.8)),X,lift+h*.80),at(t+dt(dir*(.012+rake*h*.8)),X,lift+h*.80)],rim,rimMat,[1,0,0])}
 };
 // Raised louvre: painted blade, dark opening at its rear edge.
 const louvre=(x,t,w,l=.055,h=.021,col=white,mat=paint)=>{
   const a=at(t,x-w,.004),b=at(t,x+w,.004),c=at(t+dt(l),x+w*.96,h),d=at(t+dt(l),x-w*.96,h),e=at(t+dt(l),x+w*.96,.004),f=at(t+dt(l),x-w*.96,.004);
   const g=at(t+dt(l*1.55),x+w*.96,.0055),i=at(t+dt(l*1.55),x-w*.96,.0055);
   face([a,b,c,d],col,mat);face([d,c,e,f],dark,0,[0,0,1]);face([f,e,g,i],dark,0);face([a,d,f],col,mat,[-1,0,0]);face([b,c,e],col,mat,[1,0,0])
 };
 const pin=(x,t)=>{const p=at(t,x,.004),q=at(t,x,.026);m.tube(p,[p[0],p[1]+.006,p[2]],.024,.022,'aab2b8',metal,14);m.tube(p,q,.006,.006,'d4dade',metal,8);m.tube(at(t,x-.020,.018),at(t,x+.020,.018),.0032,.0032,'d4dade',metal,6)};
 // Rounded opening in the bonnet with a rubber or metal edge.
 const cutout=(t,rx,rl,edge='1a1e22',edgeMat=0,e=.5)=>{
   const n=28,Q=(i,k,h)=>{const a=i/n*TAU,c=cos(a),s=sin(a);return at(t+dt(rl*k*sign(s)*abs(s)**e),rx*k*sign(c)*abs(c)**e,h)},c=at(t,0,.007);
   for(let i=0;i<n;i++){face([c,Q(i,.95,.007),Q(i+1,.95,.007)],dark,0);m.tube(Q(i,1,.008),Q(i+1,1,.008),.011,.011,edge,edgeMat,6,false)}
 };
 // Ring opening with throttle plate or impeller, facing forward.
 const bell=(x,y,z,R,col,mat,depth=.06)=>{
   const n=20,C=(i,r,Z)=>[x+cos(i/n*TAU)*r,y+sin(i/n*TAU)*r,Z];
   for(let i=0;i<n;i++){const o=[cos((i+.5)/n*TAU),sin((i+.5)/n*TAU),0];
     face([C(i,R,z),C(i+1,R,z),C(i+1,R*.93,z-.012),C(i,R*.93,z-.012)],col,mat,[o[0],o[1],-1]);
     face([C(i,R*.93,z-.012),C(i+1,R*.93,z-.012),C(i+1,R*.76,z+.012),C(i,R*.76,z+.012)],col,mat,[-o[0],-o[1],-1]);
     face([C(i,R*.76,z+.012),C(i+1,R*.76,z+.012),C(i+1,R*.70,z+depth),C(i,R*.70,z+depth)],'2a3036',metal,[-o[0],-o[1],0]);
     face([C(i,R*.70,z+depth),C(i+1,R*.70,z+depth),[x,y,z+depth]],'11151a',0,[0,0,-1])}
 };
 if(style===1){
   // Two rows of pressed louvres in recessed black panels.
   for(const s of [-1,1]){
     const X=v=>s*half*mix(.48,.55,v),W=v=>half*mix(.25,.32,v),t=v=>mix(.27,.84,v),Q=(u,v,h)=>at(t(v),X(v)+u*W(v),h);
     for(let i=0;i<8;i++){face([Q(-1,i/8,.006),Q(1,i/8,.006),Q(1,(i+1)/8,.006),Q(-1,(i+1)/8,.006)],dark,mesh);for(const e of [-1,1])m.tube(Q(e,i/8,.006),Q(e,(i+1)/8,.006),.006,.006,'20252a',0,6,false)}
     for(const v of [0,1])m.tube(Q(-1,v,.006),Q(1,v,.006),.006,.006,'20252a',0,6);
     for(let i=0;i<7;i++){const v=(i+.18)/7;louvre(X(v),t(v),W(v)*.90,L*.050,.026)}
   }
 }else if(style===2)scoop({t:.34,l:L*.60,w:min(.25,half*.46),h:.092,rim:'20252a',rimMat:carbon,divider:1});
 else if(style===3)for(const s of [-1,1])scoop({x:s*half*.47,t:.36,l:L*.52,w:half*.26,h:.070,w1:half*.18,rim:'20252a',rimMat:carbon});
 else if(style===4){
   // Cowl dome: rises from the nose and breathes at the windscreen edge.
   const W=v=>half*mix(.34,.52,smooth(0,.7,v)),H=v=>.004+.074*smooth(0,.62,v),t=v=>mix(.14,.93,v);
   skinGrid(m,(u,v)=>{const a=u*2-1;return at(t(v),a*W(v),.002+H(v)*(1-smooth(.62,1,abs(a))))},20,14,white,paint,p=>[p[0]*2,1,0]);
   for(let i=0;i<12;i++){const a=mix(-1,1,i/12),b=mix(-1,1,(i+1)/12),h=u=>.002+H(1)*(1-smooth(.62,1,abs(u)));face([at(t(1),a*W(1),.003),at(t(1),b*W(1),.003),at(t(1),b*W(1),h(b)),at(t(1),a*W(1),h(a))],dark,mesh,[0,0,1])}
   for(const s of [-1,1])for(let i=0;i<3;i++){const v=.52+i*.13,X=q=>s*W(q)*.80,h=q=>.002+H(q)*(1-smooth(.62,1,.80))+.003;m.tube(at(t(v),X(v),h(v)),at(t(v+.08),X(v+.08),h(v+.08)),.010,.010,dark,0,6)}
 }else if(style===5){
   // Flush ducts: narrow throat, shaded ramp, sharp lip at the deep end.
   for(const s of [-1,1]){
     const x=s*half*.46,l=L*.42,W=v=>half*(.045+.20*smooth(.05,.95,v)),P=(u,v,h=.006)=>at(.28+dt(l*v),x+u*W(v),h),n=26;
     for(let i=0;i<n;i++){const a=i/n,b=(i+1)/n,c=mix(.80,.10,smooth(0,.92,(a+b)/2));m.quad(P(-1,a),P(1,a),P(1,b),P(-1,b),tone(white,c),b<.75?paint:0,null,Array(4).fill([0,1,0]));for(const e of [-1,1]){face([P(e,a,.004),P(e,b,.004),P(e*1.10,b,.014),P(e*1.10,a,.014)],'20252a',carbon,[-e,1,0]);face([P(e*1.10,a,.014),P(e*1.10,b,.014),P(e*1.25,b,.003),P(e*1.25,a,.003)],white,paint,[e,1,0])}}
     face([P(-1.10,1,.007),P(1.10,1,.007),P(1.10,1.02,.026),P(-1.10,1.02,.026)],dark,mesh,[0,0,-1]);face([P(-1.10,1.02,.026),P(1.10,1.02,.026),P(1.18,1.20,.003),P(-1.18,1.20,.003)],white,paint);for(const e of [-1,1])face([P(e*1.10,1.02,.026),P(e*1.18,1.20,.003),P(e*1.10,1,.003)],white,paint,[e,.2,0])
   }
 }else if(style===6){
   // Race extractor: wide opening, stepped blades and a lip ahead of it.
   const t0=.40,l=L*.34,W=v=>half*mix(.80,.64,v),P=(u,v,h)=>at(t0+dt(l*v),u*W(v),h);
   for(let i=0;i<10;i++)face([P(i/5-1,0,.007),P(i/5-.8,0,.007),P(i/5-.8,1,.007),P(i/5-1,1,.007)],dark,mesh);
   for(let i=0;i<10;i++){const a=i/5-1,b=a+.2,h=u=>.034*(1-.55*u*u);face([P(a,-.24,.003),P(b,-.24,.003),P(b,0,h(b)),P(a,0,h(a))],'20252a',carbon);face([P(a,0,h(a)),P(b,0,h(b)),P(b,.02,.007),P(a,.02,.007)],dark,0,[0,0,1]);
     for(const v of [.30,.58,.86])face([P(a,v,.030),P(b,v,.030),P(b,v+.17,.008),P(a,v+.17,.008)],'20252a',carbon)}
   for(const s of [-1,1])for(const [a,b,h] of [[-.24,0,.020],[0,1.04,.034]])face([P(s,a,.002),P(s,b,.002),P(s,b,h),P(s,a,a<0?.003:h)],'20252a',carbon,[s,0,0]);
   skinGrid(m,(u,v)=>at(t0+dt(l*mix(-.34,1.18,v)),(u*2-1)*half*mix(.14,.09,v),.004+.044*(1-(u*2-1)**2)*sin(PI*mix(.01,.99,v))**.6),8,8,white,paint,p=>[p[0]*2,1,0])
 }else if(style===7){
   // Bare carbon bonnet with side vents and quick-release pins.
   const W=v=>half*mix(1.0,1.07,smooth(0,1,v));
   skinGrid(m,(u,v)=>{const a=u*2-1;return at(mix(.012,.988,v),a*W(v),.0085+.012*(1-abs(a))**.7*smooth(0,.25,v)*(1-smooth(.85,1,v)))},14,12,'20252a',carbon,up);
   for(const s of [-1,1]){for(let i=0;i<4;i++){const x=s*half*mix(.52,.60,i/3),t=mix(.42,.70,i/3);louvre(x,t,half*.20,L*.055,.040,'20252a',carbon)}pin(s*half*.66,.14)}
 }else if(style===8){
   // Rally bonnet: low intercooler scoop, offset pair of vents, pins.
   scoop({t:.50,l:L*.42,w:min(.33,half*.58),w1:min(.30,half*.52),h:.064,rake:.7,rim:'20252a',rimMat:0,divider:3});
   for(const s of [-1,1]){const x=s*half*.46,t=.27,rx=half*.21,rl=L*.075,n=22,Q=(i,k,h)=>at(t+dt(rl*k*sin(i/n*TAU)),x+rx*k*cos(i/n*TAU),h);
     for(let i=0;i<n;i++){face([at(t,x,.007),Q(i,1,.007),Q(i+1,1,.007)],dark,mesh);m.tube(Q(i,1,.008),Q(i+1,1,.008),.007,.007,'20252a',0,6,false)}
     for(const v of [-.55,-.05,.45]){const w=rx*sqrt(1-v*v)*.94;face([at(t+dt(rl*(v-.02)),x-w,.012),at(t+dt(rl*(v-.02)),x+w,.012),at(t+dt(rl*(v+.20)),x+w,.026),at(t+dt(rl*(v+.20)),x-w,.026)],white,paint)}
     pin(s*half*.80,.12)}
 }else if(style===9){
   // Shaker: the intake sits on the engine and rises through the bonnet.
   const t=.58,rx=min(.25,half*.46),rl=L*.27;cutout(t,rx,rl);
   const H=v=>.125*(1-.55*smooth(.25,1,v)),Z=v=>t+dt(mix(-rl*.80,rl*.86,v)),W=v=>rx*mix(.84,.66,v),P=(u,v,k=1,b=0)=>{const [X,Y]=arch(u,W(v)*k,H(v)*k,.42);return at(Z(v)+dt(b+Y*.28*(1-v)),X,Y+.006)};
   skinGrid(m,(u,v)=>P(u,v),18,10,white,39,p=>[p[0]*3,1,0]);
   for(let i=0;i<18;i++){const a=i/18,b=(i+1)/18,B=(u,v,z)=>{const p=P(u,v,1,0),q=at(Z(v)+dt(z),0,.008);return [p[0],q[1],q[2]]};face([P(a,1),P(b,1),B(b,1,0),B(a,1,0)],white,39,[0,0,1]);face([P(a,0),P(b,0),P(b,0,.90),P(a,0,.90)],'c4ccd2',metal,[0,.2,-1]);face([P(a,0,.90),P(b,0,.90),P(b,0,.90,.05),P(a,0,.90,.05)],dark,0,[0,-1,0]);const D=u=>{const p=P(u,0,.90,.05),q=at(Z(0)+dt(.05),0,.008);return [p[0],q[1],q[2]]};face([P(a,0,.90,.05),P(b,0,.90,.05),D(b),D(a)],'14181c',mesh,[0,0,-1])}
   m.tube(at(Z(0)+dt(.018),-rx*.70,.062),at(Z(0)+dt(.018),rx*.70,.062),.007,.007,'c4ccd2',metal,8);
   for(const s of [-1,1])for(const v of [.35,.85]){const p=P(.5+s*.26,v);m.tube(p,[p[0],p[1]+.010,p[2]],.011,.011,'c4ccd2',metal,8)}
 }else if(style===10){
   // Supercharger: ribbed case, belt drive and a three-throat injector hat.
   const t=.60,rx=min(.23,half*.44),rl=L*.27;cutout(t,rx,rl,'aab2b8',metal);
   const p=at(t,0,0),y=p[1],z=p[2],w=rx*.66,l=rl*.72;
   coachBox(m,0,y-.01,z,w*2,.115,l*2,.030,'9da6ad',metal);for(let i=0;i<7;i++)m.box(0,y+.004,z-l*.80+i*l*.266,w*2+.016,.098,.012,'c4ccd2',metal);
   coachBox(m,0,y+.103,z,w*1.72,.020,l*1.86,.008,'2b3238',0);
   const fz=z-l*.66,hy=y+.118;coachBox(m,0,hy,z+l*.05,w*2.05,.105,l*1.36,.030,white,39);
   for(const x of [-1,0,1]){bell(x*w*.66,hy+.054,fz-.022,w*.315,'d4dade',metal);m.tube([x*w*.66-w*.20,hy+.054,fz+.010],[x*w*.66+w*.20,hy+.054,fz+.010],.004,.004,'d4dade',metal,6)}
   const bz=z-l-.030,ring=(cy,R)=>{m.tube([-.02,cy,bz-.022],[-.02,cy,bz+.022],R,R,'c4ccd2',metal,18);m.tube([-.02,cy,bz-.028],[-.02,cy,bz-.020],R*.42,R*.42,'3a4249',metal,12)};
   ring(y+.055,.052);for(const s of [-1,1])face([[-.02+s*.055,y+.055,bz-.018],[-.02+s*.055,y+.055,bz+.018],[-.02+s*.066,y-.02,bz+.018],[-.02+s*.066,y-.02,bz-.018]],'111417',0,[s,0,0]);
   for(const s of [-1,1])m.tube([s*(w+.010),y+.018,z-l*.8],[s*(w+.010),y+.018,z+l*.8],.009,.009,'b8323a',metal,8)
 }else if(style===11){
   // Big single turbo through the bonnet with a side dump pipe.
   const t=.56,rx=min(.25,half*.46),rl=L*.25;cutout(t,rx,rl,'aab2b8',metal);
   const p=at(t,-rx*.16,0),x=p[0],y=p[1]+.070,z=p[2],R=min(.088,rx*.40),n=22;
   // Compressor snail grows towards its outlet.
   for(let i=0;i<n;i++){const a=i/n*TAU*.92-.5,b=(i+1)/n*TAU*.92-.5,r=k=>mix(.020,.034,k/n),c=(q,k)=>[x+cos(q)*(R+r(k)*.35),y+sin(q)*(R+r(k)*.35),z-.030];m.tube(c(a,i),c(b,i+1),r(i),r(i+1),'c4ccd2',metal,10,i===n-1)}
   bell(x,y,z-.085,R*.86,'d4dade',metal,.055);m.tube([x,y,z-.075],[x,y,z-.01],R*.90,R*.98,'aab2b8',metal,20,false);
   for(let i=0;i<9;i++){const a=i/9*TAU,b=a+.42;face([[x+cos(a)*R*.14,y+sin(a)*R*.14,z-.050],[x+cos(a)*R*.56,y+sin(a)*R*.56,z-.050],[x+cos(b)*R*.56,y+sin(b)*R*.56,z-.036],[x+cos(b)*R*.14,y+sin(b)*R*.14,z-.036]],'aab2b8',metal,[0,0,-1])}m.tube([x,y,z-.072],[x,y,z-.04],R*.06,R*.16,'d4dade',metal,10);
   m.tube([x,y,z-.01],[x,y,z+.055],R*.62,R*.62,'5b646b',metal,16);m.tube([x,y,z+.045],[x,y,z+.125],R*.98,R*.86,'6b5a4c',metal,20);
   // Dump pipe with heat colours, cut open at the end.
   const q=[[x+R*.5,y,z+.09],[x+R*1.5,y+.006,z+.082],[x+R*2.1,y+.030,z+.070],[x+R*2.45,y+.085,z+.060]],cols=['6b5a4c','7d6a78','8f98a8'];for(let i=0;i<3;i++){m.tube(q[i],q[i+1],.036,.036,cols[i],metal,14,false);if(i)m.ellipsoid(...q[i],.072,.072,.072,cols[i],metal,14,8)}
   {const a=q[2],b=q[3],d=norm(vsub(b,a)),e=[b[0]-d[0]*.004,b[1]-d[1]*.004,b[2]-d[2]*.004];m.tube(e,[b[0]+d[0]*.001,b[1]+d[1]*.001,b[2]+d[2]*.001],.030,.030,dark,0,14)}
 }
}
// Features that belong to one of the v116 designs.
function newCarDetails(m,id,D,c){
 const {panel,widthAt,topAt,endShape,hoodPoint,glassPoint,nose,tail,front,back,wb,shape,trim}=c,paint=8,trimPaint=40,black='1b1f25';
 // Point on the side of the body at height y.
 const skinAt=(s,z,y)=>{const p=panel(clamp(z,nose+.002,tail-.002),s);for(let k=0;k<5;k++)if(y<=p[k+1][1]){const f=clamp((y-p[k][1])/max(.001,p[k+1][1]-p[k][1]));return [mix(p[k][0],p[k+1][0],f),max(y,p[0][1]),mix(p[k][2],p[k+1][2],f)]}return p[5]};
 // Height of the bodywork above a point, shoulders included.
 const skinTop=(z,x)=>{const p=panel(clamp(z,nose+.02,tail-.02),1),u=abs(x);for(let k=8;k>3;k--)if(u<=p[k-1][0])return mix(p[k][1],p[k-1][1],clamp((u-p[k][0])/max(.001,p[k-1][0]-p[k][0])));return p[3][1]};
 const patch=(s,pts,lift,col,mat)=>{const q=pts.map(([z,y])=>{const p=skinAt(s,z,y);return [p[0]+s*lift,p[1],p[2]]});q.length===3?m.tri(...q,col,mat):m.quad(...q,col,mat,null,Array(4).fill([s,.12,0]))};
 for(const s of [-1,1]){
   // Wheel arch flares: round and muscular or folded from flat plates.
   for(const axle of [-wb,wb]){
     const R=.445*(axle<0?shape.frontWheelScale:shape.rearWheelScale)+.004,n=D.flareStyle?6:20,e=D.flare,wide=D.flareStyle?.085:.150,cy=.36*(axle<0?shape.frontWheelScale:shape.rearWheelScale);
     const ang=u=>mix(-.18,PI+.18,u),at=(u,r)=>{const a=ang(u);return [axle-cos(a)*r,max(.17,cy+sin(a)*r)]};
     const P=(u,v)=>{const r=R+wide*(1-v),[z,y]=at(u,r),b=skinAt(s,z,clamp(y,.18,topAt(z)-.05)),f=D.flareStyle?min(1,v*2.4):sin(min(1,v*1.25)*PI/2),end=smooth(0,.10,u)*smooth(0,.10,1-u);return [b[0]+s*(-.006+(e+.006)*f*(.35+.65*end)),y,z+(b[2]-clamp(z,nose+.002,tail-.002))]};
     if(D.flareStyle)for(let i=0;i<n;i++)for(const [v0,v1] of [[0,.42],[.42,1]])m.quad(P(i/n,v0),P((i+1)/n,v0),P((i+1)/n,v1),P(i/n,v1),v0?'e6e8ea':'ffffff',paint);
     else skinGrid(m,P,n,6,'ffffff',paint,()=>[s,.25,0]);
     keiWheelHouse(m,s,axle,R-.004,cy,z=>abs(panel(clamp(z,nose+.01,tail-.01),s)[0][0])-.004,c.width-.40,24,(z,x)=>skinTop(z,x)-.022);
     // Dark return into the wheel house.
     for(let i=0;i<n;i++){const a=P(i/n,1),b=P((i+1)/n,1),I=p=>[p[0]-s*(e+.10),p[1],p[2]];m.quad(a,b,I(b),I(a),'14171b',0)}
   }
 }
 const dark=(z,x,w,l,d=.008,col=black,mat=0)=>m.quad(hoodPoint(z-l,x-w,d),hoodPoint(z-l,x+w,d),hoodPoint(z+l,x+w,d),hoodPoint(z+l,x-w,d),col,mat);
 const zh=t=>mix(nose+.16,front-.10,t);
 if(id===14){
   // Twin ram-air ducts, roof vent, mud flaps and a lamp-black bonnet vents.
   for(const s of [-1,1]){
     if(c.hood){const X=s*.30,z0=zh(.30),z1=zh(.86),H=.070,P=(u,z,h)=>hoodPoint(z,X+u*.13,h);
     m.quad(P(-1,z0,.006),P(1,z0,.006),P(1,z0+.03,H),P(-1,z0+.03,H),'0e1114',55);m.quad(P(-1,z0+.03,H),P(1,z0+.03,H),P(.8,z1,.008),P(-.8,z1,.008),'ffffff',paint);
     for(const e of [-1,1])m.tri(P(e,z0,.006),P(e,z0+.03,H),P(e*.8,z1,.008),'eceef0',paint)}
     m.box(s*(c.width+.01),.10,wb+.47,.20,.26,.018,'20242a');m.box(s*(c.width+.01),.12,-wb+.47,.18,.20,.018,'20242a');
     
   }
   coachBox(m,0,c.roof+.028,-.02,.34,.075,.30,.03,'ffffff',39);m.box(0,c.roof+.045,-.176,.27,.042,.012,'0e1114')
 }else if(id===15){
   // Full-width dark visor, stepped side intakes, flush rear deck fins.
   for(const s of [-1,1]){
     // Intake in small cells, so that it stays above the folded flank.
     const I=[[.40,.47],[.98,.42],[.98,.74],[.62,.70]],q=(u,v)=>[0,1].map(k=>mix(mix(I[0][k],I[1][k],u),mix(I[3][k],I[2][k],u),v));
     for(let a=0;a<8;a++)for(let b=0;b<8;b++)patch(s,[q(a/8,b/8),q((a+1)/8,b/8),q((a+1)/8,(b+1)/8),q(a/8,(b+1)/8)],.010,'15181c',55);
     for(let i=0;i<4;i++)for(let b=0;b<6;b++){const E=(e,v)=>[mix(.50+e*.035+i*.115,.565+e*.035+i*.105,v),mix(.50,.70,v)];patch(s,[E(0,b/6),E(1,b/6),E(1,(b+1)/6),E(0,(b+1)/6)],.020,'ffffff',paint)}
     const Z=[back-.95,back-.30,tail-.05];for(let i=0;i<2;i++){const f=z=>[s*(widthAt(z)*.86),topAt(z)+.012,z],h=[.03,.10,.035],a=f(Z[i]),b=f(Z[i+1]);if(Z[i]<back-.5)continue;m.quad(a,b,[b[0]-s*.02,b[1]+h[i+1],b[2]],[a[0]-s*.02,a[1]+h[i],a[2]],'ffffff',paint);m.quad([a[0]-s*.05,a[1],a[2]],[b[0]-s*.05,b[1],b[2]],[b[0]-s*.03,b[1]+h[i+1],b[2]],[a[0]-s*.03,a[1]+h[i],a[2]],'e2e4e6',paint)}
     if(c.hood)for(let i=-1;i<3;i++)i<0?dark(zh(.62),s*.34,.17,.10):dark(zh(.62)-.065+i*.065,s*.34,.17,.012,.016,'5d646b',10)
   }
   const e=z=>endShape(0,nose);for(let i=0;i<12;i++){const x=u=>mix(-.95,.95,u)*c.faceW,P=(u,y,d)=>[x(u),y,endShape(x(u),nose)-d];m.quad(P(i/12,.445,.034),P((i+1)/12,.445,.034),P((i+1)/12,.555,.026),P(i/12,.555,.026),'14171b',0)}
 }else if(id===16){
   // Slim belt stripe that steps up at the door, offset bonnet bulge.
   const X=-.20,z0=zh(.18),z1=zh(.98),B=(u,z,h)=>hoodPoint(z,X+u*.17,h);
   if(c.hood){m.quad(B(-1,z0,.004),B(1,z0,.004),B(.8,z0+.10,.030),B(-.8,z0+.10,.030),'ffffff',39);m.quad(B(-.8,z0+.10,.030),B(.8,z0+.10,.030),B(.8,z1,.034),B(-.8,z1,.034),'ffffff',39);for(const e of [-1,1])m.quad(B(e,z0,.004),B(e*.8,z0+.10,.030),B(e*.8,z1,.034),B(e,z1,.004),'eceef0',39)}
 }else if(id===17){
   // Deep bonnet extractor, door blades, roof fin and gold centre line.
   for(const s of [-1,1]){
     if(c.hood)for(let i=0;i<5;i++)dark(zh(.36)+i*.085,s*(.40-.03*i),.16-.012*i,.024,.010);
     for(let i=0;i<3;i++)patch(s,[[-wb+.60+i*.10,.42],[-wb+.64+i*.10,.42],[-wb+.70+i*.10,.72],[-wb+.66+i*.10,.72]],.014,black,55);
   }
   wingPlate(m,0,[[.42,c.roof+.02],[.70,c.roof+.01],[.70,c.roof+.10],[.62,c.roof+.12]],.018,black,0,0,false)
 }else{
   // Long power dome with side slots, louvred rear window, body-side spear.
   const z0=zh(.10),z1=zh(1),B=(u,t,h)=>{const z=mix(z0,z1,t);return hoodPoint(z,u*mix(.30,.40,t),h)};
   const lift=.058;if(c.hood)m.quad(B(-1,0,.004),B(1,0,.004),B(.8,.13,lift),B(-.8,.13,lift),'ffffff',39);if(c.hood)m.quad(B(-.8,.13,lift),B(.8,.13,lift),B(.84,1,lift*.75),B(-.84,1,lift*.75),'ffffff',39);
   for(const s of [-1,1]){
     if(c.hood){m.quad(B(s,0,.004),B(s*.8,.13,lift),B(s*.84,1,lift*.75),B(s,1,.004),'e9ebed',39);
     for(let i=0;i<3;i++){const t=.55+i*.11;m.quad(B(s*.90,t,lift*.52),B(s*.90,t+.075,lift*.50),B(s*.84,t+.075,lift*.86),B(s*.84,t,lift*.90),'0e1114',0)}}
     for(let i=0;i<3;i++)patch(s,[[-wb+.56+i*.075,.55],[-wb+.595+i*.075,.55],[-wb+.625+i*.075,.68],[-wb+.59+i*.075,.68]],.008,black,0)
   }
   for(let i=0;i<6;i++){const v=.10+i*.145,a=glassPoint(-.84,v,5,6),b=glassPoint(.84,v,5,6),d=glassPoint(.84,v+.12,5,6),e=glassPoint(-.84,v+.12,5,6),up=(p,h)=>[p[0],p[1]+h,p[2]];m.quad(up(a,.012),up(b,.012),up(d,.050),up(e,.050),'1f2329',0);m.quad(up(e,.050),up(d,.050),up(d,.004),up(e,.004),'0f1215',0)}
 }
}
function buildCar(id,parts,police=false){
 if(isPickup(id))return buildKeiPickup(id,parts);
 const D=bodyDesign(id),folded=id===5||!!D?.sharp,m=new Mesh(),wheelbase=D?.base??models[id].base,wb=wheelbase*.5;
 const width=D?.w??[1.006,.965,1.045,.89,.985,.963,.925,.925,.865,1.025,.88,.86][id];
 const tail=D?.tail??[2.245,2.03,2.356,1.91,2.085,2.18,2.125,2.23,1.96,2.26,1.68,1.67][id],nose=D?.nose??[-2.27,-2.084,-2.362,-2.13,-2.18,-2.19,-2.115,-2.21,-2.09,-2.31,-1.70,-1.71][id],roof=D?.roof??[1.381,1.535,1.31,1.24,1.48,1.22,1.30,1.47,1.46,1.365,1.565,1.185][id];
 const wbColor='ffffff',down=parts.susp*.014;
 const front=D?.front??[-.98,-1.035,-1.16,-.91,-1.12,-1.18,-1.06,-1.02,-1.15,-1.03,-1.03,-.83][id],back=D?.back??[1.515,1.815,1.894,1.42,1.75,1.94,1.52,1.35,1.89,1.52,1.54,.96][id];
 const paint=8,glass=9,accent=39,trimPaint=40,shape=vehicleShape(id,parts);
 const frontHeight=D?.fh??[.87,.87,.805,.765,.92,.775,.78,.87,.82,.89,.78,.69][id],rearHeight=D?.rh??[.965,1.03,.965,.83,.99,.895,.99,.94,.99,.96,.98,.77][id];
 // Individual body cross-sections: nose taper, waist, fender shoulder,
 // crown and sill depth. The classic wedge retains its sharp profile.
 const design=D?.design||[
   [.105,.096,.072,.030,.055,.085], [.070,.044,.045,.042,.041,.105],
   [.16,.115,.098,.047,.080,.095], [.075,.087,.038,.019,.035,.065],
   [.053,.037,.021,.035,.070,.126], [.040,.045,.018,.010,.009,.046],
   [.128,.086,.102,.027,.055,.073], [.069,.072,.062,.033,.064,.094],
   [.087,.035,.046,.033,.045,.088], [.075,.063,.068,.039,.089,.113],[.065,.035,.028,.043,.042,.09],[.14,.14,.068,.055,.065,.087]
 ][id];
 const [noseTaper,tailTaper,waist,hoodCrown,bulge,shoulder]=design;
 function topAt(z){
   if(D)return z<front?mix(D.nh,D.fh,clamp((z-nose)/(front-nose))**D.hp):z>back?mix(D.rh,D.th,clamp((z-back)/(tail-back))):mix(D.fh,D.rh,clamp((z-front)/(back-front)));
   if(id===5)return z<front?mix(.644,.803,clamp((z-nose)/(front-nose))):mix(.803,.879,clamp((z-front)/(tail-front)));
   const drop=[.155,.102,.188,.096,.09,.095,.164,.115,.115,.165,.085,.154][id];
   const hood=mix(frontHeight-drop,frontHeight+.012,smooth(nose,front,z));
   const deck=mix(rearHeight+.028,rearHeight-.088,smooth(back-.18,tail,z));
   return z<front?hood:z>back?deck:mix(hood,deck,smooth(front,back,z))+.025*sin(PI*clamp((z-front)/(back-front)));
 }
 const widthAt=z=>width-noseTaper*smooth(front,nose,z)-tailTaper*smooth(back-.3,tail,z)-waist*Math.exp(-z*z*2.1)+bulge*.45*Math.exp(-((abs(z)-wb)**2)/.135);
 const turn=D?.turn??[.18,.13,.21,.115,.115,.035,.19,.145,.12,.185,.096,.18][id];
 const endShape=(x,z)=>{
   const dist=min(z-nose,tail-z),frontEnd=z<0,amount=frontEnd?turn:turn*.68;
   return z+(frontEnd?1:-1)*amount*(1-smooth(0,.31,dist))*(abs(x)/max(.1,widthAt(z)))**3
 };
 const panel=(z,s)=>{
   const w=widthAt(z),t=topAt(z),wh=abs(abs(z)-wb),axleScale=z<0?shape.frontWheelScale:shape.rearWheelScale,ar=(id===5?.402:.445)*axleScale;
   const outer=ar+.055*axleScale,arch=wh<ar?.36*axleScale+sqrt(max(0,ar*ar-wh*wh)):mix(.17,.36*axleScale,1-smooth(ar,outer,wh));
   const bot=max(.150,arch)+down,crest=max(t,bot+.058),fender=bulge*Math.exp(-((abs(z)-wb)**2)/.13);
   const door=Math.exp(-z*z*1.9),sculpt=D?.sculpt??(id===5?.008:[.039,.025,.052,.016,.038,.007,.047,.031,.021,.050,.017,.035][id]);
   const ridge=id===5?.006:bulge*.23,hip=fender+ridge*smooth(.22,wb,z);
   // Inset lower rocker, concave door surface and broad muscular shoulder.
   // End panels curl into the bumper, keeping the wheel openings in place.
   const point=(x,y)=>[s*x,y,endShape(x,z)];
   return [point(w-.081,bot),point(w-.023-sculpt*.42*door,max(bot+.010,.27)),
    point(w-.012-sculpt*door,max(bot+.020,t-.28)),point(w+hip*.32,max(bot+.030,t-.145)),
    point(w-.018+hip*.30,max(bot+.046,t-shoulder*.46)),
    point(w-shoulder,crest),point(w*.69,t+hoodCrown*.42+fender*.13),
    point(w*.32,t+hoodCrown*.92),point(0,t+hoodCrown)];
 };
 // Nonuniform tessellation follows the circular wheel opening, with extra
 // sections at corners and along the hood/deck instead of rectangular slabs.
 let zs=[nose,nose+.045,nose+.10,nose+.19,front-.11,front,-.66,-.42,-.18,.08,.31,.62,back,tail-.19,tail-.10,tail-.045,tail];
 for(const s of [-1,1]){
   const scale=s<0?shape.frontWheelScale:shape.rearWheelScale,ar=(id===5?.402:.445)*scale;
   zs.push(s*wb-ar-.055*scale,s*wb+ar+.055*scale);
   for(let i=0;i<=28;i++)zs.push(s*wb-ar*cos(PI*i/28))
 }
 zs=zs.filter(x=>x>=nose&&x<=tail).sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>.002);
 const edge=(p,i)=>norm(vsub(p[clamp(i+1,0,p.length-1)],p[clamp(i-1,0,p.length-1)]));
 for(let s of [-1,1]){
   const panels=zs.map(z=>{
     const p=panel(z,s);if(folded)return p;
     const out=[];for(let k=0;k<p.length-1;k++){
       const a=p[max(0,k-1)],b=p[k],c=p[k+1],d=p[min(p.length-1,k+2)],mid=b.map((v,i)=>mix(v,c[i],.5));
       out.push(b,mid.map((v,i)=>i===2||k<1?v:v+clamp((b[i]+c[i]-a[i]-d[i])*.046,-.013,.013)))
     }out.push(p.at(-1));return out
   });
   const normal=(j,k)=>{
     let u=edge(panels[j],k),v=vsub(panels[min(panels.length-1,j+1)][k],panels[max(0,j-1)][k]);
     if(k===0)u=[0,1,0];
     return norm(cross(u,v)).map(x=>x*s)
   };
   for(let j=1;j<panels.length;j++){
     const a=panels[j-1],b=panels[j];
     for(let k=0;k<a.length-1;k++){
       const zone=folded?k:floor(k/2);const face=[a[k],b[k],b[k+1],a[k+1]],ns=[normal(j-1,k),normal(j,k),normal(j,k+1),normal(j-1,k+1)];
       // Explicit outward normals for both sides, including faceted retro panels.
       if(folded&&k<6){let n=norm(cross(vsub(a[k+1],a[k]),vsub(b[k],a[k]))).map(x=>x*s);ns.fill(n)}
       m.quad(...face,tone(wbColor,zone===0?.78:zone===1?.95:1),zone>=5?accent:zone<=(D?.two||0)?trimPaint:paint,null,ns)
     }
     if(a[0][1]>.265&&b[0][1]>.265){
       const inside=p=>[s*(widerInner(p[2])),p[1]-.015,p[2]];
       m.quad(a[0],b[0],inside(b[0]),inside(a[0]),rubber);
       m.tube(a[0],b[0],parts.kit?.018:.010,parts.kit?.018:.010,parts.kit?trim:'eeeeee',parts.kit?0:paint,6,false)
     }
   }
   function widerInner(z){return widthAt(z)-.25}
   for(let z of [nose,tail]){
     const p=panel(z,s),dir=z<0?-1:1,n=[0,0,dir],core=[0,.41,z];
     const outline=[[0,p[0][1],z],...p];
     for(let i=0;i<outline.length-1;i++){
       const q=outline[i],r=outline[i+1],radius=widthAt(z),amount=z<0?turn:turn*.68;
       const point=(v,t)=>{const x=mix(0,v[0],t);return [x,mix(.41,v[1],t),endShape(x,z)]};
       const normal=v=>norm([3*amount/radius*(v[0]/radius)*abs(v[0]/radius),0,dir]);
       const col=tone(wbColor,i===0?.81:1),mat=i>=6?accent:paint;
       for(let k=1;k<=4;k++){
         const a=point(q,k/4),b=point(r,k/4),c=point(r,(k-1)/4),d=point(q,(k-1)/4);
         if(k===1)m.tri(a,b,core,col,mat,[normal(a),normal(b),n]);
         else m.quad(a,b,c,d,col,mat,null,[normal(a),normal(b),normal(c),normal(d)])
       }
     }
   }
   // All skirt and flare roots are sampled from the actual shell at
   // the same longitudinal position. No separate floating widebody plates.
   const kitStart=m.data.length,fit=kitFit[id]||D.kit,kit=parts.kit||0,kw=tuneValue(parts,'kitWidth')/100*fit[1],kh=tuneValue(parts,'kitHeight')/100,kl=tuneValue(parts,'kitLength')/100,ko=tuneValue(parts,'kitOffset')/100;
   const K=[null,[.046,.07,0],[.083,.087,1],[.061,.05,2],[.117,.10,3],[.058,.095,4],[.092,.055,5],[.128,.13,6],[.104,.09,7],[.040,.045,8],[.155,.12,9],[.076,.07,10],[.050,.08,11],[.125,.15,12],[.190,.16,13]][kit]||null;
   const skirtHalf=(wb-.43)*kl*fit[0],skirtMid=clamp(ko,-.13,.13),z0=max(-wb+.22,skirtMid-skirtHalf),z1=min(wb-.22,skirtMid+skirtHalf);
   const root=z=>{const c=panel(z,s);return [mix(c[0][0],c[1][0],.60)-s*.026,max(.175,c[0][1]),z]};
   const skirt=(z,k)=>{
     const p=root(z),lip=(K?K[0]*kw:.035),shape=(1-fit[4])*.47+(.53+fit[4]*.47)*sin(PI*clamp((z-z0)/(z1-z0)))**(.35+fit[4]*.60);
     const y=clamp(.17-fit[2]*.045+(K?kh:0),.082,.21),x=abs(p[0]);
     return k===0?[p[0],p[1]+.075,z]:k===1?p:k===2?[s*(x+lip*shape),y+.055,z]:[s*(x+lip*shape),y,z]
   };
   const count=K?10+K[2]%5:8;
   for(let j=0;j<count;j++){
     const a=mix(z0,z1,j/count),b=mix(z0,z1,(j+1)/count);
     for(let k=0;k<3;k++)m.quad(skirt(a,k),skirt(b,k),skirt(b,k+1),skirt(a,k+1),k===2?'303640':'ffffff',k===2?0:trimPaint);
   }
   for(const z of [z0,z1])m.quad(skirt(z,0),skirt(z,1),skirt(z,3),skirt(z,2),'ffffff',trimPaint);
   if(K){
     const [flare,lift,type]=K;
     const sections=18+type%5*2;
     for(const axle of [-wb,wb])for(let j=0;j<sections;j++){
       const p=(n,k)=>{
         const R=(id===5?.402:.445)*(axle<0?shape.frontWheelScale:shape.rearWheelScale)*fit[0],t=n*PI/sections,z=axle+cos(t)*R,skin=panel(z,s),base=skin[0],upper=skin[1];
         const f=sin(t),span=flare*kw*(.35+.65*f),Y=base[1]+lift*f+kh*f;
         if(k===0)return [base[0]-s*.018,base[1]+.025,z];
         if(k===1)return [base[0]+s*span,Y,z];
         if(k===2)return [base[0]+s*span*.72,Y+.055,z];
         return [skin[2][0]-s*.012,skin[2][1],z]
       };
       for(let k=0;k<3;k++)m.quad(p(j,k),p(j+1,k),p(j+1,k+1),p(j,k+1),'ffffff',k===1&&type%4===1?trimPaint:paint);
       if(type%3===1&&j%4===0){const q=p(j,2);m.ellipsoid(q[0]+s*.006,q[1],q[2],.008,.012,.012,polished,10,6,3)}
     }
     for(const end of [nose+.22,tail-.22]){
       const c=panel(end,s),x=abs(c[1][0]),y=max(.16,c[0][1]+.035+kh),d=end<0?-1:1;
       const A=[s*(x-.10),y+.09,end-d*.14],B=[s*(x-.012),y+.06,end+d*.08],C=[s*(x+flare*kw*.65),y,end+d*(.09+lift)*fit[3]],D=[s*(x-.10),y,end-d*.09];
       m.quad(A,B,C,D,'ffffff',trimPaint);
       const E=[C[0]-s*.018,C[1]-.038,C[2]-d*.035],F=[D[0],D[1]-.025,D[2]],G=[B[0]-s*.015,B[1]-.035,B[2]];
       m.quad(D,C,E,F,'30353d',0);m.quad(B,G,E,C,'ffffff',trimPaint);m.tri(A,D,F,'343a41',0);m.quad(F,E,G,A,'30353d',0);
       if(type>=8)for(let n=0;n<type%3+1;n++)m.tube([s*(x-.12),y+.12+n*.038,end-d*.10],[s*(x+.006),y+.12+n*.038,end+d*.08],.009,.009,'252b33',0,5,false);
     }
   }
   markVehiclePart(m,'bodykit',kitStart);
   // Fit panel seams and handles to the curved skin rather than a fixed plane.
   const skin=(z,y,offset=.004)=>{
     const pp=panel(z,s);
     for(let k=0;k<5;k++)if(y>=pp[k][1]&&y<=pp[k+1][1]){
       const f=clamp((y-pp[k][1])/max(.001,pp[k+1][1]-pp[k][1]));
       return [mix(pp[k][0],pp[k+1][0],f)+s*offset,y,mix(pp[k][2],pp[k+1][2],f)]
     }
     return [pp[4][0]+s*offset,clamp(y,pp[0][1],pp[4][1]),z]
   };
   const four=id===1||id===4||id===7||!!D?.four,doorEnds=four?[-.78,.11,.86]:[-.78,.69];
   for(let z of doorEnds){
     const hi=topAt(z)-.105,lo=.32;
     for(let i=0;i<6;i++)m.tube(skin(z,mix(lo,hi,i/6)),skin(z,mix(lo,hi,(i+1)/6)),.0028,.0028,'343a44',0,4,false);
   }
   for(const z of four?[-.07,.68]:[.47]){
     const y=topAt(z)-.15,p=skin(z-.078,y,.010),q=skin(z+.078,y,.010);
     const at=(u,v,d)=>skin(z+u*.091,y+v*.022,d);
     m.quad(at(-1,-.50,.007),at(1,-.50,.007),at(1,.50,.007),at(-1,.50,.007),'252c35',0);
     m.quad(at(-.84,-.14,.014),at(.82,-.14,.014),at(.91,.46,.012),at(-.95,.46,.012),id===5?'88949d':'e4e7e9',id===5?10:paint);
     m.tube(at(-.77,.38,.014),at(.80,.38,.014),.003,.003,'c6cdd2',10,6,false)
   }
   if(s===1&&id!==5){
     let z=min(tail-.50,wb+.26),y=topAt(z)-.095;
     const p=skin(z,y,.007);
     m.ellipsoid(p[0],p[1],z,.010,.047,.055,'d8dce0',paint,14,6)
   }
   const mz=front+.25,my=topAt(mz)+.12,mx=widthAt(mz)+.075,retro=id===5||id===3||id===6||folded;
   const mount=skin(mz,topAt(mz)-.05,.005);
   m.tube(mount,[s*mx,my,mz-.04],.038,.030,trim,0,8);
   sculptMirror(m,s,mx+(isKei(id)?.012:.035),my+.018,mz-.07,retro,8,isKei(id)?.74:1);
   if(isKei(id))for(const axle of [-wb,wb]){
     const scale=axle<0?shape.frontWheelScale:shape.rearWheelScale;
     keiWheelHouse(m,s,axle,.445*scale,.36*scale+down,z=>abs(panel(z,s)[0][0])-.004,width-.36)
   }
   // Tapered outer bumper returns blend into the fenders (no square blocks).
   for(const z of [tail-.247,nose+.238]){
     const direction=z<0?-1:1,span=widthAt(z),P=(x,y,d)=>[s*x,y,z+direction*d];
     const a=P(span-.18,.15,-.19),b=P(span-.015,.15,-.08),c=P(span-.045,.15,.115),d=P(span-.19,.15,.18);
     const upper=p=>[p[0]-s*.028,p[1]+.12,p[2]];
     for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])m.quad(p,q,upper(q),upper(p),'eeeeee',trimPaint);
     m.quad(upper(a),upper(b),upper(c),upper(d),'eeeeee',paint)
   }
 }
 // Ends behind the curved nose; its square corners used to show below the lamps.
 m.box(0,.13,.10,1.46,.153,tail-nose-.246,trim);
 for(let i=0;i<16;i++){
   const P=(k,y,z)=>{const x=(k/8-1)*widthAt(nose)*.94;return [x,y,endShape(x,nose)+z]};
   m.quad(P(i,.115,-.025),P(i+1,.115,-.025),P(i+1,.177,-.018),P(i,.177,-.018),trim,0);
   m.quad(P(i,.115,-.025),P(i,.115,.22),P(i+1,.115,.22),P(i+1,.115,-.025),trim,0)
 }
 // Sculpted bumper with bevelled openings, air curtains and model-specific grilles.
 const intake=(x,y,w,h,z,style=0)=>{
   const rim=(u,v,scale,d)=>{const X=x+u*w*scale;return [X,y+v*h*scale,z+d+endShape(X,nose)-nose]};
   const poly=[[-.5,-.32],[-.38,-.5],[.38,-.5],[.5,-.32],[.5,.32],[.38,.5],[-.38,.5],[-.5,.32]];
   for(let i=0;i<8;i++){
     let j=(i+1)%8,a=poly[i],b=poly[j];
     m.quad(rim(...a,1.10,.012),rim(...b,1.10,.012),rim(...b,1,-.012),rim(...a,1,-.012),'c6cacf',trimPaint);
     m.quad(rim(...a,1,-.012),rim(...b,1,-.012),rim(...b,.92,-.025),rim(...a,.92,-.025),'2a2d35');
     m.tri(rim(...a,.92,-.025),rim(...b,.92,-.025),[x,y,z-.025+endShape(x,nose)-nose],style===1?'363c46':'25272d',55,[[0,0,-1],[0,0,-1],[0,0,-1]])
   }
   if(style===1)for(let k=-1;k<=1;k++)for(let i=0;i<8;i++){
     const a=rim(mix(-.41,.41,i/8),k*.23,1,-.029),b=rim(mix(-.41,.41,(i+1)/8),k*.23,1,-.029);
     m.tube(a,b,.006,.006,'666c74',10,5,false)
   }
 };
 const faceW=widthAt(nose);
 const spec=D?.grille||[
   [.91,.205,.58,.105,0],[.77,.20,.52,.095,1],[1.20,.23,.46,.075,0],
   [.99,.16,.62,.08,1],[1.09,.25,.63,.12,1],[1.21,.12,.45,.06,1],
   [.82,.205,.67,.085,0],[.93,.19,.54,.105,0],[.80,.19,.46,.085,1],[1.28,.245,.70,.155,1],[.80,.14,.48,.105,1],[.68,.15,.44,.076,0]
 ][id];
 // Wrap the lower bumper around the nose with shallow, rounded corners.
 for(let i=0;i<18;i++){
   const pts=(j,h)=>{const u=j/9-1,edge=abs(u),x=faceW*u*(h?.96:.88);return [x,h?.377:.174,endShape(x,nose)-.027+(h?.012:0)]};
   const a=pts(i,0),b=pts(i+1,0),c=pts(i+1,1),d=pts(i,1),n=u=>norm([u*.38,0,-1]);
   const lip=p=>[p[0]*.99,p[1]+.036,p[2]-.019],shoulder=p=>[p[0]*.997,p[1]-.045,p[2]-.015];
   m.quad(a,b,lip(b),lip(a),'d2d8dd',trimPaint,null,[n(i/9-1),n((i+1)/9-1),n((i+1)/9-1),n(i/9-1)]);
   m.quad(lip(a),lip(b),shoulder(c),shoulder(d),'f1f2f3',paint,null,[n(i/9-1),n((i+1)/9-1),n((i+1)/9-1),n(i/9-1)]);
   m.quad(shoulder(d),shoulder(c),c,d,'f1f2f3',paint);
 }
 intake(0,.272,spec[0],spec[1],nose-.067,spec[4]);
 intake(0,min(.61,topAt(nose)-.083),spec[2],spec[3],nose-.021,spec[4]);
 for(const side of [-1,1]){
   const x=side*(faceW*.71);
   if(id!==5&&id!==3)intake(x,.303,min(.33,faceW*.55),id===4?.19:.135,nose-.045,id===4?1:0);
   else m.box(x,.296,endShape(x,nose)-.034,.21,.028,.022,'bd9862',10);
   if(!parts.splitter)m.box(side*faceW*.71,.192,endShape(side*faceW*.71,nose)-.034,.18,.021,.033,'b4b7bb',trimPaint);
 }
 // A single fitted lamp assembly per side, with actual replacement optics.
 const headStart=m.data.length,lampAnchors=[],lampSize=tuneValue(parts,'lampSize')/100;
 const lampSpec=D?.lamp||[[.60,.64,.53,.157],[.57,.64,.50,.18],[.62,.60,.58,.13],[.52,.55,.48,.14],[.69,.74,.57,.22],[.60,.49,.60,.15],[.56,.59,.54,.15],[.57,.63,.54,.22],[.53,.59,.51,.17],[.642,.67,.56,.188],[.58,.59,.42,.24],[.56,.485,.45,.18]][id];
 const mode=frontOpticMode(id,parts);
 for(const side of [-1,1]){
   const [cx,cy,bw,bh]=lampSpec,x=side*cx*(D?1:width/([1.006,.965,1.045,.89,.985,.963,.925,.925,.865,1.025,.88,.86][id])),
     w=max(.16,min(bw*lampSize,2*(widthAt(nose)-abs(x)-.055))),h=min(bh*lampSize,.27),y=clamp(cy,.36,topAt(nose)-h*.5-.018),z=nose-.018;
   const slant=D?.slant??[.018,.010,.026,0,.018,0,.025,.008,.035,.014,.014,.031][id],sweep=D?.sweep??[.032,.018,.034,.015,.031,.005,.025,.018,.032,.028,.020,.038][id];
   const p=(u,v,d=0)=>{const X=x+side*u*w;return [X,y+v*h+u*slant,z+endShape(X,nose)-nose+u*sweep*.25-d]};
   const poly=parts.lampHousing===1?lampOct.map(([u,v])=>[u,v*.93]):parts.lampHousing===2?lampOct.map(([u,v])=>[u,v*.80]):parts.lampHousing===3?lampOct.map(([u,v])=>[u,v*(.85+.17*u)]):id===5||id===3||folded?lampOct:lampOct.map(([u,v])=>[u,v*(1-.20*max(0,u))]);
   let optics;
   if(isPopupLamp(parts)){
     // Bonnet height across the car, taken from the actual body section.
     const top=(X,Z)=>{const q=panel(clamp(Z,nose+.02,tail),1),a=abs(X);for(let k=8;k>5;k--)if(a<=q[k-1][0])return mix(q[k][1],q[k-1][1],clamp((a-q[k][0])/max(.001,q[k-1][0]-q[k][0])));return q[5][1]};
     const z0=nose+(id===5?.17:.15),px=side*min(abs(x),widthAt(z0+.1)-.125/shape.bodyScale-shoulder*.6);
     const raised=popupLamp(m,side,px,z0,isKei(id)?.27:.32,parts.headlight,parts.popupMode!==1,top,parts.lampTint,shape.bodyScale,clamp(lampSize,.8,1.15));
     // Slim running light stays in the nose in both positions.
     const slim=(u,v,d=0)=>{const q=p(u*.86,v*.40,d);return q};
     if(raised){optics=raised;headOptic(m,slim,side,17,lampOct,0,shape.bodyScale)}
     else optics=lampPattern(m,slim,side,9,true,lampOct,parts.lampTint,shape.bodyScale)
   }else if(parts.headlight===9){
     const limit=widthAt(nose)*.91,P=(u,v,d=0)=>{const X=side*(u+.5)*limit;return [X,y+v*.10,nose+endShape(X,nose)-nose-.04-d]};
     optics=lampPattern(m,P,side,9,true,lampOct,parts.lampTint,shape.bodyScale)
   }else optics=lampPattern(m,p,side,mode,true,poly,parts.lampTint,shape.bodyScale);
   attachEmitters(m,true,side,optics,shape.bodyScale)
 }
 const primaryFront=[...m.frontEmitters];
 markVehiclePart(m,'headlights',headStart);
 if(id===5){
   for(const side of [-1,1]){
     const x=side*width*.72,za=nose+.12,zb=front-.055;
     m.tube([x,topAt(za)+.018,za],[x,topAt(zb)+.018,zb],.005,.005,'59616a',0,4,false);
   }
   const z=front-.055,y=topAt(z)+.019;m.tube([-width*.72,y,z],[width*.72,y,z],.005,.005,'626973',0,4,false);
   m.box(0,.357,nose-.022,width*1.83,.13,.065,'21252b')
 }
 // Hairline gaps follow the actual crowned hood/deck shape.
 const hoodPoint=(z,x,offset=.007)=>{
   const pp=panel(z,1),u=abs(x);
   for(let j=5;j<8;j++){
     const a=pp[j],b=pp[j+1];
     if(u<=a[0]&&u>=b[0]){const t=clamp((a[0]-u)/max(.001,a[0]-b[0]));return [x,mix(a[1],b[1],t)+offset,mix(a[2],b[2],t)]}
   }
   return [x,pp[5][1]+offset,z]
 };
 if(id!==5){
   const za=nose+.19,zb=front-.075;
   for(const side of [-1,1])for(let i=0;i<13;i++){
     const z0=mix(za,zb,i/13),z1=mix(za,zb,(i+1)/13),lane=z=>side*widthAt(z)*(.60+.06*smooth(za,zb,z));
     m.tube(hoodPoint(z0,lane(z0)),hoodPoint(z1,lane(z1)),.0036,.0036,'42454b',0,5,false)
   }
   for(const z of [za,zb]){
     const w=widthAt(z)*.66;
     for(let i=0;i<12;i++)m.tube(hoodPoint(z,mix(-w,w,i/12)),hoodPoint(z,mix(-w,w,(i+1)/12)),.0032,.0032,'484a50',0,5,false)
   }
   if(id!==8&&id!==10){
     const z=back+.10,w=widthAt(z)*.66;
     if(z<tail-.10)for(let i=0;i<12;i++)m.tube(hoodPoint(z,mix(-w,w,i/12)),hoodPoint(z,mix(-w,w,(i+1)/12)),.0032,.0032,'414650',0,5,false)
   }
 }
 // Separate windscreen, coloured frame, roof arc, corner glass and long hatch.
 const stations=[
  [front,topAt(front)+.026,width*.81],[front+.098,topAt(front+.098)+.104,width*.82],[-.27,roof-.032,width*.69],[-.15,roof,width*.695],
  [D?.a??(id===10?.98:id===11?.24:id===8?1.34:id===7?.64:id===5?.40:id===1||id===4?.872:id===9?.78:.665),roof-.009,width*.716],[D?.b??(id===10?1.38:id===11?.48:id===8?1.57:id===7?.90:id===5?.63:id===1||id===4?1.16:id===9?.96:.809),roof-.039,width*.735],[back-.109,rearHeight+.08,width*.822],[back,rearHeight+.018,width*.816]
 ];
 const crown=D?.crown??(id===5?.014:id===3?.038:id===4?.055:.066);
 const knots=folded?[-1,-.89,-.52,0,.52,.89,1]:[-1,-.95,-.89,-.68,-.38,0,.38,.68,.89,.95,1];
 // Monotone cubic sections smooth the windshield/roof transition without
 // overshooting roof height, altering car dimensions, or changing the wedge.
 const cabinSample=(j,t,u)=>{
   const a=stations[j],b=stations[j+1],dz=max(.001,b[0]-a[0]);
   const curve=k=>{
     if(folded)return mix(a[k],b[k],t);
     const sec=(A,B)=>(B[k]-A[k])/max(.001,B[0]-A[0]),m=sec(a,b);
     const tangent=(l,r)=>l*r<=0?0:2*l*r/(l+r);
     const l=j?tangent(sec(stations[j-1],a),m):m,r=j+2<stations.length?tangent(m,sec(b,stations[j+2])):m;
     const tt=t*t,ttt=tt*t;
     return clamp((2*ttt-3*tt+1)*a[k]+(ttt-2*tt+t)*dz*l+(-2*ttt+3*tt)*b[k]+(ttt-tt)*dz*r,min(a[k],b[k]),max(a[k],b[k]))
   };
   return [u*curve(2),curve(1)+crown*(1-u*u),mix(a[0],b[0],t)]
 };
 const steps=folded?1:3,rows=[{j:0,t:0}];
 for(let j=0;j<stations.length-1;j++)for(let k=1;k<=steps;k++)rows.push({j,t:k/steps});
 const rv=(j,k)=>cabinSample(rows[j].j,rows[j].t,knots[k]);
 const roofNormal=(j,k)=>{
   const across=vsub(rv(j,min(k+1,knots.length-1)),rv(j,max(k-1,0)));
   const along=vsub(rv(min(j+1,rows.length-1),k),rv(max(j-1,0),k));
   return norm(cross(along,across))
 };
 const sideSill=(z,s)=>[s*widthAt(z)*.863,topAt(z)+.004,z];
 const sideGlass=(p,s,v)=>{
   const q=sideSill(p[2],s),bulge=folded?0:.025*sin(PI*v);
   return p.map((x,i)=>mix(x,q[i],v)+(i===0?s*bulge:0))
 };
 for(let j=1;j<rows.length;j++){
   const segment=rows[j].j+1,dark=segment===2||segment===6;
   for(let k=0;k<knots.length-1;k++){
     const p=rv(j-1,k),q=rv(j-1,k+1),r=rv(j,k+1),s=rv(j,k);
     const isGlass=dark&&knots[k]>=-.89&&knots[k+1]<=.89;
     const carbonRoof=id===0&&segment===4;
     m.quad(p,q,r,s,isGlass?windowTint:carbonRoof?trim:'fdfdff',isGlass||carbonRoof?glass:accent,null,folded?null:[roofNormal(j-1,k),roofNormal(j-1,k+1),roofNormal(j,k+1),roofNormal(j,k)]);
   }
   for(const side of [-1,1]){
     const k=side===1?knots.length-1:0,p=rv(j-1,k),q=rv(j,k),isGlass=segment>=2&&segment<=5;
     if(isGlass){
       // Two curved glazing strips and physical rubber seals around each opening.
       for(let a=0;a<3;a++){
         const lo=a/3,hi=(a+1)/3;
         m.quad(sideGlass(p,side,lo),sideGlass(q,side,lo),sideGlass(q,side,hi),sideGlass(p,side,hi),windowTint,glass);
       }
       m.tube(p,q,.012,.012,trim,0,6,false);
       m.tube(sideSill(p[2],side),sideSill(q[2],side),.012,.012,trim,0,6,false)
     }else m.quad(p,q,sideSill(q[2],side),sideSill(p[2],side),wbColor,paint);
   }
 }
 for(const side of [-1,1]){
   for(const [j,t,thick] of [[1,0,.025],[4,1,.027],[3,id===8?.22:id===7?.53:id===1||id===4?.46:.73,id===5?.017:.030]]){
     const p=cabinSample(j,t,side);
     for(let k=0;k<4;k++)m.tube(sideGlass(p,side,k/4),sideGlass(p,side,(k+1)/4),thick*.78,thick*.78,j===1?'e6e8eb':'202630',j===1?paint:0,8,false)
   }
 }
 // Wiper arms and defrost lines are sampled from exactly the same
 // piecewise curved glass as the visible mesh, with a millimetre offset.
 const glassPoint=(u,v,j0=1,j1=2)=>{
   const t=clamp(v),part=min(steps-1,floor(t*steps)),f=clamp(t*steps-part),a=part/steps,b=(part+1)/steps;
   let k=0;while(k<knots.length-2&&u>knots[k+1])k++;
   const q=clamp((u-knots[k])/max(.001,knots[k+1]-knots[k]));
   const point=t=>cabinSample(j0,t,knots[k]).map((x,i)=>mix(x,cabinSample(j0,t,knots[k+1])[i],q));
   const P=point(a).map((x,i)=>mix(x,point(b)[i],f));P[1]+=.009;return P
 };
 const wipe=(a,b,r,j0=1,j1=2)=>{
   for(let i=0;i<9;i++){
     const p=glassPoint(mix(a[0],b[0],i/9),mix(a[1],b[1],i/9),j0,j1),q=glassPoint(mix(a[0],b[0],(i+1)/9),mix(a[1],b[1],(i+1)/9),j0,j1);
     m.tube(p,q,r,r,'171c25',0,5,false)
   }
 };
 for(const side of [-1,1]){
   wipe([side*.22,.025],[side*.48,.18],.010);
   wipe([side*.14,.14],[side*.67,.18],.0065)
 }
 for(let j=1;j<=5;j++)wipe([-.83,j/6],[.83,j/6],.0027,5,6);
 const H=tail,span=widthAt(H);
 for(let i=0;i<16;i++){
   const point=(j,top)=>{const u=j/8-1;const x=u*span*(top?.99:.92);return [x,top?.386:.222,endShape(x,H)+.040]};
   const a=point(i,false),b=point(i+1,false),c=point(i+1,true),d=point(i,true),n=u=>norm([u*.35,0,1]);
   m.quad(a,b,c,d,'ffffff',trimPaint,null,[n(i/8-1),n((i+1)/8-1),n((i+1)/8-1),n(i/8-1)]);
 }
 const streetRear=id===15||id===16||id===1||id===3||id===5||id===7||id===8||id===10||id===11;
 const vd=streetRear?.095:.14;
 for(let i=0;i<16;i++){
   const P=(j,k)=>{const x=(j/8-1)*span*.91;return [x,k===0?.145:k===1?.145+vd:.145,endShape(x,H)+(k===2?-.165:.067)]};
   m.quad(P(i,0),P(i+1,0),P(i+1,1),P(i,1),'242a32',0);
   m.quad(P(i,0),P(i,2),P(i+1,2),P(i+1,0),'1b2026',0)
 }
 if(!streetRear)m.box(0,.267,H+.052,span*1.52,.052,.020,rubber);
 const plateY=D?.plateY??(id===5?.415:id===11?.38:.49);
 const license=(u,v,d=0)=>[u*.52,plateY+v*.204,H+.028+d];
 lampBezel(m,license,1,lampOct,'282b33','343943',1);

 m.box(0,plateY+.112,H+.048,.31,.015,.020,polished,10);
 // Minimal debadged trim with a sculpted centre emblem.
 const badgeY=topAt(H)-.07;
 m.ellipsoid(0,badgeY,H+.035,.052,.020,.012,'c4cdd4',10,14,6);
 if(!streetRear)for(let i=-2;i<=2;i++)m.box(i*.17,.117,H-.026,.042,.112,.249,'0f1118');
 function ring(x,y,z,outer,inner,col,mat){
   const p=(t,r)=>[x+r*cos(t),y+r*sin(t),z];
   for(let i=0;i<24;i++){
     let a=i*TAU/24,b=(i+1)*TAU/24;
     m.quad(p(a,outer),p(b,outer),p(b,inner),p(a,inner),col,mat)
   }
 }
 for(let j of [-1,1]){
   const exhaustW=streetRear?.265:.398;
   coachBox(m,j*min(.693,span*.80),.178,endShape(j*min(.693,span*.80),H)+.026,exhaustW,.127,.09,.027,trim);
   const stockExhaustStart=m.data.length;
   for(let i=0;i<(parts.exhaust?0:streetRear?1:2);i++){
     const x=j*(.645+i*.147),r=isKei(id)?.050:streetRear?.063:.074;
     customTip(m,x,.227,H-.13,H+.115,r,r,'round',polished)
   }
   markVehiclePart(m,'exhaust',stockExhaustStart);
   const rearStart=m.data.length,mode=rearOpticMode(id,parts);
   const specs=D?.rear||[[.635,.74,.54,.24],[.705,.74,.37,.32],[.48,.70,.70,.17],[.57,.61,.48,.17],[.76,.80,.37,.29],[.49,.69,.87,.22],[.62,.70,.55,.19],[.65,.72,.46,.24],[.72,.80,.25,.33],[.675,.72,.51,.24],[.56,.68,.40,.23],[.55,.54,.43,.17]][id];
   const [sx,sy,sw,sh]=specs,y=clamp(sy,.50,topAt(H)-.065),w=min(sw,span*.94),h=sh*tuneValue(parts,'lampSize')/100,x=j*min(sx,span-w*.5-.026);
   const P=(u,v,d=0)=>{const X=mode===9?j*(u+.5)*span*.94:x+j*u*w;return [X,y+v*(mode===9?.12:h),endShape(X,H)+.070+d]};
   attachEmitters(m,false,j,lampPattern(m,P,j,mode,false),shape.bodyScale);
   // Lower passive reflector, never registered as a light.
   m.box(j*span*.73,.395,endShape(j*span*.73,H)+.052,.20,.035,.018,'882233',56);
   markVehiclePart(m,'taillights',rearStart);
 }
 if(id===5){
   // Stainless wedge styling, thick side rubbing strip and gullwing door seams.
   for(let side of [-1,1]){
     for(let i=0;i<24;i++){
       const Z=t=>mix(nose+.10,tail-.14,t),P=(z,v)=>{
         const points=panel(z,side),y=clamp(.51+v*.037,points[0][1]+.008,points[4][1]-.005);
         for(let k=0;k<4;k++)if(y<=points[k+1][1]&&y>=points[k][1]){
           const f=clamp((y-points[k][1])/max(.001,points[k+1][1]-points[k][1]));
           return [mix(points[k][0],points[k+1][0],f)+side*.006,y,mix(points[k][2],points[k+1][2],f)]
         }return [points[3][0]+side*.006,y,z]
       },z0=Z(i/24),z1=Z((i+1)/24);
       if(abs(abs(mix(z0,z1,.5))-wb)>.42)m.quad(P(z0,-1),P(z1,-1),P(z1,1),P(z0,1),'25282b',0);
     }
     m.tube([side*width*.44,roof+.055,-.19],[side*width*.44,roof+.045,.43],.009,.009,'393c44',0,4,false);
     m.tube([side*width*.44,roof+.044,.43],[side*width*.82,.82,.69],.010,.010,'34383c',0,4,false);
   }
   for(let n=0;n<7;n++){
     const z=.88+n*.147,y=mix(roof-.068,rearHeight+.062,(z-.82)/(back-.82));
     m.box(0,y,z,width*1.47,.035,.102,'23272b',0);
   }
   // Bumper in two parts so that the number plate stays readable.
   for(const side of [-1,1])m.box(side*.5775,.39,H+.085,.675,.143,.11,'22262a');
 }else if(id===6){
   for(let side of [-1,1]){
     m.box(side*.63,.216,endShape(side*.63,nose)-.050,.42,.13,.038,'121b24');
     for(let i=0;i<9;i++){
       const Z=t=>mix(nose+.28,front-.04,t),X=t=>side*mix(.40,.65,t);
       m.tube(hoodPoint(Z(i/9),X(i/9),.012),hoodPoint(Z((i+1)/9),X((i+1)/9),.012),.006,.006,'e2e5e7',8,6,false)
     }
   }
   // Rear deck is bare; a wing is installed only via its modular slot.
 }
 if(id===9){
   // Sculpted track-coupe bonnet extractor, distinct centre intake and sill ducts.
   for(const side of [-1,1]){
     for(let i=0;i<4;i++){
       const z=nose+.54+i*.117,x=side*.45;
       // Cut-out styling sampled on the bonnet instead of raised boxes.
       const P=(u,v,d=.011)=>hoodPoint(z+v*.048,x+u*.15,d);
       m.quad(P(-1,-1),P(1,-1),P(.85,1),P(-.85,1),'19232d',55);
       m.quad(P(-.90,.38,.013),P(.90,.38,.013),P(.82,.93,.023),P(-.82,.93,.023),'8d9ba6',10)
     }
     m.box(side*(widthAt(-.78)-.005),.46,-.79,.033,.24,.29,'25313c',0);
     for(let i=0;i<3;i++)m.box(side*(widthAt(-.78)+.011),.49+i*.066,-.79,.022,.026,.27,'6a7b87',10)
   }
 }
 if(id===7){
   // Sedan rear deck and four-door shut lines.
   for(const side of [-1,1]){
     // Door shut lines, handles and sill already follow the sculpted shell.
   }
 }else if(id===8){
   m.box(0,.965,H-.24,width*1.32,.035,.48,'202938',9);
   vehiclePart(m,'taillights',()=>m.box(0,.77,H+.095,.21,.04,.04,'ed4050',11));
   for(const side of [-1,1])m.box(side*(width+.005),.63,.24,.025,.035,.148,'c1c7d0',10)
 }
 if(D)(D.police?policeCarDetails:newCarDetails)(m,id,D,{parts,panel,widthAt,topAt,endShape,hoodPoint,glassPoint,cabinSample,sideGlass,nose,tail,front,back,roof,wb,shape,width,trim,faceW,hood:!parts.hood});
 const wingStart=m.data.length;
 if(parts.wing){
   const deck=(X,Z)=>{const q=panel(clamp(Z,nose+.02,tail-.002),1),a=abs(X);for(let k=8;k>4;k--)if(a<=q[k-1][0])return mix(q[k][1],q[k-1][1],clamp((a-q[k][0])/max(.001,q[k-1][0]-q[k][0])));return q[4][1]};
   // Hatchbacks only have a short shelf behind the rear window.
   const shelf=max(.045,tail-back-.03),mount=clamp(tail-.20,back+.05,tail-.055),s5=stations[5],s6=stations[6];
   buildSpoiler(m,parts,{deck,edge:x=>endShape(x,tail),tail,shelf,mount,half:width,halfAt:widthAt,z:max(tail-.17,mount+.01),trim:trimPaint,accent,
     roof:{w:s5[2],at:u=>[u*s5[2],s5[1]+crown*(1-u*u),s5[0]],glass:Z=>mix(s5[1],s6[1],clamp((Z-s5[0])/max(.01,s6[0]-s5[0])))}})
 }
 markVehiclePart(m,'wing',wingStart);
 if(parts.hood){
   const z0=nose+.19,L=front-.09-z0;
   buildHoodPart(m,parts.hood,{L,half:min(widthAt(z0),widthAt(z0+L))*.60,at:(t,x,h)=>hoodPoint(z0+L*t,x,h)})
 }
 const splitterStart=m.data.length;
 if(parts.splitter){
   // Lowest visible outline of the bumper: wrapped nose, then the corner returns.
   const turnAt=.70,half=faceW*.925,corner=endShape(half,nose)-.046,last=clamp(-wb-(id===5?.457:.500)*shape.frontWheelScale-.012,nose+.20,nose+.325);
   buildFrontLip(m,parts.splitter,{length:tuneValue(parts,'splitterLength')/100,mat:trimPaint,turn:turnAt,rod:.36,rodOut:.012,body(u){
     const s=sign(u),v=abs(u);
     if(v<=turnAt){const x=v/turnAt*half;return [s*x,0,endShape(x,nose)-.046]}
     const f=(v-turnAt)/(1-turnAt),Z=mix(corner,last,f);return [s*mix(half,widthAt(Z)-.045+.030*clamp((Z-nose-.123)/.195),smooth(0,.55,f)),0,Z]
   }});
 }
 markVehiclePart(m,'frontLip',splitterStart);
 addRearLip(m,parts,tail,widthAt(tail),endShape,(kitFit[id]||D.kit)[3]);
 const customExhaustStart=m.data.length;
 if(exhaustStyles[parts.exhaust]?.side)buildSideExhaust(m,id,parts);
 else if(parts.exhaust){
   const e=exhaustStyles[parts.exhaust]||exhaustStyles[1],scale=tuneValue(parts,"exhaustDiameter")/100,end=H+.197*tuneValue(parts,"exhaustLength")/100;
   for(const side of [-1,1]){
     const xs=e.shape==='twin'?[side*(e.x-.073),side*(e.x+.073)]:[side*e.x];
     for(const x of xs)customTip(m,x,e.y,H-.12,end,e.w*scale,e.h*scale,e.shape,parts.exhaust===2?'7890bc':'a0a7b4')
   }
 }
 markVehiclePart(m,'exhaust',customExhaustStart);
 if(parts.neon!==5)for(const side of [-1,1])m.box(side*(width-.24),.095,0,.035,.025,wheelbase-.55,'ffffff',13);
 if(police&&!D?.police){
   m.box(0,roof+.053,.2,1.25,.08,.216,'202030');
   for(let s of [-1,1]){
     m.box(.36*s,roof+.131,.2,.57,.14,.217,s===1?'ff1039':'346eff',22);
     m.box(s*(width-.018),.36,0,.045,.24,1.58,trim)
   }
 }
 accessoryLamps(m,parts,nose,roof,width,shape.bodyScale);
 scalePart(m,0,shape.bodyScale);
 const tailAnchors=lampGroups(m.rearEmitters,lampCentres(m,11,false));lampAnchors.push(...lampGroups(primaryFront,lampCentres(m,12,true)));const rollHull=policeSupportHull(m,shape,wb);
 const makeWheels=(scale,wheelScale,rim)=>[-1,1].map(side=>wheelGeometry(parts.rim,side,{...shape,wheelScale,tyreScale:scale,rim,look:rimLook(parts),brakes:parts.brakes,tyre:tyreDecor(parts)},parts.rimFinish));
 const wheels=makeWheels(shape.frontTyreScale,shape.frontWheelScale,rimScale(parts,'front')),rearWheels=rimScale(parts,'front')===rimScale(parts,'rear')&&shape.frontTyreScale===shape.rearTyreScale&&shape.frontWheelScale===shape.rearWheelScale?wheels:makeWheels(shape.rearTyreScale,shape.rearWheelScale,rimScale(parts,'rear'));
 const calipers=(scale,wheelScale,index,axle)=>[-1,1].map(s=>{
   const q=brakeCaliper(s,(rimStyles[parts.rim]||rimStyles[0]).r*rimScale(parts,axle>0?'front':'rear'),parts.brakes||0,brakeHex(parts,axle>0?'front':'rear'),axle*1.12);
   scalePart(q,0,scale,wheelScale,wheelScale);
   return q.build()
 }),frontCalipers=calipers(shape.frontTyreScale,shape.frontWheelScale,parts.frontBrakeColor,1),rearCalipers=calipers(shape.rearTyreScale,shape.rearWheelScale,parts.rearBrakeColor,-1);
 return {rollHull,...assembleVehicleBody(m),wheels,rearWheels,frontCalipers,rearCalipers,lampAnchors,tailAnchors,frontEmitters:m.frontEmitters,rearEmitters:m.rearEmitters,plateY,tail,nose,wb,w:shape.width,roof,wheelHalf:shape.half,frontHalf:shape.frontHalf,rearHalf:shape.rearHalf,frontWheelRadius:shape.frontRadius,rearWheelRadius:shape.rearRadius,wheelRadius:shape.radius}
}
// LOD for distant civilian cars: retain silhouette, roof, lights and spinning
// wheels, but omit individual trim, spokes, badges and panel subdivisions.
function trafficCar(id,parts){
 if(isPickup(id))return buildKeiPickup(id,parts,true);
 const D=newCars[id],m=new Mesh(),wb=models[id].base*.5,w=D?.w??[1.006,.965,1.045,.89,.985,.963,.925,.925,.865,1.025,.88,.86][id],
 tail=D?.tail??[2.245,2.03,2.356,1.91,2.085,2.18,2.125,2.23,1.96,2.26,1.68,1.67][id],nose=D?.nose??[-2.27,-2.084,-2.362,-2.13,-2.18,-2.19,-2.115,-2.21,-2.09,-2.31,-1.70,-1.71][id],
 roof=D?.roof??[1.381,1.535,1.31,1.24,1.48,1.22,1.30,1.47,1.46,1.365,1.565,1.185][id],front=D?.fh??[.87,.87,.805,.765,.92,.775,.78,.87,.82,.89,.78,.69][id],rear=D?.rh??[.965,1.03,.965,.83,.99,.895,.99,.94,.99,.96,.98,.77][id];
 const z0=nose+.15,z1=tail-.15;
 // Continuous six-point cross sections with curved wheel arches and gently
 // chamfered noses. The traffic LOD retains a recognisable body silhouette.
 const zs=[nose,z0,tail,z1,0];
 for(const axle of [-wb,wb])for(const d of [-.47,-.34,0,.34,.47])if(axle+d>z0&&axle+d<z1)zs.push(axle+d);
 zs.sort((a,b)=>a-b);
 const points=z=>{
   const t=clamp((z-nose)/(tail-nose)),end=min(z-nose,tail-z),chamfer=smooth(0,.19,end);
   const h=mix(front,rear,t)-.065*(1-chamfer),width=w*(.91+.09*chamfer),d=abs(abs(z)-wb);
   const arch=d<.47?.33+sqrt(max(0,.47*.47-d*d)):0,low=min(h-.185,max(.22,arch));
   const hip=.015+.017*Math.exp(-((abs(z)-wb)**2)/.14),sculpt=.035*Math.exp(-z*z*1.9);
   return [[-width*.95,low,z],[-width+sculpt,h-.22,z],[-width-hip,h-.112,z],[-width*.78,h,z],[-width*.25,h+.035,z],[width*.25,h+.035,z],[width*.78,h,z],[width+hip,h-.112,z],[width-sculpt,h-.22,z],[width*.95,low,z]]
 };
 const sections=zs.map(points);
 const N=(i,k)=>norm(cross(vsub(sections[i][min(k+1,9)],sections[i][max(k-1,0)]),vsub(sections[max(i-1,0)][k],sections[min(i+1,sections.length-1)][k])));
 for(let i=1;i<sections.length;i++)for(let k=0;k<9;k++){
   if(zs[i]-zs[i-1]<.001)continue;
   m.quad(sections[i-1][k],sections[i][k],sections[i][k+1],sections[i-1][k+1],'eeeeee',8,null,[N(i-1,k),N(i,k),N(i,k+1),N(i-1,k+1)])
 }
 for(const z of [nose,tail]){
   const p=points(z),n=[0,0,z===nose?-1:1],c=[0,.36,z];
   for(let k=0;k<p.length-1;k++)m.tri(p[k],p[k+1],c,'eeeeee',8,[n,n,n]);
   m.tri(p[0],c,p.at(-1),'eeeeee',8,[n,n,n])
 }
 m.box(0,.37,nose-.022,w*1.02,.18,.034,'242e36',55);
 m.box(0,.40,tail+.025,w*.50,.09,.029,'222b31',0);
 m.box(0,.425,tail+.045,.29,.105,.017,'dde0d8',23);
 m.box(0,.17,0,w*1.8,.07,tail-nose,'20232e');
 const stations=[[-1.07,front,w*.83],[-.24,roof,w*.69],[D?D.a:id===10?1.25:id===11?.43:id===8?1.43:id===4?.91:.67,roof-.015,w*.71],[D?D.back:id===10?1.54:id===11?.96:id===8?1.88:id===7?1.35:id===1||id===4?1.78:1.43,rear,w*.83]];
 for(let i=1;i<stations.length;i++){
   const a=stations[i-1],b=stations[i],v=(q,side)=>[q[2]*side,q[1],q[0]];
   m.quad(v(a,-1),v(a,1),v(b,1),v(b,-1),i===2?'e7e8eb':'354958',i===2?8:9);
   for(let side of [-1,1]){
     const A=v(a,side),B=v(b,side),C=[side*w*.82,mix(front,rear,.8),b[0]],D=[side*w*.82,mix(front,rear,.2),a[0]],glass='354958';
     m.quad(A,B,C,D,glass,9);
     if(i===2){
       const q=(P,Q,t)=>P.map((v,k)=>mix(v,Q[k],t));
       m.quad(q(A,B,.46).map((v,k)=>k===0?v+side*.012:v),q(A,B,.53).map((v,k)=>k===0?v+side*.012:v),q(D,C,.53).map((v,k)=>k===0?v+side*.012:v),q(D,C,.46).map((v,k)=>k===0?v+side*.012:v),'252b32',0)
     }
   }
 }
 for(let side of [-1,1]){
   for(const [z,y,d,w2,h] of [[nose-.019,front-.18,-1,.48,.12],[tail+.019,rear-.18,1,.47,.13]]){
     const P=(u,v,offset=0)=>[side*(w*.62+u*w2),y+v*h,z+offset*d-side*u*.016];
     lampBezel(m,P,side,lampOct,'202631',d<0?'6f8390':'742d39',d);
     m.quad(P(-.40,-.22,.024),P(.40,-.22,.024),P(.40,.24,.024),P(-.40,.24,.024),d<0?'d1eaff':'fc3550',d<0?12:11,null,Array(4).fill([0,0,d]))
   }
   m.box(side*(w-.015),.48,.18,.027,.031,tail-nose-.55,'343a43',0);
   m.box(side*(w+.055),front+.035,-.65,.14,.09,.19,'b8c5d0',8);
   m.box(side*(w+.018),front-.12,.17,.018,.043,.14,'929ba3',10)
 }
 const wheel=(side,scale,tyre)=>{const q=new Mesh();
   radialProfile(q,[[-.135,.245],[-.14,.312],[-.094,.358],[.096,.358],[.139,.314],[.145,.239]],side,'1b1d23',54,16);
   radialProfile(q,[[.141,.218],[.151,.24],[.159,.230],[.144,.202]],side,'a9b2c0',10,16);
   q.tube([side*.136,0,0],[side*.142,0,0],.205,.205,'3a414b',0,16,true);
   for(let k=0;k<6;k++){const a=TAU*k/6,pt=(r,t)=>[side*.155,r*cos(t),r*sin(t)];q.quad(pt(.048,a-.33),pt(.231,a-.105),pt(.231,a+.105),pt(.048,a+.33),'a0aab8',10)}
   q.tube([side*.152,0,0],[side*.166,0,0],.058,.058,'b6bfc9',10,12,true);
   scalePart(q,0,tyre,scale,scale);return q.build()};
 const shape=vehicleShape(id,parts);scalePart(m,0,shape.bodyScale);
 const wheels=[wheel(-1,shape.frontWheelScale,shape.frontTyreScale),wheel(1,shape.frontWheelScale,shape.frontTyreScale)],rearWheels=shape.frontWheelScale===shape.rearWheelScale&&shape.frontTyreScale===shape.rearTyreScale?wheels:[wheel(-1,shape.rearWheelScale,shape.rearTyreScale),wheel(1,shape.rearWheelScale,shape.rearTyreScale)];
   return {body:m.build(),rollHull:policeSupportHull(m,shape,wb),lampAnchors:lampCentres(m,12,true),tailAnchors:lampCentres(m,11,false),wheels,rearWheels,tail,nose,wb,w:shape.width,roof,frontHalf:shape.frontHalf,rearHalf:shape.rearHalf,frontWheelRadius:shape.frontRadius,rearWheelRadius:shape.rearRadius,wheelRadius:shape.radius}
}
// Truck wheel: ribbed all-terrain tyre, ten-stud steel rim and hub.
function swatWheel(side,R=.50,W=.165,steel='a9b1b5',rim=10){
 const m=new Mesh(),n=40,P=(x,q,a)=>[side*x,q*cos(a),q*sin(a)],rubber='23262a';
 const ring=(x0,q0,x1,q1,col,mat,nx,nr,k=n)=>{const l=hypot(nx,nr)||1;for(let i=0;i<k;i++){const a=i*TAU/k,b=(i+1)*TAU/k,N=t=>[side*nx/l,cos(t)*nr/l,sin(t)*nr/l];m.quad(P(x0,q0,a),P(x0,q0,b),P(x1,q1,b),P(x1,q1,a),col,mat,null,[N(a),N(b),N(b),N(a)])}};
 ring(-W,R*.965,W,R*.965,'1b1d20',0,0,1);
 ring(W,R*.965,W+.012,R*.90,rubber,0,.7,.7);ring(W+.012,R*.90,W+.004,R*.66,rubber,0,1,.1);ring(W+.004,R*.66,W-.020,R*.62,'34383c',0,.7,-.7);
 ring(-W,R*.965,-W-.010,R*.88,rubber,0,-.7,.7);ring(-W-.010,R*.88,-W,R*.50,rubber,0,-1,0);
 // Staggered tread blocks.
 for(let i=0;i<26;i++)for(const s of [-1,1]){
   const a=(i+(s>0?.5:0))*TAU/26,b=a+TAU/26*.58,q=R,x0=s>0?.012:-W,x1=s>0?W:-.012,sk=.05*s,c=[P(x0,q,a+sk),P(x1,q,a-sk),P(x1,q,b-sk),P(x0,q,b+sk)],mid=(a+b)/2;
   m.quad(...c,'2b2f33',0,null,Array(4).fill([0,cos(mid),sin(mid)]));
   for(const [i0,i1,t] of [[0,1,-1],[2,3,1]]){const lo=p=>[p[0],p[1]*.955,p[2]*.955];m.quad(c[i0],c[i1],lo(c[i1]),lo(c[i0]),'17191c',0,null,Array(4).fill([0,-sin(mid)*t,cos(mid)*t]))}
 }
 // Deep rim with vent holes, stud circle and raised hub.
 ring(W-.020,R*.62,W-.034,R*.585,steel,rim,.7,-.7);ring(W-.034,R*.585,W-.085,R*.50,rim===10?'747d82':'98a2a6',rim,.4,-1);ring(W-.085,R*.50,W-.060,R*.33,steel,rim,1,.1);ring(W-.060,R*.33,W-.030,R*.29,rim===10?'8b9499':steel,rim,.5,1);ring(W-.030,R*.29,W-.030,0,rim===10?'c0c7ca':steel,rim,1,0);
 ring(W-.030,R*.17,W+.020,R*.15,steel,rim,.2,1,20);ring(W+.020,R*.15,W+.026,0,rim===10?'6c7479':'98a2a6',rim,1,0,20);
 for(let i=0;i<8;i++){const a=i*TAU/8,c=P(W-.068,R*.415,a);m.ellipsoid(c[0],c[1],c[2],.010,.024,.024,'121416',0,8,4)}
 for(let i=0;i<10;i++){const a=(i+.5)*TAU/10,c=P(W-.030,R*.235,a);m.tube(c,[c[0]+side*.022,c[1],c[2]],.0125,.0105,'dfe4e6',10,6,true)}
 return m.build()
}
// Armoured tactical truck (class 5). Local forward is -Z, ground at y=0.
const SWAT_AXLE=1.70,SWAT_WHEEL=.50;
function buildSwatTruck(t){
 const m=new Mesh(),wb=SWAT_AXLE,nose=-2.92,tail=2.66,roof=2.44,paint='4a4d45',shade='3d4039',black='1d2023',trim='292d30',glass='1c262c';
 const face=(pts,n,col,mat=8)=>{if(vdot(cross(vsub(pts[1],pts[0]),vsub(pts[2],pts[0])),n)<0)pts=[...pts].reverse();if(pts.length===3)m.tri(...pts,col,mat);else if(pts.length===4)m.quad(...pts,col,mat);else for(let i=1;i<pts.length-1;i++)m.tri(pts[0],pts[i],pts[i+1],col,mat)};
 // Flank: slightly inclined above the belt line.
 const X=y=>y<1.30?1.12:mix(1.12,1.055,clamp((y-1.30)/.90)),front=y=>mix(-1.12,-.74,clamp((y-1.50)/.72));
 const box=(x,y,z,w,h,l,c=.02,col=trim,mat=0)=>coachBox(m,x,y,z,w,h,l,c,col,mat);
 for(const s of [-1,1]){
   const S=(z,y,l=0)=>[s*(X(y)+l),y,z],plane=(pts,l,col,mat=8)=>face(pts.map(([z,y])=>S(z,y,l)),[s,0,0],col,mat);
   // Cabin and box body in one wall; hood side in front of the door.
   plane([[front(1.5),1.50],[front(2.2),2.20],[tail,2.20],[tail,1.16],[-1.12,1.16]],0,paint);
   plane([[-.86,.60],[-.86,1.16],[.84,1.16],[.84,.60]],0,shade);plane([[2.56,.60],[2.56,1.16],[tail,1.16],[tail,.60]],0,shade);
   face([S(-.74,2.20),S(tail,2.20),[s*.93,roof,tail-.03],[s*.93,roof,-.80]],[s,1,0],paint);
   face([S(-1.12,1.16),S(-1.12,1.50),[s*1.02,1.30,-2.44],[s*1.02,1.12,-2.50]],[s,.1,0],paint);
   // Faceted hood: chamfer from the raised centre panel down to the fender.
   face([S(-1.12,1.50),[s*.60,1.575,-1.12],[s*.56,1.40,-2.36],[s*1.02,1.30,-2.44]],[s*.4,1,0],paint);
   face([[s*1.02,1.30,-2.44],[s*.56,1.40,-2.36],[s*.55,1.27,-2.62],[s*.98,1.18,-2.58]],[s*.2,.6,-1],shade);
   face([[s*.98,1.18,-2.58],[s*.55,1.27,-2.62],[s*.55,.74,-2.62],[s*.98,.74,-2.58]],[0,0,-1],shade);
   face([[s*1.02,1.30,-2.44],[s*.98,1.18,-2.58],[s*.98,.74,-2.58],[s*1.02,.74,-2.50]],[s,.2,-.5],shade);
   // Wheel houses: dark inner tub plus a bevelled, angular flare.
   for(const a of [-wb,wb]){
     const O=[[-.90,.56],[-.60,1.20],[.60,1.20],[.90,.56]],I=[[-.76,.56],[-.50,1.09],[.50,1.09],[.76,.56]],lift=.125;
     for(let k=0;k<3;k++){
       const A=O[k],B=O[k+1],C=I[k],E=I[k+1],p=(q,x)=>[s*x,q[1],a+q[0]],n=k===0?[0,.4,-1]:k===1?[0,1,0]:[0,.4,1],mid=(q,w)=>[mix(q[0],w[0],.32),mix(q[1],w[1],.32)],A2=mid(A,C),B2=mid(B,E);
       face([p(A,1.10),p(B,1.10),p(B2,1.12+lift),p(A2,1.12+lift)],[s*.8,n[1],n[2]],k===1?'5a5e54':paint);
       face([p(A2,1.12+lift),p(B2,1.12+lift),p(E,1.12+lift),p(C,1.12+lift)],[s,0,0],shade);
       face([p(C,1.12+lift),p(E,1.12+lift),p(E,.62),p(C,.62)],n.map(v=>-v),'141619',0)
     }
     face([[-.90,.56],[-.60,1.20],[.60,1.20],[.90,.56]].map(([z,y])=>[s*.62,y,a+z]),[s,0,0],'101214',0);
     // Fill between flare and wall.
     for(const e of [-1,1])face([[a+e*.90,.56],[a+e*.60,1.20],[a+e*.90,1.20]].map(([z,y])=>[s*1.121,y,z]),[s,0,0],shade);
     m.box(s*1.02,.34,a+.86,.30,.30,.03,black);
   }
   // Door: raised armour plate, window with frame, hinges, handle and step.
   const door=[[-.98,.70],[-1.00,1.40],[-.62,2.12],[.12,2.12],[.12,.70]],inset=(p,q)=>{const c=p.reduce((v,w)=>[v[0]+w[0]/p.length,v[1]+w[1]/p.length],[0,0]);return p.map(w=>[mix(w[0],c[0],q),mix(w[1],c[1],q)])};
   plane(door,.006,black,0);plane(inset(door,.035),.016,paint);
   const pane=(pts,l=.03)=>{plane(pts,l,black,0);plane(inset(pts,.10),l+.006,glass,9)};
   pane([[-.84,1.47],[-.56,2.02],[.02,2.02],[.02,1.47]]);pane([[.62,1.50],[.62,1.98],[1.14,1.98],[1.14,1.50]]);
   // Wire mesh in front of the rear window.
   for(let i=0;i<7;i++){const z=.665+i*.072;m.tube(S(z,1.535,.045),S(z,1.945,.045),.005,.005,'3b4146',10,4,false)}
   for(let i=0;i<5;i++){const y=1.58+i*.08;m.tube(S(.65,y,.045),S(1.11,y,.045),.005,.005,'3b4146',10,4,false)}
   for(const y of [.95,1.30,1.58]){const z=y>1.4?-.98:-1.03;m.box(s*(X(y)+.03),y,z,.05,.10,.09,black)}
   m.tube(S(.05,1.02,.075),S(.05,1.42,.075),.020,.020,black,0,8,true);for(const y of [1.02,1.42])m.tube(S(.05,y,0),S(.05,y,.085),.020,.020,black,0,6,true);
   box(s*(X(1.3)+.045),1.24,-.14,.10,.13,.24,.03,'6b6f64',8);
   {const p=S(-.40,1.02,.02);m.tube(p,[p[0]+s*.03,p[1],p[2]],.055,.045,trim,10,12,true);m.tube([p[0]+s*.03,p[1],p[2]],[p[0]+s*.036,p[1],p[2]],.026,.026,'0c0e10',0,10,true)}
   // Box body: weld seams, rub rail, lockers, lettering, side markers.
   for(const z of [.44,1.30,1.96])plane([[z,1.24],[z+.016,1.24],[z+.016,2.17],[z,2.17]],.004,'2b2e29',0);
   box(s*1.145,1.155,1.41,.07,.075,2.44,.02,black);
   plane([[.24,.68],[.24,1.10],[.74,1.10],[.74,.68]],.006,'2b2e29',0);plane([[.262,.70],[.262,1.08],[.718,1.08],[.718,.70]],.012,paint);
   m.box(s*1.14,.86,.655,.02,.05,.05,'8c9498',10);
   for(const z of [.36,2.60]){m.box(s*1.135,.98,z-.0,.04,.10,.15,black);m.box(s*1.16,1.00,z,.02,.06,.105,'ff4038',7)}
   const text=(word,z0,z1,y,h,bold,lean)=>{const step=(z1-z0)/word.length,w=step*.72;for(let c=0;c<word.length;c++)for(const line of plateFont[word[c]]||[])for(let j=1;j<line.length;j++){
     const G=q=>{const u=c*step+q[0]/4*w;return [(s<0?z0+u:z1-u)-(s<0?-1:1)*(q[1]/6-.5)*h*lean,y+(q[1]/6-.5)*h]},a=G(line[j-1]),b=G(line[j]),l=hypot(b[0]-a[0],b[1]-a[1])||1,dx=(b[0]-a[0])/l*bold/2,dy=(b[1]-a[1])/l*bold/2;
     plane([[a[0]-dx*.7-dy,a[1]-dy*.7+dx],[b[0]+dx*.7-dy,b[1]+dy*.7+dx],[b[0]+dx*.7+dy,b[1]+dy*.7-dx],[a[0]-dx*.7+dy,a[1]-dy*.7-dx]],.012,'dfe1da',0)}};
   text('POLICE',1.34,2.56,1.83,.28,.045,.16);text('TACTICAL UNIT',1.36,2.54,1.58,.085,.014,.12);
   // Side step, tread plate and fuel tank.
   box(s*1.14,.47,-.02,.30,.055,1.54,.02,trim,10);for(let i=0;i<9;i++)m.box(s*1.16,.528,-.70+i*.17,.20,.012,.05,'7d868b',10);
   for(const z of [-.62,.58])m.tube([s*.95,.62,z],[s*1.12,.49,z],.028,.028,black,0,6,true);
   m.box(s*.90,.40,0,.34,.24,1.52,black);
   // Hood side vent, latch, mirror on two arms and pillar spotlight.
   {const V=(z,y,l)=>{const f=clamp((z+1.12)/-1.36);return [s*(mix(1.12,1.02,f)+l),y,z]};for(let i=0;i<4;i++)face([V(-1.40-i*.09,1.24,.006),V(-1.45-i*.09,1.24,.006),V(-1.45-i*.09,1.34,.006),V(-1.40-i*.09,1.34,.006)],[s,0,0],'101214',0)}
   for(const y of [1.62,1.98])m.tube(S(-.86,y,0),[s*1.40,y,-1.02],.016,.014,black,0,6,true);
   box(s*1.42,1.56,-1.03,.18,.48,.08,.025,black);face([[s*1.34,1.60,-.985],[s*1.50,1.60,-.985],[s*1.50,2.00,-.985],[s*1.34,2.00,-.985]],[0,0,1],'8fa3ad',10);
   m.tube([s*1.00,1.60,-1.10],[s*1.13,1.78,-1.30],.014,.014,black,0,6,true);m.tube([s*1.13,1.80,-1.26],[s*1.13,1.80,-1.35],.075,.092,black,10,14,true);m.tube([s*1.13,1.80,-1.352],[s*1.13,1.80,-1.358],.080,.080,'d8e6ea',56,14,true);
   // Windscreen half in a heavy frame, wiper, visor lamps.
   const G=(x,v,l=0)=>[s*x,mix(1.56,2.20,v)+l*.45,mix(-1.12,-.755,v)-l];
   face([G(0,0),G(1.10,0),G(1.055,1),G(0,1)],[0,.4,-1],black,0);face([G(.055,.09,.012),G(.99,.09,.012),G(.95,.90,.012),G(.055,.90,.012)],[0,.4,-1],glass,9);
   m.tube(G(.30,.02,.03),G(.70,.34,.03),.010,.008,'0c0e10',0,5,true);m.tube(G(.42,.36,.028),G(.88,.22,.028),.009,.009,'0c0e10',0,5,true);
   face([[0,2.20,-.76],[s*1.055,2.20,-.74],[s*1.03,2.25,-.90],[0,2.25,-.94]],[0,-1,-.2],shade);face([[0,2.25,-.94],[s*1.03,2.25,-.90],[s*.93,roof,-.80],[0,roof,-.84]],[0,.4,-1],paint);face([S(-.74,2.20),[s*1.03,2.25,-.90],[s*.93,roof,-.80]],[s,.5,0],paint);
   for(const x of [.62,.78])box(s*x,2.31,-.915,.12,.07,.06,.018,'fff0cf',7);box(s*.99,2.28,-.78,.09,.07,.14,.018,'e08a30',7);
   // Headlamp panel with two round lamps and louvres.
   const zf=-2.60;
   m.box(s*.76,.83,zf-.005,.40,.35,.05,black);m.box(s*.76,.85,zf-.034,.36,.31,.02,'2f3438',0);
   for(const [x,q] of [[.67,.078],[.855,.098]]){
     m.tube([s*x,1.005,zf-.035],[s*x,1.005,zf-.075],q*1.16,q*1.10,'14171a',0,20,false);
     m.tube([s*x,1.005,zf-.045],[s*x,1.005,zf-.058],q,q*.98,'e9f4ff',12,20,true);m.ellipsoid(s*x,1.005,zf-.058,q*.55,q*.55,.022,'ffffff',12,12,5);
     for(const y of [-.36,0,.36])m.box(s*x,1.005+y*q-.005,zf-.082,q*2*sqrt(1-y*y),.010,.008,'14171a');
     attachEmitters(m,true,s,[{p:[s*x,1.005,zf-.09],size:q*1.35,weight:.6}])
   }
   m.box(s*.76,.785,zf-.03,.30,.028,.02,'e08a30',56);
   // Rear: doors, hinges, handles, lamps, steps.
   face([[0,.62,tail],[s*1.12,.62,tail],[s*1.12,1.30,tail],[s*1.055,2.20,tail],[s*.93,roof,tail-.03],[0,roof,tail-.03]],[0,0,1],shade);
   const R=(x0,x1,y0,y1,l,col,mat=8)=>face([[s*x0,y0,tail+l],[s*x1,y0,tail+l],[s*x1,y1,tail+l],[s*x0,y1,tail+l]],[0,0,1],col,mat);
   R(.02,.80,.74,2.22,.010,black,0);R(.035,.78,.76,2.20,.022,paint);R(.20,.62,1.58,2.02,.030,black,0);R(.24,.58,1.62,1.98,.036,glass,9);
   for(const y of [.98,1.46,1.98])m.tube([s*.80,y-.05,tail+.03],[s*.80,y+.05,tail+.03],.026,.026,black,0,8,true);
   m.tube([s*.09,1.05,tail+.07],[s*.09,1.45,tail+.07],.018,.018,'8c9498',10,8,true);for(const y of [1.05,1.45])m.tube([s*.09,y,tail+.01],[s*.09,y,tail+.08],.018,.018,'8c9498',10,6,true);
   box(s*.96,.98,tail+.02,.20,.44,.05,.02,black);m.box(s*.96,1.21,tail+.046,.15,.17,.02,'ff3a42',11);m.box(s*.96,1.12,tail+.046,.15,.07,.02,'e08a30',56);m.box(s*.96,1.01,tail+.046,.15,.08,.02,'d9dcd8',56);
   attachEmitters(m,false,s,[{p:[s*.96,1.295,tail+.075],size:.14,weight:1}]);
   box(s*.93,2.28,tail-.02,.12,.07,.06,.018,'ff4038',7);
   // Roof: hatch rails, raised bar feet, blue and red modules.
   m.tube([s*.86,roof+.05,.30],[s*.86,roof+.05,2.40],.022,.022,black,0,7,true);for(const z of [.30,1.35,2.40])m.tube([s*.86,roof-.02,z],[s*.86,roof+.05,z],.020,.020,black,0,6,true);
   face([[s*.66,roof,-.62],[s*.66,roof,-.10],[s*.66,roof+.13,-.26],[s*.66,roof+.13,-.50]],[s,0,0],black,0);
   for(let i=0;i<4;i++){const x=.115+i*.215;box(s*x,roof+.155,-.38,.195,.12,.27,.025,s<0?'396bff':'ff1744',22)}
   // Bumper: faceted outer wing, tow hook, brush guard post.
   face([[0,.44,nose],[s*.66,.44,nose],[s*.66,.80,nose],[0,.80,nose]],[0,0,-1],'33373a',8);face([[s*.66,.44,nose],[s*1.16,.50,nose+.26],[s*1.16,.80,nose+.26],[s*.66,.80,nose]],[s*.5,0,-1],'2b2f32',8);
   face([[0,.80,nose],[s*.66,.80,nose],[s*1.16,.80,nose+.26],[s*1.10,.86,-2.50],[0,.86,-2.58]],[0,1,-.2],'3d4245',8);face([[s*1.16,.50,nose+.26],[s*1.16,.80,nose+.26],[s*1.10,.86,-2.50],[s*1.10,.50,-2.46]],[s,0,0],'2b2f32',8);
   face([[0,.44,nose],[s*.66,.44,nose],[s*1.16,.50,nose+.26],[s*1.10,.50,-2.46],[0,.44,-2.46]],[0,-1,0],black,0);
   m.tube([s*.46,.56,nose-.01],[s*.46,.56,nose-.07],.022,.022,'8c9498',10,8,true);m.tube([s*.46,.50,nose-.07],[s*.46,.63,nose-.07],.026,.026,'8c9498',10,8,true);
   for(const x of [.30,.62,.98])m.ellipsoid(s*x,.745,nose-.004+(x>.66?(x-.66)*.52:0),.016,.016,.010,'7d868b',10,7,4);
 }
 // Hood centre, vents, grille, winch and undertray.
 face([[-.60,1.575,-1.12],[.60,1.575,-1.12],[.56,1.40,-2.36],[-.56,1.40,-2.36]],[0,1,0],paint);face([[-.56,1.40,-2.36],[.56,1.40,-2.36],[.55,1.27,-2.62],[-.55,1.27,-2.62]],[0,.6,-1],'5a5e54');face([[-.55,1.27,-2.62],[.55,1.27,-2.62],[.55,.74,-2.62],[-.55,.74,-2.62]],[0,0,-1],shade);
 face([[-1.12,1.50,-1.12],[1.12,1.50,-1.12],[1.10,1.57,-1.115],[-1.10,1.57,-1.115]],[0,.3,-1],black,0);
 for(let i=0;i<7;i++){const z=-1.72-i*.075,y=mix(1.575,1.40,(-1.12-z)/1.24)+.006;m.box(0,y-.004,z,.62,.014,.035,'14171a')}
 m.box(0,.84,-2.63,1.02,.34,.04,black);m.box(0,.865,-2.652,.96,.29,.02,'2b3034',55);
 for(let i=0;i<12;i++)m.tube([-.46+i*.08,.88,-2.668],[-.42+i*.08,1.14,-2.668],.007,.007,'5d666b',10,4,false);for(let i=0;i<12;i++)m.tube([-.42+i*.08,.88,-2.668],[-.46+i*.08,1.14,-2.668],.007,.007,'5d666b',10,4,false);
 box(0,.52,nose-.03,.44,.20,.09,.02,black);m.tube([-.15,.62,nose-.085],[.15,.62,nose-.085],.045,.045,'8c9498',10,12,true);for(const s of [-1,1])m.box(s*.18,.54,nose-.09,.035,.16,.08,'4d565b',10);
 face([[-.93,roof,-.80],[.93,roof,-.80],[.93,roof,tail-.03],[-.93,roof,tail-.03]],[0,1,0],paint);face([[-.93,roof,-.80],[.93,roof,-.80],[0,roof,-.84]],[0,1,0],paint);
 box(0,roof-.01,1.25,.74,.07,.74,.03,shade,8);m.tube([-.12,roof+.09,1.05],[.12,roof+.09,1.05],.016,.016,'8c9498',10,6,true);
 box(0,roof+.125,-.38,1.80,.035,.30,.012,black);box(0,roof+.27,-.38,1.76,.022,.25,.008,black);
 m.box(0,.36,0,1.50,.30,5.0,black);m.box(0,.44,2.70,2.10,.16,.20,trim,10);for(let i=0;i<9;i++)m.box(-.88+i*.22,.602,2.70,.07,.010,.15,'7d868b',10);
 for(const z of [-wb,wb]){m.tube([-.95,SWAT_WHEEL,z],[.95,SWAT_WHEEL,z],.075,.075,black,0,10,true);m.ellipsoid(0,SWAT_WHEEL,z,.19,.19,.21,black,0,10,6)}
 m.tube([1.02,.40,.70],[1.10,.36,2.52],.045,.045,'6d655c',10,10,true);
 m.tube([-.70,roof,2.30],[-.66,roof+.78,2.42],.010,.005,black,0,5,true);
 const shape={width:1.24,radius:SWAT_WHEEL,frontRadius:SWAT_WHEEL,rearRadius:SWAT_WHEEL,frontHalf:1.00,rearHalf:1.00,frontTyreScale:1.2,rearTyreScale:1.2};
 const lampAnchors=lampGroups(m.frontEmitters,lampCentres(m,12,true)),tailAnchors=lampGroups(m.rearEmitters,lampCentres(m,11,false));
 return {body:m.build(),rollHull:policeSupportHull(m,shape,wb),wheels:[-1,1].map(s=>swatWheel(s)),lampAnchors,tailAnchors,frontEmitters:m.frontEmitters,rearEmitters:m.rearEmitters,tail,nose,wb,w:1.12,roof,frontHalf:1.00,rearHalf:1.00,wheelRadius:SWAT_WHEEL}
}
// Unarmed six-wheel police carrier (class 9). Local forward is -Z.
const APC_AXLES=[-1.84,.46,1.66],APC_WHEEL=.54;
function buildWheeledCarrier(t){
 const m=new Mesh(),nose=-3.10,tail=2.90,roof=2.14,light='cdd4d6',grey='a3adb2',low='89949a',black='1c1f22',steel='8c979d',glass='1d2a32',belt=1.40;
 const face=(pts,n,col,mat=8)=>{if(vdot(cross(vsub(pts[1],pts[0]),vsub(pts[2],pts[0])),n)<0)pts=[...pts].reverse();if(pts.length===3)m.tri(...pts,col,mat);else if(pts.length===4)m.quad(...pts,col,mat);else for(let i=1;i<pts.length-1;i++)m.tri(pts[0],pts[i],pts[i+1],col,mat)};
 const box=(x,y,z,w,h,l,c=.02,col=grey,mat=8)=>coachBox(m,x,y,z,w,h,l,c,col,mat);
 // Half width: widest at the belt, sloping inwards to roof and nose.
 const taper=z=>mix(1,.52,clamp((-1.62-z)/1.48)**1.25),X=(z,y)=>(1.20-.20*clamp((y-belt)/(roof-belt)))*taper(z);
 const upper=z=>z>-1.62?roof:z>-2.62?mix(roof,1.62,(-1.62-z)/1.0):mix(1.62,1.36,(-2.62-z)/.48);
 for(const s of [-1,1]){
   const S=(z,y,l=0)=>[s*(X(z,y)+l),y,z],plane=(pts,l,col,mat=8,n=[s,.2,0])=>face(pts.map(([z,y])=>S(z,y,l)),n,col,mat);
   // Upper hull in stations, roof and sloping bow plates.
   const Z=[tail,1.6,.2,-1.0,-1.62,-2.12,-2.62,nose];
   for(let i=0;i<Z.length-1;i++){
     const a=Z[i],b=Z[i+1],ya=upper(a),yb=upper(b),la=mix(belt,1.33,clamp((-2.62-a)/.48)),lb=mix(belt,1.33,clamp((-2.62-b)/.48));
     face([S(a,la),S(b,lb),S(b,yb),S(a,ya)],[s,.25,0],light);face([S(a,ya),S(b,yb),[0,yb,b],[0,ya,a]],[0,1,a<-1.5?-.5:0],a<-1.5?'c4cccf':light);
     // Underside of the sponson above the wheels.
     if(b>=-2.62)face([S(a,la),S(b,lb),[s*.70,lb,b],[s*.70,la,a]],[0,-1,0],'5b6469',0)
   }
   m.box(s*1.205,belt-.035,.64,.03,.05,4.50,'717c82');
   // Keel tub between the wheels.
   face([[s*.72,.60,tail-.1],[s*.72,belt,tail-.1],[s*.72,belt,-2.30],[s*.72,.72,-2.30]],[s,0,0],low);
   // Lower side armour between the front and middle axle: folded plates.
   const L=(z,y,x)=>[s*x,y,z],T1=[-1.12,belt],T2=[-.18,belt],B1=[-.98,.66],B2=[-.24,.66];
   face([L(-1.14,belt,1.19),L(-.16,belt,1.19),L(-.26,.66,1.02),L(-.92,.66,1.02)],[s,-.2,0],grey);
   face([L(-.16,belt,1.19),L(-.26,.66,1.02),L(-.16,.66,.72),L(-.10,belt,.72)],[0,0,1],low);face([L(-1.14,belt,1.19),L(-.92,.66,1.02),L(-.92,.66,.72),L(-1.14,belt,.72)],[0,0,-1],low);face([L(-.26,.66,1.02),L(-.92,.66,1.02),L(-.92,.66,.72),L(-.16,.66,.72)],[0,-1,0],low,0);
   // Bow: lower plate running up to the pointed tip.
   face([S(-2.50,belt),S(-2.62,belt),S(nose,1.33),[s*.50,.70,-2.42],[s*.86,.94,-2.44]],[s,-.4,-.4],grey);face([S(-2.50,belt),[s*.86,.94,-2.44],[s*.50,.70,-2.42],[s*.72,.72,-2.30],[s*.72,belt,-2.30]],[0,0,1],low);
   face([S(nose,1.33),[0,1.33,nose],[0,.70,-2.42],[s*.50,.70,-2.42]],[0,-.6,-1],grey);face([S(nose,1.33),S(nose,upper(nose)),[0,upper(nose),nose],[0,1.33,nose]],[0,0,-1],light);
   // Rear corner locker.
   face([L(2.24,belt,1.19),L(tail,belt,1.19),L(tail,.68,1.14),L(2.38,.68,1.14)],[s,0,0],grey);face([L(2.24,belt,1.19),L(2.38,.68,1.14),L(2.38,.68,.72),L(2.24,belt,.72)],[0,0,-1],low);face([L(2.38,.68,1.14),L(tail,.68,1.14),L(tail,.68,.72),L(2.38,.68,.72)],[0,-1,0],low,0);
   plane([[2.46,1.32],[2.82,1.32],[2.82,.80],[2.52,.80]].map(([z,y])=>[z,y]),.0,grey);
   // Springs and dampers.
   for(let i=0;i<6;i++)m.tube([s*.84,1.11+i*.044,-1.84],[s*.84,1.135+i*.044,-1.84],.095,.095,i%2?'6c777d':'b3bcc0',10,14,true);
   for(const [z,e] of [[.46,-.26],[1.66,-.26]]){m.tube([s*.765,.66,z],[s*.765,1.12,z+e*.6],.045,.045,'717c82',10,9,true);m.tube([s*.80,1.12,z+e*.5],[s*.84,1.40,z+e],.062,.062,'c0c8cb',10,10,true)}
   // Long casing with exhaust, soot and lifting lug.
   const C=(z,y,x)=>[s*x,y,z],cas=[[.20,2.13],[-1.56,2.09]];
   face([C(.20,2.12,1.10),C(-1.56,2.08,1.10),C(-1.56,1.90,1.20),C(.20,1.92,1.20)],[s,.5,0],light);face([C(.20,1.92,1.20),C(-1.56,1.90,1.20),C(-1.56,1.68,1.205),C(.20,1.70,1.205)],[s,0,0],'c3cacd');
   face([C(.20,1.70,1.205),C(-1.56,1.68,1.205),C(-1.56,1.68,1.08),C(.20,1.70,1.08)],[0,-1,0],low);face([C(.20,2.12,1.10),C(.20,1.92,1.20),C(.20,1.70,1.205),C(.20,1.70,1.06),C(.20,2.12,.98)],[0,0,1],grey);face([C(-1.56,2.08,1.10),C(-1.56,1.90,1.20),C(-1.56,1.68,1.205),C(-1.56,1.68,1.02),C(-1.56,2.08,.96)],[0,0,-1],light);
   face([C(.10,1.735,1.212),C(-.18,1.735,1.212),C(-.18,1.70,1.212),C(.10,1.70,1.212)],[s,0,0],'0b0c0d',0);
   for(let i=0;i<4;i++){const f=i/4,g=(i+1)/4,c=['232527','55595c','8f9598','bfc5c7'][i],w=.13;plane([[mix(-.10,.10,f)-w,1.69-f*.27],[mix(-.10,.10,f)+w,1.69-f*.27],[mix(-.10,.10,g)+w*.96,1.69-g*.27],[mix(-.10,.10,g)-w*.96,1.69-g*.27]],.006,c,0)}
   m.tube([s*1.21,1.70,-.66],[s*1.21,1.60,-.66],.016,.016,steel,10,7,true);
   // Vision blocks, port covers, rungs, handles and body lettering.
   for(const z of [1.72,1.10]){plane([[z-.11,1.98],[z+.11,1.98],[z+.11,1.86],[z-.11,1.86]],.010,'b7bfc3');plane([[z-.08,1.955],[z+.08,1.955],[z+.08,1.885],[z-.08,1.885]],.016,glass,9)}
   for(const z of [1.98,1.38]){const c=S(z,1.745,.004);m.tube(c,[c[0]+s*.014,c[1],c[2]],.115,.110,'d3d9db',8,20,true)}
   for(const y of [1.62,1.78,1.94]){m.tube(S(2.24,y,.05),S(2.40,y,.05),.011,.011,steel,10,6,true);for(const z of [2.24,2.40])m.tube(S(z,y,0),S(z,y,.05),.010,.010,steel,10,5,true)}
   for(const [z,y] of [[-2.0,1.54],[-.62,1.52]]){m.tube(S(z-.09,y,.04),S(z+.09,y,.04),.011,.011,steel,10,6,true);for(const e of [-.09,.09])m.tube(S(z+e,y,0),S(z+e,y,.04),.010,.010,steel,10,5,true)}
   {const word='POLIZEI',z0=1.12,z1=2.12,step=(z1-z0)/7,w=step*.68,h=.150,b=.026;for(let c=0;c<7;c++)for(const line of plateFont[word[c]])for(let j=1;j<line.length;j++){
     const G=q=>{const u=c*step+q[0]/4*w;return [s<0?z0+u:z1-u,1.515+(q[1]/6-.5)*h]},a=G(line[j-1]),e=G(line[j]),l=hypot(e[0]-a[0],e[1]-a[1])||1,dx=(e[0]-a[0])/l*b/2,dy=(e[1]-a[1])/l*b/2;
     plane([[a[0]-dx*.7-dy,a[1]-dy*.7+dx],[e[0]+dx*.7-dy,e[1]+dy*.7+dx],[e[0]+dx*.7+dy,e[1]+dy*.7-dx],[a[0]-dx*.7+dy,a[1]-dy*.7-dx]],.009,'22272b',0)}}
   // Side markers, bow lamps in guards, tow eyes.
   for(const z of [2.72,-.62])m.box(s*(z>0?1.185:1.17),1.24,z,.03,.05,.10,z>0?'ff4038':'e08a30',7);
   {const x=.60,y=1.70,z=-2.70;m.tube([s*x,1.52,z],[s*x,y-.05,z],.022,.022,steel,10,7,true);m.tube([s*x,y,z+.09],[s*x,y,z-.05],.085,.108,'59646a',10,18,true);m.tube([s*x,y,z-.052],[s*x,y,z-.060],.094,.094,'eaf4ff',12,20,true);m.ellipsoid(s*x,y,z-.060,.050,.050,.02,'ffffff',12,12,5);attachEmitters(m,true,s,[{p:[s*x,y,z-.09],size:.14,weight:1}]);
     m.tube([s*(x+.17),y-.06,z+.02],[s*(x+.17),y-.06,z-.03],.045,.045,'e08a30',56,12,true);m.tube([s*(x+.17),y-.19,z],[s*(x+.17),y-.09,z],.014,.014,steel,10,6,true)}
   m.tube([s*.34,.98,-2.76],[s*.34,1.00,-2.88],.030,.030,steel,10,8,true);m.tube([s*.34,.92,-2.89],[s*.34,1.08,-2.89],.032,.032,steel,10,8,true);
   // Rear doors, lamps, step and hinges.
   face([S(tail,belt),S(tail,roof),[0,roof,tail],[0,belt,tail]],[0,0,1],light);face([[s*1.19,belt,tail],[s*1.14,.68,tail],[0,.68,tail],[0,belt,tail]],[0,0,1],grey);
   const R=(x0,x1,y0,y1,l,col,mat=8)=>face([[s*x0,y0,tail+l],[s*x1,y0,tail+l],[s*x1,y1,tail+l],[s*x0,y1,tail+l]],[0,0,1],col,mat);
   R(.012,.72,.92,2.04,.008,'565f64',0);R(.024,.705,.935,2.025,.022,light);R(.26,.48,1.72,1.88,.030,'b7bfc3');R(.29,.45,1.75,1.85,.036,glass,9);
   for(const y of [1.12,1.52,1.90])m.tube([s*.72,y-.06,tail+.03],[s*.72,y+.06,tail+.03],.026,.026,steel,10,8,true);m.tube([s*.08,1.28,tail+.07],[s*.08,1.56,tail+.07],.017,.017,steel,10,8,true);for(const y of [1.28,1.56])m.tube([s*.08,y,tail+.01],[s*.08,y,tail+.08],.017,.017,steel,10,6,true);
   m.box(s*.95,.98,tail+.018,.24,.30,.05,black);m.box(s*.95,1.12,tail+.046,.18,.13,.02,'ff3a42',11);m.box(s*.95,1.05,tail+.046,.18,.055,.02,'e08a30',56);m.box(s*.95,1.00,tail+.046,.18,.04,.02,'d9dcd8',56);attachEmitters(m,false,s,[{p:[s*.95,1.185,tail+.075],size:.14,weight:1}]);
   box(s*.42,.56,tail+.05,.60,.05,.26,.015,steel,10);
   // Beacons on short posts: one blue, one red like every police unit.
   m.tube([s*.72,roof-.02,-1.02],[s*.72,roof+.12,-1.02],.030,.026,black,0,9,true);m.tube([s*.72,roof+.11,-1.02],[s*.72,roof+.15,-1.02],.105,.105,'3a4248',10,18,true);m.tube([s*.72,roof+.15,-1.02],[s*.72,roof+.27,-1.02],.090,.082,s<0?'396bff':'ff1744',22,18,true);m.ellipsoid(s*.72,roof+.27,-1.02,.082,.035,.082,s<0?'396bff':'ff1744',22,14,5);
   box(s*.60,roof+.02,2.72,.20,.12,.10,.025,s<0?'396bff':'ff1744',22);
   // Roof grab rails and mirrors.
   m.tube([s*.86,roof+.10,1.10],[s*.86,roof+.10,1.42],.015,.015,steel,10,7,true);for(const z of [1.10,1.42])m.tube([s*.86,roof-.01,z],[s*.86,roof+.10,z],.015,.015,steel,10,6,true);
   m.tube([s*.86,1.98,-1.84],[s*1.20,2.12,-2.00],.014,.014,black,0,6,true);box(s*1.24,1.98,-2.01,.16,.28,.05,.02,black,0);face([[s*1.17,2.01,-1.982],[s*1.31,2.01,-1.982],[s*1.31,2.23,-1.982],[s*1.17,2.23,-1.982]],[0,0,1],'8fa3ad',10);
   // Bow windows of the driver's stand.
   {const W=(u,v,l=.012)=>{const z=mix(-1.72,-2.02,v);return [s*u,upper(z)+l,z-l*.6]};face([W(.10,0),W(.62,0),W(.58,1),W(.10,1)],[0,1,-.5],'565f64',0);face([W(.14,.12,.02),W(.58,.12,.02),W(.54,.88,.02),W(.14,.88,.02)],[0,1,-.5],glass,9)}
   for(let i=0;i<9;i++)m.ellipsoid(s*(X(2.6-i*.5,1.44)+.002),1.445,2.6-i*.5,.010,.013,.013,'9aa4a9',10,5,2);
 }
 // Roof hatches with pale domes and hinges; no turret and no weapon.
 for(const [z,q] of [[.40,.36],[-.62,.27]]){box(0,roof-.01,z,q*2.55,.07,q*2.35,.02,'d3d9db');m.tube([0,roof+.055,z],[0,roof+.10,z],q,q*.96,grey,8,28,true);m.ellipsoid(0,roof+.10,z,q*.70,.085,q*.70,'f2f4f4',8,22,7);for(const s of [-1,1])m.box(s*q*.55,roof+.055,z+q*1.02,.09,.05,.09,steel,10)}
 // Folding windscreen in front of the driver, periscopes, aerial and wave board.
 for(const s of [-1,1])m.tube([s*.36,roof-.02,-1.50],[s*.32,roof+.30,-1.36],.016,.016,steel,10,6,true);face([[-.35,roof+.02,-1.49],[.35,roof+.02,-1.49],[.31,roof+.30,-1.37],[-.31,roof+.30,-1.37]],[0,.4,-1],'7f98a4',9);
 for(const x of [-.40,0,.40])box(x,roof-.01,-1.18,.14,.10,.11,.02,'68737a',10);
 m.tube([-.80,roof,2.30],[-.74,roof+.95,2.45],.010,.005,black,0,5,true);
 face([[-.44,1.41,-3.05],[.44,1.41,-3.05],[.62,1.585,-2.72],[-.62,1.585,-2.72]],[0,1,-.7],'c3cacd');
 for(const x of [-.36,.36])m.tube([x,1.10,-2.98],[x*1.25,1.34,-3.16],.018,.018,'dfe3e4',10,7,true);m.tube([-.46,1.34,-3.16],[.46,1.34,-3.16],.020,.020,'dfe3e4',10,8,true);
 // Belly, axles and differentials.
 m.box(0,.61,.32,1.42,.08,4.90,'4d565b');m.box(0,.62,2.86,1.44,.78,.02,low);for(const z of APC_AXLES){m.tube([-.95,APC_WHEEL,z],[.95,APC_WHEEL,z],.070,.070,black,0,10,true);m.ellipsoid(0,APC_WHEEL,z,.20,.17,.20,black,0,10,6)}
 const shape={width:1.22,radius:APC_WHEEL,frontRadius:APC_WHEEL,rearRadius:APC_WHEEL,frontHalf:1.0,rearHalf:1.0,frontTyreScale:1.3,rearTyreScale:1.3};
 const lampAnchors=lampGroups(m.frontEmitters,lampCentres(m,12,true)),tailAnchors=lampGroups(m.rearEmitters,lampCentres(m,11,false));
 return {body:m.build(),rollHull:policeSupportHull(m,shape,1.75),wheels:[-1,1].map(s=>swatWheel(s,APC_WHEEL,.185,'b9c2c5',8)),axles:APC_AXLES,lampAnchors,tailAnchors,frontEmitters:m.frontEmitters,rearEmitters:m.rearEmitters,tail,nose,wb:1.75,w:1.20,roof,frontHalf:1.0,rearHalf:1.0,wheelRadius:APC_WHEEL}
}
// ---------- Police fleet (v124): own bodies, marking follows in the shader.
const POLICE_BLACK='1a1d22',POLICE_WHITE='f3f4f5';
// Flat strokes from the plate font. at(u,v) maps metres to the surface.
function policeText(m,text,at,n,size,width,gap,bold,col,mat=0){
 const step=width+gap,W=text.length*step-gap;
 for(let c=0;c<text.length;c++)for(const line of plateFont[text[c]]||[])for(let j=1;j<line.length;j++){
   const G=q=>[c*step+q[0]/4*width-W/2,(q[1]/6-.5)*size],A=G(line[j-1]),B=G(line[j]),l=hypot(B[0]-A[0],B[1]-A[1])||1,dx=(B[0]-A[0])/l*bold/2,dy=(B[1]-A[1])/l*bold/2,k=max(1,Math.ceil(l/.10));
   for(let i=0;i<k;i++){const e=i?0:.55,f=i===k-1?.55:0,p=[mix(A[0],B[0],i/k)-dx*e,mix(A[1],B[1],i/k)-dy*e],q=[mix(A[0],B[0],(i+1)/k)+dx*f,mix(A[1],B[1],(i+1)/k)+dy*f];
     m.quad(at(p[0]-dy,p[1]+dx),at(q[0]-dy,q[1]+dx),at(q[0]+dy,q[1]-dx),at(p[0]+dy,p[1]-dx),col,mat,null,Array(4).fill(n))}
 }
}
// Badge of the fictional force: gold ring, dark field, five-petal blossom.
function policeBadge(m,at,n,R){
 const ring=(r0,r1,lift,col,mat=0)=>{for(let i=0;i<20;i++){const a=i/20*TAU,b=(i+1)/20*TAU,P=(r,t)=>at(cos(t)*r*R,sin(t)*r*R,lift);m.quad(P(r0,a),P(r1,a),P(r1,b),P(r0,b),col,mat,null,Array(4).fill(n))}};
 ring(.80,1,.006,'d2a23c');ring(.42,.80,.006,'1c2740');ring(0,.42,.006,'1c2740');
 for(let k=0;k<5;k++){const a=k*TAU/5+PI/2,P=(r,t)=>at(cos(a+t)*r*R,sin(a+t)*r*R,.010),o=[[.10,-.25],[.42,-.50],[.66,-.36],[.74,-.13],[.63,0],[.74,.13],[.66,.36],[.42,.50],[.10,.25]];
   for(let i=1;i<o.length-1;i++)m.tri(P(...o[0]),P(...o[i]),P(...o[i+1]),'f3a8c4',0,[n,n,n])}
 for(let i=0;i<10;i++){const P=(r,t)=>at(cos(t)*r*R,sin(t)*r*R,.013);m.tri(P(0,0),P(.15,i/10*TAU),P(.15,(i+1)/10*TAU),'d2a23c',0,[n,n,n])}
}
// Roof light bar: blue half left, red half right, clear modules between them.
function policeLightBar(m,y,z,w,l=.27){
 for(const s of [-1,1])m.box(s*w*.34,y-.045,z,.07,.06,l*.6,'171a1f');
 coachBox(m,0,y,z,w*2,.045,l,.018,'1b1f25');
 const n=3,seg=w/n;for(const s of [-1,1])for(let i=0;i<n;i++){const x=s*seg*(i+.5),lit=i!==1;coachBox(m,x,y+.045,z,seg*.94,.090,l*.92,.026,lit?(s<0?'396bff':'ff1744'):'e9eef2',lit?22:0)}
}
// Black push bar with two uprights in front of the nose.
function policePushBar(m,z,half,y0,y1,rad=.034,cross=2){
 for(const s of [-1,1]){m.tube([s*half,y0,z-.03],[s*half,y1-.05,z-.05],rad,rad,'1b1e22',0,10);m.tube([s*half,y1-.05,z-.05],[s*half*.86,y1,z+.06],rad,rad,'1b1e22',0,10);m.box(s*half,y0,z+.06,.05,.09,.18,'1b1e22')}
 for(let i=0;i<cross;i++){const y=mix(y0+.05,y1-.09,cross>1?i/(cross-1):.5);m.tube([-half,y,z-.05],[half,y,z-.05],rad*.72,rad*.72,'1b1e22',0,8)}
}
// Equipment and lettering on the car shaped bodies.
function policeCarDetails(m,id,D,c){
 const {panel,topAt,endShape,hoodPoint,widthAt,nose,tail,front,back,roof,faceW}=c;
 const skinAt=(s,z,y)=>{const p=panel(clamp(z,nose+.02,tail-.02),s);for(let k=0;k<5;k++)if(y<=p[k+1][1]){const f=clamp((y-p[k][1])/max(.001,p[k+1][1]-p[k][1]));return [mix(p[k][0],p[k+1][0],f),max(y,p[0][1]),mix(p[k][2],p[k+1][2],f)]}return p[5]};
 const side=(s,z,y,l=.007)=>(u,v,o=0)=>{const p=skinAt(s,z-s*u,y+v);return [p[0]+s*(l+o),p[1],p[2]]};
 const rare=c.parts.rareLivery,K=rare?{...D.police,...D.police.rare}:D.police;
 for(const s of [-1,1]){
   const N=norm([s,.12,0]);
   policeBadge(m,side(s,K.badge[0],K.badge[1],0),N,K.badge[2]);
   policeText(m,'POLICE',side(s,K.text[0],K.text[1],.012),N,K.text[2],K.text[2]*.60,K.text[2]*.20,K.text[2]*.17,K.text[3]);
   policeText(m,'110',side(s,K.num[0],K.num[1],.012),N,K.num[2],K.num[2]*.58,K.num[2]*.20,K.num[2]*.17,K.num[3]);
 }
 // Bonnet lettering is read from the front, the tail from behind.
 policeText(m,'POLICE',(u,v)=>hoodPoint(K.hood[0]+v,-u,.020),[0,1,0],K.hood[1],K.hood[1]*.62,K.hood[1]*.22,K.hood[1]*.17,K.hood[2]);
 policeText(m,'POLICE',(u,v)=>[u,K.rear[0]+v,endShape(u,tail)+.012],[0,0,1],K.rear[1],K.rear[1]*.62,K.rear[1]*.22,K.rear[1]*.17,'f3f4f5');
 policeLightBar(m,roof+.075,K.bar[0],K.bar[1]);
 if(K.push)policePushBar(m,nose-.10,K.push[0],K.push[1],K.push[2],.030,K.push[3]??2);
 m.tube([.30,roof+.01,back-.55],[.31,roof+.52,back-.36],.005,.003,'15181c',0,5,false);
 if(K.spot){const z=front+.12,y=topAt(z)+.16,x=-widthAt(z)*.93;m.tube([x,y-.10,z],[x-.03,y,z-.02],.012,.012,'20242a',0,6);m.tube([x-.03,y,z-.08],[x-.03,y,z+.05],.058,.040,'c4ccd2',10,14);m.tube([x-.03,y,z-.086],[x-.03,y,z-.078],.050,.050,'dfe8ee',9,14)}
 if(K.grille4)for(const s of [-1,1])for(let i=0;i<5;i++){const z=back-.40+i*.085;m.tube(c.glassPoint?[s*(widthAt(z)*.80),topAt(z)+.05,z]:[0,0,0],[s*(widthAt(z)*.70),mix(topAt(z),roof,.62),z],.004,.004,'8b949c',10,4,false)}
}
// Tall police vehicles from flat, folded panels: 3 SUV, 4 pickup, 6/7 off-roader.
const POLICE_UTILITY={
 3:{w:1.05,nose:-2.40,tail:2.36,wb:1.48,sill:.42,crease:.80,belt:1.13,hoodN:1.02,F:-1.00,T:-.42,roof:1.86,R:2.00,B:2.30,tum:.17,wheel:1.10,arch:.545,rim:3,finish:1,mode:4,rear:3,lampW:.44,lampH:.20,lampY:.86,windows:[[-.80,.04],[.13,1.02],[1.12,1.92]],bar:[.02,.70],push:[.50,.42,1.00],flare:.045,text:[.50,.905,.125],num:[1.98,.96,.13]},
 4:{w:1.07,nose:-2.62,tail:2.66,wb:1.56,sill:.54,crease:.92,belt:1.24,hoodN:1.16,F:-1.02,T:-.46,roof:1.94,R:.92,B:1.10,tum:.16,wheel:1.17,arch:.585,rim:6,finish:2,mode:8,rear:8,lampW:.42,lampH:.24,lampY:.96,windows:[[-.80,.02],[.11,.86]],bar:[-.05,.74],push:[.62,.50,1.24],flare:.035,bed:true,text:[1.86,1.165,.105],num:[2.43,.86,.115]},
 6:{w:1.16,nose:-2.42,tail:2.40,wb:1.48,sill:.70,crease:1.00,belt:1.34,hoodN:1.24,F:-.72,T:-.52,roof:2.02,R:1.46,B:2.32,tum:.12,wheel:1.30,arch:.640,rim:15,finish:7,mode:7,rear:14,lampW:.27,lampH:.25,lampY:1.03,windows:[[-.60,.10],[.20,.90]],bar:[-.10,.78],push:[.52,.62,1.20],flare:.02,boxy:true,text:[.545,1.12,.115],num:[1.96,1.16,.13]}
};
function buildPoliceUtility(t,kind){
 const U=POLICE_UTILITY[kind===7?6:kind],heavy=kind===7,{w,nose,tail,wb,sill,crease,belt,hoodN,F,T,roof,R,B,tum}=U,m=new Mesh(),paint=8,black='1c1f24',trim='23272c',W='ffffff';
 const radius=.362*U.wheel,half=w-.115,shape={...vehicleShape(4,t),width:w,bodyScale:1,wheelScale:U.wheel,radius,frontRadius:radius,rearRadius:radius,half,frontHalf:half,rearHalf:half,tyreScale:U.boxy?1.34:1.12};
 const face=(pts,n,col=W,mat=paint)=>{if(vdot(cross(vsub(pts[1],pts[0]),vsub(pts[2],pts[0])),n)<0)pts=[...pts].reverse();for(let i=1;i<pts.length-1;i++)if(pts.length===4){m.quad(...pts,col,mat);break}else m.tri(pts[0],pts[i],pts[i+1],col,mat)};
 const top=z=>z<F?mix(hoodN,belt,clamp((z-nose)/(F-nose))**.8):belt;
 // Rounded plan view at both ends, inclined flanks.
 const plan=z=>w-.115*clamp((nose+.42-z)/.42)**2-.07*clamp((z-tail+.32)/.32)**2;
 const X=(z,y)=>plan(z)-(y<crease?.050*(crease-y)/(crease-sill):.035*clamp((y-crease)/max(.01,top(z)-crease)));
 const low=z=>{let y=sill;for(const a of [-wb,wb]){const d=abs(z-a);if(d<U.arch)y=max(y,U.boxy?radius+min(U.arch*.86,(U.arch-d)*2.1):radius+sqrt(max(0,U.arch**2-d*d)))}return min(y,top(z)-.10)};
 const S=(s,z,y,l=0)=>[s*(X(z,y)+l),y,z],zs=[nose,nose+.10,nose+.22,nose+.42,F,0,tail-.32,tail-.15,tail];
 for(const a of [-wb,wb])for(let i=0;i<=14;i++)zs.push(a-U.arch*cos(i*PI/14));
 const Z=zs.sort((a,b)=>a-b).filter((z,i,a)=>z>=nose&&z<=tail&&(!i||z-a[i-1]>.004));
 for(const s of [-1,1]){
   for(let i=1;i<Z.length;i++){const a=Z[i-1],b=Z[i],ca=max(crease,low(a)),cb=max(crease,low(b));
     if(ca>low(a)+.002||cb>low(b)+.002)face([S(s,a,low(a)),S(s,b,low(b)),S(s,b,cb),S(s,a,ca)],[s,-.1,0]);
     face([S(s,a,ca),S(s,b,cb),S(s,b,top(b)),S(s,a,top(a))],[s,.1,0]);
     // Shoulder and outer bonnet strip.
     const k=b<=F+.001?.60:1;if(k<1)face([S(s,a,top(a)),S(s,b,top(b)),[s*X(b,top(b))*k,top(b)+.055,b],[s*X(a,top(a))*k,top(a)+.055*clamp((a-nose)/.25),a]],[s*.2,1,0])}
   // Arch moulding and wheel house.
   for(const a of [-wb,wb]){const n=14,P=(i,r,l)=>{const q=i*PI/n,z=a-r*cos(q),y=U.boxy?radius+min(r*.86,(r-abs(r*cos(q)))*2.1):radius+r*sin(q);return [s*(X(clamp(z,nose,tail),min(y,top(a)))+l),y,z]};
     for(let i=0;i<n;i++){face([P(i,U.arch,U.flare),P(i+1,U.arch,U.flare),P(i+1,U.arch+.085,.004),P(i,U.arch+.085,.004)],[s,.3,0],trim,0);face([P(i,U.arch,U.flare),P(i+1,U.arch,U.flare),P(i+1,U.arch,-.06),P(i,U.arch,-.06)],[0,-1,0],'111316',0)}
     keiWheelHouse(m,s,a,U.arch-.004,radius,z=>w-.03,w-.46,14,()=>top(a)-.03)}
   // Sill guard and step.
   const z0=-wb+U.arch+.06,z1=wb-U.arch-.06;coachBox(m,s*(w-.07),sill-.12,(z0+z1)/2,.17,.15,z1-z0,.03,trim);
   m.tube([s*(w+.02),sill-.10,z0+.04],[s*(w+.02),sill-.10,z1-.04],.034,.034,heavy||U.boxy?'aeb6bc':'2b3036',heavy||U.boxy?10:0,10);
   // Cabin side: painted frame, separate dark panes.
   const xc=y=>mix(plan(0)-.055,plan(0)-tum,clamp((y-belt)/(roof-belt))),C=(z,y,l=0)=>[s*(xc(y)+l),y,z],zf=y=>mix(F,T,(y-belt)/(roof-belt)),zr=y=>mix(B,R,clamp((y-belt)/(roof-belt)));
   const ry=roof-.05;face([C(zf(belt),belt-.02),C(zr(belt),belt-.02),C(zr(ry),ry),C(zf(ry),ry)],[s,.2,0]);
   if(!U.bed)face([S(s,F,belt),S(s,B-.02,belt),C(B-.02,belt-.004),C(F,belt-.004)],[0,1,0]);else face([S(s,F,belt),S(s,B,belt),C(B,belt-.004),C(F,belt-.004)],[0,1,0]);
   for(const [a,b] of U.windows){const y0=belt+.055,y1=roof-.115,pts=[[max(a,zf(y0)+.09),y0],[min(b,zr(y0)-.09),y0],[min(b,zr(y1)-.08),y1],[max(a,zf(y1)+.10),y1]];if(pts[2][0]-pts[3][0]<.05)continue;
     face(pts.map(([z,y])=>C(z,y,.008)),[s,.2,0],black,0);const c=[0,1].map(k=>pts.reduce((v,p)=>v+p[k]/4,0));face(pts.map(([z,y])=>C(mix(z,c[0],.06),mix(y,c[1],.09),.013)),[s,.2,0],'2f3d49',9)}
   // Shut lines, handles, hinges.
   const doors=U.windows.slice(0,2);for(const z of [doors[0][0]-.03,(doors[0][1]+doors[1][0])/2,doors[1][1]+.05]){const y0=max(sill+.02,low(z)+.02);for(const [a,b] of [[y0,max(y0,crease)],[max(y0,crease),belt-.01]])m.tube(S(s,z,a,.003),S(s,z,b,.003),.004,.004,'0d0f12',0,4,false)}
   for(const [a,b] of doors){const p=S(s,b-.16,belt-.12,.012);m.box(p[0],p[1]-.02,p[2],.030,.040,.16,black);if(U.boxy)for(const y of [crease+.02,belt-.13]){const q=S(s,a+.03,y,.012);m.box(q[0],q[1],q[2],.035,.055,.10,'8f979d',10)}}
   m.tube([s*(plan(F)-.06),belt+.05,F+.22],[s*(w+.13),belt+.16,F+.18],.024,.020,black,0,7);
   coachBox(m,s*(w+.18),belt+.07,F+.17,.17,.25,.12,.03,black);m.box(s*(w+.18),belt+.095,F+.236,.135,.19,.008,'9fb0bc',9);
   // Lamps with the regular optics of the game.
   const HL=(u,v,d=0)=>[s*(X(nose,U.lampY)-.055-U.lampW*.5+u*U.lampW),U.lampY+v*U.lampH,nose-.022-d];attachEmitters(m,true,s,lampPattern(m,HL,s,U.mode,true,lampOct,0,1));
   const TL=(u,v,d=0)=>[s*(X(tail,belt-.2)-.13+u*.20),(U.bed?.98:belt-.16)+v*(U.boxy?.20:.32),tail+.014+d];attachEmitters(m,false,s,lampPattern(m,TL,s,U.rear,false));
   // Marking: badge on the front door, lettering behind it, number at the rear.
   const at=(z,y,l=.007)=>(u,v,o=0)=>S(s,z-s*u,y+v,l+o),N=[s,0,0];
   policeBadge(m,at((doors[0][0]+doors[0][1])/2,(crease+belt)/2-.07,0),N,.165);
   const onWhite=!U.bed;policeText(m,'POLICE',at(U.text[0],U.text[1]),N,U.text[2],U.text[2]*.60,U.text[2]*.20,U.text[2]*.17,onWhite?'15181c':'f3f4f5');
   policeText(m,'110',at(U.num[0],U.num[1]),N,U.num[2],U.num[2]*.58,U.num[2]*.20,U.num[2]*.17,'f3f4f5')
 }
 // Bonnet centre with a raised field.
 const hb=z=>X(z,top(z))*.60,hy=z=>top(z)+.055*clamp((z-nose)/.25);
 for(let i=0;i<8;i++){const a=mix(nose,F,i/8),b=mix(nose,F,(i+1)/8),q=.70,L=z=>hy(z)+.028*clamp((z-nose-.1)/.2);face([[-hb(a)*q,L(a),a],[hb(a)*q,L(a),a],[hb(b)*q,L(b),b],[-hb(b)*q,L(b),b]],[0,1,0]);for(const s of [-1,1])face([[s*hb(a),hy(a),a],[s*hb(b),hy(b),b],[s*hb(b)*q,L(b),b],[s*hb(a)*q,L(a),a]],[s*.3,1,0])}
 const hoodAt=(u,v)=>{const z=mix(nose,F,.52)+v;return [-u,hy(z)+.038,z]};policeText(m,'POLICE',hoodAt,[0,1,0],.21,.115,.040,.034,'f3f4f5');
 if(U.boxy)for(const s of [-1,1])for(let i=0;i<5;i++)m.box(s*.33,hy(-1.25-i*.07)+.030,-1.25-i*.07,.30,.012,.030,black);
 // Nose: closed panel, dark grille, bumper.
 face([[-X(nose,sill),sill-.05,nose],[X(nose,sill),sill-.05,nose],[X(nose,hoodN),hoodN,nose],[-X(nose,hoodN),hoodN,nose]],[0,0,-1]);
 const gw=X(nose,U.lampY)-.10-U.lampW;m.box(0,U.lampY-U.lampH*.62,nose-.018,gw*2,U.lampH*1.24,.030,black,55);
 for(let i=0;i<4;i++)m.box(0,U.lampY-U.lampH*.46+i*U.lampH*.30,nose-.040,gw*1.92,.018,.018,U.boxy?'8c949a':'aeb6bd',10);
 const bw=plan(nose)*2-.02;coachBox(m,0,sill-.16,nose-.03,bw,.30,.30,.05,heavy?'9aa2a8':trim,heavy?10:0);m.box(0,sill-.05,nose-.184,bw*.40,.11,.012,'0f1114',55);
 for(const s of [-1,1]){m.box(s*bw*.37,sill-.05,nose-.186,.17,.085,.020,'d7e6ee',12);attachEmitters(m,true,s,[{p:[s*bw*.37,sill-.005,nose-.20],size:.08,weight:.35}]);if(U.boxy||U.bed)m.tube([s*bw*.22,sill-.02,nose-.18],[s*bw*.22,sill-.02,nose-.25],.026,.026,'b23a30',10,8)}
 coachBox(m,0,sill-.14,tail+.03,plan(tail)*2-.02,.26,.24,.05,heavy?'9aa2a8':trim,heavy?10:0);
 policePushBar(m,nose-.19,U.push[0]*(heavy?1.35:1),U.push[1],U.push[2]+(heavy?.10:0),heavy?.052:.038,heavy?3:2);
 if(heavy)coachBox(m,0,sill-.10,nose-.27,2.10,.32,.10,.03,'6e767d',10);
 for(const s of [-1,1])coachBox(m,s*U.push[0]*.55,U.push[2]-.17,nose-.27,.17,.07,.05,.015,s<0?'396bff':'ff1744',22);
 // Windscreen with frame, wipers and roof.
 const ws=(u,v,l=0)=>[u*mix(plan(0)-.075,plan(0)-tum-.02,v),mix(belt,roof-.05,v)+l*.5,mix(F,T,v)-l];
 face([ws(-1,0),ws(1,0),ws(1,1),ws(-1,1)],[0,.4,-1],black,0);
 const panes=U.boxy?[[-.94,-.04],[.04,.94]]:[[-.95,.95]];for(const [a,b] of panes)face([ws(a,.08,.012),ws(b,.08,.012),ws(b,.92,.012),ws(a,.92,.012)],[0,.4,-1],'2f3d49',9);
 for(const u of [-.62,.18])m.tube(ws(u,.05,.028),ws(u+.38,.34,.028),.007,.006,'0f1113',0,5,false);
 const rx=plan(0)-tum,rt=roof+.02;for(const s of [-1,1]){face([[s*rx,roof-.05,T],[s*rx,roof-.05,R],[s*(rx-.09),rt,R-.04],[s*(rx-.09),rt,T+.06]],[s*.6,1,0])}
 face([[-(rx-.09),rt,T+.06],[rx-.09,rt,T+.06],[rx-.09,rt,R-.04],[-(rx-.09),rt,R-.04]],[0,1,0]);
 face([[-rx,roof-.05,T],[rx,roof-.05,T],[rx-.09,rt,T+.06],[-(rx-.09),rt,T+.06]],[0,1,-.6]);face([[-rx,roof-.05,R],[rx,roof-.05,R],[rx-.09,rt,R-.04],[-(rx-.09),rt,R-.04]],[0,1,.6]);
 policeText(m,kind===4?'74':kind===3?'31':'62',(u,v)=>[u,rt+.006,(R+T)/2+.42-v],[0,1,0],.44,.24,.09,.065,'15181c');
 // Rear wall, window, tailgate.
 const rw=(u,v,l=0)=>[u*mix(plan(0)-.075,plan(0)-tum-.02,v),mix(belt,roof-.05,v)+l*.3,mix(B,R,v)+l];
 face([rw(-1,0),rw(1,0),rw(1,1),rw(-1,1)],[0,.3,1]);face([rw(-.86,.14,.010),rw(.86,.14,.010),rw(.86,.86,.010),rw(-.86,.86,.010)],[0,.3,1],'26323c',9);
 face([[-X(tail,sill),sill-.05,tail],[X(tail,sill),sill-.05,tail],[X(tail,belt),belt,tail],[-X(tail,belt),belt,tail]],[0,0,1]);
 if(!U.bed)face([[-X(tail,belt),belt,tail],[X(tail,belt),belt,tail],[plan(0)-.075,belt,B],[-(plan(0)-.075),belt,B]],[0,1,0]);
 policeText(m,'POLICE',(u,v)=>[u,(U.bed?1.02:belt-.17)+v,tail+.012],[0,0,1],.15,.088,.030,.026,'f3f4f5');
 m.box(0,sill+.14,tail+.006,.36,.13,.012,'e9ecee',0);
 if(U.bed){
   // Open bed: inner walls, ribbed floor, rail caps, rack with work lamps.
   const fl=.88,ix=plan(0)-.13;for(const s of [-1,1]){face([[s*ix,fl,B],[s*ix,fl,tail-.08],[s*ix,belt,tail-.08],[s*ix,belt,B]],[-s,0,0],'2a2e33',0);face([S(s,B,belt),S(s,tail,belt),[s*ix,belt+.012,tail-.08],[s*ix,belt+.012,B]],[0,1,0],trim,0);m.tube([s*ix,belt,B+.10],[s*(ix-.06),roof+.02,B+.06],.036,.036,black,0,10);m.tube([s*(ix-.04),belt+.42,B+.08],[s*ix,belt+.02,B+.78],.028,.028,black,0,8);coachBox(m,s*.52,roof+.03,B+.05,.26,.09,.07,.02,'e6eef3',0)}
   m.tube([-(ix-.06),roof+.02,B+.06],[ix-.06,roof+.02,B+.06],.036,.036,black,0,10);
   face([[-ix,fl,B],[ix,fl,B],[ix,fl,tail-.08],[-ix,fl,tail-.08]],[0,1,0],'22262a',0);for(let i=0;i<7;i++)m.box(-.75+i*.25,fl,(B+tail)/2-.04,.06,.02,tail-B-.12,'30353a',0);
   face([[-ix,fl,tail-.08],[ix,fl,tail-.08],[ix,belt,tail-.08],[-ix,belt,tail-.08]],[0,0,-1],'2a2e33',0);face([[-X(tail,belt),belt,tail],[X(tail,belt),belt,tail],[ix,belt+.012,tail-.08],[-ix,belt+.012,tail-.08]],[0,1,0],trim,0);
   coachBox(m,0,fl,B+.27,ix*1.86,.34,.40,.03,'3c434a',10)
 }else if(U.boxy){
   // Spare wheel carrier, snorkel and roof pods.
   m.tube([.34,1.28,tail+.02],[.34,1.28,tail+.24],.40,.40,'17191c',54,26);m.tube([.34,1.28,tail+.235],[.34,1.28,tail+.25],.22,.20,'8e969c',10,20);
   m.tube([w-.02,1.30,-.95],[w-.02,1.36,-.78],.045,.045,black,0,8);m.tube([w-.02,1.36,-.78],[plan(0)-tum+.03,roof+.02,-.50],.045,.045,black,0,8);m.box(plan(0)-tum+.03,roof,-.54,.10,.13,.13,black);
   for(const s of [-1,1])for(const k of [0,1])coachBox(m,s*(.62+k*.20),rt+.005,T+.03,.16,.10,.08,.02,'e8f0f4',0)
 }else for(const s of [-1,1]){m.tube([s*(rx-.10),rt+.05,T+.35],[s*(rx-.10),rt+.05,R-.15],.018,.018,black,0,8);for(const z of [T+.40,R-.20])m.box(s*(rx-.10),rt,z,.04,.05,.09,black)}
 policeLightBar(m,rt+.075,U.bar[0],U.bar[1],.30);
 m.tube([-.52,rt,R-.35],[-.53,rt+.62,R-.12],.006,.003,'15181c',0,5,false);
 m.box(0,sill-.14,0,w*1.5,.16,tail-nose-.35,'15181b');
 const wheels=[-1,1].map(s=>wheelGeometry(U.rim,s,shape,U.finish)),lampAnchors=lampGroups(m.frontEmitters,lampCentres(m,12,true)),tailAnchors=lampGroups(m.rearEmitters,lampCentres(m,11,false));
 return {body:m.build(),rollHull:policeSupportHull(m,shape,wb),wheels,lampAnchors,tailAnchors,frontEmitters:m.frontEmitters,rearEmitters:m.rearEmitters,tail,nose,wb,w,roof,frontHalf:half,rearHalf:half,wheelRadius:radius,beacon:[U.bar[1]*.66,rt+.17,U.bar[0]]}
}
// Shader marking: 13 patrol, 14/15 interceptor, 16 cruiser, 17 highway, 18 utility.
const policeLivery=v=>v.rareLivery?115:policeShapes[v.policeBody]?.police.livery||(v.heavyPolice&&POLICE_UTILITY[v.copClass===7?6:v.copClass]?118:0);
function buildPoliceSUV(t,kind=3){
 if(kind===5)return buildSwatTruck(t);
 if(kind===POLICE_CARRIER)return buildWheeledCarrier(t);
 return buildPoliceUtility(t,kind)
}
function carAssets(v,low=false){
 const t=v.tune,id=bodyId(v),tag=[id,!!t.rareLivery,v.heavyPolice?'utility'+v.copClass:'car',t.kit,t.wing,t.rim,t.rimFinish||0,rimColorHex(t)||0,t.rimLipColor||0,t.headlight||0,t.taillight||0,t.rallyLights||0,t.roofLights||0,t.popupMode||0,t.lampHousing||0,t.lampTint||0,t.wingMaterial||0,t.susp,t.hood,t.exhaust,t.splitter,t.rearLip||0,brakeHex(t,'front'),brakeHex(t,'rear'),t.customRimLip||'',t.customTyreWall||'',t.customTyreText||'',t.brakes||0,t.tyreWall||0,t.tyreWallColor||0,tyreLabel(t),t.tyreTextColor||0,t.neon===5,!!v.police,low,...Object.keys(tuneRanges).filter(k=>k!=="rideHeight"&&k!=="wrapScale"&&!k.endsWith("Camber")).map(k=>tuneValue(t,k))].join('/');
 if(!vehicles.has(tag)){
   if(vehicles.size>=32){let key=vehicles.keys().next().value,old=vehicles.get(key);gpu.remove(old.body);for(const q of old.far||[])if(q)new Set([q.body,...q.wheels||[],...q.rearWheels||[]]).forEach(m=>gpu.remove(m));new Set([...old.wheels,...(old.rearWheels||[]),...(old.frontCalipers||[]),...(old.rearCalipers||[])]).forEach(m=>gpu.remove(m));vehicles.delete(key)}
   const tap=meshTap,own=v===player||v.showroom;meshTap=own?null:new Map();
   try{const made=v.heavyPolice?buildPoliceSUV(t,v.copClass):low?trafficCar(v.id,t):buildCar(id,t,v.police);if(!own)made.source=meshTap;vehicles.set(tag,made)}finally{meshTap=tap}
 }
 const asset=vehicles.get(tag);vehicles.delete(tag);vehicles.set(tag,asset);return asset
}
// Joins all corners inside one small cube. Neighbouring parts share the joined
// point, so no gaps open; colour, material and facing stay separate.
function simplifyMesh(parts,cell){
 const out=new Mesh(),points=new Map(),corners=new Map(),seen=new Set();
 for(const {mesh,at} of parts){
   const D=mesh.data,I=mesh.indices,n=D.length/12,map=new Int32Array(n);
   for(let i=0;i<n;i++){
     const o=i*12;let x=D[o],y=D[o+1],z=D[o+2],nx=D[o+3],ny=D[o+4],nz=D[o+5];
     if(at){x+=at[0];y+=at[1];z+=at[2]}
     // Lamps and light bar keep a finer raster, they are seen first.
     const lit=D[o+9]===11||D[o+9]===12||D[o+9]===22,size=lit?min(cell,.03):cell;
     const cellKey=(((round(x/size)+2048)*4096+round(y/size)+2048)*4096+round(z/size)+2048)*2+(lit?1:0);
     let p=points.get(cellKey);if(!p)points.set(cellKey,p={id:points.size,x:0,y:0,z:0,n:0});
     p.x+=x;p.y+=y;p.z+=z;p.n++;
     const ax=abs(nx),ay=abs(ny),az=abs(nz),side=ax>=ay&&ax>=az?nx>0?0:1:ay>=az?ny>0?2:3:nz>0?4:5;
     const key=((((p.id*6+side)*256+D[o+9])*16+clamp(round(D[o+6]*12),0,15))*16+clamp(round(D[o+7]*12),0,15))*16+clamp(round(D[o+8]*12),0,15);
     let q=corners.get(key);if(!q)corners.set(key,q={id:corners.size,p,s:[0,0,0,0,0,0,0,0,0],n:0});
     q.s[0]+=nx;q.s[1]+=ny;q.s[2]+=nz;for(let k=0;k<3;k++)q.s[3+k]+=D[o+6+k];q.s[6]=D[o+9];q.s[7]+=D[o+10];q.s[8]+=D[o+11];q.n++;map[i]=q.id;
   }
   for(let i=0;i<I.length;i+=3)out.indices.push(map[I[i]],map[I[i+1]],map[I[i+2]])
 }
 const list=[...corners.values()],keep=[];
 for(let i=0;i<out.indices.length;i+=3){
   const [a,b,c]=[out.indices[i],out.indices[i+1],out.indices[i+2]],pa=list[a].p.id,pb=list[b].p.id,pc=list[c].p.id;
   if(pa===pb||pb===pc||pa===pc)continue;
   // Same three corners in the same turning direction: one triangle is enough.
   const m=min(a,b,c),code=(a,b,c)=>(a*65536+b)*65536+c,key=a===m?code(a,b,c):b===m?code(b,c,a):code(c,a,b);if(seen.has(key))continue;seen.add(key);keep.push(a,b,c)
 }
 // Corners no longer used are dropped.
 const remap=new Map();out.indices=keep.map(i=>{
   let id=remap.get(i);if(id!==undefined)return id;
   const {p,s,n}=list[i],l=hypot(s[0],s[1],s[2])||1;id=remap.size;remap.set(i,id);
   out.data.push(p.x/p.n,p.y/p.n,p.z/p.n,s[0]/l,s[1]/l,s[2]/l,s[3]/n,s[4]/n,s[5]/n,s[6],s[7]/n,s[8]/n);return id
 });
 return out
}
// Distance versions of a finished car. 1: fewer corners, turning wheels.
// 2: one single mesh including the wheels.
const FAR_CELLS=[0,.045,.10];
let farBuiltAt=-1;
function farVehicle(assets,level){
 const src=assets.source;assets.far??=[];
 if(assets.far[level]||!src)return assets.far[level]||assets.far[3-level]||null;
 // At most one build in a while: no jerk when a whole patrol appears.
 if(wall-farBuiltAt<.12&&wall>=farBuiltAt)return assets.far[3-level]||null;farBuiltAt=wall;
 const cell=FAR_CELLS[level],body=src.get(assets.body),wheels=assets.wheels.map(m=>src.get(m)),rear=(assets.rearWheels||assets.wheels).map(m=>src.get(m));
 if(!body||wheels.some(m=>!m)||rear.some(m=>!m)){assets.source=null;return null}
 let made;
 if(level===1){
   const slim=m=>simplifyMesh([{mesh:m}],.062).build(),W=wheels.map(slim);
   made={body:simplifyMesh([{mesh:body}],cell).build(),wheels:W,rearWheels:rear.every((m,i)=>m===wheels[i])?W:rear.map(slim)}
 }else{
   const parts=[{mesh:body}];
   for(const [i,side] of [[0,-1],[1,1]])for(const axle of assets.axles||[-assets.wb,assets.wb]){
     const front=axle<0;parts.push({mesh:(front?wheels:rear)[i],at:[side*((front?assets.frontHalf:assets.rearHalf)??assets.wheelHalf??assets.w-.091),(front?assets.frontWheelRadius:assets.rearWheelRadius)??assets.wheelRadius??.362,axle]})
   }
   made={body:simplifyMesh(parts,cell).build(),wheels:null}
 }
 assets.far[level]=made;if(assets.far[1]&&assets.far[2])assets.source=null;
 return made
}
// 0 full, 1 simplified, 2 single mesh. Measured from the camera; a telephoto
// view counts as closer. The own car always keeps every detail.
function vehicleDetail(v,shadow,mirror){
 if(v===player||v.showroom||v.ghost||v===cinematic?.target)return 0;
 const eye=gpu.cam?.eye,d=eye?hypot(v.x-eye[0],v.z-eye[2])*min(1.25,(gpu.cam.fov||.96)/.96):dist2(v,player);
 const q=profile.turbo120||effectiveBudget()>=2?0:profile.quality,one=[24,30,36,40][q],two=[56,70,84,98][q];
 if(shadow)return d>two*.6?2:d>one*.6?1:0;
 if(mirror)return d>42?2:d>13?1:0;
 // A little play at the border, so nothing flickers between two versions.
 const was=v.detail||0,level=d>two+(was===2?-4:4)?2:d>one+(was>=1?-3:3)?1:0;
 return v.detail=v.flip||v.wreck?min(1,level):level
}
function vehicleOutside(v,planes){
 if(v===cinematic?.target)return false;
 const box=(o,s)=>[o.x-s,(o.y||0)-2,o.z-s,o.x+s,(o.y||0)+5.5,o.z+s];
 return outsideFrustum(box(v,v.truck?6:3.6),planes,.5)&&!(v.trailer&&!outsideFrustum(box(v.trailer,9),planes,.5))
}
// Shadows, reflections and the picture ask for the same pose several times.
function groundCarFrame(v){
 const w=v.wheelPlane,now=[v.x,v.y,v.z,v.a,v.air,v.flightPitch,v.vy,v.air>0?v.speed:0,v.roll,v.ground,v.showroom,w?.x,w?.z,w?.pitch,w?.roll,w?.lift],c=v.poseCache;
 if(c&&c.now.every((n,i)=>n===now[i]||n!==n&&now[i]!==now[i]))return c.frame;
 const frame=measureCarFrame(v);
 if(!v.showroom)Object.defineProperty(v,'poseCache',{value:{now,frame},configurable:true,writable:true,enumerable:false});
 return frame
}
function measureCarFrame(v){
 const {a,x,y,z}=v,bridge=!v.showroom&&bridgeAt(x,z),lift=v.showroom?0:bridge&&bridgeDrivingHeight(x,z,y)!=null?.146+roadLift(bridge.b.route):v.ground===0?.148:v.ground===1?.114:.046;
 let slope=0,cant=0,settle=0;
 if(v.air>0){
   slope=clamp(v.flightPitch??Math.atan2(v.vy,max(7,v.speed))*.78,-.65,.65);cant=v.roll*.55
 }else if(!v.showroom&&v.wheelPlane&&hypot(v.x-v.wheelPlane.x,v.z-v.wheelPlane.z)<2.4){
   slope=v.wheelPlane.pitch;cant=v.wheelPlane.roll;settle=v.wheelPlane.lift;
 }else if(!v.showroom){
   slope=clamp(Math.atan((driveHeight(x+sin(a),z-cos(a),y)-driveHeight(x-sin(a),z+cos(a),y))*.5),-.47,.47);
   cant=parkingSurface(x,z,y)?0:Math.atan((driveHeight(x+cos(a),z+sin(a),y)-driveHeight(x-cos(a),z-sin(a),y))*.5)
 }
 return mul(matrix(x,y+lift+settle,z,a),mul(Xrot(slope),Zrot(cant)))
}
function policeSupportHull(m,shape,wb){
 const directions=[];
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)if(x||y||z)directions.push({x,y,z,best:-Infinity,p:null});
 for(let i=0;i<m.data.length;i+=12){
   const x=m.data[i],y=m.data[i+1],z=m.data[i+2];
   for(const d of directions){const v=x*d.x+y*d.y+z*d.z;if(v>d.best){d.best=v;d.p=[x,y,z]}}
 }
 const hull=directions.map(d=>d.p).filter(Boolean);
 for(const side of [-1,1])for(const axle of [-1,1])for(let k=0;k<16;k++){
   const a=TAU*k/16;
   const radius=(axle<0?shape.frontRadius:shape.rearRadius)??shape.radius;
   hull.push([side*((axle<0?shape.frontHalf+.145*shape.frontTyreScale:shape.rearHalf+.145*shape.rearTyreScale)),radius*(1+cos(a)),wb*axle+radius*sin(a)])
 }
 return hull
}
function carFrame(v){
 if(!v.flip)return groundCarFrame(v);
 const f=v.flip,shape=vehicleShape(v.id,v.tune||standard(v.id)),center=.81,w=max(shape.width,shape.frontHalf+.145*shape.frontTyreScale,shape.rearHalf+.145*shape.rearTyreScale);
 const base=groundCarFrame({...v,y:driveHeight(v.x,v.z,v.y),air:0,roll:0});
 const rotation=mul(Xrot(f.p),Zrot(f.r));
 // Bounding support is evaluated from the rotated roof, body and wheel corners.
 // The whole vehicle pivots around its centre, including wheels and shadow caster.
 const support=v.flipHull?max(...v.flipHull.map(([x,y,z])=>-((x*sin(f.r)+(y-center)*cos(f.r))*cos(f.p)-z*sin(f.p)))):abs(cos(f.r))*(cos(f.r)>0?center:1.0)+abs(sin(f.r))*w+abs(sin(f.p))*1.65;
 return mul(base,mul(matrix(0,f.hop+support,0),mul(rotation,matrix(0,-center,0))))
}
function truckFrame(p){return mul(matrix(p.x,p.y,p.z,p.a),mul(Xrot(p.pitch),Zrot(p.roll)))}
// AIR ONE: original faceted police airframe. Local forward is -Z.
// Shared anchors keep animated rotors aligned with the static airframe.
const AIR_ONE_ROTOR=[0,2.06,.02],AIR_ONE_TAIL=[0,1.10,5.12];
// Hull sections, right half: z, then x/y of roof edge, sill, waist and chine.
// The canopy sits between roof edge and sill from the third to the seventh one.
const AIR_ONE_HULL=[
 [-4.02,.10,-.33,.17,-.38,.19,-.44,.12,-.49],[-3.38,.24,-.09,.41,-.20,.47,-.38,.29,-.58],[-2.92,.33,.07,.60,-.10,.70,-.37,.41,-.68],
 [-2.15,.42,.56,.85,-.01,.95,-.37,.57,-.77],[-1.38,.49,.97,.99,.07,1.09,-.35,.66,-.83],[-.62,.55,1.09,1.05,.20,1.15,-.33,.71,-.85],[-.10,.58,1.11,1.08,.42,1.18,-.31,.73,-.84],
 [.88,.56,1.03,1.05,.45,1.15,-.26,.70,-.77],[1.72,.42,.83,.80,.42,.86,-.11,.52,-.53],[2.55,.27,.67,.46,.40,.48,.06,.30,-.16],[3.75,.17,.63,.27,.47,.27,.24,.17,.12],[4.72,.11,.63,.18,.51,.18,.34,.11,.25]];
function buildAirOneMeshes(){
 const h=new Mesh(),r=new Mesh(),tailRotor=new Mesh(),SKIN=122,silver='b4bbc2',light='d3d9de',grey='8b959e',belly='6b7680',blue='1c4590',navy='14306b',yellow='f0dc2e',frame='2a3036',dark='14181c',metal='98a3ac';
 // Orient custom panels outwards for the colour and shadow passes.
 function face(m,pts,n,col,mat=0){
   if(vdot(cross(vsub(pts[1],pts[0]),vsub(pts[2],pts[0])),n)<0)pts=[...pts].reverse();
   if(pts.length===3)m.tri(...pts,col,mat);else if(pts.length===4)m.quad(...pts,col,mat);
   else for(let i=1;i<pts.length-1;i++)m.tri(pts[0],pts[i],pts[i+1],col,mat)
 }
 const H=AIR_ONE_HULL,corner=(j,k)=>[H[j][1+k*2],H[j][2+k*2],H[j][0]];
 // Section corner k (0 roof edge .. 3 chine) at any z.
 const at=(z,k)=>{let j=0;while(j<H.length-2&&z>H[j+1][0])j++;const f=clamp((z-H[j][0])/(H[j+1][0]-H[j][0])),A=corner(j,k),B=corner(j+1,k);return [mix(A[0],B[0],f),mix(A[1],B[1],f),z]};
 // Point on the flank: band k between two corners, v from its upper edge.
 const flank=(side,z,k,v,lift=.008)=>{const A=at(z,k),B=at(z,k+1),dx=B[0]-A[0],dy=B[1]-A[1],l=hypot(dx,dy)||1;return [side*(mix(A[0],B[0],v)-dy/l*lift),mix(A[1],B[1],v)+dx/l*lift,z]};
 const flankY=(side,z,k,y,lift)=>{const A=at(z,k)[1],B=at(z,k+1)[1];return flank(side,z,k,(y-A)/(B-A),lift)};
 const bandNormal=k=>side=>[side,[.6,.1,-.6][k],0];
 function strip(side,k,z0,z1,v0,v1,slant,col,lift=.008,mat=SKIN){
   // Short pieces keep decals on the skin across section joints.
   const n=max(1,Math.ceil(abs(z1-z0)/.26)),m=2;for(let i=0;i<n;i++)for(let j=0;j<m;j++){const P=(u,q)=>{const v=mix(v0,v1,q);return flank(side,mix(z0,z1,u)+slant*v,k,v,lift)};face(h,[P(i/n,j/m),P((i+1)/n,j/m),P((i+1)/n,(j+1)/m),P(i/n,(j+1)/m)],bandNormal(k)(side),col,mat)}
 }
 const seam=(side,k,pts,w=.011,col='59636c')=>{for(let i=0;i<pts.length-1;i++){const [a,b]=pts[i],[c,d]=pts[i+1],n=max(1,Math.ceil(abs(c-a)/.3)),A=q=>flank(side,mix(a,c,q),k,mix(b,d,q),.005),L=hypot(c-a,(d-b)*.7)||1,oz=-(d-b)*.7/L*w,ov=(c-a)/L*w/.7;
   for(let j=0;j<n;j++){const e=j/n,f=(j+1)/n,P=(q,s)=>flank(side,mix(a,c,q)+oz*s,k,mix(b,d,q)+ov*s,.005);face(h,[P(e,0),P(f,0),P(f,1),P(e,1)],bandNormal(k)(side),col)}}};
 function lettering(text,side,z0,k,yMid,size,width,gap,bold,col){
   // Reads front to back on the left flank and back to front on the right one.
   const step=width+gap,W=text.length*step-gap;
   for(let c=0;c<text.length;c++)for(const line of plateFont[text[c]]||[])for(let j=1;j<line.length;j++){
     const G=q=>[c*step+q[0]/4*width,(q[1]/6-.5)*size],a=G(line[j-1]),b=G(line[j]),l=hypot(b[0]-a[0],b[1]-a[1])||1,dx=(b[0]-a[0])/l*bold/2,dy=(b[1]-a[1])/l*bold/2;
     const P=(u,y)=>flankY(side,z0+(side<0?u:W-u),k,yMid+y,.013);
     face(h,[P(a[0]-dx*.6-dy,a[1]-dy*.6+dx),P(b[0]+dx*.6-dy,b[1]+dy*.6+dx),P(b[0]+dx*.6+dy,b[1]+dy*.6-dx),P(a[0]-dx*.6+dy,a[1]-dy*.6-dx)],bandNormal(k)(side),col)
   }
 }
 const bar=(a,b,w,col=frame,mat=0)=>h.tube(a,b,w,w,col,mat,4,true);
 // ---- Hull
 for(let j=0;j<H.length-1;j++){
   const rear=H[j][0]>=.88,cock=j>=2&&j<=5,L=(k,s)=>{const p=corner(j,k);return [s*p[0],p[1],p[2]]},R=(k,s)=>{const p=corner(j+1,k);return [s*p[0],p[1],p[2]]};
   // Roof: glazed over the cockpit, painted elsewhere.
   const top=[L(0,-1),R(0,-1),R(0,1),L(0,1)];
   if(j>=2&&j<=4){for(const s of [-1,1])face(h,[[0,L(0,1)[1]+.02,H[j][0]],[0,R(0,1)[1]+.02,H[j+1][0]],R(0,s),L(0,s)],[0,1,-.4],'3f5258',9)}
   else face(h,top,[0,1,0],rear?blue:j<2?light:silver,SKIN);
   for(const s of [-1,1]){
     if(!cock)face(h,[L(0,s),R(0,s),R(1,s),L(1,s)],[s,.6,0],rear?blue:j<2?silver:light,SKIN);
     face(h,[L(1,s),R(1,s),R(2,s),L(2,s)],[s,.1,0],rear?blue:j%2?silver:'b9c0c6',SKIN);
     face(h,[L(2,s),R(2,s),R(3,s),L(3,s)],[s,-.6,0],rear?navy:grey,SKIN)
   }
   face(h,[L(3,-1),R(3,-1),R(3,1),L(3,1)],[0,-1,0],rear?navy:belly,SKIN)
 }
 face(h,[0,1,2,3].map(k=>corner(0,k)).concat([3,2,1,0].map(k=>{const p=corner(0,k);return [-p[0],p[1],p[2]]})),[0,0,-1],grey,SKIN);
 // Cooling slots on the beak.
 for(const x of [-.10,0,.10]){const Y=z=>mix(-.33,-.09,(z+4.02)/.64)+.008;face(h,[[x-.022,Y(-3.84),-3.84],[x+.022,Y(-3.84),-3.84],[x*1.35+.026,Y(-3.52),-3.52],[x*1.35-.026,Y(-3.52),-3.52]],[0,1,-.3],dark)}
 // ---- Cockpit: open side windows onto two seats, instruments and crew.
 {
   const floor=-.24;
   for(let j=2;j<6;j++){const A=corner(j,1),B=corner(j+1,1);face(h,[[-A[0]*.94,floor,A[2]],[-B[0]*.94,floor,B[2]],[B[0]*.94,floor,B[2]],[A[0]*.94,floor,A[2]]],[0,1,0],'3a444b');
     for(const s of [-1,1])face(h,[[s*A[0]*.985,A[1]-.01,A[2]],[s*B[0]*.985,B[1]-.01,B[2]],[s*B[0]*.94,floor,B[2]],[s*A[0]*.94,floor,A[2]]],[-s,0,0],'48535b')}
   face(h,[[-1.05,floor,-.13],[1.05,floor,-.13],[1.05,.42,-.13],[.56,1.09,-.13],[-.56,1.09,-.13],[-1.05,.42,-.13]],[0,0,-1],'434d54');
   const screen=(x,y,z,w,q,col)=>{h.box(x,y,z,w+.03,q+.03,.02,'0d1114');h.box(x,y+.015,z+.012,w,q,.02,col,120)};
   for(const [z,y,seatZ] of [[-2.42,-.02,-1.86],[-1.34,.18,-.66]]){
     // Instrument panel with lit displays, stick and seat.
     coachBox(h,0,y-.14,z,.86,.26,.24,.05,'2b3237',0);
     for(const [x,c] of [[-.27,'45e08a'],[0,'5cb8f0'],[.27,'45e08a']])screen(x,y-.02,z+.125,.19,.13,c);
     h.tube([.0,floor,seatZ-.42],[0,floor+.34,seatZ-.36],.018,.022,dark,0,6,true);
     const s=y-.18;coachBox(h,0,s-.06,seatZ,.46,.12,.46,.04,'343d43',0);h.box(0,s,seatZ+.24,.46,.62,.10,'39434a');h.box(0,s+.62,seatZ+.24,.24,.16,.09,'2d363c');
     // Crew in dark overalls with light helmets.
     h.ellipsoid(0,s+.34,seatZ+.05,.20,.27,.14,'34506e',0,10,6);h.ellipsoid(0,s+.72,seatZ+.02,.125,.14,.145,'dfe4e7',10,12,8);h.ellipsoid(0,s+.70,seatZ-.055,.10,.065,.085,'10161b',9,10,5);
     for(const x of [-.19,.19])h.tube([x,s+.46,seatZ+.03],[x*.55,s+.16,seatZ-.30],.055,.042,'34506e',0,7,true)
   }
   for(const s of [-1,1])screen(s*.80,.16,-.20,.16,.20,'45e08a');
 }
 for(const side of [-1,1]){
   const P=(x,y,z)=>[side*x,y,z],E=(j,k,l=0)=>{const p=corner(j,k);return [side*(p[0]+l),p[1]+l*.5,p[2]]};
   // Canopy frame. The rear window ends in a slanted corner.
   for(let j=2;j<5;j++){bar(E(j,0),E(j+1,0),.036);}
   for(let j=2;j<6;j++)bar(E(j,1,.004),E(j+1,1,.004),.036);
   bar(E(5,0),E(6,0),.034);bar(E(2,0),E(2,1),.034);bar(E(4,0),E(4,1),.042);
   face(h,[E(5,0),E(6,0),E(6,1),flank(side,-.36,0,.98,0)],[side,.6,0],silver,SKIN);bar(E(5,0),flank(side,-.36,0,.98,.004),.036);
   bar([0,corner(2,0)[1]+.02,corner(2,0)[2]],E(2,0),.032);bar([0,corner(4,0)[1]+.02,corner(4,0)[2]],E(4,0),.034);bar([0,corner(5,0)[1]+.02,corner(5,0)[2]],E(5,0),.034);
   // Livery: diagonal bands, belly line and yellow marks.
   for(const [z,w,c] of [[.36,.14,light],[.50,.24,blue],[.74,.10,light]]){strip(side,0,z-.12,z+w-.12,0,1,.12,c);strip(side,1,z,z+w,0,1,.22,c);strip(side,2,z+.22,z+w+.22,0,1,.12,c===blue?navy:c)}
   strip(side,1,2.72,2.90,0,1,-.16,yellow,.010);strip(side,0,2.78,2.96,0,1,-.06,yellow,.010);
   lettering('POLICE',side,-1.78,1,-.150,.33,.225,.075,.060,navy);
   lettering('AIR 01',side,3.02,1,.36,.17,.105,.040,.026,light);
   // Yellow guide arrow above the lettering.
   strip(side,1,-2.10,-2.04,.02,.50,.16,yellow,.010);
   {const g=(z,v)=>flank(side,z,1,v,.012);face(h,[g(-2.06,.50),g(-1.88,.50),g(-1.90,.78)],[side,.1,0],yellow,SKIN)}
   // Panel seams, rivets, hazard triangles, grab handles and vents.
   for(const z of [-2.92,-2.15,.18,1.72])seam(side,1,[[z,0],[z,1]]);
   seam(side,1,[[-2.86,.92],[.86,.92]]);seam(side,2,[[-2.2,.5],[.8,.5]]);seam(side,2,[[-1.38,0],[-1.38,1]]);seam(side,2,[[-.10,0],[-.10,1]]);
   for(const [a,b] of [[1.08,1.40],[1.52,1.86],[1.98,2.32]])seam(side,1,[[a,.22],[b,.22],[b+.05,.76],[a+.05,.76],[a,.22]],.012,'7f97c4');
   for(let i=0;i<13;i++){const z=-2.75+i*.29,p=flank(side,z,1,.965,.004);h.ellipsoid(...p,.010,.014,.014,'6d7780',10,5,2)}
   for(const z of [-2.55,-.62]){const v=.24,g=(a,b,l)=>flank(side,z+a,1,v+b,l);face(h,[g(-.10,.17,.009),g(.10,.17,.009),g(0,-.17,.009)],[side,.1,0],'2b2f33');face(h,[g(-.075,.135,.012),g(.075,.135,.012),g(0,-.115,.012)],[side,.1,0],'f2992e')}
   for(const [z,v] of [[-2.30,.14],[-.60,.10]]){const a=flank(side,z,1,v,.050),b=flank(side,z+.34,1,v,.050);h.tube(a,b,.017,.017,'a4532f',10,8,true);for(const q of [z,z+.34])h.tube(flank(side,q,1,v,0),flank(side,q,1,v,.052),.014,.014,metal,10,6,true)}
   {const c=flank(side,.12,0,.52,.03);h.box(c[0],c[1]-.12,.12,.10,.25,.20,grey,33);h.box(c[0]+side*.045,c[1]-.09,.12,.03,.18,.13,dark)}
   // Nacelle: pylon, banded cowling, dark intake and a recessed fan.
   const X=side*1.56,Y=.80;
   {const a=[P(.72,.92,.16),P(.98,.52,.16),P(.98,.52,1.02),P(.70,.88,1.02)],b=[P(1.30,1.04,.10),P(1.30,.56,.10),P(1.30,.60,.98),P(1.30,1.00,.98)];face(h,[a[0],b[0],b[3],a[3]],[0,1,0],silver,SKIN);face(h,[a[1],b[1],b[2],a[2]],[0,-1,0],grey,SKIN);face(h,[a[0],b[0],b[1],a[1]],[0,0,-1],light,SKIN);face(h,[a[3],b[3],b[2],a[2]],[0,0,1],blue,SKIN)}
   const prof=[[-.42,.455,metal,10],[-.36,.505,silver,SKIN],[-.16,.535,'5c666e',0],[-.145,.537,silver,SKIN],[.14,.545,blue,SKIN],[.30,.54,light,SKIN],[.40,.535,blue,SKIN],[.52,.53,light,SKIN],[.62,.525,blue,SKIN],[.98,.475,'5c666e',0],[1.00,.470,'8a6a52',10],[1.22,.385,'6b4a3a',10],[1.36,.335,'4c3a33',10]];
   for(let k=0;k<prof.length-1;k++){const [z,rad,col,mat]=prof[k],[z2,rad2]=prof[k+1];h.tube([X,Y,z],[X,Y,z2],rad,rad2,col,mat,22,false)}
   const lip=(z,o,z2,i,col,mat,f)=>{for(let q=0;q<22;q++){const a=q*TAU/22,b=(q+1)*TAU/22,p=(t,rad,zz)=>[X+rad*cos(t),Y+rad*sin(t),zz],n=[-cos((a+b)/2)*f[0],-sin((a+b)/2)*f[0],f[1]];face(h,i?[p(a,o,z),p(b,o,z),p(b,i,z2),p(a,i,z2)]:[p(a,o,z),p(b,o,z),p(a,0,z2)],n,col,mat)}};
   lip(-.42,.455,-.44,.420,'c3cbd1',10,[.3,-1]);lip(-.44,.420,-.10,.400,'2a3036',0,[1,0]);lip(-.10,.400,-.10,0,dark,0,[0,-1]);
   for(let j=0;j<18;j++){const a=j*TAU/18,p=(rad,t,z)=>[X+rad*cos(t),Y+rad*sin(t),z];face(h,[p(.09,a,-.24),p(.385,a+.16,-.15),p(.385,a+.40,-.12),p(.09,a+.30,-.20)],[0,0,-1],j%2?'77726a':'99938a',10)}
   h.ellipsoid(X,Y,-.23,.105,.105,.12,'2b3035',10,14,8);
   lip(1.36,.335,1.36,.27,'5b463c',10,[0,1]);lip(1.36,.27,1.02,.22,'171310',0,[1,0]);lip(1.02,.22,1.02,0,'0d0b0a',0,[0,1]);
   // Stub wing: tapered, drooping, with a separate leading edge and tip light.
   const root=[[1.00,-.02,.26],[.88,-.02,1.52]],tip=[[2.24,-.26,.84],[2.24,-.26,1.50]],W=(u,c,y)=>{const a=root[0].map((v,k)=>mix(v,tip[0][k],u)),b=root[1].map((v,k)=>mix(v,tip[1][k],u)),q=a.map((v,k)=>mix(v,b[k],c));return P(q[0],q[1]+y*mix(1,.55,u),q[2])};
   const sect=[[0,0],[.10,.055],[.40,.085],[1,.012],[1,-.012],[.40,-.060],[.10,-.045],[0,0]];
   for(let i=0;i<sect.length-1;i++){const [c,y]=sect[i],[d,e]=sect[i+1],up=y+e>0;face(h,[W(0,c,y),W(1,c,y),W(1,d,e),W(0,d,e)],i===3?[0,0,1]:[0,up?1:-1,c<.1?-1:0],i===0||i===6?'2d5aa8':up?blue:navy,SKIN)}
   face(h,sect.slice(0,7).map(([c,y])=>W(1,c,y)),[side,0,0],navy,SKIN);
   for(const u of [.33,.68]){const g=(c,w)=>{const y=c<.4?mix(.055,.085,(c-.1)/.3):mix(.085,.012,(c-.4)/.6);return W(u+w,c,y+.005)};for(const [c,d] of [[.12,.4],[.4,.97]])face(h,[g(c,0),g(d,0),g(d,.010),g(c,.010)],[0,1,0],'8aa3d0')}
   h.ellipsoid(side*2.25,-.26,1.00,.055,.045,.10,side===1?'55ec92':'ff384c',7,10,5);
   // Skids: bowed cross tubes and runners curling up at the front.
   const curve=(pts,rad)=>{for(let i=1;i<pts.length;i++)h.tube(pts[i-1],pts[i],rad,rad,metal,10,8,i===1||i===pts.length-1)};
   for(const z of [-1.22,.78])curve([P(.50,-.76,z),P(.78,-.84,z),P(1.02,-1.00,z),P(1.14,-1.22,z)],.050);
   curve([P(1.14,-.98,-2.32),P(1.14,-1.09,-2.22),P(1.14,-1.18,-2.05),P(1.14,-1.23,-1.80),P(1.14,-1.24,-1.45),P(1.14,-1.24,1.42),P(1.14,-1.20,1.66)],.056);
   h.ellipsoid(side*1.14,-.98,-2.32,.058,.058,.058,metal,10,10,5);
   for(const z of [-1.22,.78])h.tube(P(1.14,-1.24,z-.10),P(1.14,-1.24,z+.10),.074,.074,'6b757d',10,10,true);
   // Beacons keep the police flash; tailplane.
   h.box(side*1.12,-.60,.62,.12,.11,.26,side>0?'e5364c':'307ccf',22);
   const S=(u,c,y)=>P(mix(.14,.92,u),mix(.52,.58,u)+y,mix(mix(3.62,3.94,u),mix(4.18,4.24,u),c));
   for(const y of [-1,1])face(h,[S(0,0,0),S(1,0,0),S(1,.5,y*.018),S(0,.5,y*.035)],[0,y,0],blue,SKIN),face(h,[S(0,.5,y*.035),S(1,.5,y*.018),S(1,1,0),S(0,1,0)],[0,y,0],y>0?blue:navy,SKIN);
   // Whip antennas and the blade aerial behind the canopy.
   h.tube(P(.30,1.02,.98),P(.34,1.52,1.16),.010,.005,dark,0,5,true)
 }
 // Windscreen wiper and blade aerial.
 h.tube([.05,.12,-2.90],[.20,.46,-2.34],.012,.009,dark,0,5,true);h.tube([.10,.40,-2.46],[.30,.44,-2.36],.010,.010,dark,0,5,true);
 wingPlate(h,.40,[[-.44,1.09],[-.24,1.09],[.08,1.52],[.02,1.54]],.022,'5b656d',0,0,false);
 // ---- Mast fairing
 {
   const B=[[.50,1.05,-.78],[.62,1.05,-.30],[.62,1.03,.66],[.44,1.00,1.20]],T=[[.19,1.66,-.32],[.25,1.68,-.16],[.25,1.68,.26],[.18,1.66,.44]],G=(i,v,s,l=0)=>{const a=B[i],b=T[i];return [s*(mix(a[0],b[0],v)+l),mix(a[1],b[1],v)+l*.6,mix(a[2],b[2],v)]};
   for(const s of [-1,1]){
     for(let i=0;i<3;i++)face(h,[G(i,0,s),G(i,1,s),G(i+1,1,s),G(i+1,0,s)],[s,.5,i===0?-.6:i===2?.4:0],i===2?blue:i?silver:light,SKIN);
     const mid=(u,v,l)=>{const a=G(1,v,s,l),b=G(2,v,s,l);return a.map((q,k)=>mix(q,b[k],u))},patch=(u0,u1,v0,v1,sl,c,l=.007,mat=SKIN)=>face(h,[mid(u0,v0,l),mid(u1,v0,l),mid(u1+sl,v1,l),mid(u0+sl,v1,l)],[s,.5,0],c,mat);
     patch(.56,.80,0,1,0,blue);patch(.80,.86,0,1,0,light);patch(.24,.46,.44,.76,0,'8d979f',.006);patch(.255,.445,.46,.74,0,silver,.009);
     const f=(u,v,l)=>{const a=G(0,v,s,l),b=G(1,v,s,l);return a.map((q,k)=>mix(q,b[k],u))};for(const v of [.26,.48])face(h,[f(.06,v,.008),f(.94,v,.008),f(.94,v+.13,.008),f(.06,v+.13,.008)],[s,.5,-.6],yellow,SKIN)
   }
   face(h,[G(0,0,-1),G(0,0,1),G(0,1,1),G(0,1,-1)],[0,.4,-1],silver,SKIN);face(h,[G(3,0,-1),G(3,0,1),G(3,1,1),G(3,1,-1)],[0,.4,1],navy,SKIN);
   for(const v of [.26,.48])face(h,[G(0,v,-1,.006),G(0,v,1,.006),G(0,v+.13,1,.006),G(0,v+.13,-1,.006)].map(p=>[p[0],p[1],p[2]-.008]),[0,.4,-1],yellow,SKIN);
   for(let i=0;i<3;i++)face(h,[G(i,1,-1),G(i,1,1),G(i+1,1,1),G(i+1,1,-1)],[0,1,0],grey,SKIN);
   const [rx,ry,rz]=AIR_ONE_ROTOR;h.tube([0,1.66,rz],[0,ry-.02,rz],.085,.070,'6f7a83',10,14,true);h.tube([0,1.68,rz],[0,1.74,rz],.17,.15,'4b555d',10,16,true);h.tube([0,1.83,rz],[0,1.88,rz],.19,.19,metal,10,18,true);
   for(let i=0;i<4;i++){const a=i*TAU/4+.4;h.tube([cos(a)*.17,1.70,rz+sin(a)*.17],[cos(a)*.17,1.86,rz+sin(a)*.17],.014,.014,metal,10,6,true)}
 }
 // ---- Sensors: turret under the beak, side camera and searchlight.
 h.ellipsoid(0,-.66,-3.02,.21,.17,.24,'30373d',10,16,8);h.ellipsoid(0,-.68,-3.21,.10,.09,.07,'1c4f86',9,12,6);
 for(const s of [-1,1]){const c=[s*.50,-.44,-3.02];h.ellipsoid(c[0],c[1],c[2],.12,.13,.13,dark,0,12,7);h.ellipsoid(c[0]+s*.075,c[1],c[2]-.075,.060,.065,.055,'2c6fc0',9,12,6)}
 h.tube([0,-.80,-1.78],[0,-.92,-1.80],.075,.075,'4b555d',10,12,true);h.ellipsoid(0,-1.02,-1.76,.17,.16,.18,'4a5259',10,16,9);
 h.tube([0,-1.04,-1.84],[0,-1.075,-2.00],.140,.155,'2c3338',10,18,false);h.tube([0,-1.072,-1.985],[0,-1.076,-2.002],.128,.128,'f3f8ff',12,18,true);
 // ---- Tail: swept fin through the shroud, hollow fenestron ring.
 const [tx,ty,tz]=AIR_ONE_TAIL,outer=.68,inner=.51,half=.15,T=(x,q,a)=>[x,ty+q*cos(a),tz+q*sin(a)];
 for(let i=0;i<36;i++){
   const a=i*TAU/36,b=(i+1)*TAU/36,n=[0,cos((a+b)/2),sin((a+b)/2)],q=outer-.045;
   face(h,[T(-half+.05,outer,a),T(half-.05,outer,a),T(half-.05,outer,b),T(-half+.05,outer,b)],n,blue,SKIN);
   face(h,[T(-half,inner,a),T(-half,inner,b),T(half,inner,b),T(half,inner,a)],n.map(v=>-v),'3a4b63',10);
   for(const s of [-1,1]){face(h,[T(s*(half-.05),outer,a),T(s*(half-.05),outer,b),T(s*half,q,b),T(s*half,q,a)],[s,n[1],n[2]],'2d5aa8',SKIN);face(h,[T(s*half,q,a),T(s*half,q,b),T(s*half,inner,b),T(s*half,inner,a)],[s,0,0],blue,SKIN)}
 }
 // Leading web from the boom to the ring, lower keel and tall raked fin.
 wingPlate(h,0,[[3.72,.58],[4.72,.52],[4.60,.72],[4.545,.92],[4.55,1.32],[4.62,1.50],[4.50,1.44]],.13,blue,SKIN);
 wingPlate(h,0,[[4.55,.28],[4.95,.22],[5.42,.38],[5.38,.50],[5.12,.46],[4.82,.52],[4.60,.66]],.13,navy,SKIN);
 wingPlate(h,0,[[4.95,1.70],[5.30,1.70],[5.62,1.46],[5.78,1.40],[6.24,2.62],[5.80,2.66],[5.57,1.84]],.11,blue,SKIN);
 for(const s of [-1,1]){const g=(z,y)=>[s*.062,y,z];face(h,[g(5.80,2.65),g(6.23,2.61),g(6.17,2.45),g(5.75,2.47)],[s,0,0],light,SKIN);face(h,[g(5.75,2.47),g(6.17,2.45),g(6.15,2.39),g(5.73,2.40)],[s,0,0],yellow,SKIN);face(h,[g(5.64,2.04),g(6.01,2.02),g(6.005,2.005),g(5.635,2.025)],[s,0,0],'8aa3d0')}
 h.ellipsoid(0,2.67,6.00,.055,.045,.08,'ff4a3d',7,10,6);
 // Tail bumper and fan supports behind the blades.
 h.tube([0,.20,4.40],[0,-.06,4.66],.022,.022,metal,10,7,true);h.tube([0,-.06,4.66],[0,-.05,4.90],.022,.022,metal,10,7,true);
 // Eleven-blade tail fan, clear of the shroud.
 for(let j=0;j<11;j++){
   tailRotor.frame=Xrot(j*TAU/11);
   const p=[[-.036,.02,.09],[.035,-.05,.09],[.060,-.085,.485],[-.036,.012,.485]];
   face(tailRotor,p,[1,0,0],'aab4bb',10);face(tailRotor,p.map(v=>[v[0]-.006,v[1],v[2]]),[-1,0,0],'76838d',10)
 }
 tailRotor.frame=null;tailRotor.tube([-.13,0,0],[.13,0,0],.12,.12,metal,10,16,true);for(const s of [-1,1])tailRotor.ellipsoid(s*.13,0,0,.05,.115,.115,'2d5aa8',10,14,6);
 // ---- Main rotor: two long tapered airfoils, clamps, pitch links, blue dome.
 for(let j=0;j<2;j++){
   r.frame=matrix(0,0,0,j*PI);
   coachBox(r,0,-.055,-.33,.20,.11,.42,.03,'7a858d',10);r.tube([-.13,0,-.30],[.13,0,-.30],.040,.040,metal,10,10,true);r.tube([-.13,0,-.46],[.13,0,-.46],.032,.032,metal,10,10,true);
   r.tube([.16,-.02,-.30],[.14,-.24,-.12],.016,.016,metal,10,7,true);r.tube([.10,-.01,-.42],[.17,-.02,-.29],.022,.022,metal,10,7,true);
   const sec=[[-.5,0],[-.42,.055],[-.16,.080],[.5,.004],[.5,-.004],[-.16,-.045],[-.42,-.040],[-.5,0]],chord=u=>mix(.30,.36,smooth(0,.10,u))*(1-.42*u)*(u>.97?.72:1),Q=(u,i)=>{const c=chord(u);return [sec[i][0]*c+.05*u*u,sec[i][1]*c*1.1-.10*u*u,-mix(.46,5.55,u)]},U=[0,.10,.30,.55,.80,.955,1];
   for(let i=0;i<U.length-1;i++)for(let k=0;k<7;k++)if(k!==3)face(r,[Q(U[i],k),Q(U[i+1],k),Q(U[i+1],k+1),Q(U[i],k+1)],[k===0||k===6?-1:0,k<3?1:-1,0],i===5?yellow:k===0||k===6?'8d979e':k<3?'4a555e':'333c43',i===5?0:10);
   face(r,[1,2,3,5].map(k=>Q(1,k)),[0,0,-1],light)
 }
 r.frame=null;r.tube([0,-.16,0],[0,.06,0],.15,.17,'73808b',10,20,true);r.tube([0,.02,0],[0,.075,0],.25,.25,'505a62',10,22,true);
 r.ellipsoid(0,.09,0,.29,.095,.29,'2456ad',10,24,8);r.ellipsoid(0,.175,0,.05,.025,.05,metal,10,10,5);
 return {heli:h,rotor:r,tailRotor}
}

let utilityAssets=null,utilityGPU=null;
function utilityModels(){
 if(utilityGPU===gpu&&utilityAssets)return utilityAssets;utilityGPU=gpu;
 const c=new Mesh(),t=new Mesh(),w=new Mesh(),wl=new Mesh();
 // Truck cab: sloped windshield, tinted side glass, grille, steps and mirrors.
 c.box(0,.70,.35,2.39,.43,3.9,'3a414c',0);c.box(0,1.02,TRUCK_HITCH_Z,1.35,.08,.91,'303742',10);coachBox(c,0,.85,-.64,2.36,2.15,2.17,.15,'c4cbd1',32);
 coachBox(c,0,2.96,-.52,2.29,.25,2.04,.12,'d2dae0',32);
 coachBox(c,0,.74,-1.76,2.34,.28,.31,.078,'626d78',32);
 c.box(0,2.91,-1.65,2.07,.080,.28,'343d48',0);
 for(const j of [-1,1]){
   c.tube([j*.94,2.045,-1.815],[j*.38,2.11,-1.815],.011,.011,'1b2029',0,6,false);
   c.box(j*.92,2.06,-1.79,.046,.64,.040,'596671',10);
   c.ellipsoid(j*.91,2.98,-1.37,.085,.04,.07,'efae64',7,10,5)
 }
 for(const side of [-1,1]){
   c.tube([side*1.10,.92,-1.64],[side*1.10,2.92,-1.59],.083,.059,'c6d0d7',32,12);
   c.box(side*1.18,1.64,-.60,.035,.041,.41,'252c32');c.box(side*1.19,1.68,-.40,.027,.06,.15,'a0aab3',10);
   c.tube([side*1.01,1.24,-1.23],[side*1.38,2.72,-1.22],.032,.034,'333942',10,9,false);
   for(const y of [.65,.94])c.box(side*1.18,y,-.65,.25,.095,.64,'747e85',10)
 }
 c.box(0,2.00,-1.77,2.03,.83,.064,'293f50',9);
 c.box(0,1.36,-1.81,1.71,.61,.085,'29303a',0);for(let i=0;i<7;i++)c.box(0,1.11+i*.077,-1.865,1.58,.023,.04,'909da8',10);
 coachBox(c,0,.77,-1.84,2.34,.27,.18,.064,'323844');
 c.box(0,.875,-1.953,.78,.083,.024,'161d23',55);
 for(const j of [-1,1]){
   c.box(j*1.173,2.04,-.65,.052,.78,1.19,'2a4155',9);
   const P=(u,v,d)=>[j*(.87+u*.40),1.08+v*.20,-1.95-d];lampBezel(c,P,j,lampOct,'28323d','6a8392',-1);
   for(let i=0;i<3;i++)c.ellipsoid(j*(.74+i*.123),1.08,-1.974,.046,.053,.022,'d9efff',12,10,5);
   c.box(j*1.27,1.21,-.1,.26,.19,.77,'65737d',10);
   coachBox(c,j*1.36,2.33,-1.25,.20,.54,.16,.037,'29323f');
   c.box(j*1.36,2.39,-1.159,.148,.41,.018,'b5c5d4',10);
   c.box(j*1.36,2.24,-1.17,.16,.075,.023,'9daebb',10);
   c.tube([j*.85,1.14,.58],[j*.85,1.14,1.10],.22,.22,'a0a9b1',10,18,true);
   c.box(j*1.05,.60,1.48,.35,.50,.11,'212932');
   c.box(j*.86,.86,2.35,.29,.16,.10,'d03040',11);
 }
 // Container trailer with corrugated sides, frame, reefer nose and lamps.
 t.box(0,1.10,0,2.47,.36,10.35,'353d44');t.box(0,1.04,TRAILER_PIN_Z,.28,.10,.28,'65727b',10);t.box(0,1.46,0,2.43,2.55,10.15,'697c83',32);
 coachBox(t,0,4.00,0,2.47,.12,10.33,.042,'bac5c5',32);
 for(const side of [-1,1]){
   t.box(side*1.225,1.42,0,.045,.12,10.15,'aeb8bd',10);
   t.box(side*1.225,3.91,0,.050,.079,10.14,'aeb8bd',10);
   for(const z of [-4.93,4.93])t.box(side*1.217,1.48,z,.085,2.46,.21,'8e9da3',10);
   for(const z of [-2.8,3.2,4.23])t.box(side*1.24,1.37,z,.07,.055,.26,'d5a456',7);
 }
 for(const side of [-1,1]){
   for(let i=0;i<24;i++)t.box(side*1.23,1.49,-4.8+i*.417,.035,2.43,.045,'8a9ca2');
   t.box(side*1.23,1.29,0,.055,.088,10.12,'e0c593',7);
   t.box(side*.91,1.16,5.16,.32,.16,.09,'f02944',11);
 }
 t.box(0,1.49,5.105,2.36,2.48,.065,'647a83',32);for(const x of [-.9,-.13,.13,.9])t.box(x,1.52,5.155,.04,2.35,.05,'aeb8bc',10);
 t.box(0,.86,5.19,2.58,.13,.09,'aeb8bc',10);
 for(const j of [-1,1])t.box(j*.91,.75,-3.8,.09,.9,.11,'48545d');
 const tire=(a,b,ra,rb,col,mat=54)=>w.tube([a,0,0],[b,0,0],ra,rb,col,mat,36,false);
 const profile=[[-.185,.410],[-.178,.458],[-.155,.481],[-.119,.49],[-.060,.49],[-.045,.483],[-.030,.49],[.030,.49],[.045,.483],[.06,.49],[.119,.49],[.155,.481],[.178,.458],[.185,.410]];
 radialProfile(w,profile,1,'252832',54,40);
 for(const side of [-1,1]){
   tire(side*.185,side*.188,.410,.275,'202329');tire(side*.188,side*.206,.286,.276,'b7c0c9',10);
   tire(side*.206,side*.153,.276,.247,'697783',10);
   w.tube([side*.154,0,0],[side*.159,0,0],.244,.244,'46515c',0,32,true);
   w.tube([side*.159,0,0],[side*.219,0,0],.122,.122,'7c8b99',10,24,true);
   for(let i=0;i<10;i++){const a=i*TAU/10,yy=.170*cos(a),zz=.170*sin(a);w.tube([side*.160,yy,zz],[side*.191,yy,zz],.019,.016,'c4c9ce',10,6,true)}
   for(let i=0;i<8;i++){const a=i*TAU/8,yy=.218*cos(a),zz=.218*sin(a);w.tube([side*.159,yy,zz],[side*.165,yy,zz],.019,.019,'131820',0,8,true)}
 }
 // The same wheel radius and width are kept in the distant/shadow mesh.
 radialProfile(wl,[[-.185,.277],[-.185,.415],[-.115,.49],[.115,.49],[.185,.415],[.185,.277]],1,'252832',54,16);
 for(const side of [-1,1]){
   wl.tube([side*.185,0,0],[side*.206,0,0],.276,.265,'a5b0b8',10,16,true);
   wl.tube([side*.205,0,0],[side*.219,0,0],.121,.121,'667580',10,12,true);
 }
 const {heli:h,rotor:r,tailRotor}=buildAirOneMeshes();
 utilityAssets={cab:c.build(),trailer:t.build(),wheel:w.build(),wheelLow:wl.build(),heli:h.build(),rotor:r.build(),tailRotor:tailRotor.build()};return utilityAssets
}
function renderTruck(v,shadow){
 const a=utilityModels(),frame=truckFrame(v.truckPose||tractorPose(v));
 const wheel=(shadow||dist2(v,player)>(profile.turbo120?23:50))?a.wheelLow:a.wheel;
 if(!shadow){gpu.gl.uniform1f(gpu.loc.uVehicle,0);gpu.gl.uniform1f(gpu.loc.uBrake,v.braking?1:0);setVehicleHeadlightReceiver(v)}
 gpu.draw(a.cab,frame);
 for(const side of [-1,1])for(const z of [-1.17,1.45]){
   gpu.draw(wheel,mul(frame,mul(matrix(side*1.01,.49,z,z<0?(v.steer||0)*.46:0),Xrot(-v.spin*.73))));
   if(z>0)gpu.draw(wheel,mul(frame,mul(matrix(side*.60,.49,z),Xrot(-v.spin*.73))))
 }
 const t=v.trailer;
 if(t){const f=truckFrame(t);gpu.draw(a.trailer,f);for(const side of [-1,1])for(const z of [2.85,3.85,4.75]){gpu.draw(wheel,mul(f,mul(matrix(side*1.0,.49,z),Xrot(-v.spin*.73))));gpu.draw(wheel,mul(f,mul(matrix(side*.59,.49,z),Xrot(-v.spin*.73))))}}
 if(!shadow)setVehicleHeadlightReceiver(null);
}
function renderHelicopter(cam,shadow){
 const h=helicopter;if(!h||dist2(h,player)>(shadow?100:430))return;
 const a=utilityModels(),f=mul(matrix(h.x,h.y,h.z,h.a,1.15),mul(Xrot(h.pitch||0),Zrot(h.roll||0)));
 if(!shadow&&gpu.loc.uSiren!=null)gpu.gl.uniform1f(gpu.loc.uSiren,1);
 gpu.draw(a.heli,f);gpu.draw(a.rotor,mul(f,matrix(...AIR_ONE_ROTOR,h.rotor)));gpu.draw(a.tailRotor,mul(f,mul(matrix(...AIR_ONE_TAIL),Xrot(h.rotor*2.6))));
 if(!shadow&&gpu.loc.uSiren!=null)gpu.gl.uniform1f(gpu.loc.uSiren,0);
}
function vehicleBodyFrame(v,frame=carFrame(v)){
 const t=v.tune||profile.cars[v.id]||standard(v.id),[front,rear,left,right]=damageZones(v);
 return v.flip?frame:mul(frame,mul(matrix(0,v.heave-t.susp*.014+tuneValue(t,'rideHeight')/100,0),mul(Xrot(v.pitch-(front-rear)*.04),Zrot(v.roll+(right-left)*.025+(v.wreck?.047:0)))))
}
function vehicleAnchor(v,p,frame=v.frame||vehicleBodyFrame(v)){
 return transform(frame,deformVehiclePoint(p,v.damage||0,damageZones(v)))
}
function vehicleLightAnchors(v,assets=v.body,frame=vehicleBodyFrame(v),withEmitters=true){
 const zones=damageZones(v),scale=tuneValue(v.tune||standard(v.id),'bodyWidth')/100;
 const lights=[-1,1].map((side,i)=>{
   const front=assets?.lampAnchors?.[i]||[side*.61*scale,.62,(assets?.nose??-2.18)-.05];
   const rear=assets?.tailAnchors?.[i]||[side*.64*scale,.70,(assets?.tail??2.13)+.07];
   const head=vehicleAnchor(v,front,frame),tail=vehicleAnchor(v,rear,frame);
   const forward=norm(vsub(vehicleAnchor(v,[front[0],front[1]-.10,front[2]-1],frame),head));
   const corner=zones[i+2]*.72,frontDamage=max(zones[0],corner),rearDamage=max(zones[1],corner);
   const strength=v.wreck?.035:1-.96*smooth(.28,1,frontDamage);
   const backStrength=v.wreck?.07:1-.92*smooth(.28,1,rearDamage);
   return {head,tail,forward,strength,backStrength}
 });
 const direction=norm(lights[0].forward.map((n,i)=>n+lights[1].forward[i]));
 if(!withEmitters)return {lights,direction};
 const transformEmitters=(list,front)=>list?.length?list.map(e=>{
   const l=lights[e.side<0?0:1];
   return {...e,p:vehicleAnchor(v,e.p,frame),strength:front?l.strength:l.backStrength}
 }):lights.map((l,i)=>({p:front?l.head:l.tail,side:i?1:-1,size:.21,weight:1,strength:front?l.strength:l.backStrength}));
 return {lights,direction,frontEmitters:transformEmitters(assets?.frontEmitters,true),rearEmitters:transformEmitters(assets?.rearEmitters,false)}

}
// Stroke letters on a 4 x 6 grid; lines are points, separate strokes by a space.
const plateFont=Object.fromEntries(Object.entries({
 A:'00-04-16-36-44-40 02-42',B:'00-06-36-45-44-33-03 33-42-41-30-00',C:'45-36-16-05-01-10-30-41',D:'00-06-26-44-42-20-00',E:'46-06-00-40 03-33',F:'46-06-00 03-33',G:'45-36-16-05-01-10-30-41-43-23',H:'00-06 40-46 03-43',I:'20-26 10-30 16-36',J:'46-41-30-10-01-02',K:'00-06 46-03-40',L:'06-00-40',M:'00-06-23-46-40',N:'00-06-40-46',O:'01-05-16-36-45-41-30-10-01',P:'00-06-36-45-44-33-03',Q:'01-05-16-36-45-41-30-10-01 22-40',R:'00-06-36-45-44-33-03 23-40',S:'45-36-16-05-04-13-33-42-41-30-10-01',T:'06-46 26-20',U:'06-01-10-30-41-46',V:'06-20-46',W:'06-10-24-30-46',X:'00-46 06-40',Y:'06-23-46 23-20',Z:'06-46-00-40',
 0:'01-05-16-36-45-41-30-10-01',1:'05-26-20 10-30',2:'05-16-36-45-44-00-40',3:'05-16-36-45-44-33-13 33-42-41-30-10-01',4:'30-36-02-42',5:'46-06-03-33-42-41-30-10-01',6:'45-36-16-05-01-10-30-41-42-33-03',7:'05-06-46-20',8:'13-04-05-16-36-45-44-33-13-02-01-10-30-41-42-33',9:'01-10-30-41-45-36-16-05-04-13-43','-':'13-33',
 // Kana for the class mark.
 a:'04-44 15-11-10 34-20-01-13-33-42-41-30',e:'26-36 04-44-00 22-31-40',o:'05-45 26-22-00 33-30-10',u:'16-36 03-24-44-42-20',i:'06-01-10 36-44',y:'04-44-43 26-10 35-30',k:'46-03-40',t:'05-35-44-42-30-10',s:'05-45 36-32 34-10-01-30'
}).map(([k,s])=>[k,s.split(' ').map(l=>l.split('-').map(p=>[+p[0],+p[1]]))]));
let platesGPU=null,plateCache=new Map();
function numberPlateMesh(v,assets){
 if(platesGPU!==gpu){platesGPU=gpu;plateCache.clear()}
 const code=v.plateCode??(v.id*17+43),kei=isKei(v.id),custom=!v.traffic&&!v.police?normalizePlateText(v.tune?.plateText).trim():'',digits=String(1000+(code*7919+237)%9000),label=custom||digits.slice(0,2)+'-'+digits.slice(2);
 const key=[v.id,kei,code,label,round(assets.nose*100),round(assets.tail*100),assets.plateY||0].join('/');
 if(plateCache.has(key)){const a=plateCache.get(key);plateCache.delete(key);plateCache.set(key,a);return a}
 const m=new Mesh(),W=.190,H=.090,base=kei?'f0c93a':'eef0ec',ink=kei?'1b1c1a':'14593c';
 const outline=e=>roundedOutline([[-W-e,-H-e],[W+e,-H-e],[W+e,H+e],[-W-e,H+e]].flatMap(([x,y],i,a)=>{const p=a[(i+3)%4],q=a[(i+1)%4],c=(A)=>{const l=hypot(A[0]-x,A[1]-y),f=(.016+e)/l;return [mix(x,A[0],f),mix(y,A[1],f)]};return [c(p),c(q)]}),.30,2);
 for(const side of [-1,1]){
   const z=(side<0?assets.nose:assets.tail)+side*(side<0?.108:.113),y0=(side<0?.40:(assets.plateY??.475))+.004,face=[0,0,side],P=(x,y,d)=>[side*x,y0+y,z+side*d];
   const band=(e0,d0,e1,d1,col,mat,out)=>{const A=outline(e0),B=outline(e1),n=A.length;for(let i=0;i<n;i++){const j=(i+1)%n,q=A[i],l=hypot(...q),N=norm([side*q[0]/l*out,q[1]/l*out,side*(1-abs(out)*.8)]);m.quad(P(...A[i],d0),P(...A[j],d0),P(...B[j],d1),P(...B[i],d1),col,mat,null,Array(4).fill(N))}};
   const fill=(e,d,col,mat)=>{const A=outline(e),n=A.length;for(let i=0;i<n;i++)m.tri(P(...A[i],d),P(...A[(i+1)%n],d),P(0,0,d),col,mat,[face,face,face])};
   // Holder reaching back to the bodywork, dark surround, pressed plate edge.
   band(.007,-.060,.007,.004,'1a1f24',0,1);band(.007,.004,.002,.007,'2b3138',0,.5);
   band(.002,.004,0,.009,base,59,.8);band(0,.009,-.006,.009,base,59,0);band(-.006,.009,-.009,.0065,tone(base,.80),59,-.6);fill(-.009,.0065,base,59);
   const text=(s,cx,cy,h,w,gap,bold)=>{
     const step=w+gap,x0=cx-(s.length-1)*step/2-w/2;
     for(let i=0;i<s.length;i++)for(const line of plateFont[s[i]]||[]){
       const pts=line.map(([a,b])=>[x0+i*step+a/4*w,cy+(b/6-.5)*h]);
       for(let j=1;j<pts.length;j++){const a=pts[j-1],b=pts[j],l=hypot(b[0]-a[0],b[1]-a[1])||1,dx=(b[0]-a[0])/l*bold/2,dy=(b[1]-a[1])/l*bold/2,c=.55;
         m.quad(P(a[0]-dx*c-dy,a[1]-dy*c+dx,.0085),P(b[0]+dx*c-dy,b[1]+dy*c+dx,.0085),P(b[0]+dx*c+dy,b[1]+dy*c-dx,.0085),P(a[0]-dx*c+dy,a[1]-dy*c-dx,.0085),ink,0,null,Array(4).fill(face))}
     }};
   // Region and class above, kana and number below.
   const region=['KAIHAMA','SAKURA','MOMIJI','YUKIMI'][code%4],kana=['a','e','o','u','i','y','k','t','s'][(code*5+3)%9];
   text(region+' '+(kei?580:300)+'',0,.055,.030,.017,.0075,.0052);
   if(custom){const w=min(.044,.330/label.length*.78),gap=min(.014,w*.28);text(label,0,-.022,.082,w,gap,min(.0125,w*.30))}
   else{text(kana,-.148,-.022,.042,.036,0,.0062);const main=(s,x)=>text(s,x,-.022,.092,.050,.017,.0135);main(digits.slice(0,2),-.058);main(digits.slice(2),.108);m.quad(P(.012,-.027,.0085),P(.038,-.027,.0085),P(.038,-.015,.0085),P(.012,-.015,.0085),ink,0,null,Array(4).fill(face))}
   // Two screws; the left one at the back carries the seal.
   for(const s of [-1,1]){const x=s*.140,y=.058,seal=side>0&&s<0,R=seal?.0125:.0080,n=seal?16:6,G=(a,r,d)=>P(x+cos(a)*r,y+sin(a)*r,d);
     for(let i=0;i<n;i++){const a=i*TAU/n,b=(i+1)*TAU/n;m.quad(G(a,R,.006),G(b,R,.006),G(b,R*.86,.012),G(a,R*.86,.012),'8d979e',10,null,[a,b,b,a].map(q=>norm([side*cos(q),sin(q),side*.5])));m.tri(G(a,R*.86,.012),G(b,R*.86,.012),P(x,y,.0125),seal?'b9c2c7':'aab3b9',10,[face,face,face])}}
 }
 const out=m.build();plateCache.set(key,out);
 if(plateCache.size>40){const k=plateCache.keys().next().value;gpu.remove(plateCache.get(k));plateCache.delete(k)}
 return out
}
// The twelve newer wraps live in a program of their own.
function switchWrapProgram(on){
 const key=gpu.solidKey||'',next=on?key.replace('W','')+'W':key.replace('W','');if(next===key)return;
 gpu.solidKey=next;gpu.use('solid',gpu.solidValues)
}
function renderVehicle(v,shadow,hideBody=false,mirror=false){
 if(v.truck){renderTruck(v,shadow);return}
 const isTraffic=!!v.traffic&&!v.police&&!v.crashed&&!v.showroom,range=v.streetRacer?(effectiveBudget()>=2?42:72):profile.turbo120?22:effectiveBudget()>=2?27:48;
 const distance=isTraffic?dist2(v,player):0;
 if(isTraffic&&!shadow)v.meshLOD=v.meshLOD===true?distance>range-4:distance>range+4;
 const low=isTraffic&&(shadow?distance>range*.72:v.meshLOD===true||v.meshLOD===undefined&&distance>range);
 const assets=carAssets(v,low);if(v.flip)v.flipHull=assets.rollHull;const frame=carFrame(v),t=v.tune,damage=v.damage||0;
 const wanted=vehicleDetail(v,shadow,mirror),lod=wanted?farVehicle(assets,wanted):null,shape=lod||assets,solid=!!lod&&!lod.wheels,wrapped=!shadow&&!v.police&&t.livery>12&&!!gpu.solidPrograms;
 if(wrapped)switchWrapProgram(true);
 gpu.gl.uniform1f(gpu.loc.uDamage,damage);
 if(gpu.gl.uniform4fv&&gpu.loc.uDamageZones!=null)gpu.gl.uniform4fv(gpu.loc.uDamageZones,damageZones(v));
 if(!shadow){
   const g=gpu.gl;
   setVehicleHeadlightReceiver(v);
   if(g.uniform4fv&&gpu.loc.uWear!=null)g.uniform4fv(gpu.loc.uWear,[v.dirt||0,v.bodyWet||0,v.frontDamage||0,v.rearDamage||0]);
   g.uniform1f(gpu.loc.uVehicle,1);const marking=v.police?policeLivery(v):0;g.uniform1f(gpu.loc.uLivery,v.police?marking:t.livery||0);g.uniform1f(gpu.loc.uFinish,t.finish||0);g.uniform1f(gpu.loc.uSiren,v.police&&!v.patrol&&!v.wreck?1:0);g.uniform1f(gpu.loc.uGhost,v.ghost?1:0);
   g.uniform3fv(gpu.loc.uPaint,rgb(v.police?'f3f4f5':paintHex(t)));
   g.uniform3fv(gpu.loc.uAccent,rgb(marking?'d2a23c':v.police?'f3f4f5':paintHex(t,1)));
   g.uniform3fv(gpu.loc.uTrimPaint,rgb(marking?POLICE_BLACK:v.police?'f3f4f5':paintHex(t,2)));
   g.uniform1f(gpu.loc.uAccentFinish,finishZone(t,1));g.uniform1f(gpu.loc.uTrimFinish,finishZone(t,2));
   g.uniform3fv(gpu.loc.uGlow,rgb(neonHex(t)||'000000'));
   g.uniform1f(gpu.loc.uBrake,v.braking?1:0);
   if(gpu.bindFreePaint)gpu.bindFreePaint(t.freePaint,assets,!v.police&&!v.traffic);
   if(g.uniform4fv&&gpu.loc.uWindowColor!=null)g.uniform4fv(gpu.loc.uWindowColor,[...rgb(validHex(t.windowColor)?t.windowColor:'#293b4b'),clamp((t.windowTint??35)/100)]);
   if(g.uniform4fv&&gpu.loc.uBrushPreview!=null){
     const p=v.showroom&&typeof paintCursor!=='undefined'?paintCursor:null;
     g.uniform4fv(gpu.loc.uBrushPreview,p?[p.zone,p.u,p.v,p.radius]:[0,0,0,0]);
     if(gpu.loc.uBrushStyle!=null)g.uniform4fv(gpu.loc.uBrushStyle,p?[p.stamp||0,(p.rotation||0)*PI/180,0,0]:[0,0,0,0]);
     if(gpu.loc.uBrushColor!=null)g.uniform4fv(gpu.loc.uBrushColor,p?[...rgb(p.color||'#55eaff'),1]:[1,1,1,1])
   }
   if(gpu.loc.uLampTune!=null&&g.uniform4fv)g.uniform4fv(gpu.loc.uLampTune,[t.headlight||0,t.taillight||0,t.lampTint||0,t.lampPower??1]);
   if(gpu.loc.uWrapScale!=null)g.uniform1f(gpu.loc.uWrapScale,v.police?1:tuneValue(t,'wrapScale')/100);
 }
 const body=vehicleBodyFrame(v,frame);
 if(!hideBody||shadow)gpu.draw(shape.body,body);
 gpu.gl.uniform1f(gpu.loc.uDamage,0);
 if(gpu.gl.uniform4fv&&gpu.loc.uDamageZones!=null)gpu.gl.uniform4fv(gpu.loc.uDamageZones,[0,0,0,0]);
 if(!solid&&(!hideBody||shadow))for(let side of [-1,1])for(const axle of assets.axles||[-assets.wb,assets.wb]){
   const dz=axle<0?-1:1;
   const wheelIndex=(dz<0?0:2)+(side>0?1:0),travel=v.flip||v.showroom?0:(v.wheelTravel?.[wheelIndex]||0);
   const radius=(dz<0?assets.frontWheelRadius:assets.rearWheelRadius)??assets.wheelRadius??.362,camber=-side*tuneValue(t,dz<0?'frontWheelCamber':'rearWheelCamber')*PI/180;
   const contactLift=radius*(cos(camber)-1)+.115*abs(sin(camber));
   let local=mul(matrix(side*((dz<0?assets.frontHalf:assets.rearHalf)??assets.wheelHalf??assets.w-.091),radius+travel+contactLift,axle,dz===-1?v.steer*.54:0),Zrot(camber));
   if(!shadow&&assets.frontCalipers&&(v===player||v.showroom))gpu.draw((dz>0?assets.rearCalipers:assets.frontCalipers)[side<0?0:1],mul(frame,local));
   gpu.draw((dz>0&&shape.rearWheels?shape.rearWheels:shape.wheels)[side<0?0:1],mul(frame,mul(local,Xrot(-((v===player||v.showroom)?(dz===1?v.rearSpin??v.spin:v.frontSpin??v.spin):v.spin)))))
 }
 if(!shadow){
   v.frame=body;v.body=assets;
   if(!hideBody&&!v.police&&!v.ghost&&!wanted){gpu.gl.uniform1f(gpu.loc.uDamage,damage);if(gpu.gl.uniform4fv&&gpu.loc.uDamageZones!=null)gpu.gl.uniform4fv(gpu.loc.uDamageZones,damageZones(v));gpu.draw(numberPlateMesh(v,assets),body);gpu.gl.uniform1f(gpu.loc.uDamage,0);if(gpu.gl.uniform4fv&&gpu.loc.uDamageZones!=null)gpu.gl.uniform4fv(gpu.loc.uDamageZones,[0,0,0,0])}
   if(!hideBody&&!v.ghost&&wanted<2&&(!v.air||v.air<.4)){
     let g=gpu.gl;transparentBlend(g);
     gpu.draw(contact,mul(v.flip?groundCarFrame({...v,y:driveHeight(v.x,v.z),air:0,roll:0}):frame,matrix(0,.042,0)));
     endTransparent(g)
   }
   setVehicleHeadlightReceiver(null);gpu.gl.uniform1f(gpu.loc.uVehicle,0);if(gpu.gl.uniform4fv&&gpu.loc.uWear!=null)gpu.gl.uniform4fv(gpu.loc.uWear,[0,0,0,0]);gpu.gl.uniform1f(gpu.loc.uGhost,0);if(gpu.loc.uFreePaintOn!=null)gpu.gl.uniform1f(gpu.loc.uFreePaintOn,0);if(gpu.loc.uBrushPreview!=null&&gpu.gl.uniform4fv)gpu.gl.uniform4fv(gpu.loc.uBrushPreview,[0,0,0,0])
   if(wrapped)switchWrapProgram(false)
 }
}
// Separate physically attached driver cabin. Camera and every interior
// component use the identical sprung vehicle body frame.
const cockpitRoof=[1.381,1.535,1.31,1.24,1.48,1.22,1.30,1.47,1.46,1.365,1.565,1.185,1.74,1.64,...Object.values(newCars).map(d=>d.roof)];
const cockpitNose=[-2.27,-2.084,-2.362,-2.13,-2.18,-2.19,-2.115,-2.21,-2.09,-2.31,-1.70,-1.71,-1.70,-1.70,...Object.values(newCars).map(d=>d.nose)];
function cockpitLayout(v){
 const t=v.tune||profile.cars[v.id]||standard(v.id),roof=cockpitRoof[v.id],width=clamp(vehicleShape(v.id,{...t,kit:0}).width,.67,1.15);
 const seat=(v.id===5||v.id===9?-1:1)*width*.34;
 return {roof,width,seat,eye:[seat,roof-.165,isPickup(v.id)?-.60:.22],nose:cockpitNose[v.id],wheel:[seat,roof-.535,isPickup(v.id)?-1.08:-.34],gauges:[seat,roof-.351,isPickup(v.id)?-1.22:-.66]}
}
let cabinGpu=null,cabinCache=new Map();
function cockpitMeshes(v){
 if(cabinGpu!==gpu){cabinGpu=gpu;cabinCache.clear()}
 const C=cockpitLayout(v),{roof:R,width:W,seat:S,nose:N}=C;
 const key=v.id+'/'+round(W*100);
 if(cabinCache.has(key))return cabinCache.get(key);
 const m=new Mesh(),wheel=new Mesh(),needle=new Mesh(),digits=[];
 const leather=v.id===5?'424752':v.id===9?'303945':'333a45',dash='2a323c',stitch=v.id===9?'82b6e7':'b7a085';
 // Sloping bonnet visible beyond the windscreen, with crease and dark wipers.
 const hoodY=R-.48;
 for(let j=0;j<7;j++){
   const z0=mix(N+.035,-1.04,j/7),z1=mix(N+.035,-1.04,(j+1)/7);
   const h=z=>hoodY-.10*(1-clamp((z-N)/(-1.04-N)));
   for(const side of [-1,1]){
     const P=(z,f)=>[side*W*f*(.92+.06*((z-N)/(-1.04-N))),h(z)+.025*(1-f*f),z];
     m.quad(P(z0,0),P(z0,1),P(z1,1),P(z1,0),'e4e6ea',8);
   }
 }
 for(const side of [-1,1]){
   m.tube([side*.12,hoodY+.023,-1.10],[side*W*.66,hoodY+.031,-1.21],.012,.009,'141922',0,6,false);
   m.tube([side*.16,hoodY+.036,-1.18],[side*W*.67,hoodY+.043,-1.22],.007,.007,'10141b',0,6,false)
 }
 // Soft-touch dashboard, stitched padded edge, two-tone lower fascia.
 for(let j=0;j<20;j++){
   const x0=mix(-W*.85,W*.85,j/20),x1=mix(-W*.85,W*.85,(j+1)/20);
   const P=(x,z,f)=>[x,R-.435+.045*(1-(x/W)**2)+f,z];
   m.quad(P(x0,-1.03,-.028),P(x1,-1.03,-.028),P(x1,-.63,.0),P(x0,-.63,.0),dash,61);
   m.quad(P(x0,-.63,0),P(x1,-.63,0),P(x1,-.53,-.115),P(x0,-.53,-.115),leather,61);
   m.quad(P(x0,-.53,-.115),P(x1,-.53,-.115),P(x1,-.51,-.35),P(x0,-.51,-.35),'232933',0);
   m.tube(P(x0,-.59,-.044),P(x1,-.59,-.044),.004,.004,stitch,0,4,false)
 }
 // A-pillars, door cards and padded windscreen header, all actual geometry.
 for(const side of [-1,1]){
   const lower=[side*W*.85,R-.442,-1.07],upper=[side*W*.70,R+.042,-.21];
   m.tube(lower,upper,.043,.030,leather,61,10);
   m.tube([side*W*.86,R-.44,-.94],[side*W*.84,R-.39,.52],.044,.060,'323944',61,8);
   m.box(side*W*.83,R-.78,-.13,.12,.35,1.11,leather);
   m.box(side*W*.765,R-.505,.02,.13,.051,.57,'252b35',0);
   m.box(side*W*.757,R-.595,-.20,.045,.035,.15,'979fae',10);
   m.tube([side*W*.74,R-.545,-.93],[side*W*.74,R-.531,.34],.006,.006,stitch,0,5,false);
   // Slim side mirror. It uses the scene environment reflection, not an overlay.
   m.tube([side*W*.86,R-.42,-.98],[side*W*1.02,R-.37,-.91],.025,.023,'242832',0,6);
   sculptMirror(m,side,W*1.04,R-.36,-.98,v.id===5);
 }
 m.tube([-W*.70,R+.037,-.21],[W*.70,R+.037,-.21],.028,.028,leather,61,10);
 m.quad([-W*.71,R+.036,-.245],[W*.71,R+.036,-.245],[W*.73,R+.075,.48],[-W*.73,R+.075,.48],leather,61);
 // Rear-view mirror housing and reflective glass panel.
 m.tube([0,R-.016,-.58],[0,R-.083,-.66],.012,.010,'2a2d36',0,6);
 m.box(0,R-.145,-.665,.29,.095,.057,'181e28');
 m.box(0,R-.134,-.631,.265,.074,.009,'8b9ca9',10);
 // Vent bevels, dim amber/cyan instruments, horizontal trim, centre stack.
 const vent=(x,y,z,w,h)=>{
   m.box(x,y,z,w,h,.039,'111821');
   m.box(x,y+h-.011,z+.025,w,.009,.010,'747f8b',10);
   for(let k=1;k<=4;k++)m.box(x,y+k*h/5,z+.024,w*.88,.005,.012,'555e68');
 };
 vent(-W*.64,R-.54,-.55,.25,.093);vent(W*.64,R-.54,-.55,.25,.093);
 const mid=S>0?-.10:.10;
 vent(mid,R-.505,-.55,.255,.074);
 m.box(mid,R-.70,-.484,.238,.169,.046,'151c29');
 m.box(mid,R-.686,-.455,.205,.113,.011,'263c55',56);
 for(let k=0;k<5;k++)m.box(mid-.081+k*.039,R-.66,-.446,.024,.005,.010,k===2?'ef874b':'8ad0ea',7);
 m.box(mid,R-.74,-.451,.14,.011,.016,'b2c8dc',7);
 for(let k=0;k<3;k++)m.tube([mid-.075+k*.075,R-.755,-.46],[mid-.075+k*.075,R-.755,-.421],.022,.022,'78828e',10,12);
 // Dual round clocks with bevels, dial marks, hot redline and moving indicators.
 const [gx,gy,gz]=C.gauges;
 m.ellipsoid(gx,gy-.026,gz-.035,.245,.132,.085,dash,0,18,8);
 for(const side of [-1,1]){
   const X=gx+side*.102,rad=.088,Z=gz+.055;
   m.tube([X,gy,Z-.012],[X,gy,Z+.007],rad+.012,rad+.009,'404c59',10,36);
   m.tube([X,gy,Z+.007],[X,gy,Z+.010],rad,rad,'101621',0,36);
   for(let k=0;k<=24;k++){
     const a=PI*1.25-k/24*PI*1.5,r0=k%4===0?rad*.72:rad*.84,r1=rad*.94;
     m.tube([X+cos(a)*r0,gy+sin(a)*r0,Z+.013],[X+cos(a)*r1,gy+sin(a)*r1,Z+.013],k%4===0?.0023:.0013,k%4===0?.0023:.0013,side>0&&k>20?'ff493b':'b5e3f6',7,4,false);
   }
   m.box(X,gy-.052,Z+.013,.044,.012,.003,'395a6a',7)
 }
 // Moving needles and central seven-segment gear indicator.
 needle.tube([-.012,0,0],[.068,0,0],.0038,.0013,'ff6848',7,5);
 needle.tube([0,0,-.002],[0,0,.006],.009,.009,'c9dce0',10,10);
 const segs=[[0,.025,.023,.004],[.013,.013,.004,.021],[.013,-.013,.004,.021],[0,-.025,.023,.004],[-.013,-.013,.004,.021],[-.013,.013,.004,.021],[0,0,.023,.004]];
 const glyphs=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abfgcd','efgb'];
 for(const letters of glyphs){
   const q=new Mesh();q.box(0,-.034,0,.042,.068,.005,'141d28');
   for(let j=0;j<7;j++){const [x,y,w,h]=segs[j];q.box(x,y-h*.5,.008,w,h,.003,letters.includes('abcdefg'[j])?'9ce5f8':'293845',letters.includes('abcdefg'[j])?7:0)}
   digits.push(q.build())
 }
 // Thick leather wheel, stitched seams, metal spokes and unbranded hub.
 const radius=.178;
 for(let k=0;k<48;k++){
   const a=k*TAU/48,b=(k+1)*TAU/48;
   const grip=t=>.021+.0035*(.5+.5*cos(t*4)),P=(t,u)=>[(radius+grip(t)*cos(u))*cos(t),(radius+grip(t)*cos(u))*sin(t),grip(t)*sin(u)],N=(t,u)=>[cos(t)*cos(u),sin(t)*cos(u),sin(u)];
   for(let j=0;j<12;j++){const u=j*TAU/12,w=(j+1)*TAU/12;wheel.quad(P(a,u),P(b,u),P(b,w),P(a,w),'40464e',61,null,[N(a,u),N(b,u),N(b,w),N(a,w)])}
   if(k%3===0){
     const x=cos(a)*radius*.945,y=sin(a)*radius*.945;wheel.tube([x,y,.019],[x+cos(a)*.010,y+sin(a)*.010,.019],.0015,.0015,stitch,0,4,false)
   }
 }
 for(const a of [PI*.09,PI*.91,PI*1.5]){
   wheel.tube([cos(a)*.036,sin(a)*.036,-.009],[cos(a)*.162,sin(a)*.162,-.009],.028,.017,'7e8994',10,6,false);
   wheel.tube([cos(a)*.062,sin(a)*.062,.009],[cos(a)*.147,sin(a)*.147,.009],.016,.013,'242c36',0,6,false)
 }
 wheel.ellipsoid(0,0,.004,.073,.062,.029,'303842',61,20,10);
 wheel.box(0,-.013,.034,.047,.023,.007,'97b5ce',10);
 wheel.box(0,radius-.006,.021,.020,.036,.008,'db784a',7);
 const a={body:m.build(),wheel:wheel.build(),needle:needle.build(),digits,C};
 cabinCache.set(key,a);
 if(cabinCache.size>8){const k=cabinCache.keys().next().value,o=cabinCache.get(k);[o.body,o.wheel,o.needle,...o.digits].forEach(x=>gpu.remove(x));cabinCache.delete(k)}
 return a
}
function renderCockpit(v){
 const a=cockpitMeshes(v),frame=vehicleBodyFrame(v),C=a.C,[x,y,z]=C.gauges;
 gpu.draw(a.body,frame);
 const wheelPose=mul(matrix(...C.wheel),Zrot(-clamp(v.steer,-1,1)*1.95));
 gpu.draw(a.wheel,mul(frame,wheelPose));
 const values=[clamp(v.speed*3.6/300),clamp(v.rpm||0)];
 for(let i=0;i<2;i++)gpu.draw(a.needle,mul(frame,mul(matrix(x+(i===0?-.102:.102),y,z+.073),Zrot(PI*1.25-values[i]*PI*1.5))));
 gpu.draw(a.digits[v.gear<0?10:clamp(v.gear||0,0,9)],mul(frame,matrix(x,y-.067,z+.073)));
}
// Tuning garage of v125: an old machine hall. Daylight falls through two roof
// lights, warm pendant lamps mark the corners. Half size 10.6 m, eaves 5.6 m.
function buildGarageHall(){
 const m=new Mesh(),casters=new Mesh(),ceiling=new Mesh(),beams=new Mesh(),R=10.6,H=5.6,steel='3b4245',rust='7c5a42',cream='b9b290',green='5f6f60',dark='22272a';
 // Parts between the marks also throw shadows.
 const cast=draw=>{const a=m.data.length,i=m.indices.length,o=casters.data.length/12;draw();for(let j=a;j<m.data.length;j++)casters.data.push(m.data[j]);for(let j=i;j<m.indices.length;j++)casters.indices.push(o+m.indices[j]-a/12)};
 m.quad([-R,0,-R],[R,0,-R],[R,0,R],[-R,0,R],'7d776a',53,[0,0,7,0,7,7,0,7]);
 // Floor: drain channel, worn bay marking, oil marks.
 m.box(0,.002,4.5,7.4,.010,.20,'2b2f31',10);for(let i=0;i<36;i++)m.box(-3.6+i*.206,.012,4.5,.05,.008,.20,'70777a',10);
 for(const s of [-1,1]){for(const [z,l] of [[-1.9,1.5],[.1,1.7],[2.1,1.4]])m.quad([s*2.42-.05,.006,z-l/2],[s*2.42+.05,.006,z-l/2],[s*2.42+.05,.006,z+l/2],[s*2.42-.05,.006,z+l/2],'c9a23f',0);m.quad([s*2.42-.05,.006,-3.15],[s*1.55,.006,-3.15],[s*1.55,.006,-3.05],[s*2.42-.05,.006,-3.05],'c9a23f',0)}
 for(const [x,z,r,c] of [[-4.6,1.8,.62,'4a453c'],[-4.1,2.4,.28,'453f37'],[3.9,-2.8,.75,'4d473d'],[4.6,3.2,.42,'48433a'],[1.0,-5.6,.55,'4a453c']])for(let i=0;i<22;i++){const P=k=>{const a=k*TAU/22,q=r*(.82+.18*sin(a*3+x)+.10*sin(a*7));return [x+cos(a)*q,.004,z+sin(a)*q]};m.tri([x,.004,z],P(i+1),P(i),c,0,Array(3).fill([0,1,0]))}
 // Wall in local coordinates: x along the wall, z towards the room.
 const wall=(angle,draw)=>{m.frame=matrix(sin(angle)*R,0,-cos(angle)*R,angle);draw();m.frame=null};
 const corrugated=(x0,x1,y0,y1,col,z=0)=>{const n=max(2,round((x1-x0)/.16));for(let i=0;i<n;i++){const a=mix(x0,x1,i/n),b=mix(x0,x1,(i+1)/n),c=(a+b)/2;m.quad([a,y0,z],[c,y0,z+.045],[c,y1,z+.045],[a,y1,z],col,35,null,Array(4).fill(norm([-.5,0,1])));m.quad([c,y0,z+.045],[b,y0,z],[b,y1,z],[c,y1,z+.045],col,35,null,Array(4).fill(norm([.5,0,1])))}};
 const plain=(x0,x1,y0,y1,col,mat=32,z=0)=>m.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],col,mat,[x0*.3,y0*.3,x1*.3,y0*.3,x1*.3,y1*.3,x0*.3,y1*.3],Array(4).fill([0,0,1]));
 const posts=()=>{for(const x of [-R+.12,-3.55,3.55,R-.12]){m.box(x,0,.10,.26,H,.16,steel,35);m.box(x,0,.19,.10,H,.05,'50585b',35);for(let i=0;i<6;i++)for(const s of [-1,1])m.ellipsoid(x+s*.09,.35+i*.95,.19,.018,.018,.012,'8a8f8c',10,5,3)}m.box(0,H-.24,.12,R*2,.24,.20,steel,35);m.box(0,0,.05,R*2,.16,.12,'34383a',32)};
 const window3=(x,y,w,h,cols,rows,lit='ffe9b8')=>{m.box(x,y-.09,.05,w+.20,.09,.16,cream,35);m.box(x,y+h,.05,w+.20,.09,.14,cream,35);m.quad([x-w/2,y,.045],[x+w/2,y,.045],[x+w/2,y+h,.045],[x-w/2,y+h,.045],lit,52,null,Array(4).fill([0,0,1]));for(let i=0;i<=cols;i++)m.box(x-w/2+w*i/cols,y,.075,i%cols?.045:.10,h,.07,cream,35);for(let i=1;i<rows;i++)m.box(x,y+h*i/rows-.02,.075,w,.04,.06,cream,35)};
 // North: site office with lit windows, sliding hatch, notice board.
 wall(0,()=>{plain(-R,R,0,H,'8b8778');corrugated(-7.4,7.4,0,3.55,cream,.08);m.box(0,3.55,.35,15.2,.13,.80,'5b625f',35);m.box(0,3.68,.35,15.2,.03,.86,rust,35);
   for(const x of [-5.3,-3.05,-.8])window3(x,1.25,1.85,1.45,3,2);window3(5.3,1.25,2.6,1.45,4,2,'ffdf9f');m.box(2.35,0,.15,1.15,2.45,.10,'6b2f2c',35);m.box(2.35,.10,.21,.95,2.20,.03,'7d3833',35);m.ellipsoid(2.78,1.12,.26,.045,.045,.05,'c9b36a',10,8,5);
   m.box(2.35,2.62,.18,1.3,.36,.06,'20262a',35);for(let k=0;k<3;k++)m.box(1.95+k*.40,2.72,.22,.24,.16,.02,'ff9f5a',7);
   posts();
   // Notice board with sheets.
   m.box(3.75,1.35,.17,.85,1.15,.04,'5f4a35',35);for(const [x,y,w,h,c] of [[3.58,1.95,.28,.40,'ded6bd'],[3.93,1.98,.26,.34,'c9d2cf'],[3.62,1.48,.34,.32,'d8b9a5'],[3.98,1.52,.22,.36,'e6e0cc']])m.box(x,y,.20,w,h,.008,c)
 });
 // East: roller door, hazard edge, hose reel.
 wall(PI/2,()=>{plain(-R,R,0,H,'7d7a6c');for(let i=0;i<13;i++){const y=.05+i*.33;m.quad([-3.3,y,.10],[3.3,y,.10],[3.3,y+.17,.16],[-3.3,y+.17,.16],green,35);m.quad([-3.3,y+.17,.16],[3.3,y+.17,.16],[3.3,y+.33,.10],[-3.3,y+.33,.10],'56655a',35)}
   m.box(0,4.35,.25,7.2,.55,.50,'4a524f',35);for(const s of [-1,1]){m.box(s*3.42,0,.16,.18,4.4,.24,'c79b31',35);for(let i=0;i<9;i++)m.box(s*3.42,.10+i*.48,.29,.18,.20,.008,dark)}m.box(0,.03,.17,6.6,.11,.08,dark,35);
   posts();
   cast(()=>{m.tube([6.1,1.55,.18],[6.1,1.55,.34],.42,.42,'8d2f2b',10,24);m.tube([6.1,1.55,.16],[6.1,1.55,.37],.30,.30,'2a2d2f',0,20)});m.tube([6.1,1.13,.26],[6.25,.35,.34],.028,.028,'2a2d2f',0,7);
   m.box(-6.2,1.0,.16,1.0,1.5,.22,'6f7773',35);m.box(-6.2,1.55,.28,.72,.5,.02,'3a4043',35);for(let i=0;i<4;i++)m.box(-6.47+i*.18,1.20,.28,.09,.13,.03,i%2?'b2332f':'d0c9ae');m.tube([-6.2,2.5,.18],[-6.2,H,.18],.05,.05,'8a918d',10,8)
 });
 // South: long workbench, pegboard, red tool chests, compressor.
 wall(PI,()=>{plain(-R,R,0,H,'858071');corrugated(-R,R,3.6,H,'6a7468',.05);posts();
   m.box(-4.0,1.35,.14,5.2,1.55,.05,'8f7c5c',35);
   for(let i=0;i<15;i++){const x=-6.35+i*.335,l=.30+.28*abs(sin(i*2.3)),y=2.70-l;m.box(x,y,.18,.045,l,.025,i%4===3?'b1443a':'aab0b0',10);m.box(x,y-.02,.18,.10,.09,.03,i%3?'8d9494':'c79b31',10)}
   cast(()=>{m.box(-4.0,.86,.62,5.4,.09,.92,'7a5d3e',35);for(const x of [-6.5,-4.0,-1.5])m.box(x,0,.62,.12,.86,.80,'3d4548',35);m.box(-4.0,.22,.62,5.0,.05,.76,'596062',35);
     coachBox(m,-5.6,.95,.55,.34,.24,.30,.03,'3f5a70',10);m.box(-5.6,1.02,.80,.10,.10,.28,'9aa1a2',10);for(const [x,c] of [[-3.0,'b23c33'],[-2.72,'d0a13a'],[-2.45,'46707a']])m.tube([x,.95,.62],[x,1.20,.62],.09,.09,c,10,14)});
   m.box(-4.0,3.02,.42,4.2,.07,.24,'d8d2bd',35);m.box(-4.0,2.99,.42,4.0,.035,.15,'fff2cf',52);
   for(const [x,w,h] of [[1.0,1.15,1.05],[2.35,1.25,1.42]])cast(()=>{coachBox(m,x,.12,.62,w,h,.66,.03,'a3302c',10);for(let j=0;j<round(h/.20)-1;j++){m.box(x,.24+j*.20,.955,w*.90,.012,.008,'4f1715');m.box(x,.30+j*.20,.975,w*.55,.022,.025,'c9cdcb',10)}for(const s of [-1,1])m.tube([x+s*w*.38,.06,.55],[x+s*w*.38,.06,.69],.06,.06,dark,0,10)});
   cast(()=>{m.tube([4.7,.52,.75],[6.3,.52,.75],.33,.33,'37627c',10,22);for(const x of [4.95,6.05])m.box(x,.02,.75,.08,.22,.52,dark,35);coachBox(m,5.3,.86,.75,.70,.36,.40,.05,'2f3538',10);m.tube([5.85,.95,.75],[5.85,1.25,.75],.10,.10,'8b9292',10,12)});
   m.tube([7.6,.40,.14],[7.6,H,.14],.055,.055,'9b8f6a',10,9);m.tube([7.85,.40,.14],[7.85,H,.14],.04,.04,'8a918d',10,8)
 });
 // West: brick, tyre rack, own neon blossom, mounted wheels.
 wall(-PI/2,()=>{plain(-R,R,0,H,'74564a',34);for(let y=0;y<24;y++)m.box(0,.16+y*.225,.004,R*2,.012,.006,'544038');posts();
   const y0=3.55,petal=(k,r0,r1)=>{const a=k*TAU/5+PI/2,n=16,P=i=>{const t=i/n*2-1,w=.50*sqrt(max(0,1-t*t)),l=mix(r0,r1,.5)+t*(r1-r0)/2-(t>.86?(t-.86)*.9:0);return [cos(a)*l-sin(a)*w*.72,y0+sin(a)*l+cos(a)*w*.72,.16]},Q=i=>{const t=i/n*2-1,w=-.50*sqrt(max(0,1-t*t)),l=mix(r0,r1,.5)+t*(r1-r0)/2-(t>.86?(t-.86)*.9:0);return [cos(a)*l-sin(a)*w*.72,y0+sin(a)*l+cos(a)*w*.72,.16]};for(let i=0;i<n;i++){m.tube(P(i),P(i+1),.026,.026,'ff6fa6',7,6,false);m.tube(Q(i),Q(i+1),.026,.026,'ff6fa6',7,6,false)}};
   for(let k=0;k<5;k++)petal(k,.16,1.02);for(let i=0;i<14;i++){const P=j=>[cos(j*TAU/14)*.13,y0+sin(j*TAU/14)*.13,.17];m.tube(P(i),P(i+1),.022,.022,'ffd37a',7,6,false)}
   cast(()=>{for(const x of [-6.3,-3.9])m.box(x,0,.55,.07,2.55,.62,'46504f',35);for(const y of [.35,1.35]){for(const z of [.36,.74])m.box(-5.1,y,z,2.4,.05,.05,'596462',35);for(let i=0;i<7;i++)m.tube([-6.12+i*.31,y+.36,.55],[-5.90+i*.31,y+.36,.55],.33,.33,'191c1e',54,22)}});
   for(const [x,y] of [[2.1,1.75],[3.15,1.75]]){m.tube([x,y,.05],[x,y,.24],.36,.36,'191c1e',54,28);m.tube([x,y,.235],[x,y,.25],.25,.25,'c3c7c4',10,24);for(let k=0;k<6;k++){const a=k*TAU/6;m.tube([x,y,.262],[x+cos(a)*.23,y+sin(a)*.23,.255],.028,.020,'e6e6dc',10,6)}}
   cast(()=>{for(const [x,z,n] of [[5.2,.62,4],[6.05,.70,3]])for(let k=0;k<n;k++)m.tube([x+.03*sin(k*2),.02+k*.225,z],[x+.03*sin(k*2),.225+k*.225,z],.36,.36,'191c1e',54,26)})
 });
 // Barrels, crates and jack stands in the corners.
 for(const [x,z,c] of [[-8.9,-7.6,'a2392f'],[-8.1,-8.6,'8a3a2f'],[-9.1,-8.7,'c0b89c'],[8.9,8.2,'46707a'],[8.1,9.0,'a2392f']])cast(()=>{m.tube([x,0,z],[x,.90,z],.30,.30,c,10,26);for(const y of [.02,.30,.60,.88])m.tube([x,y-.012,z],[x,y+.012,z],.315,.315,'3c3f3f',10,26);m.box(x,.36,z,.02,.18,.02,c)});
 for(const [x,z,s,a] of [[8.6,-8.3,.78,.3],[8.9,-7.3,.55,-.2],[8.5,-8.25,.50,.5]])cast(()=>{m.frame=matrix(x,s===.50?.78:0,z,a);m.box(0,0,0,s,s,s,'8a6c47',35);for(const k of [-1,1])for(const y of [.03,s-.11])m.box(0,y,k*s*.505,s*1.02,.08,.02,'a5845a',35);m.frame=null});
 cast(()=>{m.frame=matrix(4.1,0,4.9,.7);coachBox(m,0,.10,0,.42,.16,1.15,.04,'b5352e',10);m.tube([0,.24,-.45],[0,1.10,-1.05],.022,.022,'c3c7c4',10,8);for(const s of [-1,1])for(const z of [-.45,.45])m.tube([s*.16,.06,z],[s*.24,.06,z],.06,.06,dark,0,12);m.frame=null});
 // Trusses, purlins, duct and pendant lamps under the roof.
 const lamps=[];
 for(const z of [-7.4,-2.5,2.5,7.4]){m.box(0,H-.02,z,R*2,.14,.14,steel,35);m.box(0,H+.85,z,R*2,.12,.12,steel,35);for(let i=0;i<14;i++){const a=-R+i*R/7,b=a+R/14,c=a+R/7;m.tube([a,H+.05,z],[b,H+.88,z],.035,.035,steel,35,5,false);m.tube([b,H+.88,z],[c,H+.05,z],.035,.035,steel,35,5,false)}}
 m.tube([-R,H-.45,-5.0],[R,H-.45,-5.0],.24,.24,'8d9490',33,18,false);for(let i=0;i<9;i++)m.tube([-9.6+i*2.4,H-.45,-5.0],[-9.52+i*2.4,H-.45,-5.0],.262,.262,'70776f',10,18);
 for(const x of [-6.4,6.4])for(const z of [-6.0,6.0]){const y=3.55;lamps.push([x,y,z]);m.tube([x,y+.30,z],[x,H,z],.012,.012,'1d2022',0,5,false);m.tube([x,y,z],[x,y+.20,z],.40,.10,'2c3a35',10,24,false);m.tube([x,y+.20,z],[x,y+.32,z],.10,.05,'2c3a35',10,14);m.tube([x,y+.012,z],[x,y+.030,z],.33,.33,'fff0cc',52,20);m.ellipsoid(x,y-.01,z,.075,.095,.075,'ffe2a0',7,12,8)}
 // Roof with two roof lights; the shader projects the same openings.
 const roof=(x0,x1)=>ceiling.quad([x0,H+1,-R],[x1,H+1,-R],[x1,H+1,R],[x0,H+1,R],'4a4f4c',35,null,Array(4).fill([0,-1,0]));
 const strips=[[-3.95,-1.55],[-8.6,-6.8]];roof(-R,-8.6);roof(-6.8,-3.95);roof(-1.55,R);
 for(const [a,b] of strips){ceiling.quad([a,H+1.02,-7],[b,H+1.02,-7],[b,H+1.02,7],[a,H+1.02,7],'fff4d6',52,null,Array(4).fill([0,-1,0]));for(const s of [-1,1])ceiling.quad([a,H+1,s*7],[b,H+1,s*7],[b,H+1,s*R],[a,H+1,s*R],'4a4f4c',35,null,Array(4).fill([0,-1,0]));for(let i=0;i<=10;i++)ceiling.box((a+b)/2,H+.93,-7+i*1.4,b-a,.07,.08,'2f3534',35);ceiling.box((a+b)/2,H+.93,0,.06,.07,14,'2f3534',35)}
 for(const [ax,az] of [[-R,0],[R,0],[0,-R],[0,R]])ax?ceiling.quad([ax,H,-R],[ax,H,R],[ax,H+1,R],[ax,H+1,-R],'5c5f56',35,null,Array(4).fill([-sign(ax),0,0])):ceiling.quad([-R,H,az],[R,H,az],[R,H+1,az],[-R,H+1,az],'5c5f56',35,null,Array(4).fill([0,0,-sign(az)]));
 // Soft beams of light between the roof bars and the floor.
 const L=GARAGE_LIGHT,drop=y=>(H+1-y)/L[1],floorAt=(x,z,y)=>[x-L[0]*drop(y),y,z-L[2]*drop(y)];
 for(const [a,b] of strips)for(let i=0;i<10;i++)for(const k of [.25,.75]){const x=mix(a,b,k),z0=-7+i*1.4+.18,z1=z0+1.04,f=.045+.022*((i*7+k*4)%3);beams.quad(floorAt(x,z0,H+.9),floorAt(x,z1,H+.9),floorAt(x,z1,.05),floorAt(x,z0,.05),'fff0cc',48+.45*f,[0,.12,1,.12,1,.96,0,.96]);const zm=(z0+z1)/2;beams.quad(floorAt(a+.1+(k>.5?(b-a)/2:0),zm,H+.9),floorAt(a+(b-a)/2-.1+(k>.5?(b-a)/2:0),zm,H+.9),floorAt(a+(b-a)/2-.1+(k>.5?(b-a)/2:0),zm,.05),floorAt(a+.1+(k>.5?(b-a)/2:0),zm,.05),'fff0cc',48+.45*f,[0,.12,1,.12,1,.96,0,.96])}
 for(const [x,y,z] of lamps)for(let i=0;i<6;i++){const a=i*PI/6,c=cos(a),s=sin(a);beams.quad([x-c*.36,y,z-s*.36],[x+c*.36,y,z+s*.36],[x+c*1.7,.4,z+s*1.7],[x-c*1.7,.4,z-s*1.7],'ffd08a',48+.45*.05,[0,.45,1,.45,1,1,0,1])}
 return {floor:m.build(),casters:casters.build(),ceiling:ceiling.build(),beams:beams.build()}
}
const GARAGE_LIGHT=norm([-.40,.88,-.22]);
let contact,gateModel,finishModel,showFloor,studioCeiling,studioCasters,studioBeams;
function prepareExtras(){
 let s=new Mesh();s.quad([-1.42,0,-2.91],[1.42,0,-2.91],[1.42,0,2.91],[-1.42,0,2.91],'000000',20);contact=s.build();
 const arch=finish=>{
   let m=new Mesh();
   for(let j of [-1,1]){
     m.box(j*8.72,-1,0,.14,6.85,.16,'1a2035');m.box(j*8.72,.15,0,.34,5.31,.32,finish?'fff9e6':'35f5e9',17);
     for(let i=0;i<4;i++)m.box(j*8.72,.77+1.19*i,0,.39,.38,.38,'242138');
     m.box(j*9.11,2.36,0,.76,3.96,.09,finish?'fb4080':'16a7bf',7)
   }
   if(finish)for(let i=0;i<24;i++)for(let j=0;j<2;j++)m.box((i-11.5)*.735,5.26+j*.725,0,.736,.728,.18,(i+j)%2===0?'ffffff':'161823')
   return m.build()
 };
 gateModel=arch(false);finishModel=arch(true);
 const hall=buildGarageHall();showFloor=hall.floor;studioCasters=hall.casters;studioCeiling=hall.ceiling;studioBeams=hall.beams
}
let routeGuides=null;
function drawRacingLine(v){
 if(!routeGuides){
   routeGuides=['40efce','ffc246','ff3e67'].map(color=>{
     const m=new Mesh();
     for(let s of [-1,1]){
       m.quad([0,0,-.85],[s*.8,0,.2],[s*.8,0,.68],[0,0,-.32],color,7)
     }
     return m.build()
   })
 }
 const here=alongStage(),path=race.run.route;
 for(let i=Math.ceil((here+7)/10);i*10<min(here+138,path.length);i++){
   const s=i*10,alpha=angle(path.at(s+25).a-path.at(s-10).a);
   let point=path.at(s,clamp(alpha*3,-1.8,1.8)),{x,z,a}=point;
   let slope=Math.atan((height(x+sin(a),z-cos(a))-height(x-sin(a),z+cos(a)))*.5);
   let roll=Math.atan((height(x+cos(a),z+sin(a))-height(x-cos(a),z-sin(a)))*.5);
   const speedGoal=clamp(46/(1+abs(alpha)*1.77),13,49)*(path.ground?.88:1);
   gpu.draw(routeGuides[v.speed>speedGoal+6?2:v.speed>speedGoal-3?1:0],mul(matrix(x,height(x,z)+.211,z,a),mul(Xrot(slope),Zrot(roll))))
 }
}
