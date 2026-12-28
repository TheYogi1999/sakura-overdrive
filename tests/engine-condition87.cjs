// Engine condition represents the existing drive() damage reserve.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}}});
const run=s=>vm.runInContext(s,env);
run(fs.readFileSync(path.join(__dirname,'../dist/sim.js'),'utf8'));
run(`
 assert.equal(engineCondition({damage:0,frontDamage:0}),1);
 assert.equal(engineCondition({damage:.84,frontDamage:1}),0);
 assert.equal(engineCondition({damage:10,frontDamage:10}),0);
 assert.equal(engineCondition({damage:-1,frontDamage:-1}),1);
 assert.equal(engineCondition({}),1);
 for(let i=0;i<100;i++){
  const g=i*.84/100,f=i/100;
  assert(engineCondition({damage:g,frontDamage:f})>engineCondition({damage:g+.0084,frontDamage:f+.01}));
  assert(engineCondition({damage:g,frontDamage:f})>=0);
 }
 assert(engineCondition({damage:.3,frontDamage:.5})<engineCondition({damage:.3,frontDamage:0}));
 const v=spawn({x:0,z:0,a:0},0,standard(0));
 v.damage=.4;applyDirectionalDamage(v,30,0,1);
 assert(v.frontDamage>0);assert(engineCondition(v)<.76);
 serviceVehicle(v,'wash');assert(engineCondition(v)<.76);
 serviceVehicle(v,'repair');assert.equal(engineCondition(v),1);
 console.log('PASS engine reserve, damage progression, front impact, wash and repair');
`);
