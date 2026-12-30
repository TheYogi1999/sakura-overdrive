// Garage panel of v125: groups, colours, wraps, high resolution paint, hall.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
const load=save=>{const env=vm.createContext({console,assert,localStorage:{getItem(){return save?JSON.stringify(save):null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(read(f),env);return env};
const env=load(),menus=read('menus'),shader=read('graphics');
vm.runInContext("const $=()=>({}),icon=()=>'';const paintKeys=['paint','paint2','paint3'];let shopTab='paint',shopModel=0,build=standard(0);"+menus.slice(menus.indexOf('const tuning='),menus.indexOf('function partPrice('))+';'+read('garage-menu').replace("'use strict';",'')+read('paint-studio').replace("'use strict';",''),env);
vm.runInContext(`{
// Every setup key can be reached exactly once and exists.
const items=garageGroups.flatMap(g=>g.items),keys=items.filter(k=>!'@#'.includes(k[0]));
for(const k of keys)assert(tuning[k]||tuneRanges[k],k);
assert.equal(new Set(keys).size,keys.length,'no entry twice');
for(const k of Object.keys(tuning))assert(keys.includes(k),'missing part '+k);
for(const k of Object.keys(tuneRanges))if(!['wheelSize','wheelWidth','wheelOffset','wheelCamber'].includes(k))assert(keys.includes(k),'missing size '+k);
for(const k of items)if(k[0]==='#')assert.equal(typeof garageBlocks[k],'function');
// A size control sits in the group of the part it belongs to.
for(const g of garageGroups)for(const k of g.items)if(tuneRanges[k]?.part)assert(g.items.includes(tuneRanges[k].part),k);
const perf=new Set(garageSections.find(s=>s.id==='perf').groups.flatMap(g=>g.items)),look=garageSections.filter(s=>s.look).flatMap(s=>s.groups.flatMap(g=>g.items));
for(const k of look)assert(!perf.has(k));assert(perf.has('engine')&&perf.has('tyre'));
for(const k of Object.keys(tuning))if(tuning[k].colors&&!colorFields[k])assert.fail('colour without own colour '+k);
const t={...standard(3),neon:1};for(const [k,own] of Object.entries(colorFields)){assert(own in t,own);assert(validHex(colorOf(k,{...t,[own]:'#12ab34'})));assert.equal(colorOf(k,{...t,[own]:'#12ab34'}),'#12ab34',k)}
assert(!('stickers' in t));
// Paint raster: only the touched surface is redrawn, erasing and undo restore.
assert.deepEqual([paintBrushMask(10,0,0)>1,paintBrushMask(7,1.2,0)<0,paintBrushMask(8,0,0)<0],[true,true,true]);
const hall=buildGarageHall;let n=0;gpu={upload(m){n+=m.indices.length/3;for(let i=0;i<m.data.length;i++)assert(Number.isFinite(m.data[i]));for(let i=9;i<m.data.length;i+=12)assert(m.data[i]<128);return m},remove(){}};
const room=hall();for(const k of ['floor','casters','ceiling','beams'])assert(room[k]?.indices.length>0,k);assert(n<90000,'hall triangles '+n);
console.log('PASS '+garageGroups.length+' groups, own colour for '+Object.keys(colorFields).length+' parts, hall '+n+' triangles');
}`,env);
for(let i=13;i<=23;i++)assert(shader.includes('uLivery<'+i+'.5'),'wrap '+i);
assert.equal(eval(menus.match(/ livery:\{name:'Folierung',labels:(\[[^\]]+\])/)[1]).length,25);
assert(!/uSticker|uDecal|stickerLayer/.test(shader+read('vehicles')));assert(shader.includes('float airShadow('));
assert(html.indexOf('garage-menu.js')<html.indexOf('"menus.js')&&html.indexOf('paint-studio.js')<html.indexOf('"menus.js'));
// Saves of v124: stickers vanish, a stored free rim colour survives, unused ones are cleared.
const cars=vm.runInContext('models.map((_,i)=>standard(i))',load());for(const c of cars)for(const k of ['customRimLip','customTyreWall','customTyreText','customBrakeFront','customBrakeRear','wrapScale'])delete c[k];
cars[0]={...cars[0],rimColor:17,customRimColor:'#123456',stickers:[{kind:1}],freePaint:[{zone:0,color:'#ff0000',size:6,points:[[10,20]]}]};cars[1]={...cars[1],rimColor:3,customRimColor:'#abcdef'};
vm.runInContext(`{const [a,b]=profile.cars;assert.equal(rimColorHex(a),'#123456');assert.equal(rimColorHex(b),rimColors[2].color);assert.equal(b.customRimColor,'');assert(!('stickers' in a));assert.equal(a.freePaint.length,1);assert.equal(a.freePaint[0].alpha,100);assert.equal(tuneValue(a,'wrapScale'),100)}`,load({credits:5,active:0,roster:2,plainCars:true,owned:cars.map((_,i)=>i===0),cars}));
console.log('PASS wraps, saves without stickers, rim colour migration');
