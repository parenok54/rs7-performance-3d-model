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
  // Keep the DAE seats and hinged cards together in every exterior view.
  // The separate inspection cabin includes fixed door cards.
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
  return {cabin,trim,install,open,update,orbit,get active(){return active}};
}
