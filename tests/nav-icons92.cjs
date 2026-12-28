// Map icons: complete categories, distinct police states, tappable spread icons, sprite reuse.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
let canvases=0;
const context=()=>new Proxy({canvas:{width:380,height:380,dataset:{}}},{get:(o,k)=>k in o?o[k]:k==='createLinearGradient'?()=>({addColorStop(){}}):()=>undefined,set:(o,k,v)=>(o[k]=v,true)});
const env=vm.createContext({console,assert,context,Path2D:class{constructor(d){assert(!/NaN|undefined/.test(d))}},localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{createElement(){canvases++;return {getContext:context}},getElementById(){return {getContext:context}}}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env,{filename:f});
const menus=fs.readFileSync(path.join(__dirname,'../dist/menus.js'),'utf8'),start=menus.indexOf('function mapTargetAt(q){');
vm.runInContext(menus.slice(start,menus.indexOf('function planMapTarget',start)),env);
vm.runInContext(`
layoutWorld();newEvent(0);stage='drive';
for(const [type] of navLegendEntries)if(navGlyphs[type])assert(navIconKinds[type],type+' has a plate');
for(const [type,[plate]] of Object.entries(navIconKinds))assert(navPlates[plate],type);
assert.equal(new Set(['patrol','police','search'].map(a=>navIconStyle('police',a).color)).size,3,'police states differ by colour');
assert.equal(navIconStyle('repair','service').plate,navIconStyle('fuel','event').plate);
assert.notEqual(navIconStyle('repair','service').color,navIconStyle('paint','service').color);
globalThis.bigMapView={x:0,z:0,zoom:1};
renderMap(context(),true);const sprites=navSprites.size;assert(sprites>10);renderMap(context(),true);renderMap(context(),false);
globalThis.spriteCount=navSprites.size;assert(spriteCount-sprites<6,'sprites are reused');
renderMap(context(),true);let hits=0;const shops=[...paintShops,...washShops,...fuelStations,...repairShops];
for(const shop of shops){const at=navIconPlaces.get(navPlaceKey(shop.x,shop.z));assert(at&&Number.isFinite(at.x+at.z));const t=mapTargetAt(at);if(t.x===shop.x&&t.z===shop.z)hits++}
assert(hits>=shops.length*.9,'spread icons can be tapped where they are drawn: '+hits+'/'+shops.length);
drawPlayerMarker(context(),true);drawPlayerMarker(context(),false,1.5);
`,env);
console.log('PASS map icon categories, police state colours, sprite reuse, tap positions and player marker');
