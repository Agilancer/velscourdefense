// The 3D pack opening (three.js): a foil booster before the Riftgate, torn open; the cards rise and flip one by one
// with holo foil that moves with the light and the angle (stronger by rarity), a rim of light and god rays for the rare ones.
// Also a viewer to turn any card in 3D. three.js loads only when one of these opens.
import { RARITIES } from '../data/kits.js';
import { ART } from '../core/assets.js';
import { makeCanvas, shade, rgba } from '../core/util.js';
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
uniform float twoSide; uniform float crinkle; uniform float crimp; uniform vec2 artV;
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
    vec2 g = floor(uv * vec2(180.0, 252.0)); float sp = step(0.93, hash(g)) * (0.5 + 0.5 * sin(time * 3.0 + hash(g + 3.1) * 40.0 + v.x * 20.0));
    float diag = 0.5 + 0.5 * sin((uv.x + uv.y) * 60.0 + v.x * 10.0);
    float art = step(artV.x, uv.y) * step(uv.y, artV.y) * step(0.08, uv.x) * step(uv.x, 0.92);
    float frame = 1.0 - step(0.075, uv.x) * step(uv.x, 0.925) * step(0.045, uv.y) * step(uv.y, 0.955);
    float mask = (twoSide > 0.0 ? 0.75 : 0.35 + 0.65 * max(art, frame)) * (1.0 - 0.92 * cz);   // a card's foil favours its art and frame; a wrapper shines all over
    float band = pow(0.5 + 0.5 * sin((uv.x * 0.8 - uv.y * 1.2 + v.x * 2.5 + v.y * 1.5) * 6.2832), 6.0);   // a sheen that sweeps as the card turns
    float s = foil * mask * (0.18 + 0.2 * diag + 0.45 * sp + 0.7 * band);
    col = col + rain * s * 0.42 * (1.1 - ndv * 0.5);
    col = mix(col, col * (rain * 0.5 + 0.7), foil * 0.1 * mask);
    if (galaxy > 0.0) { float st = step(0.985, hash(floor(uv * vec2(160.0, 224.0)) + floor(time * 2.0))); col += vec3(0.9, 0.85, 1.0) * st * galaxy * art; }
  }
  vec3 L = normalize(light - vP); vec3 h = normalize(L + v);
  float spec = pow(max(dot(n, h), 0.0), 90.0) * (0.15 + foil * 0.35 + (inside ? 0.6 : 0.0));
  col += spec * vec3(1.0, 0.97, 0.9);
  gl_FragColor = vec4(col, 1.0);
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
  const riftMat = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 }, flash: { value: 0 }, tint: { value: new THREE.Color('#3a6cff') } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float time; uniform float flash; uniform vec3 tint; varying vec2 vUv;
      void main(){ vec2 p = vUv - 0.5; p.x *= 1.8; float r = length(p), a = atan(p.y, p.x);
        float sw = sin(a * 5.0 + r * 18.0 - time * 1.4) * 0.5 + 0.5, sw2 = sin(a * 3.0 - r * 11.0 + time * 0.9) * 0.5 + 0.5;
        float core = exp(-r * 5.5);
        vec3 c = mix(vec3(0.005, 0.008, 0.02), tint * 0.55, sw * sw2 * exp(-r * 2.6)) + tint * core * 0.9 + vec3(0.7,0.8,1.0) * exp(-r * 22.0) * 0.6;
        c += tint * flash * exp(-r * 2.0);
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
    for (let i = R.bursts.length - 1; i >= 0; i--) { const b = R.bursts[i]; b.t += dt; b.update(b.t); if (b.t > b.life) { scene.remove(b.obj); b.obj.geometry?.dispose(); b.obj.material?.dispose(); R.bursts.splice(i, 1); } }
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
    corner: { value: wrapper ? 0 : 0.045 }, back: { value: 0 }, bend: { value: 0 }, twoSide: { value: wrapper ? 1 : 0 }, crinkle: { value: wrapper ? 0.05 : 0 }, crimp: { value: crimp },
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
  R.riftMat.uniforms.tint.value.set(pack.color);
  const hint = ui(`<div class="p3-hint">Drag along the top seam to tear it open</div><div class="p3-name"></div><div class="p3-swipe"></div><div class="p3-ui"><button class="btn ghost" data-k="skip">Reveal all ⏭</button></div>`);
  const hintEl = hint.querySelector('.p3-hint'), nameEl = hint.querySelector('.p3-name'), swipe = hint.querySelector('.p3-swipe');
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
  const ps = Math.min(1, view(0).w * 0.8 / PW, view(0).h * 0.68 / PH);
  packG.scale.setScalar(ps); packG.position.set(0, -6, 0);
  R.scene.add(packG);
  let rise = -6, wob = 1, state = 'pack', idleT = 0, busy = false, revealed = 0, pending = 0;
  tween(0.9, (k) => { rise = -6 + 5.7 * k; packG.rotation.z = (1 - k) * 0.4; }, null, ease.back);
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
    const n = cards.length, V = view(-0.5), aw = V.w * 0.94, ah = V.h * 0.74;
    let best = null;
    for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), s = Math.min(0.72, aw / cols / (CW * 1.06), ah / rows / (CH * 1.06)); if (!best || s > best.s + 1e-6) best = { cols, rows, s }; }
    const { cols, rows, s } = best, gx = CW * s * 1.06, gy = CH * s * 1.06;
    return cards.map((_, i) => { const c = i % cols, r = Math.floor(i / cols), inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
      return { x: (c - (inRow - 1) / 2) * gx, y: -0.3 + ((rows - 1) / 2 - r) * gy, s, rz: rows === 1 ? (c - (cols - 1) / 2) * -0.04 : 0 }; });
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
      if (m.userData.badge) m.userData.badge.position.z = 0.014 + Math.max(0, b) * 1.45;   // stays on the face as it bows
    }
    shreds.step(dt);
  };
  R.onFrame = frame;

  const reveal = async (i, fast = false) => {
    const c = cards[i], s = c.userData.sp, r = c.userData.r, col = RARITIES[r.card.rarity].color, L = layout()[i];
    busy = !fast;
    sfx(r.card.rarity >= 4 ? 'portcullis_gate' : 'door_open', r.card.rarity >= 4 ? 0.8 : 0.45); foley('snap', fast ? 0.35 : 0.7);
    if (!fast) {
      s.K = 95; s.C = 12; s.x.t = 0; s.y.t = -0.1; s.z.t = 2.6; s.s.t = sNear; s.ry.t = 0; s.rz.t = 0; s.rx.t = 0; s.y.u += 4; s.z.u += 3;
      await wait(0.5);
      const rar = r.card.rarity, hold = rar >= 4 ? 1.1 : 0.55;
      if (rar >= 3) { // the big pulls are called out above the card; the rest speak for themselves
        nameEl.style.color = col; nameEl.classList.add('loud'); nameEl.textContent = `${r.card.name}${r.foil ? ' ✦ FOIL' : ''}${r.dup ? (r.gain ? ` · DUPE +${r.gain} ✧ Essence` : ' · DUPE: another copy') : ' · NEW'}`; nameEl.style.opacity = 1;
      }
      showBadge(c);
      // the light comes from behind: a rim round the card and soft rays, the card itself stays readable
      if (rar >= 2) { burst(new V3(c.position.x, c.position.y, c.position.z - 0.25), col, 40 + rar * 30, 2 + rar, true); godRays(c, col, [0, 0, 0.16, 0.24, 0.3, 0.35][rar], hold); c.userData.rimT = 1; }
      if (rar >= 3) { R.riftMat.uniforms.flash.value = 0.12 + rar * 0.05; buzz(25); }
      if (rar >= 4) { R.shake = 1.2; sfx('firebuff', 0.9); buzz([30, 40, 60]); }
      await wait(hold);
      nameEl.style.opacity = 0;
    } else showBadge(c);
    c.userData.rimT = [0, 0, 0.18, 0.32, 0.45, 0.6][r.card.rarity];
    s.K = fast ? 80 : 70; s.C = 12; s.x.t = L.x; s.y.t = L.y; s.z.t = -0.5 + i * 0.01; s.s.t = L.s; s.rx.t = 0; s.ry.t = 0; s.rz.t = L.rz;
    if (fast) s.y.u += 2.5;
    revealed = i + 1; busy = false;
    if (revealed >= cards.length) finish();
    else if (!fast && pending > 0) { pending--; reveal(revealed); }   // taps made while a card was showing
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
    pending = 0;
    while (R && state !== 'cards' && state !== 'done') await wait(0.05);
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
    if (state === 'cards') { if (busy) { pending++; return; } await reveal(revealed); }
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
  R.riftMat.uniforms.tint.value.set(RARITIES[card.rarity].color);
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
