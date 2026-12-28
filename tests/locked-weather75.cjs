const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const localData={},localStorage={getItem:k=>localData[k]??null,setItem:(k,v)=>localData[k]=v};
const scripts=['sim','race','replay','graphics','landscape','vehicles','camera'];
const boot=()=>{const env=vm.createContext({console,assert,performance,localStorage,resetFx(){},releaseKeys(){},showResults(){}});for(const f of scripts)vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);return env};
const env=boot(); vm.runInContext(`
layoutWorld();newEvent(0);
const stateKeys=['rain','fog','storm','cloud','wind','snow','extreme'];
// Exercise every explicit weather preset with every fixed season for
// twelve minutes, well beyond both old automatic timers. Deliberately
// seed stale transition state before each selection.
for(let season=1;season<=4;season++)for(let mode=1;mode<weatherNames.length;mode++){
  weatherState.season=2.7;weatherState.sTo=7;weatherState.age=999;
  weatherState.front=3;weatherState.frontAge=999;weatherState.rareWeather=10;
  setWorld('season',season);setWorld('weather',mode);
  for(let i=0;i<720;i++){
    tickWeather(1);
    assert.equal(weatherState.season,season-1);
    assert.equal(weatherState.sTo,season-1);
    assert.equal(weatherState.age,0);
    assert.equal(weatherState.frontAge,0);
    assert.equal(worldSelection('season'),season);
    assert.equal(worldSelection('weather'),mode);
    const status=currentWorldStatus();
    assert.equal(status.season,themes[season-1]);
    assert.equal(status.weather,weatherNames[mode]);
    for(let j=0;j<stateKeys.length;j++)assert.equal(weatherState[stateKeys[j]],atmospherePresets[mode][j]);
    assert.equal(weatherState.snowCover,atmospherePresets[mode][5]*.96);
    assert.equal(weights(weatherState.season)[season-1],1);
  }
}
console.log('PASS 44 fixed combinations, 12 simulated minutes each; no weather, calendar or HUD drift');
setWorld('season',4);setWorld('weather',1);
assert.equal(weatherState.snow,0);assert.equal(winterWeight(),1);
setWorld('season',2);setWorld('weather',8);
assert.equal(weights(weatherState.season)[1],1);assert(winterWeight()>.6);
setWorld('weather',1);assert.equal(weatherState.snowCover,0);assert.equal(winterWeight(),0);
console.log('PASS winter clear skies keep ground snow; snowy summer retains summer calendar; clear preset removes old snowfall');
setWorld('season',2);setWorld('weather',0);
weatherState.frontAge=79;tickWeather(.1);assert.equal(weatherState.front,1);assert.equal(weatherState.season,1);
setWorld('weather',3);setWorld('season',0);
weatherState.age=69;tickWeather(.1);assert(weatherState.season>1&&weatherState.season<2);assert.equal(weatherState.rain,.65);
for(let i=0;i<120;i++)tickWeather(.1);assert.equal(weatherState.season,2);
console.log('PASS fixed season + dynamic weather; automatic smooth season + fixed rain');
setWorld('season',3);setWorld('weather',11);setWorld('time',3);
for(let i=0;i<30;i++)tickWeather(1);
newEvent(4);assert.equal(weatherState.hour,12);
newEvent(3);assert.equal(weatherState.hour,12);
newEvent(0);tickWeather(1);assert.equal(weatherState.hour,12);assert.equal(currentWorldStatus().season,'Herbst');assert.equal(currentWorldStatus().weather,'Bodennebel');
saveGame();
console.log('PASS fixed weather, time and season survive event transitions');
`,env);
const reloaded=boot();
vm.runInContext(`assert.equal(profile.weather,11);assert.equal(profile.autoSeason,false);assert.equal(weatherState.season,2);assert.equal(weatherState.fog,.67);assert.equal(weatherState.hour,12);
assert.equal(currentWorldStatus().weather,'Bodennebel');assert.equal(currentWorldStatus().season,'Herbst');
for(let i=0;i<300;i++)tickWeather(1);assert.equal(weatherState.season,2);assert.equal(weatherState.fog,.67);
console.log('PASS saved lock restored immediately after reload, without transient clear or wrong season');`,reloaded);
