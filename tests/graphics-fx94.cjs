// Light shafts, ground mist and road spray: settings, bounds and conditions.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env,{filename:f});
vm.runInContext(`
for(const k of ['lightShafts','groundMist','roadSpray'])assert.equal(blankProfile()[k],1,k);
const mist=(hour,o={})=>groundMistLevel({hour,wind:.1,...o});
for(let h=0;h<24;h+=.25)assert(mist(h)>=0&&mist(h)<=1,'mist bounded at '+h);
assert(mist(6.2)>.8);assert(mist(13)<.01);assert(mist(21.5)>.5);assert(abs(mist(23.99)-mist(0))<.02,'no jump at midnight');assert(mist(4.49)-mist(4.51)<.05);
assert(mist(6.2,{rain:1})<.25);assert(mist(6.2,{wind:1})<mist(6.2)*.5);assert.equal(mist(6.2,{storm:1}),0);
assert(shaftFragment.includes('i<20')&&worldFragment.includes('uParams.y>.02&&uBudget<2.'));
layoutWorld();newEvent(0);
function spray(speed,wet,level=1){profile.roadSpray=level;player.sprayCarry=0;player.speed=speed;player.ground=0;player.air=0;weatherState.wet=wet;weatherState.rain=0;debris=[];for(let i=0;i<30;i++)emitRoadSpray(player,1/60);return debris}
assert.equal(spray(40,0).length,0,'dry road');assert.equal(spray(5,1).length,0,'slow');assert.equal(spray(40,1,0).length,0,'switched off');
const a=spray(20,1).length,b=spray(40,1),c=spray(40,1,2).length;console.log("spray particles in 0.5 s:",a,b.length,c);assert(a>3&&b.length>a&&c>b.length,"faster and stronger means more spray");assert(c<=30*12,"at most 12 per step");
assert(b.every(q=>q.p.every(Number.isFinite)&&Number.isFinite(q.ground)&&q.p[1]>=q.ground));
const sides=b.map(q=>sign((q.p[0]-player.x)*cos(player.a)+(q.p[2]-player.z)*sin(player.a)));assert(abs(sides.reduce((x,y)=>x+y,0))<=2,'both rear tyres');
`,env);
const menus=fs.readFileSync(path.join(__dirname,'../dist/menus.js'),'utf8');
for(const k of ['lightShafts','groundMist','roadSpray'])assert.equal(menus.split("'"+k+"'").length-1,2,k+' has a switch and a refresh entry');
console.log('PASS graphics effects: defaults, switches, bounded mist, midnight continuity, wet-road spray on both tyres');
