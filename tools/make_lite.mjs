// Phone version of the car: same nodes/materials, fewer triangles.
// Always start from the full mesh. Repeated simplification distorts reflections.
// usage (Node 18+): npm i @gltf-transform/core@4.1.1 @gltf-transform/extensions@4.1.1 @gltf-transform/functions@4.1.1 meshoptimizer@0.22.0
//   node tools/make_lite.mjs car.glb car_lite.glb   (then base64 it into car_c8v3_lite.js as window.CAR_GLB_B64)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, weld, simplifyPrimitive, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [, , inp, out] = process.argv;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
const tris = () => doc.getRoot().listMeshes().reduce((t, m) => t + m.listPrimitives().reduce((a, p) => a + (p.getIndices() ? p.getIndices().getCount() / 3 : 0), 0), 0);
console.log('before tris', tris());
await doc.transform(dequantize(), weld());

const PAINT = /^(carpaint|glass_clear|glass_dark)$/;
const LIGHT = /^(glass_red|glass_lens|drlseg|ledBlue|tailbar|reflect)/;
const WHEEL = /^(rimBright|rimDark|tire|caliper)$/;
for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const name = prim.getMaterial()?.getName() || '';
    // Preserve the original normals and topology on reflective bodywork.
    if (PAINT.test(name)) continue;
    const opt = LIGHT.test(name) ? { ratio: 0.22, error: 0.003 }
      : WHEEL.test(name) ? { ratio: 0.42, error: 0.002, lockBorder: true }
      : { ratio: 0.24, error: 0.006 };
    simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ...opt });
  }
}
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
console.log('after tris', tris());
await io.write(out, doc);
