const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const store=new Map();let blocked=false;
const env=vm.createContext({console,assert,performance,localStorage:{getItem(k){return store.get(k)||null},setItem(k,v){if(blocked)throw Error('storage disabled');store.set(k,v)}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
 const route=yukiRally;let depth=1,clearance=Infinity;
 for(let i=0;i<route.points.length;i++){
   const p=route.points[i];depth=min(depth,snowAreaWeight(p.x,p.z));
   if(p.s>40&&p.s<route.length-40)assert(nearest(p.x,p.z,route.id,true).d>14);
   for(let j=0;j<i;j++)if(p.s-route.points[j].s>65)clearance=min(clearance,dist2(p,route.points[j]))
 }
 assert(route.length>2000&&clearance>25&&depth>.55);
 for(let z=-1100;z<-570;z+=1)assert(abs(snowAreaWeight(-395,z+1)-snowAreaWeight(-395,z))<.022);
 assert(snowAreaWeight(-395,-868)>.99&&snowAreaWeight(-395,-580)===0);
 assert(snowAreaWeight(-395,-655)>.02&&snowAreaWeight(-395,-655)<.35);
 console.log('PASS extended rally, distinct lanes, gradual snow transition and minimum track snow weight',depth.toFixed(2),'clearance',clearance.toFixed(1));
 const base={rain:0,fog:.045,cloud:.16,storm:0};
 const looks=Array.from({length:4},(_,i)=>atmosphereLook(18.1,{...base,sunsetStyle:i}));
 assert(new Set(looks.map(l=>l.mist.map(v=>v.toFixed(3)).join(','))).size===4);
 assert(looks.every(l=>l.sunsetTint[3]>.8));
 assert.deepEqual(atmosphereLook(12,{...base,sunsetStyle:0}).sky,atmosphereLook(12,{...base,sunsetStyle:3}).sky);
 const shower={...base,rain:.36,fog:.12,cloud:.39};
 assert(atmosphereLook(16.8,shower).mood[2]>.7);
 assert(atmosphereLook(23,shower).mood[2]===0&&atmosphereLook(16.8,{...shower,rain:1,storm:1}).mood[2]===0);
 console.log('PASS four distinct sunset palettes and weather-gated rainbow');
 Object.assign(weatherState,{hour:22,rain:0,cloud:.16,fog:.045,storm:0,snow:0});
 festivalWait=.01;player=spawn(pass.at(0));tickFestival(.02);
 assert(festivalShow&&festivalShow.bursts.length===10);
 const show=festivalShow;show.age=2.25;
 let sparks=0;const emit=(p,c,r,power)=>{assert(p.every(Number.isFinite)&&Number.isFinite(r+power)&&power>=0);sparks++};
 festivalSparks(show,0,emit);assert(sparks>20&&sparks<200);
 const full=sparks;sparks=0;festivalSparks(show,3,emit);assert(sparks<full&&sparks>8);
 const age=show.age;festivalSparks(show,3,emit);assert(show.age===age);
 weatherState.rain=.8;tickFestival(.02);assert.equal(festivalShow,null);
 weatherState.rain=0;festivalWait=0;tickFestival(.01);assert(festivalShow);
 festivalShow.age=20.99;tickFestival(.03);assert.equal(festivalShow,null);assert(festivalWait>=55&&festivalWait<=125);
 console.log('PASS rare clear-night festival, bounded particles, frozen photo-state and weather suppression');
 const first=storeWorldReport(makeReportDraft(player),'First','Sound',30).report,second=storeWorldReport(makeReportDraft(player),'Second','Sonstiges',30).report;
 race={index:0,wanted:0};
 const credits=profile.credits;
 assert(setNavigationTarget({id:'report:'+first.id,name:'Report',p:first}));
 assert(setNavigationTarget({id:'regular',name:'Normal',p:{x:20,z:30}},true));
 assert(clearAllWorldReports());assert.equal(readWorldReports().length,0);
 assert.equal(navigationStops().length,1);assert.equal(navigationStops()[0].id,'regular');assert.equal(profile.credits,credits);
 storeWorldReport(makeReportDraft(player),'Keep on failure','Sound',20);
}`);
blocked=true;run('assert(!clearAllWorldReports());assert(worldReports.length===1&&readWorldReports().length===1)');
console.log('PASS bulk report persistence, targeted navigation cleanup and rollback on storage failure');
