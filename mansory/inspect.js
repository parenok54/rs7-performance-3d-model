// Isolate an assembly without reparenting the animated car or loading a second model.
function createComponentViewer(T, car, floor, camera, canvas, target, mirror, dragXray, render) {
  const byId = id => document.getElementById(id);
  const controls = byId('component'), stage = canvas;
  const list = byId('componentList'), hint = byId('pickHint');
  const catalog = new Map(), owners = new Map();
  const names = {
    shell:'Body shell', roof:'Roof', hood:'Hood', trunk:'Tailgate',
    windshield:'Windscreen', doorF:'Front door', doorR:'Rear door',
    fender:'Fender', sill:'Side skirt', fbumper:'Front bumper', rbumper:'Rear bumper',
    headlight:'Headlight', taillight:'Rear light', interior:'Cabin'
  };
  function addTree(node, name) {
    name = node.userData.assembly || name;
    if (node.name.startsWith('Carbon-ceramic')) name = name.replace('wheel','brake disc');
    if (node.userData.panelMaterial==='caliper') name = name.replace('wheel','caliper');
    if(node.isMesh && name.startsWith('Headlight')){
      // The donor headlamp node also includes detached lower bumper trim.
      const bounds=new T.Box3().setFromObject(node);
      if(bounds.min.y<.60) name=name.replace('Headlight','Bumper trim');
    }
    if ((node.isMesh || node.isLine) && node.geometry.attributes.position && node.geometry.index?.count!==0) {
      if (!catalog.has(name)) catalog.set(name,[]);
      catalog.get(name).push(node);
      owners.set(node,name);
    }
    for(const child of node.children) addTree(child,name);
  }
  function register(parts, drivetrain, labels, spoiler) {
    if (spoiler) spoiler.pivot.userData.assembly='Active spoiler';
    addTree(drivetrain,'V8 engine');
    for (const [id,root] of Object.entries(parts)) {
      const key=id.replace(/^m_/,'');
      const base=key.replace(/[LR]$/,'');
      const side=key===base?'':key.endsWith('L')?' · left':' · right';
      addTree(root,(names[base] || base)+side);
    }
    // The mod exposes a single detailed upper assembly, not individual turbos.
    const upper=catalog.get('Engine upper');
    const block=catalog.get('V8 engine');
    if (upper) {
      catalog.set('V8 engine',[...upper,...catalog.get('V8 block')]);
      catalog.set('Studio V8 (schematic)',block);
      for (const key of ['Intake','Engine cover','Twin turbochargers','Accessory drive','Starter-generator','Engine bay trim']) {
        catalog.set(key+' (schematic)',catalog.get(key));
        catalog.delete(key);
      }
    } else {
      catalog.set('V8 block',block);
      catalog.set('V8 engine',[
        ...block,...catalog.get('Intake'),...catalog.get('Engine cover'),
        ...catalog.get('Twin turbochargers'),...catalog.get('Accessory drive'),
        ...catalog.get('Starter-generator')
      ]);
    }
    for(const name of catalog.keys())list.add(new Option(name,name));
    for(const {el,assembly} of labels) {
      el.querySelector('button').onclick=()=>show(assembly);
    }
  }

  // r128 reads the raw signed shorts on the CPU. Give the picking mesh a
  // scaled transform and independent bounds, leaving the GPU buffers intact.
  const raw = new WeakMap(), ray = new T.Raycaster();
  const proxy = new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({side:T.DoubleSide}));
  function prepare(source) {
    const geometry=source.geometry, pos=geometry.attributes.position;
    if(!raw.has(geometry)){
      const shape=new T.BufferGeometry();
      shape.setAttribute('position',pos);
      shape.setIndex(geometry.index);
      raw.set(geometry,shape);
    }
    proxy.geometry=raw.get(geometry);
    proxy.matrixWorld.copy(source.matrixWorld);
    if(pos.normalized){
      const scale=1/(pos.array instanceof Int16Array?32767:65535);
      proxy.matrixWorld.scale(new T.Vector3(scale,scale,scale));
    }
    return proxy;
  }
  function pick(x,y) {
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera({x:2*(x-rect.left)/rect.width-1,y:1-2*(y-rect.top)/rect.height},camera);
    let winner;
    ray.far=camera.far;
    for(const [source,name] of owners) {
      if(!source.isMesh || source.isInstancedMesh)continue;
      let ancestor=source;
      while(ancestor && ancestor.visible)ancestor=ancestor.parent;
      if(ancestor)continue;
      const hits=ray.intersectObject(prepare(source),false);
      if(hits.length && hits[0].distance<ray.far){
        ray.far=hits[0].distance;
        winner=name;
      }
    }
    if(winner)show(winner);
  }
  let enabled=false, tap;
  canvas.addEventListener('pointerdown',e=>{
    if(active || !enabled || !e.isPrimary || e.button!==0)return;
    tap={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(tap?.id!==e.pointerId || active)return;
    const dx=e.clientX-tap.x, dy=e.clientY-tap.y;
    if(!tap.moved && Math.hypot(dx,dy)<6)return;
    tap.moved=true;
    dragXray(dx,e.pointerType==='touch'?0:dy);
    tap.x=e.clientX;
    tap.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture',e=>{
    if(tap?.id===e.pointerId)tap=null;
  });
  canvas.addEventListener('pointerup',e=>{
    if(tap?.id!==e.pointerId)return;
    if(!active && enabled && !tap.moved && Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<6)
      pick(e.clientX,e.clientY);
    tap=null;
  });

  // Keep the live scene and camera. Hold the exploded pose until the flight back ends.
  const start=new T.Vector3(), center=new T.Vector3(), aim=new T.Vector3();
  const entry=new T.Quaternion(), orbit=new T.Quaternion();
  const horizontal=new T.Vector3(1,0,0), vertical=new T.Vector3(0,1,0);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let active=false, returning=false, pending='', progress=0, last=0;
  let radius=1, zoom=1, dirty=true, width=0, height=0;
  let originalZoom, originalNear, originalStrength, previousFocus;
  const records=[], parents=new Map(), fades=new Map();
  const variants=new WeakMap();

  // Paint, glass and trim are shared across panels. Only the other parts
  // receive a transparent variant, preserving the selected mesh's finish.
  function fading(material){
    let copy=variants.get(material);
    if(!copy){
      copy=material.clone();
      copy.onBeforeCompile=material.onBeforeCompile;
      copy.customProgramCacheKey=material.customProgramCacheKey;
      copy.transparent=true;
      variants.set(material,copy);
    }
    fades.set(copy,material.opacity);
    return copy;
  }
  function isolate(members){
    const chosen=new Set(members);
    // The studio floor sits outside the car. Fade and restore it with the
    // other meshes so the orbit can pass below the ground plane.
    records.push({node:floor,selected:false,visible:floor.visible,own:floor.visible,material:floor.material});
    car.traverse(node=>{
      if(!node.material)return;
      const selected=chosen.has(node);
      let visible=true;
      for(let p=node;p;p=p.parent)if(!p.visible)visible=false;
      records.push({node,selected,visible,own:node.visible,material:node.material});
    });
    for(const node of members){
      for(let p=node.parent;p && p!==car;p=p.parent){
        if(!p.visible){parents.set(p,false);p.visible=true}
      }
    }
    for(const {node,selected,visible,material} of records){
      node.visible=visible;
      if(!selected && visible){
        node.material=Array.isArray(material)?material.map(fading):fading(material);
      }
    }
  }
  function restore(){
    for(const {node,own,material} of records){
      node.visible=own;
      node.material=material;
    }
    for(const [parent,visible] of parents)parent.visible=visible;
    records.length=0;
    parents.clear();
    fades.clear();
    mirror.value=originalStrength;
    camera.position.copy(start);
    camera.quaternion.copy(entry);
    camera.near=originalNear;
    camera.zoom=originalZoom;
    camera.clearViewOffset();
    camera.updateMatrixWorld();
  }
  function reset(){
    zoom=1;
    const name=list.value;
    const sign=name.includes('left')?-1:1;
    const direction=start.clone().sub(center);
    if(name.startsWith('Headlight'))direction.set(1,.17,sign*.54);
    else if(name.startsWith('Rear light'))direction.set(-1,.16,sign*.53);
    else if(name==='Rear bumper'||name==='Tailgate')direction.set(-1,.35,.37);
    else if(/left|right/.test(name))direction.set(.32,.17,sign);
    else if(name==='V8 engine')direction.set(1,1.16,.45);
    orbit.setFromRotationMatrix(new T.Matrix4().lookAt(direction,new T.Vector3(),vertical));
    dirty=true;
  }
  function show(name){
    const members=catalog.get(name);
    if(!members)return;
    if(active){
      pending=name;
      returning=true;
      return;
    }
    active=true;
    returning=false;
    last=performance.now();
    start.copy(camera.position);
    entry.copy(camera.quaternion);
    originalZoom=camera.zoom;
    originalNear=camera.near;
    originalStrength=mirror.value;
    list.value=name;
    const box=new T.Box3(), point=new T.Vector3();
    for(const source of members){
      // Fit only the referenced vertices of split panels.
      const mesh=prepare(source), pos=mesh.geometry.attributes.position, index=mesh.geometry.index;
      const count=index?index.count:pos.count;
      for(let i=0;i<count;i++){
        point.fromBufferAttribute(pos,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);
        box.expandByPoint(point);
      }
    }
    box.getCenter(center);
    radius=Math.max(.01,box.getSize(point).length()*.5);
    reset();
    isolate(members);
    if(controls.hidden){
      previousFocus=document.activeElement;
      controls.hidden=false;
      document.body.classList.add('focusing');
      byId('returnCar').focus({preventScroll:true});
    }
  }
  function back(){
    pending='';
    returning=true;
    touches.clear();
  }
  function draw(now){
    if(width!==canvas.clientWidth || height!==canvas.clientHeight){
      width=canvas.clientWidth;
      height=canvas.clientHeight;
      dirty=true;
    }
    if(!dirty && !returning && progress===1){last=now;return}
    dirty=false;
    const dt=T.MathUtils.clamp((now-last)/1000,0,.085);
    last=now;
    progress=reduced.matches ? (returning?0:1) :
      T.MathUtils.clamp(progress+dt*(returning?-1.2:1),0,1);
    if(returning && progress===0){
      restore();
      active=false;
      if(pending){
        const next=pending;
        pending='';
        show(next);
      } else {
        controls.hidden=true;
        document.body.classList.remove('focusing');
        previousFocus?.focus({preventScroll:true});
      }
      render(camera.position.distanceTo(target));
      return;
    }

    const smooth=T.MathUtils.smoothstep;
    const opacity=Math.pow(1-smooth(progress,0,.64),2);
    for(const [material,base] of fades)material.opacity=base*opacity;
    for(const {node,selected,visible} of records){
      node.visible=selected ? visible || opacity<.98 : visible && opacity>0;
    }
    mirror.value=originalStrength*opacity;

    // Start toward the actual hit, then orbit into the inspection angle
    // once intervening bodywork has cleared the view.
    const travel=smooth(progress,0,1);
    const turn=smooth(progress,.42,1);
    const span=Math.max(1,Math.min(width*.90,height*.65));
    const half=Math.atan(Math.tan(camera.fov*Math.PI/360)*span/height);
    const distance=T.MathUtils.lerp(start.distanceTo(target),radius/Math.sin(half),travel);
    aim.lerpVectors(target,center,travel);
    camera.quaternion.copy(entry).slerp(orbit,turn);
    camera.position.set(0,0,distance).applyQuaternion(camera.quaternion).add(aim);
    camera.zoom=T.MathUtils.lerp(originalZoom,zoom,travel);
    camera.near=T.MathUtils.lerp(originalNear,.003,travel);
    camera.setViewOffset(width,height,0,Math.min(30,height*.05)*travel,width,height);
    camera.updateMatrixWorld();
    render(distance);
  }
  function rotate(x,y){
    orbit.multiply(new T.Quaternion().setFromAxisAngle(vertical,-x));
    orbit.multiply(new T.Quaternion().setFromAxisAngle(horizontal,-y)).normalize();
    dirty=true;
  }
  function magnify(factor){
    zoom=T.MathUtils.clamp(zoom*factor,.5,5);
    dirty=true;
  }
  const touches=new Map();
  function gap(){
    const [a,b]=touches.values();
    return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  }
  stage.onpointerdown=e=>{
    if(!active || returning)return;
    stage.setPointerCapture(e.pointerId);
    touches.set(e.pointerId,e);
  };
  stage.onlostpointercapture=e=>touches.delete(e.pointerId);
  stage.onpointermove=e=>{
    const prev=touches.get(e.pointerId);
    if(!prev)return;
    const before=touches.size===2?gap():0;
    touches.set(e.pointerId,e);
    if(before) magnify(gap()/before);
    else if(touches.size===1){
      const rate=5/Math.min(stage.clientWidth,stage.clientHeight);
      rotate((e.clientX-prev.clientX)*rate,(e.clientY-prev.clientY)*rate);
    }
  };
  stage.onwheel=e=>{if(!active)return;e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))};
  window.addEventListener('keydown',e=>{
    if(!active || document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){back();return}
    if(e.target===list)return;
    const actions={ArrowLeft:()=>rotate(-.2,0),ArrowRight:()=>rotate(.2,0),
      ArrowUp:()=>rotate(0,-.2),ArrowDown:()=>rotate(0,.2),
      '+':()=>magnify(1.2),'-':()=>magnify(1/1.2)};
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]()}
  });
  byId('smallerPart').onclick=()=>magnify(1/1.2);
  byId('largerPart').onclick=()=>magnify(1.2);
  byId('resetPart').onclick=reset;
  byId('returnCar').onclick=back;
  byId('browseComponents').onclick=()=>show('V8 engine');
  list.onchange=()=>show(list.value);
  function step(delta){show(list.options[(list.selectedIndex+delta+list.length)%list.length].value)}
  byId('prevComponent').onclick=()=>step(-1);
  byId('nextComponent').onclick=()=>step(1);

  for(const event of ['pointerdown','pointermove','touchstart','touchmove']){
    controls.addEventListener(event,e=>e.stopPropagation());
  }
  return {register,draw,get open(){return active},enable(value){
    if(enabled===value)return;
    enabled=value;
    if(!enabled)tap=null;
    canvas.classList.toggle('pickable',value);
    hint.hidden=!value;
  }};
}
