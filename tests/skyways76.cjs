const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
layoutWorld();
assert.equal(WEDGE,1440);assert(worldTiles.size>=900);assert.equal(skyways.length,3);
let total=0,walls=0,piers=0;
for(const r of [...skyways,ringway]){
 const b=r.bridge;total+=r.length;
 const target=r.at(r.length*.55,r===ringway?5.95:0),path=navigationPath(boulevard.at(90),target);
 assert(path.length>10,'connected route '+r.title);assert(dist2(path.at(-1),target)<12);
 assert.equal(surface(target.x,target.z),0);
 if(r!==ringway)assert(landmarks.some(l=>l.name===r.title));
 let prev=null,maxGrade=0;
 for(let s=0;s<=r.length;s+=4){
   const p=r.at(s),h=roadLevel(r,s,p.x,p.z);
   if(prev!=null)maxGrade=max(maxGrade,abs(h-prev)/4);prev=h;
   assert(h>=height(p.x,p.z)-.001);
   if(r===ringway)assert(h-height(p.x,p.z)>4.5,'clearance '+r.title+' '+s);
   if(h-height(p.x,p.z)>4.5&&bridgeAt(p.x,p.z)?.b===b){
     assert.equal(bridgeDrivingHeight(p.x,p.z,height(p.x,p.z)),null);
     assert(overheadCover(p.x,p.z,height(p.x,p.z)));
     assert(abs(driveHeight(p.x,p.z,h)-h)<.06)
   }
 }
 assert(maxGrade<.16,'grade '+r.title+' '+maxGrade);
 const p=r.at(r===ringway?r.length*.49:(b.start+b.end)*.5),mesh=new Mesh();buildRoads(mesh,tileFor(p.x,p.z));assert(mesh.data.every(Number.isFinite));assert(mesh.indices.length>200);
 const near=solids.filter(b=>b.obb&&dist2(b,p)<90);
 walls+=near.filter(b=>b.obb.w===.24).length;piers+=near.filter(b=>b.obb.w===1.65).length;
 for(const side of [-1,1]){
   const q=r.at(p.s,side*(b.width-.24)),o=near.filter(o=>o.obb.w===.24).sort((a,b)=>dist2(a,q)-dist2(b,q))[0];
   assert(o&&dist2(o,q)<3);
   const ca=cos(o.obb.a),sa=sin(o.obb.a),fwd=[sa,-ca],normal=[ca*side,sa*side];
   const v={...spawn(p),x:o.x-normal[0]*.63,z:o.z-normal[1]*.63,y:(o.bottom+o.top)*.5-.35,vx:normal[0]*28+fwd[0]*17,vz:normal[1]*28+fwd[1]*17};
   const hit=collide(v,v.x,v.z,.91,o);assert(hit?.impact>20);
   assert(v.vx*normal[0]+v.vz*normal[1]<-.2&&v.vx*normal[0]+v.vz*normal[1]>-4.2,'small wall rebound');
   assert(v.vx*fwd[0]+v.vz*fwd[1]>13,'preserve tangent speed');
   v.y=height(v.x,v.z);const oldX=v.x,oldZ=v.z;assert.equal(collide(v,v.x,v.z,.91,o),undefined);assert.equal(v.x,oldX);assert.equal(v.z,oldZ);
 }
 console.log(r.title,round(r.length)+'m, max grade '+(maxGrade*100).toFixed(1)+'%')
}
assert(total>6400);assert(walls>80);assert(piers>3);
const v={...spawn(pass.at(50)),x:-.4,z:0,vx:25,vz:15,y:0};
collide(v,v.x,v.z,.91,{x:0,z:0,w:.1,l:10,h:null});
assert(v.vx<0&&v.vx>-4);assert(v.vz>12);
const suv=makeCop(pass.at(50),3),armored=makeCop(pass.at(50),5),patrol=makeCop(pass.at(50),0);
assert(suv.maxIntegrity>=330&&armored.maxIntegrity>=430&&suv.spec.mass>patrol.spec.mass*1.8);
const contact={impact:23,nx:cos(suv.a),nz:sin(suv.a)};
assert(!policeFlipImpact(suv,contact));assert(policeFlipImpact(patrol,contact));
for(let i=0;i<3;i++){elapsedSim+=.5;damagePolice(suv,23,true,contact)}
assert(suv.integrity>0&&!suv.wreck);
elapsedSim+=.5;damagePolice(suv,38,true,{...contact,impact:38});assert(!suv.wreck,'reinforced SUV survives initial heavy side hit');for(let i=0;i<12&&!suv.wreck;i++){elapsedSim+=.5;damagePolice(suv,38,true,{...contact,impact:38})}assert(suv.wreck&&suv.flip);
console.log('PASS expanded network, grade, indexed bridge height, cover, finite mesh, actual wall sliding and heavy pursuit durability');
}`);
