const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
 layoutWorld();profile.traffic=false;newEvent(0);stage='drive';
 player.a=0;player.damage=0;
 const points=[[0,.7,-2.2],[0,.7,2.2],[-1.01,.65,0],[1.01,.65,0]];
 const normals=[[0,1],[0,-1],[1,0],[-1,0]];
 for(const [i,[nx,nz]] of normals.entries()){
   serviceVehicle(player,'repair');elapsedSim+=1;registerPlayerImpact(30,nx,nz);
   const zones=damageZones(player);assert(zones[i]>.5);
   for(let j=0;j<4;j++){
     const p=deformVehiclePoint(points[j],player.damage,zones);
     if(j===i)assert(hypot(...p.map((x,k)=>x-points[j][k]))>.07);
     else {assert.equal(zones[j],0);assert.deepEqual(p,points[j]);}
   }
 }
 serviceVehicle(player,'repair');
 for(const [nx,nz] of normals){elapsedSim+=1;registerPlayerImpact(40,nx,nz)}
 assert(damageZones(player).every(x=>x>.7));
 gpu={upload(m){return m},remove(){}};player.tune=standard(player.id);const a=buildCar(player.id,player.tune);player.body=a;
 const damaged=vehicleLightAnchors(player,a);
 serviceVehicle(player,'repair');
 assert(damageZones(player).every(x=>x===0));
 const clean=vehicleLightAnchors(player,a);assert(damaged.lights.every((l,i)=>l.strength<clean.lights[i].strength&&l.backStrength<clean.lights[i].backStrength));
 assert(worldVertex.includes('uDamageZones'));assert(worldFragment.includes('Close-range material microstructure'));
 assert(aaFragment.includes('Heat refraction'));assert(aaFragment.includes('uHeatSource'));assert(aaFragment.includes('smoothstep(.48,1.34'));
 assert.equal(blankProfile().heatHaze,1);
 console.log('PASS independent front/rear/left/right deformation, accumulated crashes, repair, lamp response, material and post shader interfaces');
}`);
