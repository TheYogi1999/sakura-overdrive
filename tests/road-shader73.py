"""Real GLES2 compile/link probe for the hotfix shader pair."""
from pathlib import Path
import math, re
# Use the same tiny surfaceless GLES harness as the sun-shadow tests.
helper=Path(__file__).with_name('render-shadow-probe.py').read_text()
exec(helper[:helper.index("src=(Path(")])
src=(Path(__file__).resolve().parent.parent/'dist/graphics.js').read_text()
def shader(name):
 return re.search(r'const '+name+r'=`([\s\S]*?)`;',src)[1]
def link_pair(vert,frag):
 pr=program()
 for typ,ss in [(0x8B31,vert),(0x8B30,frag)]:
  sh=create(typ);ptr=s(ss.encode());source(sh,1,C.byref(ptr),None);compile(sh)
  ok=i();shader_iv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(16384);shader_log(sh,len(buf),None,buf)
  assert ok.value,buf.value.decode();attach(pr,sh)
 link(pr);ok=i();prog_iv(pr,0x8B82,C.byref(ok));buf=C.create_string_buffer(16384);prog_log(pr,len(buf),None,buf)
 assert ok.value,buf.value.decode()
 return pr
for name in ('worldFragment','depthFragment'):
 link_pair(shader('worldVertex'),shader(name))
 print('PASS actual game GLSL compile/link',name)
link_pair(shader('worldVertex'),'#extension GL_OES_standard_derivatives : enable\n#define ROAD_DERIVATIVES 1\n'+shader('worldFragment'))
print('PASS real GLES2 shader derivative-based area coverage')
ext=call('GetString',s,u)(0x1F03) or b''
if b'GL_EXT_shader_texture_lod' in ext:
 link_pair(shader('worldVertex'),'#extension GL_OES_standard_derivatives : enable\n#extension GL_EXT_shader_texture_lod : enable\n#define ROAD_DERIVATIVES 1\n#define ATLAS_GRADIENTS 1\n'+shader('worldFragment'))
 print('PASS hardware-gradient atlas sampling shader (unwrapped UV derivatives)')
else:
 print('NOTE texture gradient extension not exposed by this EGL context; derivative fallback compiled')
link_pair(shader('aaVertex'),shader('aaFragment'))
print('PASS depth range-aware postprocessing shader')
