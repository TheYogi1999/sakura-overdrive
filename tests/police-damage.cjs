const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0,1);const cop=opponents.find(o=>o.patrol);
opponents=[cop];
Object.assign(cop,{integrity:100,damage:0,x:player.x,z:player.z,a:0,y:player.y,vx:0,vz:0,speed:0});
function hit(speed){
 elapsedSim+=.6;Object.assign(player,{x:cop.x,z:cop.z+3.12,y:cop.y,a:0,vx:0,vz:-speed,speed,u:speed,air:0});Object.assign(cop,{vx:0,vz:0,speed:0});
 collidePlayerCars(player);
}
hit(3);assert.equal(cop.integrity,100,'light contact should not disable car');
hit(22);assert(cop.integrity<100&&cop.integrity>0);assert.equal(race.wanted,1);assert.equal(cop.patrol,false);
let hp=cop.integrity;damagePolice(cop,25,true);assert.equal(cop.integrity,hp,'duplicate contacts ignored');
hit(27);assert.equal(cop.integrity,0);assert(cop.wreck);assert(!canSpot(cop,player));
assert(!policeReady(cop));assert(opponents.includes(cop));
updateCops(STEP);assert.equal(race.gap,999);assert.equal(race.seen,false);assert(race.held<.2);
const before=hypot(cop.vx,cop.vz);for(let i=0;i<60;i++)moveWrecks(STEP);assert(cop.speed<=before+1);
clearWanted();assert(opponents.includes(cop),'wreck remains in world after chase ends');
console.log('PASS actual vehicle collision damage, disabled police, no sight/capture and persistent wreck');
newEvent(4);for(const cop of opponents.filter(policeReady)){elapsedSim+=.6;damagePolice(cop,32,true);elapsedSim+=.6;damagePolice(cop,32,true)}stage='drive';for(let i=0;i<735;i++)tick(STEP,{gas:0,brake:0,steer:0});
assert.equal(stage,'result');assert(record.win,'disabling all pursuit cars makes escape possible');
console.log('PASS escape event completes when active pursuit is disabled');
`);
