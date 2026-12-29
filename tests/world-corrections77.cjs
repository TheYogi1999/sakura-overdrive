const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const ctx=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,ctx);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
layoutWorld();
const roadsNew=[...skyways,...newRoads],intersectionList=[];
function free(p,y,label){
 const list=solidGrid.get(gridKey(p.x,p.z))||[];
 for(const o of list){
   const v={...spawn(p),x:p.x,z:p.z,y,vx:sin(p.a)*8,vz:-cos(p.a)*8};
   const x=v.x,z=v.z;collide(v,x,z,.76,o);
   assert(hypot(v.x-x,v.z-z)<.001,label+' hits solid at '+round(x)+','+round(z)+' '+JSON.stringify({x:o.x,z:o.z,w:o.w,l:o.l,layer:o.layer,obb:o.obb}))
 }
}
for(const r of roadsNew){
 const target=r.at(r.length*.55),route=navigationPath(boulevard.at(90),target);
 assert(route.length>10&&dist2(route.at(-1),target)<13,r.title+' is routeable');
 if(r!==ringway)for(const end of [0,r.length]){
   const p=r.at(end),j=junctionPad(p.x,p.z);
   assert(j&&j.roads.has(r),r.title+' missing junction');
   const deck=driveHeight(p.x,p.z),expected=j.deckY??height(p.x,p.z);
   assert(abs(deck-expected)<.18,'step at '+r.title+' '+deck+' '+expected);
   const mesh=new Mesh();buildRoads(mesh,tileFor(p.x,p.z));
   assert(mesh.data.every(Number.isFinite));
   intersectionList.push(j)
 }
 // Check the exact approach lane against real solid geometry (not just the map).
 for(let s=2;s<r.length;s+=5){
   const p=r.at(s),y=roadLevel(r,s,p.x,p.z);
   if(s<45||s>r.length-45||r.bridge?.joints?.some(j=>abs(s-j.s)<50))free(p,y,r.title)
 }
}
assert(tunnelAt(122.823,-863.038)<.1);
const old=junctionPad(759.027,695.044,5);assert(old&&!old.roads.has(kaihamaSkyway)&&old.roads.size<=2);
const newBay=junctionPad(fujimiEntry.x,fujimiEntry.z);assert(newBay&&newBay.roads.size===2&&!tunnelAt(fujimiEntry.x,fujimiEntry.z));
const newPort=junctionPad(shiosaiEntry.x,shiosaiEntry.z);assert(newPort&&newPort.roads.size===2);
const garage=parkingHouses.find(p=>p.id==='kaihama-p');
for(let f=garage.start;f<=garage.end;f+=3)for(let k=-1;k<=1;k++){
 const p=rampPoint(garage,f,k*(f<garage.entry?garage.rampW:garage.w));
 const n=nearest(p.x,p.z,-1,true);assert(n.d>n.r.width*1.09+1,'garage overlaps '+n.r.title)
}
for(const joint of elevatedInterchanges){
 const j=junctionPad(joint.x,joint.z);assert(j?.deckY!=null&&abs(j.deckY-joint.h)<.001);
 for(const r of joint.roads){
   const s=nearestRouteS(r,j.x,j.z);
   for(const ds of [-18,-9,0,9,18]){
     if(s+ds<0||s+ds>r.length)continue;
     const p=r.at(s+ds),h=driveHeight(p.x,p.z);
     assert(abs(h-j.deckY)<.45,'fork height mismatch');
     free(p,h,'elevated fork '+r.title)
   }
 }
 assert(bridgeDrivingHeight(j.x,j.z,height(j.x,j.z))==null);
 const mesh=new Mesh();buildJunctionPad(mesh,j);
 assert(mesh.indices.length>1000&&mesh.data.every(Number.isFinite));
 assert(elevatedJunctionEdges(j).length>8);
}
let snowRoad=0,snowBank=0,checked=0;
for(let s=yukiRally.length-100;s<=yukiRally.length;s+=5){
 const p=yukiRally.at(s);if(biomeWeight(snowBasin,p.x,p.z)<.1)continue;
 for(const lat of [-4.5,-2,0,2,4.5]){
  const q=yukiRally.at(s,lat),n=nearest(q.x,q.z);
  if(n.d>n.r.width*.85)continue;
  const d=snowDepthAt(q.x,q.z);snowRoad=max(snowRoad,d);assert(d<.32,'powder deforming rally surface')
 }
 for(const side of [-1,1]){
   const q=yukiRally.at(s,side*17),n=nearest(q.x,q.z);
   if(n.d>n.r.width+9)snowBank=max(snowBank,snowDepthAt(q.x,q.z));
 }
 checked++
}
assert(checked>5&&snowBank>.55);
const v={...spawn(pass.at(50)),x:-.4,z:0,vx:25,vz:15,y:0};
collide(v,v.x,v.z,.91,{x:0,z:0,w:.1,l:10,h:null});
assert(v.vx<-.6&&v.vx>-4.0&&v.vz>12,'mild rebound');
const slow={...v,x:-.4,z:0,vx:.6,vz:12};
collide(slow,slow.x,slow.z,.91,{x:0,z:0,w:.1,l:10,h:null});
assert(slow.vx<0&&slow.vx>-.12&&slow.vz>11);
console.log('PASS 10 reports: accessible tunnel exit, 3 ground approaches, clear garage, packed snow ('+snowRoad.toFixed(2)+'m) and deep banks ('+snowBank.toFixed(2)+'m), 3 elevated forks, 5 connected new roads, damped restitution');
}`);
assert(fs.readFileSync(path.join(__dirname,'../dist/graphics.js'),'utf8').includes('vec3(.36,.245,.155)'));
console.log('PASS gravel shoulder uses brown earth material');
