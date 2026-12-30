const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','radio-catalog','police-radio'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0);stage='drive';player=spawn(boulevard.at(150));
Object.assign(player,{vx:sin(player.a)*16,vz:-cos(player.a)*16,speed:16,u:16});
race.wanted=5;race.amnesty=0;race.t=1;markSeen(race,player);
function cop(f,s,speed){
 const p=containmentPoint(containmentBasis(player),f,s),o=makeCop({...p,a:player.a},1);
 Object.assign(o,{speed,u:speed,vx:sin(o.a)*speed,vz:-cos(o.a)*speed});return o
}
opponents=[cop(15,0,16),cop(-9,-4.6,19),cop(-7,4.6,19),cop(-17,0,20)];
const [front,left,right,rear]=opponents;
updateCops(STEP);
assert.deepEqual(opponents.map(o=>o.pursuitRole),['front','left','right','rear']);
assert.equal(new Set(race.containment.valid).size,4);
assert(front.braking,'the front unit commands physical braking');
assert(policeRadio.queue.some(q=>q.key==='containment'),'dispatch announces the coordinated manoeuvre');
let boxed=false,braked=false;
for(let i=0;i<120*3;i++){
 elapsedSim+=STEP;race.t+=STEP;simulationTick++;
 drive(player,{gas:player.speed<16?.62:.12,brake:player.speed>17?.2:0,steer:0},STEP,0);
 updateCops(STEP);collidePlayerCars(player);
 braked||=front.braking&&front.speed<player.speed-3;
 const b=containmentBasis(player),a=localAt(b,front.x,front.z),l=localAt(b,left.x,left.z),r=localAt(b,right.x,right.z),h=localAt(b,rear.x,rear.z);
 boxed||=a.f>2.5&&a.f<9&&abs(a.s)<2.5&&l.s<-1&&l.s>-3.2&&abs(l.f)<5&&r.s>1&&r.s<3.2&&abs(r.f)<5&&h.f<-2&&h.f>-7&&abs(h.s)<2.5;
 for(const o of [player,...opponents])assert([o.x,o.z,o.vx,o.vz,o.y,o.a].every(Number.isFinite))
}
assert(braked,'lead car really slows down in physics simulation');assert(boxed,'four units converge on the moving player from all directions');
console.log('PASS four independent roles, physical front braking, both flanks and rear pressure on a moving player');
front.wreck=true;const repl=containmentPlan(race,opponents,player,true);assert(!repl.valid.includes(front),'wrecked unit is dropped immediately');
const seenCopy={...race.lastSeen};race.seen=false;assert.equal(containmentPlan(race,opponents,player,false),null);assert(opponents.every(o=>!o.pursuitRole));assert.equal(race.lastSeen.x,seenCopy.x);
race.wanted=1;const follow=containmentPlan(race,opponents,player,true);assert.equal(Object.keys(follow.slots).length,0,'level 1 only follows');assert.equal(follow.form,'follow');releaseContainment(race,opponents);
race.wanted=5;player.air=1;assert.equal(containmentPlan(race,opponents,player,true),null);player.air=0;
console.log('PASS sight loss, wrecked units, low wanted level and airborne player release formation');
// Place the player close to a road edge: do not assign the closed flank.
player=spawn(boulevard.at(190,boulevard.width-1.0));Object.assign(player,{vx:sin(player.a)*16,vz:-cos(player.a)*16,speed:16,u:16});markSeen(race,player);
opponents=[cop(17,0,16),cop(-8,-3,17),cop(-9,1,17),cop(-15,0,17)];
const room=containmentRoom(containmentBasis(player),player);
assert.equal(room.right,false);
assert(!containmentPlan(race,opponents,player,true).slots.right,'closed road edge is not used as a flank');
// Plan roles again with the road clear, then clear the wanted state.
releaseContainment(race,opponents);assert(opponents.every(o=>!o.pursuitRole));
console.log('PASS road-edge clearance and independent role reset');
`);
