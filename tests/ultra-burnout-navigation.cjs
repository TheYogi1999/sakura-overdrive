const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0,3);opponents=[];stage='drive';weatherState.season=0;weatherState.sTo=0;
const v=player;v.tune=standard(v.id);const origin=[v.x,v.z];
for(let i=0;i<360;i++){drive(v,{gas:1,brake:1,steer:0},1/120,0);elapsedSim+=1/120;sampleTracks(v);stepFx(1/120)}
assert(v.burnout>.8);assert(v.rpm>.89);assert(v.speed<.3);assert(hypot(v.x-origin[0],v.z-origin[1])<.6);assert(abs(angle(v.rearSpin-v.spin))>.1);
assert(skids.length>=2);assert(debris.length>20);
for(let i=0;i<180;i++)drive(v,{gas:1,brake:0,steer:0},1/120,0);
assert(v.burnout===0&&v.speed>6);
console.log('PASS simultaneous gas/brake, rear wheel slip, stationary rubber tracks, smoke, acceleration after release');
gpu={upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){}};
for(let id=0;id<models.length;id++){
 const seen=new Set();
 for(let k=0;k<8;k++){
   const t={...standard(id),kit:k%5,wing:k%7,exhaust:k,customNeon:'#11aeef',neon:1};
   const car=buildCar(id,t),ex=exhaustDimensions(id,t);
   assert.equal(neonHex(t),'#11aeef');assert.equal(neonHex({...t,neon:5}),null);assert(ex.z>car.tail);
   seen.add(car.body.indices.length)
 }
 assert(seen.size>=6);
}
console.log('PASS eight exhausts, seven wing variants, five kits on all seven cars; custom neon');
for(const poi of landmarks){
 const route=navigationPath(zones[0].p,poi.p);
 assert(route.length>2,'route connected: '+poi.id);
 assert(dist2(route[0],zones[0].p)<18);assert(dist2(route.at(-1),poi.p)<18);
 for(let i=1;i<route.length;i++)assert(dist2(route[i-1],route[i])<15);
}
console.log('PASS road graph navigation to every landmark');
weatherState.hour=0;profile.quality=3;renderBudget=0;updateHeadlightDust(.02);
assert(headlightDust.length===115);assert(headlightDust.every(q=>q.p.every(Number.isFinite)));renderBudget=3;updateHeadlightDust(.02);assert(headlightDust.length<70);
assert.equal(leafQty.length,4);assert(leafQty[3][0]>leafQty[2][0]);
console.log('PASS Ultra atmospheric particles and adaptive budget');
`);
