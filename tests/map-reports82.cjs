const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
layoutWorld();
const props=[...worldTiles.values()].flatMap(t=>t.props);
const garage=parkingHouses.find(p=>p.id==='kaihama-p'),jump=ramps.find(r=>r.name==='Kaihama Long Jump');
for(let f=garage.start;f<=garage.end+120;f+=3)for(const side of [-1,0,1]){
 const q=rampPoint(garage,f,side*(f<garage.entry?garage.rampW:f<=garage.end?garage.w:8));
 assert(!stuntStrip(q.x,q.z),'garage and jump overlap');
 const n=nearest(q.x,q.z);assert(!n.r||n.d>n.r.width+1.1,'garage over road');
}
assert(jump);assert(!ramps.some(r=>r.name==='Fujimi Panorama-Sprung'));assert(!rampSurface(258,-800));
console.log('PASS reports 1 & 13: garage footprint and landing free of stunt strip; requested Fujimi ramp removed');
for(const [a,b] of [[762,696],[-692.3,630.77]]){
 const j=junctionPad(a,b);assert(j);assert(j.roads.size>=2);
 // All road mouths near the reported junction are graded and connected.
 for(const r of j.roads){
   const s=nearestRouteS(r,a,b);
   for(let d=-29;d<29;d+=2){
     if(s+d<0||s+d+2>r.length)continue;
     const p=r.at(s+d),q=r.at(s+d+2);
     assert(abs(driveHeight(p.x,p.z)-driveHeight(q.x,q.z))<.38,r.title+' steep merge');
   }
 }
 const m=new Mesh();buildRoads(m,tileFor(a,b));assert(m.data.every(Number.isFinite));
}
console.log('PASS reports 2 & 6: merged road centre lines, graded junction mouth and valid surface meshes');
for(const [x,z] of [[1067.9,756.9],[1091.7,785.5]]){
 const n=nearest(x,z,-1,true),p=n.r.at(n.s),b=n.r.bridge;
 const m=new Mesh(),seg=roadSegments.find(s=>s.r===b.route&&s.p.s<=n.s&&s.q.s>=n.s);
 buildRoadsRaw(m,{...tileFor(x,z),segments:[seg],junctions:[],access:[],servicePads:[],roundabouts:[],stunt:[],lights:[]});
 const nearGround=[];
 for(let j=0;j<m.indices.length;j+=3){
   const v=m.indices.slice(j,j+3).map(i=>m.data.slice(i*12,i*12+12));
   if(v[0][9]%128===16&&v.every(p=>abs(p[1]-height(p[0],p[2]))<.55))nearGround.push(v);
 }
 assert(!nearGround.length,'phantom motorway shoulder below deck');
}
const span=bridgeAt(ringway.at(3300,5).x,ringway.at(3300,5).z,4),r=span.b.route;
assert(span.b.wallHeight>=1.5);
for(const side of [-1,1]){
 let p=r.at(span.s,side*(span.b.width-1.8)),v=spawn(p);
 v.y=driveHeight(p.x,p.z);v.vx=sin(p.a)*21+cos(p.a)*side*14;v.vz=-cos(p.a)*21+sin(p.a)*side*14;
 for(let i=0;i<100;i++){
   const ox=v.x,oz=v.z,oy=v.y;v.x+=v.vx*.016;v.z+=v.vz*.016;guardViaduct(v,ox,oz,oy);
   const y=driveHeight(v.x,v.z,oy);assert(abs(y-oy)<.5,'deck contact jumps');v.y=y;
   const q=bridgeAt(v.x,v.z);assert(q?.b===span.b,'wall lets car leave bridge');
 }
}
console.log('PASS reports 3–5: no duplicate ground shoulder, taller parapets and continuous wall sliding on both sides');
const shops=[washShops.find(p=>p.name==='Kitsune Wash'),fuelStations.find(p=>p.name==='Kaihama Fuel')];
for(const p of shops){
 assert(p);const fuel=p.name.includes('Fuel'),lane=fuel?-3.45:0;
 const paths=accessPaths.filter(r=>r.title.startsWith(p.name+' ·'));
 assert.equal(paths.length,2);assert(paths.every(r=>r.length>10));
 for(const r of paths){
   const end=r.points.at(-1);assert( nearest(end.x,end.z).d<.2 );
   for(let s=0;s<r.length;s+=1.3){
     const q=r.at(s);assert(accessAt(q.x,q.z));const h=height(q.x,q.z);
     assert(Number.isFinite(h));const a=r.at(s+1.3);assert(abs(height(a.x,a.z)-h)<.8,'driveway grade too sharp');
     for(const o of solidGrid.get(gridKey(q.x,q.z))||[]){
       const v={...spawn(q),x:q.x,z:q.z,y:h,vx:0,vz:0};collide(v,q.x,q.z,.90,o);
       assert(dist2(v,q)<.04,p.name+' access blocked by '+JSON.stringify({x:o.x,z:o.z,w:o.w,l:o.l}))
     }
   }
 }
 for(let f=-p.l;f<=p.l;f+=.6){
   const q=rampPoint(p,f,lane),v=spawn({...q,a:p.a});assert(surface(q.x,q.z)===0,'unpaved service lane');
   for(const o of solidGrid.get(gridKey(q.x,q.z))||[]){const a={...v};collide(a,v.x,v.z,.9,o);assert(dist2(a,v)<.04,p.name+' service lane blocked')}
 }
 assert(tileFor(p.x,p.z).servicePads.includes(p));
}
console.log('PASS reports 7 & 8: both entrances and drive-through lanes clear, grade checked, paved forecourts');
for(const r of districtRoads){
 const target=r.at(r.length*.55),path=navigationPath(boulevard.at(90),target);
 assert(path.length>6&&dist2(path.at(-1),target)<14,'disconnected road '+r.title);
}
const houses=props.filter(p=>p.t==='house'&&p.z<-1300),west=houses.filter(p=>p.x<1000),east=houses.filter(p=>p.x>1100);
const sheds=props.filter(p=>p.t==='warehouse'&&dist2(p,{x:-540,z:886})<125);
console.log('district counts',west.length,east.length,sheds.length);
assert(west.length>=4&&east.length>=4&&sheds.length>=3);
for(const p of sheds){const m=new Mesh();buildProp(m,p,new Mesh(),[]);assert(m.indices.length>200&&m.data.every(Number.isFinite))}
const q=roundaboutAt(-222,-805);assert(q?.name==='Fujimi Waldkreisel'&&q.turns.length+q.ends.length===4);
assert(surface(q.x,q.z)===2&&surface(q.x+q.radius,q.z)===0);
console.log('PASS reports 9–12: connected residential loops, industrial streets and warehouse geometry, usable forest roundabout');
}`);
