// Drive-in garages with doors, spray shops, instant wash, emergency kits.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},tip(){},document:{}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};layoutWorld();profile.traffic=false;
const DT=1/60,all=garages();assert.equal(all.length,repairShops.length+3);
const start=(s,dir,speed,back=26)=>{newEvent(0);stage='drive';opponents=[];race.amnesty=999;race.wanted=0;for(const g of all)for(const d of g.doors){d.open=d.want=0;d.solid.breakable=null}
 const p=rampPoint(s,-dir*back,0);p.a=angle(s.a+(dir<0?PI:0));player=spawn(p,0);player.vx=sin(p.a)*speed;player.vz=-cos(p.a)*speed;player.speed=player.u=speed};
// Steering keeps to the centre line; police and patrols stay out of the way.
const run=(s,dir,gas,seconds,until,keep=()=>{})=>{let t=0;for(;t<seconds;t+=DT){const q=localAt(s,player.x,player.z),want=clamp(-q.s*dir*.09,-.35,.35),head=angle(s.a+(dir<0?PI:0));keep();
  tick(DT,{gas:gas(q.f*dir),brake:0,steer:clamp(angle(head+want-player.a)*2.5,-1,1),hand:false,boost:false});if(until(localAt(s,player.x,player.z).f*dir))return t}return Infinity};
const quiet=()=>{opponents=opponents.filter(o=>!o.police);race.seen=false;race.helicopter=null};
for(const s of all){
 const type=garageType(s),len=garageSpec[type].len;
 for(const dir of [-1,1]){
  const name=s.name+' '+dir;
  // Healthy car, nobody chasing: both doors open, straight through.
  start(s,dir,14);let t=run(s,dir,()=>.45,9,f=>f>len+4,quiet);assert(t<9,name+' passage blocked');assert(player.damage<.02,name+' damaged on the way '+player.damage);
  // Damaged and fast: doors close around the car, repair, exit opens.
  start(s,dir,24);player.damage=.6;player.frontDamage=.7;let shut=false,fixedAt=null;const spot=[];
  t=run(s,dir,f=>f<0?.35:player.damage>.02?0:.6,14,f=>{if(s.doors.every(d=>d.open<=0)&&garageInside(s,player)){shut=true;assert(player.garageHidden)}if(fixedAt===null&&player.damage<=.02&&player.frontDamage===0)fixedAt=spot.length;spot.push(f);return f>len+4},quiet);
  assert(shut,name+' doors stay open');assert(fixedAt!==null,name+' not repaired');assert(abs(spot[fixedAt])<len-2.2,name+' repaired at '+spot[fixedAt]);assert(t<14,name+' cannot leave');assert(player.damage<.02,name+' hits the door '+player.damage);
  // Chase without eye contact.
  start(s,dir,17);race.wanted=3;markSeen(race,player);player.damage=.5;const paint=profile.cars[0].paint,had=profile.repairKits;profile.repairKits=0;
  t=run(s,dir,f=>f<0?.35:player.damage>.02?0:.6,16,f=>f>len+4,()=>{quiet();race.escapeClock=0;race.heatTime=0});
  assert(t<16&&player.damage<.02,name+' chase '+t+' '+player.damage);
  if(type==='paint'){assert.equal(race.wanted,0);assert.notEqual(profile.cars[0].paint,paint);assert(profile.repairKits===1)}else assert.equal(race.wanted,3);
  // Police with eye contact: closed, no repair, the car stays outside.
  start(s,dir,12,24);race.wanted=2;player.damage=.5;
  const cop=makeCop({...rampPoint(s,-dir*40,0),a:angle(s.a+(dir<0?PI:0))},1);opponents=[cop];
  run(s,dir,()=>.3,3,()=>false,()=>{const back=rampPoint(player,-13,0);Object.assign(cop,{x:back.x,z:back.z,y:driveHeight(back.x,back.z),a:player.a,vx:0,vz:0,speed:0,integrity:cop.maxIntegrity,wreck:false});opponents=[cop];race.held=0;race.escapeClock=0});
  assert(!garageInside(s,player,1),name+' open although seen');assert(player.damage>.3);
 }
}
console.log('PASS '+all.length+' garages from both ends: passage, closed repair, spray, closed while seen');
// Walls are solid, doors never close on a car.
for(const s of all){const g=garageSpec[garageType(s)];for(const side of [-1,1])for(const f of [-g.len+1,0,g.len-1]){const p=rampPoint(s,f,side*(g.half+.3));assert(solidPointBlocked(p.x,driveHeight(p.x,p.z)+.7,p.z,.1),s.name+' wall')}
 start(s,1,0);const p=rampPoint(s,g.len,0);Object.assign(player,{x:p.x,z:p.z,y:driveHeight(p.x,p.z)});race.wanted=1;for(let i=0;i<90;i++){race.seen=true;garageTick(DT)}assert(s.doors[1].open>.9,s.name+' door on car')}
for(const w of washShops)for(const speed of [3,20,45,70]){start(w,1,speed,14);player.dirt=1;let done=false;for(let i=0;i<600&&!done;i++){player.x+=sin(w.a)*speed*DT;player.z-=cos(w.a)*speed*DT;player.y=driveHeight(player.x,player.z);vehicleCondition(player,DT);done=player.dirt<=.01}assert(done,w.name+' at '+speed)}
console.log('PASS wash cleans in one pass at every speed');
start(all[0],1,0,60);const far=rampPoint(boulevard.at(300),0,0);profile.repairKits=2;player.damage=.84;player.frontDamage=1;assert(engineBroken(player)&&engineLimp(player));
assert.equal(useRepairKit(),true);assert.equal(profile.repairKits,1);assert(!engineBroken(player)&&engineCondition(player)>.6);assert.equal(useRepairKit(),false);
const top=bad=>{newEvent(0);stage='drive';race.wanted=0;player=spawn(bayHighway.at(600),0);player.vx=player.vz=0;if(bad){player.damage=.84;player.frontDamage=1}let v=0;for(let i=0;i<900;i++){drive(player,{gas:1,brake:0,steer:0},DT);v=max(v,player.speed);const q=nearestRoadPoint(bayHighway,player);player.x=q.x;player.z=q.z;player.a=q.a;const u=player.speed;player.vx=sin(q.a)*u;player.vz=-cos(q.a)*u}return v*3.6};
const good=top(false),limp=top(true);assert(good>120&&limp>35&&limp<70,'limp '+limp+' good '+good);
profile.repairKits=0;for(let i=0;i<5;i++)addRepairKit();assert.equal(profile.repairKits,3);
console.log('PASS emergency kits and engine emergency mode at '+round(limp)+' km/h');
}`,env);
