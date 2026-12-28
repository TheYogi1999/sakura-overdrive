// Relief snow tracks: across direction in vertex colours, valid geometry, powder spray.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env,{filename:f});
vm.runInContext(`
layoutWorld();newEvent(0);
for(const heading of [0,.7,2.4,-1.9]){
 const edge=d=>[-1,1].map(k=>[cos(heading)*k*.23+sin(heading)*d,1,sin(heading)*k*.23-cos(heading)*d]);
 const m=trackMesh([{a:edge(0),b:edge(.4),color:'8093ac',mat:28,v0:0,v1:.4}]);
 assert.equal(m.data.length,48);assert.equal(m.indices.length,6);assert(m.data.every(Number.isFinite)&&m.indices.every(i=>i<4));
 for(let i=0;i<48;i+=12){assert.equal(m.data[i+9],28);assert(abs(m.data[i+6]*2-1-cos(heading))<1e-6&&abs(m.data[i+7]*2-1-sin(heading))<1e-6,'across direction')}
}
assert.equal(trackMesh([{a:[[0,0,0],[1,0,0]],b:[[0,0,1],[1,0,1]],color:'15151b',mat:26,v0:0,v1:1}]).data[9],26,'tarmac marks unchanged');
Object.assign(player,{speed:30,ground:0,air:0,sprayCarry:0});weatherState.wet=weatherState.rain=0;debris=[];
for(let i=0;i<30;i++)emitRoadSpray(player,1/60,1);assert(debris.length>10&&debris.every(q=>q.c==='f4f8fc'),'powder behind the tyres');
debris=[];player.sprayCarry=0;for(let i=0;i<30;i++)emitRoadSpray(player,1/60,.2);assert.equal(debris.length,0,'no spray on a dry cold road');
for(const s of ['floorMask','snowFill','roadWhite=white','uState.w*mix(.15,.62'])assert((worldFragment+worldVertex).includes(s),s);
`,env);
console.log('PASS snow track geometry and direction, unchanged tarmac marks, powder spray, winter shader terms');
