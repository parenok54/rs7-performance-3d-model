'use strict';
// Drive simulation only. Keep the selected ratio through a throttle lift.
function createDriveTrain(){
  let gear,rpm,load,shiftDelay,coast;
  function reset(){
    gear=1;rpm=load=shiftDelay=coast=0;
  }
  reset();
  function step(speed,age,gas,braking,dt){
    if(age<0)reset();
    const shaft=speed/3.6/tireCircumference*60*3.204;
    const follow=(from,to,tau)=>from+(to-from)*(-Math.expm1(-dt/tau));
    load=follow(load,Number(gas),gas?.115:braking?.13:.32);
    if(load<.001)load=0;
    if(load>.999)load=1;
    coast=gas||braking?0:coast+dt;
    shiftDelay=Math.max(0,shiftDelay-dt);
    const revs=shaft*engineGears[gear-1];
    if(speed<1)gear=1;
    else if(!shiftDelay){
      // Change one ratio at a time. Delay economy shifts until settled coasting.
      const up=gas?revs>6200:coast>1.25 && revs>3150;
      const down=revs<(gas?2650:1350);
      if(up && gear<engineGears.length){gear++;shiftDelay=gas?.34:.95}
      else if(down && gear>1){gear--;shiftDelay=.32}
    }
    const target=Math.max(engineRpm(0,age),Math.min(6500,shaft*engineGears[gear-1]));
    rpm=speed<1?target:follow(rpm,target,target<rpm?.16:.085);
    const torque=load*Math.min(1,rpm/2200,6000/Math.max(1,rpm));
    return {gear,rpm,load,torque,powerRatio:torque*rpm/6000};
  }
  return {step,reset};
}

function createDrive(controls,overview,{donor,scene,finishCabin,syncAudio,sound,toggleSound}){
  const T=THREE, group=new T.Group();
  scene.add(group);
  group.add(new T.HemisphereLight(0xe3edff,0xb7b5b2,.28));

  group.visible=false;
  const tools=document.getElementById('driveTools'),power=document.getElementById('drivePower');
  const volume=document.getElementById('driveSound'),output=document.getElementById('telemetry');
  const keys=new Set(),contacts=new Map(),buttons=[...tools.querySelectorAll('[data-drive]')];
  const held=k=>keys.has(k)||[...contacts.values()].includes(k);
  function release(){keys.clear();contacts.clear()}
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',release);
  for(const b of buttons){
    b.onpointerdown=e=>{
      b.setPointerCapture(e.pointerId);
      contacts.set(e.pointerId,b.dataset.drive);
    };
    b.onpointerup=b.onlostpointercapture=b.onpointercancel=e=>contacts.delete(e.pointerId);
  }
  for(const type of ['keydown','keyup'])window.addEventListener(type,e=>{
    if(tools.hidden||e.ctrlKey||e.metaKey||e.altKey)return;
    const key=buttons.find(b=>b===e.target&&['Space','Enter'].includes(e.code))?.dataset.drive||e.code;
    if(!buttons.some(b=>b.dataset.drive===key))return;
    e.preventDefault();
    if(type==='keydown')keys.add(key);else keys.delete(key);
  });
  // Share geometry with the exterior. The panorama has its own fixed door cards.
  controls.rotation.y=Math.PI/2;
  controls.position.set(.08,.026,0);
  controls.traverse(o=>{
    if(!o.isMesh)return;
    const bright=/chrome|symbol_metal|stitch/.test(o.material.name);
    o.material=new T.MeshStandardMaterial({name:o.material.name,color:bright?0x999999:0x090909,
      metalness:bright?.65:.08,roughness:bright?.3:.58});
  });
  finishCabin(controls);
  overview.cabin.add(controls);
  // The compressed cabin batches unrelated parts by material. These ranges
  // are [first triangle, end) in the decoded abt/cabin.glb v1 index buffers.
  // Only split indices, keeping the authored UVs, normals and PBR textures.
  const interior=donor.clone();
  group.add(interior);
  const pivots={};
  for(const [key,x,y,z] of [
    ['rim',.456,.876,-.369],['gas',1.02,.473,-.21],
    ['brake',1.018,.49,-.35],['stalk',.56,.86,-.478]
  ]){
    const pivot=pivots[key]=new T.Group();
    pivot.position.set(x,y,z);
    group.add(pivot);
  }
  const ranges={
    InteriorA:{
      rim:[[2505,7919]],
      gas:[[17241,17287],[32232,32258],[35551,35563]],
      brake:[[13086,13102],[32450,32484],[33192,33214],[34438,34442]],
      // Upper column lever and its seven printed decals. The lighting switch
      // on the dash and the lower cruise lever must stay fixed.
      stalk:[[34681,34807],[16445,16447],[22097,22099],[23185,23187],
             [29236,29238],[29290,29292],[32270,32272],[35563,35565]]
    },
    BadgeA:{rim:[[0,54],[96,101]]},
    emissisve:{display:[[4,6]]}
  };
  let display;
  group.updateMatrixWorld(true);
  interior.traverse(o=>{
    if(!o.isMesh)return;
    const name=Object.keys(ranges).find(k=>o.material.name.includes(k));
    if(!name||o.name==='CabinRoof')return;
    const source=o.geometry,idx=source.index.array;
    if(name==='InteriorA' && idx.length!==50033*3)return;
    function subset(indices){
      const geo=new T.BufferGeometry();
      for(const [k,a] of Object.entries(source.attributes))geo.setAttribute(k,a);
      geo.setIndex(indices);
      return geo;
    }
    const used=new Uint8Array(idx.length);
    for(const [key,spans] of Object.entries(ranges[name])){
      const indices=[];
      for(const [first,end] of spans){
        indices.push(...idx.subarray(first*3,end*3));
        used.fill(1,first*3,end*3);
      }
      const mesh=new T.Mesh(subset(indices),o.material);
      const parent=pivots[key]||group;
      mesh.applyMatrix4(parent.matrixWorld.clone().invert().multiply(o.matrixWorld));
      parent.add(mesh);
      if(key==='display')display=mesh;
    }
    o.geometry=subset(Array.from(idx).filter((_,i)=>!used[i]));
  });
  // The lever shares its base with the column moulding. Keep the root fixed.
  const lever=pivots.stalk.children[0];
  const geometry=lever.geometry;
  const rest=geometry.attributes.position;
  const coords=new T.BufferAttribute(new Float32Array(rest.count*3),3);
  const points=[];
  for(const i of new Set(geometry.index.array)){
    const start=new T.Vector3().fromBufferAttribute(rest,i);
    if(rest.normalized && rest.array instanceof Int16Array)start.divideScalar(32767);
    start.applyMatrix4(lever.matrix);
    points.push({i,start,weight:T.MathUtils.smoothstep(-start.z,0,.018)});
  }
  lever.position.set(0,0,0);lever.scale.setScalar(1);lever.quaternion.identity();
  geometry.setAttribute('position',coords);
  const stalk=a=>{
    for(const {i,start,weight} of points){
      const angle=a*weight,c=Math.cos(angle),s=Math.sin(angle);
      coords.setXYZ(i,start.x,c*start.y-s*start.z,s*start.y+c*start.z);
    }
    coords.needsUpdate=true;
  };
  stalk(0);
  let signal=0;
  function indicate(side){
    signal=signal===side?0:side;
    stalk(signal*.18);
    stamp='';
  }
  const indicators=[...tools.querySelectorAll('[data-signal]')];
  indicators.forEach(b=>b.onclick=()=>indicate(Number(b.dataset.signal)));
  window.addEventListener('keydown',e=>{
    if(tools.hidden||e.repeat||e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.code==='KeyQ'||e.code==='KeyE')indicate(e.code==='KeyQ'?-1:1);
  });
  const axis=new T.Vector3(1,-.38,0).normalize();
  const steer=a=>pivots.rim.quaternion.setFromAxisAngle(axis,-a);
  const gas=a=>pivots.gas.rotation.z=-a;
  const brake=a=>pivots.brake.rotation.z=-a;
  function screen(){
    const canvas=document.createElement('canvas');
    canvas.width=960;canvas.height=320;
    const map=new T.CanvasTexture(canvas);
    map.encoding=T.sRGBEncoding;
    map.minFilter=T.LinearFilter;
    map.generateMipmaps=false;
    const g=display.geometry,p=g.attributes.position;
    const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
    const point=new T.Vector3();
    for(const i of g.index.array){
      point.fromBufferAttribute(p,i);
      // Three r128 reads raw quantized coordinates from normalized attributes.
      if(p.normalized && p.array instanceof Int16Array)point.divideScalar(32767);
      point.applyMatrix4(display.matrix);
      uv.setXY(i,(point.z+.541)/.344,(point.y-.844)/.115);
    }
    g.setAttribute('uv',uv);
    // Original emissive atlas, lower 192 rows stored upside down.
    const atlas=display.material.emissiveMap.image;
    const background=document.createElement('canvas');
    background.width=960;background.height=320;
    const ctx=background.getContext('2d');
    ctx.setTransform(960/512,0,0,-320/192,0,320);
    ctx.drawImage(atlas,0,atlas.height*5/8,atlas.width,atlas.height*3/8,0,0,512,192);
    display.material=new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide});
    return draw=>{
      const c=canvas.getContext('2d');
      c.fillStyle='#05080c';c.fillRect(0,0,960,320);
      c.textAlign='center';
      const label=(s,x,y,size,color='#fff')=>{
        c.fillStyle=color;c.font='bold '+size+'px Arial';c.fillText(s,x,y);
      };
      if(on){
        c.drawImage(background,0,0);
        c.save();
        c.scale(960/512,320/192);
        draw(c,label);
        c.restore();
      }
      map.needsUpdate=true;
    };
  }
  const cluster=screen();
  const exhaust=createExhaust();
  const train=createDriveTrain();
  let on=true,start=0,last=0,speed=0,wheel=0,stamp='';
  function refresh(){
    syncAudio();
    power.setAttribute('aria-pressed',String(on));
    volume.setAttribute('aria-pressed',String(sound()));
    stamp='';
  }
  volume.onclick=()=>{toggleSound();refresh()};
  power.onclick=()=>{
    train.reset();on=!on;speed=0;start=performance.now();release();refresh();
  };
  function enter(){
    if(!tools.hidden)return;
    tools.hidden=false;on=true;last=performance.now();start=last-5000;refresh();
  }
  function exit(){
    train.reset();exhaust.stop();
    tools.hidden=true;indicate(0);syncAudio();release();wheel=speed=0;
    engineAudio.update(idleRpm,0,5);
  }
  function tick(){
    const now=performance.now(),dt=Math.min(.1,(now-last)/1000);
    last=now;
    const age=on?(now-start)/1000:-1;
    const stop=held('KeyS'),go=held('KeyW')&&!stop&&age>=ignitionCatch;
    const target=Number(held('KeyD'))-Number(held('KeyA'));
    wheel+=(target-wheel)*(1-Math.exp(-8*dt));
    speed=T.MathUtils.clamp(speed+dt*(stop?-39:go?31/(1+(speed/130)**2):-3-speed*.025),0,305);

    const {rpm,gear,load,torque,powerRatio}=train.step(speed,age,go,stop,dt);
    const v=Math.round(speed),r=Math.round(rpm/10)*10;

    const blink=on && signal && now%720<360;
    if(!sound() || document.hidden || !on)exhaust.stop();
    engineAudio.update(rpm,load,age,sound() && !document.hidden && on ?
      (context,bus,level)=>exhaust.mix(context,bus,level,rpm,load,signal,blink) : null);
    const state=[blink,v,r,gear,go,stop,Math.round(torque*100),Math.round(powerRatio*100),Math.round(wheel*100),target].join('/');
    if(state===stamp)return false;
    stamp=state;
    for(const b of buttons)b.classList.toggle('held',held(b.dataset.drive));
    steer(-wheel*2.2);gas(go?-.35:0);brake(stop?-.43:0);
    indicators.forEach(b=>b.setAttribute('aria-pressed',String(signal===Number(b.dataset.signal))));
    output.textContent=on?v+' km/h \u00b7 D'+gear+' \u00b7 '+r+' rpm':'Engine off';
    cluster((c,text)=>{
      // Preserve the original RS scale, side graphics and bezels.
      c.fillStyle='#020306';
      c.fillRect(238,86,66,64);
      text(v,271,107,26);
      text('km/h',271,118,9,'#cdd3da');
      text('D'+gear,271,139,17);
      text(r+' rpm',324,138,10,'#dbe2ed');
      c.beginPath();
      c.moveTo(178,136);c.lineTo(226,72);c.lineTo(346,72);
      c.lineWidth=7;c.strokeStyle='#272e35';c.stroke();
      c.setLineDash([Math.max(.01,r/8000*200),210]);
      c.strokeStyle=r>=6000?'#ff2637':'#f4f6ff';c.stroke();
      c.setLineDash([]);
      for(const [x,value] of [[386,powerRatio],[448,torque]]){
        c.fillStyle='#020306';c.fillRect(x-17,96,34,20);
        text(Math.round(value*100),x,113,16);
        c.beginPath();c.arc(x,108,24,-Math.PI/2,-Math.PI/2+value*Math.PI*2);
        c.strokeStyle='#e91e36';c.lineWidth=2;c.stroke();
      }
      if(blink)text(signal<0?'\u25c0':'\u25b6',271+signal*43,111,15,'#49ff91');
    });
    return true;
  }
  return {enter,exit,tick,group,engineOff:()=>!tools.hidden&&!on};
}
