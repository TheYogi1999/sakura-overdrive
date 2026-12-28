const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem:()=>null,setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0);
const reports=[[-707.3207581655466,-410.1096601465888],[753.3447206113682,-127.97382398372847]];
for(const [x,z] of reports){
 const j=junctionPad(x,z);assert(j&&j.mixed,'mixed surface at exact report');assert.equal(snowBaseDepthAt(x,z),0);
 const m=new Mesh();buildJunctionPad(m,j);const channels=[];
 for(let i=0;i<m.data.length;i+=12){assert.equal(m.data[i+9],101);assert(m.data[i+6]===1);channels.push(m.data[i+7])}
 assert(min(...channels)<.02&&max(...channels)>.9,'genuine asphalt and gravel both retained');
 console.log('PASS reported mixed surface',x,z,'with categorical materials and full blend range');
}
assert(!worldFragment.includes('mix(vec2(0.,0.),vec2(1.,0.),gravel)'));
const weather={cloud:.13,rain:0,snow:0,fog:.03};
let events=0,active=0,prior=false,sample;
for(let t=0;t<320;t+=.05){
 const m=meteorSkyState(t,1,weather);assert(m.every(Number.isFinite));
 const on=m[2]>=0;if(on){active++;sample=t}if(on&&!prior)events++;prior=on
}
assert.equal(events,5);assert(active<220&&active>80);
assert.deepEqual(meteorSkyState(sample,1,weather),meteorSkyState(sample,1,weather));
assert.equal(meteorSkyState(sample,0,weather)[2],-1);
assert.equal(meteorSkyState(sample,1,{...weather,cloud:.90})[2],-1);
assert.equal(meteorSkyState(sample,1,weather,true)[2],-1);
console.log('PASS rare, deterministic meteor schedule, daylight/cloud suppression, fixed photo frame');
const hero={x:0,z:0,y:0},v={x:0,z:-16,y:0};
const src={direction:[0,-.1,-1],lights:[{head:[-.7,.7,-2]},{head:[.7,.7,-2]}]};
height=()=>0;let occluded=false;sightBlocked=()=>occluded;
assert.equal(vehicleHeadlightVisibility(v,hero,src,true,0),1);
occluded=true;const eased=vehicleHeadlightVisibility(v,hero,src,true,.11);assert(eased>0&&eased<1);
for(let t=.12;t<.9;t+=.01)vehicleHeadlightVisibility(v,hero,src,true,t);
assert(vehicleHeadlightVisibility(v,hero,src,true,1)<.01);
occluded=false;assert(vehicleHeadlightVisibility(v,hero,src,true,1.11)>0);
assert.equal(vehicleHeadlightVisibility(v,hero,src,false,1.11),1);
assert.equal(vehicleHeadlightVisibility(hero,hero,src,true,1.11),0);
console.log('PASS illuminated vehicle receivers transition without self-shadow depth sampling; walls still occlude');
profile.quality=2;weatherState.season=2;weatherState.sTo=2;weatherState.snowCover=0;
player=spawn({x:0,z:0,a:0});player.speed=0;player.air=0;
advanceGroundLitter(.033);
const leaf={x:0,z:-5,y:.025,size:.1,a:0,col:[.6,.2,.1],kind:2,rest:1,fall:1,phase:0,spin:2,settle:9999,tilt:0};
litterCells.clear();litterCells.set(litterKey(leaf.x,leaf.z),[leaf]);player.speed=24;player.vx=0;player.vz=-24;
advanceGroundLitter(.02);
assert(loftedLitter.includes(leaf),'leaf ahead of bumper lifts before wheel contact');assert(leaf.vy>1.1&&leaf.y>.08);
player.speed=0;player.vz=0;for(let k=0;k<190;k++)advanceGroundLitter(.033);
assert.equal(loftedLitter.length,0);
console.log('PASS early predictive airflow, immediate rise and bounded settling');
`);
