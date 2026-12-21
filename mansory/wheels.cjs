// Extract only the four rotating assemblies. JBeam supplies the brakes.
const fs = require('fs'), decoder = require('../decoder.js');
const src = fs.readFileSync('../car_c8v3.js','utf8').split('"')[1];
const b = Buffer.from(src,'base64'), len = b.readUInt32LE(12);
const g = JSON.parse(b.subarray(20,20+len)), bin = b.subarray(28+len);
const views = new Map();
function unpack(id) {
  const a = g.accessors[id], v = g.bufferViews[a.bufferView];
  const e = v.extensions.EXT_meshopt_compression;
  if (!views.has(v)) {
    const data = Buffer.alloc(v.byteLength);
    decoder.decodeGltfBuffer(data,e.count,e.byteStride,bin.subarray(e.byteOffset,e.byteOffset+e.byteLength),e.mode,e.filter);
    views.set(v,data);
  }
  const data = views.get(v), values = [];
  for(let i=0;i<a.count;i++){
    const off=(a.byteOffset||0)+i*e.byteStride;
    if(a.type==='SCALAR') values.push(a.componentType===5123?data.readUInt16LE(off):data.readUInt32LE(off));
    else for(let j=0;j<3;j++) values.push(a.componentType===5122?data.readInt16LE(off+j*2)/32767:data.readInt8(off+j)/127);
  }
  return values;
}
decoder.ready.then(()=>{
  const chunks=[], wheels=[];
  function pack(array){ chunks.push(Buffer.from(array.buffer)); return array.length; }
  for(const n of g.nodes.filter(n=>/^Spin_[FR][LR]$/.test(n.name))){
    const wheel={key:n.name.slice(5),parts:[]};
    for(const p of g.meshes[n.mesh].primitives){
      const name=g.materials[p.material].name;
      if(['chrome_brushed_brakedisc','metal_dark','metal_def'].includes(name))continue;
      const pos=unpack(p.attributes.POSITION), normal=unpack(p.attributes.NORMAL);
      for(let i=0;i<pos.length;i+=3){
        const length=Math.hypot(...normal.slice(i,i+3))||1;
        for(let j=0;j<3;j++){pos[i+j]*=n.scale[j]; normal[i+j]/=length;}
      }
      wheel.parts.push([name,pack(new Float32Array(pos)),pack(new Float32Array(normal)),pack(new Uint32Array(unpack(p.indices)))]);
    }
    wheels.push(wheel);
  }
  fs.writeFileSync('wheels.bin',Buffer.concat(chunks));
  fs.writeFileSync('wheels.json',JSON.stringify(wheels));
});
