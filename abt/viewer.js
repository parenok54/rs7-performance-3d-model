const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const status = $('status');
const T = window.THREE;
const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true});
renderer.outputEncoding = T.sRGBEncoding;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
const scene = new T.Scene(), camera = new T.PerspectiveCamera(32,1,0.4,30);
// Photographed studio reflections. The dark stage is drawn separately.
const studioPixels = Uint8Array.from(atob(studioLight.rgbe), c => c.charCodeAt(0));
const studioMap = new T.DataTexture(studioPixels, studioLight.width, studioLight.height, T.RGBAFormat);
studioMap.encoding = T.RGBEEncoding;
studioMap.mapping = T.EquirectangularReflectionMapping;
studioMap.flipY = true;
studioMap.needsUpdate = true;
const pmrem = new T.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(studioMap).texture;
studioMap.dispose();

// Broad light banks with a narrow bright edge give the lacquer a continuous
// reflection as the camera travels along the doors and across the bonnet.
function lacquerLighting() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#07080a';
  ctx.fillRect(0, 0, 1024, 512);
  function bank(x, y, width, height, tint, edge = '#ffffff') {
    const light = ctx.createLinearGradient(0, y, 0, y + height);
    light.addColorStop(0, '#07080a');
    light.addColorStop(0.72, tint);
    light.addColorStop(0.91, edge);
    light.addColorStop(1, '#07080a');
    ctx.fillStyle = light;
    ctx.fillRect(x, y, width, height);
  }
  bank(0, 30, 1024, 78, '#465163', '#94a4bb');
  bank(80, 146, 352, 68, '#71829a');
  bank(592, 146, 352, 68, '#71829a');
  bank(0, 177, 56, 42, '#454b56', '#7b8390');
  bank(968, 177, 56, 42, '#454b56', '#7b8390');
  bank(456, 177, 112, 42, '#454b56', '#7b8390');
  bank(0, 269, 1024, 36, '#282e39', '#484e5a');
  const panel = new T.CanvasTexture(canvas);
  panel.mapping = T.EquirectangularReflectionMapping;
  const lighting = pmrem.fromEquirectangular(panel).texture;
  panel.dispose();
  return lighting;
}
const lacquerMap = lacquerLighting();
pmrem.dispose();

// ---------- Lights ----------
scene.add(new T.HemisphereLight(0xd5dee9, 0x171819, 0.49));
const key = new T.DirectionalLight(0xfff8f0, 0.95);
scene.add(key);
const rim = new T.SpotLight(0xc1cce2, 1.45, 30, 0.6, 0.8);
rim.position.set(-7, 3, -6); scene.add(rim);
const rim2 = new T.SpotLight(0xffffff, 1.15, 30, 0.5, 0.7);
rim2.position.set(7, 2.5, -5); scene.add(rim2);
const paint = new T.MeshPhysicalMaterial({
  color: 0x020203, metalness: 0.51, roughness: 0.29,
  clearcoat: 1, clearcoatRoughness: 0.09, envMap: lacquerMap, envMapIntensity: 1.48,
});
key.position.set(4,9,5);
paint.side = T.DoubleSide;
const finish = (color,metalness,roughness,extra={}) =>
  new T.MeshStandardMaterial({color,metalness,roughness,side:T.FrontSide,...extra});
const trim = finish(0x08090c,.45,.36), glass = finish(0x101725,.45,.13,{transparent:true,opacity:.74,depthWrite:false});
const rubber = finish(0x08080a,.04,.76), alloy = finish(0x1e2024,.85,.26);
const red = finish(0x550006,.35,.25,{emissive:0x840004});
const led = finish(0xaabacc,.65,.16,{emissive:0x768392});
function material(n) {
  if(n==='remap_body') return paint;
  if(/steklo|Matte__664E4/.test(n)) return glass;
  if(/shader_rear|shader_brake|vehiclelight|Matte__66780/.test(n)) return red;
  if(/nlightsf|rs7_turn|Matte__FF008/.test(n)) return led;
  if(n==='material_30') return rubber;
  if(/material_24|Matte__FF333|lights__spec|rs710/.test(n)) return alloy;
  return trim;
}
const shade = document.createElement('canvas');
shade.width=shade.height=256;
const ctx=shade.getContext('2d'), grad=ctx.createRadialGradient(128,128,0,128,128,128);
grad.addColorStop(0,'#000');grad.addColorStop(.66,'#000d');grad.addColorStop(1,'#0000');
ctx.fillStyle=grad;ctx.fillRect(0,0,256,256);
const shadow=new T.Mesh(new T.PlaneGeometry(6.6,2.75),new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false}));
shadow.rotation.x=-Math.PI/2;scene.add(shadow);

let car, mode, busy=false, dirty=true, yaw=.8, pitch=.18, zoom=1;
let trial=null, prev=0, frames=0;
const results={};
const loader=new T.GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
function controls() {
  for(const id of ['mobile','full']) {
    $(id).setAttribute('aria-pressed',String(id===mode));
    $(id).disabled=busy||!!trial;
  }
  $('run').disabled=busy||!car;
  $('run').textContent=trial?'Стоп':'Тест 10 с';
}
async function load(id) {
  if(busy||trial||mode===id)return;
  busy=true;controls();status.textContent='Загрузка модели…';
  try {
    const res=await fetch(id+'.glb');
    if(!res.ok) throw Error(res.status);
    const data=await res.arrayBuffer();
    const gltf=await new Promise((ok,fail)=>loader.parse(data,'',ok,fail));
    const group=new T.Group();group.add(gltf.scene);
    group.rotation.y=Math.PI/2;
    group.updateMatrixWorld(true);
    const box=new T.Box3().setFromObject(group), size=box.getSize(new T.Vector3());
    const center=box.getCenter(new T.Vector3());
    const scale=5/size.x;
    group.scale.setScalar(scale);
    group.position.set(-center.x,-box.min.y,-center.z).multiplyScalar(scale);
    let count=0;
    group.traverse(o=>{
      if(!o.isMesh)return;
      count+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
      const m=o.material;o.material=material(m.name);m.dispose();
    });
    if(car){scene.remove(car);car.traverse(o=>o.geometry?.dispose());}
    scene.add(group);car=group;mode=id;dirty=true;
    $("metric").textContent=(results[id]||'—')+' FPS';
    $('stats').textContent=count.toLocaleString('ru')+' треуг.  ·  '+(data.byteLength/1e6).toFixed(2)+' МБ';
    status.textContent='Вращайте пальцем · Масштаб двумя пальцами';
  } catch(e){console.error(e);status.textContent='Ошибка загрузки. Повторите выбор модели.';}
  busy=false;controls();
}
function stop() {
  if(!trial)return;
  trial=null;controls();status.textContent='Тест остановлен';dirty=true;
}
function preset(angle){stop();yaw=angle;pitch=.18;zoom=1;dirty=true;}
$('front').onclick=()=>preset(.8);
$('side').onclick=()=>preset(Math.PI/2);
$('back').onclick=()=>preset(Math.PI-.8);
for(const id of ['full','mobile']) $(id).onclick=()=>load(id);
$('run').onclick=()=>{
  if(trial)return stop();
  preset(.8);trial={start:null,n:0};controls();status.textContent='Подготовка…';
};
const touches=new Map();
const gap=()=>{const [a,b]=touches.values();return Math.hypot(a.x-b.x,a.y-b.y);};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
canvas.onpointerdown=e=>{stop();canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,e);};
canvas.onlostpointercapture=e=>touches.delete(e.pointerId);
canvas.onpointermove=e=>{
  const last=touches.get(e.pointerId);if(!last)return;
  const before=touches.size===2?gap():0;
  touches.set(e.pointerId,e);
  if(before)zoom=clamp(zoom*gap()/before,.75,2.7);
  else {yaw-=(e.x-last.x)*.009;pitch=clamp(pitch+(e.y-last.y)*.006,.035,1.25);}
  dirty=true;
};
canvas.onwheel=e=>{stop();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.75,2.7);dirty=true;};
function resize(){
  stop();delete results.full;delete results.mobile;
  const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;
  renderer.setPixelRatio(Math.min(Math.max(1.5,devicePixelRatio),2,Math.sqrt(1100000/(w*h))));
  renderer.setSize(w,h,false);
  camera.aspect=w/h;
  camera.fov=2*Math.atan(Math.max(.28,.33/camera.aspect))*180/Math.PI;
  camera.updateProjectionMatrix();dirty=true;
}
canvas.style.width='100%';canvas.style.height='100%';
window.addEventListener('resize',resize);resize();
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
function draw(now){
  requestAnimationFrame(draw);
  if(!car||(!trial&&!dirty))return;
  if(trial){
    if(trial.start===null){trial.start=prev=now;frames=0;}
    const elapsed=now-trial.start;
    yaw=.8+Math.PI*2*Math.min(1,elapsed/10000);
    if(elapsed>=10000){
      results[mode]=(1000*trial.n/elapsed).toFixed(1);
      $('metric').textContent=results[mode]+' FPS';
      status.textContent='Лёгкая '+(results.mobile||'—')+'  ·  Полная '+(results.full||'—')+' FPS';
      trial=null;controls();
    }else{
      trial.n++;frames++;
      status.textContent='Облёт · '+Math.ceil((10000-elapsed)/1000)+' с';
      if(now-prev>=600){$('metric').textContent=Math.round(1000*(frames-1)/(now-prev))+' FPS';prev=now;frames=1;}
    }
  }
  const radius=8.65/zoom;
  camera.position.set(Math.cos(yaw)*Math.cos(pitch)*radius,.68+Math.sin(pitch)*radius,Math.sin(yaw)*Math.cos(pitch)*radius);
  camera.lookAt(0,.68,0);
  renderer.render(scene,camera);dirty=false;
}
requestAnimationFrame(draw);
load('mobile');
