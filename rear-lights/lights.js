'use strict';
const intro=document.querySelector('#intro');
async function start() {
  const T=THREE, canvas=document.querySelector('canvas');
  const phone=matchMedia('(pointer:coarse), (max-width:760px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,phone?1.45:2));
  renderer.outputEncoding=T.sRGBEncoding;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(30,1,.035,22);
  const [gltf]=await loadRS7([{url:phone?'../car_c8v3_lite.js':'../car_c8v3.js',wrapped:true,bytes:phone?6305394:9664126}]);
  const root=gltf.scene,wrap=new T.Group();wrap.add(root);
  const box = new T.Box3(), sz = new T.Vector3(), ctr = new T.Vector3();
  wrap.updateMatrixWorld(true); box.setFromObject(wrap); box.getSize(sz);
  if (sz.z > sz.x) wrap.rotation.y = PI / 2;
  wrap.updateMatrixWorld(true);
  // rear lights should end up at -x
  const rl = new T.Box3(); let hasRL = false;
  root.traverse(o => { if (/^P_taillight/.test(o.name) || (o.isMesh && o.material && /r_lights/.test(o.material.name))) { rl.expandByObject(o); hasRL = true; } });
  box.setFromObject(wrap); box.getCenter(ctr);
  if (hasRL) { const c = new T.Vector3(); rl.getCenter(c); if (c.x > ctr.x) { wrap.rotation.y += PI; wrap.updateMatrixWorld(true); } }
  box.setFromObject(wrap); box.getSize(sz);
  wrap.scale.setScalar(5.0 / Math.max(sz.x, sz.z));
  wrap.updateMatrixWorld(true); box.setFromObject(wrap); box.getCenter(ctr);
  wrap.position.set(-ctr.x, -box.min.y, -ctr.z);
  wrap.updateMatrixWorld(true);
  const studioPixels = Uint8Array.from(atob(studioLight.rgbe), c => c.charCodeAt(0));
  const studioMap = new T.DataTexture(studioPixels, studioLight.width, studioLight.height, T.RGBAFormat);
  studioMap.encoding = T.RGBEEncoding;
  studioMap.mapping = T.EquirectangularReflectionMapping;
  studioMap.flipY = true;
  studioMap.needsUpdate = true;
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(studioMap).texture;
  studioMap.dispose();
  pmrem.dispose();
  scene.add(wrap);
  const key=new T.DirectionalLight(0xd2dcff,.34);
  key.position.set(1,6,2);
  scene.add(key,new T.HemisphereLight(0xe8edff,0x382937,.29));
  const metal=(color,metalness=.6,roughness=.27)=>new T.MeshStandardMaterial({color,metalness,roughness,envMapIntensity:.26});
  const paint=new T.MeshPhysicalMaterial({color:0x11131a,metalness:.6,roughness:.26,clearcoat:.42,clearcoatRoughness:.19,envMapIntensity:.165});
  const trim=metal(0x101015,.25,.46), chrome=metal(0xaaaaae,.92,.2);
  const lens=new T.MeshPhysicalMaterial({transparent:true,depthWrite:false,clearcoat:1,clearcoatRoughness:.12,roughness:.2,envMapIntensity:.25});
  // Fine fluting changes the reflected studio highlights on the smoked cover.
  if(!phone)lens.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float ripple=sin(1300.*vViewPosition.x);
      normal=normalize(normal+vec3(.012*ripple,0.,0.));
    `);
  };
  const housing=metal(0x35323c,.87,.2);
  const level={value:1}, sweep={value:1}, wave={value:-1}, pattern={value:0};
  const signals=[],reverse=[],brakes=[];
  function led(type) {
    const mat=metal(0x380008,.3,.31);
    mat.customProgramCacheKey=()=>type;
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{level,sweep,wave,pattern});
      s.vertexShader='varying vec3 carPos;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ncarPos=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader='varying vec3 carPos; uniform float level,sweep,wave,pattern;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
        float z=abs(carPos.z);
        float dist=${type==='bar'?'z':'max(z,.56)+max(0.,carPos.y-.885)*1.3'};
        float activeLED=smoothstep(dist,dist+.054,sweep);
        float highlight=1.-smoothstep(.0,.14,abs(wave-z));
        float cell=fract((z-(carPos.y-.88)*.54)*26.);
        float mask=pattern>1.5 ? .055+.945*smoothstep(.06,.12,min(cell,1.-cell)) : 1.;
        vec3 red=pattern<.5 ? vec3(1.,.024,.006) : vec3(1.,.002,.016);
        totalEmissiveRadiance=red*level*activeLED*mask*(.87+.13*cos(78.*z)+highlight*1.9);
        totalEmissiveRadiance+=vec3(.24,.085,.04)*highlight*level*activeLED;
      `);
    };
    return mat;
  }
  const bar=led('bar'),upper=led('upper');
  root.traverse(o=>{
    if(!o.isMesh)return;
    const n=o.material.name, tail=o.parent.name.startsWith('P_taillight');
    const box=new T.Box3().setFromObject(o);
    if(box.min.x>1.5){o.visible=false;return}
    if(n==='glass_red' && (tail||o.parent.name.startsWith('P_trunk')))o.material=lens;
    else if(n==='tailbar'||(!tail&&n==='glass_red_Illum'))o.material=bar;
    else if(tail&&n==='glass_red_Illum'&&box.max.y>.86)o.material=upper;
    else if(tail&&['glass_red_Illum','glass_orange','glass_clear'].includes(n)){
      const m=o.material=metal(n==='glass_clear'?0x808089:0x230106,.32,.22);
      if(n==='glass_orange'){
        m.emissive.setHex(0xff6700);
        const side=box.min.z<0?'left':'right';
        const progress={value:0};
        signals.push({side,progress});
        m.onBeforeCompile=s=>{
          s.uniforms.progress=progress;
          s.vertexShader='varying float lateral;\n'+s.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nlateral=abs((modelMatrix*vec4(transformed,1.)).z);');
          s.fragmentShader='varying float lateral;uniform float progress;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',
            'totalEmissiveRadiance*=smoothstep(lateral,lateral+.024,progress);');
        };
      } else if(n==='glass_clear'){m.emissive.setHex(0xdfefff);reverse.push(m)}
      else {m.emissive.setHex(0xff0103);brakes.push(m)}
    } else if(tail&&n==='reflect')o.material=housing;
    else if(n==='carpaint')o.material=paint;
    else if(['chrome','silver','rimBright'].includes(n)||n==='glass_clear')o.material=chrome;
    else o.material=trim;
  });
  // Additive light spill and contact shadow share a soft radial falloff.
  const tex=document.createElement('canvas');tex.width=tex.height=128;
  const ctx=tex.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [r,a] of [[0,1],[.28,.53],[.65,.1],[1,0]])grad.addColorStop(r,'rgba(255,255,255,'+a+')');
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(tex),spills=[];
  function pool(x,z,w,h,color){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,color,transparent:true,depthWrite:false,blending:color?T.AdditiveBlending:T.NormalBlending}));
    mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.002,z);scene.add(mesh);return mesh;
  }
  pool(-.65,0,6,4,0);
  for(const z of [-.83,.83])pool(-1.54,z,1.15,.53,0);
  for(const side of [-1,1]){
    const floor=pool(-2.62,side*.62,1.35,.88,0xff0015);
    const light=phone?null:new T.PointLight(0xff0012,0,1.1,2);
    if(light){light.position.set(-2.62,.78,side*.56);scene.add(light)}
    spills.push({floor,light,side});
  }
  const halos=[];
  if(!phone)for(let i=-16;i<=16;i++){
    const z=i*.045;
    const glow=new T.Sprite(new T.SpriteMaterial({map,color:0xff0019,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
    glow.position.set(-2.46+.38*z*z,.877,z);glow.scale.set(.32,.17,1);
    scene.add(glow);halos.push(glow);
  }
  let mode,started,view,angle,zoom,tilt,dirty=true;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function controls(id,initial,change){
    const group=document.getElementById(id);
    function choose(value){
      for(const b of group.children)b.setAttribute('aria-pressed',b.dataset.id===value);
      change(value);dirty=true;
    }
    group.onclick=e=>{if(e.target.dataset.id)choose(e.target.dataset.id)};
    choose([...group.children].some(b=>b.dataset.id===initial)?initial:'crystal');
    return choose;
  }
  controls('styles',new URLSearchParams(location.search).get('style'),name=>{
    pattern.value=['oem','crystal','oled'].indexOf(name);
    lens.color.setHex([0xa00813,0x16030b,0x240211][pattern.value]);
    lens.opacity=[.41,.22,.15][pattern.value];
    housing.color.setHex([0xbb7777,0x211924,0x24151b][pattern.value]);
    const url=new URL(location.href);url.searchParams.set('style',name);history.replaceState(null,'',url);
  });
  controls('views','rear',id=>{
    view=id==='rear'?0:id==='left'?-1:1;angle=view*.33;zoom=1;tilt=view?.06:.102;
  });
  const chooseMode=controls('modes','running',id=>{mode=id;started=performance.now()});
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
  const touches=new Map();
  function distance(){
    const [a,b]=touches.values();return Math.hypot(a.x-b.x,a.y-b.y);
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,e)};
  canvas.onlostpointercapture=e=>touches.delete(e.pointerId);
  canvas.onpointermove=e=>{
    const prev=touches.get(e.pointerId);if(!prev)return;
    dirty=true;
    const pinch=touches.size===2?distance():0;
    touches.set(e.pointerId,e);
    if(pinch)zoom=clamp(zoom*distance()/pinch,.78,2.6);
    else {
      angle=clamp(angle+(e.x-prev.x)*.005,-.94,.94);
      tilt=clamp(tilt+(e.y-prev.y)*.003,-.11,.55);
    }
  };
  canvas.onwheel=e=>{e.preventDefault();dirty=true;zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.78,2.6)};
  new ResizeObserver(resize).observe(canvas);
  function resize(){
    dirty=true;
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    camera.aspect=canvas.clientWidth/canvas.clientHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  function render(now){
    const t=Math.max(0,(now-started)/1000);
    const welcome=mode==='welcome',home=mode==='home',stop=mode==='brake',back=mode==='reverse';
    const time=home?clamp((3-t)/1.7):welcome?clamp(t/1.65):1;
    level.value=(mode==='off'?0:home?time:1)*(stop?1.45:1);
    sweep.value=time;
    wave.value=welcome?(t-1.64)*.9:home?(1.3-t)*.9:-1;
    for(const m of brakes)m.emissiveIntensity=stop?3:.13*level.value*clamp((time-.7)*4);
    for(const m of reverse)m.emissiveIntensity=back?3:0;
    const phase=(t%.92)/.92;
    const blinking=side=>(mode===side||mode==='hazard')&&phase<.66;
    for(const {side,progress} of signals)progress.value=blinking(side)?.32+clamp(phase*2)*.49:0;
    for(const {floor,light,side} of spills){
      const amber=blinking(side<0?'left':'right');
      floor.material.color.setHex(amber?0xff5300:back?0xe7f2ff:0xff0015);
      floor.material.opacity=(stop?.44:.24)*level.value*clamp((time-.34)*2);
      if(light){light.color.copy(floor.material.color);light.intensity=floor.material.opacity*1.8}
    }
    for(const g of halos)g.material.opacity=.115*level.value*clamp(12*(time-Math.abs(g.position.z)));
    const height=Math.max(view?.40:1.83,(view?.69:2.13)/camera.aspect)/zoom;
    const radius=height/(2*Math.tan(Math.PI/12));
    const focus=new T.Vector3(view?-2.32:-2.15,(view?.87:.77)-height*.062,.56*view);
    camera.position.copy(focus).add(new T.Vector3(-Math.cos(angle)*Math.cos(tilt),Math.sin(tilt),Math.sin(angle)*Math.cos(tilt)).multiplyScalar(radius));
    camera.lookAt(focus);
    renderer.render(scene,camera);
    if(welcome&&t>=2.85)chooseMode('running');
    if(home&&t>=3)chooseMode('off');
  }
  render(performance.now());
  intro.hidden=true;
  chooseMode(reduced?'running':'welcome');
  function frame(now){
    if(dirty||['welcome','home','left','right','hazard'].includes(mode)){
      dirty=false;
      render(now);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch(error=>{
  console.error(error);
  intro.innerHTML='Не удалось загрузить 3D. Проверь подключение и поддержку WebGL.<button>Повторить</button>';
  intro.querySelector('button').onclick=()=>location.reload();
});
