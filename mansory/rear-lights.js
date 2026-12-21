// Black Crystal Red. The test viewer supplies the installed car and studio.
function createRearLights(T, car, phone) {
  const clamp = x => Math.max(0,Math.min(1,x));
  const metal=(color,metalness=.6,roughness=.27)=>new T.MeshStandardMaterial({color,metalness,roughness,envMapIntensity:.26});
  const lens=new T.MeshPhysicalMaterial({color:0x16030b,opacity:.22,transparent:true,depthWrite:false,clearcoat:1,clearcoatRoughness:.12,roughness:.2,envMapIntensity:.25});
  // Fine fluting changes the reflected studio highlights on the smoked cover.
  if(!phone)lens.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float ripple=sin(1300.*vViewPosition.x);
      normal=normalize(normal+vec3(.012*ripple,0.,0.));
    `);
  };
  const housing=metal(0x211924,.87,.2);
  const level={value:1}, sweep={value:1}, wave={value:-1};
  const signals=[],reverse=[],brakes=[];
  function led(type) {
    const mat=metal(0x380008,.3,.31);
    mat.customProgramCacheKey=()=>type;
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{level,sweep,wave});
      s.vertexShader='attribute vec3 lampPosition; varying vec3 carPos;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ncarPos=lampPosition;');
      s.fragmentShader='varying vec3 carPos; uniform float level,sweep,wave;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
        float z=abs(carPos.z);
        float dist=${type==='bar'?'z':'max(z,.56)+max(0.,carPos.y-.885)*1.3'};
        float activeLED=smoothstep(dist,dist+.054,sweep);
        float highlight=1.-smoothstep(.0,.14,abs(wave-z));
        vec3 red=vec3(1.,.002,.016);
        totalEmissiveRadiance=red*level*activeLED*(.87+.13*cos(78.*z)+highlight*1.9);
        totalEmissiveRadiance+=vec3(.24,.085,.04)*highlight*level*activeLED;
      `);
    };
    return mat;
  }
  const bar=led('bar');

  function install(o,key,n) {
    const tail=key.startsWith('P_taillight');
    if(!tail && key!=='P_trunk')return;
    const box=new T.Box3().setFromObject(o);
    if(n==='glass_red')o.material=lens;
    else if(n==='tailbar'||(!tail&&n==='glass_red_Illum'))o.material=bar;

    else if(tail&&['glass_red_Illum','glass_orange','glass_clear'].includes(n)){
      const m=o.material=metal(n==='glass_clear'?0x808089:0x230106,.32,.22);
      if(n==='glass_orange'){
        m.emissive.setHex(0xff6700);
        const side=box.min.z<0?'left':'right';
        const progress={value:0};
        signals.push({side,progress});
        m.onBeforeCompile=s=>{
          s.uniforms.progress=progress;
          s.vertexShader='attribute vec3 lampPosition; varying float lateral;\n'+s.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nlateral=abs(lampPosition.z);');
          s.fragmentShader='varying float lateral;uniform float progress;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',
            'totalEmissiveRadiance*=smoothstep(lateral,lateral+.024,progress);');
        };
      } else if(n==='glass_clear'){m.emissive.setHex(0xdfefff);reverse.push(m)}
      else {m.emissive.setHex(0xff0015);brakes.push(m)}
    } else if(tail&&n==='reflect')o.material=housing;

    // Keep the sweep anchored to the closed car even when the hatch or X-ray rig moves.
    if(o.material===bar || n==='glass_orange'){
      const pos=o.geometry.attributes.position;
      const points=new Float32Array(pos.count*3);
      const v=new T.Vector3();
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).multiplyScalar(pos.normalized?1/32767:1);
        v.applyMatrix4(o.matrixWorld).toArray(points,i*3);
      }
      o.geometry.setAttribute('lampPosition',new T.BufferAttribute(points,3));
    }
  }
  const tex=document.createElement('canvas');tex.width=tex.height=128;
  const ctx=tex.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [r,a] of [[0,1],[.28,.53],[.65,.1],[1,0]])grad.addColorStop(r,'rgba(255,255,255,'+a+')');
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(tex),spills=[];
  function pool(x,z,w,h,color){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,color,transparent:true,depthWrite:false,blending:color?T.AdditiveBlending:T.NormalBlending}));
    mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.002,z);car.add(mesh);return mesh;
  }
  for(const side of [-1,1]){
    const floor=pool(-2.62,side*.62,1.35,.88,0xff0015);
    const light=phone?null:new T.PointLight(0xff0012,0,1.1,2);
    if(light){light.position.set(-2.62,.78,side*.56);car.add(light)}
    spills.push({floor,light,side});
  }
  const halos=[],hatchGlow=new T.Group();
  if(!phone)for(let i=-16;i<=16;i++){
    const z=i*.045;
    const glow=new T.Sprite(new T.SpriteMaterial({map,color:0xff0019,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
    // Only the inner 1.10 m belongs to the moving tailgate. Follow the
    // curved lens, not the old body's straight line across the cargo opening.
    const center=Math.abs(z)<.55;
    glow.position.set(-2.365+.38*z*z,.846,z);
    glow.scale.set(.30,.145,1);
    (center?hatchGlow:car).add(glow);
    halos.push(glow);
  }

  let mode='running', started=0;
  const buttons=document.querySelectorAll('[data-rear-mode]');
  function select(name){
    mode=name;
    started=performance.now();
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.rearMode===mode));
  }
  for(const b of buttons)b.onclick=()=>select(b.dataset.rearMode);
  function update(now, viewing, sinceStart, signal, showSpill){
    const t=viewing ? Math.max(0,(now-started)/1000) : Math.max(0,sinceStart);
    const current=viewing ? mode : 'welcome';
    const welcome=current==='welcome',home=current==='home',stop=current==='brake',back=current==='reverse';
    const time=home?clamp((3-t)/1.7):welcome?clamp(t/1.65):1;
    level.value=(current==='off'?0:home?time:1)*(stop?1.45:1);
    sweep.value=time;
    wave.value=welcome?(t-1.64)*.9:home?(1.3-t)*.9:-1;
    for(const m of brakes)m.emissiveIntensity=stop ? 1.45 : .13*level.value*clamp((time-.7)*4);
    for(const m of reverse)m.emissiveIntensity=back?3:0;
    const phase=(t%.92)/.92;
    const blinking=side=>!viewing ? signal>0 : (current===side||current==='hazard')&&phase<.66;
    for(const {side,progress} of signals)progress.value=blinking(side) ? .32+(viewing?clamp(phase*2):signal)*.49 : 0;
    for(const {floor,light,side} of spills){
      const amber=blinking(side<0?'left':'right');
      floor.material.color.setHex(amber?0xff5300:back?0xe7f2ff:0xff0015);
      floor.material.opacity=Number(showSpill)*(stop?.44:.24)*level.value*clamp((time-.34)*2);
      if(light){light.color.copy(floor.material.color);light.intensity=floor.material.opacity*1.8}
    }
    for(const g of halos)g.material.opacity=Number(showSpill)*.115*level.value*clamp(12*(time-Math.abs(g.position.z)));

    if(viewing && welcome && t>=2.85)select('running');
    if(viewing && home && t>=3)select('off');
    return level.value*time;
  }
  return {install,select,update,lens,hatchGlow};
}
