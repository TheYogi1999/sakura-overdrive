// Breaking a police roadblock starts one slow-motion shot per block.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{layoutWorld();profile.traffic=false;
const run=(road,speed,wood=true,enabled=true)=>{
 newEvent(0);profile.cinematic=enabled;opponents=[];race.wanted=4;player=spawn(road.at(road.length*.4));player.y=driveHeight(player.x,player.z);
 for(let i=0;i<9&&!race.roadblocks?.length;i++){race.lastSeen={x:player.x,z:player.z,a:player.a,at:elapsedSim};race.seen=true;race.blockClock=99;roadblockTick(STEP)}
 const block=race.roadblocks[0],u=wood?policeBarricades[policeBarricades.length>>1]:{...block.members[0],a:block.point.a};stage='drive';race.count=0;
 player=spawn({x:u.x-sin(u.a)*9,z:u.z+cos(u.a)*9,a:u.a});player.y=block.y;player.tune=profile.cars[0];player.speed=speed;player.vx=sin(u.a)*speed;player.vz=-cos(u.a)*speed;
 let shots=0,slow=1,seen=null,real=0,left=0;
 // Real frames at 60 Hz, simulation advanced by the returned time scale.
 for(let f=0;f<240;f++){const k=advanceCinematic(1/60);left+=k/60;while(left>=STEP){left-=STEP;tick(STEP,{gas:speed>5?1:0,brake:0,steer:0})}
   if(cinematic&&cinematic!==seen&&cinematic.kind==='block'){shots++;seen=cinematic}if(cinematic?.kind==='block'){slow=min(slow,k);real+=1/60}}
 return {shots,slow,real,block}
};
for(const road of [pass,ringway])for(const wood of [true,false]){
 const q=run(road,27,wood);assert.equal(q.shots,1,road.title+' '+wood+' '+q.shots);assert(q.slow<.25&&q.real>1.4&&q.real<1.9);if(wood)assert(q.block.breached,'still breaks through')
}
assert.equal(run(pass,4).shots,0,'no shot when creeping');assert.equal(run(pass,27,true,false).shots,0,'respects the setting');
// Ready again for the next block even while the crash cooldown is running.
profile.cinematic=true;resetCinematic();cinematicCooldown=5;assert(!startCinematic('crash',player,20));assert(startCinematic('block',player,20));assert(!startCinematic('police',player,20));
console.log('PASS slow motion on barricades and roadblock cars, once per block, optional');
}`,env);
