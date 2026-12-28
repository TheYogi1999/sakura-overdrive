"""Render actual depth shader casters for headlights and directional sunlight.
Tests the merged road batch, not synthetic comparisons of packed depths.
"""
from pathlib import Path
import re,math
helper=Path(__file__).with_name('render-shadow-probe.py').read_text()
exec(helper[:helper.index("src=(Path(")])
src=(Path(__file__).resolve().parent.parent/'dist/graphics.js').read_text()
def shader(name):
 return re.search(r'const '+name+r'=`([\s\S]*?)`;',src)[1]
pr=program()
for typ,ss in [(0x8B31,shader('worldVertex')),(0x8B30,shader('depthFragment'))]:
 sh=create(typ);ptr=s(ss.encode());source(sh,1,C.byref(ptr),None);compile(sh)
 ok=i();shader_iv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(16384);shader_log(sh,len(buf),None,buf)
 assert ok.value,buf.value.decode();attach(pr,sh)
link(pr);ok=i();prog_iv(pr,0x8B82,C.byref(ok));buf=C.create_string_buffer(16384);prog_log(pr,len(buf),None,buf)
assert ok.value,buf.value.decode()
call('UseProgram',None,u)(pr)
loc=call('GetUniformLocation',i,u,s);at=call('GetAttribLocation',i,u,s)
def uni(k,val):
 l=loc(pr,k.encode())
 if isinstance(val,list):
  arr=(f*len(val))(*val)
  if len(val)==16:call('UniformMatrix4fv',None,i,i,C.c_ubyte,p)(l,1,0,C.cast(arr,p))
  else:call('Uniform'+str(len(val))+'fv',None,i,i,p)(l,1,C.cast(arr,p))
 else:call('Uniform1f',None,i,f)(l,val)
def attr(k,val):
 l=at(pr,k.encode())
 if l<0:return
 call('DisableVertexAttribArray',None,u)(l)
 call('VertexAttrib'+str(len(val))+'f',None,u,*([f]*len(val)))(l,*val)
identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
# Perspective is not needed to test material exclusion; this wide triangle
# covers the target for every material and normal.
for k in ['uModel','uVP','uLight']:uni(k,identity)
uni('uState',[0,0,1,1]);uni('uSeasons',[0,0,0,1]);uni('uDamage',0.);uni('uTime',0.)
attr('aInstance',[0,0,0,1]);attr('aColor',[1,1,1])
# Opaque atlas texel so true crowns cannot pass an alpha-cut test accidentally.
tex=u();call('GenTextures',None,i,C.POINTER(u))(1,C.byref(tex));call('BindTexture',None,u,u)(3553,tex)
for key,val in [(10241,9728),(10240,9728),(10242,33071),(10243,33071)]:call('TexParameteri',None,u,u,i)(3553,key,val)
opaque=(C.c_ubyte*4)(255,255,255,255)
call('TexImage2D',None,u,i,i,i,i,i,u,u,p)(3553,0,6408,1,1,0,6408,5121,C.cast(opaque,p))
call('Uniform1i',None,i,i)(loc(pr,b'uSurface'),0)

v=(f*9)(-1,-1,0,3,-1,0,-1,3,0)
pos=at(pr,b'aPos');call('EnableVertexAttribArray',None,u)(pos)
call('VertexAttribPointer',None,u,i,u,C.c_ubyte,i,p)(pos,3,5126,0,0,C.cast(v,p))
call('Viewport',None,i,i,i,i)(0,0,16,16)
def cast(mat,batch,normal=(0,1,0),head=True):
 uni('uHeadGroundBatch',batch);uni('uDepthLinear',1/70 if head else 0)
 attr('aMat',[mat,.6,.6]);attr('aNorm',list(normal))
 call('ClearColor',None,f,f,f,f)(1,1,1,1);call('Clear',None,u)(0x4000|0x100)
 call('DrawArrays',None,u,i,i)(4,0,3)
 pix=(C.c_ubyte*4)();call('ReadPixels',None,i,i,i,i,u,u,p)(8,8,1,1,6408,5121,C.cast(pix,p))
 assert call('GetError',u)()==0
 return tuple(pix)!=(255,255,255,255)
# Precisely the receiver materials that formerly wrote into the same map.
for mat in [0,1,2,3,7,16,38,47,49,62,67,74,76,77,96,4,29,63,64,69,70,71,72,73,78,79,2.4,3.4,47.2,97,97.4,98,99,100,101]:
 for batch in [1,2]:
  for normal in [(0,1,0),(1,0,0),(.85,.3,.4),(0,-1,0)]:
   assert not cast(mat,batch,normal),(mat,batch,normal,'ground cast on slope')
# Physical structures remain in headlight shadows.
for mat in [10,32,34,59,66]:
 assert cast(mat,1,(1,0,0)),(mat,'wall/trunk/rock incorrectly filtered')
# The batch tag never filters separate objects, including reused car materials.
for mat in [0,1,2,3,16,38,49,76,77]:
 assert cast(mat,0),(mat,'separate object lost')
# Tagged parking-deck, service-lane and ramp surfaces never cast, even
# when they are part of an object batch. Unflagged shared materials do.
for mat in [0,2,3,7,10,16,32,49,59,76,77]:
 for head in [True,False]:
  for batch in [0,1,2]:
   assert not cast(128+mat,batch,head=head),(mat,batch,head,'tagged driveable face cast')
for mat in [0,2,3,7,10,16,32,49,59,76,77]:
 assert cast(mat,0),(mat,'structural object failed to cast')
# Directional sun shadow casting remains independent of this filter.
for mat in [0,1,2,3,16,38,49,76,77,96]:
 assert cast(mat,1,head=False),(mat,'sun shadow changed')
print('PASS actual GLES headlight-depth raster: all ground/plant receiver types excluded at every slope; tagged road faces never cast; walls, vehicle materials and sunlight preserved')

# No grass, flowers, shrubs or fern leaves can write any depth region.
for mat in [4,29,42,43,63,64,69,70,71,72,73,78,79]:
 for head in [True,False]:
  for batch in [0,1,2]:
   assert not cast(mat,batch,head=head),(mat,batch,head,'low plant wrote shadow')
for head in [True,False]:
 for mat in [18,36,37,44,68]:
  assert cast(mat,0,head=head)==(not head),(mat,head,'tree caster policy')
 assert not cast(18,1,head=head), 'roundabout flower cast a shadow'
print('PASS all depth regions: vegetation excluded; tree cutouts and trunks cast only for sun')
