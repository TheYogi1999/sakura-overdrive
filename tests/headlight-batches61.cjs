const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','graphics','landscape'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
assert.equal(profile.headlightTerrainShadows,false);
const original=[...worldTiles];worldTiles.clear();
const tile={d:12,heroDist:12,grassChunks:[{x:0,z:-20,flora:{type:'grass'},meadow:{type:'meadow'}}],x:0,z:-20,built:true,nearBuilt:true,ground:{type:'ground'},geom:{type:'props'},shrubs:{type:'shrubs'},breakables:[],trees:Array.from({length:TREE_KINDS},()=>({data:[]}))};
worldTiles.set(1,tile);
let tag=0,draws=[];
gpu={loc:{uHeadGroundBatch:'batch'},gl:{uniform1f(k,v){assert.equal(k,'batch');tag=v}},draw(m){if(m)draws.push([m.type,tag])}};
drawHeadlightTerrain([0,1,0],[0,0,-1]);
assert.deepEqual(draws,[['ground',1],['props',0]]);assert.equal(tag,0);
profile.headlightTerrainShadows=true;draws=[];drawHeadlightTerrain([0,1,0],[0,0,-1]);
assert.deepEqual(draws,[['ground',1],['props',0]]);assert.equal(tag,0);
let failed=false;gpu.draw=()=>{throw Error('test draw failure')};try{drawHeadlightTerrain([0,1,0],[0,0,-1])}catch{failed=true}
assert(failed&&tag===0);
// Neither the static nor distant sun pass submits ground cover, whereas
// the visible pass contains plants and all tree instances.
gpu.draw=(model,_,g)=>{if(model)draws.push(model.type)};
tile.trees[0]={data:[0,0,-20,1]};crowns[0]=pineMids[0]=crownsLow[0]={type:'tree'};
draws=[];drawHeadlightTerrain([0,1,0],[0,0,-1]);assert(!draws.includes('tree'));
shadowTiles.length=0;shadowTiles.push(tile);tilesOnScreen.length=0;tilesOnScreen.push(tile);
gpu.cam={eye:[0,1,0],target:[0,0,-20]};gpu.vp=null;
for(const pass of ['static','far',true]){
 draws=[];drawTerrain(pass);assert.deepEqual(draws,['props','tree']);
}
draws=[];drawTerrain(false);for(const type of ['ground','shrubs','grass','meadow','props','tree'])assert(draws.includes(type),type);
console.log('PASS day/night caster policy and visible vegetation, including tree shadows');
console.log('PASS headlight terrain mode and scoped caster tagging, even if a draw fails');
`);
