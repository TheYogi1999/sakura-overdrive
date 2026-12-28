const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},document:{}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','graphics'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
 const luma=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
 const clear={rain:0,cloud:.16,fog:.045,storm:0};
 const night=atmosphereLook(0,clear),morning=atmosphereLook(6.3,clear),noon=atmosphereLook(12,clear),gold=atmosphereLook(16.8,clear),sunset=atmosphereLook(18.2,clear),blue=atmosphereLook(19.25,clear);
 assert(luma(night.fill)<.07&&luma(night.key)<.07,'night remains dark');
 assert(luma(noon.fill)>.40&&luma(noon.key)>.85,'bright midday');
 assert(gold.key[0]>gold.key[2]*1.5&&gold.mood[0]>.75);
 assert(morning.mist[0]>morning.mist[2]&&sunset.mist[0]>sunset.mist[2]);
 assert(blue.sky[2]>blue.sky[0]*1.7&&luma(blue.sky)>luma(night.sky)*2);
 const storm=atmosphereLook(12,{rain:1,fog:.82,cloud:1,storm:1,extreme:1});
 assert(luma(storm.key)<luma(noon.key)*.5&&luma(storm.fill)>.32,'storm retains diffuse light but weak sun');
 const sunshower=atmosphereLook(16.8,{rain:.36,cloud:.39,fog:.12});
 assert(sunshower.mood[2]>.2&&night.mood[2]===0&&storm.mood[2]===0);
 assert(atmosphereLook(16.8,{rain:.36,cloud:.39,fog:.12,snow:1}).mood[2]===0);
 for(let i=0;i<atmospherePresets.length;i++){
  const preset=atmospherePresets[i]||atmospherePresets[1],weather={rain:preset[0],fog:preset[1],storm:preset[2],cloud:preset[3],wind:preset[4],snow:preset[5],extreme:preset[6]};
  for(let season=0;season<4;season++){
   let w=Array.from({length:4},(_,j)=>j===season?1:0),previous=atmosphereLook(0,weather,w);
   for(let m=1;m<=1440;m++){
    const next=atmosphereLook(m/60,weather,w);
    for(const k of ['sky','mist','fill','key','mood']){
     assert(next[k].every(v=>Number.isFinite(v)&&v>=0&&v<=1.12));
     assert(next[k].every((v,j)=>abs(v-previous[k][j])<.045),'no discontinuity '+k+' '+m+' '+i);
    }
    previous=next;
   }
  }
 }
 assert.deepEqual(atmosphereLook(0,clear),atmosphereLook(24,clear));
 assert.deepEqual(atmosphereLook(0,storm,[1,0,0,0],true),atmosphereLook(19,clear,[1,0,0,0],true));
 assert.equal(timePresets[6][0],'Nacht');assert.equal(timePresets[7][0],'Blaue Stunde');assert(worldOptionIndices('time').indexOf(7)<worldOptionIndices('time').indexOf(6));
 assert(skyFragment.includes('uMood.z')&&worldFragment.includes('uFillLight'));
 console.log('PASS 24-hour atmospheric palettes across 12 weather modes and 4 seasons; night darkness, golden and blue hours, storm lighting, rainbow restrictions, seamless midnight and garage isolation');
}`);
