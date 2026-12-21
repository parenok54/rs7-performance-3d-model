"""Run node wheels.cjs, then python -I -B build.py from the mansory folder."""
from pathlib import Path
d=Path.home()/'Downloads/audirs7/vehicles/rs7_AE'
p=d/'rs7_AE.dae'
import re,json
def read(f):return f.read_text(encoding='utf-8-sig',errors='replace')
pc=json.loads(read(d/'Mansory.pc'))
parts={}
for f in d.rglob('*.jbeam'):
 s=re.sub(r'//[^\n]*','',read(f))
 for m in re.finditer(r'(?ms)^[ \t]*"(rs7_AE[^"]*)"\s*:\s*\{(.*?)(?=^[ \t]*"rs7_AE[^"]*"\s*:\s*\{\s*"information"|\Z)',s):
  parts[m[1]]=m[2]
selected=set()
for key in [pc['mainPartName'],*pc['parts'].values()]:
 s=parts.get(key,'')
 for a in re.findall(r'"flexbodies"\s*:\s*\[(.*?)(?=\n\s*\]\s*,?\s*\n)',s,re.S):
  selected.update(re.findall(r'\[\s*"(rs7_AE[^"]+)"\s*,\s*\[',a))
maps={}
for f in d.rglob('*.materials.json'):
 s=re.sub(r'//[^\n]*','',read(f))
 try: db=json.loads(re.sub(r',\s*([}\]])',r'\1',s))
 except Exception as e:print(f.name,e);continue
 for k,v in db.items():
  if isinstance(v,dict):maps[v.get('mapTo',k)]=v
assert len(selected)==118 and 'rs7_AE_spoiler_mansory' in selected and not any('spoiler_race' in s for s in selected)
import xml.etree.ElementTree as E,json,struct,tempfile,math
from array import array
root=E.parse(p).getroot()
for e in root.iter():e.tag=e.tag.split('}')[-1]
g=dict(asset={'version':'2.0'},scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[])
buf=bytearray()
def add(key,val):
 g[key].append(val);return len(g[key])-1
def acc(a,n,pos=False):
 v=add('bufferViews',dict(buffer=0,byteOffset=len(buf),byteLength=len(a)*4,target=34963 if n==1 else 34962))
 buf.extend(a.tobytes())
 d=dict(bufferView=v,componentType=5125 if n==1 else 5126,count=len(a)//n,type='SCALAR' if n==1 else 'VEC'+str(n))
 if pos:
  for f in (min,max):d[f.__name__]=[f(a[i::3]) for i in range(3)]
 return add('accessors',d)
def nums(e):return list(map(float,e.text.split()))
fx={e.get('id'):e.find('.//diffuse/color') for e in root.iter('effect')}
mats={}
for m in root.iter('material'):
 c=fx[m.find('instance_effect').get('url')[1:]]
 color=nums(c) if c is not None else [.45,.45,.45,1]
 mats[m.get('id')]=add('materials',dict(name=m.get('name',m.get('id')),pbrMetallicRoughness=dict(baseColorFactor=[max(0,min(1,x)) for x in color],metallicFactor=0,roughnessFactor=.55)))
objs={o.find('instance_geometry').get('url')[1:]:o for o in root.iter('node')}
assert len(objs)==184
import sys
controls='--controls' in sys.argv
if controls:
 selected={'rs7_AE_'+k for k in ('steer','gaspedal','brakepedal','signalstalk')}
total=0
for geo in root.iter('geometry'):
 o=objs[geo.get('id')]; name=o.get('name')
 if name not in selected:continue
 mesh=geo.find('mesh')
 src={e.get('id'):e for e in mesh.findall('source')}
 cache={}
 def data(k,n):
  if k not in cache:
   assert int(src[k].find('.//accessor').get('stride'))==n
   cache[k]=array('f',map(float,src[k].find('float_array').text.split()))
  return cache[k]
 prim=[]
 for t in mesh.findall('triangles'):
  inputs=t.findall('input')
  step=1+max(int(e.get('offset')) for e in inputs)
  def inp(kind,n):
   a=next((e for e in inputs if e.get('semantic')==kind),None)
   if a is None:return None,None
   b=mesh.find('vertices/input') if kind=='VERTEX' else a
   return int(a.get('offset')),data(b.get('source')[1:],n)
  i,P=inp('VERTEX',3);j,N=inp('NORMAL',3);k,U=inp('TEXCOORD',2)
  ix=array('I',map(int,t.find('p').text.split()))
  assert len(ix)==step*3*int(t.get('count'))
  ids={};pos=array('f');norm=array('f');uv=array('f');idx=array('I')
  for z in range(0,len(ix),step):
   a,b,c=ix[z+i]*3,ix[z+j]*3,ix[z+k]*2 if U is not None else 0
   key=(a,b,c)
   if key not in ids:
    ids[key]=len(ids)
    pos.extend(P[a:a+3])
    x,y,w=N[b:b+3];l=math.hypot(x,y,w)
    norm.extend((x/l,y/l,w/l) if l else (0,0,1))
    if U is not None:uv.extend((U[c],1-U[c+1]))
   idx.append(ids[key])
  assert len(pos)==3*len(ids)
  attr=dict(POSITION=acc(pos,3,True),NORMAL=acc(norm,3))
  if uv:attr['TEXCOORD_0']=acc(uv,2)
  prim.append(dict(attributes=attr,indices=acc(idx,1),material=mats[t.get('material')]))
  total+=len(idx)//3
 if not prim:print('skip',name);continue
 m=nums(o.find('matrix'))
 matrix=[v for i in range(4) for v in (m[i],m[i+8],-m[i+4],m[i+12])]
 g['scenes'][0]['nodes'].append(add('nodes',dict(name=name,matrix=matrix,mesh=add('meshes',dict(name=name,primitives=prim)))))

if not controls:
 # JBeam transforms for wheel-local objects, DAE Z-up to glTF Y-up.
 for o in list(g['nodes']):
  name=o['name'][7:]
  if name.startswith('seat_F'):o['matrix'][14]-=.1
  if name.startswith(('brakedisk','caliper')):
   rows=[json.loads(l[l.index('{"pos"'):l.rindex('}')+1]) for axle in 'FR'
         for l in parts['rs7_AE_brake_'+axle+'_race'].splitlines() if '"'+o['name']+'"' in l and '"pos"' in l]
   for j,r in enumerate(rows):
    n=o if not j else dict(o)
    if j:g['scenes'][0]['nodes'].append(add('nodes',n))
    x,y,z=r['pos'].values()
    a,b,c=r['scale'].values()
    t=math.radians(r['rot']['x']);u=math.cos(t);v=math.sin(t)
    sign=-1 if r['rot']['z']==180 else 1
    n['matrix']=[a*sign,0,0,0, 0,b*v,-b*u,0, 0,c*u,c*v*sign,0, x,z,-y,1]
    n['matrix'][6]*=sign
    if name.startswith('brakedisk'):n['name']='Disc_'+name[-1]+('L' if x>0 else 'R')
 wheelColors={'chrome':.52,'plasticGlossy':.025,'plasticblack':.016,'material_29':.15,'rimBright':.55,'rimDark':.075,'tire':.016,'reflectB':.16}
 with open('wheels.bin','rb') as f:
  for wheel in json.loads(read(Path('wheels.json'))):
   side=wheel['key'];front=side[0]=='F';prim=[]
   for k,np,nn,ni in wheel['parts']:
    if k not in mats:mats[k]=add('materials',dict(name=k))
    pos=array('f');pos.fromfile(f,np)
    norm=array('f');norm.fromfile(f,nn)
    idx=array('I');idx.fromfile(f,ni)
    assert max(idx)<np//3
    prim.append(dict(attributes=dict(POSITION=acc(pos,3,True),NORMAL=acc(norm,3)),indices=acc(idx,1),material=mats[k]))
    total+=ni//3
   x=(.82 if front else .815)*(1 if side[1]=='L' else -1)
   scale=.945
   matrix=[0,0,scale,0,0,scale,0,0,-scale,0,0,0,x,.33,1.40 if front else -1.41,1]
   g['scenes'][0]['nodes'].append(add('nodes',dict(name='Wheel_'+side,matrix=matrix,mesh=add('meshes',dict(name=side,primitives=prim)))))
 import subprocess
 g.update(images=[],textures=[])
 png={f.name.lower():f for f in d.rglob('*.png')}
 textures={}
 def texture(file):
  if file not in textures:
   raw=file.read_bytes()
   assert raw.startswith(b'\x89PNG')
   view=add('bufferViews',dict(buffer=0,byteOffset=len(buf),byteLength=len(raw)))
   buf.extend(raw);buf.extend(bytes(-len(buf)%4))
   textures[file]=add('textures',dict(source=add('images',dict(name=file.stem,bufferView=view,mimeType='image/png'))))
  return dict(index=textures[file])
 def convert(file,output,filter):
  subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(file),'-vf',filter,output],check=True)
  return Path(output)
 carbon=convert(next(d.rglob('*forgedcarbon*.dds')),'carbon.png','scale=1024:-1')
 # These detail maps are used only by test.html. Keep the standalone viewer lightweight.
 for channel in ('N','R','AO'):
  convert(png['rs7_ae_engine_metal_'+channel.lower()+'.png'],'metal-'+channel+'.png','scale=1024:-1')
 for channel in ('ao.data','m.data','r.data','nm.normal'):
  stem='gavril_v8_'+channel
  convert(next(d.rglob(stem+'.dds')),stem+'.png','scale=512:-1')
 # BeamNG's triangle skin is a palette selector, not an albedo map.
 # Use the primary paint continuously across UV islands and seams.
 for mesh in g['meshes']:
  if mesh['name']=='rs7_AE_spoiler_mansory':
   for part in mesh['primitives']:
    if g['materials'][part['material']]['name']=='rs7_AE_body':
     part['material']=next(i for i,m in enumerate(g['materials']) if m['name']=='rs7_AE_forgedcarbon')
 used={t['material'] for m in g['meshes'] for t in m['primitives']}
 for i,m in enumerate(g['materials']):
  if i not in used:continue
  key=m['name'];k=key.removeprefix('rs7_AE_')
  stage=maps.get(key,{}).get('Stages',[{}])[0]
  color=stage.get('baseColorFactor',[.055]*3)[:3]
  rough=stage.get('roughnessFactor',.46);metal=stage.get('metallicFactor',.12)
  file=png.get(Path(stage.get('baseColorMap','')).name.lower())
  alpha=1
  if k=='body':color=pc['paints'][0]['baseColor'][:3];rough=.22;metal=.48;file=None
  if k=='forgedcarbon':file=carbon;rough=.23;metal=.35
  if k in wheelColors:color=[wheelColors[k]]*3;rough=.74 if k=='tire' else .26;metal=.05 if k=='tire' else .72
  if k in ['blackpaint','trimbody','mansory_trimcolor','ext_trimbody','blackwindow']:color=[.012]*3;rough=.22
  if k in ['int_leather','leather','int_seat_texture']:color=[.61,.60,.56]
  if k.startswith('taillights_') and 'plastic' not in k and 'reverse' not in k:color=[.55,.005,.008]
  if 'glass' in k or k=='sunroof':
   alpha=.24 if 'lightglass' in k or 'headlight' in k else .52
   color=[.014,.023,.035];rough=.09;metal=.18
   if 'taillight' in k:color=[.16,.002,.003]
   m['alphaMode']='BLEND'
  if k in ['net','perforate']:m['alphaMode']='MASK';m['alphaCutoff']=.4
  if k in ['headlight_L','headlight_R']:color=[1]*3
  if k.startswith('headlight_low'):m['emissiveFactor']=[.8,.88,1]
  if k.startswith('taillights_run'):m['emissiveFactor']=[.45,.002,.001]
  pbr=dict(baseColorFactor=[max(0,min(1,x)) for x in color]+[alpha],metallicFactor=min(1,metal),roughnessFactor=max(.08,min(1,rough)))
  if file:pbr['baseColorTexture']=texture(file)
  m['pbrMetallicRoughness']=pbr
 print('textures',len(textures),[f.name for f in textures])
print('triangles',total,'nodes',len(g['nodes']))
g['buffers']=[dict(byteLength=len(buf))]
h=json.dumps(g,separators=(',',':'),allow_nan=False).encode()
h+=b' '*(-len(h)%4)
with open('controls.glb' if controls else 'Mansory.glb','wb') as f:
 f.write(struct.pack('<4sIII4s',b'glTF',2,28+len(h)+len(buf),len(h),b'JSON'))
 f.write(h);f.write(struct.pack('<I4s',len(buf),b'BIN\0'));f.write(buf)
