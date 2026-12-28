const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
 layoutWorld();profile.traffic=false;newEvent(0);stage='drive';opponents=[];
 const road=coastRoad;
 for(const dir of [-1,1]){
  for(let s=45;s<road.length-50;s+=35){
   const c=makeTraffic(road,s,dir,2),lead=makeTraffic(road,s+dir*23,dir,1);c.speed=20;c.pace=26;lead.vx=lead.vz=lead.speed=0;
   const bounds=trafficLaneBounds(c);
   trafficSafety(c,26,[lead],true);assert(c.avoidTarget<=bounds.max+.00001);
   c.avoidOffset=10;c.raceOffset=4;const p=trafficPose(c),base=trafficPoint(road,c.s,dir);assert(localAt(base,p.x,p.z).s<=bounds.max+.00001)
  }
 }
 console.log('PASS both travel directions respect the Japanese left-hand lane');
 player=spawn(pass.at(130));player.a=0;
 const v=spawn({x:player.x,z:player.z-75,a:0});Object.assign(v,{traffic:true,crashed:true,crashAt:0,speed:0});
 const behind=spawn({x:player.x,z:player.z+75,a:0});Object.assign(behind,{traffic:true,crashed:true,crashAt:0,speed:0});
 opponents=[v,behind];elapsedSim=149;cleanupWrecks();assert.equal(opponents.length,2);
 elapsedSim=151;cleanupWrecks();assert.equal(opponents.length,2);elapsedSim=155;cleanupWrecks();assert(opponents.includes(v)&&!opponents.includes(behind));
 player.a=PI;elapsedSim=156;cleanupWrecks();elapsedSim=160;cleanupWrecks();assert.equal(opponents.length,0);
 console.log('PASS aged wrecks removed only after sustained off-camera time');
 const props=[...worldTiles.values()].flatMap(t=>t.props);
 for(const [x,z] of [[-252,-770],[420,103],[-186,201],[8,283]])assert(!props.some(p=>['container','cargoStack'].includes(p.t)&&hypot(p.x-x,p.z-z)<24));
 assert(!props.some(p=>p.t==='gate'&&hypot(p.x+141,p.z+441)<30));
 assert(props.filter(p=>p.t==='house'&&hypot(p.x+392,p.z-434)<32).length>=4);
 assert(props.filter(p=>p.t==='house'&&hypot(p.x+82,p.z-390)<34).length>=3);
 for(const p of washShops){assert(accessPaths.filter(r=>r.title.startsWith(p.name)).length===2);assert(accessAt(...[p.x+sin(p.a)*11,p.z-cos(p.a)*11]));}
 assert(accessPaths.length>=20);assert(harborConnector.length>120);
 assert(parkingHouses[0].w>15);assert(paintShops[1].a===0);
 for(const r of accessPaths)for(let i=0;i<r.points.length;i+=3){const p=r.points[i];assert(accessAt(p.x,p.z));assert(!solidPointBlocked(p.x,height(p.x,p.z)+.7,p.z,.6),'access obstruction '+r.title+' '+p.x+','+p.z)}
 console.log('PASS '+accessPaths.length+' access roads, corrected containers, houses, rotated garage and extended parking');
 const garage=parkingHouses.find(p=>p.id==='kaihama-p');const q=rampPoint(garage,garage.start-2);let car=spawn(q);car.a=garage.a;car.speed=15;car.vx=sin(car.a)*15;car.vz=-cos(car.a)*15;
 let peak=0,maxF=-100,launched=false;for(let i=0;i<1200;i++){drive(car,{gas:1,brake:0,steer:0},STEP,0);peak=max(peak,car.y);maxF=max(maxF,localAt(garage,car.x,car.z).f);if(car.air>0&&car.launchRamp?.includes('Dachsprung')){launched=true;break}}
 console.log('Kaihama parking jump',launched,'max f',maxF.toFixed(2),'height',peak.toFixed(2));assert(launched&&peak>garage.top);
 const m=new Mesh();buildParkingHouse(m,garage,[],new Mesh());assert(m.data.every(Number.isFinite)&&m.indices.length>1000);
}`);
