'use strict';
// RPM anchors from the two exhaust sfxBlend2D data files. First row is on-load.
function createExhaust(){
  const banks={
    Milltek:[
      ['EXH_Acc_',1100,1500,2000,2500,3000,3500,4000,4500,5000,5500,6000,6500,7000],
      ['Exh_Dec_',1181,1891,2352,2827,3610,4588,5461,6126]
    ],
    Stock:[
      ['Exhaust_on_',769,1208,1685,2007,2578,3091,3977,4563,5112,5874],
      ['Exhaust_off_',893,1157,1509,2241,2725,3354,3721,4263,4790,5332,5742,6240]
    ]
  };
  const modes=['Milltek','Stock','Studio'];
  const button=document.getElementById('exhaustMode');
  const cache=new Map(),voices=new Map();
  let mode=modes[0],lastBlink=false;
  function label(){
    const bank=cache.get(mode);
    button.textContent=bank?.failed?'Studio (fallback)':mode+(bank&&!bank.rows?' ...':'');
    button.setAttribute('aria-label','Change exhaust, current '+button.textContent);
  }
  function silence(){
    for(const {source,gain} of voices.values()){
      const t=source.context.currentTime;
      gain.gain.setTargetAtTime(0,t,.016);
      source.stop(t+.1);
    }
    voices.clear();
  }
  button.onclick=()=>{
    silence();
    mode=modes[(modes.indexOf(mode)+1)%modes.length];
    label();
  };
  function load(context,name){
    const bank={};
    cache.set(name,bank);
    label();
    Promise.all(banks[name].map(([prefix,...anchors])=>Promise.all(anchors.map(async rpm=>{
      const file=prefix+String(rpm).padStart(name==='Stock'?5:4,'0')+'.wav';
      const response=await fetch('mansory/audio/'+file);
      if(!response.ok)throw Error(file+' '+response.status);
      const buffer=await context.decodeAudioData(await response.arrayBuffer());
      let sum=0;
      const data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)sum+=data[i]*data[i];
      return {rpm,buffer,scale:Math.min(2,.105/Math.max(.001,Math.sqrt(sum/data.length)))};
    })))).then(rows=>{bank.rows=rows}).catch(error=>{
      bank.failed=true;
      console.warn('Using Studio audio',error);
    }).finally(label);
    return bank;
  }
  function mix(ctx,bus,level,rpm,loadRatio,signal,blink){
    const now=ctx.currentTime;
    if(signal && !!blink!==lastBlink){
      // Short synthetic relay tick through the same mute and master controls.
      const tone=ctx.createOscillator(),gain=ctx.createGain();
      tone.type='triangle';
      tone.frequency.value=blink?1260:890;
      tone.frequency.exponentialRampToValueAtTime(340,now+.028);
      gain.gain.value=.105;
      gain.gain.exponentialRampToValueAtTime(.0001,now+.045);
      tone.connect(gain).connect(bus);
      tone.start();tone.stop(now+.05);
    }
    lastBlink=!!blink;
    if(!banks[mode])return 0;
    const bank=cache.get(mode)||load(ctx,mode);
    if(!bank.rows)return 0;
    const amount=Math.min(1,Math.max(0,(rpm-850)/700));
    const active=new Set();
    // Equal-power blend between acceleration and overrun at the same RPM.
    const angle=loadRatio*Math.PI/2;
    for(const [row,blend] of [[bank.rows[0],Math.sin(angle)],[bank.rows[1],.6*Math.cos(angle)]]){
      if(blend*amount<.001)continue;
      const high=row.findIndex(s=>s.rpm>=rpm);
      const right=high<0?row.length-1:high,left=Math.max(0,right-1);
      const range=row[right].rpm-row[left].rpm;
      const phase=Math.min(1,(rpm-row[left].rpm)/(range||1))*Math.PI/2;
      for(const [sample,weight] of [[row[left],Math.cos(phase)],[row[right],Math.sin(phase)]]){
        if(amount*weight*blend<.001)continue;
        active.add(sample);
        if(!voices.has(sample)){
          const source=ctx.createBufferSource(),gain=ctx.createGain();
          source.buffer=sample.buffer;source.loop=true;
          source.playbackRate.value=rpm/sample.rpm;
          gain.gain.value=0;source.connect(gain).connect(bus);
          source.start();
          voices.set(sample,{source,gain});
        }
        const {source,gain}=voices.get(sample);
        source.playbackRate.setTargetAtTime(rpm/sample.rpm,now,.025);
        gain.gain.setTargetAtTime(level*amount*weight*sample.scale*blend,now,.025);
      }
    }
    for(const [sample,{source,gain}] of voices){
      if(active.has(sample))continue;
      gain.gain.setTargetAtTime(0,now,.02);
      source.stop(now+.12);
      voices.delete(sample);
    }
    return amount;
  }
  label();
  return {mix,stop(){if(voices.size)silence();lastBlink=false}};
}
