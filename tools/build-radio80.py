#!/usr/bin/env python3
"""Build deterministic English radio voice atlases using local Festival Lite.
Requires libflite US English voices, Python NumPy/SciPy, and FFmpeg.
Only original fictional game speech. No downloaded voice or music assets.
"""
from pathlib import Path
import ctypes as c, json, wave, subprocess, tempfile, re
import numpy as np
from scipy.signal import butter, sosfilt
ROOT=Path(__file__).resolve().parents[1]; DIST=ROOT/'dist'; OUT=DIST/'assets'/'radio'
OUT.mkdir(exist_ok=True)
groups={
 'start':['Dispatch, I have the suspect in sight.','Be advised, pursuit underway.','Control, I am following the suspect.','I have a positive visual. Starting pursuit.','Dispatch, target vehicle identified.','Control, I am in pursuit.','I have the reported vehicle. Moving in.','Suspect confirmed. I am following.','Dispatch, I have contact with the vehicle.','I have eyes on the car. Pursuit active.'],
 'startLost':['Active pursuit. Last reported position follows.','All units, the vehicle is unconfirmed. Last known location.','Control has a report of a wanted vehicle. Last sighting follows.','Units, remain alert. We have a previous sighting.','Vehicle information received. Last confirmed position.','Pursuit active. Awaiting visual confirmation.'],
 'position':['Dispatch, position update.','I still have visual contact.','Suspect continues moving.','Control, updating the vehicle location.','I have the vehicle in sight.','Suspect still on the move.','Position confirmed.','Control, latest sighting.','I am maintaining contact.','Latest visual on the suspect.','We have the suspect in sight.','Reporting current position.'],
 'lost':['Visual contact lost. Last sighting follows.','I have lost the vehicle. Last confirmed location.','All units, we no longer have visual. Last observed position.','Suspect is out of sight. Last known position.','No visual on the vehicle. Last report follows.','Contact has been broken. Last sighting.','We have lost sight of the suspect. Last confirmed position.','Vehicle no longer visible. Last report.','I cannot confirm contact. Last sighting follows.','No confirmed visual. Last location received.'],
 'reacquire':['Visual contact regained.','I have eyes on the suspect again.','Dispatch, the vehicle is back in sight.','Control, reacquired the vehicle.','Positive visual again.','Suspect located. Continuing pursuit.','The car is visible again.','Contact reestablished.','I have the vehicle again.','New visual confirmed.'],
 'search':['Still no visual. Checking the last reported area.','No contact yet. Continuing to check the area.','No new sightings. Units remain alert.','Vehicle still unconfirmed.','Search continuing. No updated position.','Control, no visual at this time.','No further report on the vehicle.','All units, last confirmed location remains unchanged.','Nothing to report yet.','Search still in progress.'],
 'backup':['Additional units are responding.','Backup is on the way.','Request acknowledged. More units responding.','Control has requested additional support.','More patrols are joining the pursuit.','Units, assistance is responding.','Reinforcements are in the area.','Additional coverage has been requested.'],
 'maximum':['Maximum alert. Additional pursuit units responding.','All available pursuit units, be advised.','Control has raised the alert to maximum.','Full response authorized.','All pursuit units, priority status confirmed.','Maximum pursuit level confirmed.'],
 'air':['Air One, arriving over the reported area.','Air support on scene.','Air One checking the area.','Control, air unit is now available.','Air support is joining the pursuit.','Air One overhead.','Air One responding to the last report.','Air unit on station.'],
 'airVisual':['Air One has visual contact.','Air One, vehicle confirmed.','Control, I have the car in sight from above.','Air One, positive identification.','Air unit has eyes on the vehicle.','Air One, contact confirmed.'],
 'heavy':['Heavy pursuit vehicles are on scene.','Support vehicles have arrived.','Heavy units responding.','Control, heavy support is available.','Additional specialist units have joined.','Heavy patrols are in the area.'],
 'containment':['Units, coordinate containment. Watch your spacing.','All units, work together and maintain contact.','Control to pursuit units, coordinate your positions.','Keep communication open. Maintain separation.','Units, coordinate the pursuit.','Pursuit units, keep each other in sight.','All units, coordinated response approved.','Units, maintain formation where possible.'],
 'block':['Roadblock established.','A roadblock is in position.','Control, roadblock is ready.','Roadblock unit reports ready.','Be advised, a roadblock is active.','Roadblock confirmed at the reported position.','Units, roadblock in place.'],
 'damage':['My vehicle has taken damage. Still operational.','Vehicle damaged, continuing pursuit.','Control, I have damage but can continue.','Unit has been hit. Still moving.','My car is damaged. I am still in pursuit.','Minor vehicle damage reported.','Vehicle is still operational after impact.','I can continue, but the vehicle is damaged.'],
 'down':['My vehicle is disabled. I am out of the pursuit.','Control, my unit is no longer operational.','Vehicle disabled. I cannot continue.','Unit is out of action.','I have lost use of my vehicle.','Control, my car is stopped.','Unable to continue pursuit.','My vehicle is out. Other units continue.'],
 'impact':['Suspect involved in a collision.','The suspect has struck an obstacle.','Vehicle has made contact.','Control, the suspect has collided.','I just witnessed an impact.','Suspect vehicle has taken a hit.','Collision observed.','Suspect has crashed. Vehicle status unconfirmed.'],
 'escaped':['Contact not regained. Terminate pursuit.','All units, stand down. Vehicle not located.','No further visual. Pursuit concluded.','Control, end the pursuit.','Search concluded without contact.','Units, return to normal patrol.','Pursuit terminated. No confirmed sighting.','All units, discontinue the pursuit.'],
 'busted':['Suspect stopped. Pursuit concluded.','Vehicle has been stopped.','Control confirms the pursuit is over.','Suspect vehicle is stationary. Stand down.','All units, pursuit ended.','Vehicle secured. End pursuit.'],
 'sprayed':['Suspect description no longer confirmed. Stand down.','Vehicle identification is unconfirmed. Pursuit concluded.','Control, cannot verify the vehicle. Stand down.','All units, description is no longer confirmed.','Vehicle match lost. End pursuit.','No confirmed identification. Pursuit terminated.'],
 'airborne':['The suspect vehicle is airborne.','Vehicle has left the ground.','Suspect just took a jump.','Control, the car is in the air.','Vehicle has launched off the terrain.','Suspect is off the ground.','The car has gone airborne.','Vehicle airborne, awaiting landing.'],
 'offroad':['Suspect is off the road.','The vehicle is moving across open ground.','Suspect has left the carriageway.','Vehicle is travelling over the terrain.','Control, the car has gone off road.','The car is no longer on pavement.','Suspect is driving over rough ground.','Vehicle has left the marked roadway.'],
 'drift':['The suspect is sliding through the bend.','Vehicle is drifting.','Suspect is sliding sideways.','The car is losing lateral grip.','Control, the vehicle is in a slide.','Vehicle is taking the corner sideways.','Suspect is drifting through the turn.','The car is sliding across the road.'],
 'accelerating':['Suspect accelerating rapidly.','The vehicle is picking up speed.','Control, the car is accelerating hard.','Suspect is pulling away.','Vehicle is gaining speed quickly.','The car is accelerating.','Suspect is increasing speed.','Vehicle is moving away at increasing speed.'],
 'fast':['Suspect moving at high speed.','Vehicle is travelling very fast.','High speed pursuit continues.','Control, the vehicle is at high speed.','Suspect maintaining a high speed.','The car is moving rapidly.','Vehicle continues at speed.','High speed confirmed.'],
 'stopped':['Suspect vehicle is nearly stationary.','The car has slowed significantly.','Vehicle is barely moving.','Control, suspect speed is very low.','The vehicle has slowed down.','Suspect is moving at low speed.'],
 'reverse':['Suspect is heading backwards.','The vehicle is reversing.','Control, vehicle has changed to reverse.','The car is moving in reverse.','Suspect is backing up.','Vehicle reversing, visual maintained.'],
 'test':['Control to all units. Radio check. Loud and clear.','Dispatch. Radio check complete.','Control, radio test. Message received clearly.']
}
# Read actual game model and district names, including every map road.
js=r"""
const fs=require('fs'),vm=require('vm');const e=vm.createContext({console,localStorage:{getItem(){return null},setItem(){}}});
for(const n of ['sim','race','police-radio'])vm.runInContext(fs.readFileSync('dist/'+n+'.js','utf8'),e);
console.log(vm.runInContext('JSON.stringify({roads:roads.map(r=>radioEnglish(r.title)),districts:districts.map(d=>radioEnglish(d.name)),models:models.map(m=>m.name)})',e))
"""
world=json.loads(subprocess.check_output(['node','-e',js],cwd=ROOT,text=True))
heading=[x.capitalize()+'.' for x in ['northbound','northeastbound','eastbound','southeastbound','southbound','southwestbound','westbound','northwestbound']]
location=['On '+x+'.' for x in sorted(set(world['roads']))]+['In '+x+'.' for x in sorted(set(world['districts']))]+['In the last reported area.','On the reported road.','Near the reported area.']
ident=[x.capitalize()+' vehicle.' for x in ['black','white','silver','gray','red','orange','yellow','green','teal','blue','purple','pink']]+[x+'.' for x in world['models']]+['Sports car.']
relative=['I am behind the suspect.','I am ahead of the suspect.','I am alongside the suspect.']+[str(x)+' metres away.' for x in range(10,100,10)]
extras=heading+location+ident+relative
# Flite voices: dispatch female, ground male, air distinct male. Natural
# standalone sentence units with short gaps, no word-level cutting.
flite=c.CDLL('libflite.so.1',mode=c.RTLD_GLOBAL);flite.flite_init()
flite.flite_text_to_wave.argtypes=[c.c_char_p,c.c_void_p];flite.flite_text_to_wave.restype=c.c_void_p
flite.cst_wave_save_riff.argtypes=[c.c_void_p,c.c_char_p];flite.cst_wave_save_riff.restype=c.c_int
flite.delete_wave.argtypes=[c.c_void_p]
sos=butter(3,[280,3450],btype='bandpass',fs=16000,output='sos')
voice_ids={'dispatch':'slt','ground':'rms','air':'awb'}
index={};count=0;seconds=0
with tempfile.TemporaryDirectory(dir=ROOT) as temp:
 temp=Path(temp)
 for role,voice in voice_ids.items():
  print('Generating',role,flush=True)
  lib=c.CDLL('libflite_cmu_us_'+voice+'.so.1');reg=getattr(lib,'register_cmu_us_'+voice)
  reg.argtypes=[c.c_char_p];reg.restype=c.c_void_p;v=reg(None)
  catalog=index[role]={};bank=[];samples=0;bank_no=0
  def flush():
   global samples,bank_no,count,seconds
   if not bank:return
   key=f'{role}-{bank_no:02d}';wav=temp/'atlas.wav'
   with wave.open(str(wav),'wb') as f:
    f.setnchannels(1);f.setsampwidth(2);f.setframerate(16000)
    f.writeframes(np.concatenate(bank).astype('<i2').tobytes())
   subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(wav),'-c:a','libmp3lame','-b:a','32k','-ar','16000',str(OUT/(key+'.mp3'))],check=True)
   seconds+=samples/16000;count+=1;bank.clear();samples=0;bank_no+=1
  # Dispatch-only orders and end messages do not need all voices. Voice
  # variants for every witnessed situation are available on all three roles.
  only_dispatch={'startLost','lost','search','backup','maximum','heavy','containment','block','escaped','busted','sprayed','test'}
  for group,lines in groups.items():
   if role!='dispatch' and group in only_dispatch:continue
   if group=='air' and role!='air':continue
   if group=='airVisual' and role!='air':continue
   for text in lines:
    if text in catalog:continue
    # keep group order; generate audio below
    path=temp/'phrase.wav'
    w=flite.flite_text_to_wave(text.encode(),v);assert w
    assert flite.cst_wave_save_riff(w,str(path).encode())==0;flite.delete_wave(w)
    with wave.open(str(path)) as f:assert f.getframerate()==16000;data=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').astype(np.float64)/32768
    active=np.flatnonzero(abs(data)>.002)
    if len(active):data=data[max(0,active[0]-640):min(len(data),active[-1]+1000)]
    data=sosfilt(sos,data);rms=np.sqrt(np.mean(data**2));data=np.tanh(data*min(5,.145/max(.008,rms))*1.38)*.82
    data=np.concatenate([np.zeros(320),data,np.zeros(960)])
    pcm=np.clip(data*32767,-32767,32767).astype('<i2')
    if samples+len(pcm)>16000*48:flush()
    catalog[text]=[f'{role}-{bank_no:02d}',round(samples/16000,5),round(len(pcm)/16000,5)]
    bank.append(pcm);samples+=len(pcm)
  for text in extras:
   path=temp/'phrase.wav';w=flite.flite_text_to_wave(text.encode(),v);assert w
   assert flite.cst_wave_save_riff(w,str(path).encode())==0;flite.delete_wave(w)
   with wave.open(str(path)) as f:data=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').astype(np.float64)/32768
   active=np.flatnonzero(abs(data)>.002)
   if len(active):data=data[max(0,active[0]-640):min(len(data),active[-1]+1000)]
   data=sosfilt(sos,data);rms=np.sqrt(np.mean(data**2));data=np.tanh(data*min(5,.145/max(.008,rms))*1.38)*.82
   pcm=np.clip(np.concatenate([np.zeros(320),data,np.zeros(960)])*32767,-32767,32767).astype('<i2')
   if samples+len(pcm)>16000*48:flush()
   catalog[text]=[f'{role}-{bank_no:02d}',round(samples/16000,5),round(len(pcm)/16000,5)]
   bank.append(pcm);samples+=len(pcm)
  flush()
out="'use strict';\n// Build-time generated, standalone spoken phrases and exact atlas times.\nconst RADIO_GROUPS="+json.dumps(groups,ensure_ascii=False,separators=(',',':'))+";\nconst RADIO_CUES="+json.dumps(index,ensure_ascii=False,separators=(',',':'))+";\n"
(DIST/'radio-catalog.js').write_text(out)
print(f'{sum(map(len,groups.values()))} unique message variants, {len(extras)} dynamic fragments, {sum(map(len,index.values()))} voice clips, {count} atlases, {seconds:.0f}s')
