const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,resetFx(){},releaseKeys(){},showResults(){},localStorage:{getItem(){return null},setItem(){}}});
const run=s=>vm.runInContext(s,env);for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0,3);
weatherState.season=0;weatherState.sTo=0;
let v=spawn(zones[3].p);const onRoad=(dist,brake=false)=>{
 v.x+=sin(v.a)*dist;v.z-=cos(v.a)*dist;v.speed=24;v.brakeForce=brake?.86:0;v.air=0;
 v.drift=0;v.slip=0;v.handbrake=false;sampleTracks(v);
};
for(let i=0;i<10;i++)onRoad(.4);
assert(!skids.some(m=>m.mat===26),'Rubber must not appear merely from acceleration');
for(let i=0;i<8;i++)onRoad(.4,true);
assert(skids.filter(m=>m.mat===26).length>=16,'Braking creates four tyre contacts');
console.log('Straight braking creates asphalt marks:',skids.filter(m=>m.mat===26).length);
let here=null;
for(let z=-600;z<600&&!here;z+=15)for(let x=-600;x<600&&!here;x+=15)if(surface(x,z)===2&&surface(x+4,z)===2&&surface(x-4,z)===2&&surface(x,z+8)===2&&surface(x,z-8)===2)here={x,z,a:0};
assert(here);
resetTracks();v=spawn(here);
for(let i=0;i<8;i++)onRoad(.4);
assert(skids.filter(m=>m.mat===27).length>=20);
assert(skids.every(m=>m.v1>m.v0&&[...m.a.flat(),...m.b.flat()].every(Number.isFinite)));
console.log('Grass tread marks:',skids.length);
resetTracks();v=spawn(here);weatherState.season=3;weatherState.sTo=3;
for(let i=0;i<8;i++)onRoad(.4);
assert(skids.filter(m=>m.mat===28).length>=20);
const prev=skids.length;v.air=2;sampleTracks(v);assert.equal(skids.length,prev);
console.log('Snow tracks and no marks in flight:',skids.length);
`);
