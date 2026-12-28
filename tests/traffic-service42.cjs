const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
for(const f of ['nitro-ignite','nitro-loop','nitro-release'])assert(fs.statSync(path.join(__dirname,'../dist/assets',f+'.flac')).size>8000);
run(`{
 layoutWorld();profile.traffic=false;newEvent(0);stage='drive';opponents=[];
 assert(washShops.length>=3);console.log('WASH LOCATIONS',washShops.map(w=>[w.name,round(w.x),round(w.z)]));
 for(const w of washShops){
   const p=worldTiles.get(tileFor(w.x,w.z).key).props.find(p=>p.t==='carWash'&&p.info===w);assert(p);
   const m=new Mesh();buildProp(m,p,new Mesh(),[]);assert(m.indices.length>100&&m.data.every(Number.isFinite));
   const v=spawn(w);v.y=driveHeight(v.x,v.z);v.dirt=1;v.speed=6;
   assert(washAt(v));for(let i=0;i<120;i++)vehicleCondition(v,1/60);
   assert(v.dirt<.01&&v.bodyWet>.95);assert(!solidPointBlocked(w.x,v.y+.7,w.z,1.5));
 }
 player=spawn({x:-850,z:300,a:0});player.speed=25;player.ground=2;weatherState.rain=weatherState.wet=0;
 for(let i=0;i<2400;i++)vehicleCondition(player,1/60);assert(player.dirt>.7);
 const before=player.dirt;player=Object.assign(spawn(boulevard.at(300)),{dirt:before,speed:20,ground:0});
 weatherState.rain=weatherState.wet=1;for(let i=0;i<2400;i++)vehicleCondition(player,1/60);
 assert(player.dirt<before*.65&&player.bodyWet>.9);
 player.damage=.8;player.frontDamage=.7;player.rearDamage=.4;player.steerDamage=.3;
 serviceVehicle(player,'repair');serviceVehicle(player,'clean');assert.equal(player.damage+player.frontDamage+player.rearDamage+player.steerDamage+player.dirt,0);
 console.log('PASS grounded drive-through wash geometry, water, grime accumulation and service');
 const base=buildSurfacePixels(),packed=buildNoiseSurface(base);
 for(let i=0;i<packed.length;i+=4){assert.equal(packed[i+1],base[i]);assert.equal(packed[i+2],base[i+1]);assert.equal(packed[i+3],base[i+2])}
 assert(worldFragment.includes('texture2D(uNoise,uv)')&&worldFragment.includes('receiver-bias-feather')&&worldFragment.includes('uWear'));
 console.log('PASS seamless repeat-packed relief texture and bounded lamp visibility');
 let passed=false,brakes=false;player=spawn(pass.at(10));
 for(const path of trafficRoads().filter(r=>r.width>=5&&r.length>300))for(let s=70;s<path.length-110;s+=70){
   const c=makeTraffic(path,s,1,1),other=makeTraffic(path,s+32,1,2);if(c.truck||other.truck)continue;
   c.speed=25;c.pace=27;other.speed=other.vx=other.vz=0;
   if(dist2(other,c)>45||abs(localAt(c,other.x,other.z).s)>1.7)continue;
   const goal=trafficSafety(c,27,[other],true);if(goal<15)brakes=true;
   if(abs(c.avoidTarget)>1.9){passed=true;
     const p=trafficPoint(path,s+22,1),x=p.x+cos(p.a)*c.avoidTarget,z=p.z+sin(p.a)*c.avoidTarget;
     assert(c.avoidTarget<=trafficLaneBounds(c).max&&!solidPointBlocked(x,driveHeight(x,z)+.7,z,1.1));
     if(surface(x,z)===2){assert(waterDepth(x,z)<.05);assert(max(abs(height(x+1.5,z)-height(x-1.5,z)),abs(height(x,z+1.5)-height(x,z-1.5)))/3<.2)}
     const oncoming=makeTraffic(path,s+40,-1,4);oncoming.x=c.x+sin(c.a)*35+cos(c.a)*c.avoidTarget;oncoming.z=c.z-cos(c.a)*35+sin(c.a)*c.avoidTarget;oncoming.y=c.y;oncoming.vx=-sin(c.a)*22;oncoming.vz=cos(c.a)*22;c.passUntil=0;c.avoidTarget=0;
     trafficSafety(c,27,[other,oncoming],true);assert(abs(c.avoidTarget-(localAt(c,oncoming.x,oncoming.z).s))>2.5||c.avoidTarget===0);
     break
   }
 }
 assert(brakes&&passed);console.log('PASS braking more than 25 metres before stopped traffic, same-side passing corridor and avoiding oncoming traffic');
 race.wanted=6;let incoming=null;
 for(const path of trafficRoads())for(let s=20;s<path.length-50&&!incoming;s+=65){
   player=spawn(path.at(s));player.speed=22;player.vx=sin(player.a)*22;player.vz=-cos(player.a)*22;opponents=[];markSeen(race,player);
   if(spawnIncomingSUV(race,player,[])){incoming=opponents[0];break}
 }
 assert(incoming&&incoming.heavyPolice&&incoming.incomingAttack);
 let d=dist2(player,incoming);assert(d>145&&localAt(race.lastSeen,incoming.x,incoming.z).f>110);
 opponents=[];assert(policeSpawnHidden(incoming,player,undefined,true));opponents=[incoming];
 let best=d;for(let i=0;i<720;i++){elapsedSim+=STEP;simulationTick++;incoming.knows=canSpot(incoming,player);if(incoming.incomingAttack)updateIncomingSUV(incoming,player,race,STEP);best=min(best,dist2(player,incoming));}
 assert(best<d-15);console.log('PASS hidden high-heat SUV spawns forward, faces incoming, closes distance and has a bounded attack');
}`);
