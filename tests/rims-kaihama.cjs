const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const env=vm.createContext({console,assert,hash:x=>crypto.createHash('sha256').update(Buffer.from(new Float32Array(x).buffer)).digest('hex'),localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
const finite=m=>{assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12))};
gpu={upload(m){return m}};let variants=new Set(),finishes=new Set();
for(let i=0;i<rimStyles.length;i++)for(let j=0;j<rimFinishes.length;j++){
 const a=wheelGeometry(i,1,{tyreScale:1,wheelScale:1},j);finite(a);
 if(j===0)variants.add(hash(a.data));if(i===1)finishes.add(hash(a.data));
}
assert.equal(variants.size,20);assert.equal(finishes.size,rimFinishes.length-1); // polished metal equals the design surface of a rim that is metal already
console.log('PASS 20 distinct rim meshes and all distinct finishes');
layoutWorld();
const meet=landmarks.find(l=>l.id==='meet');assert(meet);
let live=new Set();
gpu={upload(m){if(!m.indices.length)return null;finite(m);const o={n:m.indices.length};live.add(o);return o},remove(o){if(o)assert(live.delete(o))},draw(){},gl:{deleteBuffer(){}}};
profile.quality=3;
for(let i=0;i<24;i++){
 const p=i%3===0?meet:coastRoad.at(coastRoad.length*(i%7)/7);
 const t=i*TAU/24;const cam={eye:[p.x+sin(t)*12,14,p.z+cos(t)*12],target:[p.x,1,p.z]};
 wall=i*.1;renderBudget=i%4;
 chooseTiles(cam,p,true);
 const before=live.size;drawReflectionWorld(p,[cos(t),0,sin(t)]);assert.equal(live.size,before);
 assert([...worldTiles.values()].filter(t=>t.built).length<=78);
 assert([...worldTiles.values()].filter(t=>t.nearBuilt).length<=22);
 const key=floor(p.x/TILE)+floor(p.z/TILE)*100;
 assert(worldTiles.get(key)?.built,'immediate tile must remain resident');
}
for(const t of worldTiles.values())releaseTile(t);assert.equal(live.size,0);
console.log('PASS Kaihama meet, coastal traversal, camera turns, LOD budgets, no reflection allocations, clean release');
`);
