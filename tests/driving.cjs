const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const scripts=['sim','race','replay','graphics','landscape','vehicles','camera'];
const localData={},localStorage={getItem:key=>localData[key]??null,setItem:(key,v)=>localData[key]=v};
const env=vm.createContext({console,localStorage,assert,resetFx(){},releaseKeys(){},showResults(){}});
const run=text=>vm.runInContext(text,env);
for(const f of scripts)run(fs.readFileSync(path.join(__dirname,'../dist/',f+'.js'),'utf8'));
run(`
layoutWorld();
function advance(n,keys){for(let i=0;i<round(n/STEP);i++)tick(STEP,{steer:0,...keys})}
newEvent(0);advance(2.8,{gas:true});let vTest=player;
assert(vTest.u>17);console.log('Acceleration 2.8s',vTest.speed*3.6);
advance(3.8,{brake:true});console.log('After braking & reversing',player.u);assert(player.u<-6);
newEvent(0);advance(2.6,{gas:true});advance(1.5,{gas:true,steer:1,hand:true});
console.log('Drift',player.drift,'score',race.drift,'off road',player.ground,'heading',player.a);
assert(race.drift>8);assert(player.ground!==0||race.drift>40);assert(abs(player.a)>1.0);
newEvent(0,3);advance(2.4,{gas:true});advance(2.82,{gas:true,steer:1});console.log('U-turn',player.a,player.x,player.z);assert(cos(player.a)<-.6);
newEvent(0);advance(1.2,{gas:true,boost:true});assert(player.nitro<player.spec.nitro);resetCar();assert(player.speed===0);
weatherState.season=0;weatherState.sTo=0;changeSeason();advance(4,{});assert.equal(weights()[1],1);advance(8,{});assert.equal(weights()[1],1);
const t=weatherState.hour;changeTime();advance(5,{});assert.notEqual(weatherState.hour,t);console.log('Season and time ok');
for(let i=0;i<3;i++) {
 const before=spawn(zones[3].p,i);const tuned=spawn(zones[3].p,i,{...standard(i),engine:3});
 for(let j=0;j<240;j++){drive(before,{gas:true,steer:0},STEP);drive(tuned,{gas:true,steer:0},STEP)}
 assert(tuned.speed>before.speed);assert(before.spec.limit<tuned.spec.limit);
}
console.log('All three vehicle tunes accelerate faster');
for(let k=1;k<=4;k++){
 newEvent(k);advance(3.2,{});assert.equal(stage,'drive');
 if(k===1||k===2){
  for(let i=0;i<race.targets.length;i++){
    const p=race.targets[i];
    const r=spawn({x:p.x-.08*sin(p.a),z:p.z+.08*cos(p.a),a:p.a});
    r.vx=sin(r.a)*21;r.vz=-cos(r.a)*21;player=r;
    tick(STEP,{steer:0,gas:true});
    assert.equal(race.cp,i+1)
  }
 }else if(k===3){
   advance(90,{gas:true,steer:1,hand:true})
 }else {
   player.x+=306;advance(7,{});
 }
 assert.equal(stage,'result');console.log('Event',k,record.why,record.pay,race.t);
}
assert.equal(JSON.parse(localStorage.getItem('sakura-garage-v3')).credits,profile.credits);
newEvent(4);advance(14,{});console.log('Stationary pursuit',stage,record.why,race.gap);
for(let ind=0;ind<5;ind++){
 newEvent(ind);let input=rng(ind+4);
 for(let n=0;n<600;n++){
  advance(.3,{steer:input()*2-1,gas:input()>.08,hand:input()>.72,brake:input()>.94,boost:input()>.72});
  assert([player.x,player.z,player.vx,player.vz,player.y,player.a].every(Number.isFinite));
  assert(player.speed<114)
 }
}
console.log('Simulation and save tests passed');
`);
