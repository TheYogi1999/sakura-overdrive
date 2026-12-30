const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const stored={};const env=vm.createContext({console,assert,resetFx(){},releaseKeys(){},showResults(){},localStorage:{getItem:k=>stored[k]??null,setItem:(k,v)=>stored[k]=v}});
const run=s=>vm.runInContext(s,env);for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();
assert(models.length===19);assert(profile.cars.length===19);
let n=0;
for (const ramp of ramps) {
 let p={x:ramp.x-sin(ramp.a)*31,z:ramp.z+cos(ramp.a)*31,a:ramp.a};
 let v=spawn(p,1,standard(1));
 let peak=0,flight=0,jump=null;
 for(let j=0;j<120*12;j++){
   drive(v,{gas:true,steer:0,boost:j>250},STEP);
   peak=max(peak,v.air);flight=max(flight,v.airTime);
   if(v.lastJump?.ramp){jump=v.lastJump;break}
 }
 console.log(ramp.name,'peak',peak.toFixed(2),'flight',flight.toFixed(2),'jump',jump);
 assert(jump&&jump.dist>12&&jump.peak>1.5,'ramp '+ramp.name);n++
}
for(let i=0;i<models.length;i++){
 const c=spawn(zones[3].p,i,{...standard(i),engine:3,tyre:3,gears:1,driveTrain:1});
 for(let j=0;j<120*3;j++)drive(c,{gas:true,steer:.025},STEP,1);
 assert(c.speed>13&&Number.isFinite(c.y));assert.equal(c.spec.drive,'AWD');
}
newEvent(0);
assert(opponents.some(o=>o.patrol));
race.amnesty=0;let cop=opponents.find(o=>o.patrol);
Object.assign(cop,{x:player.x,z:player.z+16,y:player.y,a:0});
provoke();assert.equal(race.wanted,1);assert(!cop.patrol);
race.heat=120;race.levelTime=30;updateCops(STEP);wantedTick(STEP);assert(race.wanted>=2);
// Max level, known-location persistence and district metadata.
race.wanted=5;race.heat=600;race.levelTime=60;Object.assign(cop,{x:player.x,z:player.z+16,y:player.y,a:0});wantedTick(STEP);assert.equal(race.wanted,6);
const remembered={...race.lastSeen};assert(remembered.district);
for(const o of opponents.filter(o=>o.police)){o.x=player.x+450;o.z=player.z+300;o.y=height(o.x,o.z)}
player.x-=210;player.z-=240;player.y=height(player.x,player.z);updateCops(STEP);
assert.equal(race.seen,false);assert.equal(race.lastSeen.x,remembered.x);assert.equal(race.lastSeen.district,remembered.district);
console.log('Six stars and no invisible position tracking');
let shop=paintShops[0];player=spawn({x:shop.x,z:shop.z,a:shop.a});
opponents=opponents.filter(o=>!o.police);let old=profile.cars[player.id].paint;
for(let j=0;j<120*3;j++)garageTick(STEP);
assert.equal(race.wanted,0);assert.notEqual(profile.cars[player.id].paint,old);
console.log('Paint booth removes wanted status and changes paint');
newEvent(0);race.wanted=2;markSeen(race,player);race.escapeClock=searchDuration(2)+1;cop=opponents.find(o=>o.patrol);cop.patrol=false;cop.x=player.x+160;cop.z=player.z;cop.y=height(cop.x,cop.z);wantedTick(STEP);
assert.equal(race.wanted,0);console.log('Lost sight, search completed');
newEvent(0);race.wanted=1;markSeen(race,player);race.held=4.12;cop=opponents.find(o=>o.patrol);cop.patrol=false;cop.x=player.x;cop.z=player.z+4;cop.y=player.y;const credit=profile.credits;wantedTick(STEP);assert.equal(race.wanted,0);assert(profile.credits<credit);
console.log('Capture applies fine');
let low=Infinity,high=-Infinity;for(let x=-1000;x<1000;x+=20)for(let z=-1000;z<1000;z+=20){const h=height(x,z);low=min(low,h);high=max(high,h)}
console.log('Height range',low.toFixed(1),high.toFixed(1),'m; ramps tested',n)
`);
