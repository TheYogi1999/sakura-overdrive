const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem:()=>null,setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();
const props=[...worldTiles.values()].flatMap(t=>t.props);
const finite=m=>{assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12))};
let supported=0,roots=0,wires=0,vertices=0;
for(const tile of worldTiles.values()){
 const roads=new Mesh();buildRoads(roads,tile);finite(roads);vertices+=roads.data.length/12;
 // Material 5 previously drew the solid highway walls; no such material
 // remains in the open road mesh. Tunnel walls use separate concrete.
 assert(!roads.data.some((v,i)=>i%12===9&&v===5),'open road wall still rendered');
 for(const group of tile.trees)for(let i=0;i<group.data.length;i+=4){
   const [x,y,z]=group.data.slice(i,i+4);assert(y<=terrainMeshHeight(x,z)-.14);roots++;
 }
 for(const p of tile.props){
   const m=new Mesh(),lights=new Mesh();buildProp(m,p,lights,[]);finite(m);finite(lights);vertices+=m.data.length/12;
   if(p.foot){
     const frame=matrix(p.x,p.y,p.z,p.a,p.s),foundation=new Mesh();foundation.frame=frame;buildFoundation(foundation,p,p.foot,frame);finite(foundation);
     for(let i=0;i<foundation.data.length-48;i+=48){
       for(let j=0;j<2;j++){
         const [x,y,z]=foundation.data.slice(i+j*12,i+j*12+3);
         assert(y<=terrainMeshHeight(x,z)-.16,'floating foundation: '+p.t);
       }
     }
     for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
       const v=transform(frame,[p.foot[0]*i,0,p.foot[1]*j]);
       assert(v[1]>=visualGround(v[0],v[2])-.002,'buried rigid base: '+p.t)
     }
     supported++;
   }
   if(p.t==='pad')for(let i=0;i<m.data.length;i+=12){
     const [x,y,z]=m.data.slice(i,i+3);assert(abs(y-visualGround(x,z)-.164)<.04,'floating drift pad');
   }
   if(p.t==='pole'&&p.info?.next){
     assert(props.includes(p.info.next));assert.equal(p.info.next.info.i,p.info.i+1);wires++;
   }
 }
}
console.log('PASS entire map: '+worldTiles.size+' tiles, '+supported+' supported rigid props, '+roots+' rooted trees, '+wires+' connected power lines, '+vertices+' mesh vertices validated');
for(const t of tunnels){
 const pt=t.route.at((t.start+t.end)*.5);assert(tunnelAt(pt.x,pt.z)>.9);
 const seg=roadSegments.find(s=>s.r===t.route&&s.p.s>t.start+5&&s.q.s<t.end-5);
 const m=new Mesh();buildRoads(m,{i:floor(seg.p.x/TILE),j:floor(seg.p.z/TILE),segments:[seg],roundabouts:[],lights:[]});
 assert(m.data.some((v,i)=>i%12===9&&v===32),'tunnel cover preserved')
}
assert(roads.includes(hoshimiTrail)&&roads.includes(fujimiTrail));
assert(landmarks.filter(p=>p.type!=='leaves'&&p.type!=='speed').every(p=>props.filter(q=>dist2(q,p)<22).length>=4));
assert(speedTraps.every(t=>props.some(p=>p.t==='speedTrap'&&dist2(t.p,p)<t.road.width+5)));
for(const r of ramps){
 assert(zones.some(z=>z.p.ramp===r.name),'jump has quick travel');
 const m=new Mesh(),p=props.find(p=>p.t==='ramp'&&p.info===r);assert(p);buildProp(m,p,new Mesh(),[]);finite(m);
 assert([...worldTiles.values()].some(t=>t.stunt?.some(s=>s.r===r)),'runway streamed in segments');
 for(let f=-36;f<r.l+108;f+=2){
   const q=rampPoint(r,f);
   assert(!((solidGrid.get(gridKey(q.x,q.z))||[]).some(b=>abs(q.x-b.x)<b.w+1.3&&abs(q.z-b.z)<(b.l||b.w)+1.3)),r.name+' centre corridor obstructed at '+f);
 }
 const mid=rampPoint(r,r.l*.65);assert(abs(driveHeight(mid.x,mid.z)-height(mid.x,mid.z)-rampRise(r,r.l*.65))<.001);
 if(r.kind==='dirt'){const side=rampPoint(r,r.l*.65,r.w+1.3),h=driveHeight(side.x,side.z)-height(side.x,side.z);assert(h>0&&h<rampRise(r,r.l*.65))}
 let v=spawn(rampApproach(r),1,standard(1)),jump=null;
 for(let i=0;i<120*10;i++){
   drive(v,{gas:1,steer:0,boost:i>250},STEP);
   if(v.lastJump?.ramp){jump=v.lastJump;break}
 }
 assert(jump&&jump.dist>12&&jump.peak>1.5&&v.air===0,'failed jump: '+r.name)
}
console.log('PASS '+ramps.length+' playable stunt courses: clear centre lines, terrain-matched ramps, quick-travel destinations, successful takeoffs and landings');
newEvent(0);stage='drive';player.lastJump={ramp:ramps[0].name,time:1.5,dist:42.4,peak:4};
const credits=profile.credits;tick(STEP,{gas:0,steer:0});assert.equal(profile.jumpRecords[ramps[0].name],42.4);assert(profile.credits>credits);
player.lastJump={ramp:ramps[0].name,time:1,dist:21,peak:2};
tick(STEP,{gas:0,steer:0});assert.equal(profile.jumpRecords[ramps[0].name],42.4);
console.log('PASS personal records retain best distance and reward successful jumps');
`);
