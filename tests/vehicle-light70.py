"""GPU probe of the actual headlight receive function, including stale depth."""
from pathlib import Path
import re
helper=Path(__file__).with_name('render-shadow-probe.py').read_text()
exec(helper[:helper.index("src=(Path(")])
src=(Path(__file__).resolve().parent.parent/'dist/graphics.js').read_text()
start=src.index('float lampBeam(vec4 lamp')
end=src.index('float headBeamAir(',start)
functions=src[start:end]
ground=re.search(r'bool groundMat\(float m\)\{[^}]+\}',src)[0]
foliage=re.search(r'bool foliageMat\(float m\)\{[^}]+\}',src)[0]
safe=re.search(r'vec3 safeUnit\(vec3 n,vec3 fallback\)\{[^}]+\}',src)[0]
vertex='attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.,1.);}'
fragment='''precision highp float;
uniform vec3 uLampDir,uHeadEyeA,uHeadEyeB,vMaterial,vNormal;
uniform mat4 uHeadVPA,uHeadVPB;
uniform vec4 uHeadAtlas;
uniform float uHeadMode,uVehicleHeadReceive;
uniform sampler2D uMap;
'''+safe+ground+foliage+functions+'''
void main(){float b=headBeam(vec4(0.,.6,0.,1.),vec3(0.,0.,-5.),0.);gl_FragColor=vec4(vec3(b),1.);}'''
pr=program()
for typ,code in [(0x8B31,vertex),(0x8B30,fragment)]:
 sh=create(typ);ptr=s(code.encode());source(sh,1,C.byref(ptr),None);compile(sh)
 ok=i();shader_iv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(8192);shader_log(sh,len(buf),None,buf);assert ok.value,buf.value.decode();attach(pr,sh)
link(pr);ok=i();prog_iv(pr,0x8B82,C.byref(ok));assert ok.value
call('UseProgram',None,u)(pr);loc=call('GetUniformLocation',i,u,s)
def uni(k,v):
 l=loc(pr,k.encode())
 if isinstance(v,list):
  arr=(f*len(v))(*v)
  if len(v)==16:call('UniformMatrix4fv',None,i,i,C.c_ubyte,p)(l,1,0,C.cast(arr,p))
  else:call('Uniform'+str(len(v))+'fv',None,i,i,p)(l,1,C.cast(arr,p))
 else:call('Uniform1f',None,i,f)(l,v)
tex=u();call('GenTextures',None,i,C.POINTER(u))(1,C.byref(tex));call('BindTexture',None,u,u)(3553,tex)
for k,v in [(10241,9728),(10240,9728),(10242,33071),(10243,33071)]:call('TexParameteri',None,u,u,i)(3553,k,v)
call('Uniform1i',None,i,i)(loc(pr,b'uMap'),0)
identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
for k,v in {'uHeadVPA':identity,'uHeadVPB':identity,'uHeadEyeA':[0,.6,0],'uHeadEyeB':[0,.6,0],'uHeadAtlas':[16,1,1,0],'uHeadMode':1.,'uLampDir':[0,-.06,-.9982],'vMaterial':[8,0,0],'vNormal':[0,1,0]}.items():uni(k,v)
pos=call('GetAttribLocation',i,u,s)(pr,b'aPos');verts=(f*6)(-1,-1,3,-1,-1,3)
call('EnableVertexAttribArray',None,u)(pos);call('VertexAttribPointer',None,u,i,u,C.c_ubyte,i,p)(pos,2,5126,0,0,C.cast(verts,p))
call('Viewport',None,i,i,i,i)(0,0,16,16)
def render(depth,receiver):
 pixels=(C.c_ubyte*(16*16*4))(*([depth,depth,0,255]*256))
 call('TexImage2D',None,u,i,i,i,i,i,u,u,p)(3553,0,6408,16,16,0,6408,5121,C.cast(pixels,p))
 uni('uVehicleHeadReceive',receiver)
 call('DrawArrays',None,u,i,i)(4,0,3)
 rgba=(C.c_ubyte*4)();call('ReadPixels',None,i,i,i,i,u,u,p)(8,8,1,1,6408,5121,C.cast(rgba,p))
 return rgba[0]
clear=render(255,0);shadow=render(0,0)
assert clear>100 and shadow<5,(clear,shadow)
assert render(255,2)==render(0,2)==clear
assert render(255,1)==0 and render(0,1)==0
assert abs(render(0,1.5)-clear/2)<2
print('PASS real GLES world shadow remains; changing stale depth does not alter lit NPC/police vehicle pixels; static occlusion and soft transition work')
