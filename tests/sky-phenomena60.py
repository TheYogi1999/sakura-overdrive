"""Compile and render the actual sky shader, focusing on the rainbow and palette uniforms."""
from pathlib import Path
import re,random, math
helper=Path(__file__).with_name('render-shadow-probe.py').read_text()
W,H=320,180
exec(helper[:helper.index("src=(Path(")].replace('0x3057,16,0x3056,16','0x3057,W,0x3056,H'))
src=(Path(__file__).resolve().parent.parent/'dist/graphics.js').read_text()
pr=program()
for typ,name in [(0x8B31,'skyVertex'),(0x8B30,'skyFragment')]:
 text=re.search(r'const '+name+r'=`([\s\S]*?)`;',src)[1]
 sh=create(typ);ptr=s(text.encode());source(sh,1,C.byref(ptr),None);compile(sh);ok=i();shader_iv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(16384);shader_log(sh,len(buf),None,buf);assert ok.value,buf.value.decode();attach(pr,sh)
link(pr);ok=i();prog_iv(pr,0x8B82,C.byref(ok));buf=C.create_string_buffer(16384);prog_log(pr,len(buf),None,buf);assert ok.value,buf.value.decode()
call('UseProgram',None,u)(pr);loc=call('GetUniformLocation',i,u,s)
def uni(k,v):
 l=loc(pr,k.encode())
 if isinstance(v,(list,tuple)):call('Uniform'+str(len(v))+'fv',None,i,i,p)(l,1,C.cast((f*len(v))(*v),p))
 else:call('Uniform1f',None,i,f)(l,v)
tex=u();call('GenTextures',None,i,C.POINTER(u))(1,C.byref(tex));call('BindTexture',None,u,u)(3553,tex)
# Deterministic texture for the cloud field, enough to test the actual shader.
rnd=random.Random(47);pixels=C.create_string_buffer(bytes(rnd.randrange(32,224) for _ in range(256*256))*4)
call('TexImage2D',None,u,i,i,i,i,i,u,u,p)(3553,0,6408,256,256,0,6408,5121,C.cast(pixels,p))
for k,v in [(10241,9729),(10240,9729),(10242,10497),(10243,10497)]:call('TexParameteri',None,u,u,i)(3553,k,v)
call('Uniform1i',None,i,i)(loc(pr,b'uNoise'),0)
pos=call('GetAttribLocation',i,u,s)(pr,b'aPos');verts=(f*6)(-1,-1,3,-1,-1,3)
call('EnableVertexAttribArray',None,u)(pos);call('VertexAttribPointer',None,u,i,u,C.c_ubyte,i,p)(pos,2,5126,0,0,C.cast(verts,p))
call('Viewport',None,i,i,i,i)(0,0,W,H)
for k,v in {'uSky':[.34,.55,.75],'uMist':[.76,.72,.70],'uState':[.8,.4,0,0],'uWeather':[.36,.12,0,0],'uAtmosphere':[.39,.2,0,0],'uTime':41.,'uDisc':[0,.30,-math.sqrt(.91)],'uFwd':[0,.35,math.sqrt(1-.35**2)],'uUp':[0,.47,0],'uRight':[.83,0,0],'uBudget':1.,'uHDRScene':0.}.items():uni(k,v)
def draw(strength,tint):
 uni('uMood',[.7,.75,strength,.12]);uni('uSunsetTint',tint)
 call('DrawArrays',None,u,i,i)(4,0,3)
 buf=(C.c_ubyte*(W*H*4))();call('ReadPixels',None,i,i,i,i,u,u,p)(0,0,W,H,6408,5121,C.cast(buf,p));assert call('GetError',u)()==0
 return bytes(buf)
clear=draw(0,[1,.70,.50,1]);rainbow=draw(.85,[1,.70,.50,1]);pink=draw(0,[1,.35,.75,1]);purple=draw(0,[.73,.5,1,1])
def count(a,b,threshold):
 return sum(max(abs(a[k+j]-b[k+j]) for j in range(3))>=threshold for k in range(0,len(a),4))
# A curved rainbow occupies a small, clearly detectable part of the frame.
n=count(clear,rainbow,12);assert 100<n<W*H*.3,n
assert count(clear,pink,5)>W*H*.05
assert count(clear,purple,5)>W*H*.05
print('PASS real GLES sky compilation, rainbow affected pixels',n,'and distinct sunset cloud tints')
# A real streak in the night sky, with no daylight or static overlay.
for k,v in {'uState':[0,0,1,0],'uSky':[.012,.022,.042],'uMist':[.042,.055,.07],'uWeather':[0,0,0,0],'uAtmosphere':[.11,.1,0,0],'uDisc':[0,.3,-math.sqrt(.91)]}.items():uni(k,v)
uni('uMeteor',[3.0,.55,-1.,1.]);night=draw(0,[1,.7,.5,1])
uni('uMeteor',[3.0,.55,.48,1.]);meteor=draw(0,[1,.7,.5,1]);n=count(night,meteor,8);assert 5<n<500,n
uni('uMeteor',[3.0,.55,.75,1.]);later=draw(0,[1,.7,.5,1]);assert count(meteor,later,8)>5
uni('uState',[.8,.4,0,0]);day1=draw(0,[1,.7,.5,1]);uni('uMeteor',[3.0,.55,-1.,1.]);day2=draw(0,[1,.7,.5,1]);assert day1==day2
print('PASS actual GLES meteor streak affected pixels',n,'moves across sky and disappears in daylight')
