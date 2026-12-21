// Only stage 06 uses this orbit. Other chapters retain their own camera paths.
function createOverview(T,canvas,car,camera,parts,reduced) {
  const tools=document.getElementById('orbitTools');
  const reset=document.getElementById('orbitReset'), close=document.getElementById('orbitClose');
  const doorKeys=['doorFL','doorFR','doorRL','doorRR'];
  const open={hood:false,hatch:false,doorFL:false,doorFR:false,doorRL:false,doorRR:false};
  const trim={}, travel={};
  const cabin=new T.Group();
  let donor,active=false,gesture=null,yaw=0,pitch=0,targetYaw=0,targetPitch=0;
  const offset=new T.Vector3(), angles=new T.Spherical();
  const ray=new T.Raycaster(), pointer=new T.Vector2();
  const fullTurn=Math.PI*2;
  const clamp=T.MathUtils.clamp;
  // Keep DAE parts as a fallback until the detailed cabin has loaded.
  function install(root,interior,finishCabin) {
    donor=interior;
    car.add(cabin);
    cabin.visible=false;
    for(const key of doorKeys) {
      const lining=new T.Group();
      car.add(lining);
      lining.visible=false;
      lining.userData.panel=key;
      trim[key]=lining;
      travel[key]=0;
    }
    for(const node of root.children.slice()) {
      const name=node.name.replace(/^rs7_AE_/,'');
      if(/^doorpanel_[FR][LR]$/.test(name))trim['door'+name.slice(-2)].attach(node);
      else if(/^(seat_FL|seat_FR|seats_R|seatbelt|dash|dash_down|dash_centerconsole|decals_gauges|floor|overheadconsole)$/.test(name))cabin.attach(node);
    }
    finishCabin(cabin);
    for(const key of doorKeys) {
      if(!trim[key].children.length)console.warn('Missing door trim',key);
      finishCabin(trim[key]);
    }
  }
  // Decoded triangle spans [first,end) in abt/cabin.glb v1. The original
  // cabin stays intact for Driver, Drive and Parts. Only index buffers differ.
  const doorSpans = {
      2677:{RL:[[775,952]],RR:[[598,775]],FL:[[1122,1281]],FR:[[1281,1440]]},
      50033:{
        RL:[[0,2301],[49829,49931],[36984,37068],[36766,36812],[23420,23424]],
        RR:[[2403,2505],[47528,49829],[36863,36947],[31162,31208],[29062,29066]],
        FL:[[2301,2403],[37070,40104],[19611,19741],[25057,25061]],
        FR:[[44888,47528],[49931,50033],[32573,32703],[34519,34523]]
      },
      155:{FL:[[74,88]],FR:[[42,70]]},
      1131:{RL:[[0,129]],RR:[[1002,1131]],FL:[[826,1002]],FR:[[129,305]]},
      147:{RL:[[130,147]],RR:[[0,17]]}
    };
  // Preserve the v1 triangle offsets used by Drive until its controls split.
  // Only retain the instrument panel, centre console and moving controls.
  function installBlack(source) {
    source.updateMatrixWorld(true);
    const point=new T.Vector3();
    source.traverse(mesh=>{
      if(!mesh.isMesh || mesh.material.name.includes('BadgeA'))return;
      const geo=mesh.geometry, pos=geo.attributes.position, idx=geo.index.array;
      const count=idx.length/3;
      const remove=new Uint8Array(count);
      for(const runs of Object.values(doorSpans[count]||{})){
        for(const [start,end] of runs)remove.fill(1,start,end);
      }
      const front=new Uint8Array(pos.count);
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i);
        if(pos.normalized && pos.array instanceof Int16Array)point.divideScalar(32767);
        point.applyMatrix4(mesh.matrixWorld);
        const {x,y,z}=point;
        front[i]=y<1.10 && (x>.54 || (x>-.34 && Math.abs(z)<.185 && y<.77));
      }
      for(let t=0;t<count;t++){
        const i=t*3;
        if(count===50033 && t>=2505 && t<7919)continue;
        if(count===50033 && ((t>=8029 && t<11898)||(t>=40104 && t<44888)))remove[t]=1;
        if(remove[t] || !(front[idx[i]]||front[idx[i+1]]||front[idx[i+2]]))idx.fill(0,i,i+3);
      }
      geo.index.needsUpdate=true;
    });
    for(const node of cabin.children.slice()){
      if(/^rs7_AE_(dash|decals_gauges)/.test(node.name))cabin.remove(node);
    }
    const fixed=new T.Group();
    fixed.add(cabin.clone(),...Object.values(trim).map(panel=>panel.clone()));
    for(const child of fixed.children)child.visible=true;
    donor.add(fixed);
    cabin.add(source.clone());
    return fixed;
  }
  function installExterior(source) {
    const copy=source.clone();
    copy.updateMatrixWorld(true);
    const cards={FL:[],FR:[],RL:[],RR:[]};
    copy.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const original=mesh.geometry,indices=original.index.array;
      const ranges=doorSpans[indices.length/3];
      if(!ranges)return;
      function subset(list){
        const geometry=new T.BufferGeometry();
        for(const [name,a] of Object.entries(original.attributes))geometry.setAttribute(name,a);
        geometry.setIndex(list);
        return geometry;
      }
      const taken=new Uint8Array(indices.length);
      for(const [side,runs] of Object.entries(ranges)){
        const list=[];
        for(const [start,end] of runs){
          list.push(...indices.subarray(3*start,3*end));
          taken.fill(1,3*start,3*end);
        }
        const piece=new T.Mesh(subset(list),mesh.material);
        piece.applyMatrix4(mesh.matrixWorld);
        cards[side].push(piece);
      }
      mesh.geometry=subset(Array.from(indices).filter((_,i)=>!taken[i]));
    });
    if(Object.values(cards).some(list=>list.length<3))return;
    cabin.clear();
    cabin.add(copy);
    for(const [side,list] of Object.entries(cards)){
      const panel=trim['door'+side];
      panel.clear();
      panel.add(...list);
    }
  }
  function choose(key) {
    if(!Object.hasOwn(open,key))return;
    open[key]=!open[key];
    close.disabled=!Object.values(open).some(Boolean);
  }
  close.onclick=()=>{
    for(const key of Object.keys(open))open[key]=false;
    close.disabled=true;
  };
  reset.onclick=()=>{
    targetYaw=Math.round(yaw/fullTurn)*fullTurn;
    targetPitch=0;
  };
  document.getElementById('orbitLeft').onclick=()=>targetYaw-=Math.PI/6;
  document.getElementById('orbitRight').onclick=()=>targetYaw+=Math.PI/6;

  function pick(x,y) {
    const rect=canvas.getBoundingClientRect();
    pointer.set(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height);
    ray.setFromCamera(pointer,camera);
    ray.far=camera.far;
    let owner=null;
    // Test on release only. A fixed panel, wheel or seat can occlude a door.
    car.traverseVisible(o=>{
      if(!o.isMesh || !o.material.visible || o.geometry.attributes.position.normalized)return;
      const hit=ray.intersectObject(o,false)[0];
      if(!hit || hit.distance>=ray.far)return;
      ray.far=hit.distance;
      let group=o;
      while(group.parent && group.parent!==car)group=group.parent;
      owner=group.userData.panel || null;
    });
    return owner;
  }
  function cancel(){gesture=null}
  canvas.addEventListener('pointerdown',e=>{
    if(!active || e.button!==0)return;
    if(!e.isPrimary || gesture){cancel();return}
    canvas.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,drag:false};
    targetYaw=yaw;targetPitch=pitch;
  });
  function move(e) {
    if(!gesture || gesture.id!==e.pointerId)return;
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
    if(!gesture.drag && Math.hypot(dx,dy)<7)return;
    gesture.drag=true;
    targetYaw=gesture.yaw-dx*fullTurn/Math.max(320,canvas.clientWidth);
    targetPitch=clamp(gesture.pitch+dy*2/canvas.clientHeight,-.09,.85);
  }
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerup',e=>{
    if(!gesture || gesture.id!==e.pointerId)return;
    move(e);
    const tap=active && !gesture.drag;
    cancel();
    if(tap)choose(pick(e.clientX,e.clientY));
  });
  for(const event of ['lostpointercapture','pointercancel'])canvas.addEventListener(event,cancel);
  window.addEventListener('blur',cancel);

  function update(enabled,dt,exploded) {
    if(enabled!==active) {
      active=enabled;
      tools.hidden=!active;
      canvas.classList.toggle('orbit',active);
      cancel();
      if(!active)close.onclick();
      else {
        for(const key of Object.keys(open))parts['m_'+(key==='hatch'?'trunk':key)].userData.panel=key;
      }
    }
    const exterior=!exploded;
    if(cabin.visible!==exterior){
      cabin.visible=exterior;
      donor.visible=exploded;
      for(const key of doorKeys)trim[key].visible=exterior;
    }
    if(!active && doorKeys.every(key=>travel[key]===0))return;
    for(const key of doorKeys) {
      const group=parts['m_'+key], sign=key.endsWith('R')?1:-1;
      const goal=Number(open[key]);
      const step=Math.min(.12,dt)/.84;
      travel[key]=!active || reduced.matches ? goal : travel[key]+clamp(goal-travel[key],-step,step);
      const f=T.MathUtils.smootherstep(travel[key],0,1);
      const front=key.startsWith('doorF');
      // Vehicle-space hinge axes, measured on the front seams of the four panels.
      const x=front?.88:-.19, z=sign*(front?.82:.86);
      const angle=sign*f*(front?1.04:.95);
      const s=Math.sin(angle), c=1-Math.cos(angle);
      group.rotation.y=angle;
      group.position.x+=x*c-z*s;
      group.position.z+=z*c+x*s;
      trim[key].position.copy(group.position);
      trim[key].rotation.y=angle;
    }
  }
  function orbit(eye,aim,blend,dt) {
    if(!blend){yaw=pitch=targetYaw=targetPitch=0;return}
    if(!active && blend===1)return;
    const follow=reduced.matches?1:1-Math.exp(-dt*16);
    yaw+=(targetYaw-yaw)*follow;
    pitch+=(targetPitch-pitch)*follow;
    angles.setFromVector3(offset.subVectors(eye,aim));
    angles.theta+=active ? yaw : Math.atan2(Math.sin(yaw),Math.cos(yaw))*blend;
    angles.phi=clamp(angles.phi-pitch*blend,.43,Math.PI/2-.025);
    eye.copy(offset.setFromSpherical(angles)).add(aim);
  }
  return {cabin,trim,installBlack,installExterior,install,open,update,orbit,get active(){return active}};
}
