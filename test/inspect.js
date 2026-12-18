// Isolate an assembly without reparenting the animated car or loading a second model.
function createComponentViewer(T, renderer, studio, camera, canvas) {
  const byId = id => document.getElementById(id);
  const dialog = byId('component'), stage = byId('componentStage');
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
    const block=catalog.get('V8 engine');
    catalog.set('V8 block',block);
    catalog.set('V8 engine',[
      ...block,...catalog.get('Intake'),...catalog.get('Engine cover'),
      ...catalog.get('Twin turbochargers'),...catalog.get('Accessory drive'),
      ...catalog.get('Starter-generator')
    ]);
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
    tap=enabled && e.isPrimary && e.button===0 ? e : null;
  });
  canvas.addEventListener('pointercancel',()=>tap=null);
  canvas.addEventListener('pointerup',e=>{
    if(enabled && tap?.pointerId===e.pointerId &&
       Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<8)pick(e.clientX,e.clientY);
    tap=null;
  });

  const scene=new T.Scene(), eye=new T.PerspectiveCamera(35,1,.002,100);
  const rig=new T.Group(), subject=new T.Group();
  rig.add(subject);
  scene.background=new T.Color(0x101116);
  const key=new T.DirectionalLight(0xfff8ee,1.45);
  const rim=new T.DirectionalLight(0xc5d9ff,1.8);
  key.position.set(3,5,4);
  rim.position.set(-3,2,-4);
  scene.add(rig,key,rim,new T.HemisphereLight(0xf2f5ff,0x9993a0,.85));
  let radius=1, zoom=1, dirty=true, width=0, height=0;
  const copies=new WeakMap();
  function reset(){
    zoom=1;
    const name=list.value;
    const sign=name.includes('left')?-1:1;
    const direction=camera.position.clone().add(subject.position);
    if(name.startsWith('Headlight'))direction.set(1,.17,sign*.54);
    else if(name.startsWith('Rear light'))direction.set(-1,.16,sign*.53);
    else if(name==='Rear bumper'||name==='Tailgate')direction.set(-1,.35,.37);
    else if(/left|right/.test(name))direction.set(.32,.17,sign);
    else if(name==='V8 engine')direction.set(1,1.16,.45);
    direction.normalize();
    eye.position.copy(direction);
    eye.lookAt(0,0,0);
    rig.quaternion.copy(eye.quaternion).invert();
    eye.quaternion.identity();
    dirty=true;
  }
  function show(name) {
    const members=catalog.get(name);
    if(!members)return;
    list.value=name;
    subject.clear();
    const box=new T.Box3(), point=new T.Vector3();
    for(const source of members){
      if(!copies.has(source)){
        const copy=source.isInstancedMesh ? source.clone(false) :
          source.isLine ? new T.LineSegments(source.geometry,source.material) :
          new T.Mesh(source.geometry,source.material);
        copy.matrixAutoUpdate=false;
        copy.frustumCulled=false;
        copies.set(source,copy);
      }
      const copy=copies.get(source);
      copy.matrix.copy(source.matrixWorld);
      subject.add(copy);
      // Split panels can share a vertex buffer with the rest of the car.
      // Only the referenced vertices belong in this component's bounds.
      const mesh=prepare(source), pos=mesh.geometry.attributes.position, index=mesh.geometry.index;
      const count=index?index.count:pos.count;
      for(let i=0;i<count;i++){
        point.fromBufferAttribute(pos,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);
        box.expandByPoint(point);
      }
    }
    box.getCenter(subject.position).negate();
    radius=Math.max(.01,box.getSize(point).length()*.5);
    scene.environment=studio.environment;
    reset();
    if(!dialog.open)dialog.showModal();
  }
  function draw() {
    if(width!==canvas.clientWidth || height!==canvas.clientHeight){
      width=canvas.clientWidth;
      height=canvas.clientHeight;
      dirty=true;
    }
    if(!dirty)return;
    dirty=false;
    const rect=stage.getBoundingClientRect();
    const span=Math.max(1,Math.min(rect.width,rect.height)*.89);
    const half=Math.atan(Math.tan(eye.fov*Math.PI/360)*span/height);
    eye.position.set(0,0,radius/Math.sin(half));
    eye.zoom=zoom;
    eye.setViewOffset(width,height,0,height/2-rect.top-rect.height/2,width,height);
    renderer.render(scene,eye);
  }
  function rotate(x,y){
    rig.rotateOnWorldAxis(new T.Vector3(0,1,0),x);
    rig.rotateOnWorldAxis(new T.Vector3(1,0,0),y);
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
  stage.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))};
  dialog.onkeydown=e=>{
    if(e.target===list)return;
    const actions={ArrowLeft:()=>rotate(-.2,0),ArrowRight:()=>rotate(.2,0),
      ArrowUp:()=>rotate(0,-.2),ArrowDown:()=>rotate(0,.2),
      '+':()=>magnify(1.2),'-':()=>magnify(1/1.2)};
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]()}
  };
  byId('smallerPart').onclick=()=>magnify(1/1.2);
  byId('largerPart').onclick=()=>magnify(1.2);
  byId('resetPart').onclick=reset;
  byId('returnCar').onclick=()=>dialog.close();
  byId('browseComponents').onclick=()=>show('V8 engine');
  list.onchange=()=>show(list.value);
  function step(delta){show(list.options[(list.selectedIndex+delta+list.length)%list.length].value)}
  byId('prevComponent').onclick=()=>step(-1);
  byId('nextComponent').onclick=()=>step(1);
  dialog.onclose=()=>touches.clear();
  for(const event of ['pointerdown','pointermove','touchstart','touchmove']){
    dialog.addEventListener(event,e=>e.stopPropagation());
  }
  return {register,draw,get open(){return dialog.open},enable(value){
    if(enabled===value)return;
    enabled=value;
    canvas.classList.toggle('pickable',value);
    hint.hidden=!value;
  }};
}
