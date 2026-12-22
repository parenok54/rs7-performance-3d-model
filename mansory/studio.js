(function () {
if (!window.THREE || !THREE.GLTFLoader || !window.MeshoptDecoder ||
    typeof loadRS7 !== 'function' || typeof studioLight === 'undefined' || typeof engineAudio === 'undefined') { document.getElementById('err').style.display = 'flex'; return; }
const T = THREE, PI = Math.PI;
const canvas = document.getElementById('gl');
// ---------- Quality tier ----------
// Do not fetch desktop modules on handhelds, even with an old high-quality link.
const qArg = new URLSearchParams(location.search).get('q');
const touch = matchMedia('(pointer: coarse)').matches;
const MOBILE = touch || navigator.userAgentData?.mobile ||
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const light = MOBILE || qArg === 'low';
const Q = light
  ? { shadows:false, shadowMap:0, prMax:Math.min(devicePixelRatio,1.6),prMin:.85,seg:1 }
  : { shadows:true, shadowMap:2048, prMax:Math.min(Math.max(devicePixelRatio,1.15),1.6),prMin:.8,seg:2 };
const resolution = document.getElementById('resolution');
const lensBlur = document.getElementById('lensBlur');
if (!light) {
  resolution.parentElement.hidden = false;
  restore(resolution);
}
function renderScaleLimit(mode = resolution.value) {
  const sharp = !light && mode === 'sharp';
  const hd = !light && mode === 'adaptive';
  const budget = light ? 850000 : sharp ? 5000000 : hd ? 4150000 : 3100000;
  const pixels = Math.max(1, canvas.clientWidth * canvas.clientHeight);
  return Math.min(sharp ? 2 : hd ? 1.65 : Q.prMax, Math.sqrt(budget / pixels));
}
// Start HD at the original cost. Only sustained frame headroom unlocks supersampling.
function initialScale() {
  return renderScaleLimit(resolution.value === 'adaptive' ? 'standard' : resolution.value);
}
let renderer;
try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: light ? 'default' : 'high-performance' }); } catch (e) { document.getElementById('err').style.display = 'flex'; return; }
let pr = initialScale();
renderer.setPixelRatio(pr);
renderer.outputEncoding = T.sRGBEncoding;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0;
renderer.shadowMap.enabled = Q.shadows;
renderer.shadowMap.type = T.PCFSoftShadowMap;
// desktop: round parts (cylinders, spheres, tori, discs) get twice the segments, so close-ups stay smooth
if (Q.seg !== 1) {
  const s = n => Math.max(3, Math.round((n || 8) * Q.seg));
  const C = T.CylinderGeometry, S = T.SphereGeometry, To = T.TorusGeometry, Ci = T.CircleGeometry;
  T.CylinderGeometry = class extends C { constructor(a, b, h, r, ...x) { super(a, b, h, s(r), ...x); } };
  T.SphereGeometry = class extends S { constructor(r, w, h, ...x) { super(r, s(w), s(h || 6), ...x); } };
  T.TorusGeometry = class extends To { constructor(r, t, a, b, ...x) { super(r, t, s(a), s(b), ...x); } };
  T.CircleGeometry = class extends Ci { constructor(r, n, ...x) { super(r, s(n), ...x); } };
}

const BG = 0x05060a;
const scene = new T.Scene();
scene.background = new T.Color(BG);
scene.fog = new T.Fog(BG, 12, 38);
const camera = new T.PerspectiveCamera(36, 1, 0.1, 200);

// Photographed studio reflections. The dark stage is drawn separately.
const studioPixels = Uint8Array.from(atob(studioLight.rgbe), c => c.charCodeAt(0));
const studioMap = new T.DataTexture(studioPixels, studioLight.width, studioLight.height, T.RGBAFormat);
studioMap.encoding = T.RGBEEncoding;
studioMap.mapping = T.EquirectangularReflectionMapping;
studioMap.flipY = true;
studioMap.needsUpdate = true;
const pmrem = new T.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(studioMap).texture;
studioMap.dispose();

// Feather both axes of each softbox before prefiltering the reflection map.
function lightBank(ctx,x,y,width,height,tint,peak) {
  const strip=document.createElement('canvas');
  strip.width=width; strip.height=height;
  const s=strip.getContext('2d');
  const panel=s.createLinearGradient(0,0,0,height);
  for(const [offset,color] of [[0,'#070809'],[.32,tint],[.63,peak],[.79,tint],[1,'#070809']])
    panel.addColorStop(offset,color);
  s.fillStyle=panel;
  s.fillRect(0,0,width,height);
  const ends=s.createLinearGradient(0,0,width,0);
  for(const [offset,opacity] of [[0,0],[.13,.85],[.24,1],[.76,1],[.87,.85],[1,0]])
    ends.addColorStop(offset,'rgba(0,0,0,'+opacity+')');
  s.globalCompositeOperation='destination-in';
  s.fillStyle=ends;
  s.fillRect(0,0,width,height);
  ctx.drawImage(strip,x,y);
}
function lacquerLighting() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const ambient=ctx.createLinearGradient(0,0,0,512);
  for(const [y,tone] of [[0,'#0a0b0e'],[.24,'#131519'],[.48,'#050608'],[.65,'#191b1e'],[1,'#050506']])
    ambient.addColorStop(y,tone);
  ctx.fillStyle=ambient;
  ctx.fillRect(0,0,1024,512);
  for(const x of [0,512]) {
    lightBank(ctx,x+20,62,472,74,'#22252a','#535861');
    lightBank(ctx,x+4,151,504,58,'#333942','#c2ccd7');
    lightBank(ctx,x+10,214,492,32,'#414852','#dbe2ed');
    lightBank(ctx,x+8,275,496,39,'#1d2129','#464f5e');
  }
  const panel = new T.CanvasTexture(canvas);
  panel.mapping = T.EquirectangularReflectionMapping;
  const lighting = pmrem.fromEquirectangular(panel).texture;
  panel.dispose();
  return lighting;
}
const lacquerMap = lacquerLighting();
pmrem.dispose();

// ---------- Lights ----------
const fill = new T.HemisphereLight(0xd5dee9, 0x171819, .49);
scene.add(fill);
const key = new T.DirectionalLight(0xfff8f0, 0.95);
key.position.set(4, 9, 5); key.castShadow = Q.shadows;
if (Q.shadows) {
  key.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  // tight frustum around the car (and its exploded parts) so every shadow texel lands on something useful
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 3, far: 20 });
  key.shadow.bias = -0.00025; key.shadow.normalBias = 0.01;
  key.shadow.radius = 3;
}
scene.add(key);
const rim = new T.SpotLight(0xc1cce2, 1.45, 30, 0.6, 0.8);
rim.position.set(-7, 3, -6); scene.add(rim);
const rim2 = new T.SpotLight(0xffffff, 1.15, 30, 0.5, 0.7);
rim2.position.set(7, 2.5, -5); scene.add(rim2);

// ---------- Materials ----------
const cinemaBank = {value:-1};
const paint = new T.MeshPhysicalMaterial({
  color: 0x030406, metalness: 0.53, roughness: 0.315,
  clearcoat: 1, clearcoatRoughness: 0.115, envMap: lacquerMap, envMapIntensity: 1.32,
});
// Clearcoat already provides dielectric Fresnel. Tint grazing reflections
// slightly and resolve fine metallic grain only on desktop close-ups.
paint.onBeforeCompile = shader => {
  shader.uniforms.cinemaBank=cinemaBank;
  shader.fragmentShader='uniform float cinemaBank;\n'+shader.fragmentShader;
  const bankLight = light ? '' : `
    // A broad studio strip reflected in the clearcoat. Keep the edges soft on curved panels.
    if (cinemaBank >= 0.) {
      vec3 studioRay = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float stripe = abs(studioRay.y - .16 * studioRay.x - cinemaBank);
      float panel = 1. - smoothstep(.025,.22,stripe);
      outgoingLight += vec3(.075,.088,.112) * panel * (.28 + edge * edge);
    }
  `;
  const flakes = light ? '' : `
    vec3 cell = floor(paintPoint * 720.);
    float grain = fract(52.982 * fract(dot(cell,vec3(.06711,.00584,.0247))));
    float closeUp = 1. - smoothstep(.48,1.65,length(vViewPosition));
    outgoingLight += closeUp * smoothstep(.935,1.,grain) * .008 *
      (reflectedLight.directSpecular + reflectedLight.indirectSpecular);
  `;
  if (!light) {
    shader.vertexShader = 'varying vec3 paintPoint;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\npaintPoint = transformed * vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));');
    shader.fragmentShader = 'varying vec3 paintPoint;\n' + shader.fragmentShader;
  }
  // Direct lights are points in the physical shader. Limit only their
  // specular peaks so the extended banks define the shape of the panels.
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
    #include <lights_fragment_end>
    vec3 direct = reflectedLight.directSpecular;
    reflectedLight.directSpecular = direct * (.35 / (1. + 1.8 * max(direct.r,max(direct.g,direct.b))));
  `).replace('#include <tonemapping_fragment>', `
    float edge = 1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    outgoingLight *= mix(vec3(.96,.97,.98),vec3(1.02,1.04,1.07),edge*edge);
    ${bankLight}
    ${flakes}
    gl_FragColor.rgb = outgoingLight;
    #include <tonemapping_fragment>`);
};
const glass = new T.MeshPhysicalMaterial({ color: 0x0c1018, metalness: 1.0, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.7, side: T.DoubleSide });
const gloss = new T.MeshPhysicalMaterial({ color: 0x060709, metalness: 0.5, roughness: 0.18, clearcoat: 0.8, envMapIntensity: 1.2 });
const rubber = new T.MeshStandardMaterial({ color: 0x08090b, roughness: 0.83, envMapIntensity: 0.39, side: T.DoubleSide });
const rimMat = new T.MeshStandardMaterial({ color: 0x090a0c, metalness: 0.8, roughness: 0.265, envMapIntensity: 0.88, side: T.DoubleSide });
const rimFace = new T.MeshStandardMaterial({ color: 0x22252a, metalness: 0.83, roughness: 0.29, envMapIntensity: 0.75, side: T.DoubleSide });
const discMat = new T.MeshStandardMaterial({ color: 0x050506, metalness: 0.42, roughness: 0.63, envMapIntensity: 0.32 });
const caliperMat = new T.MeshPhysicalMaterial({ color: 0xa30406, metalness: 0.12, roughness: 0.39, clearcoat: 0.62, clearcoatRoughness: 0.14 });
const drl = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfe8ff, emissiveIntensity: 0 });
const tailMat = new T.MeshStandardMaterial({ color: 0x300004, emissive: 0xff0400, emissiveIntensity: 0 });
// smoked red outer lens: translucent, so the LED blades and reflector inside stay visible
const tailLens = new T.MeshPhysicalMaterial({ color: 0x240204, emissive: 0x550300, emissiveIntensity: 0, metalness: 0, roughness: 0.08, clearcoat: 0.85, clearcoatRoughness: 0.08, envMapIntensity: 1.25, transparent: true, opacity: 0.45, depthWrite: false });
// lower segmented LED row (separate so it can glow a little softer than the blades)
// dark chrome reflector behind the LEDs
const drlStrip = new T.MeshStandardMaterial({ color: 0x0b1018, roughness: 0.23, metalness:.78, envMap:lacquerMap, envMapIntensity:.45, emissive: 0xeef4ff, emissiveIntensity: 0 });
const metal = new T.MeshStandardMaterial({ color: 0x9ca2ad, metalness: 0.85, roughness: 0.32, envMapIntensity: 1.2 });
const copper = new T.MeshStandardMaterial({ color: 0xb87344, metalness: 0.9, roughness: 0.3 });
const dark = new T.MeshStandardMaterial({ color: 0x1a1c22, metalness: 0.6, roughness: 0.4 });
const battMat = new T.MeshStandardMaterial({ color: 0x1c3f99, emissive: 0x1840b0, emissiveIntensity: 0.4, metalness: 0.4, roughness: 0.4 });

const mesh = (geo, mat, pos, rot) => { const m = new T.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; return m; };

// ---------- Car ----------
const car = new T.Group(); scene.add(car);
const rearLights = createRearLights(T,car,light);
const parts = {};
function addPart(name, group, explode) {
  group.userData.ex = new T.Vector3(...explode);
  car.add(group); parts[name] = group; return group;
}

// ---------- Smooth lofted body (original design) ----------
const WR = 0.365, WF = 1.46, WRr = -1.48, AR = 0.43;
function profile(pts, blur) {
  pts = pts.slice().sort((a, b) => a[0] - b[0]);
  const N = 520, x0 = -2.7, x1 = 2.7, tab = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = x0 + (x1 - x0) * i / (N - 1);
    let k = 0; while (k < pts.length - 2 && x > pts[k + 1][0]) k++;
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
    tab[i] = ay + (by - ay) * T.MathUtils.clamp((x - ax) / (bx - ax), 0, 1);
  }
  for (let pass = 0; pass < (blur || 6); pass++) {
    const c = tab.slice();
    for (let i = 3; i < N - 3; i++) tab[i] = (c[i-3] + c[i-2] + c[i-1] + c[i] + c[i+1] + c[i+2] + c[i+3]) / 7;
  }
  return x => { const f = T.MathUtils.clamp((x - x0) / (x1 - x0) * (N - 1), 0, N - 1), i = Math.floor(f), t = f - i; return tab[i] + ((tab[Math.min(i + 1, N - 1)] - tab[i]) * t); };
}
const XF = 2.56, XR = -2.58;
const bTop = profile([[-2.62,0.6],[-2.56,0.8],[-2.44,0.93],[-2.2,0.985],[-1.6,0.99],[0,0.965],[0.8,0.93],[1.5,0.87],[2.1,0.8],[2.36,0.74],[2.5,0.63],[2.6,0.5]]);
const bBot = profile([[-2.62,0.44],[-2.5,0.32],[-2.2,0.3],[2.2,0.28],[2.45,0.27],[2.6,0.4]]);
const bW = profile([[-2.62,0.6],[-2.52,0.86],[-2.3,0.945],[-1.48,0.99],[-0.6,0.95],[0.4,0.95],[1.46,0.975],[2.1,0.945],[2.4,0.86],[2.6,0.62]]);
const cTop = profile([[0.92,0.9],[0.6,1.06],[0.3,1.24],[0,1.35],[-0.4,1.41],[-1.0,1.43],[-1.45,1.34],[-1.9,1.16],[-2.2,1.03],[-2.42,0.95]], 4);
const cW = profile([[0.92,0.72],[0.4,0.8],[-1.0,0.81],[-2.0,0.76],[-2.42,0.64]]);
const arch = x => { let y = -1; [WF, WRr].forEach(c => { const d = Math.abs(x - c); if (d < AR) y = Math.max(y, WR + Math.sqrt(AR * AR - d * d)); }); return y; };
const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

function loft(nx, nu, xa, xb, fn) {
  const pos = [], idx = [];
  for (let i = 0; i <= nx; i++) {
    const t = i / nx, x = xa + (xb - xa) * (0.5 - 0.5 * Math.cos(t * PI));
    for (let j = 0; j <= nu; j++) { const p = fn(x, j / nu); pos.push(x, p[0], p[1]); }
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nu; j++) {
    const a = i * (nu + 1) + j, b = a + nu + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function orient(g, testIndex, expect) {
  const n = g.attributes.normal, v = new T.Vector3(n.getX(testIndex), n.getY(testIndex), n.getZ(testIndex));
  if (v.dot(expect) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); }
  return g;
}
const NB = 64;
function bodySec(x, u) {
  const yt = bTop(x); let yb = Math.max(bBot(x), arch(x)); yb = Math.min(yb, yt - 0.03);
  const flare = 0.03 * Math.exp(-Math.pow((x - WF) / 0.45, 2)) + 0.045 * Math.exp(-Math.pow((x - WRr) / 0.5, 2));
  const hw = bW(x) + flare;
  const ph = u * PI * 2 - PI / 2, c = Math.cos(ph), sn = Math.sin(ph), e = 2 / 4.2;
  const ym = (yt + yb) / 2, ry = (yt - yb) / 2;
  const tuck = 1 - 0.07 * Math.max(0, sn) - 0.1 * Math.max(0, -sn);
  return [ym + ry * spow(sn, e), hw * tuck * spow(c, e)];
}
const bodyGeo = orient(loft(170, NB, XR, XF, bodySec), 170 / 2 * (NB + 1) + NB / 2, new T.Vector3(0, 1, 0));
function cap(x, dir) {
  const pos = [], idx = [], ym = (bTop(x) + Math.max(bBot(x), arch(x))) / 2;
  pos.push(x + dir * 0.012, ym, 0);
  for (let j = 0; j <= NB; j++) { const p = bodySec(x, j / NB); pos.push(x, p[0], p[1]); }
  for (let j = 1; j <= NB; j++) idx.push(0, j, j + 1);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return orient(g, 0, new T.Vector3(dir, 0, 0));
}
function cabSec(x, u, scale) {
  const yb = bTop(x) - 0.05, yr = Math.max(cTop(x), yb + 0.012);
  const ph = u * PI, c = Math.cos(ph), sn = Math.sin(ph), e = 2 / 3.2;
  const h = Math.pow(sn, e);
  const z = cW(x) * spow(c, e) * (1 - 0.16 * h);
  const sc = scale || 1;
  return [yb + (yr - yb) * h * sc, z * sc];
}
const cabGeo = orient(loft(130, 44, -2.42, 0.92, cabSec), 65 * 45 + 22, new T.Vector3(0, 1, 0));
const roofGeo = orient(loft(80, 16, -1.72, 0.12, (x, u) => cabSec(x, 0.27 + u * 0.46, 1.006)), 40 * 17 + 8, new T.Vector3(0, 1, 0));

const body = new T.Group();
body.add(mesh(bodyGeo, paint));
body.add(mesh(cap(XF, 1), paint));
body.add(mesh(cap(XR, -1), paint));
// lower front intake (generic) + splitter
body.add(mesh(new T.BoxGeometry(0.12, 0.17, 1.36), gloss, [2.5, 0.38, 0]));
body.add(mesh(new T.BoxGeometry(0.4, 0.025, 1.75), gloss, [2.36, 0.26, 0]));
[1, -1].forEach(z => body.add(mesh(new T.BoxGeometry(0.16, 0.12, 0.26), gloss, [2.43, 0.4, z * 0.74], [0, z * 0.4, 0])));
// side sills
[1, -1].forEach(z => body.add(mesh(new T.BoxGeometry(1.95, 0.06, 0.05), gloss, [-0.01, 0.33, z * 0.93])));
// rear diffuser + oval tailpipes
body.add(mesh(new T.BoxGeometry(0.22, 0.12, 1.45), gloss, [-2.5, 0.37, 0]));
const pipeGeo = new T.CylinderGeometry(0.06, 0.06, 0.14, 24); pipeGeo.rotateZ(PI / 2); pipeGeo.scale(1, 0.72, 1.55);
[1, -1].forEach(z => body.add(mesh(pipeGeo, metal, [-2.58, 0.37, z * 0.6])));
// headlights: dark lens + thin DRL blade
[1, -1].forEach(z => {
  body.add(mesh(new T.BoxGeometry(0.12, 0.08, 0.46), glass, [2.4, bTop(2.4) - 0.07, z * 0.6], [0, z * 0.25, 0]));
  body.add(mesh(new T.BoxGeometry(0.1, 0.018, 0.42), drl, [2.43, bTop(2.4) - 0.045, z * 0.6], [0, z * 0.25, 0]));
});
// full-width tail light
const tailBar = mesh(new T.BoxGeometry(0.03, 0.03, 1.62), tailMat, [-2.555, bTop(-2.54) - 0.05, 0]);
body.add(tailBar);
// mirrors on stalks
[1, -1].forEach(z => {
  const m = mesh(new T.SphereGeometry(0.1, 24, 16), paint, [0.66, 1.0, z * 1.03]); m.scale.set(1.1, 0.62, 0.8); body.add(m);
  body.add(mesh(new T.BoxGeometry(0.08, 0.03, 0.1), gloss, [0.7, 0.97, z * 0.95]));
});
// flush door handles
[0.05, -0.95].forEach(x => [1, -1].forEach(z => body.add(mesh(new T.BoxGeometry(0.16, 0.018, 0.01), gloss, [x, 0.88, z * (bW(x) * 0.93 + 0.005)]))));
// shut line (door gaps) as thin dark strips
[0.62, -0.45, -1.55].forEach(x => [1, -1].forEach(z => body.add(mesh(new T.BoxGeometry(0.006, 0.5, 0.006), gloss, [x, 0.62, z * (bW(x) * 0.985 + 0.01)]))));
// integrated deploying lip spoiler
const spoiler = mesh(new T.BoxGeometry(0.22, 0.02, 1.35), gloss, [-2.38, bTop(-2.38) + 0.008, 0]);
body.add(spoiler);
const spoilerRest = spoiler.position.clone();
addPart('body', body, [0, 1.8, 0]);

const cabin = new T.Group();
cabin.add(mesh(cabGeo, glass));
cabin.add(mesh(roofGeo, paint));
addPart('cabin', cabin, [0, 2.6, 0]);

// ---------- Drivetrain ----------
const engine = new T.Group();
engine.add(mesh(new T.BoxGeometry(0.72, 0.32, 0.52), metal, [1.55, 0.56, 0]));
[1, -1].forEach(sd => {
  const bank = mesh(new T.BoxGeometry(0.68, 0.26, 0.24), metal, [1.55, 0.82, sd * 0.2], [sd * 0.7, 0, 0]);
  engine.add(bank);
  engine.add(mesh(new T.BoxGeometry(0.7, 0.06, 0.24), dark, [1.55, 0.95, sd * 0.3], [sd * 0.7, 0, 0]));
  for (let i = 0; i < 4; i++) engine.add(mesh(new T.CylinderGeometry(0.035, 0.035, 0.08, 12), copper, [1.32 + i * 0.155, 1.0, sd * 0.34], [sd * 0.7, 0, 0]));
  const turbo = mesh(new T.TorusGeometry(0.07, 0.035, 12, 24), copper, [1.4, 0.9, sd * 0.06], [0, PI / 2, 0]);
  engine.add(turbo);
});
engine.add(mesh(new T.CylinderGeometry(0.05, 0.05, 0.6, 16), dark, [1.75, 0.95, 0], [0, 0, PI / 2]));
engine.position.y = -0.2;
addPart('engine', engine, [0, 0.9, 0]);

const gearbox = new T.Group();
gearbox.add(mesh(new T.CylinderGeometry(0.16, 0.25, 0.72, 28), metal, [0.84, 0.48, 0], [0, 0, PI / 2]));
addPart('gearbox', gearbox, [0, 0.55, 0]);

const shaft = new T.Group();
shaft.add(mesh(new T.CylinderGeometry(0.04, 0.04, 2.1, 12), dark, [-0.38, 0.38, 0], [0, 0, PI / 2]));
[1, -1].forEach(z => shaft.add(mesh(new T.CylinderGeometry(0.035, 0.035, 4.2, 10), gloss, [-0.2, 0.27, z * 0.34], [0, 0, PI / 2])));
[1, -1].forEach(z => shaft.add(mesh(new T.BoxGeometry(0.5, 0.18, 0.3), dark, [-2.05, 0.32, z * 0.42])));
addPart('shaft', shaft, [0, 0.15, 0]);

const diff = new T.Group();
diff.add(mesh(new T.SphereGeometry(0.17, 24, 16), metal, [WRr, WR, 0]));
diff.add(mesh(new T.CylinderGeometry(0.035, 0.035, 1.45, 12), dark, [WRr, WR, 0], [PI / 2, 0, 0]));
diff.add(mesh(new T.CylinderGeometry(0.035, 0.035, 1.45, 12), dark, [WF, WR, 0], [PI / 2, 0, 0]));
addPart('diff', diff, [0, 0.35, 0]);

const strut = new T.Group();
[[WF, 1], [WF, -1], [WRr, 1], [WRr, -1]].forEach(([x, z]) => {
  strut.add(mesh(new T.CylinderGeometry(0.035, 0.035, 0.4, 12), metal, [x, 0.6, z * 0.66]));
  strut.add(mesh(new T.CylinderGeometry(0.085, 0.085, 0.15, 20), rubber, [x, 0.74, z * 0.66]));
});
addPart('strut', strut, [0, 1.05, 0]);

const battery = new T.Group();
battery.add(mesh(new T.BoxGeometry(0.36, 0.2, 0.5), battMat, [-2.0, 0.6, 0]));
addPart('battery', battery, [-0.5, 0.8, 0]);

// ---------- Wheels ----------
const wheels = [];
function makeWheel(x, side) {
  const root = new T.Group(); root.position.set(x, WR, side * 0.835);
  const inner = new T.Group(); inner.scale.z = side; root.add(inner);
  const spin = new T.Group(); inner.add(spin);
  const V2 = (a, b) => new T.Vector2(a, b);
  const tireG = new T.LatheGeometry([V2(0.262,-0.13),V2(0.3,-0.143),V2(0.343,-0.135),V2(0.361,-0.1),V2(0.366,0),V2(0.361,0.1),V2(0.343,0.135),V2(0.3,0.143),V2(0.262,0.13)], 72);
  tireG.rotateX(PI / 2);
  const tire = mesh(tireG, rubber); spin.add(tire);
  const lipG = new T.LatheGeometry([V2(0.255,-0.13),V2(0.268,-0.13),V2(0.27,0.115),V2(0.262,0.128),V2(0.248,0.122)], 72);
  lipG.rotateX(PI / 2); spin.add(mesh(lipG, rimMat));
  spin.add(mesh(new T.CircleGeometry(0.26, 48), new T.MeshStandardMaterial({ color: 0x030304, roughness: 1 }), [0, 0, -0.07]));
  const hub = mesh(new T.CylinderGeometry(0.068, 0.075, 0.05, 28), rimMat, [0, 0, 0.1], [PI / 2, 0, 0]); spin.add(hub);
  spin.add(mesh(new T.CylinderGeometry(0.035, 0.035, 0.052, 20), gloss, [0, 0, 0.105], [PI / 2, 0, 0]));
  for (let i = 0; i < 10; i++) {
    const a = i * PI * 2 / 10;
    const sp = mesh(new T.BoxGeometry(i % 2 ? 0.022 : 0.034, 0.2, 0.028), rimMat);
    sp.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.09 - (i % 2) * 0.012);
    sp.rotation.set(0.12 * Math.cos(a + PI / 2) * 0, 0, a - PI / 2);
    spin.add(sp);
  }
  const disc = mesh(new T.CylinderGeometry(0.215, 0.215, 0.028, 48), discMat, [0, 0, 0.005], [PI / 2, 0, 0]); spin.add(disc);
  const cal = mesh(new T.BoxGeometry(0.2, 0.1, 0.075), caliperMat, [0.11, 0.15, 0.04], [0, 0, -0.62]); inner.add(cal);
  addPart('w' + wheels.length, root, [0, 0, side * 1.25]);
  wheels.push({ root, spin, front: x > 0 });
}
makeWheel(WF, 1); makeWheel(WF, -1); makeWheel(WRr, 1); makeWheel(WRr, -1);
Object.values(parts).forEach(p => p.userData.base = p.position.clone());


// ---------- Real 3D model (CC BY, Res1n) ----------
let useModel = false, spoilerRig = null;
const drivetrain = ['engine', 'gearbox', 'shaft', 'diff', 'strut', 'battery'];
const interiorMat = new T.MeshStandardMaterial({ color: 0x030405, roughness: 0.78, envMapIntensity: 0.24 });
const leatherMat = new T.MeshStandardMaterial({ color: 0x040405, roughness: 0.72, envMapIntensity: 0.32 });
const seatMat = new T.MeshStandardMaterial({ color: new T.Color(0x18191e).convertSRGBToLinear(), roughness: 0.84, envMapIntensity: 0.45 });
const chromeMat = new T.MeshStandardMaterial({ color: 0x9aa0aa, metalness: 1, roughness: 0.18, envMapIntensity: 1.4 });
const sealMat = new T.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.8 });
const windowTrim = new T.MeshPhysicalMaterial({
  color: 0x08090b, metalness: 0.12, roughness: 0.48,
  clearcoat: 0.14, clearcoatRoughness: 0.36, envMapIntensity: 0.42,
});
const realGlass = new T.MeshPhysicalMaterial({
  color: 0x040609, metalness: 0, roughness: 0.09, transparent: true, opacity: 0.82,
  clearcoat: 0.62, clearcoatRoughness: 0.08, envMapIntensity: 0.9,
  side: T.DoubleSide, depthWrite: false,
});
const windshieldGlass = realGlass.clone();
windshieldGlass.opacity = 0.54;
const sideGlass = realGlass.clone();
sideGlass.side = T.FrontSide;
sideGlass.roughness = 0.17;
sideGlass.clearcoat = 0.16;
sideGlass.clearcoatRoughness = 0.22;
sideGlass.envMapIntensity = 0.48;
const silverM = metal.clone(), blackM = gloss.clone();
const blackChrome = new T.MeshStandardMaterial({
  color: 0x17191c, metalness: 0.94, roughness: 0.21, envMapIntensity: 0.86,
});
// Shared uniforms switch both headlamps without loading another car.
const opticSelect = document.getElementById('opticStyle');
const styles = {
  black: {trim:0x14181f, shell:0x050608, tint:0xa0bade, led:0xdceaff, strength:.42},
  ice: {trim:0x122d46, shell:0x050c18, tint:0x319dff, led:0x78ccff, strength:.86},
  titanium: {trim:0x64554a, shell:0x181510, tint:0xffbf77, led:0xffecd1, strength:.72}
};
const opticTint = {value:new T.Color()};
const opticPower = {value:0};
const opticShell = new T.MeshStandardMaterial({metalness:.87,roughness:.275,envMap:lacquerMap,envMapIntensity:.42});
const opticGlass = new T.MeshPhysicalMaterial({
  color:0x111926,transparent:true,opacity:.12,roughness:.095,metalness:0,
  clearcoat:1,clearcoatRoughness:.09,depthWrite:false,envMap:lacquerMap,envMapIntensity:.76
});
function applyOptics(name) {
  const s=styles[name];
  opticSelect.value=name;
  opticTint.value.setHex(s.tint).convertSRGBToLinear();
  opticPower.value=s.strength;
  opticShell.color.setHex(s.shell).convertSRGBToLinear();
  drlStrip.emissive.setHex(s.led).convertSRGBToLinear();
  drl.emissive.copy(drlStrip.emissive);
}
const requestedOptic = new URLSearchParams(location.search).get('optic');
let initialOptic='black';
try { initialOptic=localStorage.getItem('rs7.mansory.optic') || 'black'; } catch {}
applyOptics(Object.hasOwn(styles,requestedOptic) ? requestedOptic :
  Object.hasOwn(styles,initialOptic) ? initialOptic : 'black');
opticSelect.onchange=()=>{
  applyOptics(opticSelect.value);
  remember('optic',opticSelect.value);
  const url=new URL(location.href);
  url.searchParams.set('optic',opticSelect.value);
  history.replaceState(null,'',url);
};
function opticsShader(shader) {
  shader.uniforms.opticTint=opticTint;
  shader.uniforms.opticPower=opticPower;
  shader.fragmentShader='uniform vec3 opticTint; uniform float opticPower;\n'+shader.fragmentShader;
}
opticGlass.onBeforeCompile=shader=>{
  opticsShader(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`
    vec3 eye = normalize(vViewPosition);
    vec3 ray = reflect(-eye,normal);
    // Softbox reflections follow the curved cover as the camera moves.
    float grazing = pow(1.-clamp(abs(dot(normal,eye)),0.,1.),2.4);
    float stripe = ray.y + .24*ray.x;
    float panel = 1.-smoothstep(.015,.21,abs(stripe-.69));
    float glint = 1.-smoothstep(.0,.028+fwidth(stripe),abs(stripe-.78));
    float edge = 1.-smoothstep(.0,.075,abs(stripe-.12));
    vec3 tint = mix(vec3(.72,.83,1.),opticTint,.45);
    gl_FragColor.rgb = min(outgoingLight,vec3(.48)) +
        tint*(.055+.31*panel+.46*glint+.18*edge+.34*grazing);
    gl_FragColor.a = min(.38,opacity+.19*grazing+.085*panel+.088*glint+.045*edge);
    #include <tonemapping_fragment>`);
};
opticShell.onBeforeCompile=shader=>{
  opticsShader(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`
    float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    gl_FragColor.rgb = min(outgoingLight*.31,vec3(.09)) + opticTint*opticPower*(.0015+.058*edge);
    #include <tonemapping_fragment>`);
};
const signalPhase = { value: -1 };
const matrixPhase = { value: 1 };
const matMap = {
  tire:rubber, rimDark:rimMat, rimBright:rimFace, chrome:chromeMat,
  plasticblack:blackM, plasticGlossy:blackM, reflectB:chromeMat
};
function chamferedBox(width, height, depth, bevel) {
  const x = width / 2 - bevel, y = height / 2 - bevel;
  const shape = new T.Shape();
  shape.moveTo(-x, -y); shape.lineTo(x, -y); shape.lineTo(x, y); shape.lineTo(-x, y); shape.closePath();
  return new T.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1,
  }).translate(0, 0, bevel - depth / 2);
}

let cabinRoof;
// Per-instance finishes. Keep maps, logos, switchgear, screens and exterior materials intact.
const blackCabin = new URLSearchParams(location.search).get('interior') !== 'original';
const nativeCabin=blackCabin && new URLSearchParams(location.search).get('interior')!=='legacy';
const upholstery=new Map();
function blackTrim(m,key){
  const spec={
    // Match black upholstery under the site's much stronger studio reflections.
    int_leather:['leather',.009,.68,.04],int_seat_texture:['seat',.014,.69,.04],
    fabric:['fabric',.019,.85,.04],int_fabric:['fabric',.019,.85,.04],
    int_stitch_double:['stitch',.045,.65,.08],seat_logo:['logo',.65,.65,.4]
  }[key];
  if(!spec)return;
  const [id,v,roughness,metalness]=spec;
  m.color.setRGB(v,v,v);
  m.roughness=roughness;
  m.metalness=metalness;
  m.envMapIntensity=.19;
  const alpha=id==='stitch'||id==='logo';
  if(!upholstery.has(id)){
    const load=suffix=>{
      const tex=new T.TextureLoader().load('mansory/black/'+id+suffix+'.webp',()=>{lookDirty=true});
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.flipY=false;
      tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      return tex;
    };
    upholstery.set(id,[load('-n'),load('-mask')]);
  }
  const [normal,mask]=upholstery.get(id);
  if(id==='fabric'){
    m.emissive.setRGB(.006,.006,.006);
    m.emissiveMap=mask;
  }
  m.normalMap=normal;
  m.normalScale.set(1,-1);
  if(alpha){m.alphaMap=mask;m.alphaTest=.4;}
  else m.map=mask; // Linear AO in the original UV channel, multiplied by the skin colour.
}
function finishCabin(root) {
  if(!blackCabin)return;
  const finishes={
    int_leather:[.022,.49],int_seat_texture:[.032,.60],leather:[.019,.55],
    leather_dot:[.09,.62],alc:[.16,.78],fabric:[.032,.77],int_fabric:[.025,.74],
    int_plastic:[.018,.55],int_plastic_smooth:[.012,.36],carpet:[.12,.92],
    seatbelt:[.026,.77],plastic_textured:[.028,.68]
  };
  const variants=new Map();
  root.traverse(o=>{
    if(!o.isMesh)return;
    const src=o.material;
    const key=src.name.replace(/^rs7_AE_/,'');
    const finish=finishes[key] || (nativeCabin && /^(seat_logo|int_stitch_double)$/.test(key)?[1,.5]:null);
    const mapped=/InteriorA_|InteriorTillingB_|Coloured_/.test(src.name);
    if(!finish && !mapped)return;
    if(!variants.has(src)){
      const m=src.clone();
      if(finish){
        const [v,roughness]=finish;
        m.color.setRGB(v*.92,v,v*1.08);
        m.roughness=roughness;
        m.metalness=.035;
        m.envMapIntensity=.48;
        if(nativeCabin)blackTrim(m,key);
      }else{
        m.color.setRGB(.34,.36,.39);
        m.envMapIntensity=.68;
      }
      variants.set(src,m);
    }
    o.material=variants.get(src);
  });
}
function installInterior(interior, donor) {
  finishCabin(donor);
  donor.rotation.y = PI / 2;
  donor.scale.set(97, 97, 98);
  donor.position.set(0.007, 0, 0);
  const liner = donor.getObjectByName('CabinRoof');
  cabinRoof = new T.Group();
  donor.add(cabinRoof);
  cabinRoof.add(liner);
  donor.traverse(o => {
    if (!o.isMesh) return;
    o.receiveShadow = false;
    if (o.material.name.includes('emissisve')) {
      o.material.toneMapped = false;
    }
  });
  interior.add(donor);
}

// ---------- Detailed drivetrain (shown in X-ray mode) ----------
const ghostMats = [];
const dtSpin = { turbos: [], shafts: [], halfs: [] };
let dtGroup = null, battGlow = null;
function buildDrivetrain(fx, rx, hz, wr) {
  const g = new T.Group(); g.userData.base = new T.Vector3(); car.add(g); dtGroup = g; g.visible = false;
  // Tag the actual assemblies before moving them into the running gear rig.
  let firstMesh = 0;
  function finishAssembly(name) {
    for (const child of g.children.slice(firstMesh)) child.userData.assembly = name;
    firstMesh = g.children.length;
  }
  const M2 = (o) => new T.MeshStandardMaterial(o);
  const block = M2({ color: 0x80858f, metalness: 0.85, roughness: 0.38, envMapIntensity: 1.3 });
  const dmet = M2({ color: 0x3b3e45, metalness: 0.8, roughness: 0.42 });
  const blk = M2({ color: 0x0d0e11, metalness: 0.4, roughness: 0.3 });
  const cover = new T.MeshPhysicalMaterial({ color: 0x090b10, metalness: 0.30, roughness: 0.46, clearcoat: 0.28, envMapIntensity: 0.65 });
  const red = new T.MeshPhysicalMaterial({ color: 0xb3122a, metalness: 0.4, roughness: 0.3, clearcoat: 1 });
  const cu = M2({ color: 0xc07a45, metalness: 0.95, roughness: 0.28 });
  const heat = M2({ color: 0x8e7563, metalness: 0.9, roughness: 0.35 });
  const rub = M2({ color: 0x111114, roughness: 0.9 });
  const alu = M2({ color: 0xb9bec8, metalness: 0.9, roughness: 0.25 });
  const cool = M2({ color: 0x2b313b, metalness: 0.6, roughness: 0.5 });
  const plastic = M2({ color: 0x1b1c20, roughness: 0.7 });
  battGlow = M2({ color: 0x1c3f99, emissive: 0x2a5bff, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.4 });
  const add = (geo, mat, p, r, parent) => { const m = new T.Mesh(geo, mat); m.position.set(...p); if (r) m.rotation.set(...r); m.castShadow = true; (parent || g).add(m); return m; };
  const cylX = (r1, r2, len, mat, p, seg, parent) => add(new T.CylinderGeometry(r1, r2, len, seg || 24), mat, p, [0, 0, PI / 2], parent);
  const cylZ = (r1, r2, len, mat, p, seg, parent) => add(new T.CylinderGeometry(r1, r2, len, seg || 24), mat, p, [PI / 2, 0, 0], parent);
  const ex = fx + 0.18;                       // engine centre (longitudinal, ahead of the front axle)

  // The 90-degree V8 has two banks, with the hot-side plumbing between them.
  const pipe = (points, radius, material, parent = g) => {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    return add(new T.TubeGeometry(path, Q.seg === 1 ? 10 : 18, radius, 8, false), material, [0, 0, 0], null, parent);
  };
  const housing = (w, h, d, radius, mat, at, parent) => add(chamferedBox(w, h, d, radius), mat, at, null, parent);
  housing(0.67, 0.27, 0.46, 0.035, block, [ex, 0.42, 0]);
  housing(0.56, 0.12, 0.39, 0.022, dmet, [ex - 0.03, 0.24, 0]);
  housing(0.65, 0.022, 0.44, 0.008, alu, [ex, 0.315, 0]);
  const cap = new T.CylinderGeometry(0.019, 0.021, 0.012, 10);
  const ignitionCoil = chamferedBox(0.065, 0.027, 0.054, 0.006);
  const castingRib = new T.BoxGeometry(0.013, 0.098, 0.027);
  [1, -1].forEach(side => {
    const bank = new T.Group();
    bank.position.set(ex - side * 0.025, 0.49, side * 0.11);
    bank.rotation.x = side * PI / 4;
    g.add(bank);
    housing(0.61, 0.19, 0.237, 0.022, block, [0, 0.083, 0], bank);
    housing(0.66, 0.076, 0.25, 0.012, alu, [0, 0.204, 0], bank);
    housing(0.62, 0.081, 0.229, 0.016, cover, [0, 0.27, 0], bank);
    housing(0.5, 0.012, 0.039, 0.004, red, [0, 0.32, side * 0.075], bank);
    for (let i = 0; i < 4; i++) {
      const x = -0.225 + i * 0.15;
      add(ignitionCoil, dmet, [x, 0.316, -side * 0.032], null, bank);
      add(cap, alu, [x, 0.315, side * 0.096], null, bank);
      add(castingRib, block, [x + 0.036, 0.117, side * 0.116], null, bank);
      pipe([[x, 0.161, -side * 0.12], [x * 0.69, 0.183, -side * 0.193],
        [0.028, 0.264, -side * 0.225]], 0.022, heat, bank);
    }
    pipe([[-0.26, 0.323, -side * 0.073], [0.06, 0.328, -side * 0.074],
      [0.27, 0.301, -side * 0.079]], 0.011, rub, bank);
    // Intake runners sit outside the banks, with flexible couplers at the front.
    pipe([[ex - 0.26, 0.66, side * 0.365], [ex + 0.07, 0.69, side * 0.389],
      [ex + 0.28, 0.62, side * 0.36], [ex + 0.41, 0.54, side * 0.30]], 0.047, plastic);
    cylX(0.049, 0.049, 0.025, alu, [ex + 0.21, 0.659, side * 0.37], 14);
  });
  finishAssembly('V8 engine');
  // Compressor lips face forward. Hot housings and their oil feeds stay behind them.
  const hotShell = M2({color:0x854338,metalness:.78,roughness:.36,envMapIntensity:.55});
  const compressorLip = new T.TorusGeometry(0.051, 0.012, 8, 18);
  const compressorVane = new T.BoxGeometry(0.011, 0.041, 0.008);
  [1, -1].forEach(side => {
    const unit = new T.Group();
    unit.position.set(ex + side * 0.065, 0.748, side * 0.116);
    unit.rotation.y = PI / 2; g.add(unit);
    // Heat shields and retaining bands above the two exhaust housings.
    for (const [x,r,h,mat] of [[1.578,.077,.184,hotShell],[1.496,.081,.012,alu],
      [1.648,.081,.013,alu],[1.698,.072,.082,block],[1.742,.064,.012,dmet]]) {
      cylX(r,r,h,mat,[x,.787,side*.091],24);
    }
    add(new T.TorusGeometry(0.052, 0.026, 8, 18), heat, [0, 0, -0.053], null, unit);
    add(new T.CylinderGeometry(0.058, 0.046, 0.059, 18), alu, [0, 0, -0.016], [PI / 2, 0, 0], unit);
    add(compressorLip, alu, [0, 0, 0.021], null, unit);
    const impeller = new T.Group();
    impeller.position.z = 0.024; unit.add(impeller);
    for (let i = 0; i < 7; i++) {
      const angle = i * 2 * PI / 7;
      add(compressorVane, cu, [-0.024 * Math.sin(angle), 0.024 * Math.cos(angle), 0], [0, 0, angle + 0.32], impeller);
    }
    dtSpin.turbos.push(impeller);
    pipe([[ex + side * 0.065, 0.803, side * 0.116], [ex + 0.185, 0.82, side * 0.157],
      [ex + 0.284, 0.742, side * 0.264], [ex + 0.442, 0.565, side * 0.294]], 0.033, alu);
    pipe([[ex - 0.03, 0.83, side * 0.108], [ex - 0.19, 0.88, side * 0.144],
      [ex - 0.29, 0.735, side * 0.22]], 0.008, metal);
  });

  finishAssembly('Twin turbochargers');
  // Accessory drive and heat exchangers behind the front bumper.
  const pulleyX = ex + 0.344;
  [[0.375, 0, 0.075], [0.53, 0.13, 0.044], [0.48, -0.145, 0.053]].forEach(([y, z, radius]) => {
    cylX(radius, radius, 0.038, dmet, [pulleyX, y, z], 20);
    cylX(radius * 0.42, radius * 0.42, 0.012, alu, [pulleyX + 0.024, y, z], 14);
  });
  const belt = new T.CatmullRomCurve3([
    [0.36, -0.054], [0.302, 0], [0.358, 0.073], [0.529, 0.174],
    [0.576, 0.13], [0.535, -0.15], [0.46, -0.2],
  ].map(([y, z]) => new T.Vector3(pulleyX, y, z)), true);
  add(new T.TubeGeometry(belt, 30, 0.009, 6, true), rub, [0, 0, 0]);
  finishAssembly('Accessory drive');
  // A mipmapped core keeps the fin pattern visible at oblique angles.
  const coolerX = fx + .66;
  const coreTile = document.createElement('canvas');
  coreTile.width=128; coreTile.height=64;
  const grid=coreTile.getContext('2d');
  grid.fillStyle='#101318'; grid.fillRect(0,0,128,64);
  for(let x=0;x<128;x+=8) {
    grid.fillStyle='#43474e'; grid.fillRect(x,0,3,64);
    grid.fillStyle='#747983'; grid.fillRect(x,0,1,64);
  }
  for(let y=0;y<64;y+=16) {
    grid.fillStyle='#020406'; grid.fillRect(0,y,128,4);
    grid.fillStyle='#92979d'; grid.fillRect(0,y+1,128,1);
  }
  const frameMetal=M2({color:0x363a40,roughness:.49,metalness:.83,envMapIntensity:.38});
  const mounting=M2({color:0x080a0c,metalness:.52,roughness:.58,envMapIntensity:.15});
  function coreMaterial(u,v) {
    const map=new T.CanvasTexture(coreTile);
    map.encoding=T.sRGBEncoding;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.repeat.set(u,v);
    map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    return new T.MeshBasicMaterial({map,toneMapped:false});
  }
  const sideCore=coreMaterial(1.5,3);
  function radiator(x,y,z,w,h,angle,material) {
    const frame=new T.Group();
    frame.position.set(x,y,z);
    frame.rotation.y=angle;
    g.add(frame);
    housing(.052,h,w,.005,mounting,[0,0,0],frame);
    add(new T.PlaneGeometry(w-.032,h-.027),material,[.027,0,0],[0,PI/2,0],frame);
    for(const side of [-1,1]) {
      housing(.068,.016,w,.003,frameMetal,[0,side*(h-.016)/2,0],frame);
      housing(.067,h,.022,.004,frameMetal,[0,0,side*(w-.022)/2],frame);
    }
    return frame;
  }
  const mainCore=radiator(coolerX,.466,0,1.01,.347,0,coreMaterial(7,5));
  for(const side of [-1,1]) {
    housing(.065,.32,.039,.008,mounting,[0,0,side*.523],mainCore);
    housing(.013,.31,.01,.002,mounting,[.032,0,side*.225],mainCore);
    radiator(fx+.562,.414,side*.638,.227,.254,-side*.53,sideCore);
    pipe([[fx+.547,.366,side*.59],[fx+.478,.377,side*.51],
      [ex+.30,.62,side*.35]],.032,rub);
    pipe([[fx+.524,.483,side*.635],[fx+.432,.55,side*.582],
      [ex+.277,.61,side*.41]],.022,rub);
    cylX(.037,.037,.018,frameMetal,[fx+.49,.372,side*.527],14);
  }
  finishAssembly('Radiator');
  const bay = new T.Group(), intake = new T.Group(), insert = new T.Group();
  const tankMat = M2({ color: 0xa1a497, roughness: 0.75 });
  housing(0.17, 0.115, 0.16, 0.022, tankMat, [ex - 0.28, 0.763, 0.55],bay);
  add(new T.CylinderGeometry(0.033, 0.037, 0.022, 12), cool, [ex - 0.28, 0.833, 0.55],null,bay);
  add(new T.CylinderGeometry(0.038, 0.042, 0.026, 12), blk, [ex + 0.143, 0.813, -0.294]);
  pipe([[ex - 0.28, 0.743, 0.52], [ex - 0.15, 0.74, 0.445], [ex + 0.2, 0.61, 0.50],
    [coolerX - 0.05, 0.596, 0.452]], 0.018, rub,bay);
  // Keep body-mounted trim out of the exploded drivetrain. The centre
  // insert comes off for turbo inspection, leaving the intake installed.
  g.add(bay,intake,insert);
  Object.assign(g.userData,{trim:bay,intake,insert});
  let trim = bay;
  const graphite = M2({color:0x141519,roughness:.74,envMapIntensity:.16});
  const inset = M2({color:0x090a0c,roughness:.87,envMapIntensity:.09});
  const rubber = M2({color:0x060709,roughness:.63,envMapIntensity:.18});
  const satin = M2({color:0x292b31,roughness:.48,metalness:.36,envMapIntensity:.3});
  const alloy = M2({color:0x636873,metalness:.73,roughness:.45,envMapIntensity:.56});
  const cable = M2({color:0x950d0c,roughness:.56,envMapIntensity:.26});
  // The studio softboxes are tuned for exterior paint. Attenuate their
  // contribution on recessed trim under the open hood.
  for(const [material,shade] of [[graphite,.185],[inset,.105],[rubber,.137],[satin,.279],[alloy,.65],[cable,.59]]) {
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <tonemapping_fragment>',
        'gl_FragColor.rgb *= ' + shade + ';\n#include <tonemapping_fragment>');
    };
    material.customProgramCacheKey = () => 'engine-' + shade;
  }
  // Fine moulded grain, shared by the moulding and hood insulation.
  const grain = new Uint8Array(128*128*4);
  let seed=45;
  for (let i=0;i<grain.length;i+=4) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    grain[i]=grain[i+1]=grain[i+2]=seed>>>24;
    grain[i+3]=255;
  }
  const texture = new T.DataTexture(grain,128,128,T.RGBAFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(5,5);
  texture.generateMipmaps=true;
  texture.minFilter=T.LinearMipMapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  graphite.bumpMap=inset.bumpMap=texture;
  graphite.bumpScale=inset.bumpScale=.00048;
  g.userData.lining = graphite;
  const pad = (x,y,z,w,h,d,m=graphite,b=.005) => housing(w,h,d,b,m,[x,y,z],trim);
  const stud = (x,y,z,r,h,m) => add(new T.CylinderGeometry(r,r,h,16),m,[x,y,z],null,trim);
  const hose = (points,r,m=rubber) => pipe(points,r,m,trim);
  function panel(points,y,thickness,mat,bevel=.006) {
    const shape = new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));
    const geo = new T.ExtrudeGeometry(shape,{depth:thickness,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1});
    return add(geo,mat,[0,y-thickness,0],[-PI/2,0,0],trim);
  }
  function symmetric(outline,...args) {
    return panel([...outline,...outline.slice().reverse().map(([x,z])=>[x,-z])],...args);
  }
  // Firewall, scuttle and front lock carrier close the gaps to the fenders.
  pad(1.22,.708,0,.1,.395,1.32,inset);
  pad(1.311,.893,0,.13,.049,1.37,graphite).rotation.z=-.09;
  hose([[1.34,.915,-.68],[1.365,.926,0],[1.34,.915,.68]],.012);
  symmetric([[2.167,.505],[2.221,.501],[2.317,.4],[2.343,.22]],.73,.08,graphite);
  pad(2.25,.748,0,.09,.024,.81,satin);
  pad(2.262,.763,0,.059,.018,.076,inset);
  trim = intake;
  // Stepped moulding, recessed centre and oil filler.
  for (const side of [-1,1]) {
    panel([[1.36,.235],[1.426,.32],[1.755,.373],[1.907,.34],[1.935,.24],
      [1.829,.174],[1.862,.111],[1.782,.094],[1.715,.185],[1.43,.185],[1.36,.15]]
      .map(([x,z])=>[x,z*side]),.847,.088,graphite,.012);
  }
  pad(1.821,.85,0,.087,.045,.209,graphite,.009);
  trim = insert;
  symmetric([[1.37,.185],[1.477,.244],[1.728,.24],[1.777,.119]],.874,.032,satin,.012);
  symmetric([[1.409,.163],[1.478,.194],[1.703,.192],[1.773,.119]],.887,.016,inset,.004);
  pad(1.584,.892,0,.348,.006,.009,graphite,.001);
  trim = intake;
  stud(1.777,.864,-.295,.059,.018,inset);
  stud(1.777,.876,-.295,.043,.012,rubber);
  pad(1.777,.885,-.295,.024,.012,.069,graphite,.003);
  pad(1.813,.879,0,.082,.018,.161,satin,.003);
  for(let i=0;i<4;i++) add(new T.TorusGeometry(.021,.0033,7,28),alu,
    [1.803,.891,(i-1.5)*.032],[-PI/2,0,0],trim);
  const badge = document.createElement('canvas');
  badge.width=512; badge.height=256;
  const ctx=badge.getContext('2d');
  ctx.fillStyle='#d80720'; ctx.fillRect(94,48,142,158);
  ctx.fillStyle='#eee'; ctx.font='italic bold 159px Arial,sans-serif'; ctx.fillText('RS',161,184);
  const print = new T.CanvasTexture(badge);
  const emblem = add(new T.PlaneGeometry(.09,.045),new T.MeshBasicMaterial({map:print,transparent:true,depthWrite:false}),
    [1.844,.89,0],null,trim);
  emblem.rotation.order='YXZ'; emblem.rotation.set(-PI/2,PI/2,0);
  trim = insert;
  const lettering=document.createElement('canvas');
  lettering.width=512; lettering.height=128;
  const ink=lettering.getContext('2d');
  ink.fillStyle='#adb0b8'; ink.font='italic bold 82px Arial,sans-serif';
  ink.textAlign='center'; ink.fillText('V8   TFSI',256,96);
  const nameplate=add(new T.PlaneGeometry(.159,.04),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(lettering),transparent:true,depthWrite:false
  }),[1.655,.899,0],null,trim);
  nameplate.rotation.copy(emblem.rotation);
  trim = intake;
  symmetric([[2.047,.212],[2.106,.318],[2.181,.327],[2.21,.285]],.797,.083,graphite,.01);
  for(const s of [-1,1]) {
    trim = intake;
    const z = v=>s*v;
    for(let i=0;i<5;i++)
      pad(1.49+.041*i,.861,z(.29),.016,.012,.094,satin,.003).rotation.y=-s*.29;
    panel([[2.042,z(.061)],[2.068,z(.191)],[2.142,z(.293)],[2.177,z(.282)],[2.177,z(.014)],[2.115,z(.017)]],.813,.02,satin);
    hose([[1.79,.791,z(.121)],[1.961,.812,z(.129)],[2.094,.761,z(.144)]],.064);
    for(let j=0;j<13;j++) {
      const x=1.88+j*.014;
      cylX(.067,.067,j===0||j===12?.012:.005,j===0||j===12?alloy:graphite,
        [x,.807-.29*Math.max(0,x-1.96),z(.126+(x-1.88)*.081)],24,trim).rotation.z=PI/2-(j>5?.29:0);
    }
    trim = bay;
    // Upper wheelhouse, strut tower and wiring looms.
    pad(1.718,.689,z(.557),.845,.179,.28,inset,.024);
    panel([[1.29,z(.647)],[1.33,z(.785)],[1.76,z(.777)],[2.064,z(.616)],[2.19,z(.464)],[2.149,z(.392)],[1.95,z(.54)]],.817,.075,graphite);
    stud(1.518,.803,z(.564),.101,.065,satin);
    stud(1.518,.844,z(.564),.064,.024,alloy);
    stud(1.518,.861,z(.564),.043,.015,rubber);
    for(let i=0;i<3;i++) {
      const a=2*PI*i/3;
      stud(1.518+.075*Math.sin(a),.846,z(.564+.075*Math.cos(a)),.011,.017,alloy);
    }
    for(let i=0;i<3;i++) hose([[1.356,.845,z(.34+i*.022)],[1.58,.82,z(.398+i*.023)],
      [1.825,.807,z(.396+i*.024)],[1.978,.796,z(.315+i*.025)],[2.078,.756,z(.225+i*.021)]],.012,i===1?satin:rubber);
    pad(1.847,.795,z(.528),.242,.097,.177,rubber,.014).rotation.y=-s*.26;
    const moduleMat=s<0?alloy:satin;
    pad(1.847,.851,z(.528),.216,.03,.165,moduleMat).rotation.y=-s*.26;
    for(let i=-4;i<=4;i++) pad(1.85+i*.018,.87,z(.528+i*.0047),.008,.01,.127,moduleMat,.002).rotation.y=-s*.26;
    for(let j=0;j<4;j++) {
      const x=1.416+.169*j;
      stud(x,.828,z(.7-.025*j),.013,.009,rubber);
      stud(x,.834,z(.7-.025*j),.006,.005,alloy);
      stud(2.25,.765,z(.118+.081*j),.012,.012,inset);
    }
    hose([[1.88,.773,z(.29)],[1.984,.81,z(.334)],[2.039,.78,z(.437)],[2.05,.57,z(.53)]],.025);
  }
  hose([[1.335,.821,.485],[1.412,.87,.59],[1.6,.846,.677],[1.775,.864,.62]],.014,cable);
  pad(1.781,.877,.601,.072,.029,.056,cable);
  // The oil cap and intake sit over the original exposed engine.
  housing(.228,.085,.442,.014,inset,[1.973,.745,0],intake);
  for (const side of [-1,1]) {
    pad(1.646,.738,.74*side,.704,.111,.127,inset,.016);
    pad(1.89,.709,.486*side,.43,.077,.244,inset,.012);
    pad(1.425,.825,.556*side,.221,.019,.245,graphite);
    for (let i=0;i<5;i++) {
      hose([[1.428,.837,side*(.3+i*.017)],[1.504,.855,side*(.373+i*.016)],
        [1.656,.815,side*(.407+i*.017)]],.006,i===2?alloy:rubber);
    }
    for(let i=0;i<3;i++){
      const x=1.986+i*.023;
      hose([[x,.794,side*.386],[x+.025,.778,side*.413],[x+.02,.759,side*.47]],.008,rubber);
    }
    for(let i=0;i<6;i++) pad(1.319,.923,side*(.205+.061*i),.015,.009,.049,inset,.002);
  }
  for (const side of [-1,1]) {
    for(let i=0;i<3;i++) {
      const z=side*(.388+i*.024);
      hose([[1.63,.807,z],[1.787,.83,z],[1.928,.835,z],[1.981,.817,z*.94],
        [2.028,.803,z*.73],[2.111,.744,z*.74]],.009,i===0?alloy:rubber);
    }
    hose([[1.42,.826,.488*side],[1.525,.871,.444*side],[1.603,.852,.453*side],
      [1.689,.824,.51*side],[1.752,.805,.532*side]],.017,satin);
    for(let i=0;i<4;i++) {
      const x=1.769+.156*(i%2);
      const z=side*(.528+(x-1.847)*.26+(i<2?-.059:.059));
      stud(x,.874,z,.009,.008,inset);
      stud(x,.879,z,.005,.004,alloy);
    }
  }
  // Batch stationary trim by finish to keep phone draw calls low.
  for (const trim of [bay,intake,insert]) {
    const batches = new Map();
    for(const item of [...trim.children]) {
      if(item===emblem || item===nameplate) continue;
      const geo=item.geometry;
      item.updateMatrix();
      geo.applyMatrix4(item.matrix);
      const {position,normal,uv}=geo.attributes;
      if(!batches.has(item.material)) batches.set(item.material,{p:[],n:[],coords:[],indices:[]});
      const {p,n,coords,indices}=batches.get(item.material);
      const base=p.length/3;
      for(let i=0;i<position.count;i++){
        p.push(position.getX(i),position.getY(i),position.getZ(i));
        n.push(normal.getX(i),normal.getY(i),normal.getZ(i));
        if(item.material.bumpMap) coords.push(uv.getX(i),uv.getY(i));
      }
      for(let i=0;i<(geo.index?.count??position.count);i++) indices.push(base+(geo.index?geo.index.getX(i):i));
      trim.remove(item);
      geo.dispose();
    }
    for(const [mat,{p,n,coords,indices}] of batches) {
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
      geometry.setAttribute('normal',new T.Float32BufferAttribute(n,3));
      if(coords.length) geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
      geometry.setIndex(indices);
      add(geometry,mat,[0,0,0],null,trim);
    }
  }
  // Only the power unit and cooling pack stay in the Engine close-up.
  const engineEnd = g.children.length;
  finishAssembly('V8 engine');
  // --- 8-speed gearbox, transfer case
  cylX(0.23, 0.16, 0.26, alu, [ex - 0.45, 0.4, 0], 32);
  cylX(0.15, 0.12, 0.55, block, [ex - 0.85, 0.37, 0], 28);
  for (let i = 0; i < 4; i++) add(new T.TorusGeometry(0.14 - i * 0.007, 0.01, 8, 28), dmet, [ex - 0.66 - i * 0.12, 0.37, 0], [0, PI / 2, 0]);
  add(new T.SphereGeometry(0.11, 20, 14), dmet, [ex - 1.17, 0.35, 0]);
  finishAssembly('8-speed tiptronic');
  // --- propshaft with joints
  const pa = ex - 1.25, pb = rx + 0.18, prop = new T.Group(); prop.position.set((pa + pb) / 2, 0.33, 0); g.add(prop);
  add(new T.CylinderGeometry(0.035, 0.035, pa - pb, 14), alu, [0, 0, 0], [0, 0, PI / 2], prop);
  [-1, 0, 1].forEach(k => add(new T.SphereGeometry(0.045, 14, 10), dmet, [k * (pa - pb) / 2, 0, 0], null, prop));
  dtSpin.shafts.push(prop);
  finishAssembly('Propshaft');
  // --- rear quattro sport differential
  add(new T.SphereGeometry(0.15, 24, 16), block, [rx, wr, 0]);
  [1, -1].forEach(sd => cylZ(0.1, 0.1, 0.1, alu, [rx, wr, sd * 0.17], 24));
  for (let i = 0; i < 6; i++) add(new T.BoxGeometry(0.012, 0.18, 0.2), dmet, [rx - 0.15, wr - 0.09 + i * 0.035, 0], [0, 0, PI / 2]);
  finishAssembly('Sport differential');
  // --- front diff + half shafts with CV boots
  add(new T.SphereGeometry(0.09, 18, 12), dmet, [fx, wr - 0.02, 0.12]);
  [[fx, 0.14], [rx, 0.22]].forEach(([x, inner]) => [1, -1].forEach(sd => {
    const len = hz - 0.12 - inner, hs = new T.Group(); hs.position.set(x, wr, sd * (inner + len / 2)); g.add(hs);
    add(new T.CylinderGeometry(0.025, 0.025, len, 12), alu, [0, 0, 0], [PI / 2, 0, 0], hs);
    [-1, 1].forEach(e => add(new T.CylinderGeometry(0.045, 0.03, 0.09, 14), rub, [0, 0, e * (len / 2 - 0.05)], [PI / 2 * e, 0, 0], hs));
    dtSpin.halfs.push(hs);
  }));
  finishAssembly('Axles & half shafts');
  // --- air suspension: air springs (bellows), dampers, control arms
  [fx, rx].forEach(x => [1, -1].forEach(sd => {
    const z = sd * (hz - 0.2);
    for (let i = 0; i < 3; i++) add(new T.TorusGeometry(0.06, 0.03, 10, 22), rub, [x, wr + 0.26 + i * 0.045, z], [PI / 2, 0, 0]);
    add(new T.CylinderGeometry(0.03, 0.03, 0.3, 12), alu, [x, wr + 0.08, z]);
    add(new T.CylinderGeometry(0.045, 0.045, 0.04, 16), dmet, [x, wr + 0.39, z]);
    add(new T.BoxGeometry(0.06, 0.03, hz - 0.36), dmet, [x - 0.07, wr - 0.17, sd * (0.28 + (hz - 0.36) / 2)]);
    add(new T.BoxGeometry(0.05, 0.025, hz - 0.42), dmet, [x + 0.05, wr + 0.18, sd * (0.3 + (hz - 0.42) / 2)]);
  }));
  finishAssembly('Air suspension');
  // subframes + steering rack
  add(new T.BoxGeometry(0.55, 0.05, 1.15), blk, [fx - 0.05, wr - 0.2, 0]);
  add(new T.BoxGeometry(0.5, 0.05, 1.15), blk, [rx, wr - 0.2, 0]);
  cylZ(0.028, 0.028, 1.15, alu, [fx - 0.22, wr - 0.04, 0], 12);
  finishAssembly('Subframes & steering');
  // --- exhaust: cats, centre and rear silencers
  [1, -1].forEach(sd => {
    const z0 = sd * 0.24, z1 = sd * 0.42, xa = ex - 0.3, xb = rx - 0.55;
    cylX(0.07, 0.07, 0.3, heat, [ex - 0.55, 0.22, z0], 20);
    cylX(0.032, 0.032, xa - xb, heat, [(xa + xb) / 2, 0.21, (z0 + z1) / 2], 12).rotation.y = Math.atan2(z1 - z0, xa - xb) * -1;
    add(new T.BoxGeometry(0.42, 0.16, 0.32), alu, [rx - 0.62, 0.27, z1]);
  });
  add(new T.BoxGeometry(0.55, 0.12, 0.22), alu, [-0.2, 0.22, 0]);
  finishAssembly('Exhaust');
  // fuel tank under the rear seat, 48 V battery in the boot floor
  add(new T.BoxGeometry(0.42, 0.22, 1.1), plastic, [rx + 0.62, 0.36, 0]);
  finishAssembly('Fuel tank');
  add(new T.BoxGeometry(0.32, 0.17, 0.42), battGlow, [rx - 0.62, 0.52, 0]);

  finishAssembly('48 V battery');
  const runningGear = new T.Group();
  runningGear.add(...g.children.slice(engineEnd));
  g.userData.runningGear = runningGear;
  g.add(runningGear);
  // 48 V belt starter-generator, auxiliary battery and DC/DC module.
  firstMesh = g.children.length;
  const generatorX = pulleyX-.071;
  cylX(.079,.079,.1,alloy,[generatorX,.48,-.145],24);
  for(const off of [-.045,.037]) cylX(.084,.084,.014,dmet,[generatorX+off,.48,-.145],24);
  cylX(.064,.064,.055,cu,[generatorX-.068,.48,-.145],24);
  const batteryStart = g.children.length;
  finishAssembly('Starter-generator');
  housing(.25,.165,.178,.012,inset,[rx-.59,.508,-.363]);
  housing(.255,.023,.186,.004,dmet,[rx-.59,.6,-.363]);
  finishAssembly('Auxiliary battery');
  housing(.278,.096,.176,.012,alloy,[rx-.59,.474,.345]);
  const fins = [];
  for(let i=-8;i<=8;i++){
    const x=rx-.59+i*.015;
    fins.push(x,.525,.271,x,.525,.418);
  }
  g.add(new T.LineSegments(new T.BufferGeometry().setAttribute('position',
    new T.Float32BufferAttribute(fins,3)),new T.LineBasicMaterial({color:0x292d35})));
  finishAssembly('DC/DC converter');
  pipe([[rx-.59,.61,-.336],[rx-.72,.61,-.219],[rx-.69,.593,-.135]],.009,cable);
  pipe([[rx-.63,.583,.156],[rx-.68,.575,.276],[rx-.592,.519,.33]],.009,cable);
  pipe([[rx-.58,.482,.388],[rx-.3,.31,.472],[rx+.18,.273,.487],
    [-.51,.243,.477],[.57,.243,.461],[1.12,.247,.34],[1.58,.25,.156],
    [1.889,.284,-.148],[generatorX-.095,.48,-.145]],.008,cable);

  finishAssembly('48 V wiring');
  runningGear.add(...g.children.slice(batteryStart));

  // labels
  intake.userData.assembly = 'Intake';
  insert.userData.assembly = 'Engine cover';
  bay.userData.assembly = 'Engine bay trim';
  const L = (assembly, text, a, area, {closeOnly=false,below=false}={}) => {
    const el = document.createElement('div');
    el.className = 'label';
    const button = document.createElement('button');
    button.type = 'button';
    button.title = text;
    button.textContent = assembly;
    el.appendChild(button);
    document.body.appendChild(el);
    labels.push({assembly,el,part:g,a:new T.Vector3(...a),area,closeOnly,below});
  };
  L('V8 engine', 'V8 4.0 TFSI · 630 hp', [1.813, .895, 0], 'engine');
  L('Twin turbochargers', 'Twin turbos in the V', [1.57, .867, -.085], 'engine', {closeOnly:true});
  L('Radiator', 'Radiator', [coolerX + .03, .52, .24], 'engine', {below:true});
  L('8-speed tiptronic', '8-speed tiptronic', [ex - 0.85, 0.52, 0]);
  L('Sport differential', 'quattro · sport differential', [rx, wr + 0.17, 0]);
  L('Air suspension', 'RS air suspension', [fx, wr + 0.42, hz - 0.2]);
  L('Exhaust', 'Exhaust with twin silencers', [rx - 0.62, 0.36, 0.42]);
  L('48 V battery', '48 V battery', [rx - 0.62, 0.62, 0]);
}

// GLB uses +Z forward and +X left. All Test Demo rigs use +X forward and -Z left.
const matrixSegments = [];
function updateMatrixLamps() {
  for (const {material, phase} of matrixSegments) {
    const amber = signalPhase.value >= 0;
    if (amber) material.emissive.setHex(0xff5300);
    else material.emissive.copy(drlStrip.emissive);
    const level = amber ? signalPhase.value : matrixPhase.value;
    material.emissiveIntensity = 3.6 * ss(phase,phase+.08,level);
  }
}
function assembly(name) {
  const side = name.match(/_([LR])(?:_|$)/)?.[1];
  const door = name.match(/^door(?:glass)?_([FR][LR])/);
  if (door) return 'door'+door[1];
  if (/^mirror/.test(name)) return 'doorF'+side;
  if (/^headlight/.test(name)) return 'headlight'+side;
  if (/^taillight/.test(name)) return 'taillight'+side;
  if (/^(tailgate|logo_R|trunkliner|spoiler|chmsl)/.test(name)) return 'trunk';
  if (/^fender/.test(name)) return 'fender'+side;
  if (/^sideskirt/.test(name)) return 'sill'+side;
  if (/^(bumper_F|bumperbar_F|grille|logo_F)/.test(name)) return 'fbumper';
  if (/^(bumper_R|exhausttip)/.test(name)) return 'rbumper';
  if (/^windshield/.test(name)) return 'windshield';
  if (name==='hood') return 'hood';
  if (/^(sunroof|bodyantenna)/.test(name)) return 'roof';
  if (/^(body|wipers|trunkbay|tubs|trunk_lamp|quarterglass_[LR]_light_tined)$/.test(name)) return 'shell';
  // Cabin, running gear and engine come from the existing interactive rigs.
  return null;
}
const useModEngine = new URLSearchParams(location.search).get('engine') !== 'studio';
const engineCompare = document.getElementById('engineCompare');
if (engineCompare) {
  const engineURL = new URL(location.href);
  if (useModEngine) engineURL.searchParams.set('engine','studio');
  else engineURL.searchParams.delete('engine');
  engineCompare.href = engineURL.href;
  engineCompare.textContent = useModEngine ? 'Compare studio engine ↗' : 'Return to mod engine ↗';
}
async function installModEngine(root) {
  const upper = root.getObjectByName('rs7_AE_engine');
  const block = root.getObjectByName('rs7_AE_engine_block');
  if (!upper || !block) throw Error('Missing Mansory engine meshes');

  // Keep the old subassemblies available only as isolated explanatory models.
  const schematic = new T.Group();
  schematic.visible = false;
  for (const child of dtGroup.children.slice()) {
    if (child!==dtGroup.userData.runningGear && child.userData.assembly!=='Radiator') schematic.add(child);
  }
  dtGroup.add(schematic);
  const loader = new T.TextureLoader();
  const pending = [];
  function map(m, slot, file) {
    pending.push(loader.loadAsync('mansory/'+file+'.png').then(tex=>{
      tex.flipY=false;
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      m[slot]=tex;
      m.needsUpdate=true;
    }).catch(err=>console.warn('Engine texture unavailable',file,err)));
  }
  for (const [node,title] of [[upper,'Engine upper'],[block,'V8 block']]) {
    node.userData.assembly=title;
    dtGroup.attach(node);
    node.traverse(o=>{
      if (!o.isMesh) return;
      const m=o.material=o.material.clone();
      const name=m.name.replace(/^rs7_AE_/,'');
      o.castShadow=o.receiveShadow=Q.shadows;
      m.envMapIntensity=.55;
      if (o.geometry.attributes.uv) o.geometry.setAttribute('uv2',o.geometry.attributes.uv);
      if (name==='engine_metal' || name==='vanilla_v8') {
        const top=name==='engine_metal';
        if(!top) m.color.setRGB(.23,.235,.25);
        m.roughness=1;
        m.metalness=top?.68:.85;
        map(m,'aoMap',top?'metal-AO':'gavril_v8_ao.data');
        map(m,'roughnessMap',top?'metal-R':'gavril_v8_r.data');
        if (!top) map(m,'metalnessMap','gavril_v8_m.data');
        if (!light) {
          map(m,'normalMap',top?'metal-N':'gavril_v8_nm.normal');
          m.normalScale.set(.65,-.65);
        }
      } else if(name.startsWith('engine_plastic')) {
        m.color.setScalar(name.endsWith('3')?.058:name.endsWith('2')?.024:.012);
        m.metalness=.04;
        m.roughness=.52;
      }
    });
  }
  const label=labels.find(l=>l.assembly==='Twin turbochargers');
  label.assembly='Engine upper';
  label.a.set(1.54,.92,-.13);
  const button=label.el.querySelector('button');
  button.title=button.textContent=label.assembly;
  await Promise.all(pending);
}
// Use the upper shell in cabin views only. Keep its transform independent
// of the exterior doors, exploded view and turntable.
const cabinFrame=new T.Group();
let loadCabinFabric;
cabinFrame.visible=false;
scene.add(cabinFrame);
function buildCabinFrame(root){
  if(new URLSearchParams(location.search).get('frame')==='off')return;
  // Reuse the mod's door-card suede without changing the exterior material.
  let suede;
  root.traverse(mesh=>{
    if(!nativeCabin && mesh.material?.name==='rs7_AE_alc')suede=mesh.material.map;
  });
  if(suede){
    suede=suede.clone();
    suede.wrapS=suede.wrapT=T.RepeatWrapping;
    suede.needsUpdate=true;
  }
  const lining=new T.MeshStandardMaterial({map:suede || null,color:suede?0x585657:0x111112,roughness:.97,
    emissive:0x080809,envMapIntensity:.06,side:T.DoubleSide});
  if(!nativeCabin)loadCabinFabric=()=>{
    loadCabinFabric=null;
    new T.TextureLoader().load('mansory/alc-normal.png',tex=>{
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.flipY=false;
      tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      lining.normalMap=tex;
      lining.normalScale.set(.68,-.68);
      lining.needsUpdate=true;
      lookDirty=true;
    },undefined,()=>console.warn('Cabin fabric detail unavailable'));
  };
  const seal=new T.MeshStandardMaterial({color:0x040404,roughness:.96,
    emissive:0x060709,envMapIntensity:.09,side:T.DoubleSide});
  const glass=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,
    opacity:.48,depthWrite:false,side:T.DoubleSide,toneMapped:false});
  for(const node of root.children){
    const name=node.name.replace(/^rs7_AE_/,'');
    if(name!=='body' && name!=='sunroof_glass' && !name.endsWith('_int'))continue;
    node.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const key=mesh.material.name.replace(/^rs7_AE_/,'');
      let geometry=mesh.geometry,material=seal;
      if(name==='body'){
        if(!['body','trimbody','ext_trimbody','rubber','plastic_body'].includes(key))return;
        const pos=geometry.attributes.position,idx=geometry.index.array,list=[];
        // Source is Z-up. Discard lower bodywork before uploading indices.
        for(let i=0;i<idx.length;i+=3){
          const a=idx[i],b=idx[i+1],c=idx[i+2];
          if(Math.min(pos.getZ(a),pos.getZ(b),pos.getZ(c))>.84)list.push(a,b,c);
        }
        if(!list.length)return;
        geometry=new T.BufferGeometry();
        geometry.setAttribute('position',pos);
        geometry.setAttribute('normal',mesh.geometry.attributes.normal);
        geometry.setIndex(list);
        if(key==='body'||key==='plastic_body'||key==='trimbody'){
          material=lining;
          if(nativeCabin){
            geometry.setAttribute('uv',mesh.geometry.attributes.uv);
            material=mesh.material.clone();
            material.color.setRGB(.028,.028,.028);
            material.side=T.DoubleSide;
          }else{
          const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2);
          // Wrap the fabric from roof to pillar in vehicle space (Z up).
          for(const i of list){
            const u=pos.getX(i),h=pos.getZ(i);
            uv.setXY(i,(u+Math.sign(u)*Math.max(0,1.35-h))*1.65,pos.getY(i)*1.65);
          }
          geometry.setAttribute('uv',uv);
          }
        }
      }else if(name==='sunroof_glass'){
        // A cooler, lighter centre with a shaded perimeter under the roof seals.
        const pos=geometry.attributes.position;
        const colors=new T.BufferAttribute(new Float32Array(pos.count*3),3);
        for(let i=0;i<pos.count;i++){
          const edge=Math.max(Math.abs(pos.getX(i)/.57),Math.abs((pos.getY(i)-.275)/.375));
          const t=.14+.86*(1-T.MathUtils.smoothstep(edge,.48,1));
          colors.setXYZ(i,.09*t,.12*t,.15*t);
        }
        const pane=new T.BufferGeometry();
        pane.setAttribute('position',pos);
        pane.setAttribute('color',colors);
        pane.setIndex(geometry.index);
        geometry=pane;
        material=glass;
      }
      else if(key!=='blackwindow')return;
      const copy=new T.Mesh(geometry,material);
      copy.applyMatrix4(mesh.matrixWorld);
      cabinFrame.add(copy);
    });
  }
}
async function onModel(gltf, donor) {
  const root=gltf.scene;
  root.rotation.y=PI/2;
  root.position.set(.08,.026,0);
  root.updateMatrixWorld(true);
  buildCabinFrame(root);
  const groups={};
  function group(key) {
    if (!groups[key]) { groups[key]=new T.Group(); car.add(groups[key]); }
    return groups[key];
  }
  group('interior');
  overview.install(root,groups.interior,finishCabin);
  group('roof').userData.assembly='Sunroof and antenna';
  const pivots=[], byCorner={};
  for (const node of root.children.filter(n=>n.name.startsWith('Wheel_'))) {
    const key=node.name.slice(6), c=node.getWorldPosition(new T.Vector3());
    const hub=new T.Group(), spin=new T.Group();
    hub.position.copy(c);hub.add(spin);car.add(hub);
    byCorner[key]={root:hub,spin,front:key[0]==='F',key,c};
    pivots.push(byCorner[key]);
  }
  if(pivots.length!==4)throw Error('Mansory wheel anchors missing');
  const wing=new T.Group();
  wing.position.set(-2.09,.95,0);
  group('trunk').add(wing);
  group('trunk').add(rearLights.hatchGlow);
  spoilerRig={pivot:wing};
  const lens = new T.MeshPhysicalMaterial({color:0x778899,transparent:true,opacity:.19,depthWrite:false,roughness:.13});
  paint.color.setRGB(.64,.64,.65);
  for (const node of root.children.slice()) {
    const name=node.name.replace(/^rs7_AE_/,'');
    if (name.endsWith('_int')) continue;
    const corner=name.match(/^(Wheel|Disc|caliper)_([FR][LR])$/);
    const wheel=corner && byCorner[corner[2]];
    const key=assembly(name);
    if(!wheel && !key)continue;
    const target=wheel ? (corner[1]==='caliper' ? wheel.root : wheel.spin)
      : name==='spoiler_mansory' ? wing : group(key);
    const meshes=[];
    node.traverse(o=>{if(o.isMesh)meshes.push(o)});
    for(const o of meshes){
      const mat=o.material.name.replace(/^rs7_AE_/,'');
      o.userData.panelMaterial=mat;
      // Keep the GLB's world transform, including the two instances of each brake disc.
      if (wheel) {
        if (corner[1]==='Wheel' && matMap[mat]) o.material=matMap[mat];
        if (corner[1]==='Disc') o.userData.assembly=(wheel.front?'Front':'Rear')+' '+(wheel.c.z<0?'left':'right')+' brake disc';
        if (corner[1]==='caliper') o.userData.panelMaterial='caliper';
      } else if(mat==='body')o.material=paint;
      else if(mat==='headlight_glass_tined')o.material=opticGlass;
      else if(name.startsWith('headlightframe'))o.material=opticShell;
      else if(/^headlight_signal/.test(mat)){
        const phase=(Number(mat.match(/\d+$/)[0])-2)/12;
        o.material=drlStrip.clone();
        matrixSegments.push({material:o.material,phase});
      } else if(/^headlight_(low|high)/.test(mat))o.material=drl;
      else if(/^taillights_/.test(mat)){
        // The centre strip, brake and reverse lamps move with the tailgate.
        const channel=mat.startsWith('taillights_run')?'tailbar':
          mat.includes('dynamicstop')?'glass_orange':
          mat.endsWith('reverse')?'glass_clear':
          /stop|chmsl/.test(mat)?'glass_red_Illum':null;
        if(channel)rearLights.install(o,'P_taillight',channel);
      } else if(/taillightglass/.test(mat))o.material=rearLights.lens;
      else if(/glass|sunroof/.test(mat))o.material=lens;
      if(key?.startsWith('door') && o.material===lens)o.material.side=T.DoubleSide;
      if (key==='headlightR')o.layers.enable(1);
      o.castShadow=Q.shadows && !o.material.transparent;
      o.receiveShadow=Q.shadows;
      target.attach(o);
    }
  }
  for(const key of ['hood','trunk','shell','headlightL','headlightR','taillightL','taillightR','interior','doorFL','doorFR','doorRL','doorRR']){
    if(!groups[key])throw Error('Missing assembly '+key);
  }
  scene.traverse(o=>{if(o.isLight)o.layers.enable(1)});
  ['body', 'cabin', 'w0', 'w1', 'w2', 'w3'].forEach(k => { parts[k].visible = false; delete parts[k]; });
  const reg = (name, g, ex, delay) => { g.userData.ex = new T.Vector3(...ex); g.userData.base = g.position.clone(); g.userData.delay = delay || 0; parts[name] = g; };
  const EX = { shell: [[0, 0.95, 0], 0.12], roof: [[0, 2.3, 0], 0.16], hood: [[0.8, 1.5, 0], 0.05], trunk: [[-0.9, 1.6, 0], 0.1], windshield: [[0.5, 1.9, 0], 0.14],
    doorF: [[0.3, 0.1, 1.6], 0], doorR: [[-0.3, 0.1, 1.6], 0.05], fender: [[0.25, 0.05, 1.15], 0.08], sill: [[0, -0.12, 1.05], 0.2],
    fbumper: [[1.4, -0.05, 0], 0.06], rbumper: [[-1.4, -0.05, 0], 0.1], headlight: [[1.05, 0.2, 0.35], 0.16], taillight: [[-1.05, 0.2, 0.3], 0.18], interior: [[0, 0, 0], 0] };
  Object.keys(groups).forEach(k => {
    const g = groups[k], base = k.replace(/[LR]$/, ''), e = EX[base] || [[0, 0.9, 0], 0.1];
    const bx = new T.Box3().setFromObject(g), cc = new T.Vector3(); bx.getCenter(cc);
    const v = e[0].slice(); if (v[2]) v[2] *= cc.z >= 0 ? 1 : -1;
    reg('m_' + k, g, v, e[1]);
  });
  wheels.length = 0;
  pivots.forEach((p,i)=>{
    p.root.userData.assembly = (p.front ? 'Front' : 'Rear') + (p.c.z < 0 ? ' left' : ' right') + ' wheel';
    reg('mw' + i, p.root, [0, 0, p.c.z > 0 ? 1.4 : -1.4], 0.22);
    wheels.push(p);
  });
  // hide the old simple drivetrain + labels, build a detailed one sized to this model
  drivetrain.forEach(k => { parts[k].visible = false; delete parts[k]; });
  labels.forEach(l => l.el.remove()); labels.length = 0;
  const fr = pivots.filter(p => p.front), rr = pivots.filter(p => !p.front);
  const avg = (a, f) => a.reduce((t, p) => t + f(p), 0) / a.length;
  buildDrivetrain(avg(fr, p => p.c.x), avg(rr, p => p.c.x), avg(pivots, p => Math.abs(p.c.z)), avg(pivots, p => p.c.y));
  if (useModEngine) await installModEngine(root);
  installInterior(groups.interior, donor);

  fitPanels(groups);
  [paint, realGlass, chromeMat, blackM, sealMat, silverM, interiorMat, leatherMat].forEach(m => { m.userData.op = m.opacity; ghostMats.push(m); });
  useModel = true;
}
let panelRig;
function fitPanels(groups) {
  const panel = (group,x,y,angle) => ({
    group, pivot:new T.Vector3(x,y,0), angle, travel:0, supports:[]
  });
  panelRig = {

    hood:panel(groups.hood,.965,1.005,1.08),
    hatch:panel(groups.trunk,-1.15,1.315,-1.04)
  };
  // Gas springs connect a fixed body mount to the moving panel.
  const barrel = new T.CylinderGeometry(.012,.012,1,10);
  const rod = new T.CylinderGeometry(.006,.006,1,10);
  const socketGeo=new T.SphereGeometry(.011,12,8);
  const pinGeo=new T.CylinderGeometry(.006,.006,.017,10);
  function support(rig,x,y,u,v,z) {
    const hatch=rig===panelRig.hatch;
    const tube = mesh(barrel,blackChrome), piston = mesh(rod,silverM);
    const assembly=new T.Group();
    assembly.add(tube,piston);
    car.add(assembly);
    const anchor = new T.Vector3(x,y,z);
    const tip = new T.Vector3(u,v,z);
    let end=null;
    if(hatch){
      tube.scale.x=tube.scale.z=.82;
      piston.scale.x=piston.scale.z=.8;
      // The lower ball is seated on the jamb. Rotate the upper pin with the liner.
      const base=mesh(socketGeo,blackChrome);
      base.position.copy(anchor);
      base.add(mesh(pinGeo,blackChrome,[0,-.009,0]));
      end=mesh(socketGeo,blackChrome);
      end.add(mesh(pinGeo,blackChrome,[0,.009,0]));
      assembly.add(base,end);
    }
    rig.supports.push({assembly,tube,piston,anchor,tip,end,length:anchor.distanceTo(tip)*(hatch?.89:.86)});
  }
  for (const side of [-1,1]) {
    support(panelRig.hood,1.89,.826,1.47,.95,.61*side);
    // At |z|=.522 the closed jamb and liner surfaces are at y=.901 and 1.170.
    support(panelRig.hatch,-2.04,.916,-1.46,1.154,.522*side);
  }
}
const springAxis = new T.Vector3(0,1,0), springDirection = new T.Vector3();
function posePanels(active,dt,goals) {
  for (const key of ['hood','hatch']) {
    const rig = panelRig[key];
    const goal = active && goals[key] ? 1 : 0;
    const step = Math.min(dt,.12) / 1.35;
    rig.travel = !active || reducedMotion.matches ? goal :
      rig.travel + T.MathUtils.clamp(goal-rig.travel,-step,step);
    const angle = rig.angle*T.MathUtils.smootherstep(rig.travel,0,1);
    rig.group.rotation.z = angle;
    // The scene restores each part's base/X-ray translation every frame.
    if (angle) {
      const {x,y} = rig.pivot;
      rig.group.position.x += x*(1-Math.cos(angle)) + y*Math.sin(angle);
      rig.group.position.y += y*(1-Math.cos(angle)) - x*Math.sin(angle);
    }
    for (const {assembly,tube,piston,anchor,tip,end,length} of rig.supports) {
      assembly.visible = !!angle;
      if (!angle) continue;
      const dir = springDirection.copy(tip).applyQuaternion(rig.group.quaternion).add(rig.group.position);
      if(end){
        end.position.copy(dir);
        end.quaternion.copy(rig.group.quaternion);
      }
      dir.sub(anchor);
      const distance = dir.length();
      dir.normalize();
      tube.quaternion.setFromUnitVectors(springAxis,dir);
      piston.quaternion.copy(tube.quaternion);
      tube.scale.y = length;
      piston.scale.y = distance-length;
      tube.position.copy(anchor).addScaledVector(dir,length/2);
      piston.position.copy(anchor).addScaledVector(dir,(distance+length)/2);
    }
  }
}

// JBeam specifies an actuated lip. Approximate its limited travel about the front edge.
function poseSpoiler(extension) {
  spoilerRig.pivot.rotation.z=-.21*extension;
}
// ---------- Floor ----------
// The curved studio wall has a diffuse haze above a recessed red light strip.
const wallCanvas = document.createElement('canvas');
wallCanvas.width = light ? 512 : 1024;
wallCanvas.height = 1024;
const wallCtx = wallCanvas.getContext('2d');
const wash = wallCtx.createLinearGradient(0, 0, 0, 1024);
for (const [level, color] of [
  [0, '#05060a'], [0.52, '#0c1019'], [0.82, '#282a30'], [0.93, '#4b505a'],
  [0.975, '#696f79'], [0.99, '#90939b'], [1, '#2b2d30'],
]) wash.addColorStop(level, color);
wallCtx.fillStyle = wash;
wallCtx.fillRect(0, 0, wallCanvas.width, 1024);
const wallMap = new T.CanvasTexture(wallCanvas);
wallMap.encoding = T.sRGBEncoding;
const backdrop = new T.Mesh(new T.CylinderGeometry(16, 16, 10, 96, 1, true),
  new T.MeshBasicMaterial({ map: wallMap, side: T.BackSide }));
backdrop.position.y = 5;
scene.add(backdrop);
const ceilingLight = new T.MeshBasicMaterial({ color: 0x434f62 });
const stripGeometry = new T.PlaneGeometry(11, 0.22);
for (const z of [-3.6, -2.9, 2.9, 3.6]) {
  const strip = new T.Mesh(stripGeometry, ceilingLight);
  strip.position.set(0, 4.6, z);
  strip.rotation.x = PI / 2;
  scene.add(strip);
}
const redRim = new T.PointLight(0xff1425, 1.1, 6, 2);
redRim.position.set(-3.4, 1.65, -1.8);
scene.add(redRim);

// Reflect the lightweight body silhouette and wheel outlines at low resolution.
// The detailed model, its shadows and the cabin only render in the main pass.
const reflectionScene = new T.Scene();
const reflectedCar = new T.Group();
reflectedCar.scale.y = -1;
reflectionScene.add(reflectedCar);
const reflectionPaint = new T.MeshStandardMaterial({
  color: 0x050507, side: T.DoubleSide, roughness: 0.38, metalness: 0.36, envMap: lacquerMap, envMapIntensity: 0.65,
});
for (const panel of body.children.slice(0, 3)) {
  reflectedCar.add(new T.Mesh(panel.geometry, reflectionPaint));
}
const wheelShadow = new T.MeshBasicMaterial({ color: 0x030406 });
const tireShape = new T.CylinderGeometry(WR, WR, 0.28, 32).rotateX(PI / 2);
const rimShape = new T.TorusGeometry(0.25, 0.016, 5, 32);
const reflectedLights = [new T.MeshBasicMaterial(), new T.MeshBasicMaterial()];
for (const side of [-1, 1]) {
  for (const x of [WF, WRr]) {
    const tire = new T.Mesh(tireShape, wheelShadow);
    tire.position.set(x, WR, side * 0.835);
    const lip = new T.Mesh(rimShape, reflectionPaint);
    lip.position.set(x, WR, side * 0.98);
    reflectedCar.add(tire, lip);
  }
  const front = new T.Mesh(new T.BoxGeometry(0.11, 0.045, 0.4), reflectedLights[0]);
  front.position.set(2.37, 0.72, side * 0.64);
  const rear = new T.Mesh(new T.BoxGeometry(0.08, 0.05, 0.72), reflectedLights[1]);
  rear.position.set(-2.45, 0.88, side * 0.36);
  reflectedCar.add(front, rear);
}
const reflection = new T.WebGLRenderTarget(1, 1);
const horizon = { value:new T.Color(0x300407) };
const reflectionAmount = { value: 0 };
const lastMirrorView = new T.Matrix4();
let lastMirrorAngle = NaN, lastMirrorAspect = 0;
const floor = new T.Mesh(new T.CircleGeometry(17, 96), new T.MeshStandardMaterial({
  color: 0x030405, roughness: 0.78, metalness: 0.42, envMapIntensity: 0.10,
}));
floor.material.onBeforeCompile = shader => {
  shader.uniforms.mirrorMap = { value: reflection.texture };
  shader.uniforms.mirrorAmount = reflectionAmount;
  shader.uniforms.horizon = horizon;
  shader.vertexShader = 'varying vec4 screenCoord; varying vec2 stagePos;\n' +
    shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      screenCoord = gl_Position;
      stagePos = position.xy;`);
  shader.fragmentShader = 'uniform vec3 horizon; uniform sampler2D mirrorMap; uniform float mirrorAmount; varying vec4 screenCoord; varying vec2 stagePos;\n' +
    shader.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
      vec2 uvMirror = screenCoord.xy / screenCoord.w * 0.5 + 0.5;
      vec2 blur = vec2(0.004, 0.007);
      vec4 reflected = texture2D(mirrorMap, uvMirror) * 0.2
        + 0.2 * (texture2D(mirrorMap, uvMirror + blur) + texture2D(mirrorMap, uvMirror - blur)
          + texture2D(mirrorMap, uvMirror + vec2(-blur.x, blur.y))
          + texture2D(mirrorMap, uvMirror + vec2(blur.x, -blur.y)));
      float radius = length(stagePos);
      float fade = (1.0 - smoothstep(2.0, 5.8, radius)) * mirrorAmount;
      outgoingLight *= 0.44 * (1.0 - 0.48 * fade * reflected.a);
      outgoingLight += reflected.rgb * fade * 0.075;
      outgoingLight += horizon * smoothstep(5.0, 16.0, radius);
      gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
};
floor.rotation.x = -PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Condensation expands and fades during the first seconds after ignition.
const mistCanvas = document.createElement('canvas');
mistCanvas.width = mistCanvas.height = 64;
const mistCtx = mistCanvas.getContext('2d');
const mistGradient = mistCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
mistGradient.addColorStop(0, 'rgba(210,220,235,0.75)');
mistGradient.addColorStop(1, 'rgba(190,205,220,0)');
mistCtx.fillStyle = mistGradient;
mistCtx.fillRect(0, 0, 64, 64);
const mistMap = new T.CanvasTexture(mistCanvas);
// Small additive sprites reuse the existing gradient on phones. No extra
// framebuffer, scene draw or screen-space blur is needed.
const lampHalos = light ? [-1,1].flatMap(side => [true,false].map(front => {
  const sprite=new T.Sprite(new T.SpriteMaterial({
    map:mistMap,color:front?0xe2f1ff:0xff0b12,blending:T.AdditiveBlending,
    depthWrite:false,transparent:true,toneMapped:false
  }));
  sprite.position.set(front?2.29:-2.396,front ? .727:.82,side*(front ? .654:.664));
  sprite.scale.set(front ? .39:.51,front ? .16:.12,1);
  car.add(sprite);
  return {sprite,front};
})) : [];
const vapor = Array.from({ length: light ? 10 : 20 }, () => {
  const puff = new T.Sprite(new T.SpriteMaterial({ map: mistMap, transparent: true, depthWrite: false }));
  car.add(puff);
  return puff;
});
function updateVapor(age, exploded) {
  vapor.forEach((puff, i) => {
    const step = Math.floor(i / 2);
    const life = age - step * 4 / vapor.length;
    puff.visible = life > 0 && life < 1.65 && exploded < 0.05;
    if (!puff.visible) return;
    const side = i % 2 ? 1 : -1;
    puff.position.set(-2.48 - life * 0.87, 0.29 + 0.22 * life * life, side * 0.64 + Math.sin(step * 4) * life * 0.09);
    puff.scale.setScalar(0.16 + life * 0.65);
    puff.material.opacity = 0.24 * (1 - life / 1.65) * (1 - step / vapor.length);
  });
}
const sc = document.createElement('canvas'); sc.width = sc.height = 256;
const sx = sc.getContext('2d');
const shadeEllipse = (x, y, rx, ry, strength) => {
  sx.save(); sx.translate(x, y); sx.scale(rx, ry);
  const shade = sx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
  shade.addColorStop(0.45, 'rgba(0,0,0,' + strength * 0.64 + ')');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = shade; sx.fillRect(-1, -1, 2, 2); sx.restore();
};
shadeEllipse(131,128,124,117,.79);
shadeEllipse(131,128,99,65,.42);
[68, 194].forEach(x => [48, 208].forEach(y => shadeEllipse(x, y, 22, 27, 0.86)));
const contact = new T.Mesh(new T.PlaneGeometry(6.1, 2.55), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false }));
contact.rotation.x = -PI / 2; contact.position.y = 0.006; car.add(contact);
const ringMat = new T.MeshBasicMaterial({ color: 0xc41c32, transparent: true, opacity: 0 });
const ring = new T.Mesh(new T.RingGeometry(3.3, 3.32, 160), ringMat); ring.rotation.x = -PI / 2; ring.position.y = 0.01; scene.add(ring);
const ring2Mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
const ring2 = new T.Mesh(new T.RingGeometry(4.2, 4.21, 160), ring2Mat); ring2.rotation.x = -PI / 2; ring2.position.y = 0.01; scene.add(ring2);

// ---------- Speed streaks ----------
const SN = 420, sGeo = new T.BufferGeometry(), sPos = new Float32Array(SN * 6), seeds = [];
for (let i = 0; i < SN; i++) {
  const a = Math.random() * PI, rad = 2.6 + Math.random() * 5;
  seeds.push({ y: Math.max(0.02, Math.sin(a) * rad * 0.7), z: Math.cos(a) * rad, o: Math.random() * 80, l: 0.6 + Math.random() * 2.6 });
}
sGeo.setAttribute('position', new T.BufferAttribute(sPos, 3));
const sMat = new T.LineBasicMaterial({ color: 0x9db6ff, transparent: true, opacity: 0, fog: true });
const streaks = new T.LineSegments(sGeo, sMat); scene.add(streaks);

// ---------- Camera path ----------
const keys = [
  [0.00, [5.6, 1.54, 6.4], [0, 0.6, 0]],
  [0.12, [0.4, 0.95, 8.6], [0, 0.65, 0]],
  [0.26, [-6.4, 1.5, 4.4], [-0.6, 0.75, 0]],
  [0.40, [6.0, 6.8, 8.4], [0, 0.9, 0]],
  [0.50, [6.6, 4.6, -7.4], [0.3, 0.9, 0]],
  [0.60, [-7.2, 1.0, 2.4], [1.2, 0.7, 0]],
  [0.70, [-5.6, 0.7, -2.6], [1.2, 0.6, 0]],
  [0.80, [3.3, 0.55, 3.2], [1.4, 0.4, 0.9]],
  [0.88, [-1.2, 0.5, 3.4], [-1.4, 0.4, 0.9]],
  [1.00, [0.2, 1.7, 8.4], [0, 0.6, 0]],
].map(([p, a, b]) => ({ p, P: new T.Vector3(...a), L: new T.Vector3(...b) }));
const portraitHero = new T.Vector3(6.15, 2.24, 5.35);
const cP = new T.Vector3(), cL = new T.Vector3();
function camAt(p) {
  let i = 0; while (i < keys.length - 2 && p > keys[i + 1].p) i++;
  const a = keys[i], b = keys[i + 1];
  let t = T.MathUtils.clamp((p - a.p) / (b.p - a.p), 0, 1);
  t = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  cP.lerpVectors(a.P, b.P, t); cL.lerpVectors(a.L, b.L, t);
}
const ss = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const bump = (p, a, b, c, d) => ss(a, b, p) * (1 - ss(c, d, p));

// ---------- UI ----------
const story = document.getElementById('story');
const secs = [...document.querySelectorAll('.sec')].map(el => ({ el, r: el.dataset.r.split(',').map(Number), name: el.dataset.name }));
const dotsEl = document.getElementById('dots');
const menu = document.getElementById('chapters');
const openMenu = () => menu.showModal();
document.getElementById('menuBtn').onclick = openMenu;
document.querySelector('.counter').onclick = openMenu;
document.getElementById('closeMenu').onclick = () => menu.close();
menu.onclick = e => { if (e.clientX < menu.getBoundingClientRect().left) menu.close(); };

function visit(index) {
  menu.close();
  skipOpening();
  const targets = [0, .25, .43, .65, .83, 1];
  const top = index === secs.length ? document.getElementById('specs').offsetTop :
    targets[index] * (story.offsetHeight - innerHeight);
  if (cinema.visit(top)) return;
  scrollTo({top, behavior: reducedMotion.matches ? 'instant' : 'smooth'});
}
document.getElementById('specLink').onclick = () => visit(secs.length);
const dots = secs.map((s, i) => {
  const a = document.createElement('button');
  a.type = 'button';
  a.dataset.number = String(i+1).padStart(2,'0');
  a.textContent = s.name;
  a.onclick = () => visit(i);
  dotsEl.appendChild(a); return a;
});
const nums = [...document.querySelectorAll('[data-to]')].map(el => ({ el, to: +el.dataset.to, dec: +(el.dataset.dec || 0), sup: el.querySelector('sup').outerHTML }));
const labels = [...document.querySelectorAll('.label')].map(el => {
  const anchors = { engine: [1.55, 1.15, 0], gearbox: [0.84, 0.75, 0], diff: [WRr, 0.62, 0], strut: [WF, 0.85, 0.66], battery: [-2.0, 0.75, 0] };
  return { el, part: parts[el.dataset.part], a: new T.Vector3(...anchors[el.dataset.part]) };
});
document.getElementById('toTop').onclick = () => visit(0);
const pctEl = document.getElementById('pct');
const signalDemo = document.getElementById('signal-demo');
let signalStart = -Infinity;
signalDemo.onclick = () => { signalStart = performance.now(); };
const spoilerToggle = document.getElementById('spoiler-toggle');
let spoilerOverride = null, spoilerTravel = 0, speedSpoiler = false;
spoilerToggle.onclick = () => { spoilerOverride = !(spoilerOverride ?? true); };
const inspectionOptions = document.getElementById('inspection-options');
const inside = document.getElementById('inside');
const inspectionButtons = [...inspectionOptions.querySelectorAll('[data-inspect]')];
const inspectionShots = {
  engine: { position: new T.Vector3(3.29, 2.64, 1.15), target: new T.Vector3(1.78, 0.53, 0), blend: 0 },
  cabin: { position: new T.Vector3(-.13, 1.115, -.34), target: new T.Vector3(.64, .895, -.15), blend: 0 },
};
let inspection = null;
let hiddenExterior = [];
inspectionButtons.forEach(button => {
  button.addEventListener('click', () => {
    inspection = inspection === button.dataset.inspect ? null : button.dataset.inspect;
  });
});

// Component viewer uses the installed car, with a separate camera pose per part.
const details = document.getElementById('details');
const partDrag = document.getElementById('partDrag');
const detailInputs = [...details.querySelectorAll('input')];
const [wheelTurn, wheelSpin, wingLift] = detailInputs;
const hoodBtn = document.getElementById('hoodBtn');
const hatchBtn = document.getElementById('hatchBtn');
const bothBtn = document.getElementById('bothBtn');
const v8Btn = document.getElementById('v8Btn');
let engineView = false;
function focusEngine(active) {
  engineView = active;
  document.getElementById('bodyTitle').textContent = active ? '4.0 TFSI · V8 biturbo' : 'Hood & tailgate';
  v8Btn.setAttribute('aria-pressed',String(active));
  azimuth = elevation = 0;
  magnify = 1;
}
v8Btn.onclick = () => {
  focusEngine(!engineView);
  if (engineView) togglePanels(true,panels.hatch);
};
const panels = {hood:false, hatch:false};
function togglePanels(hood,hatch) {
  if (!hood && engineView) focusEngine(false);
  panels.hood = hood; panels.hatch = hatch;
  hoodBtn.setAttribute('aria-pressed',String(hood));
  hatchBtn.setAttribute('aria-pressed',String(hatch));
  bothBtn.textContent = hood && hatch ? 'Close both' : 'Open both';
}
hoodBtn.onclick = () => togglePanels(!panels.hood, panels.hatch);
hatchBtn.onclick = () => togglePanels(panels.hood, !panels.hatch);
bothBtn.onclick = () => {
  const open = !(panels.hood && panels.hatch);
  togglePanels(open,open);
};
const partAngle = {body:1.31,lamp:.59, wheel:1.29, wing:2.59};
let part = 'lamp', lightMode = 'beam', azimuth = 0, elevation = 0, magnify = 1;
function selectMode(mode) {
  lightMode = mode;
  details.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
}
let rearSide=0;
const rearViews=details.querySelectorAll('[data-rear-view]');
function setRearView(side) {
  rearSide=side;
  azimuth=elevation=0;
  magnify=1;
  rearViews.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.rearView)===side)));
}
rearViews.forEach(b=>b.onclick=()=>setRearView(Number(b.dataset.rearView)));
function selectPart(name) {
  if(name==='rear'){
    setRearView(0);
    rearLights.select(reducedMotion.matches?'running':'welcome');
  }
  part = name;
  azimuth = elevation = 0;
  magnify = 1;
  details.querySelectorAll('[data-part-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.partView === part)));
  details.querySelectorAll('[data-panel]').forEach(el => el.hidden = el.dataset.panel !== part);
}
for (const input of detailInputs) {
  input.oninput = () => {
    const value = input.value + (input === wingLift ? '%' : '°');
    input.nextElementSibling.textContent = value;
    input.setAttribute('aria-valuetext', value);
  };
  input.oninput();
}
details.querySelectorAll('[data-part-view]').forEach(b => b.onclick = () => selectPart(b.dataset.partView));
details.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => selectMode(b.dataset.mode));
document.getElementById('partReset').onclick = () => {
  selectPart(part);
  if (part === 'lamp') selectMode('beam');
  if (part === 'body') togglePanels(false,false);
  for (const input of detailInputs) if (!input.closest('[hidden]')) {
    input.value = input.defaultValue;
    input.oninput();
  }
};
function partZoom(factor) { magnify = T.MathUtils.clamp(magnify * factor, .8, 2.4); }
document.getElementById('partIn').onclick = () => partZoom(1.2);
document.getElementById('partOut').onclick = () => partZoom(1/1.2);
partDrag.onwheel = e => { e.preventDefault(); partZoom(Math.exp(-e.deltaY*.001)); };
let lastX, lastY;
partDrag.onpointerdown = e => {
  if (!e.isPrimary) return;
  partDrag.setPointerCapture(e.pointerId);
  lastX = e.clientX; lastY = e.clientY;
};
partDrag.onpointermove = e => {
  if (!partDrag.hasPointerCapture(e.pointerId)) return;
  const speed = 1.6 / Math.min(innerWidth,innerHeight);
  const delta = (e.clientX-lastX)*speed;
  azimuth = part === 'body' ? azimuth + 1.75*delta : T.MathUtils.clamp(azimuth + delta, -.57,.57);
  elevation = T.MathUtils.clamp(elevation + (e.clientY-lastY)*speed, -.15,.38);
  lastX = e.clientX; lastY = e.clientY;
};
for (const event of ['pointerdown','pointermove','touchstart','touchmove']) {
  details.addEventListener(event, e => e.stopPropagation());
}
const xray = createXray(T,canvas);
const componentViewer = createComponentViewer(T,car,floor,camera,canvas,cL,reflectionAmount,xray.drag,distance=>{
  const render=()=>renderer.render(scene,camera);
  if(effects && activeQuality!=='eco')effects(render,activeQuality==='ultra',distance,lensBlur.value==='on',reflectionAmount.value);
  else render();
});
let savedView;
function openParts() {
  if (!ready || details.open) return;
  menu.close();
  skipOpening();
  savedView = {inspection, spoilerOverride, spoilerTravel, speedSpoiler};
  down = false;
  selectPart('lamp');
  selectMode('beam');
  details.showModal();
}
document.getElementById('partsMenu').onclick = document.getElementById('partsStart').onclick = openParts;
document.getElementById('orbitParts')?.addEventListener('click',openParts);
document.getElementById('leaveParts').onclick = () => details.close();
details.onclose = () => {
  ({inspection, spoilerOverride, spoilerTravel, speedSpoiler} = savedView);
};
function partCamera() {
  if(part==='rear'){
    const half=Math.tan(camera.fov*PI/360);
    const width=rearSide?.72:2.16;
    const height=Math.max(rearSide?.57:1.56,width/camera.aspect);
    const h=.09+elevation, a=rearSide*.32+azimuth;
    const y=(rearSide?.87:.81)-height*(innerHeight<540?.03:.09)/magnify;
    cL.set(rearSide?-2.32:-2.18,y,.56*rearSide);
    cP.set(-Math.cos(a)*Math.cos(h),Math.sin(h),Math.sin(a)*Math.cos(h)).multiplyScalar(height/(2*half)).add(cL);
    return;
  }
  const wheel = part === 'wheel', wing = part === 'wing';
  if (part === 'body' && engineView) {
    const a = T.MathUtils.clamp(azimuth,-.95,.95), h = .54 + elevation;
    const half = Math.tan(camera.fov * PI / 360);
    const d = Math.max(1.045/(half*camera.aspect),1.15/half);
    cL.set(1.77,.845,0);
    cP.set(Math.cos(a)*Math.cos(h),Math.sin(h),Math.sin(a)*Math.cos(h)).multiplyScalar(d).add(cL);
    return;
  }
  if (part === 'body') cL.set(0,.81,0);
  else if (wheel) cL.copy(wheels.find(w => w.front && w.c.z > 0).c);
  else if (wing) cL.set(-2.23,1.01,0);
  else cL.copy(lampFocus);
  const a = partAngle[part] + azimuth;
  const h = (part === 'body' ? .21 : wing ? .22 : .14) + elevation;
  const half = Math.tan(camera.fov * PI / 360);
  const distance = part === 'body' ? Math.max(2.99/(half*camera.aspect),2.64/half,4.8) : Math.max((wheel ? .54 : wing ? .99 : .39) / (half*camera.aspect),
    (wheel ? .80 : wing ? .56 : .31) / half);
  cP.set(Math.cos(a)*Math.cos(h),Math.sin(h),Math.sin(a)*Math.cos(h)).multiplyScalar(distance).add(cL);
}

// Independent camera for the full-screen cabin. Share the installed meshes
// and renderer, without moving the exterior camera or rotating the cockpit.
const panorama = document.getElementById('panorama');
const exploreButtons = document.querySelectorAll('.explore');
const seatButtons = panorama.querySelectorAll('[data-seat]');
const eye = new T.PerspectiveCamera(64, 1, .012, 50);
let drive;
const seats = {
  drive: [-.11,1.115,-.365,.17,-.305],
  driver: [-.13, 1.115, -.34, .26, -.29],
  passenger: [-.13, 1.115, .34, -.30, -.27],
  rear: [-.85, 1.09, 0, 0, -.16]
};
let seat = 'driver', yaw = 0, pitch = 0, magnification = 1;
let lookDirty = true, cabinAspect = 0, scrollFraction = 0;
const fingers = new Map();
function chooseSeat(name) {
  if(seat==='drive' && name!=='drive')drive.exit();
  seat = name;
  if(name==='drive')drive.enter();
  const [x,y,z,heading,elevation] = seats[name];
  eye.position.set(x,y,z);
  yaw = heading; pitch = elevation; magnification = 1;
  seatButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.seat === seat)));
  lookDirty = true;
}
function turn(dx,dy) {
  yaw += dx;
  pitch = T.MathUtils.clamp(pitch + dy, -1.51, 1.51);
  lookDirty = true;
}
function zoomLook(scale) {
  magnification = T.MathUtils.clamp(magnification * scale, .8, 3.5);
  lookDirty = true;
}
function separation() {
  const [a,b] = fingers.values();
  return Math.hypot(a.x-b.x,a.y-b.y);
}
panorama.onpointerdown = e => {
  if (e.target.closest('button') || e.button !== 0) return;
  panorama.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, {x:e.clientX,y:e.clientY});
};
panorama.onpointermove = e => {
  const last = fingers.get(e.pointerId);
  if (!last) return;
  const before = fingers.size === 2 ? separation() : 0;
  const x = e.clientX, y = e.clientY;
  fingers.set(e.pointerId,{x,y});
  if (before > 0) zoomLook(separation()/before);
  else if (fingers.size === 1) {
    const speed = 2.35 / (Math.min(viewWidth,viewHeight) * magnification);
    turn((last.x-x)*speed,(y-last.y)*speed);
  }
};
panorama.onlostpointercapture = panorama.onpointerup = panorama.onpointercancel =
  e => fingers.delete(e.pointerId);
panorama.addEventListener('wheel', e => {
  e.preventDefault();
  zoomLook(Math.exp(-e.deltaY * (e.deltaMode ? .04 : .0015)));
}, {passive:false});
panorama.onkeydown = e => {
  const step = .14 / magnification;
  const actions = {
    ArrowLeft:()=>turn(-step,0), ArrowRight:()=>turn(step,0),
    ArrowUp:()=>turn(0,step), ArrowDown:()=>turn(0,-step),
    '+':()=>zoomLook(1.2), '-':()=>zoomLook(1/1.2), Home:()=>chooseSeat(seat)
  };
  if (Object.hasOwn(actions,e.key)) { e.preventDefault(); actions[e.key](); }
};
seatButtons.forEach(b => b.onclick = () => chooseSeat(b.dataset.seat));
document.getElementById('reset-look').onclick = () => chooseSeat(seat);
document.getElementById('zoom-in').onclick = () => zoomLook(1.25);
document.getElementById('zoom-out').onclick = () => zoomLook(.8);
document.getElementById('exit-look').onclick = () => panorama.close();
exploreButtons.forEach(b => b.onclick = () => {
  if (!ready || panorama.open) return;
  menu.close();
  skipOpening();
  scrollFraction = scrollY / Math.max(1,story.offsetHeight-innerHeight);
  document.documentElement.classList.add('in-cabin');
  down = false;
  chooseSeat('driver');
  panorama.showModal();
});
panorama.onclose = () => {
  if(seat==="drive")drive.exit();
  fingers.clear();
  document.documentElement.classList.remove('in-cabin');
  scrollTo(0,scrollFraction * (story.offsetHeight-innerHeight));
  clock.getDelta();
};
function drawPanorama() {
  loadCabinFabric?.();
  const driving=seat==="drive";
  if(driving && drive.tick())lookDirty=true;
  if (!lookDirty && cabinAspect === camera.aspect) return;
  lookDirty = false;
  cabinAspect = eye.aspect = camera.aspect;
  eye.fov = T.MathUtils.radToDeg(2*Math.atan(Math.max(.54,.69/eye.aspect)));
  eye.zoom = magnification * (driving ? T.MathUtils.clamp(1.7-eye.aspect*.78,1,1.35) : 1);
  eye.updateProjectionMatrix();
  const flat = Math.cos(pitch);
  eye.lookAt(eye.position.x + flat*Math.cos(yaw), eye.position.y + Math.sin(pitch),
    eye.position.z + flat*Math.sin(yaw));
  if(driving){
    car.visible=false;
    drive.group.visible=true;
    try { renderer.render(scene,eye); }
    finally { drive.group.visible=false; car.visible=true; }
    return;
  }
  const interior = parts.m_interior;
  // Keep the existing studio visible through the windows.
  const offset = interior.position.clone();
  const wasVisible = interior.visible;
  interior.visible = true;
  interior.position.set(0,0,0);
  scene.add(interior);
  car.visible = false;
  const roofHeight = cabinRoof.position.y;
  cabinRoof.position.y = 0;
  try { renderer.render(scene,eye); }
  finally {
    cabinRoof.position.y = roofHeight;
    car.visible = true;
    interior.position.copy(offset);
    interior.visible = wasVisible;
    car.add(interior);
  }
}

let down = false;
const ptr = {x:0,y:0};
addEventListener('pointermove',e=>{
  if (panorama.open || componentViewer.open || canvas.classList.contains('pickable') || overview.active) return;
  ptr.x=e.clientX/innerWidth-.5;
  ptr.y=e.clientY/innerHeight-.5;
});
addEventListener('pointerdown',()=>{down=true});
for(const type of ['pointerup','pointercancel','blur'])addEventListener(type,()=>{down=false});

let viewWidth = 0, viewHeight = 0;
let fAcc = 0, fN = 0, calm = 0, underLoad = 0;
let aaFast=0, aaSlow=0;
function resetSamples() {
  fAcc = fN = calm = underLoad = 0;
  aaFast=aaSlow=0;
}
function setScale(next) {
  if (next === pr) return;
  pr = next;
  // Three resizes the drawing buffer here. desktop-fx reads it before each draw.
  renderer.setPixelRatio(pr);
}
function resize() {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height || (width === viewWidth && height === viewHeight)) return;
  viewWidth = width;
  viewHeight = height;
  if (!light) resetSamples();
  const limit = renderScaleLimit();
  setScale(Math.min(limit, Math.max(Q.prMin, pr)));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  const longEdge = light ? 256 : 512;
  reflection.setSize(Math.round(longEdge * Math.min(1, camera.aspect)),
    Math.round(longEdge * Math.min(1, 1 / camera.aspect)));
  // Hold the horizontal framing steady when the browser toolbar retracts.
  const portraitAspect = 0.5 + Math.max(0, camera.aspect - 0.58) * 0.5 / 0.42;
  camera.fov = camera.aspect < 1
    ? T.MathUtils.radToDeg(2 * Math.atan(Math.tan(24 * PI / 180) * portraitAspect / camera.aspect))
    : 36;
  ceilingLight.visible = camera.aspect >= 1;
  camera.updateProjectionMatrix();
}
resize();

// intro
const introEl = document.getElementById('intro');
let ready = 0;

// ---------- Engine sound and ignition ----------
let ignitionAt = null, muted = true, previousSpeed = 0;
const sndBtn = document.getElementById('sndBtn');
const mixer = document.getElementById('mixer');
// Lighting changes reuse the same wall texture. Keep one alternate PMREM at a time.
const environment = document.getElementById('environment');
const graphics = document.getElementById('graphics');
const statusLine = document.getElementById('graphicsStatus');
function remember(name,value) {
  try { localStorage.setItem('rs7.mansory.'+name,value); } catch {}
}
function restore(select) {
  try {
    const value = localStorage.getItem('rs7.mansory.'+select.id);
    if ([...select.options].some(o=>o.value===value)) select.value=value;
  } catch {}
}
let accentPower=1.15, customMap=null;
const sets = {
  // sky, middle, horizon, key light, edge light, floor, fill
  dark: ['#05060a','#0c1019','#696f79',0xfff8f0,0xff1425,0x030405,.49],
  white: ['#697684','#acb7c4','#edf2f8',0xffffff,0xbaceef,0x717984,.79],
  city: ['#02030c','#101632','#213656',0xa6c9ff,0xff196c,0x030612,.33],
  sunset: ['#16122e','#76405a','#ff9960',0xffc197,0xff6428,0x23151a,.46],
  showroom: ['#191b1f','#424853','#a6a39b',0xffedd5,0xffdaad,0x343436,.62]
};
function setEnvironment() {
  const mode=environment.value, dark=mode==='dark';
  document.body.dataset.studio=mode;
  const [top,mid,base,main,accent,ground,strength]=sets[mode];
  const width=wallCanvas.width;
  const gradient=wallCtx.createLinearGradient(0,0,0,1024);
  gradient.addColorStop(0,top);
  gradient.addColorStop(.57,mid);
  gradient.addColorStop(.98,base);
  gradient.addColorStop(1,mid);
  wallCtx.fillStyle=dark?wash:gradient;
  wallCtx.fillRect(0,0,width,1024);
  if(mode==='city') {
    for(let i=0;i<88;i++) {
      const x=i*width/88, h=105+Math.floor(285*(.5+.5*Math.sin(i*73.47)));
      wallCtx.fillStyle=i%3?'#090e20':'#12192a';
      wallCtx.fillRect(x,1024-h,width/88+1,h);
      for(let j=0;j<h-28;j+=23) {
        if(Math.sin(i*52+j)<.3) continue;
        wallCtx.fillStyle=['#8bafea','#5074ac','#ff976b'][i%3];
        wallCtx.fillRect(x+1,1040-h+j,width/190,7);
      }
    }
  } else if(mode==='showroom') {
    for(let i=0;i<32;i++) {
      wallCtx.fillStyle=i%4?'#31353c':'#f6f3ec';
      wallCtx.fillRect(i*width/32,120,width/240,904);
    }
  }
  wallMap.needsUpdate=true;
  key.color.setHex(main); fill.intensity=strength;
  redRim.color.setHex(accent); accentPower=dark?1.15:1.55;
  rim.color.setHex(dark?0xc1cce2:accent);
  floor.material.color.setHex(ground);
  if (dark) horizon.value.setRGB(.039,.001,.002);
  else horizon.value.setHex(accent).multiplyScalar(.045);
  scene.fog.color.set(dark?BG:mid);
  const old=customMap;
  customMap=null;
  if(!dark) {
    const panorama=document.createElement('canvas');
    panorama.width=light?512:1024; panorama.height=panorama.width/2;
    const ctx=panorama.getContext('2d');
    ctx.scale(panorama.width/1024,panorama.height/512);
    ctx.fillStyle='#08090c';ctx.fillRect(0,0,1024,512);
    ctx.globalAlpha=mode==='white' ? .28 : .76;
    ctx.drawImage(wallCanvas,0,0,1024,260);
    ctx.globalAlpha=1;
    for(const x of [0,512]) {
      lightBank(ctx,x+12,81,488,50,'#343638','#71767c');
      lightBank(ctx,x+6,147,500,71,base,'#e4e7ed');
      lightBank(ctx,x+10,214,492,32,'#393e47','#a9b2be');
    }
    const texture=new T.CanvasTexture(panorama);
    const generator=new T.PMREMGenerator(renderer);
    customMap=generator.fromEquirectangular(texture);
    generator.dispose();texture.dispose();
  }
  paint.envMap=customMap?.texture || lacquerMap;
  paint.envMapIntensity=dark ? 1.32 : mode==='white' ? .79 : 1.12;
  old?.dispose();
}
restore(environment);
setEnvironment();
environment.onchange=()=>{setEnvironment();remember(environment.id,environment.value);menu.close();};

let effects=null, loadingFX=false, activeQuality='eco', slow=0, fast=0;
const canEnhance=!light && renderer.capabilities.isWebGL2;
const aa=document.getElementById('aa');
let multi=false, aaSupported=true, aaReady=false, aaCooldown=0, aaBudget=0;
function configureAA() {
  aaFast=aaSlow=0;
  aa.disabled=activeQuality==='eco';
  effects?.requestMSAA(!aa.disabled && aaReady);
  if(aa.disabled) {
    effects?.release();
    multi=aaReady=false;
  }
  updateStatus();
}
function backOffAA() {
  aaReady=false;
  aaCooldown=30;
  configureAA();
  resetSamples();
}
function reportAA(enabled,supported) {
  multi=enabled;
  aaSupported=supported;
  if(!supported || (!enabled && aa.value==='auto')) {
    aaReady=false;
    effects.requestMSAA(false);
  }
  updateStatus();
}
function updateStatus() {
  const method=multi?'MSAA 4×':!aaSupported?'SMAA (MSAA unavailable)':
    aaReady && canvas.width*canvas.height>aaBudget?'SMAA (pixel budget)':
    aaCooldown?'SMAA (FPS protection)':'SMAA';
  statusLine.textContent=light?(MOBILE?'Mobile · lightweight rendering':'Eco · lightweight rendering'):
    !canEnhance?'Eco · WebGL 2 unavailable':loadingFX?'Loading effects…':
    ({eco:'Eco · native rendering',high:'High · '+method+' · bloom and shadows',
      ultra:'Ultra · '+method+' · reflections · lens blur '+lensBlur.value})[activeQuality];
}
function selectQuality(value) {
  slow=fast=0;
  if (!light) resetSamples();
  activeQuality=effects?value:'eco';
  renderer.shadowMap.enabled=Q.shadows && activeQuality!=='eco';
  if(aa.value==='trial' && !aaCooldown && aaSupported)aaReady=true;
  configureAA();
}
async function applyQuality() {
  if (!canEnhance || graphics.value==='eco') {selectQuality('eco');return;}
  if (!effects) {
    if (loadingFX) return;
    loadingFX=true;selectQuality('eco');
    try {
      const fx=await import('./desktop-fx.js?v=2');
      aaBudget=fx.msaaBudget;
      effects=fx.createEffects(renderer,camera,reportAA);
    } catch(error) {
      console.warn('Desktop effects unavailable',error);
      graphics.value='eco';
    } finally {loadingFX=false;}
  }
  selectQuality(graphics.value==='auto'?'high':graphics.value);
}
if (!canEnhance) {
  graphics.innerHTML='<option value="eco">'+(MOBILE?'Mobile':'Eco')+'</option>';
  graphics.disabled=true;
} else {
  restore(graphics);
  aa.parentElement.hidden=false;
  aa.onchange=()=>{
    aaCooldown=0;
    aaReady=aa.value==='trial' && aaSupported;
    resetSamples();
    configureAA();
  };
  lensBlur.parentElement.hidden = false;
  restore(lensBlur);
  lensBlur.onchange = () => {
    remember(lensBlur.id, lensBlur.value);
    selectQuality(activeQuality);
  };
}
resolution.onchange = () => {
  remember(resolution.id, resolution.value);
  resetSamples();
  slow = fast = 0;
  setScale(initialScale());
};
graphics.onchange=()=>{remember(graphics.id,graphics.value);applyQuality();};
applyQuality();
function tuneGraphics(fps, limit) {
  if (!effects || graphics.value!=='auto') return;
  slow=fps<39?slow+1:0;
  // Recover fine edges before enabling another layer of effects.
  fast=fps>56 && pr >= limit ? fast+1 : 0;
  if(slow>=2 && activeQuality!=='eco') selectQuality(activeQuality==='ultra'?'high':'eco');
  else if(fast>=8 && activeQuality!=='ultra') selectQuality(activeQuality==='eco'?'high':'ultra');
}

const mixBtn = document.getElementById('mixBtn');
const mixMute = document.getElementById('mixMute');
const mixKey = 'rs7.mansory.mix.v1';
const channels = [['master','Master',50], ['ignition','Ignition',100], ['idle','Idle',100], ['drive','Acceleration',100]];
let saved = {};
try { saved = JSON.parse(localStorage.getItem(mixKey)) || {}; } catch {}
const sliders = channels.map(([name, label, initial]) => {
  const row = document.createElement('label');
  row.innerHTML = '<span>' + label + '</span><span aria-hidden="true"></span><input type="range" min="0" max="100">';
  document.getElementById('levels').appendChild(row);
  const input = row.querySelector('input');
  input.name = name;
  input.value = Number.isFinite(saved[name]) ? saved[name] : initial;
  function sync() {
    const level = input.valueAsNumber;
    input.setAttribute('aria-valuetext', level + '%');
    input.style.setProperty('--level', level + '%');
    input.previousElementSibling.textContent = level + '%';
    engineAudio.setLevel(name, level);
  }
  sync();
  input.oninput = sync;
  input.onchange = saveMix;
  return {input, initial, sync};
});
function saveMix() {
  const values = Object.fromEntries(sliders.map(({input}) => [input.name,input.valueAsNumber]));
  try { localStorage.setItem(mixKey, JSON.stringify(values)); } catch {}
}
document.getElementById('mixReset').onclick = () => {
  sliders.forEach(({input,initial,sync}) => { input.value = initial; sync(); });
  saveMix();
};
mixBtn.onclick = () => {
  down = false;
  mixMute.hidden = !ready;
  mixer.showModal();
};
mixMute.onclick = () => setMuted(!muted);
mixer.onclick = e => { if (e.target === mixer) mixer.close(); };
for (const event of ['pointermove','pointerdown','touchstart','touchmove']) {
  mixer.addEventListener(event, e => e.stopPropagation());
}
function syncAudio(){
  engineAudio.setMuted(muted || document.hidden || drive?.engineOff());
}
function setMuted(value) {
  muted = value;
  mixMute.textContent = muted ? "Unmute" : "Mute";
  sndBtn.textContent = muted ? 'Sound off' : 'Sound on';
  sndBtn.setAttribute('aria-pressed', String(!muted));
  syncAudio();
  if (!muted && ready) {
    engineAudio.enable().then(enabled => {
      if (!enabled && !muted) setMuted(true);
      else syncAudio();
    });
  }
}
sndBtn.addEventListener('click', () => setMuted(!muted));
document.addEventListener('visibilitychange', () => syncAudio());
const skipIntro = document.getElementById('skip-intro');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const overview=createOverview(T,canvas,car,camera,parts,reducedMotion);
const cinema = createCinema({light,reduced:reducedMotion,highlight:cinemaBank});
const night = createNightDrive({T,camera,overview,reduced:reducedMotion,
  sound:()=>({muted,level:sliders[0].input.valueAsNumber/100}),
  begin:()=>{
    if(!ready || !overview.active)return false;
    menu.close();
    return true;
  }});
releaseStudio(renderer);
let skipped = false;
function finishOpening() {
  skipIntro.hidden = true;
  document.body.classList.remove('opening');
}
function skipOpening() {
  if (skipIntro.hidden) return;
  skipped = true;
  finishOpening();
}
skipIntro.addEventListener('click', skipOpening);
addEventListener('keydown', event => { if (event.key === 'Escape') skipOpening(); });
addEventListener('scroll', () => { if (scrollY > 0) skipOpening(); }, { passive: true });

const go = withSound => {
  if (ready || !introEl.classList.contains('ready')) return;
  // Also reset scrolling that happened while assets were loading.
  scrollTo({top:0,left:0,behavior:'instant'});
  cur = 0;
  sndBtn.after(mixBtn);
  document.body.classList.remove('waiting');
  introEl.classList.add('hide');
  introEl.inert = true;
  document.getElementById('specs').inert = false;
  skipIntro.hidden = false;
  if (reducedMotion.matches) skipOpening();
  else skipIntro.focus({ preventScroll: true });
  ready = ignitionAt = performance.now();
  requestAnimationFrame(frame);
  sndBtn.disabled = false;
  setMuted(!withSound);
};
document.getElementById('startBtn').addEventListener('click', () => go(true));
document.getElementById('quiet').addEventListener('click', () => go(false));
// headlight beams that light the floor
const beams = [];
[1, -1].forEach(z => {
  const sl = new T.SpotLight(0xe8eeff, 0, 14, 0.45, 0.6, 1.2); sl.position.set(2.3, 0.7, z * 0.62);
  const tg = new T.Object3D(); tg.position.set(7, 0, z * 0.9); car.add(tg); sl.target = tg; car.add(sl); beams.push(sl);
});

let cur = 0, wspin = 0, wake = 0;
const clock = new T.Clock();

// ---------- Adaptive render scale ----------
// Count consecutive one-second windows. Give Auto time to settle after a tier change.
if (!light) document.addEventListener('visibilitychange', resetSamples);
function adapt(raw) {
  if (!ready || document.hidden || raw > 1) {
    if (multi && ready && !document.hidden && raw>1) backOffAA();
    if (!light) resetSamples();
    return;
  }
  fAcc += raw; fN++;
  if (fAcc < 1) return;
  const fps = fN / fAcc; fAcc = 0; fN = 0;
  const limit = renderScaleLimit(), minimum = Math.min(Q.prMin, limit);
  if (MOBILE) {
    if (fps < 32) {
      calm = 0;
      setScale(Math.max(minimum, pr - .2));
    } else if (fps > 48 && pr < limit && ++calm >= 4) {
      setScale(Math.min(limit, pr + .2));
      calm = 0;
    }
    return;
  }
  // Trial mode is session-only. Stop it before sacrificing resolution or effects.
  if(aaCooldown && --aaCooldown===0)updateStatus();
  if(activeQuality!=='eco' && aa.value!=='smaa' && aaSupported) {
    aaSlow=multi && fps<48 ? aaSlow+1 : 0;
    if(aaSlow>=2 || (multi && fps<32)){
      backOffAA();
      return;
    }
    aaFast=!aaReady && !aaCooldown && fps>57 && pr>=1 &&
      canvas.width*canvas.height<=aaBudget ? aaFast+1 : 0;
    if(aaFast>=4){
      aaReady=true;
      configureAA();
      resetSamples();
      return;
    }
  }
  const previous = activeQuality;
  tuneGraphics(fps, limit);
  if (previous !== activeQuality) return;
  underLoad = fps < (light ? 32 : 45) && pr > minimum ? underLoad + 1 : 0;
  calm = fps > 57 && pr < limit ? calm + 1 : 0;
  if (underLoad >= 2 || (underLoad && fps < 32)) {
    setScale(Math.max(minimum, pr - .2));
    resetSamples();
  } else if (calm >= 4) {
    setScale(Math.min(limit, pr + .1));
    resetSamples();
  }
}

// The close-up and the driving scene share the same meshes and camera.
const lampFocus = new T.Vector3(2.09,.748,.655);
const lampEye = new T.Vector3();
const shade = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
  uniforms: { amount: {value:1} }, transparent:true, depthWrite:false, depthTest:false,
  vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: 'uniform float amount;void main(){gl_FragColor=vec4(0.,0.,0.,amount);}'
}));
shade.frustumCulled = false;
shade.renderOrder = 10000;
shade.visible = false;
scene.add(shade);
function renderOpening(reveal) {
  if (reveal >= 1) { renderer.render(scene,camera); return; }
  const bg = scene.background;
  try {
    if (reveal > 0) {
      shade.material.uniforms.amount.value = 1 - reveal;
      shade.visible = true;
      renderer.render(scene,camera);
      shade.visible = false;
      renderer.autoClear = false;
      scene.background = null;
    }
    camera.layers.set(1);
    renderer.render(scene,camera);
  } finally {
    camera.layers.set(0);
    shade.visible = false;
    renderer.autoClear = true;
    scene.background = bg;
  }
}
let lastRender = -Infinity;
function frame(now) {
  if (ready) requestAnimationFrame(frame);
  cinema.tick(now,componentViewer.open || !ready || menu.open || details.open || panorama.open || mixer.open);
  if (componentViewer.open) {
    resize();
    // Static component views skip drawing. Rescaling would clear the last frame.
    clock.getDelta();
    componentViewer.draw(now);
    return;
  }
  if (panorama.open) {
    resize();
    // A direct cabin link can pause the intro while its exposure is still zero.
    const exposure=renderer.toneMappingExposure;
    renderer.toneMappingExposure=.95;
    cabinFrame.visible=true;
    try { drawPanorama(); }
    finally { cabinFrame.visible=false; renderer.toneMappingExposure=exposure; }
    return;
  }
  const max = Math.max(1, story.offsetHeight - innerHeight);
  const target = T.MathUtils.clamp(scrollY / max, 0, 1);
  const staticView = light && wake === 1 && !down && Math.abs(target - cur) < 0.001 &&
    (cur < 0.55 || cur > 0.74) && cur < 0.9;
  if (staticView && now - lastRender < 32) return;
  resize();
  lastRender = now;
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05), t = clock.elapsedTime;
  if (!staticView || raw > .048) adapt(raw);
  cur = cinema.follow(cur,target,dt);
  const viewing = details.open;
  const p = viewing ? 0 : cur;
  const lighting = viewing && part === 'lamp';
  // Use elapsed time for both the V8 and the reveal, even on slow frames.
  const ig = ignitionAt === null ? -1 : (performance.now() - ignitionAt) / 1000;
  const openingTime = skipped ? 8 : ig;
  if (!skipIntro.hidden) {
    if (openingTime >= 8) finishOpening();
    else if (openingTime >= 6) document.body.classList.remove('opening');
  }
  wake = ss(0, 4, openingTime);
  const reveal = ss(2.68,4.38,openingTime);
  const w = .10 + .35 * ss(0,.62,openingTime) + .55 * ss(1.85,2.65,openingTime);

  const ex = bump(p, 0.32, 0.41, 0.5, 0.56);
  const tun = bump(p, 0.55, 0.6, 0.69, 0.74);
  const steer = bump(p, 0.76, 0.8, 0.87, 0.9);
  const fin = ss(0.9, 0.97, p);
  const canInspect = useModel && p >= 0.37 && p < 0.50;
  inspectionOptions.hidden = !canInspect;
  if (!canInspect) inspection = null;
  const freeXray = canInspect && !viewing && !inspection;
  componentViewer.enable(freeXray);
  inside.toggleAttribute('data-inspection', Boolean(inspection));
  if (inspection) {
    if (!hiddenExterior.length) {
      hiddenExterior = Object.values(parts).filter(o => o !== parts.m_interior && o.visible);
      hiddenExterior.forEach(o => { o.visible = false; });
    }
    parts.m_interior.visible = inspection === 'cabin';
  } else if (hiddenExterior.length) {
    hiddenExterior.forEach(o => { o.visible = true; });
    parts.m_interior.visible = true;
    hiddenExterior = [];
  }
  inspectionButtons.forEach(button => {
    const pressed = String(button.dataset.inspect === inspection);
    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
  });


  // The Performance scene's acceleration curve supplies a virtual road speed.
  const simulatedSpeed = 160 * tun;
  const acceleration = (simulatedSpeed - previousSpeed) / Math.max(raw, 1 / 60);
  previousSpeed = simulatedSpeed;
  const load = simulatedSpeed > 1 ? T.MathUtils.clamp(0.36 + acceleration / 75, 0.1, 1) : 0;
  const rpm = engineRpm(simulatedSpeed, ig);
  engineAudio.update(rpm, load, ig);
  // Two outward amber sweeps, then the white running lights fill in.
  const sinceStart = openingTime - ignitionCatch;
  const elapsed = Math.min(sinceStart, (now - signalStart) / 1000);
  const cycle = elapsed % 0.62;
  signalPhase.value = -1;
  if (elapsed >= 0 && elapsed < 1.24) {
    signalPhase.value = cycle > 0.52 ? 0 : Math.min(1, cycle / 0.4);
  }
  matrixPhase.value = ss(1.24, 1.82, sinceStart);
  if (lighting) {
    const pulse = now % 850;
    signalPhase.value = lightMode === 'signal' ? (pulse < 620 ? Math.min(1,pulse/480) : 0) : -1;
    matrixPhase.value = lightMode === 'off' ? 0 : 1;
  }
  const lamp = lighting ? Number(lightMode === 'beam') : ss(1.24, 1.55, sinceStart);
  const rearView = viewing && part==='rear';
  const tail = rearLights.update(now,rearView,sinceStart,signalPhase.value,
    ex<.01 && !inspection && (!viewing || rearView) && reveal>=1);
  renderer.toneMappingExposure = 0.95 * w * night.light;
  // Keep the unlit projectors dark during the two amber sweeps.
  const lensLevel = .035 + .965 * lamp;
  drl.color.setScalar(lensLevel);
  drl.emissiveIntensity = 2.4 * lamp;
  updateMatrixLamps();
  tailMat.emissiveIntensity = 0.95 * tail;
  beams.forEach(b => b.intensity = 4.25 * lamp);
  for(const {sprite,front} of lampHalos) {
    sprite.material.opacity=front ? .24*lamp:.18*tail;
    sprite.visible=ex<.01 && !inspection && !viewing && sprite.material.opacity>0;
  }
  tailBar.scale.z = Math.max(0.001, ss(0.5, 0.9, wake));

  Object.values(parts).forEach(o => { const d = o.userData.delay || 0; const e = d ? ss(d, 1, ex) : ex; o.position.copy(o.userData.base).addScaledVector(o.userData.ex, e); });
  const bodyView = viewing && part === 'body';
  const orbit = !viewing && p >= .96 && scrollY <= max+90 && openingTime>=6.6;
  overview.update(orbit,raw,ex>0);
  posePanels(bodyView || orbit,raw,bodyView ? panels : overview.open);
  drivetrain.forEach(k => { if (parts[k]) parts[k].visible = true; });
  if (useModel) {
    const xr = ex;
    dtGroup.userData.trim.visible = bodyView && panelRig.hood.travel > 0;
    const showXray = xr > 0.01 && inspection !== 'cabin';
    // Opening the hood reveals the engine and radiators, not the rear electrics.
    dtGroup.userData.runningGear.visible = showXray && inspection !== 'engine';
    dtGroup.userData.insert.visible = inspection !== 'engine';
    dtGroup.visible = showXray || panelRig.hood.travel > 0;
    ghostMats.forEach(m => {
      const o = m.userData.op, tr = m.userData.op < 1;
      if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
      m.opacity = o; m.depthWrite = m !== realGlass;
    });
    dtSpin.turbos.forEach(o => o.rotation.z += dt * Math.min(rpm / 55, 90) * xr);
    dtSpin.shafts.forEach(o => o.rotation.x += dt * 12 * xr);
    dtSpin.halfs.forEach(o => o.rotation.z += dt * 8 * xr);
    if (battGlow) battGlow.emissiveIntensity = 0.5 + Math.sin(t * 3) * 0.3;
  }
  const designPreview = p >= 0.16 && p < 0.30;
  if (!designPreview) spoilerOverride = null;
  speedSpoiler = speedSpoiler ? simulatedSpeed > 60 : simulatedSpeed >= 100;
  const spoilerOpen = designPreview ? (spoilerOverride ?? true) : speedSpoiler;
  spoilerTravel = T.MathUtils.clamp(spoilerTravel + Math.min(raw, 0.12) * (spoilerOpen ? 0.8 : -1), 0, 1);
  poseSpoiler(bodyView ? 0 : viewing && part === 'wing' ? wingLift.valueAsNumber / 100 : T.MathUtils.smootherstep(spoilerTravel, 0, 1));
  signalDemo.disabled = !ready || !designPreview || !useModel;
  spoilerToggle.disabled = !ready || !designPreview;
  const spoilerLabel = spoilerOpen ? 'Retract spoiler' : 'Extend spoiler';
  if (spoilerToggle.textContent !== spoilerLabel) spoilerToggle.textContent = spoilerLabel;

  wspin += dt * tun * 26;
  const wheelView = viewing && part === 'wheel';
  const steerA = wheelView ? T.MathUtils.degToRad(wheelTurn.valueAsNumber) : Math.sin(t * 1.4) * 0.38 * steer;
  wheels.forEach(o => { o.spin.rotation.z = wheelView ? -T.MathUtils.degToRad(wheelSpin.valueAsNumber) : -wspin; o.root.rotation.y = o.front ? steerA : -steerA * 0.18; });

  car.rotation.y = 0;
  const shake = ig < 0 || reducedMotion.matches ? 0 : reveal * .0006;
  car.position.y = tun * Math.sin(t * 40) * 0.004 + Math.sin(t * 57) * shake;
  car.rotation.z = Math.sin(t * 31) * shake * 0.6;

  // streaks
  for (let i = 0; i < SN; i++) {
    const s0 = seeds[i], x = (((s0.o - t * 38) % 80) + 80) % 80 - 40;
    sPos[i * 6] = x; sPos[i * 6 + 1] = s0.y; sPos[i * 6 + 2] = s0.z;
    sPos[i * 6 + 3] = x + s0.l * 2; sPos[i * 6 + 4] = s0.y; sPos[i * 6 + 5] = s0.z;
  }
  sGeo.attributes.position.needsUpdate = true;
  sMat.opacity = tun * 0.9; streaks.visible = tun > 0.01;
  updateVapor(sinceStart, ex);
  redRim.intensity = accentPower * w * (1 - ex);
  reflectionAmount.value = (1 - ss(0, 0.3, ex)) * reveal;
  contact.material.opacity = (inspection ? 0 : 1 - 0.62 * ex);
  ring.visible = ring2.visible = fin > .001;
  ringMat.opacity = fin * 0.24;
  ring2Mat.opacity = fin * 0.10;
  scene.fog.near = 12 - tun * 6; scene.fog.far = 38 - tun * 16;
  rim.intensity = 1.45 + tun * 2.1;

  if (!cinema.camera(p,cP,cL)) camAt(p);
  if (camera.aspect < 1) {
    // Keep the opening three-quarter view until the transition to Design.
    const hero = 1 - ss(0.05, 0.12, p);
    cP.lerp(portraitHero, hero);
    cL.y = T.MathUtils.lerp(cL.y, 0.6, hero);
    const spread = ex * (1 - ss(.55,.95,camera.aspect)) * (1 - .45*bump(p,.36,.41,.45,.49));
    cP.sub(cL).multiplyScalar((1.75 - Math.max(.58,camera.aspect)*.55) * (1 + .32*spread)).add(cL);
    cL.y += .52*spread;
  }
  const xrayBlend = bump(p,.32,.37,.50,.55);
  const xrZoom = xray.apply(cP,cL,xrayBlend,freeXray);
  if (!touch) {
    const weight=(1-xrayBlend)*(1-ss(.90,.96,p));
    cP.x+=ptr.x*.5*weight; cP.y-=ptr.y*.3*weight;
  }
  overview.orbit(cP,cL,ss(.91,.96,p),dt);
  night.tick(orbit,raw);
  night.pose(cP,cL,dt);
  if (openingTime < 6.6) {
    const pull = T.MathUtils.smootherstep(openingTime,2.36,6.6);
    const drift = ss(0,3.5,openingTime);
    const angle = .49 + .17 * drift;
    const halfHeight = Math.tan(camera.fov * PI / 360);
    const distance = Math.max(.68, .378 / (halfHeight * camera.aspect));
    lampEye.set(Math.cos(angle), .15 + .075*drift, Math.sin(angle))
      .multiplyScalar(distance).add(lampFocus);
    cP.lerp(lampEye,1-pull);
    cL.lerp(lampFocus,1-pull);
  }
  Object.entries(inspectionShots).forEach(([name, shot]) => {
    shot.blend = T.MathUtils.lerp(shot.blend, name === inspection ? 1 : 0, Math.min(1, dt * 7));
    cP.lerp(shot.position, shot.blend); cL.lerp(shot.target, shot.blend);
  });
  // Fit the steering wheel and centre stack together on portrait displays.
  const cabinZoom = Math.min(.64, camera.aspect * Math.tan(camera.fov * PI / 360) / .69);
  if (viewing) partCamera();
  const engineZoom = Math.min(1, camera.aspect * Math.tan(camera.fov * PI / 360) / .373);
  const zoom = viewing ? magnify : 1 + (cabinZoom-1)*inspectionShots.cabin.blend +
    (engineZoom-1)*inspectionShots.engine.blend +
    (xrZoom-1)*(1-inspectionShots.cabin.blend-inspectionShots.engine.blend);
  if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
  camera.position.copy(cP); camera.lookAt(cL);

  // UI
  document.body.classList.toggle('inSpecs', scrollY > max + 90);
  let active = -1;
  secs.forEach((s, i) => {
    const [A, B, C, D] = s.r;
    const o = (A === B ? 1 - ss(C, D, p) : bump(p, A, B, C, D)) * ss(6, 8, openingTime);
    s.el.style.opacity = o.toFixed(3);
    s.el.inert = o < .3 || scrollY > max + 90;
    const y = (1 - o) * 24, base = s.el.classList.contains('center') ? 'translateX(-50%) ' : '';
    s.el.style.transform = base + 'translateY(' + y.toFixed(1) + 'px)';
    if (p >= A - 0.03) active = i;
  });
  pctEl.textContent = String(active+1).padStart(2,'0');
  dots.forEach((d, i) => d.classList.toggle('on', i === active));
  const nk = ss(0.56, 0.64, p);
  nums.forEach(n => { const val = (n.to * nk).toFixed(n.dec); n.el.innerHTML = (n.dec ? val : Math.round(n.to * nk).toLocaleString('en-US')) + n.sup; });
  car.updateMatrixWorld();
  camera.updateMatrixWorld();
  car.updateWorldMatrix(true,false);
  xray.layout(labels,car,camera,inspection,ss(.6,1,ex),inside,canInspect && !viewing);

  const mirrorMoved = !lastMirrorView.equals(camera.matrixWorld) ||
    lastMirrorAngle !== car.rotation.y || lastMirrorAspect !== camera.aspect;
  if (reflectionAmount.value > 0 && (mirrorMoved || ig < 3 || reflectedLights[1].color.r !== .85 * tail)) {
    lastMirrorView.copy(camera.matrixWorld);
    lastMirrorAngle = car.rotation.y;
    lastMirrorAspect = camera.aspect;
    reflectedCar.rotation.y = car.rotation.y;
    reflectedLights[0].color.setRGB(0.58 * lamp, 0.69 * lamp, 0.85 * lamp);
    reflectedLights[1].color.setRGB(0.85 * tail, 0.008 * tail, 0.012 * tail);
    renderer.setRenderTarget(reflection);
    renderer.render(reflectionScene, camera);
    renderer.setRenderTarget(null);
  }
  if (effects && activeQuality !== 'eco' && reveal >= 1) {
    const detail = (viewing && (part !== 'body' || engineView)) || !!inspection;
    effects(() => renderOpening(reveal),activeQuality === 'ultra',camera.position.distanceTo(cL),
      detail && lensBlur.value === 'on',reflectionAmount.value);
  } else renderOpening(reveal);
}
// Keep the intro opaque until the actual model has rendered its first frame.
loadRS7([
  {url: 'mansory/Mansory.glb?v=2', bytes: 71614164},
  {url: "abt/cabin.glb?v=1", bytes: 1383560},
  {url:'mansory/controls.glb', bytes:901608}
]).then(async ([body, cabin, controls]) => {
  await onModel(body, cabin.scene);
  const fixed=nativeCabin && overview.installBlack(cabin.scene);
  drive=createDrive(controls.scene,overview,{donor:cabin.scene,scene,finishCabin,syncAudio,sound:()=>!muted,toggleSound:()=>setMuted(!muted)});
  if(fixed){
    overview.cabin.remove(controls.scene);
    drive.group.add(fixed.clone());
    // Drive has consumed the original triangle offsets. Drop masked triangles
    // from both the shared dashboard and its independent animated copy.
    const seen=new Set();
    function compact(o){
      const geo=o.geometry;
      if(!o.isMesh || !geo.index || seen.has(geo) || !geo.attributes.position.normalized)return;
      seen.add(geo);
      const index=geo.index.array;
      let end=0;
      for(let i=0;i<index.length;i+=3){
        if(!(index[i] || index[i+1] || index[i+2]))continue;
        index[end++]=index[i]; index[end++]=index[i+1]; index[end++]=index[i+2];
      }
      geo.setDrawRange(0,end);
      if(!end)o.visible=false;
    }
    cabin.scene.traverse(compact);
    drive.group.traverse(compact);
  }else overview.installExterior(cabin.scene);
  // Parts 360 snapshots mesh membership, including the newly fitted interior.
  componentViewer.register(parts,dtGroup,labels,spoilerRig);
  renderer.compile(scene, camera);
  await new Promise(requestAnimationFrame);
  frame(performance.now());
  introEl.classList.add('ready');
  const entryPart = new URLSearchParams(location.search).get('part');
  if (entryPart === 'drive') {
    go(false);
    document.getElementById('cabinMenu').click();
    chooseSeat('drive');
  } else if (entryPart === 'xray') {
    go(false);
    skipOpening();
    cur = .43;
    scrollTo(0,cur * (story.offsetHeight-innerHeight));
  } else if (entryPart === 'overview') {
    // Coming back from Night drive.
    go(false);
    skipOpening();
    cur = 1;
    scrollTo(0,story.offsetHeight-innerHeight);
    // Browsers allow sound only after a tap, so restore it on the first one.
    let heard = false;
    try { heard = JSON.parse(sessionStorage.getItem('rs7.night'))?.muted === false; } catch {}
    if (heard) addEventListener('pointerdown', () => { if (muted) setMuted(false); }, {once:true});
  } else if (entryPart === 'rear') {
    go(false);
    openParts();
    selectPart('rear');
  }
}).catch(error => {
  console.error(error);
  document.getElementById('err').style.display = 'flex';
});
})();
