// Leaf translucency stays limited to foliage, daylight and normal quality.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,localStorage:{getItem(){return null},setItem(){}},document:{}});
for(const f of ['sim','race','graphics'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
const src=vm.runInContext('worldFragment',env),count=s=>src.split(s).length-1;
assert.equal(count('float leafThin=0.;'),1);
assert.equal(count('leafThin=(1.-stem)'),1,'tree, bush and flower cards');
assert.equal(count('leafThin=.75*(1.-rib*.55)'),1,'ferns and ground leaves');
assert(src.includes('if(leafThin>.01&&uStudio<.5&&uBudget<2.&&night<.95)'),'gated by material, garage, budget and night');
assert(src.indexOf('float leafThin=0.;')<src.indexOf('leafThin=(1.-stem)'));
console.log('PASS leaf translucency is foliage-only and disabled in garage, at night and in low budgets');
