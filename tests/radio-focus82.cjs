const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
const env=vm.createContext({assert,console,localStorage:{getItem(){return null},setItem(){}},document:{hidden:false,getElementById(){return null}},performance:{now:()=>0}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','radio-catalog','radio-natural','police-radio'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
 stage='drive';profile.sound=true;player=spawn(pass.at(100));Object.assign(player,{speed:32,u:32,vx:0,vz:-32});race={t:0,wanted:5,seen:true};
 opponents=Array.from({length:12},(_,i)=>Object.assign(makeCop(pass.at(100+i*3),3),{knows:true,damage:.7}));
 markSeen(race,player);radioEnsureSession();radioObserve();
 for(let i=0;i<20;i++){elapsedSim+=.18;race.t+=.18;markSeen(race,player);for(const o of opponents){policeRadioEvent('unitDamage',{unit:o});policeRadioEvent('unitDown',{unit:o})}}
 assert(policeRadio.queue.every(a=>!['damage','down'].includes(a.variant.split('|')[0])));
 assert(policeRadio.queue.some(a=>a.key==='start'));
 policeRadio.queue.length=0;elapsedSim+=6;race.t+=6;player.boosting=true;markSeen(race,player);radioObserve();
 assert(policeRadio.queue.some(a=>a.key==='action-accelerating'));
 policeRadio.queue.length=0;elapsedSim+=8;race.t+=8;player.boosting=false;Object.assign(player,{vx:30,vz:0});markSeen(race,player);radioObserve();
 assert(policeRadio.queue.some(a=>a.key==='position'&&/Eastbound/.test(a.text)));
 race.seen=false;radioObserve();elapsedSim+=1.5;race.t+=1.5;radioObserve();
 assert(policeRadio.queue.some(a=>a.key==='lost'));assert(!policeRadio.queue.filter(radioValid).some(a=>a.condition==='seen'));
 policeRadio.queue.length=0;elapsedSim+=9;race.t+=9;
 for(const o of opponents)policeRadioEvent('unitDown',{unit:o});
 assert.equal(policeRadio.queue.filter(x=>x.key==='unit-down').length,1);
 policeRadio.queue.length=0;elapsedSim+=6;race.t+=6;
 for(const o of opponents)policeRadioEvent('unitDown',{unit:o});
 assert(!policeRadio.queue.length,'global down cooldown is independent of number of cops');
 markSeen(race,player);radioObserve();elapsedSim+=.6;race.t+=.6;markSeen(race,player);radioObserve();
 assert(policeRadio.queue.some(a=>a.key==='reacquire'));assert(!policeRadio.queue.filter(radioValid).some(a=>a.condition==='lost'));
 console.log('PASS 240 damage and 240 disabled-unit events suppressed during visible pursuit; acceleration, heading, lost and reacquired reports take precedence; one globally rate-limited down call during idle search');
}`);
