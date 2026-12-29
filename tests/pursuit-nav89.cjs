// Gameplay balance and shared cartographic themes/glyphs.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const storage={};const env=vm.createContext({console,assert,localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
 layoutWorld();profile.traffic=false;newEvent(0);stage='drive';player.a=0;profile.cinematic=false;
 const approx=(a,b)=>assert(abs(a-b)<1e-8,a+' != '+b);
 elapsedSim+=1;registerPlayerImpact(30,0,1);
 approx(player.damage,25*.012*.72);approx(player.frontDamage,25*.024*.85);
 const initial=engineCondition(player);assert(initial>.57);
 registerPlayerImpact(30,0,1);approx(player.damage,25*.012*.72);
 const npc=spawn(player);npc.a=0;applyDirectionalDamage(npc,30,0,1);approx(npc.frontDamage,25*.024);approx(damageWearRate(npc),1);
 for(let i=0;i<12;i++){elapsedSim+=1;registerPlayerImpact(30,0,1)}
 approx(player.damage,.84);approx(player.frontDamage,1);approx(engineCondition(player),0);
 serviceVehicle(player,'repair');approx(engineCondition(player),1);
 const total=(level,ground)=>[-1,1].reduce((n,side)=>n+policeClasses[roadblockClass(level,ground,side)].hp,0);
 for(let l=4;l<=6;l++)assert(total(l,false)>total(l-1,false));
 for(let l=5;l<=6;l++)assert(total(l,true)>total(l-1,true));
 assert.equal(roadblockClass(3,0,-1),2);assert.equal(roadblockClass(4,0,1),3);
 // v114: one armoured truck per side road, the second one does not fit next to it.
 assert.equal(roadblockClass(6,0,-1),5);assert.equal(roadblockClass(6,0,1),7);
 assert(makeCop(player,roadblockClass(6,1,1)).offroadPolice);
 const oldHidden=policeSpawnHidden;policeSpawnHidden=()=>true;
 for(let level=3;level<=6;level++){
   race.wanted=level;race.roadblocks=[];race.blockClock=25;opponents=[];
   player=spawn(boulevard.at(145));markSeen(race,player);roadblockTick(1);
   assert.equal(race.roadblocks.length,1);
   assert.deepEqual(race.roadblocks[0].members.map(o=>o.copClass),[-1,1].map(side=>roadblockClass(level,0,side)));
 }
 policeSpawnHidden=oldHidden;
 assert.equal(navigationTheme('auto',0),'night');assert.equal(navigationTheme('auto',6.3),'day');
 assert.equal(navigationTheme('auto',12),'day');assert.equal(navigationTheme('auto',20),'night');
 assert.equal(navigationTheme('day',0),'day');assert.equal(navigationTheme('night',12),'night');
 assert.equal(blankProfile().mapTheme,'auto');
 for(const theme of ['day','night']){
  const p=mapPalettes[theme],legend=navigationLegendMarkup(theme);
  for(const [type,accent] of navLegendEntries){assert(p[accent]);if(navGlyphs[type])assert(legend.includes(navIconStyle(type,accent).color))}
  for(const layers of Object.values(navGlyphs))for(const [mode,path,width,t] of layers){assert('FSCB'.includes(mode));assert(/^M[-\\d. A-Za-z]+$/.test(path)&&!/NaN|undefined/.test(path));if(mode==='S'||mode==='B')assert(width>0);if(t)assert(t.every(Number.isFinite))}
  assert(legend.includes('Straßensperre')&&legend.includes('Reparaturgarage'));
 }
 console.log('PASS slower player-only damage with saturation and repairs, stronger tiered roadblocks, manual/auto map palettes and shared glyph legend');
`);
