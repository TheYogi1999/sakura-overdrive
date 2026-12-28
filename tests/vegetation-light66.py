"""Pixel-level GLES test of the actual post AO mask and police-light math."""
from pathlib import Path
import math,re
helper=Path(__file__).with_name('render-shadow-probe.py').read_text()
exec(helper[:helper.index("src=(Path(")])
src=(Path(__file__).resolve().parents[1]/'dist/graphics.js').read_text()
def shader(name):
 return re.search(r'const '+name+r'=`([\s\S]*?)`;',src)[1]
def link_pair(vert,frag):
 pr=program()
 for typ,ss in [(0x8B31,vert),(0x8B30,frag)]:
  sh=create(typ);ptr=s(ss.encode());source(sh,1,C.byref(ptr),None);compile(sh)
  ok=i();shader_iv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(16384);shader_log(sh,len(buf),None,buf)
  assert ok.value,buf.value.decode();attach(pr,sh)
 link(pr);ok=i();prog_iv(pr,0x8B82,C.byref(ok));assert ok.value
 return pr
vert='attribute vec2 aPos;varying vec2 vUV;void main(){vUV=aPos*.5+.5;gl_Position=vec4(aPos,0.,1.);}'
aa=shader('aaFragment')
# Linear-depth mock texture uses the exact real tracePosition and AO functions;
# 8-bit depth encode precision is adequate for this deliberately close test.
fragment='''precision highp float;varying vec2 vUV;
uniform sampler2D uScene,uSceneDepth;uniform vec2 uPixel;
uniform float uAO;uniform vec4 uFocus,uTraceProjection;
float sceneDistance(vec2 uv){return texture2D(uSceneDepth,uv).r*10.;}
'''+aa[aa.index('vec3 tracePosition'):aa.index('vec2 traceUV')]+aa[aa.index('bool contactMask'):aa.index('void main(){',aa.index('bool contactMask'))]+'''
void main(){float d=sceneDistance(vUV);vec3 c=vec3(.75);if(!contactMask(vUV))c=contactOcclusion(c,d);gl_FragColor=vec4(c,1.);}
'''
pr=link_pair(vert,fragment)
call('UseProgram',None,u)(pr)
loc=call('GetUniformLocation',i,u,s)
def uni(k,val):
 l=loc(pr,k.encode())
 if isinstance(val,(list,tuple)):
  arr=(f*len(val))(*val);call('Uniform'+str(len(val))+'fv',None,i,i,p)(l,1,C.cast(arr,p))
 else:call('Uniform1f',None,i,f)(l,val)
def tex(unit,raw):
 t=u();call('GenTextures',None,i,C.POINTER(u))(1,C.byref(t));call('ActiveTexture',None,u)(33984+unit);call('BindTexture',None,u,u)(3553,t)
 for param in [10241,10240]:call('TexParameteri',None,u,u,i)(3553,param,9728)
 for param in [10242,10243]:call('TexParameteri',None,u,u,i)(3553,param,33071)
 buf=C.create_string_buffer(bytes(raw));call('TexImage2D',None,u,i,i,i,i,i,u,u,p)(3553,0,6408,16,16,0,6408,5121,C.cast(buf,p))
 return t
def draw(pr):
 pos=call('GetAttribLocation',i,u,s)(pr,b'aPos')
 verts=(f*6)(-1,-1,3,-1,-1,3);call('EnableVertexAttribArray',None,u)(pos)
 call('VertexAttribPointer',None,u,i,u,C.c_ubyte,i,p)(pos,2,5126,0,0,C.cast(verts,p))
 call('Viewport',None,i,i,i,i)(0,0,16,16)
 call('DrawArrays',None,u,i,i)(4,0,3)
 out=(C.c_ubyte*4)();call('ReadPixels',None,i,i,i,i,u,u,p)(8,8,1,1,6408,5121,C.cast(out,p))
 assert call('GetError',u)()==0
 return tuple(out)
for k,v in {'uPixel':[1/16,1/16],'uAO':1.,'uFocus':[.5,.5,6,1],'uTraceProjection':[16,16,0,0]}.items():uni(k,v)
call('Uniform1i',None,i,i)(loc(pr,b'uScene'),0);call('Uniform1i',None,i,i)(loc(pr,b'uSceneDepth'),1)
def sample(mode):
 terrain=[153]*256 # depth 6m
 mask=[224]*256 # solid mask = .88
 if mode!='empty':
  for n in range(6):
   a=n*1.04719755+.52
   x=math.floor(8.5+22/6*math.cos(a));y=math.floor(8.5+22/6*math.sin(a))
   terrain[16*y+x]=148 # visibly closer plant/object surface
   if mode=='plant':mask[16*y+x]=255
 tex(0,[v for m in mask for v in [190,190,190,m]])
 tex(1,[v for d in terrain for v in [d,d,d,255]])
 return draw(pr)[0]
clear=sample('empty');solid=sample('solid');plant=sample('plant')
assert solid<clear-5,(clear,solid,plant)
assert plant==clear,(clear,solid,plant)
print('PASS real GLES AO mask: solid blocker darkens the receiver, same-depth plant blocker does not',clear,solid,plant)
world=shader('worldFragment')
frag='''precision highp float;varying vec2 vUV;
uniform vec4 uPoliceBlueA,uPoliceRedA,uPoliceBlueB,uPoliceRedB;
uniform float uBudget;uniform vec3 testPoint,testNormal;
'''+world[world.index('vec3 safeUnit'):world.index('bool groundPlantMat')]+world[world.index('vec3 policePoint'):world.index('float hash(vec2 p)',world.index('vec3 policePoint'))]+'''
void main(){gl_FragColor=vec4(policeBounce(testPoint,testNormal,vec3(0.,1.,0.),vec3(.42),.22),1.);}
'''
light=link_pair(vert,frag);pr=light;call('UseProgram',None,u)(pr)
for k,v in {'uPoliceBlueA':[0,2,0,1],'uPoliceRedA':[0,2,0,0],'uPoliceBlueB':[0,0,0,0],'uPoliceRedB':[0,0,0,0],'uBudget':0,'testPoint':[0,0,0],'testNormal':[0,1,0]}.items():uni(k,v)
blue=draw(pr);assert blue[2]>blue[0]*3 and blue[2]>50,blue
uni('uPoliceBlueA',[0,2,0,0]);uni('uPoliceRedA',[0,2,0,1]);red=draw(pr)
assert red[0]>red[2]*3 and red[0]>50,red
uni('testPoint',[30,0,0]);assert draw(pr)[:3]==(0,0,0)
uni('testPoint',[0,0,0]);uni('uPoliceRedA',[0,2,0,0]);assert draw(pr)[:3]==(0,0,0)
print('PASS real GLES red/blue world illumination, pulse/color separation, bounded light radius, inactive lamps',blue,red)
