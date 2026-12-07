// The 3D pack opening (three.js): a foil booster before the Riftgate, torn open; the cards rise and flip one by one
// with holo foil that moves with the light and the angle (stronger by rarity), a rim of light and god rays for the rare ones.
// Also a viewer to turn any card in 3D. three.js loads only when one of these opens.
import { RARITIES } from '../data/kits.js';
import { ART } from '../core/assets.js';
import { makeCanvas, shade, rgba, RNG } from '../core/util.js';
import { renderCard, renderBack, ensureCardArt, CARD_W, CARD_H } from './cardart.js';
import { heroCanvas, loadHeroArt, loadHeroHD, HDK } from '../art/heroart.js';
import { heroBaseLook, HEROES } from '../data/heroes.js';
import { sfx, foley } from '../core/audio.js';

let THREE = null, R = null, open = false;
export const packOpen = () => open;
const CW = 2.52, CH = 3.52;
/** What the camera sees at depth z: its width and height in world units (phones held upright see a narrow strip). */
const view = (z = 0) => { const h = 2 * Math.tan(18 * Math.PI / 180) * (10 - z); return { h, w: h * innerWidth / innerHeight }; };

// bend: the card flexes like card stock (z += bend * x^2), so a fast flip bows it
const VERT = `uniform float bend; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){ vUv = uv; vec3 p = position; vec3 nn = normal; p.z += bend * p.x * p.x; nn = normalize(nn + vec3(-2.0 * bend * p.x * nn.z, 0.0, 0.0));
  vec4 wp = modelMatrix * vec4(p, 1.0); vP = wp.xyz; vN = normalize(mat3(modelMatrix) * nn); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`;
// foil: a rainbow that slides with the view angle, an etched sparkle pattern, a moving glare; rounded corners.
// The pack's wrapper (twoSide) is shaded, crinkled, and metallised silver on the inside where it curls over; its crimped
// ends (crimp: their height in v) are pressed ridges without the rainbow. artV: a card's art window in v.
const FRAG = `uniform sampler2D map; uniform float foil; uniform float galaxy; uniform float time; uniform vec3 light; uniform float corner; uniform float back;
uniform float twoSide; uniform float crinkle; uniform float crimp; uniform vec2 artV; uniform float fade; uniform float sweep; uniform float leak; uniform vec3 lcol;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
vec3 hsv(float h, float s, float v){ vec3 k = clamp(abs(mod(h*6.0+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); return v*mix(vec3(1.),k,s); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
void main(){
  vec2 uv = vUv; vec2 q = abs(uv - 0.5) * vec2(${(CW / CH).toFixed(4)}, 1.0) - (vec2(${(CW / CH).toFixed(4)}, 1.0) * 0.5 - corner);
  if (length(max(q, 0.0)) > corner) discard;
  vec4 base = texture2D(map, uv);
  vec3 n = normalize(vN), v = normalize(vV);
  if (crinkle > 0.0) { vec2 cr = vec2(sin(uv.y * 83.0 + sin(uv.x * 37.0 + uv.y * 11.0) * 2.3) + 0.6 * sin(uv.y * 151.0 + sin(uv.x * 23.0) * 4.0), sin(uv.x * 67.0 + sin(uv.y * 29.0 - uv.x * 7.0) * 3.1) + 0.6 * sin(uv.x * 173.0 + sin(uv.y * 41.0) * 3.0)) * (0.5 + hash(floor(uv * vec2(9.0, 14.0)))); n = normalize(n + vec3(cr * crinkle, 0.0)); }
  bool inside = twoSide > 0.0 && !gl_FrontFacing;
  float cz = crimp > 0.0 ? 1.0 - step(crimp, uv.y) * step(uv.y, 1.0 - crimp) : 0.0;
  if (cz > 0.0) n = normalize(n + vec3(sin(uv.x * 314.16) * (inside ? 0.15 : 0.5), 0.0, 0.0));
  if (inside) n = -n;
  float ndv = max(dot(n, v), 0.0);
  vec3 col = twoSide > 0.0 ? base.rgb : srgb(base.rgb);   // a card shows its face as painted, as bright as the 2D card (the map decodes to linear)
  if (inside) { vec3 rf = reflect(-v, n); col = vec3(0.7, 0.73, 0.8) * (0.5 + 0.38 * rf.y + 0.2 * sin(rf.x * 7.0 + rf.y * 4.0 + 1.3)) * (0.9 + 0.1 * hash(floor(uv * vec2(70.0, 110.0)))); }
  if (twoSide > 0.0) col *= 0.72 + 0.42 * max(dot(n, normalize(light - vP)), 0.0);
  if (foil > 0.0 && !inside) {
    float t = uv.x * 1.3 + uv.y * 0.8 + v.x * 1.8 - v.y * 1.2 + time * 0.03;
    vec3 rain = hsv(fract(t), 0.75, 1.0);
    vec2 g = floor(uv * vec2(180.0, 252.0)); float sp = step(0.95, hash(g)) * (0.5 + 0.5 * sin(time * 3.0 + hash(g + 3.1) * 40.0 + v.x * 20.0));
    float diag = 0.5 + 0.5 * sin((uv.x + uv.y) * 60.0 + v.x * 10.0);
    float art = step(artV.x, uv.y) * step(uv.y, artV.y) * step(0.08, uv.x) * step(uv.x, 0.92);
    float frame = 1.0 - step(0.075, uv.x) * step(uv.x, 0.925) * step(0.045, uv.y) * step(uv.y, 0.955);
    float mask = (twoSide > 0.0 ? 0.75 : 0.35 + 0.65 * max(art, frame)) * (1.0 - 0.92 * cz);   // a card's foil favours its art and frame; a wrapper shines all over
    float band = pow(0.5 + 0.5 * sin((uv.x * 0.8 - uv.y * 1.2 + v.x * 2.5 + v.y * 1.5) * 6.2832), 6.0);   // a sheen that sweeps as the card turns
    float s = foil * mask * (0.18 + 0.2 * diag + 0.36 * sp + 0.7 * band);
    col = col + rain * s * 0.42 * (1.1 - ndv * 0.5);
    col = mix(col, col * (rain * 0.5 + 0.7), foil * 0.1 * mask);
    if (galaxy > 0.0) { float st = step(0.985, hash(floor(uv * vec2(160.0, 224.0)) + floor(time * 2.0))); col += vec3(0.9, 0.85, 1.0) * st * galaxy * art; }
  }
  vec3 L = normalize(light - vP); vec3 h = normalize(L + v);
  float spec = pow(max(dot(n, h), 0.0), 90.0) * (0.15 + foil * 0.35 + (inside ? 0.6 : 0.0));
  col += spec * vec3(1.0, 0.97, 0.9);
  if (sweep > -0.5) { float d = uv.x * 0.8 + uv.y * 0.6 - (sweep * 2.3 - 0.65); col += hsv(fract(uv.x * 1.1 + uv.y * 0.8 + sweep * 0.6), 0.6, 1.0) * exp(-d * d * 55.0) * 0.55 + vec3(1.0, 0.98, 0.92) * exp(-d * d * 1400.0) * 0.4; }
  if (leak > 0.0) { float e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)), lum = dot(base.rgb, vec3(0.3, 0.5, 0.2));
    col += lcol * leak * (exp(-e * 22.0) * 0.9 + smoothstep(0.25, 0.85, lum) * 0.55 + 0.12); }
  gl_FragColor = vec4(col * fade, 1.0);
}`;

const VS_UV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

async function ensureThree() {
  if (THREE) return;
  THREE = await import('three');
}
function setup() {
  const host = document.getElementById('pack3d');
  host.classList.remove('hidden'); host.innerHTML = '';
  open = true;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 0, 10);
  // the rift behind everything: a swirling blue-black vortex on a big plane
  const riftMat = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 }, flash: { value: 0 }, dim: { value: 0 }, tint: { value: new THREE.Color('#3a6cff') }, fcol: { value: new THREE.Color('#3a6cff') } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float time; uniform float flash; uniform float dim; uniform vec3 tint; uniform vec3 fcol; varying vec2 vUv;
      void main(){ vec2 p = vUv - 0.5; p.x *= 1.8; float r = length(p), a = atan(p.y, p.x);
        float sw = sin(a * 5.0 + r * 18.0 - time * 1.4) * 0.5 + 0.5, sw2 = sin(a * 3.0 - r * 11.0 + time * 0.9) * 0.5 + 0.5;
        float core = exp(-r * 5.5);
        vec3 c = mix(vec3(0.005, 0.008, 0.02), tint * 0.55, sw * sw2 * exp(-r * 2.6)) + tint * core * 0.9 + vec3(0.7,0.8,1.0) * exp(-r * 22.0) * 0.6;
        c *= 1.0 - dim * 0.85; c += fcol * flash * exp(-r * 2.0);
        gl_FragColor = vec4(c, 1.0); }` });
  const rift = new THREE.Mesh(new THREE.PlaneGeometry(40, 22), riftMat);
  rift.position.z = -8; scene.add(rift);
  // drifting sparks
  const N = 500, pos = new Float32Array(N * 3), spd = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 22; pos[i * 3 + 1] = (Math.random() - 0.5) * 14; pos[i * 3 + 2] = -6 + Math.random() * 10; spd[i] = 0.2 + Math.random() * 0.8; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#9ab8ff', size: 0.05, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(pts);
  scene.add(new THREE.AmbientLight('#ffffff', 0.6));
  const light = new THREE.Vector3(3, 3, 6);
  R = { host, renderer, scene, camera, riftMat, pts, spd, light, tweens: [], t: 0, raf: 0, bursts: [], onFrame: null, cleanup: [] };
  if (window.VDEF) window.VDEF.p3 = R;   // debug: the live overlay (scene, camera, ...)
  const onResize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', onResize); R.cleanup.push(() => removeEventListener('resize', onResize));
  const loop = (now) => {
    if (!R) return;
    const dt = Math.min(0.05, (now - (R.last || now)) / 1000); R.last = now; R.t += dt;
    riftMat.uniforms.time.value = R.t; riftMat.uniforms.flash.value = Math.max(0, riftMat.uniforms.flash.value - dt * 1.5);
    const p = pg.attributes.position.array;
    for (let i = 0; i < N; i++) { p[i * 3 + 1] += spd[i] * dt * 0.4; if (p[i * 3 + 1] > 7) p[i * 3 + 1] = -7; }
    pg.attributes.position.needsUpdate = true;
    light.set(Math.sin(R.t * 0.6) * 4, 2.5 + Math.cos(R.t * 0.4) * 1.5, 6);
    for (let i = R.tweens.length - 1; i >= 0; i--) { const tw = R.tweens[i]; tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(tw.ease ? tw.ease(k) : k); if (k >= 1) { R.tweens.splice(i, 1); tw.done?.(); } }
    for (let i = R.bursts.length - 1; i >= 0; i--) { const b = R.bursts[i]; b.t += dt; if (b.update(b.t) === true || b.t > b.life) { scene.remove(b.obj); b.obj.geometry?.dispose(); b.obj.material?.map?.dispose(); b.obj.material?.dispose(); R.bursts.splice(i, 1); } }
    scene.traverse((o) => { if (o.material?.uniforms?.time && o !== rift) { o.material.uniforms.time.value = R.t; o.material.uniforms.light.value.copy(light); } });
    R.onFrame?.(dt);
    if (R.shake > 0) { R.shake = Math.max(0, R.shake - dt * 3); camera.position.x = (Math.random() - 0.5) * R.shake * 0.15; camera.position.y = (Math.random() - 0.5) * R.shake * 0.15; }
    renderer.render(scene, camera);
    R.raf = requestAnimationFrame(loop);
  };
  R.raf = requestAnimationFrame(loop);
  return R;
}
export function closeOverlay() {
  if (!R) return;
  cancelAnimationFrame(R.raf);
  for (const f of R.cleanup) f();
  R.renderer.dispose();
  R.scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material) { o.material.uniforms?.map?.value?.dispose?.(); o.material.map?.dispose?.(); o.material.dispose?.(); } });
  R.host.innerHTML = ''; R.host.classList.add('hidden');
  R = null; open = false;
}
const ease = { out: (k) => 1 - Math.pow(1 - k, 3), inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2), back: (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2) };
const tween = (dur, fn, done, e = ease.out) => R.tweens.push({ t: 0, dur, fn, done, ease: e });
const wait = (s) => new Promise((r) => tween(s, () => {}, r));

function foilMaterial(tex, foil, galaxy = 0, wrapper = false, crimp = 0) {
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, foil: { value: foil }, galaxy: { value: galaxy }, time: { value: 0 }, light: { value: new THREE.Vector3() },
    corner: { value: wrapper ? 0 : 0.045 }, back: { value: 0 }, bend: { value: 0 }, fade: { value: 1 }, sweep: { value: -1 }, leak: { value: 0 }, lcol: { value: new THREE.Color('#ffffff') }, twoSide: { value: wrapper ? 1 : 0 }, crinkle: { value: wrapper ? 0.05 : 0 }, crimp: { value: crimp },
    artV: { value: new THREE.Vector2(tex.image?.artV?.[0] ?? 0.455, tex.image?.artV?.[1] ?? 0.877) } },
  vertexShader: VERT, fragmentShader: FRAG, side: wrapper ? THREE.DoubleSide : THREE.FrontSide });
}
/** A card: two faces back to back. Front foil by rarity (foil cards always shine). */
/** The face's scale: at least ~1.2 texels a device pixel when the card is up close (it fills ~3/4 of the screen), up to 2. */
const faceScale = () => { const dev = Math.min(innerHeight * 0.76, innerWidth * 0.9 * CH / CW) * Math.min(2, devicePixelRatio || 1); return Math.min(2, Math.max(1, Math.ceil(dev * 1.2 / CARD_H * 4) / 4)); };
function cardMesh(card, entry, stats) {
  const g = new THREE.Group(), r = card.rarity, foil = (entry?.foil ? 0.4 : 0) + [0, 0.04, 0.14, 0.32, 0.5, 0.65][r];
  const front = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH, 16, 1), foilMaterial(new THREE.CanvasTexture(renderCard(card, entry, faceScale(), stats)), Math.min(1.2, foil), r === 5 ? 1 : 0));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH, 16, 1), foilMaterial(new THREE.CanvasTexture(renderBack(1)), 0.25));
  back.rotation.y = Math.PI; front.position.z = 0.004; back.position.z = -0.004;
  g.add(front, back);
  g.userData = { card, entry, rimT: 0, rim: r >= 2 ? rimLight(RARITIES[r].color) : null };
  if (g.userData.rim) g.add(g.userData.rim);
  return g;
}
function burst(pos, color, n = 80, speed = 3, behind = false) {   // behind: sparks only fly back and out (past a card's edges, never across its face)
  const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) { p.set([pos.x, pos.y, pos.z], i * 3); const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2, s = speed * (0.3 + Math.random()), vz = Math.sin(a) * Math.cos(b) * s * 0.4; v.push([Math.cos(a) * Math.cos(b) * s, Math.sin(b) * s, behind ? -Math.abs(vz) : vz]); }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.09, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  R.scene.add(m);
  R.bursts.push({ obj: m, t: 0, life: 1.4, update: (t) => { const a = geo.attributes.position.array; for (let i = 0; i < n; i++) { a[i * 3] += v[i][0] * 0.016; a[i * 3 + 1] += (v[i][1] - t * 2) * 0.016; a[i * 3 + 2] += v[i][2] * 0.016; } geo.attributes.position.needsUpdate = true; m.material.opacity = 1 - t / 1.4; } });
}
/** Soft god rays behind a revealed card (radial, at most ~35% light), following it while it shows and fading as it goes. */
function godRays(m, color, a0, hold) {
  const mat = new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(color) }, a: { value: 0 }, t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VS_UV,
    fragmentShader: `uniform vec3 col; uniform float a, t; varying vec2 vUv;
      void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0, an = atan(p.y, p.x);
        float rays = pow(0.5 + 0.5 * sin(an * 11.0 + t * 0.4), 4.0) * 0.7 + pow(0.5 + 0.5 * sin(an * 7.0 - t * 0.25 + 1.7), 6.0) * 0.6;
        float g = (rays * smoothstep(1.0, 0.2, r) + exp(-r * 4.0) * 0.5) * smoothstep(0.0, 0.1, r);
        gl_FragColor = vec4(col * g * a, 1.0); }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), mat), life = hold + 0.7;
  o.raycast = () => {}; R.scene.add(o);
  R.bursts.push({ obj: o, t: 0, life, update: (t) => { o.position.set(m.position.x, m.position.y, m.position.z - 1); mat.uniforms.t.value = t; mat.uniforms.a.value = a0 * Math.min(1, t / 0.25) * (1 - sstep(hold, life, t)); } });
}
/** A rim of light round a card (a child behind its faces: only the halo past its edge shows, whichever way it faces). */
function rimLight(color) {
  const W = CW + 0.8, H = CH + 0.8, rad = 0.045 * CH, f = (v) => v.toFixed(4);
  const mat = new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(color) }, a: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VS_UV,
    fragmentShader: `uniform vec3 col; uniform float a; varying vec2 vUv;
      void main(){ vec2 p = (vUv - 0.5) * vec2(${f(W)}, ${f(H)}), q = abs(p) - vec2(${f(CW / 2 - rad)}, ${f(CH / 2 - rad)});
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${f(rad)};
        float g = d > 0.0 ? exp(-d * 10.0) * 0.55 + exp(-d * 45.0) * 0.9 : 0.0;
        gl_FragColor = vec4(col * g * a, 1.0); }` });
  mat.side = THREE.DoubleSide;   // face down too: a big pull's back gathers light before it turns
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
  m.position.z = -0.012; m.visible = false; m.raycast = () => {};
  return m;
}
/** The sticker on a revealed card's art: NEW, or DUPE and what the copy became (Essence for heroes and trophies). */
function badgeMesh(r) {
  const dup = r.dup, W = dup ? 380 : 360, H = dup ? 200 : 136, c = makeCanvas(W, H), x = c.getContext('2d');
  const sub = dup ? '' : r.foil ? '✦ FOIL ✦' : '';
  x.beginPath(); x.moveTo(32, 10); x.arcTo(W - 10, 10, W - 10, H - 10, 24); x.arcTo(W - 10, H - 10, 10, H - 10, 24); x.arcTo(10, H - 10, 10, 10, 24); x.arcTo(10, 10, W - 10, 10, 24); x.closePath();
  const g = x.createLinearGradient(0, 10, 0, H - 10);
  for (const [k, cc] of (dup ? [[0, '#c8d4ec'], [0.45, '#56668c'], [1, '#1c2440']] : [[0, '#fff4b0'], [0.5, '#ffc23a'], [1, '#b8641a']])) g.addColorStop(k, cc);
  x.save(); x.shadowColor = 'rgba(0,0,0,0.65)'; x.shadowBlur = 10; x.shadowOffsetY = 3; x.fillStyle = g; x.fill(); x.restore();
  x.lineWidth = 6; x.strokeStyle = '#120a04'; x.stroke();
  x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); x.moveTo(36, 18); x.lineTo(W - 36, 18); x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  if (dup) { // what the copy became, big and in gold: it is the news
    x.font = '900 36px Cinzel, serif'; x.lineWidth = 6; x.strokeStyle = '#0c1020'; x.strokeText('DUPE', W / 2, 40); x.fillStyle = '#eef2ff'; x.fillText('DUPE', W / 2, 40);
    const gold = x.createLinearGradient(0, 66, 0, 182);
    for (const [k, cc] of [[0, '#fff8c8'], [0.4, '#ffd54a'], [0.75, '#f0a020'], [1, '#c06a10']]) gold.addColorStop(k, cc);
    for (const [t, f, y] of [[r.gain ? `+${r.gain}` : '+1', '900 72px Cinzel, serif', 100], [r.gain ? '✧ ESSENCE' : 'COPY', '700 40px Cinzel, serif', 158]]) {
      x.font = f; x.lineWidth = 9; x.strokeStyle = '#1a0c02'; x.strokeText(t, W / 2, y); x.fillStyle = gold; x.fillText(t, W / 2, y);
    }
  } else {
    x.font = `900 ${sub ? 48 : 64}px Cinzel, serif`; x.lineWidth = 6; x.strokeStyle = 'rgba(255,250,220,0.7)'; x.strokeText('NEW!', W / 2, sub ? 48 : 70); x.fillStyle = '#2a1404'; x.fillText('NEW!', W / 2, sub ? 48 : 70);
    if (sub) { x.font = '800 32px "Alegreya Sans", sans-serif'; x.lineWidth = 4; x.strokeStyle = 'rgba(255,240,200,0.6)'; x.strokeText(sub, W / 2, 98); x.fillStyle = '#3a1c06'; x.fillText(sub, W / 2, 98); }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const pw = dup ? 0.92 : 0.86, m = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.position.set(dup ? -0.72 : -0.74, dup ? 1.06 : 1.12, 0.014); m.rotation.z = 0.09; m.raycast = () => {};   // top left of the art: long pieces lie head up and right
  return m;
}

// ---- The big pulls (Epic and up). Face down, the card gathers light: the rift dims, a rune circle wakes behind it,
// motes stream into it and it trembles, its glow climbing the rarities (an Epic's violet, then a Legendary's gold,
// then a Mythic's red). Then it bursts face up: a lens flare, shockwaves, crystal shards, a pillar of light, embers
// and the rarity's name slammed in above it. Everything is light behind or round the card, never over its face for
// longer than the flip's flash. A tap hurries it along.
// light: the burst's light (flare, rays, pillar); back: the rift behind while it shows (held at dim); frame / script:
// the circle's rings and its sigils; rings: the shockwaves' colours; shardCols: the shards' mix
const CEL = [null, null, null,
  { tease: 0.9, hold: 1.25, steps: ['#c070ff'], shards: 44, shake: 0.6, flash: 0.32, rays: 0.34, embers: 46, ember: ['#c070ff', '#e8c0ff', '#9a5aff'], circle: 0.42, pillar: 0,
    light: '#c070ff', back: '#c070ff', dim: 0, frame: '#c070ff', script: '#c070ff', rings: ['#c070ff', '#ffffff'], shardCols: ['#c070ff', '#c070ff', '#e0b0ff', '#ffffff'], rim: '#c070ff' },
  { tease: 1.25, hold: 1.6, steps: ['#c070ff', '#ff9a2a'], shards: 68, shake: 1.1, flash: 0.45, rays: 0.42, embers: 80, ember: ['#ffb040', '#ffe8a0', '#ff7a20'], circle: 0.52, pillar: 0.5,
    light: '#ffb040', back: '#ff9a2a', dim: 0, frame: '#ffb040', script: '#ff9a2a', rings: ['#ff9a2a', '#ffffff', '#ffd890'], shardCols: ['#ff9a2a', '#ffc040', '#ffe8a0', '#ffffff'], rim: '#ff9a2a' },
  // a Mythic is two-tone: deep crimson behind, gold carrying the light, red in the sigils and a share of the shards
  { tease: 1.6, hold: 2, steps: ['#c070ff', '#ff9a2a', '#ff3a4a'], shards: 96, shake: 1.6, flash: 0.48, rays: 0.46, embers: 110, ember: ['#ffc040', '#ff3a4a', '#fff0c0', '#ffb040'], circle: 0.62, pillar: 0.75,
    light: '#ffc040', back: '#7a0c1c', dim: 0.35, frame: '#ffc040', script: '#ff3a4a', rings: ['#ff3a4a', '#ffc040', '#fff0c0'],
    shardCols: ['#ffc040', '#ffc040', '#ffc040', '#ffd890', '#ffb040', '#ff3a4a', '#ff3a4a', '#ff3a4a', '#ff5a3a', '#ffffff'], rim: '#ffb040' },
];
// the called-out name's metal: [top, middle, bottom]
const TITLE = { 3: ['#fbefff', '#c070ff', '#5a1aa0'], 4: ['#fffbe0', '#ffc040', '#b04a0a'], 5: ['#fff4c8', '#ff6a3a', '#8a0a24'] };
let dotC = null, runeC = null;
/** A soft round dot (Points' sprite). A fresh texture each time: closing the overlay disposes them. */
function dotTex() {
  if (!dotC) { dotC = makeCanvas(64, 64); const x = dotC.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,255,255,0.8)'); g.addColorStop(0.5, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  return new THREE.CanvasTexture(dotC);
}
/** A summoning circle, white on clear (its material tints it), in two parts drawn in their own colours: the frame
 * (rings, the dial, the star's caps) and the script (a band of sigils, a star of two triangles, a square star). */
function runeCanvas() {
  if (runeC) return runeC;
  const S = 1024, mk = () => { const c = makeCanvas(S, S), x = c.getContext('2d'); x.translate(S / 2, S / 2); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = x.lineJoin = 'round'; x.shadowColor = '#fff'; x.shadowBlur = 8; return [c, x]; };
  const [fc, f] = mk(), [sc, x] = mk(), rn = new RNG(7);
  const ring = (g, r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
  ring(f, 496, 7); ring(f, 470, 2.5); ring(f, 404, 3.5); ring(f, 392, 1.5);
  const G = [[-10, -15], [0, -15], [10, -15], [-10, 0], [0, 0], [10, 0], [-10, 15], [0, 15], [10, 15]], pick = () => G[Math.floor(rn.range(0, 8.999))];
  for (let i = 0; i < 40; i++) { // a band of sigils, each a few strokes on a 3x3 grid
    x.save(); x.rotate(i / 40 * Math.PI * 2); x.translate(0, -437); x.lineWidth = 3.2;
    x.beginPath(); let p = pick(); x.moveTo(p[0], p[1]); for (let k = 0, n = 2 + Math.floor(rn.range(0, 2.99)); k < n; k++) { p = pick(); x.lineTo(p[0], p[1]); } x.stroke();
    if (rn.chance(0.45)) { p = pick(); x.beginPath(); x.arc(p[0], p[1], 3.5, 0, Math.PI * 2); x.fill(); }
    x.restore();
  }
  x.lineWidth = 3.5;
  for (const a0 of [-Math.PI / 2, Math.PI / 2]) { x.beginPath(); for (let k = 0; k <= 3; k++) { const a = a0 + k * Math.PI * 2 / 3; x.lineTo(Math.cos(a) * 388, Math.sin(a) * 388); } x.stroke(); }
  for (let k = 0; k < 6; k++) { // the star's points end in rings (the frame's), the lines cut short of them
    const a = -Math.PI / 2 + k * Math.PI / 3, px = Math.cos(a) * 388, py = Math.sin(a) * 388;
    x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(px, py, 22, 0, Math.PI * 2); x.fill(); x.globalCompositeOperation = 'source-over';
    f.lineWidth = 2.5; f.beginPath(); f.arc(px, py, 22, 0, Math.PI * 2); f.stroke(); f.beginPath(); f.arc(px, py, 6, 0, Math.PI * 2); f.fill();
  }
  ring(f, 224, 3); ring(f, 198, 1.5);
  for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2, r0 = k % 6 ? 204 : 178; f.lineWidth = k % 6 ? 1.6 : 3.2; f.beginPath(); f.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); f.lineTo(Math.cos(a) * 220, Math.sin(a) * 220); f.stroke(); }
  ring(f, 128, 2.5);
  x.lineWidth = 3; x.beginPath(); for (let k = 0; k <= 4; k++) { const a = k * Math.PI / 2; x.lineTo(Math.cos(a) * 126, Math.sin(a) * 126); } x.stroke();
  x.beginPath(); for (let k = 0; k <= 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; x.lineTo(Math.cos(a) * 126, Math.sin(a) * 126); } x.stroke();
  ring(f, 46, 3); f.beginPath(); f.arc(0, 0, 12, 0, Math.PI * 2); f.fill();
  return (runeC = { frame: fc, script: sc });
}
/** Something that lives in the scene until its update says it is done (R.bursts disposes it). */
const live = (obj, life, update) => { obj.raycast = () => {}; R.scene.add(obj); const b = { obj, t: 0, life, update }; R.bursts.push(b); return b; };
const addMat = (extra) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });
const glowShader = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VS_UV, fragmentShader: frag });
/** The rune circle behind a card: its frame and script (.col, .col2) turning together, a small frame turning the other
 * way inside; .a (its light) and .spin steer it, .dead = 0 fades it out. */
function runeCircle(c, col, col2 = col) {
  const ctl = { a: 0, cur: 0, spin: 0.3, ang: 0, col: new THREE.Color(col), col2: new THREE.Color(col2), dead: -1 }, C = runeCanvas();
  const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const layers = [[5.6, tex(C.frame), 1, 'col', 1], [5.6, tex(C.script), 1, 'col2', 1], [2.7, tex(C.frame), -1.7, 'col', 0.8]];
  layers.forEach(([size, map, k, which, al], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), addMat({ map, opacity: 0 }));
    live(m, 1e9, (t) => {
      const dt = t - (m.userData.t0 ?? t); m.userData.t0 = t;
      if (i === 0) { ctl.ang += ctl.spin * dt; ctl.cur += ((ctl.dead >= 0 ? 0 : ctl.a) - ctl.cur) * Math.min(1, dt * 6); }
      m.position.set(c.position.x, c.position.y, c.position.z - (size > 3 ? 0.7 : 0.62) + i * 0.002); m.rotation.z = ctl.ang * k; m.rotation.x = -0.12;
      m.material.color.copy(ctl[which]); m.material.opacity = Math.min(1.6, ctl.cur) * al;
      if (ctl.dead >= 0 && ctl.cur < 0.01) return true;
    });
  });
  return ctl;
}
/** Motes streaming in to the card while it gathers light; .col steers them, .end() stops the stream. */
function converge(c, col) {
  const N = 150, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), cols = new Float32Array(N * 3), M = [];
  for (let i = 0; i < N; i++) M.push({ a: Math.random() * Math.PI * 2, r: 2.4 + Math.random() * 3, w: 0.5 + Math.random() * 0.9, o: Math.random(), sp: (Math.random() < 0.5 ? 1 : -1) * (1.4 + Math.random() * 1.4), z: (Math.random() - 0.5) * 0.8 });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const ctl = { col: new THREE.Color(col), dead: -1 }, white = new THREE.Color('#ffffff'), tmp = new THREE.Color();
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.24, map: dotTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  live(pts, 1e9, (t) => {
    const fade = ctl.dead >= 0 ? Math.max(0, 1 - (t - ctl.dead) / 0.18) : Math.min(1, t / 0.3);
    for (let i = 0; i < N; i++) {
      const m = M[i], u = (t * m.w + m.o) % 1, r = m.r * Math.pow(1 - u, 1.7), a = m.a + u * m.sp, k = Math.sin(u * Math.PI) * fade * (0.9 + u * 1.2);
      pos[i * 3] = c.position.x + Math.cos(a) * r * 1.2; pos[i * 3 + 1] = c.position.y + Math.sin(a) * r; pos[i * 3 + 2] = c.position.z + 0.2 + m.z * (1 - u);
      tmp.copy(ctl.col).lerp(white, u * u * 0.6).multiplyScalar(k); cols.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    return fade <= 0 && ctl.dead >= 0;
  });
  ctl.end = () => { ctl.dead = R.t; };
  return ctl;
}
/** A shockwave: a ring of light racing out from p (radius R0 units) over dur, a softer wake inside it. */
function shockRing(p, col, { R0 = 5.5, dur = 0.75, w = 0.03, a = 1, delay = 0, tilt = 0 } = {}) {
  const mat = glowShader(`uniform vec3 col; uniform float k, a, w; varying vec2 vUv;
    void main(){ float d = length(vUv - 0.5) * 2.0, e = 1.0 - k; float g = exp(-pow((d - k) / w, 2.0)) * e + exp(-pow((d - k * 0.9) / (w * 4.0), 2.0)) * 0.3 * e * e;
      gl_FragColor = vec4(col * g * a * smoothstep(0.0, 0.08, k), 1.0); }`, { col: { value: new THREE.Color(col) }, k: { value: 0 }, a: { value: 0 }, w: { value: w } });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(R0 * 2, R0 * 2), mat); m.position.copy(p); m.rotation.x = tilt;
  live(m, dur + delay, (t) => { const u = Math.max(0, (t - delay) / dur); mat.uniforms.k.value = 1 - Math.pow(1 - Math.min(1, u), 3); mat.uniforms.a.value = t < delay ? 0 : a; });
}
/** Crystal shards flung out from behind the card, long while fast, glinting from white into their colour (col: one
 * colour or a mix to deal them from). */
function shards(p, col, n, speed = 1, hot = 0.4) {   // hot: how long they stay white-hot before taking their colours
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.5, 0, 0.055, 0, 0, 0, -0.5, 0, -0.055, 0, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.InstancedMesh(g, addMat({ color: '#ffffff', side: THREE.DoubleSide }), n), S = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), at = new THREE.Vector3(), zA = new THREE.Vector3(0, 0, 1);
  const mix = (Array.isArray(col) ? col : [col]).map((h) => new THREE.Color(h)), white = new THREE.Color('#ffffff'), cc = new THREE.Color();
  for (let i = 0; i < n; i++) { S.push({ a: Math.random() * Math.PI * 2, v: (4 + Math.random() * 8) * speed, L: 0.8 + Math.random() * 0.7, len: (0.25 + Math.random() * 0.5) * speed, z: -0.1 - Math.random() * 0.5, tw: Math.random() * 6, c: mix[i % mix.length] }); mesh.setColorAt(i, white); }
  mesh.frustumCulled = false;
  live(mesh, 1.6, (t) => {
    for (let i = 0; i < n; i++) {
      const s = S[i], k = Math.min(1, t / s.L), d = s.v * (1 - Math.exp(-2.8 * t)) / 2.8, fast = Math.exp(-2.8 * t);
      at.set(p.x + Math.cos(s.a) * d * 1.15, p.y + Math.sin(s.a) * d - t * t * 0.6, p.z + s.z);
      q.setFromAxisAngle(zA, s.a - Math.PI / 2); sc.set(1 - k * 0.5, s.len * (0.35 + 1.4 * fast) * (1 - k * 0.6), 1);
      mesh.setMatrixAt(i, m4.compose(at, q, sc));
      const gl = 0.55 + 0.45 * Math.sin(t * 16 + s.tw); cc.copy(white).lerp(s.c, Math.min(1, t / hot)).multiplyScalar((1 - k) * (1 - k) * gl * 1.4); mesh.setColorAt(i, cc);
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
  });
}
/** The flip's flash: a hot core and a wide anamorphic streak, gone in half a second. */
function lensFlare(p, col, peak = 1) {
  const mat = glowShader(`uniform vec3 col; uniform float a; varying vec2 vUv;
    void main(){ vec2 q = (vUv - 0.5) * 2.0; float r = length(q);
      float core = exp(-r * 7.0), halo = exp(-r * 2.4) * 0.3, st = exp(-abs(q.y) * 70.0) * exp(-abs(q.x) * 1.6), st2 = exp(-abs(q.x) * 80.0) * exp(-abs(q.y) * 3.2) * 0.3;
      vec3 c = mix(col, vec3(1.0), 0.6) * (core + st * 0.9) + col * (halo + st2);
      gl_FragColor = vec4(c * a, 1.0); }`, { col: { value: new THREE.Color(col) }, a: { value: 0 } });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), mat); m.position.set(p.x, p.y, p.z - 0.25);   // behind the card: its light comes round the edges as it turns, the face never blows out
  live(m, 0.55, (t) => { mat.uniforms.a.value = peak * (t < 0.05 ? t / 0.05 : Math.pow(1 - (t - 0.05) / 0.5, 2)); });
}
/** A pillar of light shooting up behind the card, settling to a slow glow while it shows. */
function pillar(c, col, a0, hold) {
  const geo = new THREE.PlaneGeometry(3.2, 15); geo.translate(0, 7.5, 0);
  const mat = glowShader(`uniform vec3 col; uniform float a, t; varying vec2 vUv;
    void main(){ float x = (vUv.x - 0.5) * 2.0, y = vUv.y;
      float core = exp(-x * x * 90.0), body = exp(-x * x * 8.0), st = 0.55 + 0.45 * sin(y * 46.0 - t * 15.0 + sin(x * 11.0) * 2.0);
      float v = smoothstep(0.0, 0.1, y) * (1.0 - smoothstep(0.45, 1.0, y));
      gl_FragColor = vec4((mix(col, vec3(1.0), 0.75) * core + col * body * 0.45 * st) * v * a, 1.0); }`, { col: { value: new THREE.Color(col) }, a: { value: 0 }, t: { value: 0 } });
  const m = new THREE.Mesh(geo, mat), life = hold + 0.6;
  live(m, life, (t) => {
    m.position.set(c.position.x, c.position.y - 2.4, c.position.z - 0.9); m.scale.y = 0.1 + 0.9 * (1 - Math.pow(1 - Math.min(1, t / 0.28), 3));
    mat.uniforms.t.value = t; mat.uniforms.a.value = a0 * (t < 0.3 ? 1.6 : 0.6 + 1 * Math.exp(-(t - 0.3) * 3)) * (1 - sstep(hold, life, t));
  });
}
/** Embers rising round the card while it shows, in the rarity's colours. */
function embers(c, cols, n, hold) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), cl = new Float32Array(n * 3), E = [], tmp = new THREE.Color(), C = cols.map((h) => new THREE.Color(h)), life = hold + 0.8;
  for (let i = 0; i < n; i++) E.push({ x: (Math.random() - 0.5) * 9, w: 0.35 + Math.random() * 0.5, o: Math.random(), z: -0.3 - Math.random() * 1.6, sw: Math.random() * 6, c: C[i % C.length], f: 0.6 + Math.random() * 0.4 });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.13, map: dotTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  live(pts, life, (t) => {
    const g = Math.min(1, t / 0.25) * (1 - sstep(hold, life, t));
    for (let i = 0; i < n; i++) {
      const e = E[i], u = (t * e.w + e.o) % 1;
      pos[i * 3] = c.position.x + e.x + Math.sin(t * 1.6 + e.sw) * 0.25; pos[i * 3 + 1] = c.position.y - 2.8 + u * 6.4; pos[i * 3 + 2] = c.position.z + e.z;
      tmp.copy(e.c).multiplyScalar(Math.sin(u * Math.PI) * g * e.f * (0.7 + 0.3 * Math.sin(t * 9 + e.sw))); cl.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  });
}

/** The booster's wrapper art: foil colour, the pack's name, a hero from its class and the logo. */
async function packTexture(pack) {
  const c = makeCanvas(600, 920), x = c.getContext('2d'), col = pack.color;
  const g = x.createLinearGradient(0, 0, 600, 920); g.addColorStop(0, shade(col, 0.2)); g.addColorStop(0.5, shade(col, -0.45)); g.addColorStop(1, shade(col, -0.75));
  x.fillStyle = g; x.fillRect(0, 0, 600, 920);
  for (let i = 0; i < 40; i++) { x.strokeStyle = rgba('#ffffff', 0.04 + Math.random() * 0.05); x.lineWidth = 2 + Math.random() * 8; x.beginPath(); x.moveTo(Math.random() * 600, 0); x.lineTo(Math.random() * 600, 920); x.stroke(); }
  // the printed band on the tear strip, between the crimp and the perforation: it goes with the strip
  x.save(); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 15px Cinzel, serif'; x.fillStyle = rgba('#ffffff', 0.6); x.shadowColor = col; x.shadowBlur = 8;
  x.fillText('✦  RIFT CARDS  ·  VELSCOUR DEFENSE  ·  RIFT CARDS  ✦', 300, 59); x.restore();
  const cls = pack.art, hero = HEROES.find((h) => h.cls === cls && h.core);
  try { // a three-quarter figure in the painted armor alone (no held overlays), cropped by the name and the crimp
    const look = { ...heroBaseLook(hero), weapon: -1, offhand: -1 };
    await loadHeroHD(look); const img = heroCanvas(look, HDK);
    if (img) { // the HD sheets keep a faint box of near-zero alpha round each pose: drop it, or the foil lights it up as a rectangle
      const cl = makeCanvas(img.width, img.height), cx = cl.getContext('2d'); cx.drawImage(img, 0, 0);
      const id = cx.getImageData(0, 0, cl.width, cl.height), d = id.data; for (let i = 3; i < d.length; i += 4) if (d[i] < 40) d[i] = 0; cx.putImageData(id, 0, 0);
      const k = 1.47 * 620 / (img.feet - img.headTop * 0.7), top = img.headTop - img.height * 0.045;
      x.globalAlpha = 0.97; x.drawImage(cl, 300 - img.width * k / 2, 176 - top * k, img.width * k, img.height * k); x.globalAlpha = 1;
    }
  } catch { /* art optional */ }
  // crimped ends (over the figure's feet)
  x.fillStyle = shade(col, -0.6); for (const y of [0, 880]) { x.fillRect(0, y, 600, 40); x.fillStyle = rgba('#000000', 0.35); for (let i = 0; i < 600; i += 12) x.fillRect(i, y, 6, 40); x.fillStyle = shade(col, -0.6); }
  const v = x.createLinearGradient(0, 520, 0, 900); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.85)'); x.fillStyle = v; x.fillRect(0, 520, 600, 380);
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.shadowColor = col; x.shadowBlur = 20;
  x.font = '900 34px Cinzel, serif'; x.fillText('VELSCOUR DEFENSE', 300, 138);
  x.font = '900 54px Cinzel, serif'; x.fillText(pack.name.toUpperCase(), 300, 760);
  x.shadowBlur = 0; x.font = '600 26px "Alegreya Sans", sans-serif'; x.fillStyle = '#e8e0f0'; x.fillText(pack.sub, 300, 806);
  x.font = '800 24px "Alegreya Sans", sans-serif'; x.fillText(pack.kind === 'hero' ? '1 RIFT CARD' : `${pack.count} RIFT CARDS`, 300, 846);
  return c;
}
/** A 2D picture of a pack for the Altar's menu. */
export async function packPreview(pack, w = 150, h = 220) {
  const c = await packTexture(pack), out = makeCanvas(w * 2, h * 2), x = out.getContext('2d');
  x.drawImage(c, 0, 0, out.width, out.height);
  const sh = x.createLinearGradient(0, 0, out.width, out.height); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.45, 'rgba(255,255,255,0.18)'); sh.addColorStop(0.55, 'rgba(255,255,255,0)');
  x.fillStyle = sh; x.fillRect(0, 0, out.width, out.height);
  out.style.width = w + 'px'; out.style.height = h + 'px';
  return out;
}

function ui(html) { const d = document.createElement('div'); d.innerHTML = html; R.host.appendChild(d); return d; }

// The booster: PW x PH units, the tear strip along the top (SH tall) seamed to the body at YS; jag() is the torn edge both share
const PW = 3.1, PH = 4.75, SH = PH * 0.09, YS = PH / 2 - SH, YC = PH / 2 - SH / 2, TEAR_SPEED = 7;
const jag = (x) => { const u = x * 10 + 50, f = u - Math.floor(u), h = Math.abs(Math.sin(Math.floor(u) * 12.9898) * 43758.5453) % 1; return (Math.abs(f - 0.5) - 0.25) * 0.06 * (0.4 + h); };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } };
/** A damped spring on one number: the cards move by these, so they overshoot and settle like stiff card stock. */
class Spring {
  constructor(v = 0) { this.v = this.t = v; this.u = 0; }
  step(dt, k, c) { const h = dt / 2; for (let i = 0; i < 2; i++) { this.u += (k * (this.t - this.v) - c * this.u) * h; this.v += this.u * h; } return this.v; }
}
const springs = (m) => { const s = { K: 60, C: 11 }; for (const k of ['x', 'y', 'z']) s[k] = new Spring(m.position[k]); s.s = new Spring(m.scale.x); for (const k of ['x', 'y', 'z']) s['r' + k] = new Spring(m.rotation[k]); return s; };
const drop = (o) => { o.parent?.remove(o); o.traverse((c) => { c.geometry?.dispose?.(); c.material?.uniforms?.map?.value?.dispose?.(); c.material?.map?.dispose?.(); c.material?.dispose?.(); }); };

/** The back of the wrapper: darker foil, the blurb and a barcode. */
function packBackTexture(pack) {
  const c = makeCanvas(300, 460), x = c.getContext('2d'), col = pack.color;
  const g = x.createLinearGradient(0, 0, 300, 460); g.addColorStop(0, shade(col, -0.35)); g.addColorStop(1, shade(col, -0.82)); x.fillStyle = g; x.fillRect(0, 0, 300, 460);
  for (const y of [0, 440]) { x.fillStyle = shade(col, -0.65); x.fillRect(0, y, 300, 20); x.fillStyle = rgba('#000000', 0.3); for (let i = 0; i < 300; i += 6) x.fillRect(i, y, 3, 20); }
  x.textAlign = 'center'; x.fillStyle = rgba('#ffffff', 0.85); x.font = '900 20px Cinzel, serif'; x.fillText('VELSCOUR DEFENSE', 150, 70);
  x.font = '600 13px "Alegreya Sans", sans-serif'; x.fillStyle = rgba('#e8e0f0', 0.7);
  ['Rift cards from the depths', 'below the Bastion.', '', 'Tear along the top seam.'].forEach((t, i) => x.fillText(t, 150, 120 + i * 18));
  x.fillStyle = '#f2f2f2'; x.fillRect(90, 360, 120, 50); x.fillStyle = '#111';
  for (let px = 96; px < 204;) { const w = 1 + (Math.random() * 3 | 0); x.fillRect(px, 364, w, 36); px += w + 1 + (Math.random() * 2 | 0); }
  return c;
}
/** Foil shreds thrown off the tear: little two-tone flakes that tumble, flutter and glint as they turn. */
function shredder(color) {
  const N = 260, V3 = THREE.Vector3, mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.05), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), N);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false;
  const S = Array.from({ length: N }, () => ({ life: 0, p: new V3(), v: new V3(), r: new THREE.Euler(), w: new V3(), s: 1 }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), base = new THREE.Color(color), silver = new THREE.Color('#dfe6f0'), c = new THREE.Color();
  for (let i = 0; i < N; i++) { mesh.setMatrixAt(i, m4.makeScale(0, 0, 0)); mesh.setColorAt(i, base); }
  R.scene.add(mesh);
  let head = 0, live = 0;
  return {
    spawn(at, n, dir) {
      for (let k = 0; k < n; k++) {
        const s = S[head]; head = (head + 1) % N; live = 3;
        s.life = 1.4 + Math.random(); s.p.set(at.x + (Math.random() - 0.5) * 0.06, at.y + (Math.random() - 0.5) * 0.04, at.z + 0.02);
        s.v.set(dir * (0.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.8, 0.8 + Math.random() * 2.4, 0.4 + Math.random() * 1.8);
        s.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); s.w.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26, (Math.random() - 0.5) * 16); s.s = 0.35 + Math.random() * 0.9;
      }
    },
    step(dt) {
      if (live <= 0) return; live -= dt;
      for (let i = 0; i < N; i++) {
        const s = S[i]; if (s.life <= 0) continue;
        s.life -= dt; s.v.y -= 5.5 * dt; s.v.multiplyScalar(Math.exp(-2.4 * dt)); s.v.x += Math.sin(s.life * 11 + i) * 1.4 * dt;
        s.p.addScaledVector(s.v, dt); s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
        q.setFromEuler(s.r); m4.compose(s.p, q, sc.setScalar(s.life <= 0 ? 0 : s.s * Math.min(1, s.life * 3))); mesh.setMatrixAt(i, m4);
        const glint = Math.abs(Math.cos(s.r.x) * Math.cos(s.r.y)); c.copy(i % 3 ? base : silver).lerp(silver, glint * glint * 0.85); mesh.setColorAt(i, c);
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    },
  };
}

/**
 * Open a pack in 3D. results: [{ card, foil, dup, entry, gain }] from gacha.openPack (revealed worst to best). Resolves when the Commander is done;
 * opts.again: a function to open another (returns a promise) shown as a button.
 * The tear is physical: drag along the top seam and the strip peels off behind the pointer, curling over (silver
 * inside), the rip running only as fast as the pull; it flies off when it comes free and the stack slides out as the
 * pack drops away. A tap anywhere tears it for you.
 */
export async function openPack3D(pack, results, opts = {}) {
  await ensureThree();
  await document.fonts?.ready;
  await Promise.all(results.map((r) => ensureCardArt(r.card, true, r.entry).catch(() => {})));
  results = results.map((r, i) => [r, i]).sort((a, b) => a[0].card.rarity - b[0].card.rarity || a[1] - b[1]).map((a) => a[0]);   // the best pull comes out last
  setup();
  const V3 = THREE.Vector3;
  R.riftMat.uniforms.tint.value.set(pack.color); R.riftMat.uniforms.fcol.value.set(pack.color);
  const hint = ui(`<div class="p3-hint">Drag along the top seam to tear it open</div><div class="p3-rar"><span></span></div><div class="p3-name"></div><div class="p3-swipe"></div><div class="p3-ui"><button class="btn ghost" data-k="skip">Reveal all ⏭</button></div>`);
  const hintEl = hint.querySelector('.p3-hint'), nameEl = hint.querySelector('.p3-name'), rarEl = hint.querySelector('.p3-rar'), swipe = hint.querySelector('.p3-swipe');
  // one face for the body and the strip, each mapped to the part of it it covers, so the art (and the foil's crinkle)
  // runs on across the tear; the perforation and notches above the seam, the torn edge's light below it
  const wrap = await packTexture(pack), VS = 1 - SH / PH, cut = wrap.height * SH / PH, face = makeCanvas(wrap.width, wrap.height), fx = face.getContext('2d'), FW = face.width;
  fx.drawImage(wrap, 0, 0);
  fx.setLineDash([12, 9]); fx.strokeStyle = rgba('#ffffff', 0.4); fx.lineWidth = 2; fx.beginPath(); fx.moveTo(0, cut - 7); fx.lineTo(FW, cut - 7); fx.stroke(); fx.setLineDash([]);
  fx.fillStyle = rgba('#000000', 0.55); for (const [a, b] of [[0, 16], [FW, FW - 16]]) { fx.beginPath(); fx.moveTo(a, cut - 18); fx.lineTo(b, cut - 7); fx.lineTo(a, cut - 1); fx.fill(); }
  fx.fillStyle = 'rgba(235,240,255,0.55)'; fx.fillRect(0, cut, FW, 3);
  const faceTex = new THREE.CanvasTexture(face), CRIMP = 40 / 920;
  const remapV = (geo, lo, hi) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, lo + uv.getY(i) * (hi - lo)); uv.needsUpdate = true; };
  const pillow = (x, y) => 0.04 * Math.sin(Math.PI * (x / PW + 0.5)) * Math.sin(Math.PI * (y / PH + 0.5));   // the sealed pack's soft bulge, strip and all
  const packG = new THREE.Group();
  // the body: a pillow of foil, front and back layers (one geometry, the back turned round), crimped at the bottom; its mouth puffs open once torn
  const bodyGeo = new THREE.PlaneGeometry(PW, PH - SH, 96, 40), bpos = bodyGeo.attributes.position, brest = Float32Array.from(bpos.array);
  remapV(bodyGeo, 0, VS);
  const shapeBody = (open) => {
    for (let i = 0; i < bpos.count; i++) {
      const x = brest[i * 3], y = brest[i * 3 + 1] - SH / 2, u = x / PW + 0.5, v = (y + PH / 2) / (PH - SH);
      bpos.setXYZ(i, x, y + (Math.abs(y - YS) < 1e-4 ? jag(x) : 0), 0.2 * Math.pow(Math.sin(Math.PI * u), 0.6) * sstep(0, 0.09, v) * (sstep(1, 0.8, v) + (1 - sstep(1, 0.8, v)) * open * 0.85) + pillow(x, y));
    }
    bpos.needsUpdate = true; bodyGeo.computeVertexNormals();
  };
  shapeBody(0);
  const front = new THREE.Mesh(bodyGeo, foilMaterial(faceTex, 0.55, 0, true, CRIMP));
  const bk = packBackTexture(pack), bk2 = makeCanvas(bk.width, Math.round(bk.height / VS));   // the back's design on the body alone (the strip's back is the silver inside)
  bk2.getContext('2d').drawImage(bk, 0, bk2.height - bk.height);
  const back = new THREE.Mesh(bodyGeo, foilMaterial(new THREE.CanvasTexture(bk2), 0.3, 0, true, 20 / bk2.height)); back.rotation.y = Math.PI;
  // the strip: its vertices are reshaped every frame while it tears; rest[] is where each sits on the sealed pack
  const SC = 96, SR = 3, stripGeo = new THREE.PlaneGeometry(PW, SH, SC, SR), spos = stripGeo.attributes.position, rest = new Float32Array(spos.count * 3), twSign = new Int8Array(SC + 1).fill(1);
  for (let i = 0; i < spos.count; i++) { const x = spos.getX(i), y = spos.getY(i) + YC; rest.set([x, i >= SR * (SC + 1) ? y + jag(x) : y, pillow(x, y)], i * 3); }
  spos.array.set(rest); spos.needsUpdate = true; stripGeo.computeVertexNormals();
  remapV(stripGeo, VS, 1);
  const strip = new THREE.Mesh(stripGeo, foilMaterial(faceTex, 0.55, 0, true, CRIMP));
  // light leaking from the opened seam in the colour of the best card inside: it grows past half way, flares when the strip goes
  const best = results.reduce((m, r) => Math.max(m, r.card.rarity), 0), GW = PW * 1.3, GH = 2.6, GY = -GH * 0.3;
  const glowMat = new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(RARITIES[best].color) }, amt: { value: 0 }, open: { value: 0 }, side: { value: 1 }, t: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VS_UV,
    fragmentShader: `uniform vec3 col; uniform float amt, open, side, t; varying vec2 vUv;
      void main(){ vec2 p = (vUv - 0.5) * vec2(${GW.toFixed(3)}, ${GH.toFixed(3)}); float yy = p.y - ${GY.toFixed(3)}, xm = p.x * side, xo = ${(-PW / 2).toFixed(3)} + open * ${PW.toFixed(3)};
        float span = smoothstep(${(-PW / 2 - 0.2).toFixed(3)}, ${(-PW / 2 + 0.15).toFixed(3)}, xm) * (1.0 - smoothstep(xo - 0.25, xo + 0.1, xm));
        float up = exp(-max(yy, 0.0) * 2.4) * smoothstep(-0.15, 0.0, yy), rays = clamp(0.62 + 0.22 * sin(xm * 9.0 + t * 1.3 + sin(xm * 3.7 - t) * 2.2) + 0.16 * sin(xm * 23.0 - t * 2.1 + yy * 3.0), 0.0, 1.0);
        float a = amt * span * (up * rays * 0.75 + exp(-abs(yy) * 26.0) * 0.85);
        gl_FragColor = vec4(col * a, 1.0); }` });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), glowMat); glow.position.set(0, YS - GY, 0.09); glow.renderOrder = 2;
  let glowT = 0;
  packG.add(front, back, strip, glow);
  // (on a short screen it fits between the hint, ~34 px, and the button bar, ~62 px, like the grid)
  const shortS = innerHeight <= 500, ps = Math.min(1, view(0).w * 0.8 / PW, view(0).h * (shortS ? (innerHeight - 110) / innerHeight : 0.68) / PH), top = shortS ? view(0).h * (62 - 34) / 2 / innerHeight : -0.3;
  packG.scale.setScalar(ps); packG.position.set(0, -6, 0);
  R.scene.add(packG);
  let rise = -6, wob = 1, state = 'pack', idleT = 0, busy = false, revealed = 0, pending = 0;
  tween(0.9, (k) => { rise = -6 + (6 + top) * k; packG.rotation.z = (1 - k) * 0.4; }, null, ease.back);
  // the cards ride inside the pack, face down between the layers, until the pack drops away from them
  const s0 = Math.min(1, view(0.6).w * 0.86 / CW, view(0.6).h * 0.7 / CH), sNear = Math.min(1, view(2.6).w * 0.9 / CW, view(2.6).h * 0.76 / CH);
  const cards = results.map((r, i) => {
    const m = cardMesh(r.card, r.entry, null); m.userData.r = r;
    m.position.set(0, -0.55, 0.03 - i * 0.012); m.scale.setScalar(0.95); m.rotation.y = Math.PI;
    packG.add(m); m.userData.sp = springs(m); return m;
  });
  const shreds = shredder(pack.color);
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const layout = () => { // where revealed cards end up: the grid that shows them biggest on this screen (a fan in one row)
    // (on a short screen the grid fits between the hint, ~34 px, and the button bar, ~62 px, centred in the space between)
    const n = cards.length, V = view(-0.5), H = innerHeight, aw = V.w * 0.94, ah = Math.min(V.h * 0.74, V.h * (H - 96) / H), cy = H > 500 ? -0.3 : V.h * (62 - 34) / 2 / H;
    let best = null;
    for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), s = Math.min(0.72, aw / cols / (CW * 1.06), ah / rows / (CH * 1.06)); if (!best || s > best.s + 1e-6) best = { cols, rows, s }; }
    const { cols, rows, s } = best, gx = CW * s * 1.06, gy = CH * s * 1.06;
    return cards.map((_, i) => { const c = i % cols, r = Math.floor(i / cols), inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
      return { x: (c - (inRow - 1) / 2) * gx, y: cy + ((rows - 1) / 2 - r) * gy, s, rz: rows === 1 ? (c - (cols - 1) / 2) * -0.04 : 0 }; });
  };

  // ---- the tear. Work in "mirrored" pack coordinates (x' = sg * x) so the free end is always at x' = -PW/2 and the rip runs to +x'.
  let sg = 1, xf = -PW / 2, grab = null, auto = null, flop = false, crack = 0;
  const P = new V3(-PW / 2, YC, 0.05), Pt = new V3(), H = new V3(), Pc = new V3(), C = new V3(), wp = new V3(), lastWp = new V3(), pvel = new V3();
  const shapeStrip = () => {
    const a = spos.array, Lf = xf + PW / 2; H.set(xf, YC, 0);
    const d = P.distanceTo(H); Pc.copy(P).sub(H).multiplyScalar(d > Lf ? Lf / Math.max(d, 1e-6) : 1).add(H);
    const reach = Pc.distanceTo(H), slack = Math.max(0, Lf - reach), m = reach * 0.5;
    C.set(xf - m * 0.35 - slack * 0.25, YC - slack * 0.35, m * 0.7 + slack * 0.4 + 0.04);   // leaves the seam peeling toward you, sags when slack
    for (let i = 0; i < spos.count; i++) {
      const x0 = rest[i * 3], y0 = rest[i * 3 + 1], xm = sg * x0;
      if (xm >= xf || Lf < 1e-4) { a[i * 3] = x0; a[i * 3 + 1] = y0; a[i * 3 + 2] = rest[i * 3 + 2]; continue; }
      const t = (xf - xm) / Lf, w0 = (1 - t) * (1 - t), w1 = 2 * (1 - t) * t, w2 = t * t;
      let tx = 2 * (1 - t) * (C.x - H.x) + 2 * t * (Pc.x - C.x), ty = 2 * (1 - t) * (C.y - H.y) + 2 * t * (Pc.y - C.y), tz = 2 * (1 - t) * (C.z - H.z) + 2 * t * (Pc.z - C.z);
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let ux = -tx * ty, uy = 1 - ty * ty, uz = -tz * ty; const ul = Math.hypot(ux, uy, uz);   // the strip's width stays square to its length (a ribbon twists, it cannot shear)
      if (ul < 0.2) { ux = 0; uy = 0; uz = 1; } else { ux /= ul; uy /= ul; uz /= ul; }
      const k = 0.85 * sstep(0.1, 0.85, t);
      if (k > 0) { // the loose end twists round to face you, so its print reads (thin foil twists as easily as it bends)
        let zx = -tz * tx, zy = -tz * ty, zz = 1 - tz * tz; const zl = Math.hypot(zx, zy, zz);
        if (zl > 0.15) {
          zx /= zl; zy /= zl; zz /= zl;
          const wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux, nx = -wx, ny = -wy, nz = -wz, col = i % (SC + 1);   // w = T x u; the face's normal is -w
          let ang = Math.atan2((ny * zz - nz * zy) * tx + (nz * zx - nx * zz) * ty + (nx * zy - ny * zx) * tz, nx * zx + ny * zy + nz * zz);
          if (Math.abs(ang) < 2.5) twSign[col] = ang >= 0 ? 1 : -1; else if (Math.sign(ang) !== twSign[col]) ang = twSign[col] * (2 * Math.PI - Math.abs(ang));   // near a half turn: keep turning the same way
          const ph = ang * k * sstep(0.15, 0.4, zl), c = Math.cos(ph), sn = Math.sin(ph);
          ux = ux * c + wx * sn; uy = uy * c + wy * sn; uz = uz * c + wz * sn;
        }
      }
      const v = y0 - YC;
      a[i * 3] = sg * (w0 * H.x + w1 * C.x + w2 * Pc.x + ux * v); a[i * 3 + 1] = w0 * H.y + w1 * C.y + w2 * Pc.y + uy * v; a[i * 3 + 2] = w0 * H.z + w1 * C.z + w2 * Pc.z + uz * v;
    }
    spos.needsUpdate = true; stripGeo.computeVertexNormals();
  };
  const begin = (side) => { sg = side; xf = -PW / 2; P.set(-PW / 2, YC, 0.05); packG.localToWorld(lastWp.set(sg * P.x, P.y, P.z)); state = 'tearing'; hintEl.textContent = ''; swipe.style.display = 'none'; foley('crinkle', 0.4, 0.15); };
  const startAuto = (fast = false) => {
    if (state === 'pack') begin(1);
    if (state !== 'tearing') return;
    grab = null; flop = false;
    auto = { t: 0, dur: fast ? 0.32 : 0.6, a: P.clone(), b: new V3(PW / 2 + 2.5, YC + 2.6, 1.2), fast };
  };
  const detachStrip = () => {
    shapeStrip();
    const a = spos.array, c = new V3();   // re-centre on its centroid so it tumbles about its middle, then let it go into the world
    for (let i = 0; i < spos.count; i++) { c.x += a[i * 3]; c.y += a[i * 3 + 1]; c.z += a[i * 3 + 2]; }
    c.divideScalar(spos.count);
    for (let i = 0; i < spos.count; i++) { a[i * 3] -= c.x; a[i * 3 + 1] -= c.y; a[i * 3 + 2] -= c.z; }
    spos.needsUpdate = true; stripGeo.computeBoundingSphere();
    strip.position.copy(c); R.scene.attach(strip);
    const v = pvel.clone(); if (v.length() > 8) v.setLength(8);
    v.y += 1.6; v.z += 1.2; v.x += sg * 0.8;
    strip.userData.fly = { v, w: new V3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3, sg * (2 + Math.random() * 3)), t: 0 };
    foley('tear', 0.8, 0.12); foley('crinkle', 0.6, 0.3); buzz(18);
    burst(packG.localToWorld(new V3(sg * PW / 2, YS, 0.1)), pack.color, 90, 3);
    R.riftMat.uniforms.flash.value = 0.5;
    glowMat.uniforms.open.value = 1; glowMat.uniforms.amt.value = 1.6 + best * 0.25; glowT = 0.9 + best * 0.12;
    grab = auto = null; state = 'open';
    tween(0.25, (k) => shapeBody(k));
    slideOut();
  };
  // the stack slides up out of the mouth, then the pack slips down off it and falls away
  const slideOut = async () => {
    await wait(pending ? 0.05 : 0.42);
    foley('whoosh', 0.5, 0.5);
    cards.forEach((m, i) => { const s = m.userData.sp; s.K = 40 - i * 0.7; s.C = 8; s.y.t = 1.25 + i * 0.01; s.y.u = 1.5; });
    await wait(pending ? 0.25 : 0.45);
    const n = cards.length;
    cards.forEach((m, i) => {
      const s = m.userData.sp, rl = [s.rx.v, s.ry.v, s.rz.v], uy = s.y.u * ps;
      R.scene.attach(m);
      m.rotation.set(rl[0] + packG.rotation.x, rl[1], rl[2] + packG.rotation.z);   // attach decomposes a half-turn into (pi, 0, pi): keep our own angles
      const t = springs(m); m.userData.sp = t; t.y.u = uy; t.K = 55 - i; t.C = 10.5;
      t.x.t = 0; t.y.t = -0.15; t.z.t = 0.6 - i * 0.012; t.s.t = s0; t.rx.t = 0; t.ry.t = Math.PI; t.rz.t = (i - (n - 1) / 2) * 0.012;
    });
    packG.userData.fall = { v: new V3(0, -1.2, 0), w: new V3(-0.9, 0, (Math.random() - 0.5) * 0.9) }; glowT = 0;
    foley('crinkle', 0.5, 0.25);
    await wait(pending ? 0.2 : 0.5);
    state = 'cards'; hintEl.textContent = 'Tap to reveal';
    if (pending > 0) { pending--; await reveal(revealed); }
  };

  const frame = (dt) => {
    idleT += dt;
    if (state === 'pack' || state === 'tearing') {
      wob += ((state === 'pack' ? 1 : 0) - wob) * Math.min(1, dt * 6);
      packG.rotation.y = Math.sin(idleT * 1.3) * 0.25 * wob; packG.rotation.x = Math.sin(idleT * 0.9) * 0.08 * wob;
      packG.position.y = rise + Math.sin(idleT * 2) * 0.08 * wob;
    }
    if (state === 'pack') { // the swipe hint runs along the seam
      const a = packG.localToWorld(wp.set(-PW / 2, YC, 0)).project(R.camera), ax = (a.x + 1) / 2 * innerWidth, ay = (1 - a.y) / 2 * innerHeight;
      const b = packG.localToWorld(wp.set(PW / 2, YC, 0)).project(R.camera), bx = (b.x + 1) / 2 * innerWidth;
      Object.assign(swipe.style, { left: ax + 'px', top: ay - 3 + 'px', width: Math.max(0, bx - ax) + 'px' });
    }
    if (state === 'tearing') {
      const Lf = xf + PW / 2;
      if (auto) { auto.t += dt; const k = ease.inOut(Math.min(1, auto.t / auto.dur)); Pt.lerpVectors(auto.a, auto.b, k); }
      else if (grab) { grab.t += dt; Pt.lerpVectors(grab.from, grab.p, Math.min(1, grab.t / 0.12)); Pt.z = 0.12 + 0.35 * Math.min(1, Lf / 1.2); }
      else if (flop) Pt.set(xf - Lf * 0.62, YC + 0.12 + Lf * 0.1, 0.35 + Lf * 0.3);   // let go: the loose end springs back and hangs, curled toward you
      P.lerp(Pt, Math.min(1, dt * (grab || auto ? 30 : 7)));
      H.set(xf, YC, 0);
      const d = P.distanceTo(H), gap = d - Lf;
      if (gap > 0 && (grab || auto)) {   // pulled taut: the rip runs, as fast as the pull opens it and no faster than foil tears
        const cosA = (P.x - xf) / Math.max(d, 1e-4), adv = Math.min(gap / Math.max(0.35, 1 + cosA), TEAR_SPEED * (auto?.fast ? 2 : 1) * dt);
        xf = Math.min(PW / 2, xf + adv); crack += adv;
        shreds.spawn(packG.localToWorld(wp.set(sg * xf, YS, 0.05)), Math.round(adv * 45 + Math.random() * 0.7), sg);
        if (crack > 0.14) { crack = 0; foley('tear', 0.55, 0.08); buzz(5); }
      }
      packG.rotation.z += (((grab || auto) ? sg * Math.min(1, Math.max(0, gap) * 3) * 0.05 : 0) - packG.rotation.z) * Math.min(1, dt * 10);   // the pack is tugged toward the pull
      packG.localToWorld(wp.set(sg * P.x, P.y, P.z));
      if (dt > 0) pvel.lerp(lastWp.sub(wp).multiplyScalar(-1 / dt), 0.35);
      lastWp.copy(wp);
      glowT = sstep(0.42, 0.95, (xf + PW / 2) / PW) * (0.75 + best * 0.08); glowMat.uniforms.open.value = (xf + PW / 2) / PW; glowMat.uniforms.side.value = sg;
      if (xf >= PW / 2 - 0.002) detachStrip(); else shapeStrip();
    }
    glowMat.uniforms.amt.value += (glowT - glowMat.uniforms.amt.value) * Math.min(1, dt * (glowT > glowMat.uniforms.amt.value ? 5 : 2.5)); glowMat.uniforms.t.value += dt;
    const f = strip.userData.fly;
    if (f) {
      f.t += dt; f.v.y -= 9 * dt; f.v.multiplyScalar(Math.exp(-1.1 * dt)); f.v.x += Math.sin(f.t * 8) * 3 * dt;
      strip.position.addScaledVector(f.v, dt); strip.rotation.x += f.w.x * dt; strip.rotation.y += f.w.y * dt; strip.rotation.z += f.w.z * dt;
      if (strip.position.y < -12) { strip.userData.fly = null; drop(strip); }
    }
    const pf = packG.userData.fall;
    if (pf) {
      pf.v.y -= 14 * dt; packG.position.addScaledVector(pf.v, dt); packG.rotation.x += pf.w.x * dt; packG.rotation.z += pf.w.z * dt;
      if (packG.position.y < -14) { packG.userData.fall = null; drop(packG); }
    }
    for (const m of cards) {
      const s = m.userData.sp; if (!s) continue;
      m.position.set(s.x.step(dt, s.K, s.C), s.y.step(dt, s.K, s.C), s.z.step(dt, s.K, s.C)); m.scale.setScalar(s.s.step(dt, s.K, s.C));
      m.rotation.set(s.rx.step(dt, s.K * 0.8, s.C * 0.8), s.ry.step(dt, s.K * 0.8, s.C * 0.8), s.rz.step(dt, s.K, s.C));
      const b = clamp(-s.ry.u * 0.012 + s.y.u * 0.004, -0.11, 0.11); m.children[0].material.uniforms.bend.value = b; m.children[1].material.uniforms.bend.value = -b;
      const rim = m.userData.rim; if (rim) { const u = rim.material.uniforms.a; u.value += (m.userData.rimT - u.value) * Math.min(1, dt * 4); rim.visible = u.value > 0.01; }
      const fT = m.userData.fadeT ?? 1, f0 = m.userData.fade ?? 1;
      if (f0 !== fT) { // stepping back for a big pull, or coming back
        const f = fT > f0 ? Math.min(fT, f0 + dt / 0.3) : Math.max(fT, f0 - dt / 0.2); m.userData.fade = f; m.visible = f > 0.01;
        m.children[0].material.uniforms.fade.value = f; m.children[1].material.uniforms.fade.value = f; if (m.userData.badge) m.userData.badge.material.opacity = f;
      }
      if (m.userData.badge) m.userData.badge.position.z = 0.014 + Math.max(0, b) * 1.45;   // stays on the face as it bows
    }
    shreds.step(dt);
  };
  R.onFrame = frame;

  let celeb = null;   // the big pull showing now ({ hurry }: a tap asks it to move along)
  const until = (ok, max) => new Promise((res) => { const tw = { t: 0, dur: max, fn: () => { if (ok()) tw.t = tw.dur; }, done: res }; R.tweens.push(tw); });
  const waitOr = (sec) => new Promise((res) => { const tw = { t: 0, dur: sec, fn: () => { if (celeb?.hurry) tw.t = tw.dur; }, done: res }; R.tweens.push(tw); });
  const reveal = async (i, fast = false) => {
    const c = cards[i], s = c.userData.sp, r = c.userData.r, col = RARITIES[r.card.rarity].color, L = layout()[i], rar = r.card.rarity;
    busy = !fast;
    if (!fast && rar >= 3) await bigReveal(c, r);
    else if (!fast) {
      sfx('door_open', 0.45); foley('snap', 0.7);
      s.K = 95; s.C = 12; s.x.t = 0; s.y.t = -0.1; s.z.t = 2.6; s.s.t = sNear; s.ry.t = 0; s.rz.t = 0; s.rx.t = 0; s.y.u += 4; s.z.u += 3;
      await wait(0.5);
      showBadge(c);
      // the light comes from behind: a rim round the card and soft rays, the card itself stays readable
      if (rar >= 2) { burst(new V3(c.position.x, c.position.y, c.position.z - 0.25), col, 40 + rar * 30, 2 + rar, true); godRays(c, col, 0.16, 0.55); c.userData.rimT = 1; }
      await wait(0.55);
    } else {
      foley('snap', 0.35);
      if (rar >= 2) sfx(rar >= 4 ? 'portcullis_gate' : 'door_open', rar >= 4 ? 0.6 : 0.35);
      showBadge(c);
      if (rar >= 3) { // even in a hurry the big pulls go off where they land
        const p = new V3(L.x, L.y, -0.5), C = CEL[rar];
        (rar >= 5 ? [C.light, C.script] : C.rings.slice(0, 2)).forEach((h, k) => shockRing(new V3(p.x, p.y, p.z - k * 0.1), h, { R0: 2.6 + rar * 0.4 + k * 0.6, dur: 0.55 + k * 0.1, w: k ? 0.022 : 0.04, delay: k * 0.07 }));
        shards(p, C.shardCols, 14 + (rar - 3) * 10, 0.45, 0.1); burst(p, C.light, 30 + rar * 10, 1.5 + rar * 0.4, true);
        R.riftMat.uniforms.flash.value = Math.max(R.riftMat.uniforms.flash.value, 0.12 + (rar - 3) * 0.08); if (rar >= 4) R.shake = 0.5; buzz(15);
      }
    }
    c.userData.rimT = [0, 0, 0.18, 0.32, 0.45, 0.6][r.card.rarity];
    s.K = fast ? 80 : 70; s.C = 12; s.x.t = L.x; s.y.t = L.y; s.z.t = -0.5 + i * 0.01; s.s.t = L.s; s.rx.t = 0; s.ry.t = 0; s.rz.t = L.rz;
    if (fast) s.y.u += 2.5;
    revealed = i + 1; busy = false;
    if (revealed >= cards.length) finish();
    else if (!fast && pending > 0) { pending--; reveal(revealed); }   // taps made while a card was showing
  };
  // the rest of the pack steps back while a big pull shows: back a unit, to 0.8, darkening out (each card's fade runs
  // to its fadeT in frame()); the function it returns brings them back
  const stepBack = (c) => {
    const saved = cards.filter((m) => m !== c && m.parent).map((m) => { const s = m.userData.sp; const k = [m, s.z.t, s.s.t, m.userData.rimT]; s.z.t -= 1; s.s.t *= 0.8; m.userData.rimT = 0; m.userData.fadeT = 0; return k; });
    return () => saved.forEach(([m, z, sc, rt]) => { const s = m.userData.sp; s.z.t = z; s.s.t = sc; m.userData.rimT = rt; m.userData.fadeT = 1; });
  };
  // an Epic, Legendary or Mythic: the tease, the burst, the call-out (see CEL)
  const bigReveal = async (c, r) => {
    const rar = r.card.rarity, C = CEL[rar], s = c.userData.sp, col = RARITIES[rar].color, rift = R.riftMat.uniforms, front = c.children[0].material.uniforms, back = c.children[1].material.uniforms;
    celeb = { hurry: false }; hintEl.style.opacity = 0;
    const bar = hint.querySelector('.p3-ui'); Object.assign(bar.style, { transition: 'opacity .3s', opacity: 0, pointerEvents: 'none' });   // a tap anywhere hurries it
    const returns = stepBack(c);
    // 1. face down, it comes close and gathers light
    // (a little lower and smaller than the others: its rarity and name are called out above it)
    s.K = 95; s.C = 12; s.x.t = 0; s.y.t = -0.36; s.z.t = 2.3; s.s.t = sNear * 0.86; s.ry.t = Math.PI; s.rz.t = 0; s.rx.t = 0; s.y.u += 4; s.z.u += 3;
    sfx('gate_open', 0.35); foley('snap', 0.55);
    const rim = c.userData.rim.material.uniforms, circ = runeCircle(c, C.steps[0]), motes = converge(c, C.steps[0]);
    rim.col.value.set(C.steps[0]); back.lcol.value.set(C.steps[0]);
    tween(0.45, (k) => { rift.dim.value = Math.max(rift.dim.value, k * 0.75); R.pts.material.opacity = 0.8 * (1 - k * 0.75); });
    let step = 0;
    const escalate = (h) => { // the glow climbs a rarity: a pulse, a ring, a tick in the hand
      rim.col.value.set(h); circ.col.set(h); circ.col2.set(h); motes.col.set(h); back.lcol.value.set(h); rift.tint.value.set(h); rift.fcol.value.set(h); rift.flash.value = 0.2;
      shockRing(new V3(c.position.x, c.position.y, c.position.z - 0.3), h, { R0: 3, dur: 0.45, w: 0.035, a: 0.8 }); sfx('spell_impact', 0.4); buzz(20);
    };
    const late = 0.3 / C.tease;   // the last 0.3 s: light leaks through its back and round its edge, the circle doubles, the rift sinks
    const tease = { t: 0, dur: C.tease, fn: (k) => {
      const e = k * k, L = sstep(1 - late, 1, k); s.rz.t = Math.sin(R.t * 43) * 0.04 * e; s.x.t = Math.sin(R.t * 31 + 1) * 0.045 * e; s.y.t = -0.36 + Math.sin(R.t * 37) * 0.025 * e;
      c.userData.rimT = (0.3 + 0.7 * k * (0.7 + 0.3 * Math.sin(R.t * 26))) * (1 + L * 0.9); circ.a = C.circle * (0.25 + 0.75 * k) * (1 + L); circ.spin = 0.25 + 2.4 * e;
      back.leak.value = L * (0.75 + 0.25 * Math.sin(R.t * 30)); rift.dim.value = Math.max(rift.dim.value, 0.75 + L * 0.25);
      const st = Math.min(C.steps.length - 1, Math.floor(k * C.steps.length));
      if (st > step && !celeb.hurry) { step = st; escalate(C.steps[st]); }
      if (celeb.hurry) tease.t = tease.dur;
    } };
    await new Promise((res) => { tease.done = res; R.tweens.push(tease); });
    celeb.hurry = false;   // a tap in the tease skips to the burst; one after it (and its first 0.6 s) ends the call-out
    // 2. it bursts face up
    motes.end(); back.leak.value = 0; rim.col.value.set(C.rim); c.userData.rimT = 1; circ.col.set(C.frame); circ.col2.set(C.script); circ.a = C.circle; circ.spin = 0.35;
    s.K = 170; s.C = 13; s.ry.t = 0; s.ry.u -= 9; s.x.t = 0; s.y.t = -0.36; s.z.t = 2.6; s.s.t = sNear * 0.93; s.s.u += 2.4; s.rz.t = 0;
    const p = new V3(0, -0.36, 2.6);
    rift.tint.value.set(C.back); rift.fcol.value.set(C.light); rift.flash.value = C.flash;
    const d0 = rift.dim.value; tween(0.6, (k) => { rift.dim.value = d0 + (C.dim - d0) * k; R.pts.material.opacity = 0.8 * (0.25 + 0.75 * k); });
    lensFlare(p, C.light, 0.85 + (rar - 3) * 0.1);
    C.rings.forEach((h, k) => shockRing(new V3(p.x, p.y, p.z - 0.4 - k * 0.2), h, { R0: 5.5 + k * 1.5, dur: 0.75 + k * 0.15, w: h === '#ffffff' ? 0.018 : 0.03, a: h === '#ffffff' ? 0.7 : 1, delay: k * 0.09 }));
    shards(new V3(p.x, p.y, p.z - 0.15), C.shardCols, C.shards);
    burst(new V3(p.x, p.y, p.z - 0.3), C.light, 70 + rar * 25, 3 + rar * 0.6, true);
    godRays(c, C.light, C.rays, C.hold);
    if (C.pillar) pillar(c, C.light, C.pillar, C.hold);
    embers(c, C.ember, C.embers, C.hold);
    tween(0.95, (k) => { front.sweep.value = k < 0.16 ? -1 : (k - 0.16) / 0.84; }, () => { front.sweep.value = -1; });   // a prismatic sweep across its face once it has turned
    R.shake = C.shake;
    if (rar >= 4) { sfx('portcullis_gate', 0.8); sfx('firebuff', 0.9); buzz(rar >= 5 ? [40, 30, 60, 30, 90] : [30, 40, 60]); } else { sfx('chest_open', 0.7); sfx('spell_impact', 0.55); buzz([25, 30, 35]); }
    if (rar >= 5) sfx('rock_wall', 0.5);
    // 3. its rarity, called out above it, and the card's name under that, once it has turned past edge-on
    await until(() => Math.abs(c.rotation.y) < Math.PI / 2, 0.3);
    const T = TITLE[rar]; rarEl.className = 'p3-rar r' + rar; rarEl.firstChild.textContent = RARITIES[rar].name;
    rarEl.style.setProperty('--hi', T[0]); rarEl.style.setProperty('--c', T[1]); rarEl.style.setProperty('--lo', T[2]);
    void rarEl.offsetWidth; rarEl.classList.add('on');
    nameEl.style.color = T[0]; nameEl.style.setProperty('--glow', C.rim); nameEl.classList.add('loud', 'under'); nameEl.textContent = `${r.card.name}${r.foil ? ' ✦ FOIL' : ''}${r.dup ? (r.gain ? ` · DUPE +${r.gain} ✧ Essence` : ' · DUPE: another copy') : ' · NEW'}`;
    await wait(0.2);
    nameEl.style.opacity = 1;   // the face, then the rarity, then the name
    showBadge(c);
    await wait(0.3);
    await waitOr(C.hold - 0.6);
    // the call-out goes; once it has nearly faded the others come back; the rift returns to the pack's own colour
    rarEl.classList.add('out'); nameEl.style.opacity = 0; circ.dead = 0; bar.style.opacity = ''; bar.style.pointerEvents = '';
    celeb.hurry = true; await wait(0.28);   // (a tap now queues the next card)
    returns();
    const t0 = rift.tint.value.clone(), f0 = rift.fcol.value.clone(), dim0 = rift.dim.value, pc = new THREE.Color(pack.color);
    tween(0.8, (k) => { if (celeb) return; rift.tint.value.lerpColors(t0, pc, k); rift.fcol.value.lerpColors(f0, pc, k); rift.dim.value = dim0 * (1 - k); });
    tween(0.42, () => {}, () => { if (!celeb) hintEl.style.opacity = ''; });   // the hint comes back once the call-out has gone
    celeb = null;
  };
  const showBadge = (c) => {
    if (c.userData.badge) return;
    const b = c.userData.badge = badgeMesh(c.userData.r); c.add(b); b.scale.setScalar(0.01);
    tween(0.35, (k) => b.scale.setScalar(Math.max(0.01, k)), null, ease.back);
  };
  const finish = () => {
    state = 'done'; hintEl.textContent = 'Drag a card to tilt it';
    const bar = hint.querySelector('.p3-ui');
    bar.innerHTML = '';
    if (opts.again) { const b = document.createElement('button'); b.className = 'btn blue'; b.textContent = opts.againLabel || 'Open another'; b.onclick = async () => { const res = await opts.again(); if (res) { closeOverlay(); resolveDone({ again: true }); } }; bar.appendChild(b); }
    const d = document.createElement('button'); d.className = 'btn green'; d.textContent = 'Done'; d.onclick = () => { closeOverlay(); resolveDone({}); }; bar.appendChild(d);
  };
  let resolveDone;
  const donePromise = new Promise((r) => { resolveDone = r; });
  hint.querySelector('[data-k=skip]').onclick = async () => {
    if (state === 'pack' || (state === 'tearing' && !auto)) startAuto(true);
    else if (auto) auto.fast = true;
    pending = 0; if (celeb) celeb.hurry = true;
    while (R && state !== 'cards' && state !== 'done') await wait(0.05);
    while (R && busy) await wait(0.05);
    while (R && state === 'cards' && revealed < cards.length) { await reveal(revealed, true); await wait(0.06); }
  };
  // pointer: grab the seam to tear by hand; a tap anywhere tears it for you, then reveals
  const plane = new THREE.Plane(), hitW = new V3();
  const pick = (e) => { mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, R.camera); return ray; };
  const packLocal = (e) => {
    pick(e); plane.setFromNormalAndCoplanarPoint(new V3(0, 0, 1).applyQuaternion(packG.quaternion), packG.position);
    return ray.ray.intersectPlane(plane, hitW) ? packG.worldToLocal(hitW.clone()) : null;
  };
  let downAt = null, hover = null;
  const onDown = async (e) => {
    if (e.target.closest('button')) return;
    if (state === 'pack' || (state === 'tearing' && !auto)) {
      const q = packLocal(e); if (!q) return;
      downAt = { x: e.clientX, y: e.clientY };
      if (q.y > YS - 0.9 && q.y < PH / 2 + 0.9 && Math.abs(q.x) < PW / 2 + 0.5) {
        if (state === 'pack') begin(q.x < 0 ? 1 : -1);
        grab = { t: 0, from: P.clone(), p: new V3(sg * q.x, q.y, 0) }; flop = false;
        try { R.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      } else startAuto();
      return;
    }
    if (state === 'tearing' || state === 'open') { pending++; if (auto) auto.fast = true; return; }
    if (state === 'cards') { if (busy) { if (celeb && !celeb.hurry) celeb.hurry = true; else pending++; return; } await reveal(revealed); }
  };
  const onMove = (e) => {
    if (grab) { const q = packLocal(e); if (q) grab.p.set(sg * q.x, q.y, 0); return; }
    if (state !== 'done') return;
    const hits = pick(e).intersectObjects(cards, true), g = hits[0]?.object.parent;
    if (hover && hover !== g) { hover.userData.sp.rx.t = 0; hover.userData.sp.ry.t = 0; }
    hover = g || null;
    if (g) { const p = hits[0].uv, s = g.userData.sp; s.K = 140; s.C = 16; s.ry.t = (p.x - 0.5) * 0.7; s.rx.t = -(p.y - 0.5) * 0.7; }
  };
  const onUp = (e) => {
    if (!grab) return;
    const moved = downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8;
    grab = null;
    if (!moved && xf < -PW / 2 + 0.4) startAuto();   // a tap on the seam
    else if (xf + PW / 2 > PW * 0.4) startAuto();    // most of the way: the rest gives
    else flop = true;
  };
  const el = R.renderer.domElement;
  el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', onUp);
  return donePromise;
}

/** Turn a single card in 3D: drag to rotate, it drifts back; the foil follows. */
export async function inspectCard(card, entry, stats) {
  await ensureThree();
  await document.fonts?.ready;
  await ensureCardArt(card, true, entry).catch(() => {});
  setup();
  R.riftMat.uniforms.tint.value.set(RARITIES[card.rarity].color); R.riftMat.uniforms.fcol.value.set(RARITIES[card.rarity].color);
  const m = cardMesh(card, entry, stats);
  const rim = m.userData.rim; if (rim) { rim.material.uniforms.a.value = [0, 0, 0.18, 0.32, 0.45, 0.6][card.rarity]; rim.visible = true; }
  m.scale.setScalar(Math.min(1.25, view(0).w * 0.88 / CW, view(0).h * 0.72 / CH)); R.scene.add(m);
  ui(`<div class="p3-hint">${card.name}</div><div class="p3-ui"><button class="btn ghost" data-k="flip">Flip</button><button class="btn green" data-k="close">Close</button></div>`);
  let rx = 0, ry = 0, tx = 0, ty = 0, drag = null, flip = 0;
  R.onFrame = (dt) => { if (!drag) { ty += (Math.sin(R.t * 0.7) * 0.35 + flip - ty) * dt * 2; tx += (Math.sin(R.t * 0.5) * 0.12 - tx) * dt * 2; } const dy = (ty - ry) * dt * 8; rx += (tx - rx) * dt * 8; ry += dy; m.rotation.set(rx, ry, 0); const b = clamp(-dy / Math.max(dt, 1e-3) * 0.012, -0.1, 0.1); m.children[0].material.uniforms.bend.value = b; m.children[1].material.uniforms.bend.value = -b; };
  const el = R.renderer.domElement;
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, ty, tx }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (!drag) return; ty = drag.ty + (e.clientX - drag.x) * 0.012; tx = drag.tx + (e.clientY - drag.y) * 0.008; });
  el.addEventListener('pointerup', () => { drag = null; flip = Math.round(ty / Math.PI) * Math.PI; });
  return new Promise((res) => {
    R.host.querySelector('[data-k=flip]').onclick = () => { flip += Math.PI; sfx('door_open', 0.4); };
    R.host.querySelector('[data-k=close]').onclick = () => { closeOverlay(); res(); };
  });
}
export { CARD_W, CARD_H };
