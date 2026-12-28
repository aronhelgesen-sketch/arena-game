{
// Arena-modus: to hærer på én slagmark. Figurer og effekter er de samme som i lane-prototypen.
const $ = id => document.getElementById(id);
const VIS = 1.5;
const COLORS = {
  Heavy: 0x8794a8, Medium: 0xb07f50, Light: 0xe6d7a3,
  Slashing: '#e4572e', Piercing: '#f2c14e', Spell: '#9b7bff', Physical: '#e4572e', Magic: '#4fc3ff',
  you: 0x3d8bfd, foe: 0xe0453a, charm: 0xb36bff
};
const CSSC = { Heavy: '#8794a8', Medium: '#b07f50', Light: '#e6d7a3', Slashing: '#e4572e', Piercing: '#f2c14e', Spell: '#9b7bff', Physical: '#e4572e', Magic: '#4fc3ff' };
const A = ARENA, D = A.depth, C = A.cell;
let W = A.width;

const G = { me: 0, online: false, ready: false, phase: 'start', round: 0, seed: 0, timer: 0, speed: 1, start: 'shieldbearer', armies: [], battle: null, sel: null, selPid: null, acc: 0, rng: null, last: null };

// ---------- Three.js-scene ----------
const view = $('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
view.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7d96a6);
scene.fog = new THREE.Fog(0x7d96a6, 95, 230);
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 260);
// Lys: himmel/bakke-lys, varm sol med myke skygger, og et kjølig motlys som tegner kantene på figurene
scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x4a3a28, 0.62));
const sun = new THREE.DirectionalLight(0xffd9a6, 1.62);
const rim = new THREE.DirectionalLight(0xc4d6f0, 0.5);
rim.position.set(14, 10, -20); scene.add(rim);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 4; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 34, bottom: -34, near: 1, far: 100 });
sun.target.position.set(W / 2, 0, D / 2);
scene.add(sun, sun.target);
// Motlys (Aron 26.12): solen står lavt bak motstanderens borg, øverst til venstre på skjermen, så skyggene faller mot deg. rim = et svakt lys fra kameraets side, så forsiden av figurene ikke blir mørk.
// Kameraet er snudd for lag 2, så lyset snus også. Det er bare utseende.
function placeSun(f) {
  sun.position.set(W / 2 - f * 25, 33, D / 2 - f * 25); sun.target.position.set(W / 2, 0, D / 2); rim.position.set(f * 12, 20, f * 30);
  const q = Math.hypot(W / 2 + 6, D / 2 + 8) * 0.95; Object.assign(sun.shadow.camera, { left: -q, right: q, top: q * 0.85, bottom: -q * 0.85, near: 1, far: 120 }); sun.shadow.camera.updateProjectionMatrix(); sun.target.updateMatrixWorld();
}
placeSun(1);

const ME = () => G.armies[G.me], SIDE = () => (G.armies[G.me] ? G.armies[G.me].side : 0);
const OPP = () => G.armies.find(a => a.side !== SIDE());
const mine = e => e.side === SIDE();          // ditt lag (deg og en eventuell lagkamerat)
const MATE = () => G.mode === '2v2' ? G.armies.findIndex((a, i) => i !== G.me && a.side === SIDE()) : -1;   // plassen til lagkameraten i 2 mot 2
const own = e => e.owner === G.me;             // bare dine egne figurer
const oppName = () => G.online ? 'Your friend' : 'The AI';
const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85 }, o));
// All stein (gulv, trinn, murer, borger, ruiner og løse steiner) får samme lille skift mot kaldere farge: litt mindre rødt, litt mer blått (Aron 27.12)
const COLD = [0.93, 1, 1.12], cold = hex => { const c = new THREE.Color(hex); c.r *= COLD[0]; c.g *= COLD[1]; c.b = Math.min(1, c.b * COLD[2]); return c.getHex(); };

// Myk rund lysflekk (brukes til glød, gnister og røyk)
const FLY = 1.8, AIRY = FLY + 0.3;   // flyhøyde, og midt på en flygende figur der skudd treffer (25 % lavere, Aron 27.12)
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const glowMat = (col, op = 1) => new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
// ---------- Steinteksturer (tegnet på canvas, ingen bildefiler trengs) ----------
function canvasTex(size, draw, rx, ry) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = 4; return t;
}
// Slitt stein uten fuger: brukes på trappetrinnene og steinhellene på banen
let wornTex_ = null;
const wornTex = () => wornTex_ || (wornTex_ = canvasTex(512, (x, n) => {
  const q = makeRng(31); x.fillStyle = '#cfccc4'; x.fillRect(0, 0, n, n);
  for (let k = 0; k < 170; k++) { const v = q() < 0.5; x.fillStyle = v ? 'rgba(70,64,56,0.10)' : 'rgba(255,250,238,0.12)'; const X = q() * n, Y = q() * n, a = 8 + q() * 46, b = 5 + q() * 22; for (const dx of [0, n, -n]) { x.beginPath(); x.ellipse(X + dx, Y, a, b, 0, 0, 7); x.fill(); } }
  for (let k = 0; k < 2600; k++) { x.fillStyle = q() < 0.6 ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.16)'; x.fillRect(q() * n, q() * n, 1 + q() * 2, 1 + q() * 2); }
  for (let k = 0; k < 9; k++) { let X = q() * n, Y = q() * n; x.strokeStyle = 'rgba(30,26,22,0.45)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X, Y); for (let m = 0; m < 6; m++) { X += (q() - 0.5) * 30; Y += 8 + q() * 16; x.lineTo(X, Y); } x.stroke(); }
}, 1, 1));
// Murstein: rader med hugget stein, mørke fuger, lyse kanter og striper der regnet har rent
function bricks(x, n, base) {
  const r = makeRng(base * 7), rows = 8, rh = n / rows, u = n / 256;
  x.fillStyle = '#2b2927'; x.fillRect(0, 0, n, n);
  for (let j = 0; j < rows; j++) {
    const cols = [0]; while (cols[cols.length - 1] < n - rh) cols.push(Math.min(n, cols[cols.length - 1] + rh * (1.3 + r() * 0.9))); cols[cols.length - 1] = n;
    const off = j % 2 ? rh * 0.7 : 0;
    for (let i = 0; i + 1 < cols.length; i++) {
      const w = cols[i + 1] - cols[i], v = base + (r() - 0.5) * 36, t = (r() - 0.5) * 14, sd = r();
      for (const dx of [0, -n]) {
        const q = makeRng(1 + Math.floor(sd * 1e6)), X = cols[i] + off + dx, Y = j * rh;
        x.fillStyle = `rgb(${v + t | 0},${v | 0},${v - 6 - t | 0})`; x.beginPath(); x.roundRect(X + 1.5 * u, Y + 1.5 * u, w - 3 * u, rh - 3 * u, 3 * u); x.fill();
        for (let m = 0; m < 6; m++) { x.fillStyle = q() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.07)'; x.fillRect(X + 3 * u + q() * (w - 12 * u), Y + 3 * u + q() * (rh - 10 * u), (3 + q() * 8) * u, (2 + q() * 4) * u); }
        x.fillStyle = 'rgba(255,255,255,0.20)'; x.fillRect(X + 3 * u, Y + 2 * u, w - 6 * u, 2 * u); x.fillStyle = 'rgba(0,0,0,0.30)'; x.fillRect(X + 3 * u, Y + rh - 4 * u, w - 6 * u, 2.4 * u);
      }
    }
  }
  for (let k = 0; k < 22; k++) { const a = r() * n, l = (20 + r() * 80) * u, g = x.createLinearGradient(0, 0, 0, l); g.addColorStop(0, 'rgba(20,22,16,0.28)'); g.addColorStop(1, 'rgba(20,22,16,0)'); x.save(); x.translate(a, r() * n); x.fillStyle = g; x.fillRect(0, 0, (2 + r() * 6) * u, l); x.restore(); }
}
// Takstein: overlappende rader. Bildet er grått, fargen kommer fra laget.
function shingles(x, n) {
  const r = makeRng(77), rows = 8, rh = n / rows, w = n / 8; x.fillStyle = '#4a4a4a'; x.fillRect(0, 0, n, n);
  for (let j = 0; j < rows; j++) for (let i = -1; i < 9; i++) { const v = 170 + r() * 80 | 0, X = i * w + (j % 2) * w / 2, Y = j * rh, g = x.createLinearGradient(0, Y, 0, Y + rh); g.addColorStop(0, `rgb(${v * 0.55 | 0},${v * 0.55 | 0},${v * 0.55 | 0})`); g.addColorStop(1, `rgb(${v},${v},${v})`); x.fillStyle = g; x.beginPath(); x.moveTo(X + 1, Y); x.lineTo(X + w - 1, Y); x.lineTo(X + w - 1, Y + rh * 0.7); x.quadraticCurveTo(X + w / 2, Y + rh * 1.15, X + 1, Y + rh * 0.7); x.closePath(); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 1.5; x.stroke(); }
}
// Ett steinmateriale per gråtone. Hvor tett steinene ligger, legges i geometrien (se stoneUV), så hele borgen kan slås sammen til få deler.
const STONE = {};
function stoneBase(base) { if (!STONE[base]) { const t = canvasTex(512, (x, n) => bricks(x, n, base), 1, 1); STONE[base] = new THREE.MeshStandardMaterial({ color: new THREE.Color(...COLD), map: t, bumpMap: t, bumpScale: 0.035, roughness: 0.95 }); } return STONE[base]; }
const stoneMat = (rx, ry, base = 128) => ({ stone: stoneBase(Math.round(base / 12) * 12), rx, ry });
function stoneMesh(geo, m) {
  if (!m.stone) return new THREE.Mesh(geo, m);
  const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * m.rx, u.getY(i) * m.ry); return new THREE.Mesh(geo, m.stone);
}

// Heller oppå muren: store, rolige steiner med fuger, sprekker og litt slitasje. Bildet dekker 4 m.
let slabStone = null;
function slabMat(len) {
  if (!slabStone) {
    const t = canvasTex(512, (x, n) => {
      const r = makeRng(77); x.fillStyle = '#4a4844'; x.fillRect(0, 0, n, n); let a = 0;
      for (const w of [0.3, 0.22, 0.27, 0.21]) {
        const cut = r() < 0.5 ? [[0, 1]] : [[0, 0.55], [0.55, 0.45]];
        for (const [v, h] of cut) {
          const X = a * n + 3, Y = v * n + 5, ww = w * n - 6, hh = h * n - 10, k = 176 + r() * 56 | 0, warm = r() * 10 | 0; x.fillStyle = `rgb(${k + warm},${k + 4},${k})`; x.fillRect(X, Y, ww, hh);
          for (let m = 0; m < 16; m++) { const q = r() < 0.5; x.fillStyle = q ? 'rgba(60,56,50,0.12)' : 'rgba(255,250,240,0.10)'; x.beginPath(); x.ellipse(X + r() * ww, Y + r() * hh, 6 + r() * 26, 10 + r() * 50, 0, 0, 7); x.fill(); }
          x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(X, Y, ww, 6); x.fillRect(X, Y, 2, hh); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(X, Y + hh - 8, ww, 8); x.fillRect(X + ww - 2, Y, 2, hh);
          if (r() < 0.55) { let px = X + r() * ww, py = Y; x.strokeStyle = 'rgba(25,22,20,0.7)'; x.lineWidth = 2; x.beginPath(); x.moveTo(px, py); for (let m = 0; m < 5; m++) { px += (r() - 0.5) * 24; py += hh / 5; x.lineTo(px, py); } x.stroke(); }
        }
        a += w;
      }
    }, 1, 1);
    slabStone = mat(cold(0x3a3733), { map: t, bumpMap: t, bumpScale: 0.02, roughness: 1 });
  }
  return { stone: slabStone, rx: len / 4, ry: 1 };
}
// Ting vaktene har lagt fra seg oppå muren, og mose. Spredt med god avstand, så muren fortsatt er rolig.
function wallTop(g, L, y, clear, rnd) {
  if (!window.ArenaModels) return;
  const { Rig, shapes: S, C: P } = window.ArenaModels, PI = Math.PI, R = new Rig(), wd = 0x4a3220, wd2 = 0x35241a, st = cold(0x5c5a55); let last = -1;
  for (const s of [-1, 1]) for (let x = clear + 1.6; x < L / 2 - 1.6; x += 2.6 + rnd() * 1.2) {
    let k; do k = Math.floor(rnd() * 6); while (k === last); last = k; const X = s * x;
    if (k === 0) { for (let i = 0; i < 3; i++) R.add(S.cyl(0.018, 0.018, 1.0, 6), 'matte', wd, X + i * 0.13, y + 0.42, 0.13, 0.5, 0, (i - 1) * 0.1).add(S.gem(0.045, 2), 'metal', P.steelD, X + i * 0.13 - (i - 1) * 0.05, y + 0.88, 0.39, 0.5); }
    else if (k === 1) { R.add(S.lathe([[0, -0.2], [0.13, -0.2], [0.165, 0], [0.13, 0.2], [0, 0.2]], 12), 'matte', wd, X, y + 0.2, 0.05); for (const h of [-0.12, 0.12]) R.add(S.cyl(0.157, 0.157, 0.03, 12), 'metal', P.iron, X, y + 0.2 + h, 0.05); R.add(S.box(0.3, 0.26, 0.3, 0.012), 'matte', wd2, X + 0.38, y + 0.13, 0.02, 0, 0.4).add(S.box(0.32, 0.04, 0.32, 0.01), 'matte', wd, X + 0.38, y + 0.24, 0.02, 0, 0.4); }
    else if (k === 2) for (const [a, h, b] of [[0, 0, 0], [0.2, 0, 0.04], [0.09, 0, -0.17], [0.1, 0.15, -0.03]]) R.add(S.rock(0.115, a * 50, 1), 'matte', st, X + a, y + 0.09 + h, b);
    else if (k === 3) { for (let i = 0; i < 3; i++) R.add(S.ring(0.17 - i * 0.012, 0.03, 6, 18), 'matte', 0x7a6a48, X, y + 0.03 + i * 0.05, -0.05, PI / 2); }
    else if (k === 4) for (const [a, c] of [[0, wd], [0.36, wd2]]) R.add(S.cyl(0.21, 0.21, 0.035, 18), 'matte', c, X + a, y + 0.19, 0.2, PI / 2 - 0.35).add(S.ring(0.2, 0.02, 5, 20), 'metal', P.iron, X + a, y + 0.19, 0.2, -0.35).add(S.ball(0.05, 8, 6), 'metal', P.steelD, X + a, y + 0.2, 0.17);
    else { R.add(S.ball(0.17, 9, 6), 'matte', 0x8a7a58, X, y + 0.09, 0, 0, 0.3, 0, 1.25, 0.65, 0.9).add(S.ball(0.16, 9, 6), 'matte', 0x7a6b4c, X + 0.34, y + 0.09, 0.05, 0, -0.4, 0, 1.2, 0.65, 0.9).add(S.ball(0.15, 9, 6), 'matte', 0x94845f, X + 0.17, y + 0.25, 0.02, 0, 0.1, 0, 1.25, 0.6, 0.9); }
  }
  // mose og småstein langs kantene
  for (let i = 0; i < L * 0.9; i++) { const x = (rnd() - 0.5) * (L - 1); if (Math.abs(x) < clear + 0.4) continue; const z = rnd() < 0.6 ? 0.22 : -0.46 + rnd() * 0.1; if (rnd() < 0.7) R.add(S.ball(0.1, 7, 4), 'matte', rnd() < 0.5 ? 0x3f5228 : 0x4c6030, x, y + 0.005, z, 0, rnd() * 3, 0, 1.2 + rnd() * 1.6, 0.22, 0.7 + rnd() * 0.5); else R.add(S.rock(0.04 + rnd() * 0.03, i, 0), 'matte', st, x, y + 0.02, z); }
  g.add(R.bake().instance().root);
}

// Hvor mye av lyset som når de sidene solen ikke treffer (Aron 26.12). fill = himmellys og lyset fra kameraets side (1 = vanlig), shade = hvor sterke skyggene er (1 = vanlig).
// dark = hvor mye av det andre lyset som også forsvinner i skyggen av muren. edge: på selve banen gjelder det bare langs kanten og foran borgene, så skyggene fra units ikke blir like mørke.
function shadeMat(m, fill, shade, dark = 0, edge = false) {
  if (m.userData.shaded || !m.isMeshStandardMaterial) return m; m.userData.shaded = true;
  m.onBeforeCompile = sh => {
    const L = THREE.ShaderChunk.lights_fragment_begin, i = L.lastIndexOf('directionalLight = directionalLights[ i ];'); let d = L.slice(i);
    d = d.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\([^;]*\)) : 1\.0;/, `float sunHit = receiveShadow ? $1 : 1.0; directLight.color *= mix( 1.0, sunHit, mix( ${shade.toFixed(2)}, 1.0, wallK ) ); wallSh = mix( 1.0, sunHit, wallK );`)
      .replace('RE_Direct( directLight, geometry, material, reflectedLight );', `#if ( UNROLLED_LOOP_INDEX > 0 )\n directLight.color *= ${fill.toFixed(2)} * mix( ${(1 - dark).toFixed(2)}, 1.0, wallSh );\n#endif\n RE_Direct( directLight, geometry, material, reflectedLight );`);
    const zone = edge ? `vec2 q = min( vWp.xz, vec2( ${W.toFixed(1)}, ${D.toFixed(1)} ) - vWp.xz ); wallK = max( 1.0 - smoothstep( 0.0, 1.0, min( q.x, q.y ) ), ( 1.0 - smoothstep( 4.5, 6.0, abs( vWp.x - ${(W / 2).toFixed(1)} ) ) ) * ( 1.0 - smoothstep( 4.0, 5.5, q.y ) ) );` : `wallK = ${dark ? '1.0' : '0.0'};`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <lights_fragment_begin>', `float wallK = 0.0, wallSh = 1.0; { ${zone} }\n` + L.slice(0, i) + d).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n float fk = ${fill.toFixed(2)} * mix( ${(1 - dark).toFixed(2)}, 1.0, wallSh ); reflectedLight.indirectDiffuse *= fk; reflectedLight.indirectSpecular *= fk;`);
  };
  m.customProgramCacheKey = () => ['shade', fill, shade, dark, edge ? W : 0].join('_'); return m;
}
const WALL_FILL = 0.38, FLAG_FILL = 0.3, UNIT_FILL = 0.66, FIELD_SHADE = 1, WALL_DARK = 0.45;   // mørke skyggesider på murer og flagg, svakere skygger på banen
if (window.ArenaModels) for (const k of ['matte', 'metal', 'team']) shadeMat(window.ArenaModels.M[k], UNIT_FILL, 1);   // skyggesidene på figurene (Aron 26.12: litt mørkere)
// Flagg som vaier. Tre bølger deles av alle flaggene, så det koster nesten ingenting. Vinden blåser alltid mot +x på banen.
const FLAGS = [0, 1, 2].map(() => { const g = new THREE.PlaneGeometry(1, 1, 9, 4).translate(0.5, 0, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setX(i, x * (1 - 0.24 * (1 - Math.abs(y) * 2))); p.setY(i, y * (1 - 0.12 * x)); } g.userData.base = p.array.slice(); return g; });
function waveFlags(t) {
  FLAGS.forEach((g, k) => { const p = g.attributes.position, b = g.userData.base; for (let i = 0; i < p.count; i++) { const x = b[i * 3], q = t * 3.6 + k * 2.1 - x * 5.5; p.setZ(i, Math.sin(q) * 0.13 * x); p.setY(i, b[i * 3 + 1] - 0.1 * x * x + Math.sin(q * 0.7) * 0.03 * x); } p.needsUpdate = true; g.computeVertexNormals(); });
}
waveFlags(0);
const POLE = mat(0x4a3220), KNOB = mat(0x6d7580, { metalness: 0.6, roughness: 0.5 });
// stang med flagg. (x, y, z) = foten av stanga, turn = hvor mye forelderen er dreid, så flagget peker med vinden
function flagPole(g, cloth, x, y, z, h, w, turn = 0) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, h, 7), POLE), top = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), KNOB);
  pole.position.set(x, y + h / 2, z); top.position.set(x, y + h, z); const f = new THREE.Mesh(FLAGS[Math.abs(Math.round(x * 3 + z * 2)) % 3], cloth); f.scale.set(w, w * 0.6, w); f.position.set(x, y + h - 0.08 - w * 0.3, z); f.rotation.y = -turn - 0.25; f.userData.keep = true; g.add(pole, top, f);
}
// langt banner som henger fra en tverrstang. face = 1: synlig mot +z, -1: mot -z
function hangBanner(g, cloth, x, y, z, w, h, face) {
  const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, -h], [0, -h + w * 0.35], [-w / 2, -h]].map(q => new THREE.Vector2(q[0], q[1]))), b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), cloth);
  b.position.set(x, y, z + face * 0.05 - 0.015); const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, w + 0.2, 7).rotateZ(Math.PI / 2), POLE); bar.position.set(x, y, z + face * 0.06); g.add(b, bar);
}

// Festning, bygd med innsiden mot -z. part velger hva som bygges:
// 'keep' = borgen i midten (port, to tårn med spir i lagfarge og et høyere hovedtårn), 'wall' = muren på hver side av den med hjørnetårn, 'side' = muren langs banens langside, med fakler.
// Rundt banen: 1 m steingulv, så to trappetrinn opp til muren. STAIR = der første trinn begynner, dybden på hvert trinn og høyden på dem.
const SIDE_WALL = 1.0;        // høyden på langsidemurene (Aron 23.12: lavere, var 1.7). 
const SIDE_T = 0.45;          // tykkelsen på langsidemurene (Aron 23.12: tynnere, var 0.9)
const WALL = 2.8, WZ = 3.6;   // hvor langt utenfor banen midten av langsidemurene og kortsidemurene (med borgene) står
const STAIR = { at: 1, d: 0.5, h: 0.21 }, TOP = STAIR.h * 2;
function stepY(x, z) { const d = Math.max(-x, x - W, -z, z - D) - STAIR.at, f = v => Math.min(1, Math.max(0, v / 0.2 + 0.5)); return STAIR.h * (f(d) + f(d - STAIR.d)); }   // høyden på underlaget, så figurer som angriper borgen går opp trinnene
function fortress(color, width, part, turn = 0) {
  const g = new THREE.Group(), cloth = mat(color, { roughness: 0.8, side: THREE.DoubleSide }); g.userData.cloth = cloth;   // bare tøyet har lagfarge, steinen er grå (Aron 26.12)
  const gold = mat(0xd8a03a, { metalness: 0.6, roughness: 0.4 }), lit = mat(0xffc468, { emissive: 0xffa030, emissiveIntensity: 0.9 }), ivy = [mat(0x3c6428), mat(0x54803a)], rnd = makeRng(width + 3);
  const dark = mat(0x26221f), wood = mat(0x5a3a22), iron = mat(0x3a3a3e, { metalness: 0.6, roughness: 0.5 });
  const fire = mat(0xffa040, { emissive: 0xff7a18, emissiveIntensity: 0.9 });
  const box = (w, h, d, m, x, y, z) => { const o = stoneMesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  const cyl = (rt, rb, h, m, x, y, z, seg = 12) => { const o = stoneMesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); g.add(o); return o; };
  // gullemblem (et stående sverd foran en sol) på bannere
  function emblem(x, y, z, s) { const q = new THREE.Mesh(new THREE.TorusGeometry(0.17 * s, 0.028 * s, 5, 18), gold); q.position.set(x, y, z); g.add(q); box(0.05 * s, 0.56 * s, 0.03, gold, x, y, z); box(0.26 * s, 0.05 * s, 0.035, gold, x, y + 0.12 * s, z); }
  function window_(x, y, z, w = 0.16, h = 0.36) { box(w + 0.12, h + 0.12, 0.06, stoneMat(0.2, 0.2, 96), x, y, z + 0.01); box(w, h, 0.07, lit, x, y, z); box(0.025, h, 0.09, iron, x, y, z); box(w, 0.025, 0.09, iron, x, y, z); }
  // rolig, glatt stein til murtoppene, så de ikke stjeler oppmerksomhet fra kampen
  const cap = mat(cold(0x292724), { roughness: 1 }), capD = mat(cold(0x201e1c), { roughness: 1 });
  // firkantet tårn som står rett på linje med muren: sokkel, skaft, utkraget topp og én bred tinde i hvert hjørne
  function squareTower(x, z, w, h) {
    box(w + 0.24, 0.34, w + 0.24, capD, x, 0.17, z); box(w, h, w, stoneMat(w / 2, h / 1.7, 108), x, h / 2, z); box(w + 0.26, 0.24, w + 0.26, capD, x, h + 0.02, z); box(w + 0.1, 0.1, w + 0.1, slabMat(w * 1.4), x, h + 0.17, z);
    box(0.52, 0.05, 0.52, wood, x, h + 0.24, z); for (const i of [-1, 1]) box(0.54, 0.03, 0.06, iron, x, h + 0.265, z + i * 0.15); box(0.1, 0.03, 0.05, iron, x + 0.15, h + 0.28, z);   // luke ned i tårnet

    const q = w / 2 - 0.12; for (const i of [-1, 1]) for (const j of [-1, 1]) box(0.46, 0.4, 0.46, cap, x + i * q, h + 0.4, z + j * q);
    for (const j of [-1, 1]) { box(0.12, 0.5, 0.05, dark, x, h * 0.62, z + j * (w / 2 + 0.01)); box(0.05, 0.5, 0.12, dark, x + j * (w / 2 + 0.01), h * 0.62, z); }
  }
  if (part !== 'keep') {
    const L = part === 'side' ? width : width + WALL * 2 + 0.8, wallH = part === 'side' ? SIDE_WALL : 1.7, gap = part === 'side' ? 0 : 1, clear = gap ? 3.3 : 0, T = gap ? 0.9 : SIDE_T, face = -T / 2;   // clear = plass til borgen i midten, face = innsiden av muren
    box(L, wallH, T, stoneMat(L / 2, 1, 108), 0, wallH / 2, 0); box(L, 0.26, T + 0.2, capD, 0, 0.13, 0);
    // grunnmuren under trinnhøyden (synes bare fra utsiden)
    box(L, 0.6, T + 0.24, capD, 0, -0.3, 0);
    // murtopp: én sammenhengende flate, med et lavt brystvern i lange stykker ytterst
    box(L, 0.16, T + 0.22, slabMat(L), 0, wallH + 0.06, 0); if (gap) wallTop(g, L, wallH + 0.14, clear, rnd);   // sidemurene er for smale til utstyr på toppen
    for (const s of [-1, 1]) for (let x = clear + 0.9; x + 1.5 < L / 2; x += 3) box(2.2, 0.26, 0.26, cap, s * (x + 0.75), wallH + 0.25, gap ? 0.42 : 0);
    // få, brede støttepilarer, og bannere midt mellom dem
    for (const s of [-1, 1]) for (let x = gap ? 6 : 4.5; x < L / 2 - 1; x += 6) { box(0.7, wallH - 0.1, 0.34, stoneMat(0.4, 1, 100), s * x, wallH / 2, face - 0.13); box(0.8, 0.12, 0.44, capD, s * x, wallH - 0.08, face - 0.13).rotation.x = 0.2; }
    if (gap) for (const s of [-1, 1]) for (const x of [9]) { box(0.62, 1.05, 0.04, cloth, s * x, 0.98, -0.49); box(0.78, 0.06, 0.09, wood, s * x, 1.52, -0.5); box(0.66, 0.05, 0.05, gold, s * x, 0.47, -0.49); emblem(s * x, 1.02, -0.53, 0.8); }
    for (let k = 0; k < 13; k++) { const cx = (rnd() - 0.5) * L; if (Math.abs(cx) < clear) continue; for (let i = 0; i < 9; i++) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07 + rnd() * 0.08, 0), ivy[i % 2]); o.position.set(cx + (rnd() - 0.5) * 0.7, rnd() * rnd() * (wallH - 0.1), face - 0.02); o.scale.z = 0.5; o.rotation.z = rnd() * 3; g.add(o); } }
    for (let k = 0; k < 12; k++) { const o = stoneMesh(new THREE.DodecahedronGeometry(0.09 + rnd() * 0.13, 0), stoneMat(0.3, 0.3, 108)); const cx = (rnd() - 0.5) * L; if (Math.abs(cx) < clear) continue; o.position.set(cx, 0.06, -0.85 - rnd() * 0.5); o.rotation.set(rnd() * 3, rnd() * 3, 0); g.add(o); }
    if (part === 'side') {
      const torch = (x, y, z, d) => { box(0.07, 0.42, 0.07, wood, x, y, z).rotation.x = -d * 0.35; box(0.16, 0.07, 0.16, iron, x, y + 0.2, z + d * 0.08); const fl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), fire); fl.position.set(x, y + 0.3, z + d * 0.08); g.add(fl); const glow = new THREE.Sprite(glowMat(0xff8a30, 0.7 * TORCH)); glow.scale.setScalar(1.1); glow.position.copy(fl.position); g.add(glow); (g.userData.torches = g.userData.torches || []).push(fl.position.clone()); };
      for (const x of [-13.5, 0, 13.5]) torch(x, wallH - 0.42, face - 0.11, -1);   // tre per side (Aron 23.12: halvparten av de seks som var)
    }
    // hjørnetårn ytterst på muren
    if (gap) for (const s of [-1, 1]) { squareTower(s * (L / 2 - 0.4), 0, 1.5, 2.3); box(1.74, 0.6, 1.74, capD, s * (L / 2 - 0.4), -0.3, 0); }
  }
  if (part === 'keep') {
  // hovedtårn (keep) bak porten
  box(3.4, 0.6, 2.6, capD, 0, -0.3, 1.0); const keepH = 3.2; box(3.2, keepH, 2.4, stoneMat(1.6, 1.6, 136), 0, keepH / 2, 1.0);
  // flatt tak med brystvern og tinder hele veien rundt (Aron 26.12: ingen skråtak)
  box(3.4, 0.14, 2.6, slabMat(3.4), 0, keepH + 0.02, 1.0);
  const crown = stoneMat(0.6, 0.3, 112);
  for (const z of [-0.2, 2.2]) { box(3.5, 0.32, 0.26, crown, 0, keepH + 0.24, z); for (let k = 0; k < 5; k++) box(0.42, 0.34, 0.28, crown, -1.54 + k * 0.77, keepH + 0.55, z); }
  for (const x of [-1.62, 1.62]) { box(0.26, 0.32, 2.4, crown, x, keepH + 0.24, 1.0); for (let k = 1; k < 4; k++) box(0.28, 0.34, 0.4, crown, x, keepH + 0.55, -0.2 + k * 0.6); }
  box(0.6, 0.06, 0.6, wood, 0.85, keepH + 0.12, 1.35); for (const i of [-1, 1]) box(0.62, 0.03, 0.06, iron, 0.85, keepH + 0.155, 1.35 + i * 0.17);   // luke ned i borgen
  for (const x of [-1, 0, 1]) window_(x, 2.72, -0.22);
  box(3.4, 0.14, 2.6, stoneMat(1.6, 0.1, 100), 0, keepH - 0.08, 1.0);
  flagPole(g, cloth, 0, keepH + 0.05, 1.0, 2.7, 1.7, turn);
  hangBanner(g, cloth, 0, 2.85, 2.2, 0.95, 2.0, 1);   // bak, den siden du ser av din egen borg
  // port: portåpning, treport og jerngitter
  box(2.2, 2.3, 1.3, stoneMat(1.1, 1.1, 132), 0, 1.15, -0.25);
  box(1.0, 1.3, 0.05, dark, 0, 0.65, -0.92);
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 16, 1, false, 0, Math.PI), dark); arch.rotation.set(Math.PI / 2, 0, Math.PI / 2); arch.position.set(0, 1.3, -0.92); g.add(arch);
  box(0.86, 1.2, 0.06, wood, 0, 0.6, -0.95);
  for (let k = 0; k < 4; k++) box(0.05, 1.25, 0.08, iron, -0.3 + k * 0.2, 0.62, -0.99);
  for (let k = 0; k < 4; k++) box(0.42, 0.36, 0.42, stoneMat(0.2, 0.2, 124), -0.85 + k * 0.57, 2.48, -0.7);
  // banner over porten
  box(0.7, 1.0, 0.04, cloth, 0, 1.75, -0.94); box(0.74, 0.05, 0.05, gold, 0, 1.26, -0.94); emblem(0, 1.78, -0.98, 1);
  box(0.9, 0.06, 0.08, wood, 0, 2.27, -0.94);
  // to runde tårn ved porten
  for (const s of [-1, 1]) {
    const tx = s * 2.2, th = 2.8;
    cyl(0.8, 0.8, th, stoneMat(3, 1.6, 120), tx, th / 2, -0.3, 24);
    cyl(0.95, 0.84, 0.24, capD, tx, th + 0.1, -0.3, 24);
    cyl(0.9, 0.9, 0.06, slabMat(1.8), tx, th + 0.24, -0.3, 24);
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, h = k % 2 ? 0.26 : 0.58; box(0.2, h, 0.37, crown, tx + Math.cos(a) * 0.84, th + 0.22 + h / 2, -0.3 + Math.sin(a) * 0.84).rotation.y = -a; }   // brystvern med tinder
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; box(0.09, 0.22, 0.14, wood, tx + Math.cos(a) * 0.84, th - 0.1, -0.3 + Math.sin(a) * 0.84).rotation.y = -a; }
    cyl(0.92, 0.92, 0.3, capD, tx, 0.15, -0.3, 24); window_(tx, 2.35, -1.07, 0.13, 0.28);

    // smale vinduer (skyteskår)
    for (const y of [1.0, 1.9]) box(0.1, 0.38, 0.05, dark, tx, y, -1.12);
    // fakler med glød ved porten
    const torch = box(0.06, 0.35, 0.06, wood, s * 0.75, 1.6, -0.98);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), fire); fl.position.set(s * 0.75, 1.85, -0.98); g.add(fl);
    const glow = new THREE.Sprite(glowMat(0xff8a30, 0.8 * TORCH)); glow.scale.setScalar(0.7); glow.position.copy(fl.position); g.add(glow);
  }
  }
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; if (m.material !== lit && m.material !== fire) shadeMat(m.material, m.material === cloth ? FLAG_FILL : WALL_FILL, 1); } });
  return window.ArenaModels ? window.ArenaModels.mergeStatic(g) : g;
}
// ---------- Terreng rundt banen ----------
// Bakken er flat rundt slagmarken og festningene, og stiger i myke åser lenger ut.
function noise2(x, z) {
  return Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09 - 0.7) + 0.55 * Math.sin(x * 0.23 + z * 0.19 + 2.1) + 0.3 * Math.cos(x * 0.41 - z * 0.37) + 0.15 * Math.sin(x * 0.9 + z * 0.7);
}
function flatDist(x, z) {   // hvor langt utenfor det flate området et punkt ligger
  const dx = Math.max(-6 - x, 0, x - (W + 6)), dz = Math.max(-7 - z, 0, z - (D + 7));
  return Math.hypot(dx, dz);
}
const riverAt = () => { const m = mapOf(A.map); return m && m.river ? { z0: D / 2 - m.river.d / 2, z1: D / 2 + m.river.d / 2, m: m.river } : null; };
function terrainH(x, z) {
  if (x > -2.5 && x < W + 2.5 && Math.abs(z - D / 2) < 2.5 && riverAt()) return -1.2;   // plass til elveleiet under banen
  const d = flatDist(x, z), k = Math.min(1, d / 14), ramp = k * k * (3 - 2 * k);
  return ramp * (1.6 + 1.2 * noise2(x, z) + d * 0.08) + Math.min(1, d / 3) * 0.06 * (1 + noise2(x * 3, z * 3));
}
function buildTerrain(grp) {
  const size = 220, seg = 110;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = [];
  const cA = new THREE.Color(0x233d1c), cB = new THREE.Color(0x325023), cDry = new THREE.Color(0x5a5e34), cDirt = new THREE.Color(0x6b5a3e), cRock = new THREE.Color(0x77736a), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + W / 2, z = pos.getZ(i) + D / 2, h = terrainH(x, z);
    pos.setY(i, h - 0.06);
    // farge: grønne nyanser, tørre flekker, jord nær banen, stein på toppene
    const n = noise2(x * 1.7 + 5, z * 1.7 - 3), m = noise2(x * 0.6 - 9, z * 0.6 + 4);
    c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(n * 1.3));
    if (m > 0.9) c.lerp(cDry, Math.min(1, (m - 0.9) * 1.5));
    const d = flatDist(x, z); if (d < 3) c.lerp(cDirt, (1 - d / 3) * 0.55);
    if (d < 16) c.lerp(cDirt, (1 - d / 16) * 0.5);
    if (h > 3.6) c.lerp(cRock, Math.min(1, (h - 3.6) / 1.5));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  // fin gress-struktur som tekstur oppå fargene
  const tex = canvasTex(256, (x, n) => {
    x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, n, n); const r = makeRng(3);
    for (let k = 0; k < 2600; k++) { const v = 150 + Math.floor(r() * 105); x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = 1; const px = r() * n, py = r() * n; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3, py - 2 - r() * 4); x.stroke(); }
  }, size / 3, size / 3);
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color(GRASS, GRASS, GRASS), vertexColors: true, roughness: 1 }));
  ground.position.set(W / 2, 0, D / 2); ground.receiveShadow = true; grp.add(ground);
  // gjørmelaget: samme overflate som bakken, med et eget bilde lagt oppå
  const mud = mudTextures(), g2 = geo.clone(), uv = g2.attributes.uv; g2.deleteAttribute('color');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + W / 2 - mud.x0) / mud.w, 1 - (pos.getZ(i) + D / 2 - mud.z0) / mud.h);
  const layer = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ map: mud.map, bumpMap: mud.rough, bumpScale: 0.05, roughness: 0.95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 }));
  layer.position.copy(ground.position); layer.receiveShadow = true; grp.add(layer);
}
// Jord rundt muren, tegnet på canvas: søle, kjerrespor (to hjulspor med vollkanter og hovavtrykk imellom) og sølepytter.
// Bilde nummer to styrer glans og høyde: mørkt = blankt og lavt (vann), lyst = matt og høyt (tørr jord).
function mudTextures() {
  const OUT = 20, x0 = -OUT, z0 = -OUT, w = W + OUT * 2, h = D + OUT * 2, pxm = Math.min(30, 2048 / Math.max(w, h)), mk = () => { const c = document.createElement('canvas'); c.width = Math.round(w * pxm); c.height = Math.round(h * pxm); const x = c.getContext('2d'); x.scale(pxm, pxm); x.translate(-x0, -z0); return x; };
  const a = mk(), b = mk(), r = makeRng(63), R = (lo, hi) => lo + r() * (hi - lo), dist = (x, z) => Math.hypot(Math.max(-WALL - x, 0, x - W - WALL), Math.max(-WZ - z, 0, z - D - WZ));
  const spot = (x, cx, cz, rx, rz, rot, col, al) => { x.save(); x.translate(cx, cz); x.rotate(rot); x.scale(rx, rz); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${col},${al})`); g.addColorStop(0.6, `rgba(${col},${al * 0.75})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); };
  b.fillStyle = '#e6e6e6'; b.fillRect(x0, z0, w, h);
  // jorda: tett inntil muren, flekkete og tynnere utover
  for (let k = 0; k < 1500; k++) { const x = R(x0 + 3, x0 + w - 3), z = R(z0 + 3, z0 + h - 3), d = dist(x, z), f = Math.max(0, 1 - d / 15); if (r() > f * 1.5) continue; const s = R(1.2, 3), c = ['92,68,44', '104,78,50', '80,58,38', '112,86,58'][k & 3]; spot(a, x, z, s, s * R(0.6, 1), r() * 3, c, 0.35 + 0.5 * f); }
  // tett jord bak begge borgene, så det ikke synes gress over murkanten i standardutsnittet
  for (let k = 0; k < 900; k++) { const x = R(-9, W + 9), d = R(0, 12), s = R(1.6, 3); spot(a, x, k & 1 ? -WZ - d : D + WZ + d, s, s * R(0.6, 1), r() * 3, ['92,68,44', '100,74,48', '82,60,39', '108,82,55'][(k >> 1) & 3], 0.85); }
  for (let k = 0; k < 5200; k++) { const x = R(x0 + 3, x0 + w - 3), z = R(z0 + 3, z0 + h - 3), d = dist(x, z); if (r() > 1 - d / 13) continue; const s = R(0.05, 0.3), dk = r() < 0.55; spot(a, x, z, s, s * R(0.5, 1), r() * 3, dk ? '52,36,22' : '146,116,80', 0.4); if (k & 1) spot(b, x, z, s, s, 0, dk ? '150,150,150' : '255,255,255', 0.6); }
  // kjerrespor: rundt hele muren, og veier ut mot skogen
  const wob = (pts, n = 1) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0] + R(-n, n), 0, p[1] + R(-n, n)))); return c.getSpacedPoints(Math.ceil(c.getLength() * 3)); };
  const m = 5.2, X0 = -WALL - m, X1 = W + WALL + m, Z0 = -WZ - m, Z1 = D + WZ + m, roads = [
    wob([[X0, D * 0.5], [X0, Z0 + 3], [X0 + 3, Z0], [W * 0.5, Z0], [X1 - 3, Z0], [X1, Z0 + 3], [X1, D * 0.5], [X1, Z1 - 3], [X1 - 3, Z1], [W * 0.5, Z1], [X0 + 3, Z1], [X0, Z1 - 3], [X0, D * 0.5 + 2]], 0.7),
    wob([[X0 + 0.5, D * 0.72], [X0 - 4, D * 0.6], [X0 - 9, D * 0.55], [X0 - 15, D * 0.45]]), wob([[X1 - 0.5, D * 0.3], [X1 + 4, D * 0.38], [X1 + 9, D * 0.4], [X1 + 15, D * 0.52]]),
    wob([[W * 0.3, Z0], [W * 0.22, Z0 - 5], [W * 0.1, Z0 - 13]]), wob([[X0 + 1.5, D * 0.1], [X0 - 1, D * 0.4], [X0 + 1.2, D * 0.95]], 0.5), wob([[X1 - 1.4, D * 0.05], [X1 + 1, D * 0.55], [X1 - 1, D * 0.9]], 0.5) ];
  const line = (x, pts, wd, col) => { x.strokeStyle = col; x.lineWidth = wd; x.lineCap = x.lineJoin = 'round'; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p.x, p.z) : x.moveTo(p.x, p.z)); x.stroke(); };
  for (const p of roads) {
    line(a, p, 2.9, 'rgba(78,56,36,0.22)'); line(a, p, 2.1, 'rgba(72,52,33,0.22)');
    // hjulsporene legges som mange små, ujevne flekker: noen steder dype og våte, andre steder nesten borte. Flere vogner har kjørt litt ved siden av hverandre.
    for (const [o, al] of [[0, 1], [0.38, 0.45], [-0.5, 0.35]]) for (const s of [-0.6, 0.6]) {
      const ph = r() * 9; let j = 0;
      for (let i = 0; i + 1 < p.length; i++) {
        const q = p[i + 1], t = Math.atan2(q.z - p[i].z, q.x - p[i].x), dp = Math.max(0.12, 0.62 + 0.55 * Math.sin(i * 0.13 + ph) * Math.cos(i * 0.047 + ph * 2)) * al; j = j * 0.8 + R(-0.05, 0.05);
        for (const u of [0, 0.5]) {
          const off = s + o + j, X = p[i].x + (q.x - p[i].x) * u - Math.sin(t) * off, Z = p[i].z + (q.z - p[i].z) * u + Math.cos(t) * off, wd = R(0.15, 0.24);
          if (r() < 0.5) spot(a, X + Math.sin(t) * 0.27 * Math.sign(s), Z - Math.cos(t) * 0.27 * Math.sign(s), R(0.15, 0.3), R(0.06, 0.12), t, '138,108,74', 0.5 * dp);
          spot(a, X, Z, 0.34, wd, t, '44,30,19', 0.62 * dp); spot(b, X, Z, 0.3, wd, t, '90,90,90', 0.7 * dp);
        }
      }
    }
    for (let i = 0; i < p.length; i += 2) { const q = p[Math.min(i + 1, p.length - 1)], t = Math.atan2(q.z - p[i].z, q.x - p[i].x), o = (i % 4 ? 1 : -1) * 0.16; spot(a, p[i].x - Math.sin(t) * o, p[i].z + Math.cos(t) * o, 0.14, 0.11, t, '40,27,17', R(0.2, 0.7)); }
  }
  // sølepytter: mørk våt kant, himmelen speilet i vannet og et lyst drag
  const pool = (cx, cz, s, rot) => {
    const n = 11, rad = [...Array(n)].map(() => R(0.55, 1.2)), path = (x, k) => { x.beginPath(); for (let i = 0; i <= n; i++) { const f = i % n, g2 = (i + 1) % n, a0 = f / n * 6.283, a1 = g2 / n * 6.283, P = [Math.cos(a0) * rad[f] * s * k, Math.sin(a0) * rad[f] * s * k * 0.62], Q = [Math.cos(a1) * rad[g2] * s * k, Math.sin(a1) * rad[g2] * s * k * 0.62], M = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2]; i ? x.quadraticCurveTo(P[0], P[1], M[0], M[1]) : x.moveTo(M[0], M[1]); } };
    for (const x of [a, b]) { x.save(); x.translate(cx, cz); x.rotate(rot); }
    a.fillStyle = 'rgba(58,40,25,0.55)'; path(a, 1.32); a.fill(); a.fillStyle = 'rgba(36,25,16,0.85)'; path(a, 1.1); a.fill();
    const g = a.createLinearGradient(-s, -s * 0.6, s, s * 0.6); g.addColorStop(0, '#3d3a33'); g.addColorStop(0.4, '#5d6a6e'); g.addColorStop(0.65, '#4d5350'); g.addColorStop(1, '#352b20'); a.fillStyle = g; path(a, 1); a.fill();
    a.save(); path(a, 0.96); a.clip(); a.fillStyle = 'rgba(205,218,224,0.32)'; for (let k = 0; k < 3; k++) { a.beginPath(); a.ellipse(R(-0.5, 0.4) * s, R(-0.35, 0.25) * s, R(0.15, 0.42) * s, R(0.025, 0.06) * s, R(-0.2, 0.2), 0, 7); a.fill(); } a.restore();
    b.fillStyle = '#b0b0b0'; path(b, 1.2); b.fill(); b.fillStyle = '#1c1c1c'; path(b, 1); b.fill(); for (const x of [a, b]) x.restore();
  };
  for (let k = 0; k < 34; k++) {
    if (k < 20) { const p = roads[k % 5 ? 0 : k % roads.length], i = Math.floor(r() * (p.length - 2)), t = Math.atan2(p[i + 1].z - p[i].z, p[i + 1].x - p[i].x); pool(p[i].x + R(-0.7, 0.7), p[i].z + R(-0.7, 0.7), R(0.5, 1.5), t + R(-0.3, 0.3)); }
    else { const x = R(-12, W + 12), z = R(-11, D + 11), d = dist(x, z); if (d > 1.4 && d < 11) pool(x, z, R(0.3, 0.9), r() * 3); }
  }
  // tynnes ut mot kanten av bildet, så jorda går over i gresset
  a.globalCompositeOperation = 'destination-in'; a.filter = 'blur(' + Math.round(1.6 * pxm) + 'px)'; a.fillStyle = '#000'; a.beginPath(); a.roundRect(x0 + 5, z0 + 5, w - 10, h - 10, 8); a.fill();
  const sc = document.createElement('canvas'), sn = sc.width = sc.height = 200, sx = sc.getContext('2d'); sx.drawImage(a.canvas, 0, 0, sn, sn); const px = sx.getImageData(0, 0, sn, sn).data;
  G.dirtAt = (x, z) => { const i = Math.floor((x - x0) / w * sn), j = Math.floor((z - z0) / h * sn); return i < 0 || j < 0 || i >= sn || j >= sn ? 0 : px[(j * sn + i) * 4 + 3] / 255; };   // 0 = gress, 1 = bare jord
  const tx = (x, srgb) => { const t = new THREE.CanvasTexture(x.canvas); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
  return { map: tx(a, true), rough: tx(b), x0, z0, w, h };
}
// Tåke som ligger lavt over gresset: tre tynne lag som følger bakken og driver sakte hver sin vei. Den tynnes ut mot jorda og murene, så banen alltid er klar.
const SHOW_GRASS = false;   // gresset utenfor banen er tatt bort for bedre flyt (Aron 27.12)
const SHOW_MIST = false;   // Aron 23.12: ingen tåke over gresset (sett true for å få den tilbake)
const GRASS = 0.55;        // lysstyrke på gresset (1 = som før)
const TORCH = 0.45;        // lysstyrke på faklene rundt banen (1 = som før)
function buildMist(grp) {
  const tex = canvasTex(256, (x, n) => {
    const r = makeRng(5), im = x.createImageData(n, n), f = [...Array(26)].map(() => { const a = 1 + Math.floor(r() * 6), b = Math.floor(r() * 7) - 3; return [a, b, r() * 6.283, 1 / Math.hypot(a, b)]; }); let lo = 9, hi = -9; const v = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (const q of f) s += Math.sin((q[0] * i + q[1] * j) / n * 6.283 + q[2]) * q[3]; v[j * n + i] = s; lo = Math.min(lo, s); hi = Math.max(hi, s); }
    for (let k = 0; k < n * n; k++) { const a = Math.max(0, ((v[k] - lo) / (hi - lo) - 0.3) / 0.7); im.data[k * 4] = im.data[k * 4 + 1] = im.data[k * 4 + 2] = 255; im.data[k * 4 + 3] = 255 * Math.min(1, a * a * 2.2); } x.putImageData(im, 0, 0);
  }, 1, 1);
  G.mist = []; const X0 = -46, X1 = W + 46, Z0 = -34, Z1 = D + 26, nx = Math.round((X1 - X0) / 2), nz = Math.round((Z1 - Z0) / 2), smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  for (let l = 0; l < 3; l++) {
    const p = [], c = [], u = [], ix = [], size = [17, 24, 31][l];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = X0 + (X1 - X0) * i / nx, z = Z0 + (Z1 - Z0) * j / nz, d = Math.hypot(Math.max(-WALL - x, 0, x - W - WALL), Math.max(-WZ - z, 0, z - D - WZ)), edge = Math.min(x - X0, X1 - x, z - Z0, Z1 - z);
      p.push(x, terrainH(x, z) + 0.35 + l * 0.45, z); u.push(x / size, z / size); c.push(1, 1, 1, smooth(3, 10, d) * (1 - 0.75 * G.dirtAt(x, z)) * smooth(0, 8, edge));
      if (i < nx && j < nz) { const a = j * (nx + 1) + i, b = a + nx + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    const t = l ? tex.clone() : tex; t.needsUpdate = true; t.offset.set(l * 0.37, l * 0.21);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, color: 0x9fb0b0, vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false })); m.renderOrder = 1 + l; m.userData.v = [[0.012, 0.004], [-0.007, 0.006], [0.005, -0.006]][l]; grp.add(m); G.mist.push(m);
  }
}
// Lyset er litt dempet utenfor murene, så blikket trekkes mot banen. Materialene her brukes bare av terreng og natur.
const DIM = 0.28;   // lysstyrken på alt utenfor murene (Aron 26.12: mørkere, så banen kommer i fokus, var 0.7)
function dimOutside(grp) {
  const seen = new Set(), M = window.ArenaModels && window.ArenaModels.M, own = new Map();
  grp.traverse(o => {
    const m = o.material; if (!o.isMesh || seen.has(m)) return;
    const glow = M && m === M.glow; if (glow) return;
    if (M && Object.values(M).includes(m)) { if (!own.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.color.multiplyScalar(DIM); own.set(m, c); seen.add(c); } o.material = own.get(m); return; }   // utstyret deler materiale med figurene, så det får sin egen mørke kopi
    seen.add(m); m.color.multiplyScalar(DIM);
  });
}
// ---------- Natur: flere tretyper, busker, steiner, gresstuster og blomster ----------
function buildNature(grp) {
  const r = makeRng(7);
  const free = (x, z) => flatDist(x, z) > 0.5;
  const trunk = mat(0x4a3220), birchM = mat(0xe8e4d8), dead = mat(0x5a4a3a);
  const pineM = [mat(0x24472a), mat(0x2d5530), mat(0x335e34)], leafM = [mat(0x4a7a32), mat(0x5c8a36), mat(0x6e9a3a), mat(0xa08a2e)], bushM = [mat(0x3e6a2c), mat(0x4f7a30)];
  const rockM = [0x6e6c68, 0x7e7a72, 0x5e5c58].map(c => mat(cold(c))), moss = mat(0x5a7a3a);
  // løvverk og stein får mørk underside og lys topp malt på hjørnene
  [...pineM, ...leafM, ...bushM, ...rockM].forEach(m => { m.vertexColors = true; });
  const shade = (g, lo = 0.55, hi = 1.3) => { g.computeBoundingBox(); const b = g.boundingBox, p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const v = lo + (hi - lo) * (p.getY(i) - b.min.y) / (b.max.y - b.min.y || 1) + Math.sin(p.getX(i) * 31 + p.getZ(i) * 17) * 0.06; c.push(v, v, v * 0.94); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
  // granlag: takkete kant der annenhver spiss henger lavere
  const bough = (R, h, n = 9) => { const g = new THREE.ConeGeometry(R, h, n * 2, 1, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const k = Math.round(Math.atan2(p.getX(i), p.getZ(i)) / Math.PI * n) & 1; if (k) { p.setX(i, p.getX(i) * 0.66); p.setZ(i, p.getZ(i) * 0.66); p.setY(i, p.getY(i) + h * 0.13); } } const q = g.toNonIndexed(); q.computeVertexNormals(); shade(q, 0.4, 1.0); const P = q.attributes.position, K = q.attributes.color; for (let i = 0; i < P.count; i++) { const f = 0.72 + 0.62 * Math.pow(Math.hypot(P.getX(i), P.getZ(i)) / R, 2); K.setXYZ(i, K.getX(i) * f, K.getY(i) * f, K.getZ(i) * f * 0.95); } return q; };   // tuppene er lysest
  const add = (o, x, z, cast = true) => { o.position.set(x, terrainH(x, z), z); o.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = true; } }); grp.add(o); return o; };
  const ico = (rad, m, x, y, z, parent) => { const g = new THREE.IcosahedronGeometry(rad, 1), p = g.attributes.position, sd = r() * 9; for (let i = 0; i < p.count; i++) { const f = 1 + 0.16 * Math.sin(p.getX(i) / rad * 5 + sd) * Math.cos(p.getZ(i) / rad * 4 + p.getY(i) / rad * 5); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } g.rotateY(r() * 6); g.computeVertexNormals(); const o = new THREE.Mesh(shade(g, 0.32, 0.95), m); o.position.set(x, y, z); parent.add(o); return o; };
  // Løvkrone: en klump med blader utenpå. Hvert blad er en liten spiss flate som peker utover, lysere jo høyere det sitter.
  const crown = (rad, m, x, y, z, parent, leaves = 130) => {
    const o = ico(rad * 0.93, m, x, y, z, parent), pos = [], nor = [], col = [], uv = [], n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), l = new THREE.Vector3();
    for (let i = 0; i < leaves; i++) {
      const v = r() * 1.75 - 0.75, a = r() * 6.283, q = Math.sqrt(Math.max(0, 1 - v * v)); n.set(Math.cos(a) * q, v, Math.sin(a) * q); c.copy(n).multiplyScalar(rad * (0.95 + r() * 0.17));
      l.set(n.x + (r() - 0.5) * 0.9, n.y + (r() - 0.3) * 0.9, n.z + (r() - 0.5) * 0.9).normalize(); t.set(r() - 0.5, -0.5 - r() * 0.5, r() - 0.5).cross(l).normalize(); b.crossVectors(l, t);
      const s = rad * (0.13 + r() * 0.11), k = (0.3 + 0.34 * (v + 0.75)) * (0.75 + r() * 0.5), hue = (r() - 0.4) * 0.3, P = [[0, -1], [0.55, 0], [0, 1.15], [-0.55, 0]].map(e => [c.x + t.x * e[0] * s + b.x * e[1] * s, c.y + t.y * e[0] * s + b.y * e[1] * s, c.z + t.z * e[0] * s + b.z * e[1] * s]);
      for (const e of [0, 1, 2, 0, 2, 3]) { pos.push(...P[e]); nor.push(l.x, l.y, l.z); uv.push(0, 0); const w = e === 2 ? k * 1.2 : k; col.push(w * (1 + hue), w, w * (0.9 - hue * 0.5)); }
    }
    const g = new THREE.BufferGeometry(); for (const [name, v, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(v, s));
    const f = new THREE.Mesh(g, m); f.position.copy(o.position); parent.add(f); return o;
  };
  // Stamme med røtter og et par grove greiner
  const stem = (t, h, w, m) => {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.6, w, h, 8), m); tr.position.y = h / 2; t.add(tr);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + r(), o = new THREE.Mesh(new THREE.ConeGeometry(w * 0.5, w * 3.4, 5), m); o.position.set(Math.cos(a) * w * 1.1, w * 0.5, Math.sin(a) * w * 1.1); o.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15); o.rotation.order = 'YXZ'; t.add(o); }
    for (let k = 0; k < 3; k++) { const a = r() * 6.283, l = h * 0.55, o = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.22, w * 0.42, l, 5), m); o.position.set(Math.cos(a) * l * 0.3, h * 0.82, Math.sin(a) * l * 0.3); o.rotation.set(Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75); t.add(o); }
  };
  function pine(x, z) {
    const t = new THREE.Group(), h = 2 + r() * 2.2, m = pineM[Math.floor(r() * 3)];
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 0.9, 6), trunk); tr.position.y = 0.45; t.add(tr);
    const tiers = 6 + Math.floor(r() * 2);
    for (let k = 0; k < tiers; k++) { const f = k / tiers, c = new THREE.Mesh(bough((1.05 - f * 0.68) * (0.8 + h * 0.12), h / tiers * 1.9, 11), m); c.position.y = 0.8 + f * h * 0.85 + h / tiers * 0.6; c.rotation.y = r() * 3; t.add(c); }
    t.rotation.z = (r() - 0.5) * 0.08; return add(t, x, z);
  }
  function leafy(x, z) {
    const t = new THREE.Group(), h = 1.2 + r() * 1.2, m = leafM[Math.floor(r() * (r() < 0.15 ? 4 : 3))];
    stem(t, h, 0.15, trunk);
    // én stor krone i midten og mindre rundt, så treet får en levende kontur
    const n = 6 + Math.floor(r() * 3), R = 0.75 + r() * 0.5; crown(R * 0.95, m, 0, h + R * 0.75, 0, t, 230);
    for (let k = 0; k < n; k++) { const a = k / n * 6.283 + r() * 0.7, u = r(); crown(R * (0.42 + r() * 0.28), r() < 0.75 ? m : leafM[Math.floor(r() * 3)], Math.cos(a) * R * (0.95 - u * 0.4), h + R * (0.25 + u * 1.15), Math.sin(a) * R * (0.95 - u * 0.4), t, 110); }
    return add(t, x, z);
  }
  function birch(x, z) {
    const t = new THREE.Group(), h = 2.2 + r() * 1.2;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, h, 6), birchM); tr.position.y = h / 2; t.add(tr);
    const stripe = mat(0x2a2620); for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.1), stripe); sp.position.set(0, 0.3 + k * h / 5, 0); t.add(sp); }
    for (let k = 0; k < 5; k++) crown(0.42 + r() * 0.25, leafM[1 + Math.floor(r() * 2)], (r() - 0.5) * 0.6, h - 0.2 + r() * 0.7, (r() - 0.5) * 0.6, t);
    return add(t, x, z);
  }
  function deadTree(x, z) {
    const t = new THREE.Group(), h = 1.4 + r();
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, h, 5), dead); tr.position.y = h / 2; tr.rotation.z = (r() - 0.5) * 0.3; t.add(tr);
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.7, 4), dead); b.position.set((r() - 0.5) * 0.3, h * (0.5 + r() * 0.4), (r() - 0.5) * 0.3); b.rotation.set((r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.6); t.add(b); }
    return add(t, x, z);
  }
  function bush(x, z) { const t = new THREE.Group(), m = bushM[Math.floor(r() * 2)]; for (let k = 0; k < 4; k++) crown(0.28 + r() * 0.24, m, (r() - 0.5) * 0.8, 0.25, (r() - 0.5) * 0.8, t, 70); return add(t, x, z); }
  function rocks(x, z) {
    const t = new THREE.Group(), n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) { const s = new THREE.Mesh(shade(new THREE.DodecahedronGeometry(0.25 + r() * 0.6, 0), 0.7, 1.2), rockM[Math.floor(r() * 3)]); s.position.set((r() - 0.5) * 1.2, 0.1, (r() - 0.5) * 1.2); s.scale.y = 0.6 + r() * 0.4; s.rotation.set(r() * 3, r() * 3, 0); t.add(s); if (r() < 0.4) { const mo = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), moss); mo.position.copy(s.position); mo.position.y += 0.2; mo.scale.set(1.2, 0.3, 1.2); t.add(mo); } }
    return add(t, x, z);
  }
  // skogholt: trær i klynger, og en åpen eng her og der
  const clusters = []; for (let i = 0; i < 26; i++) clusters.push([-55 + r() * (W + 110), -45 + r() * (D + 90), 3 + r() * 6, r()]);
  let placed = 0;
  for (let i = 0; i < 900 && placed < 330; i++) {
    let x, z;
    if (r() < 0.7) { const c = clusters[Math.floor(r() * clusters.length)], a = r() * Math.PI * 2, d = Math.sqrt(r()) * c[2]; x = c[0] + Math.cos(a) * d; z = c[1] + Math.sin(a) * d; }
    else { x = -50 + r() * (W + 100); z = -40 + r() * (D + 80); }
    if (!free(x, z) || flatDist(x, z) < 2.5) continue;
    const kind = r(); placed++;
    if (kind < 0.42) pine(x, z); else if (kind < 0.66) leafy(x, z); else if (kind < 0.76) birch(x, z); else if (kind < 0.8) deadTree(x, z); else if (kind < 0.92) bush(x, z); else rocks(x, z);
  }
  // tettere skog i beltet man ser rundt banen
  for (let i = 0, n = 0; i < 2000 && n < 170; i++) {
    const x = -26 + r() * (W + 52), z = -22 + r() * (D + 44), fd = flatDist(x, z);
    if (fd < 3 || fd > 22 || !free(x, z)) continue;
    if (Math.abs(x - W / 2) < W / 2 + 5 && (z < -6 || z > D + 6) && fd < 6) continue;   // hold utsikten til festningene fri
    n++; const k = r(); if (k < 0.45) pine(x, z); else if (k < 0.72) leafy(x, z); else if (k < 0.8) birch(x, z); else if (k < 0.9) bush(x, z); else rocks(x, z);
  }
  // steiner og busker også like ved banen
  for (let i = 0; i < 40; i++) { const x = -8 + r() * (W + 16), z = -10 + r() * (D + 20); if (!free(x, z)) continue; if (r() < 0.6) rocks(x, z); else bush(x, z); }
  // gresstuster og blomster (mange små, tegnet som instanser = billig for skjermkortet)
  // en gresstust = 8 bøyde strå, mørke nederst og lyse i tuppen
  const GN = 34000, tuftGeo = (() => {
    const p = [], c = [], n = [], q = makeRng(12);
    for (let k = 0; k < 8; k++) {
      const a = q() * 6.283, d = q() * 0.2, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.2 + q() * 0.2, w = 0.02 + q() * 0.012, f = q() * 6.283, bx = Math.cos(a) * (0.05 + q() * 0.1), bz = Math.sin(a) * (0.05 + q() * 0.1), wx = Math.cos(f) * w, wz = Math.sin(f) * w;
      const A0 = [x - wx, 0, z - wz], B0 = [x + wx, 0, z + wz], A1 = [x - wx * 0.7 + bx * 0.35, y * 0.55, z - wz * 0.7 + bz * 0.35], B1 = [x + wx * 0.7 + bx * 0.35, y * 0.55, z + wz * 0.7 + bz * 0.35], T = [x + bx, y, z + bz];
      for (const v of [A0, B0, B1, A0, B1, A1, A1, B1, T]) { p.push(...v); n.push(0, 1, 0); const l = 0.55 + 0.42 * v[1] / y; c.push(l, l, l * 0.92); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
  })();
  const tufts = G.tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(0xc4c4c4).multiplyScalar(GRASS), roughness: 1, vertexColors: true, side: THREE.DoubleSide }), GN);
  tufts.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal); geometryNormal = normal;'); };   // baksiden av et strå skal ikke være mørk
  const flowerGeo = new THREE.SphereGeometry(0.06, 5, 4); flowerGeo.translate(0, 0.28, 0);
  const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), 500);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler(), cc = new THREE.Color();
  const grassC = [0x2a481e, 0x345622, 0x233e1a, 0x3e5a27, 0x4c502c], flowerC = [0xf2e15a, 0xf4f0e6, 0xd86a8a, 0x9a7bff, 0xf28a3a];
  let ti = 0, fi = 0; const dirt = G.dirtAt || (() => 0);
  for (let i = 0; i < 140000 && ti < GN; i++) {
    const x = -44 + r() * (W + 88), z = -26 + r() * (D + 46), fd = flatDist(x, z); if (!free(x, z) && dirt(x, z) > 0.2) continue;
    const m = dirt(x, z); if (m > 0.55 || r() < m * 1.2 || r() < (fd - 16) / 26 || (x > -WALL - 1 && x < W + WALL + 1 && z > -WZ - 1.4 && z < D + WZ + 1.4)) continue;   // ingen strå i søla eller på banen, og færre langt unna
    P.set(x, terrainH(x, z) - 0.06, z); E.set((r() - 0.5) * 0.3, r() * 6.3, (r() - 0.5) * 0.3); Q.setFromEuler(E); const sc = 0.85 + r() * 0.75; S.set(sc * 1.25, sc * (0.75 + 0.35 * noise2(x * 2, z * 2) + r() * 0.4), sc * 1.25); S.y = Math.max(0.45, S.y);
    M.compose(P, Q, S); tufts.setMatrixAt(ti, M); tufts.setColorAt(ti, cc.setHex(grassC[Math.floor(r() * (r() < 0.85 ? 4 : 5))])); ti++;
    if (r() < 0.02 && fi < 500) { S.setScalar(0.9 + r() * 0.7); M.compose(P, Q.identity(), S); flowers.setMatrixAt(fi, M); flowers.setColorAt(fi, cc.setHex(flowerC[Math.floor(r() * flowerC.length)])); fi++; }
  }
  tufts.count = matchMedia('(pointer: coarse)').matches ? Math.round(ti * 0.55) : ti;   // litt tynnere gress på mobil og nettbrett
  if (!SHOW_GRASS) { tufts.count = 0; tufts.visible = false; }
  flowers.count = fi; tufts.receiveShadow = true; grp.add(tufts, flowers);
}
// ---------- Leirer langs banen ----------
// Tønner, kasser, våpenstativ, bål og veltede søyler på begge sider av slagmarken
function buildCamps(grp) {
  if (!window.ArenaModels) return;
  const { Rig, shapes: S, C: P } = window.ArenaModels, PI = Math.PI, r = makeRng(21);
  const put3 = (R, x, z, ry) => { const g = R.bake().instance().root; g.position.set(x, terrainH(x, z) - 0.05, z); g.rotation.y = ry; grp.add(g); return g; };
  const barrel = (R, x, y, z, lie) => { const a = lie ? PI / 2 : 0; R.add(S.lathe([[0, -0.27], [0.17, -0.27], [0.215, 0], [0.17, 0.27], [0, 0.27]], 14), 'matte', P.wood, x, y, z, a); for (const h of [-0.17, 0.17]) R.add(S.cyl(0.203, 0.203, 0.04, 14), 'metal', P.iron, x, lie ? y : y + h, lie ? z + h : z, a); };
  const crate = (R, x, y, z, s, ry) => { R.add(S.box(s, s, s, 0.015), 'matte', P.wood, x, y, z, 0, ry); for (const h of [-1, 1]) R.add(S.box(s * 1.05, s * 0.13, s * 1.05, 0.012), 'matte', P.woodD, x, y + h * s * 0.44, z, 0, ry); };
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
    const x0 = side < 0 ? -WALL - 2.4 : W + WALL + 2.4, z0 = D * [0.17, 0.34, 0.8][k] + (r() - 0.5) * 2, R = new Rig(), kind = (k + (side > 0 ? 1 : 0)) % 3;
    if (kind === 0) {
      // forsyninger
      crate(R, 0, 0.3, 0, 0.6, 0.2); crate(R, 0.1, 0.8, 0.05, 0.42, 0.7); crate(R, -0.1, 0.24, 0.75, 0.48, -0.3); barrel(R, 0.65, 0.27, 0.35); barrel(R, 0.75, 0.27, -0.2); barrel(R, 0.2, 0.21, -0.95, true);
      R.add(S.ball(0.24, 10, 7), 'matte', P.cream, -0.6, 0.17, -0.3, 0, 0, 0, 1, 0.8, 1.2).add(S.ball(0.22, 10, 7), 'matte', 0xb8a070, -0.55, 0.15, 0.2, 0, 0.5, 0, 1, 0.75, 1.2).add(S.ball(0.2, 10, 7), 'matte', P.cream, -0.55, 0.42, -0.05, 0, 0.9, 0, 1, 0.75, 1.2);
    } else if (kind === 1) {
      // våpenstativ og bål
      for (const s of [-1, 1]) R.add(S.box(0.09, 1.0, 0.09, 0.015), 'matte', P.wood, 0, 0.5, s * 0.7).add(S.box(0.5, 0.08, 0.1, 0.015), 'matte', P.woodD, 0, 0.05, s * 0.7); R.add(S.box(0.07, 0.07, 1.6, 0.012), 'matte', P.wood, 0, 0.9, 0).add(S.box(0.07, 0.07, 1.6, 0.012), 'matte', P.wood, 0, 0.4, 0);
      for (let i = 0; i < 4; i++) R.add(S.cyl(0.022, 0.022, 1.5, 7), 'matte', P.woodD, 0.1, 0.75, -0.5 + i * 0.33, 0, 0, 0.12).add(S.gem(0.06, 2), 'metal', P.steel, 0.01, 1.55, -0.5 + i * 0.33, 0, 0, 0.12);
      for (let i = 0; i < 9; i++) R.add(S.rock(0.11, i, 0), 'matte', cold(P.stone), side + Math.cos(i * 0.7) * 0.42, 0.07, Math.sin(i * 0.7) * 0.42 + 0.1); for (let i = 0; i < 5; i++) R.add(S.cyl(0.05, 0.06, 0.6, 7), 'matte', P.woodD, side + Math.cos(i * 1.26) * 0.12, 0.17, 0.1 + Math.sin(i * 1.26) * 0.12, Math.sin(i * 1.26) * 0.9, 0, -Math.cos(i * 1.26) * 0.9);
      R.add(S.cone(0.16, 0.5, 7), 'glow', 0xff7a1a, side, 0.38, 0.1).add(S.cone(0.09, 0.34, 6), 'glow', 0xffc040, side + 0.05, 0.34, 0.2);
    } else {
      // rester av et gammelt tempel
      R.add(S.box(0.8, 0.18, 0.8, 0.04), 'matte', cold(P.stone), 0, 0.1, -0.8).add(S.cyl(0.26, 0.29, 1.3, 12), 'matte', cold(P.stone), 0, 0.82, -0.8).add(S.rock(0.27, 4, 0), 'matte', cold(P.stone), 0, 1.45, -0.8, 0, 0, 0, 1, 0.5, 1);
      for (let i = 0; i < 3; i++) R.add(S.cyl(0.26, 0.26, 0.55, 12), 'matte', i % 2 ? cold(0x8b867c) : cold(P.stone), 0.25 + i * 0.06, 0.24, 0.1 + i * 0.64, PI / 2, 0, i * 0.12 - 0.1); R.add(S.box(0.7, 0.2, 0.7, 0.04), 'matte', cold(P.stone), 0.5, 0.18, 2.0, 0.35, 0.3, 0.2);
      for (let i = 0; i < 7; i++) R.add(S.rock(0.09 + r() * 0.12, i * 3, 0), 'matte', cold(P.stone), (r() - 0.5) * 1.6, 0.06, (r() - 0.5) * 2.4); for (let i = 0; i < 6; i++) R.add(S.ball(0.13, 8, 5), 'matte', P.moss, (r() - 0.3) * 0.6, i < 2 ? 1.52 - i * 0.9 : 0.47, i < 2 ? -0.8 : -0.1 + i * 0.3, 0, 0, 0, 1.3, 0.35, 1.2);
    }
    const camp = put3(R, x0, z0, (r() - 0.5) * 0.4);
    if (kind === 1) { camp.updateMatrixWorld(true); const f = camp.localToWorld(new THREE.Vector3(side, 0.4, 0.1)); G.fires.push({ x: f.x, y: f.y, z: f.z, s: 1.3 }); }
  }
}
// To slitte trappetrinn rundt hele banen, lagt av lange steiner med ulik lengde og tone. Det øverste går helt inn til muren.
function buildSteps(grp) {
  const r = makeRng(58), S = window.ArenaModels && window.ArenaModels.shapes, group = new THREE.Group();
  const tex = wornTex(), stone = new THREE.MeshStandardMaterial({ color: cold(0x35322c), map: tex, bumpMap: tex, bumpScale: 0.025, roughness: 0.95, vertexColors: true }), moss = [mat(0x3f5228), mat(0x4c6030)];
  shadeMat(stone, 1, 1, WALL_DARK);   // trinnene, der det meste av skyggen fra muren faller
  const slab = (x0, x1, z0, z1, y0, y1) => {
    const w = x1 - x0 - 0.03, d = z1 - z0 - 0.02, h = y1 - y0, g = S ? S.box(w, h, d, 0.035) : new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, u0 = r(), v0 = r(), k = 0.84 + r() * 0.3, warm = (r() - 0.4) * 0.07, c = [], uv = [], along = w > d;
    for (let i = 0; i < p.count; i++) { const up = n.getY(i) > 0.7, f = k * (up ? 1 : 0.55); c.push(f * (1 + warm), f, f * (1 - warm)); const a = along ? p.getX(i) : p.getZ(i), b = along ? p.getZ(i) : p.getX(i); uv.push(u0 + a / 2.4, v0 + (up ? b : p.getY(i) + 0.4) / 2.4); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, stone); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.rotation.set((r() - 0.5) * 0.012, (r() - 0.5) * 0.008, (r() - 0.5) * 0.008); m.castShadow = m.receiveShadow = true; group.add(m);
  };
  const row = (len, put) => { let a = 0; while (a < len - 0.01) { let l = 1.1 + r() * 1.3; if (len - a - l < 0.9) l = len - a; put(a, a + l); a += l; } };
  for (const k of [0, 1]) {
    const a = STAIR.at + STAIR.d * k, y1 = STAIR.h * (k + 1), y0 = y1 - STAIR.h - 0.04, bx = k ? WALL - 0.4 : a + STAIR.d + 0.08, bz = k ? WZ - 0.4 : a + STAIR.d + 0.08, jit = () => (r() - 0.5) * 0.012;
    for (const s of [0, 1]) {
      row(W + bx * 2, (p, q) => { const j = jit(); s ? slab(p - bx, q - bx, D + a, D + bz, y0, y1 + j) : slab(p - bx, q - bx, -bz, -a, y0, y1 + j); });      // kortsidene, med hjørnene
      row(D + a * 2, (p, q) => { const j = jit(); s ? slab(W + a, W + bx, p - a, q - a, y0, y1 + j) : slab(-bx, -a, p - a, q - a, y0, y1 + j); });           // langsidene
    }
    // litt mose i krokene mellom trinnene
    for (let i = 0; i < 40; i++) { const side = r() < 0.6, e = a - 0.04, o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), moss[i & 1]), t = r(); o.position.set(side ? (i % 4 < 2 ? -e : W + e) : t * W, STAIR.h * k + 0.01, side ? t * D : (i % 4 < 2 ? -e : D + e)); o.scale.set(side ? 0.5 : 1 + r() * 2, 0.35, side ? 1 + r() * 2 : 0.5); o.receiveShadow = true; group.add(o); }
  }
  grp.add(window.ArenaModels ? window.ArenaModels.mergeStatic(group) : group);
}
// ---------- Gulvet på banen ----------
// Hver bane har sitt eget steingulv (Aron 27.12): stjerne og skrå ruter, fiskebein eller ujevne steiner. Alt tegnes stein for stein på ett bilde som dekker hele banen,
// i samme varme, slitte stein som trinnene rundt, med litt slitasje. Rutene man plasserer i, tegnes for seg (se placeGrid).
const FLOORS = { open: 'star', pass: 'herring', river: 'stones' };
function floorCanvas(kind, M) {
  const FW = W + 2 * M, FD = D + 2 * M, phone = matchMedia('(pointer: coarse)').matches, px = Math.min(110, 4096 / FW, 4096 / FD, Math.sqrt((phone ? 5e6 : 1.2e7) / (FW * FD)));
  const c = document.createElement('canvas'), x = c.getContext('2d'), src = wornTex().image, r = makeRng(5), cx = W / 2, cz = D / 2, TAU = Math.PI * 2, JOINT = '#645d51', EVEN = 0.55;   // EVEN = hvor mye av fargeforskjellen mellom steinene som er igjen (Aron 27.12: jevnere)
  c.width = Math.round(FW * px); c.height = Math.round(FD * px); x.scale(c.width / FW, c.height / FD); x.translate(M, M); x.fillStyle = JOINT; x.fillRect(-M, -M, FW, FD);
  // sprekk: hakkete strek med lys kant ved siden av, tynnere mot enden, av og til med en grein. Går ut til begge sider fra punktet når both er satt
  const crack = (a, b, dir, len, e, wide, both) => {
    for (const d0 of both ? [dir, dir + Math.PI] : [dir]) {
      let X = a, Y = b, d = d0; const L = [[X, Y]], n = Math.ceil(len / 0.09);
      for (let i = 0; i < n; i++) { d += (e() - 0.5); d += (d0 - d) * 0.25; const l = 0.09 * (0.6 + e() * 0.8); X += Math.cos(d) * l; Y += Math.sin(d) * l; L.push([X, Y]); if (wide > 0.018 && e() < 0.07) crack(X, Y, d + (e() < 0.5 ? 0.9 : -0.9), len * 0.3, e, wide * 0.55, false); }
      for (const [o, color, k] of [[0.018, 'rgba(255,246,228,0.17)', 0.8], [0, 'rgba(14,9,5,0.6)', 1]]) for (let i = 0; i + 1 < L.length; i++) { x.strokeStyle = color; x.lineCap = 'round'; x.lineWidth = Math.max(0.008, wide * k * (1 - i / L.length * 0.75)); x.beginPath(); x.moveTo(L[i][0] + o, L[i][1] + o); x.lineTo(L[i + 1][0] + o, L[i + 1][1] + o); x.stroke(); }
    }
  };
  // én stein: P = hjørnene i meter, tone < 0 er mørkere og > 0 lysere, ang = retningen på mønsteret i steinen
  const stone = (P, tone = 0, ang = 0, gap = 0.022) => {
    let a = 0, b = 0, R = 0; for (const p of P) { a += p[0] / P.length; b += p[1] / P.length; } for (const p of P) R = Math.max(R, Math.hypot(p[0] - a, p[1] - b));
    const e = makeRng(1 + Math.floor(r() * 1e6)), jx = R < 2 ? (e() - 0.5) * 0.02 : 0, jy = R < 2 ? (e() - 0.5) * 0.02 : 0;   // en anelse skjevt lagt
    const Q = P.map(p => { const dx = p[0] - a, dy = p[1] - b, l = Math.hypot(dx, dy) || 1, k = Math.max(0, (l - gap * 1.3) / l); return [a + dx * k + jx, b + dy * k + jy]; });
    for (let n = e() < 0.14 ? 1 : e() < 0.03 ? 2 : 0; n > 0 && Q.length < 9; n--) {   // avslått hjørne
      const i = Math.floor(e() * Q.length), A = Q[(i + Q.length - 1) % Q.length], B = Q[i], E = Q[(i + 1) % Q.length], cut = V => { const k = Math.min(0.45, (0.06 + e() * 0.16) / Math.max(0.3, Math.hypot(V[0] - B[0], V[1] - B[1]))); return [B[0] + (V[0] - B[0]) * k, B[1] + (V[1] - B[1]) * k]; }, u = cut(A), w = cut(E);
      Q.splice(i, 1, u, [(u[0] + w[0]) / 2 + (a - B[0]) * 0.06 * e(), (u[1] + w[1]) / 2 + (b - B[1]) * 0.06 * e()], w);
    }
    const path = () => { x.beginPath(); Q.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); };
    x.save(); path(); x.clip();
    x.save(); x.translate(a, b); x.rotate(ang); const s = Math.min(src.width, 2 * R * src.width / 2.4); x.drawImage(src, r() * (src.width - s), r() * (src.height - s), s, s, -R, -R, 2 * R, 2 * R); x.restore();
    const v = tone * EVEN + (r() - 0.5) * 0.07; x.fillStyle = v < 0 ? `rgba(48,38,26,${Math.min(0.75, -v)})` : `rgba(255,246,228,${Math.min(0.6, v)})`; x.fillRect(a - R, b - R, 2 * R, 2 * R);
    for (let m = 0; m < 3; m++) if (e() < 0.28) { x.fillStyle = e() < 0.65 ? 'rgba(30,22,14,0.08)' : 'rgba(255,246,228,0.06)'; x.beginPath(); x.ellipse(a + (e() - 0.5) * R * 1.6, b + (e() - 0.5) * R * 1.6, R * (0.15 + e() * 0.4), R * (0.1 + e() * 0.25), e() * 3, 0, 7); x.fill(); }
    for (let m = 0; m < 5; m++) if (e() < 0.2) { x.fillStyle = 'rgba(18,12,7,0.45)'; x.beginPath(); x.arc(a + (e() - 0.5) * R * 1.6, b + (e() - 0.5) * R * 1.6, 0.012 + e() * 0.022, 0, 7); x.fill(); }
    if (R < 2.2 && e() < 0.12) crack(a + (e() - 0.5) * R, b + (e() - 0.5) * R, e() * TAU, R * 1.5, e, 0.03, true);
    for (const [o, color, w] of [[-0.012, 'rgba(20,14,8,0.24)', 0.05], [0.012, 'rgba(255,248,232,0.11)', 0.03]]) { x.save(); x.lineWidth = w; x.strokeStyle = color; x.translate(o, o); path(); x.stroke(); x.restore(); }
    x.restore();
  };
  const box = (a, b, w, h, t) => stone([[a, b], [a + w, b], [a + w, b + h], [a, b + h]], t);
  const row = (a, b, len, across, wide, t, l0 = 1.2) => { let p = 0; while (p < len - 0.01) { let l = l0 * (0.8 + r() * 0.5); if (len - p - l < l0 * 0.6) l = len - p; if (across) box(a + p, b, l, wide, t); else box(a, b + p, wide, l, t); p += l; } };
  const frame = (i, wide, t, l0) => { row(i, i, W - 2 * i, true, wide, t, l0); row(i, D - i - wide, W - 2 * i, true, wide, t, l0); row(i, i + wide, D - 2 * i - 2 * wide, false, wide, t, l0); row(W - i - wide, i + wide, D - 2 * i - 2 * wide, false, wide, t, l0); };
  const inside = (a, b, w, h, ang, f) => { x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); x.translate(a + w / 2, b + h / 2); x.rotate(ang); const R = Math.hypot(w, h) / 2; f(R, (i, j, l) => Math.abs(i) < R + l && Math.abs(j) < R + l); x.restore(); };
  if (kind === 'stones') {
    // ujevne steiner: tilfeldige punkter med ulik størrelse, og hver stein er området som er nærmest sitt punkt
    const pts = [], cell = new Map(), key = (i, j) => i + ',' + j, near = (a, b, n, f) => { const i0 = Math.floor(a / 1.5), j0 = Math.floor(b / 1.5); for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) for (const p of cell.get(key(i, j)) || []) if (f(p)) return true; return false; };
    for (let t = 0; t < 26 * FW * FD; t++) { const a = -M - 1 + r() * (FW + 2), b = -M - 1 + r() * (FD + 2), q = 0.62 + 0.75 * r() * r(); if (near(a, b, 1, p => Math.hypot(p[0] - a, p[1] - b) < (p[2] + q) * 0.625)) continue; const p = [a, b, q], k = key(Math.floor(a / 1.5), Math.floor(b / 1.5)); pts.push(p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p); }
    for (const p of pts) {
      let P = [[p[0] - 2, p[1] - 2], [p[0] + 2, p[1] - 2], [p[0] + 2, p[1] + 2], [p[0] - 2, p[1] + 2]];
      near(p[0], p[1], 2, q => {
        if (q === p) return false; const dx = q[0] - p[0], dy = q[1] - p[1], lim = (dx * dx + dy * dy + (p[2] * p[2] - q[2] * q[2]) * 0.5) / 2, side = v => (v[0] - p[0]) * dx + (v[1] - p[1]) * dy - lim, O = [];
        for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], a = side(A), b = side(B); if (a <= 0) O.push(A); if ((a < 0) !== (b < 0)) { const t = a / (a - b); O.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } }
        P = O; return P.length < 3;
      });
      if (P.length < 3) continue;
      const O = []; P.forEach((A, i) => { for (const V of [P[(i + P.length - 1) % P.length], P[(i + 1) % P.length]]) { const k = Math.min(0.3, 0.07 / (Math.hypot(V[0] - A[0], V[1] - A[1]) || 1)); O.push([A[0] + (V[0] - A[0]) * k, A[1] + (V[1] - A[1]) * k]); } });   // litt runde hjørner
      stone(O, -0.06 + (r() - 0.5) * 0.12, r() * 6, 0.02);
    }
  } else frame(-M, M, -0.05, 1.3);
  if (kind === 'star') {
    frame(0, 1, -0.42, 1.2); frame(1, 0.4, 0.1, 0.8);
    inside(1.4, 1.4, W - 2.8, D - 2.8, Math.PI / 4, (R, hit) => { const q = 1.25, n = Math.ceil(R / q) + 1; for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) if (hit(i * q, j * q, 2)) box(i * q, j * q, q, q, (i + j) & 1 ? -0.2 : 0.03); });
    x.fillStyle = JOINT; x.beginPath(); x.arc(cx, cz, 5.45, 0, 7); x.fill();
    const at = (a, R) => [cx + Math.cos(a) * R, cz + Math.sin(a) * R], ring = (r0, r1, n, tone) => { for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, P = []; for (let m = 0; m <= 4; m++) P.push(at(a + (b - a) * m / 4, r1)); for (let m = 4; m >= 0; m--) P.push(at(a + (b - a) * m / 4, r0)); stone(P, tone(k), a); } };
    ring(4.9, 5.4, 40, () => -0.42); ring(4.5, 4.9, 30, () => 0.12);
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, b = (k + 1) / 16 * TAU, m = (a + b) / 2; stone([at(a, 2), at(m, 4.5), at(b, 2)], k & 1 ? -0.1 : 0.12, a); stone([at(m, 4.5), at(b, 4.5), at(m + TAU / 16, 4.5), at(b, 2)], -0.36, a); }
    ring(1.5, 2, 20, () => 0.1); ring(0.55, 1.5, 10, k => (k & 1 ? -0.36 : -0.08)); ring(0, 0.55, 1, () => 0.08);
  } else if (kind === 'herring') {
    const g = 0.8, n = 3, q = 0.5, nx = 2 * A.perSide, pw = (W - g * (nx + 1)) / nx, ph = (D - g * 3) / 2; frame(0, g, -0.38, 1.2);
    for (let i = 0; i < nx; i++) {
      const a = g + i * (pw + g); if (i) row(a - g, g, D - 2 * g, false, g, -0.38); row(a, cz - g / 2, pw, true, g, -0.38);
      for (const b of [g, g * 2 + ph]) inside(a, b, pw, ph, Math.PI / 4, (R, hit) => { const N = Math.ceil(R / q) + n; for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) { if (!hit(i * q, j * q, 2)) continue; const d = (((i - j) % (2 * n)) + 2 * n) % (2 * n), X = i * q, Y = j * q; if (d === 0) box(X, Y, n * q, q, -0.04); else if (d === 2 * n - 1) stone([[X, Y], [X + q, Y], [X + q, Y + n * q], [X, Y + n * q]], -0.12, Math.PI / 2); } });
    }
    for (let i = 1; i < nx; i++) { const a = g / 2 + i * (pw + g); box(a - 1.1, cz - 1.1, 2.2, 2.2, 0.08); }
  }
  // slitasje på tvers av steinene: noen mørke flekker, lange sprekker, et par små hull med grus, og litt mose langs kantene
  const e = makeRng(41), big = W * D / 840, some = n => Math.round(n * big);
  for (let k = 0; k < some(11); k++) { const a = e() * W, b = e() * D, q = 0.8 + e() * 2.2, g = x.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, 'rgba(40,29,17,0.1)'); g.addColorStop(1, 'rgba(40,29,17,0)'); x.fillStyle = g; x.fillRect(a - q, b - q, 2 * q, 2 * q); }
  for (let k = 0; k < some(5); k++) crack(e() * W, e() * D, e() * TAU, 1.2 + e() * 2, e, 0.05, true);
  for (let k = 0; k < some(3); k++) {
    const a = e() * W, b = e() * D, q = 0.1 + e() * 0.13; x.fillStyle = 'rgba(34,25,16,0.9)'; x.beginPath(); for (let i = 0; i < 9; i++) { const t = i / 9 * TAU, z = q * (0.6 + e() * 0.7); x.lineTo(a + Math.cos(t) * z, b + Math.sin(t) * z * 0.8); } x.closePath(); x.fill();
    for (let i = 0; i < 9; i++) { const v = 120 + e() * 70 | 0; x.fillStyle = `rgb(${v},${v - 8},${v - 22})`; x.beginPath(); x.ellipse(a + (e() - 0.5) * q * 3, b + (e() - 0.5) * q * 3, 0.02 + e() * 0.035, 0.015 + e() * 0.025, e() * 3, 0, 7); x.fill(); }
    crack(a, b, e() * TAU, 0.6 + e() * 0.6, e, 0.035, true);
  }
  for (let k = 0; k < some(18); k++) { const a = e() < 0.65 ? (e() < 0.5 ? -0.4 + e() * 1.8 : W - 1.4 + e() * 1.8) : e() * W, b = e() * D; for (let i = 0; i < 26; i++) { x.fillStyle = e() < 0.5 ? 'rgba(74,88,44,0.34)' : 'rgba(58,72,34,0.34)'; x.beginPath(); x.arc(a + (e() - 0.5) * e() * 1.1, b + (e() - 0.5) * e() * 1.1, 0.015 + e() * 0.045, 0, 7); x.fill(); } }
  return c;
}
function buildField(grp) {
  const M = STAIR.at + 0.3, rv = riverAt(), FW = W + 2 * M, FD = D + 2 * M, tex = new THREE.CanvasTexture(floorCanvas(FLOORS[A.map] || 'stones', M)); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8;
  if (G.floorTex) G.floorTex.dispose(); G.floorTex = tex;   // bildet er stort, så det forrige frigjøres når banen bygges på nytt
  // flaten deles i små ruter med litt ulik lyshet, så gulvet ikke blir helt jevnt. Der elva går, er det ikke gulv.
  const cuts = (len, extra = []) => { const o = [-M, len + M, ...extra]; for (let i = 0; i <= len; i++) o.push(i); return o.sort((a, b) => a - b); }, xs = cuts(W), zs = cuts(D, rv ? [rv.z0, rv.z1] : []), pos = [], uv = [], col = [], nor = [];
  const vert = (x, z) => { const k = 1 + 0.03 * noise2(x * 1.5 + 11, z * 1.5 - 4); pos.push(x, 0.01, z); nor.push(0, 1, 0); uv.push((x + M) / FW, 1 - (z + M) / FD); col.push(k, k, k); };
  for (let a = 0; a + 1 < xs.length; a++) for (let b = 0; b + 1 < zs.length; b++) {
    if (zs[b + 1] - zs[b] < 1e-6 || (rv && zs[b] >= rv.z0 - 1e-6 && zs[b + 1] <= rv.z1 + 1e-6)) continue;
    const x0 = xs[a], x1 = xs[a + 1], z0 = zs[b], z1 = zs[b + 1]; vert(x0, z0); vert(x0, z1); vert(x1, z1); vert(x0, z0); vert(x1, z1); vert(x1, z0);
  }
  const g = new THREE.BufferGeometry(); for (const [n, v, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(v, k));
  const field = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: cold(0x35322c), map: tex, bumpMap: tex, bumpScale: 0.03, roughness: 0.95, vertexColors: true })); shadeMat(field.material, 1, FIELD_SHADE, WALL_DARK, true); field.receiveShadow = true; grp.add(field);
}
// Rutenettet man plasserer i (Aron 27.12): lyse streker med mørk kant, så de synes på alle gulv. Svakt mens du bygger, tydelig når du holder en unit, og bare på din halvdel.
function placeGrid(z0) {
  const g = new THREE.Group(), cols = A.cols * A.perSide, L = cols * C, H = A.rows * C;
  for (const [wide, color, strong, y] of [[0.1, 0x120d08, 0.26, 0.045], [0.04, 0xfff4dc, 0.5, 0.05]]) {
    const pos = [], quad = (a, b, c, d) => pos.push(a, y, b, a, y, d, c, y, d, a, y, b, c, y, d, c, y, b), h = wide / 2;
    for (let i = 0; i <= cols; i++) quad(i * C - h, z0, i * C + h, z0 + H); for (let j = 0; j <= A.rows; j++) quad(0, z0 + j * C - h, L, z0 + j * C + h);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false })); m.userData.strong = strong; m.renderOrder = 1; m.raycast = () => {}; g.add(m);
  }
  return g;
}
function showGrid(dt) {
  if (!G.grids) return; const hold = (G.sel || G.moving) && !G.ready;
  G.gridK = (G.gridK || 0) + ((hold ? 1 : 0.4) - (G.gridK || 0)) * Math.min(1, dt * 12);
  G.grids.forEach((g, s) => { g.visible = s === SIDE() && !G.ready; g.children.forEach(m => { m.material.opacity = m.userData.strong * G.gridK; }); });
}
// ---------- Hindringer på banen (Aron 25.12). Hvor de står, bestemmes av mapRects i battle.js ----------
const RUIN = { stone: [0x5e5a52, 0x6a655b, 0x534f48, 0x747064].map(cold), moss: [0x3f5228, 0x4c6030], dark: cold(0x35322d) };
// Ruinvegg: murte steiner i ujevn høyde, lavest der den er rast, med nedfalte blokker og mose
function buildRuin(grp, q0) {
  const q = { ...q0, x0: Math.max(-0.95, q0.x0), x1: Math.min(W + 0.95, q0.x1) }, edge = q0.x0 < 0 ? -1 : q0.x1 > W ? 1 : 0;   // edge: enden som står inntil sidemuren, er ikke rast
  const { Rig, shapes: S } = window.ArenaModels, R = new Rig(), r = makeRng(404 + edge), w = q.x1 - q.x0, cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, d = q.z1 - q.z0, pick = L => L[Math.floor(r() * L.length)];
  const H = 0.34, top = x => { const u = edge ? 0.5 + (edge < 0 ? x / w : 1 - x / w) / 2 : x / w; return 0.5 + 1.15 * Math.max(0, 1 - Math.pow(Math.abs(u - 0.5) * 2, 3)) * (0.62 + 0.38 * Math.sin(u * 17 + 1)) + (Math.abs(u - 0.64) < 0.07 ? -0.55 : 0); };
  R.add(S.box(w, 0.12, d, 0.02), 'matte', RUIN.dark, 0, 0.05, 0);
  for (let c = 0; c < 6; c++) for (let x = c % 2 ? -0.3 : 0; x < w - 0.05;) {
    const l = Math.min(w - x, 0.62 + r() * 0.5), a = Math.max(0, x), b = x + l; x = b; if (b - a < 0.2) continue;
    const m = (a + b) / 2, y = c * H; if (y + H * 0.6 > top(m) + (r() - 0.5) * 0.3 && c > 0) continue;
    const dd = d * (0.78 - c * 0.02) + (r() - 0.5) * 0.08; R.add(S.box(b - a - 0.03, H - 0.02, dd, 0.035), 'matte', pick(RUIN.stone), m - w / 2, y + H / 2, (r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.03, c && r() < 0.15 ? (r() - 0.5) * 0.1 : 0);
    if (r() < 0.3) R.add(S.ball(0.13, 7, 5), 'matte', pick(RUIN.moss), m - w / 2, y + H, (r() - 0.5) * dd * 0.8, 0, r() * 3, 0, 1.3 + r(), 0.3, 1);
  }
  // to knekte søyler i endene, og steiner som har rast ned langs foten
  for (const s of [-1, 1]) { if (s === edge) continue; const X = s * (w / 2 - 0.42), h = edge ? 1.5 : s < 0 ? 1.5 : 0.95; R.add(S.box(0.84, 0.2, 0.98, 0.04), 'matte', RUIN.stone[2], X, 0.12, 0).add(S.cyl(0.32, 0.36, h, 12), 'matte', RUIN.stone[1], X, 0.2 + h / 2, 0).add(S.rock(0.31, 4 + s, 0), 'matte', RUIN.stone[3], X, 0.2 + h, 0, 0, 0, 0, 1, 0.45, 1); }
  for (let i = 0; i < w * 3; i++) { const k = 0.07 + r() * 0.13; R.add(S.rock(k, i, 0), 'matte', pick(RUIN.stone), (r() - 0.5) * (w - 0.3), k * 0.5, (r() < 0.5 ? -1 : 1) * (d / 2 - 0.12 + r() * 0.12), r(), r() * 3, 0); }
  const g = R.bake().instance().root; g.position.set(cx, 0, cz); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); grp.add(g);
}
// Elv: vann litt lavere enn banen, steinkanter på begge sider og to trebroer
function buildRiver(grp, v) {
  const { Rig, shapes: S } = window.ArenaModels, R = new Rig(), r = makeRng(505), a = -1.25, b = W + 1.25, d = v.z1 - v.z0, zc = D / 2, pick = L => L[Math.floor(r() * L.length)];
  const tex = canvasTex(256, (x, n) => {   // rolige striper som glir med strømmen
    const q = makeRng(9); x.fillStyle = '#8f9a98'; x.fillRect(0, 0, n, n); x.lineCap = 'round';
    for (let i = 0; i < 70; i++) { const y = q() * n, l = 20 + q() * 90, X = q() * n, li = q() < 0.45; x.strokeStyle = li ? `rgba(235,245,240,${0.12 + q() * 0.25})` : `rgba(30,45,45,${0.1 + q() * 0.2})`; x.lineWidth = 1 + q() * 3; for (const o of [-n, 0, n]) { x.beginPath(); x.moveTo(X + o, y); x.quadraticCurveTo(X + o + l / 2, y + (q() - 0.5) * 8, X + o + l, y); x.stroke(); } }
  }, (b - a) / 6, d / 4);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(b - a, d + 0.3), new THREE.MeshStandardMaterial({ color: 0x36504e, map: tex, roughness: 0.35, metalness: 0.1 })); water.rotation.x = -Math.PI / 2; water.position.set(W / 2, -0.42, zc); water.receiveShadow = true; grp.add(water); G.water = tex;
  for (const s of [-1, 1]) {
    const z = s < 0 ? v.z0 : v.z1;
    for (let x = a; x < b - 0.05;) { const l = Math.min(b - x, 0.7 + r() * 0.8), j = (r() - 0.5) * 0.07; R.add(S.box(l - 0.03, 0.6, 0.34, 0.04), 'matte', pick(RUIN.stone), x + l / 2, -0.26 + j * 0.3, z + s * 0.02 + j, 0, (r() - 0.5) * 0.03); x += l; }   // kantsteiner
    for (let i = 0; i < W * 0.9; i++) { const k = 0.08 + r() * 0.16, x = a + r() * (b - a); R.add(S.rock(k, i, 0), 'matte', pick(RUIN.stone), x, -0.4, z - s * (0.25 + r() * 0.3), r(), r() * 3, 0); if (r() < 0.4) R.add(S.ball(0.12, 7, 5), 'matte', pick(RUIN.moss), a + r() * (b - a), 0.02, z + s * 0.04, 0, r() * 3, 0, 1.3 + r(), 0.3, 0.9); }
    // steinhvelv der elva går inn under muren
    R.add(S.box(0.3, 0.55, d + 0.2, 0.03), 'matte', RUIN.stone[2], s < 0 ? a + 0.12 : b - 0.12, -0.16, zc).add(S.box(0.1, 0.3, d * 0.62, 0.02), 'matte', 0x0d0f0f, s < 0 ? a + 0.25 : b - 0.25, -0.31, zc);
  }
  const wood = [0x5e4128, 0x6a4a2e, 0x523821, 0x70502f], bw = v.m.bridge, L = d + 1;
  for (const at of v.m.at) {
    const x = W * at; for (const s of [-1, -0.33, 0.33, 1]) R.add(S.box(0.2, 0.24, L, 0.02), 'matte', 0x3a281a, x + s * (bw / 2 - 0.25), -0.16, zc);
    const n = Math.round(L / 0.34); for (let i = 0; i < n; i++) R.add(S.box(bw - 0.04 + (r() - 0.5) * 0.12, 0.08, L / n - 0.03, 0.012), 'matte', pick(wood), x + (r() - 0.5) * 0.05, -0.005 + (r() - 0.5) * 0.012, zc - L / 2 + (i + 0.5) * L / n, 0, (r() - 0.5) * 0.012);
    for (const s of [-1, 1]) { const X = x + s * (bw / 2 + 0.02); for (let i = 0; i < 4; i++) R.add(S.box(0.16, 0.72, 0.16, 0.02), 'matte', 0x4a3320, X, 0.3, zc - L / 2 + 0.2 + i * (L - 0.4) / 3); R.add(S.box(0.1, 0.1, L, 0.015), 'matte', 0x5e4128, X, 0.56, zc); }
  }
  const g = R.bake().instance().root; g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); grp.add(g);
}
function buildObstacles(grp) {
  G.water = null; if (!window.ArenaModels) return;
  const v = riverAt(); if (v) buildRiver(grp, v); else for (const q of mapRects()) buildRuin(grp, q);
}
function buildWorld() {
  if (G.world && W === A.width && G.worldMap === A.map) return;   // samme bane som før: ingen grunn til å bygge den på nytt
  if (G.world) { scene.remove(G.world); G.world.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); }); }
  W = A.width; G.worldMap = A.map;
  // skyggene må dekke hele banen (2 mot 2 er dobbelt så bred)
  placeSun(1);
  const grp = G.world = new THREE.Group(); scene.add(grp);
  const land = new THREE.Group(); buildTerrain(land); dimOutside(land); grp.add(land);
  buildField(grp);
  // utplasseringssonene: rutenett, din nederst (blå kant), motstanderen øverst (rød kant). Vises bare i deploy (se frame)
  const marks = G.marks = new THREE.Group(); grp.add(marks);
  for (const side of [0, 1]) {
    const z0 = side === 0 ? D - A.rows * C : 0;
    if (!side) G.grids = []; const grid = placeGrid(z0); G.grids.push(grid); marks.add(grid);
    for (let k = 1; k < A.perSide; k++) { const sep = new THREE.Mesh(new THREE.PlaneGeometry(0.14, A.rows * C), new THREE.MeshBasicMaterial({ color: 0x2a2a2c })); sep.rotation.x = -Math.PI / 2; sep.position.set(k * A.cols * C, 0.054, z0 + A.rows * C / 2); marks.add(sep); }
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.12), new THREE.MeshBasicMaterial({ color: side ? 0xe0453a : 0x3d8bfd }));
    edge.rotation.x = -Math.PI / 2; edge.position.set(W / 2, 0.056, side ? A.rows * C : D - A.rows * C); marks.add(edge); G['edge' + side] = edge;
  }
  buildSteps(grp); buildObstacles(grp);
  // murer rundt hele banen: borgen står midt på hver kortside
  G.fires = [];
  for (const s of [0, 1]) {
    const col = s ? 0x6b130e : 0x143263, z = s ? -WZ : D + WZ;
    for (const [k, part] of [['fort', 'keep'], ['wall', 'wall']]) { const o = G[k + s] = fortress(col, W, part, s ? Math.PI : 0); o.position.set(W / 2, TOP, z); o.rotation.y = s ? Math.PI : 0; grp.add(o); }
    for (const q of [-1, 1]) G.fires.push({ x: W / 2 + q * 0.75, y: 1.88 + TOP, z: s ? 0.98 - WZ : D + WZ - 0.98, s: 0.7 });   // faklene ved porten
    const side = fortress(0x4a4440, D + WZ * 2, 'side'); const sx = WALL - (0.9 - SIDE_T) / 2; side.position.set(s ? W + sx : -sx, TOP, D / 2);   // innsiden av muren står der den sto, så trinnene går helt inn til den
    side.rotation.y = s ? Math.PI / 2 : -Math.PI / 2; grp.add(side); side.updateMatrixWorld(true);
    for (const p of side.userData.torches) { const v = side.localToWorld(p.clone()); G.fires.push({ x: v.x, y: v.y, z: v.z, s: 0.75 * TORCH }); }
  }
  // flagg på langsidemurene: hver halvdel har fargen til laget som eier den
  const poles = new THREE.Group(); for (const s of [0, 1]) for (const [x, d, h, w] of s ? [[-WALL, 7.5, 1.35, 0.8], [W + WALL, 14.5, 2.1, 1.35]] : [[-WALL, 15, 2.2, 1.45], [W + WALL, 6, 1.45, 0.9]]) flagPole(poles, G['wall' + s].userData.cloth, x, TOP + SIDE_WALL + 0.1, D / 2 + (s ? -d : d), h, w);   // få flagg i ulik størrelse (Aron 26.12)
  poles.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); grp.add(window.ArenaModels ? window.ArenaModels.mergeStatic(poles) : poles);
  const nature = new THREE.Group(); buildNature(nature); buildCamps(nature); grp.add(nature);
  dimOutside(nature); if (window.ArenaModels) window.ArenaModels.mergeStatic(nature);
  if (SHOW_MIST) buildMist(grp);
}
buildWorld();

const hover = new THREE.Mesh(new THREE.PlaneGeometry(C * 0.94, C * 0.94), new THREE.MeshBasicMaterial({ color: 0x7fe08a, transparent: true, opacity: 0.45, depthWrite: false }));
hover.rotation.x = -Math.PI / 2; hover.visible = false; scene.add(hover);
const rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
rangeRing.rotation.x = -Math.PI / 2; rangeRing.visible = false; scene.add(rangeRing);
// Catapult: rød ring som viser hvor nære den ikke kan skyte
const minRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: 0xff5040, transparent: true, opacity: 0.7, depthWrite: false })); rangeRing.add(minRing);
function sizeRings(type, rng) { const m = DATA.units[type].minRange || 0; rangeRing.scale.setScalar(rng + 0.3); minRing.visible = m > 0; if (m) minRing.scale.setScalar(m / (rng + 0.3)); }

// ---------- Ikoner for damage type (tegnet på canvas) ----------
const SHOW_TYPE_ICONS = false;   // små ikoner for damage-type over figurene (fjernet av Aron 23.12)
const iconTex = {};
function makeIcon(type) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(20,16,12,.85)'; x.beginPath(); x.roundRect(4, 4, 56, 56, 12); x.fill();
  x.strokeStyle = CSSC[type]; x.fillStyle = CSSC[type]; x.lineWidth = 6; x.lineCap = 'round';
  if (type === 'Slashing' || type === 'Physical') { x.beginPath(); x.moveTo(18, 46); x.lineTo(46, 18); x.moveTo(26, 50); x.lineTo(50, 26); x.stroke(); }
  else if (type === 'Piercing') { x.beginPath(); x.moveTo(16, 48); x.lineTo(44, 20); x.stroke(); x.beginPath(); x.moveTo(50, 14); x.lineTo(34, 18); x.lineTo(46, 30); x.closePath(); x.fill(); }
  else { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 9 : 21; x.lineTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr); } x.closePath(); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
['Slashing', 'Piercing', 'Spell', 'Physical'].forEach(t => iconTex[t] = makeIcon(t));

// ---------- Levels: én liten gul stjerne per level over 1 (Aron 25.12): level 1 har ingen, level 4 har tre ----------
const rankArt = [], rankMats = [], STAR_GAP = 0.84;   // avstand mellom stjernene, som andel av bredden på én
const starsWide = n => 1 + (n - 1) * STAR_GAP;
function rankCanvas(stars) {
  if (rankArt[stars]) return rankArt[stars];
  const S = 64, c = document.createElement('canvas'); c.width = Math.ceil(S * starsWide(stars)); c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#ffe31a';
  for (let k = 0; k < stars; k++) {
    x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 12.5 : 29; x.lineTo(S / 2 + k * S * STAR_GAP + Math.cos(a) * q, S / 2 + 2 + Math.sin(a) * q); } x.fill();
  }
  return rankArt[stars] = c;
}
function rankMat(stars) {
  if (!rankMats[stars]) { const t = new THREE.CanvasTexture(rankCanvas(stars)); t.encoding = THREE.sRGBEncoding; rankMats[stars] = new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }); }
  return rankMats[stars];
}
const rankImg = level => level > 1 ? `<img class="rk" alt="" src="${rankCanvas(level - 1).toDataURL()}">` : '';
function textSprite(txt, color) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const x = c.getContext('2d');
  x.font = 'bold 40px "Barlow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.7)'; x.strokeText(txt, 64, 32); x.fillStyle = color; x.fillText(txt, 64, 32);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(1.2, 0.6, 1); s.renderOrder = 10; return s;
}

// ---------- Modeller ----------
// MODELS: legg inn ekte modeller her senere, nøkkel = model-id fra DATA (f.eks. 'shieldbearer').
// En funksjon som returnerer en THREE.Object3D med føttene i origo og 1 rute = 1 meter.
// Finnes ingen modell for id-en, brukes placeholder automatisk.
const MODELS = {};

const geo = {
  Heavy: new THREE.BoxGeometry(0.62, 0.7, 0.62),
  Medium: new THREE.CylinderGeometry(0.3, 0.32, 0.78, 16),
  Light: new THREE.CapsuleGeometry(0.24, 0.38, 4, 12)
};
const geoY = { Heavy: 0.35, Medium: 0.39, Light: 0.43 };
const darkMat = mat(0x2a2420), steelMat = mat(0x5c6470, { metalness: 0.4, roughness: 0.5 }), woodMat = mat(0x6b4a2c);

function accessory(type, grp) {
  const add = (g, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; o.rotation.z = rz; o.castShadow = true; grp.add(o); return o; };
  switch (type) {
    case 'shieldbearer': add(new THREE.BoxGeometry(0.62, 0.62, 0.08), steelMat, 0, 0.42, 0.38); break;
    case 'crossbowman': add(new THREE.BoxGeometry(0.6, 0.06, 0.08), woodMat, 0, 0.55, 0.36); add(new THREE.BoxGeometry(0.07, 0.07, 0.4), woodMat, 0, 0.55, 0.3); break;
    case 'mortar': add(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 10), steelMat, 0, 0.85, 0.12, 0.5); break;
    case 'priest': add(new THREE.ConeGeometry(0.16, 0.45, 8), mat(0xf4f0e6), 0, 1.05, 0); break;
    case 'cannon': add(new THREE.CylinderGeometry(0.15, 0.18, 0.8, 12), steelMat, 0, 0.55, 0.45, Math.PI / 2); add(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 8), darkMat, -0.18, 0.9, -0.1); break;
  }
}

function placeholder(e) {
  const grp = new THREE.Group();
  const body = new THREE.Group(); grp.add(body);
  let bodyMat = mat(COLORS[e.armor], { transparent: true });
  if (e.team === 'e') bodyMat = mat(new THREE.Color(COLORS[e.armor]).multiplyScalar(0.72), { transparent: true });
  if (e.type === 'watchtower') {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 1.5, 8), bodyMat); tw.position.y = 0.75; tw.castShadow = true; body.add(tw);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.18, 8), woodMat); top.position.y = 1.55; top.castShadow = true; body.add(top);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.45, 8), mat(0x2f5fa8)); roof.position.y = 1.95; body.add(roof);
  } else {
    const m = new THREE.Mesh(geo[e.armor], bodyMat); m.position.y = geoY[e.armor]; m.castShadow = true; body.add(m);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.06), darkMat); visor.position.set(0, geoY[e.armor] * 1.45, e.armor === 'Heavy' ? 0.32 : 0.28); body.add(visor);
    if (e.team === 'u') accessory(e.type, body);
  }
  if (e.flying) {
    const wingM = mat(0xe8e2d6, { transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.3), wingM); w.position.set(s * 0.45, 0.5, 0); body.add(w); body['wing' + s] = w; }
  }
  if (e.boss) {
    for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 5), mat(0xf2c14e, { metalness: 0.6, roughness: 0.3 })); const a = k / 5 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.2, 0.95, Math.sin(a) * 0.2); body.add(sp); }
  }
  if (e.charge) { for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), mat(0xeee6d0)); h.position.set(s * 0.18, 0.62, 0.3); h.rotation.x = Math.PI / 2.4; body.add(h); } }
  return grp;
}

// Shieldbearer: fotsoldat med hjelm, sverd og skjold (laget av enkle former).
MODELS.shieldbearer = e => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const steel = mat(0xaab3c0, { metalness: 0.55, roughness: 0.4 }), cloth = mat(0x2f5fa8), skin = mat(0xe0b08a);
  const goldM = mat(0xe0b040, { metalness: 0.6, roughness: 0.35 }), leather = mat(0x5a3d24);
  const add = (parent, geom, m, x, y, z) => { const o = new THREE.Mesh(geom, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  // bein og støvler
  for (const s of [-1, 1]) { add(body, new THREE.BoxGeometry(0.13, 0.3, 0.14), steel, s * 0.09, 0.15, 0); add(body, new THREE.BoxGeometry(0.15, 0.07, 0.2), leather, s * 0.09, 0.035, 0.02); }
  // overkropp: brynje og blå våpenkjortel
  add(body, new THREE.BoxGeometry(0.34, 0.34, 0.22), steel, 0, 0.47, 0);
  add(body, new THREE.BoxGeometry(0.26, 0.4, 0.03), cloth, 0, 0.42, 0.12);
  add(body, new THREE.BoxGeometry(0.36, 0.05, 0.24), leather, 0, 0.32, 0);
  for (const s of [-1, 1]) add(body, new THREE.SphereGeometry(0.09, 10, 8), steel, s * 0.2, 0.62, 0);
  // hode og hjelm med nesebeskytter og fjærbusk
  add(body, new THREE.SphereGeometry(0.1, 12, 10), skin, 0, 0.76, 0.01);
  const helm = add(body, new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), steel, 0, 0.78, 0);
  helm.scale.set(1, 1.05, 1.05);
  add(body, new THREE.BoxGeometry(0.03, 0.09, 0.03), steel, 0, 0.75, 0.12);
  add(body, new THREE.BoxGeometry(0.03, 0.08, 0.2), mat(0xc8372d), 0, 0.92, -0.01);
  // venstre arm med skjold
  add(body, new THREE.BoxGeometry(0.09, 0.26, 0.09), steel, -0.23, 0.48, 0.05);
  const shield = new THREE.Group(); shield.position.set(-0.27, 0.45, 0.17); body.add(shield);
  const sh = add(shield, new THREE.CylinderGeometry(0.21, 0.21, 0.04, 20), cloth, 0, 0, 0); sh.rotation.set(Math.PI / 2, 0, 0); sh.rotation.order = 'YXZ'; sh.rotation.y = -0.35;
  const rim = add(shield, new THREE.TorusGeometry(0.21, 0.02, 6, 24), steel, 0, 0, 0); rim.rotation.y = -0.35;
  const boss = add(shield, new THREE.SphereGeometry(0.05, 10, 8), goldM, 0.01, 0, 0.03);
  // høyre arm med sverd, svinges ved angrep
  const arm = new THREE.Group(); arm.position.set(0.23, 0.6, 0.02); body.add(arm);
  add(arm, new THREE.BoxGeometry(0.09, 0.26, 0.09), steel, 0, -0.12, 0);
  const sword = new THREE.Group(); sword.position.set(0, -0.24, 0.06); sword.rotation.x = Math.PI / 2.3; arm.add(sword);
  add(sword, new THREE.BoxGeometry(0.035, 0.08, 0.035), leather, 0, -0.02, 0);
  add(sword, new THREE.BoxGeometry(0.16, 0.025, 0.04), goldM, 0, 0.03, 0);
  add(sword, new THREE.BoxGeometry(0.06, 0.5, 0.02), mat(0xe6ebf0, { metalness: 0.8, roughness: 0.2 }), 0, 0.29, 0);
  body.scale.setScalar(1.3);
  g.userData.swing = arm; g.userData.body = body; g.userData.anim = 'sword';
  return g;
};

// ---------- Menneskefigurer (units og wave-enemies) ----------
// Felles byggekloss: en figur med bein, kropp, hode og to armer. Våpen festes i høyre hånd.
const GC = {};
const gb = (w, h, d) => GC['b' + w + h + d] || (GC['b' + w + h + d] = new THREE.BoxGeometry(w, h, d));
const gs = (r, a = 12, b = 10) => GC['s' + r + a + b] || (GC['s' + r + a + b] = new THREE.SphereGeometry(r, a, b));
const gc = (rt, rb, h, n = 10) => GC['c' + rt + rb + h + n] || (GC['c' + rt + rb + h + n] = new THREE.CylinderGeometry(rt, rb, h, n));
const gk = (r, h, n = 10) => GC['k' + r + h + n] || (GC['k' + r + h + n] = new THREE.ConeGeometry(r, h, n));
const ARMOR_MAT = {
  Heavy: () => mat(0xaab3c0, { metalness: 0.55, roughness: 0.4 }),
  Medium: () => mat(0x8a5a32),
  Light: () => mat(0xd9c9a0)
};
const MAGIC_GLOW = () => mat(0xb89cff, { emissive: 0x7b4dff, emissiveIntensity: 0.9 });
function put(parent, geom, m, x, y, z, shadow) { const o = new THREE.Mesh(geom, m); o.position.set(x, y, z); if (shadow) o.castShadow = true; parent.add(o); return o; }

function humanoid(o) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const armorM = ARMOR_MAT[o.armor](), team = mat(o.team), skin = mat(0xe0b08a), dark = mat(0x3a2a1c);
  for (const s of [-1, 1]) { put(body, gb(0.13, 0.3, 0.14), armorM, s * 0.09, 0.15, 0); put(body, gb(0.15, 0.07, 0.2), dark, s * 0.09, 0.035, 0.02); }
  if (o.robe) { const r = put(body, gk(0.27, 0.5, 12), team, 0, 0.3, 0, true); r.scale.set(1, 1, 0.85); }
  put(body, gb(0.34, 0.34, 0.22), armorM, 0, 0.47, 0, true);
  put(body, gb(0.26, 0.4, 0.03), team, 0, 0.42, 0.12);
  put(body, gb(0.36, 0.05, 0.24), dark, 0, 0.32, 0);
  if (o.armor === 'Heavy') for (const s of [-1, 1]) put(body, gs(0.09), armorM, s * 0.2, 0.62, 0);
  put(body, gs(0.1), skin, 0, 0.76, 0.01);
  // hodeplagg
  if (o.head === 'helm') { const h = put(body, new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), armorM, 0, 0.78, 0); h.scale.set(1, 1.05, 1.05); put(body, gb(0.03, 0.09, 0.03), armorM, 0, 0.75, 0.12); }
  else if (o.head === 'hood') { const h = put(body, gs(0.125), team, 0, 0.79, -0.015); h.scale.set(1, 1.05, 1); put(body, gk(0.07, 0.12, 8), team, 0, 0.9, -0.06).rotation.x = -0.5; }
  else if (o.head === 'cap') { put(body, gc(0.12, 0.12, 0.06, 12), team, 0, 0.85, 0); put(body, gb(0.02, 0.16, 0.02), mat(0xf4f0e6), 0.08, 0.93, -0.03).rotation.z = -0.4; }
  else if (o.head === 'mitre') { put(body, gk(0.1, 0.24, 8), mat(0xf4f0e6), 0, 0.93, 0); put(body, gb(0.2, 0.03, 0.2), mat(0xe0b040), 0, 0.84, 0); }
  else if (o.head === 'goggles') { put(body, gb(0.2, 0.05, 0.05), mat(0x2a2420), 0, 0.79, 0.09); for (const s of [-1, 1]) put(body, gc(0.035, 0.035, 0.03, 8), mat(0x9fd8ff, { emissive: 0x204060 }), s * 0.05, 0.79, 0.12).rotation.x = Math.PI / 2; put(body, gs(0.105), dark, 0, 0.8, -0.01).scale.set(1, 0.7, 1); }
  else { put(body, gs(0.105), mat(o.hair || 0x4a3020), 0, 0.81, -0.015).scale.set(1, 0.75, 1); }
  if (o.horns) for (const s of [-1, 1]) { const h = put(body, gk(0.035, 0.18, 6), mat(0xeee6d0), s * 0.12, 0.88, 0); h.rotation.z = -s * 0.7; }
  if (o.crown) for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; put(body, gk(0.03, 0.1, 5), mat(0xf2c14e, { metalness: 0.6, roughness: 0.3 }), Math.cos(a) * 0.09, 0.93, Math.sin(a) * 0.09); }
  // armer
  const armL = new THREE.Group(); armL.position.set(-0.23, 0.6, 0.02); body.add(armL);
  put(armL, gb(0.09, 0.26, 0.09), armorM, 0, -0.12, 0);
  const armR = new THREE.Group(); armR.position.set(0.23, 0.6, 0.02); body.add(armR);
  put(armR, gb(0.09, 0.26, 0.09), armorM, 0, -0.12, 0);
  const hand = new THREE.Group(); hand.position.set(0, -0.24, 0.06); armR.add(hand);
  weapon(o.weapon, hand, armL);
  if (o.shield) { const sh = new THREE.Group(); sh.position.set(-0.27, 0.45, 0.17); body.add(sh); put(sh, gc(0.17, 0.17, 0.04, 16), team, 0, 0, 0).rotation.x = Math.PI / 2; put(sh, gs(0.04), mat(0xe0b040), 0, 0, 0.03); }
  if (o.wings) for (const s of [-1, 1]) { const w = put(body, gb(0.5, 0.03, 0.22), mat(0xf4f0e6, { side: THREE.DoubleSide }), s * 0.3, 0.6, -0.15); w.rotation.y = s * 0.3; body['wing' + s] = w; }
  g.userData.swing = armR;
  g.userData.body = body; g.userData.armL = armL; g.userData.hand = hand;
  // sverd og øks får ekte hugg-animasjon, tohåndssverdet et tungt hugg ovenfra
  if (o.weapon === 'sword' || o.weapon === 'axe' || o.weapon === 'flail' || o.weapon === 'club') g.userData.anim = 'sword';
  if (o.weapon === 'flail') g.userData.flail = hand.userData.flail;
  else if (o.weapon === 'greatsword') g.userData.anim = 'great';
  return g;
}

function weapon(kind, hand, armL) {
  const wood = mat(0x6b4a2c), steelW = mat(0xe6ebf0, { metalness: 0.8, roughness: 0.2 }), goldM = mat(0xe0b040, { metalness: 0.6, roughness: 0.35 });
  const w = new THREE.Group(); hand.add(w);
  if (kind === 'sword') { w.rotation.x = Math.PI / 2.3; put(w, gb(0.035, 0.08, 0.035), wood, 0, -0.02, 0); put(w, gb(0.16, 0.025, 0.04), goldM, 0, 0.03, 0); put(w, gb(0.06, 0.5, 0.02), steelW, 0, 0.29, 0); }
  else if (kind === 'axe') { w.rotation.x = Math.PI / 2.3; put(w, gb(0.035, 0.55, 0.035), wood, 0, 0.18, 0); put(w, gb(0.03, 0.16, 0.18), steelW, 0, 0.4, 0.08); }
  else if (kind === 'spear') { w.rotation.x = Math.PI / 2.1; put(w, gc(0.02, 0.02, 0.9, 6), wood, 0, 0.2, 0); put(w, gk(0.045, 0.16, 6), steelW, 0, 0.72, 0); }
  else if (kind === 'bow') { w.rotation.x = Math.PI / 2; const b = put(w, new THREE.TorusGeometry(0.24, 0.018, 5, 14, Math.PI), wood, 0, 0.05, 0.05); b.rotation.set(0, Math.PI / 2, Math.PI / 2); }
  else if (kind === 'crossbow') { w.rotation.x = Math.PI / 2; put(w, gb(0.05, 0.4, 0.06), wood, 0, 0.15, 0); put(w, gb(0.42, 0.03, 0.04), steelW, 0, 0.3, 0); }
  else if (kind === 'staff') { put(w, gc(0.022, 0.022, 0.95, 6), wood, 0, 0.18, 0.02); put(w, gs(0.07), MAGIC_GLOW(), 0, 0.68, 0.02); }
  else if (kind === 'holy') { put(w, gc(0.022, 0.022, 0.95, 6), goldM, 0, 0.18, 0.02); put(w, gb(0.16, 0.03, 0.03), goldM, 0, 0.58, 0.02); put(w, gs(0.06), MAGIC_GLOW(), 0, 0.68, 0.02); }
  else if (kind === 'greatsword') { w.rotation.x = Math.PI / 2.6; w.rotation.z = 0.5; put(w, gb(0.045, 0.2, 0.045), wood, 0, -0.04, 0); put(w, gb(0.26, 0.035, 0.05), goldM, 0, 0.07, 0); put(w, gb(0.085, 0.82, 0.025), steelW, 0, 0.5, 0); put(w, gs(0.035), goldM, 0, -0.15, 0); }
  else if (kind === 'flail') {
    // flail: skaft, kjetting av små ledd og en piggkule som henger og dingler
    w.rotation.x = Math.PI / 2.3; put(w, gb(0.04, 0.3, 0.04), wood, 0, 0.1, 0); put(w, gb(0.07, 0.04, 0.07), steelW, 0, 0.26, 0);
    const chain = new THREE.Group(); chain.position.set(0, 0.28, 0); w.add(chain); const iron = mat(0x5a5a60, { metalness: 0.7, roughness: 0.4 });
    for (let k = 0; k < 4; k++) put(chain, new THREE.TorusGeometry(0.025, 0.008, 4, 8), iron, 0, 0.04 + k * 0.045, 0).rotation.y = k * 1.57;
    const ball = new THREE.Group(); ball.position.set(0, 0.25, 0); chain.add(ball); put(ball, gs(0.075, 10, 8), iron, 0, 0, 0);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, sp = put(ball, gk(0.02, 0.07, 4), steelW, Math.cos(a) * 0.08, (k % 2 - 0.5) * 0.06, Math.sin(a) * 0.08); sp.rotation.set(Math.sin(a) * 1.57, 0, -Math.cos(a) * 1.57); }
    hand.userData.flail = chain;
  }
  else if (kind === 'club') {
    // kølle: tykk trestokk som blir bredere mot toppen, med jernpigger
    w.rotation.x = Math.PI / 2.3; put(w, gc(0.035, 0.03, 0.22, 7), mat(0x4a3020), 0, 0.0, 0);
    put(w, gc(0.1, 0.05, 0.5, 8), wood, 0, 0.34, 0);
    const iron = mat(0x6a6a70, { metalness: 0.6, roughness: 0.4 });
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, sp = put(w, gk(0.025, 0.08, 4), iron, Math.cos(a) * 0.09, 0.45 + (k % 2) * 0.08, Math.sin(a) * 0.09); sp.rotation.set(Math.sin(a) * 1.57, 0, -Math.cos(a) * 1.57); }
  }
  else if (kind === 'wrench') { w.rotation.x = Math.PI / 2.3; put(w, gb(0.04, 0.35, 0.04), steelW, 0, 0.12, 0); put(w, gb(0.12, 0.05, 0.04), steelW, 0, 0.3, 0); }
}

const BLUE = 0x2f5fa8, RED = 0xb8322a;

// Ranger (id crossbowman): skytter med hette, langbue og pilkogger
MODELS.crossbowman = () => { const g = humanoid({ armor: 'Medium', team: BLUE, head: 'hood', weapon: 'bow' }); const q = put(g.userData.body, gc(0.06, 0.06, 0.3, 8), mat(0x5a3d24), -0.08, 0.55, -0.14); q.rotation.z = 0.3; g.userData.body.scale.setScalar(1.3); return g; };
MODELS.priest = () => { const g = humanoid({ armor: 'Light', team: 0xf4f0e6, head: 'mitre', weapon: 'holy', robe: true }); g.userData.body.scale.setScalar(1.3); return g; };
MODELS.mortar = () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const man = humanoid({ armor: 'Heavy', team: BLUE, head: 'helm', weapon: 'none' }); man.position.set(0.18, 0, -0.22); body.add(man);
  const base = put(body, gb(0.4, 0.12, 0.4), mat(0x6b4a2c), -0.12, 0.06, 0.12, true);
  const tube = put(body, gc(0.11, 0.14, 0.42, 12), mat(0x4a4f58, { metalness: 0.5, roughness: 0.45 }), -0.12, 0.3, 0.16, true); tube.rotation.x = 0.45;
  g.userData.swing = man.userData.swing; g.userData.recoil = tube;
  body.scale.setScalar(1.2); return g;
};
MODELS.greatsword = () => {
  const g = humanoid({ armor: 'Heavy', team: BLUE, head: 'helm', weapon: 'greatsword', horns: false });
  const body = g.userData.body;
  put(body, gb(0.04, 0.03, 0.22), mat(0xc8372d), 0, 0.92, -0.01);   // hjelmbusk
  // venstre arm holder også rundt skaftet
  body.children.forEach(c => { if (c.isGroup && c.position.x < -0.2 && c.position.y > 0.55) c.rotation.set(-0.9, 0, -0.5); });
  body.scale.setScalar(1.35);
  return g;
};
MODELS.watchtower = () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const stone = mat(0xb9ad98), wood = mat(0x6b4a2c);
  put(body, gc(0.36, 0.44, 1.4, 8), stone, 0, 0.7, 0, true);
  for (let k = 0; k < 4; k++) put(body, gb(0.46, 0.05, 0.05), mat(0x9a8f7c), 0, 0.3 + k * 0.32, 0).rotation.y = k * 0.8;
  put(body, gc(0.52, 0.48, 0.14, 8), wood, 0, 1.45, 0, true);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; put(body, gb(0.06, 0.4, 0.06), wood, Math.cos(a) * 0.46, 1.7, Math.sin(a) * 0.46); }
  put(body, gk(0.62, 0.45, 8), mat(BLUE), 0, 2.12, 0, true);
  const man = humanoid({ armor: 'Medium', team: BLUE, head: 'cap', weapon: 'crossbow' }); man.position.y = 1.52; man.scale.setScalar(0.75); body.add(man);
  g.userData.swing = man.userData.swing;
  return g;
};

// ---------- Wildwood: dyr og naturånder ----------
// Firbeint dyr: kropp, fire bein, hode (svinges ved angrep), ører og hale.
function quadruped(o) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const fur = mat(o.color), dark = mat(o.dark || 0x2a2018);
  const L = o.len, H = o.height, W = o.width;
  const torso = put(body, gs(0.5, 14, 10), fur, 0, H + o.bodyH * 0.5, 0, true); torso.scale.set(W, o.bodyH, L);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    put(body, gc(o.leg, o.leg * 0.85, H + 0.05, 6), fur, sx * W * 0.3, (H + 0.05) / 2, sz * L * 0.3, true);
    put(body, gb(o.leg * 2, 0.05, o.leg * 2.4), dark, sx * W * 0.3, 0.025, sz * L * 0.3 + 0.02);
  }
  const head = new THREE.Group(); head.position.set(0, H + o.bodyH * 0.75, L * 0.48); body.add(head);
  const hd = put(head, gs(o.head, 12, 10), fur, 0, 0, 0.04, true); hd.scale.set(1, 0.9, 1.05);
  put(head, gb(o.head * 0.9, o.head * 0.7, o.snout), mat(o.snoutColor || o.color), 0, -o.head * 0.25, o.head * 0.7 + o.snout * 0.3);
  put(head, gs(o.head * 0.22, 8, 6), dark, 0, -o.head * 0.1, o.head * 0.75 + o.snout * 0.75);
  for (const s of [-1, 1]) {
    put(head, gs(o.head * 0.14, 8, 6), mat(o.eye || 0xf2e27a, { emissive: o.eye || 0x8a7a10, emissiveIntensity: 0.6 }), s * o.head * 0.42, o.head * 0.25, o.head * 0.75);
    if (o.ears === 'round') put(head, gs(o.head * 0.3, 8, 6), fur, s * o.head * 0.65, o.head * 0.75, -0.02);
    else { const e = put(head, gk(o.head * 0.28, o.head * 0.8, 6), fur, s * o.head * 0.5, o.head * 0.95, -0.02); e.rotation.z = -s * 0.25; }
  }
  if (o.tail) { const t = put(body, gk(o.tail, o.tail * 5, 6), fur, 0, H + o.bodyH * 0.6, -L * 0.55); t.rotation.x = -2.1; }
  g.userData.swing = head; g.userData.swingAmt = 0.45; g.userData.body = body; g.userData.head = head;
  return g;
}
// Liten blå klut rundt halsen viser at dyret er ditt.
function teamCollar(g, y, z, r) { const c = put(g.userData.body, new THREE.TorusGeometry(r, 0.035, 6, 16), mat(BLUE), 0, y, z); c.rotation.x = Math.PI / 2.4; }

MODELS.barkbear = () => {
  const g = quadruped({ color: 0x5b3a22, dark: 0x2a1a10, snoutColor: 0x8a6440, len: 0.95, width: 0.62, height: 0.22, bodyH: 0.5, leg: 0.09, head: 0.2, snout: 0.16, ears: 'round', tail: 0 });
  const body = g.userData.body, bark = mat(0x3d2716), moss = mat(0x4f8a3a);
  // barkplater og mose på ryggen
  for (let k = 0; k < 5; k++) { const p = put(body, gb(0.22, 0.06, 0.2), k % 2 ? moss : bark, (k % 2 ? 0.08 : -0.1), 0.72 + (k % 3) * 0.02, -0.3 + k * 0.15, true); p.rotation.set(0.2, k, 0.15 * (k % 2 ? 1 : -1)); }
  for (const s of [-1, 1]) put(body, gk(0.035, 0.12, 5), mat(0xd8cfb8), s * 0.09, 0.5, 0.8).rotation.x = Math.PI / 2;
  teamCollar(g, 0.62, 0.38, 0.2);
  body.scale.setScalar(1.15);
  return g;
};
MODELS.wolf = () => {
  const g = quadruped({ color: 0x8c8f94, dark: 0x3a3c40, snoutColor: 0xb8b8b0, len: 0.8, width: 0.34, height: 0.28, bodyH: 0.3, leg: 0.05, head: 0.13, snout: 0.16, ears: 'pointy', tail: 0.05, eye: 0xffd24a });
  teamCollar(g, 0.55, 0.3, 0.12);
  g.userData.body.scale.setScalar(1.1);
  return g;
};
// Berserker: grønn ork med støttenner, bar overkropp med skulderplate, en øks i hver hånd
MODELS.berserker = () => {
  const g = humanoid({ armor: 'Medium', team: BLUE, head: 'bare', hair: 0x1a1410, weapon: 'axe' });
  const b = g.userData.body, orc = mat(0x5f8a3a), tusk = mat(0xf0e6c8), war = mat(0xa82a20);
  // hudfarge: bytt menneskehud til orkegrønn
  g.traverse(o => { if (o.isMesh && o.material.color && o.material.color.getHex() === 0xe0b08a) o.material = orc; });
  // bare armer og overkropp i orkegrønt (skinnbukser beholdes)
  [g.userData.swing, g.userData.armL].forEach(arm => arm.children.forEach(o => { if (o.isMesh) o.material = orc; }));
  b.children.forEach(o => { if (o.isMesh && o.position.y > 0.4 && o.position.y < 0.6 && o.material.color && o.material.color.getHex() === 0x8a5a32) o.material = orc; });
  for (const s of [-1, 1]) { const t = put(b, gk(0.015, 0.06, 4), tusk, s * 0.04, 0.72, 0.09); t.rotation.x = Math.PI; }
  put(b, gb(0.16, 0.02, 0.01), war, 0, 0.78, 0.1);                  // krigsmaling
  put(b, gb(0.04, 0.05, 0.16), mat(0x1a1410), 0, 0.88, -0.02);      // hanekam
  put(b, gs(0.1), mat(0x7a7a80, { metalness: 0.6, roughness: 0.4 }), 0.22, 0.64, 0).scale.set(1.2, 0.6, 1.1);   // skulderplate
  // øks nummer to i venstre hånd
  const handL = new THREE.Group(); handL.position.set(0, -0.24, 0.06); g.userData.armL.add(handL); weapon('axe', handL);
  g.userData.anim = 'dual'; g.userData.handL = handL;
  b.scale.setScalar(1.35);
  return g;
};
MODELS.antlerstag = e => {
  const g = quadruped({ color: 0xa8743e, dark: 0x3a2618, snoutColor: 0xe8dcc0, len: 0.9, width: 0.38, height: 0.48, bodyH: 0.36, leg: 0.05, head: 0.14, snout: 0.18, ears: 'pointy', tail: 0.04 });
  const head = g.userData.head, horn = mat(0xe8dcc0), glow = mat(0x9be37a, { emissive: 0x3f8a2a, emissiveIntensity: 0.8 });
  // gevir som vokser med growth (+10 % per overlevd wave)
  const ant = new THREE.Group(); ant.position.set(0, 0.12, 0); head.add(ant);
  for (const s of [-1, 1]) {
    const m = put(ant, gc(0.018, 0.025, 0.42, 5), horn, s * 0.12, 0.18, -0.04); m.rotation.z = -s * 0.5;
    for (let k = 0; k < 3; k++) { const b = put(ant, gc(0.012, 0.016, 0.18, 5), horn, s * (0.16 + k * 0.05), 0.2 + k * 0.08, -0.04 + (k - 1) * 0.04); b.rotation.set((k - 1) * 0.5, 0, -s * (0.1 + k * 0.2)); }
    put(ant, gs(0.025, 6, 5), glow, s * 0.24, 0.38, -0.04);
  }
  ant.scale.setScalar(1 + 0.12 * ((e && e.growth) || 0));
  teamCollar(g, 0.98, 0.32, 0.13);
  g.userData.body.scale.setScalar(1.1);
  return g;
};
MODELS.thornsprite = () => {
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.55; g.add(body);
  const leaf = mat(0x5aa84a), thorn = mat(0x3b2a18), core = mat(0xc9a6ff, { emissive: 0x8a4dff, emissiveIntensity: 1 });
  put(body, gs(0.18, 14, 10), leaf, 0, 0, 0, true);
  put(body, gs(0.09, 10, 8), core, 0, 0.02, 0.12);
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2, b = (k % 3 - 1) * 0.6;
    const t = put(body, gk(0.035, 0.18, 5), thorn, Math.cos(a) * 0.2 * Math.cos(b), Math.sin(b) * 0.2, Math.sin(a) * 0.2 * Math.cos(b));
    t.lookAt(t.position.clone().multiplyScalar(3)); t.rotateX(Math.PI / 2);
  }
  for (const s of [-1, 1]) { const w = put(body, gb(0.32, 0.02, 0.14), mat(0x9fd88a, { transparent: true, opacity: 0.8, side: THREE.DoubleSide }), s * 0.28, 0.08, -0.05); w.rotation.z = s * 0.4; body['wing' + s] = w; }
  put(body, gk(0.05, 0.12, 6), mat(BLUE), 0, 0.22, 0);
  g.userData.swing = body; g.userData.swingAmt = 0.3; g.userData.body = body; g.userData.flap = body;
  return g;
};
MODELS.mossspirit = () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const moss = mat(0x4f8a3a), mossD = mat(0x335f28), cap = mat(0xb84a3a), dots = mat(0xf4f0e6), eye = mat(0xd8ffb0, { emissive: 0x8aff5a, emissiveIntensity: 1 });
  const b = put(body, gs(0.26, 14, 10), moss, 0, 0.32, 0, true); b.scale.set(1, 1.15, 0.9);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; put(body, gs(0.08, 8, 6), mossD, Math.cos(a) * 0.22, 0.12 + (k % 2) * 0.25, Math.sin(a) * 0.18); }
  put(body, gs(0.17, 12, 10), moss, 0, 0.66, 0.02, true);
  const c = put(body, new THREE.SphereGeometry(0.24, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), cap, 0, 0.74, 0, true); c.scale.set(1, 0.7, 1);
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; put(body, gs(0.03, 6, 5), dots, Math.cos(a) * 0.15, 0.85, Math.sin(a) * 0.15); }
  for (const s of [-1, 1]) put(body, gs(0.035, 8, 6), eye, s * 0.07, 0.66, 0.15);
  const armL = new THREE.Group(); armL.position.set(-0.27, 0.45, 0); body.add(armL); put(armL, gc(0.04, 0.05, 0.32, 6), mossD, 0, -0.12, 0);
  const armR = new THREE.Group(); armR.position.set(0.27, 0.45, 0); body.add(armR); put(armR, gc(0.04, 0.05, 0.32, 6), mossD, 0, -0.12, 0);
  put(armR, gs(0.06), MAGIC_GLOW(), 0, -0.3, 0.02);
  put(body, gb(0.3, 0.05, 0.04), mat(BLUE), 0, 0.5, 0.2);
  body.scale.setScalar(1.25);
  g.userData.swing = armR; g.userData.body = body;
  return g;
};
MODELS.owlwarden = () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const bark = mat(0x5b3d24), barkD = mat(0x3d2716), moss = mat(0x4f8a3a);
  put(body, gc(0.3, 0.42, 1.1, 9), bark, 0, 0.55, 0, true);
  for (let k = 0; k < 4; k++) { const r = put(body, gc(0.07, 0.1, 0.5, 5), barkD, Math.cos(k * 1.6) * 0.38, 0.12, Math.sin(k * 1.6) * 0.38); r.rotation.z = Math.cos(k * 1.6) * 0.9; r.rotation.x = -Math.sin(k * 1.6) * 0.9; }
  put(body, gc(0.33, 0.31, 0.08, 9), moss, 0, 1.12, 0, true);
  // blå runebånd
  put(body, gc(0.33, 0.33, 0.08, 9), mat(BLUE), 0, 0.75, 0);
  const owl = new THREE.Group(); owl.position.y = 1.16; body.add(owl);
  const feather = mat(0x8a6a48), light = mat(0xd8c8a8), eyeM = mat(0xffd24a, { emissive: 0xc88a10, emissiveIntensity: 0.8 });
  const ob = put(owl, gs(0.22, 14, 10), feather, 0, 0.24, 0, true); ob.scale.set(1, 1.2, 0.95);
  put(owl, gs(0.15, 12, 8), light, 0, 0.2, 0.1).scale.set(1, 1.3, 0.6);
  const head = new THREE.Group(); head.position.y = 0.5; owl.add(head);
  put(head, gs(0.17, 14, 10), feather, 0, 0, 0, true);
  for (const s of [-1, 1]) {
    put(head, gs(0.065, 10, 8), light, s * 0.07, 0.01, 0.12);
    put(head, gs(0.04, 8, 6), eyeM, s * 0.07, 0.01, 0.16);
    const t = put(head, gk(0.04, 0.12, 5), feather, s * 0.11, 0.15, 0); t.rotation.z = -s * 0.4;
    const w = put(owl, gs(0.14, 10, 8), feather, s * 0.2, 0.22, -0.02); w.scale.set(0.4, 1.1, 0.9);
  }
  put(head, gk(0.03, 0.08, 5), mat(0xd8a030), 0, -0.05, 0.17).rotation.x = Math.PI / 1.6;
  g.userData.swing = head; g.userData.swingAmt = 0.35;
  return g;
};

// Katapult: trerammme på hjul, kastearm med skål (armen svinger når den skyter)
MODELS.catapult = () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const wood = mat(0x7a5532), dark = mat(0x4a3220), iron = mat(0x5c6470, { metalness: 0.4, roughness: 0.5 }), stone = mat(0x9a948a);
  for (const s of [-1, 1]) {
    put(body, gb(0.08, 0.1, 1.1), wood, s * 0.3, 0.28, 0, true);
    for (const z of [-0.38, 0.38]) { const w = put(body, gc(0.17, 0.17, 0.07, 12), dark, s * 0.38, 0.17, z, true); w.rotation.z = Math.PI / 2; put(body, gc(0.05, 0.05, 0.09, 8), iron, s * 0.38, 0.17, z).rotation.z = Math.PI / 2; }
    const up = put(body, gb(0.07, 0.6, 0.07), wood, s * 0.24, 0.58, 0.12, true); up.rotation.x = -0.15;
  }
  put(body, gb(0.64, 0.08, 0.08), wood, 0, 0.3, -0.45, true);
  put(body, gb(0.64, 0.08, 0.08), wood, 0, 0.3, 0.45, true);
  put(body, gb(0.56, 0.08, 0.08), wood, 0, 0.86, 0.16, true);
  put(body, gc(0.04, 0.04, 0.5, 8), iron, 0, 0.42, -0.05).rotation.z = Math.PI / 2;
  const arm = new THREE.Group(); arm.position.set(0, 0.42, -0.05); body.add(arm);
  const beam = put(arm, gb(0.08, 0.08, 0.85), wood, 0, 0.05, -0.38, true); beam.rotation.x = -0.25;
  const cup = put(arm, new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark, 0, 0.18, -0.8); cup.rotation.x = Math.PI;
  put(arm, gs(0.09, 8, 6), stone, 0, 0.22, -0.8);
  put(arm, gb(0.22, 0.2, 0.2), iron, 0, -0.05, 0.12, true);
  put(body, gb(0.5, 0.04, 0.14), mat(BLUE), 0, 0.36, 0.45);
  // armen hviler bakover og slår fremover når den skyter
  arm.rotation.x = 0.6;
  g.userData.swing = arm; g.userData.swingAmt = -0.7; g.userData.swingBase = 0.6;
  body.scale.setScalar(1.15);
  return g;
};
// Flygende ugle med vinger som slår
// Great Eagle (id owl): mørkebrun kropp, hvitt hode og hale, kraftig gult nebb og brede vinger
MODELS.owl = () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const feather = mat(0x4a3020), white = mat(0xf2efe6), beak = mat(0xf0b020), eyeM = mat(0xffd24a, { emissive: 0xc88a10, emissiveIntensity: 0.6 });
  const ob = put(body, gs(0.21, 14, 10), feather, 0, 0.25, 0, true); ob.scale.set(0.95, 1.05, 1.25);
  const head = new THREE.Group(); head.position.set(0, 0.46, 0.12); body.add(head);
  put(head, gs(0.13, 14, 10), white, 0, 0, 0, true).scale.set(0.95, 1, 1.15);
  const bk = put(head, gk(0.045, 0.16, 6), beak, 0, -0.02, 0.17); bk.rotation.x = Math.PI / 2.2;
  put(head, gs(0.03, 6, 5), beak, 0, -0.07, 0.22);                                   // krok på nebbet
  for (const s of [-1, 1]) {
    put(head, gs(0.022, 8, 6), eyeM, s * 0.07, 0.03, 0.09);
    put(head, gb(0.06, 0.015, 0.03), mat(0x1a1410), s * 0.065, 0.06, 0.09).rotation.z = s * 0.3;   // sint øyebryn
    const wing = new THREE.Group(); wing.position.set(s * 0.17, 0.33, 0); body.add(wing);
    const wm = put(wing, gb(0.62, 0.03, 0.28), feather, s * 0.31, 0, -0.02, true);
    for (let k = 0; k < 4; k++) put(wing, gb(0.07, 0.025, 0.14), mat(0x2e1d12), s * (0.5 + k * 0.05), 0, -0.2 + k * 0.01);   // lange svingfjær
    body['wing' + s] = wing; wm.rotation.y = s * 0.1;
    const claw = put(body, gk(0.03, 0.12, 4), beak, s * 0.07, 0.04, 0.06); claw.rotation.x = Math.PI;
  }
  const tail = put(body, gb(0.22, 0.03, 0.22), white, 0, 0.2, -0.3); tail.rotation.x = 0.3;
  put(body, new THREE.TorusGeometry(0.14, 0.03, 6, 16), mat(BLUE), 0, 0.38, 0.06).rotation.x = Math.PI / 2;
  g.userData.swing = head; g.userData.swingAmt = 0.35;
  body.scale.setScalar(1.25);
  return g;
};

// ---------- Ash Order: ild, kult og demoner ----------
const EMBER = () => mat(0xffa040, { emissive: 0xff5a10, emissiveIntensity: 1.1 });
const BLOOD = () => mat(0xff4a5a, { emissive: 0xc0102a, emissiveIntensity: 1 });
function charcoal(g) { // gjør rustning mørk som brent stål
  g.traverse(o => { if (o.isMesh && o.material.color && o.material.color.getHex() === 0xaab3c0) { o.material.color.setHex(0x3c3a3e); } });
}
function flames(parent, x, y, z, s = 1) {
  const f = new THREE.Group(); f.position.set(x, y, z); parent.add(f);
  put(f, gk(0.06 * s, 0.2 * s, 6), EMBER(), 0, 0.1 * s, 0);
  put(f, gk(0.035 * s, 0.14 * s, 5), mat(0xffe08a, { emissive: 0xffc040, emissiveIntensity: 1.2 }), 0.03 * s, 0.07 * s, 0.02 * s);
  return f;
}
MODELS.cinderknight = () => {
  const g = humanoid({ armor: 'Heavy', team: BLUE, head: 'helm', weapon: 'flail', shield: true, horns: true });
  charcoal(g);
  const b = g.userData.body;
  for (const s of [-1, 1]) flames(b, s * 0.2, 0.68, 0);
  for (let k = 0; k < 3; k++) put(b, gb(0.05, 0.02, 0.01), EMBER(), (k - 1) * 0.08, 0.5 - k * 0.05, 0.13);
  b.scale.setScalar(1.3); return g;
};
MODELS.ashacolyte = () => {
  const g = humanoid({ armor: 'Medium', team: BLUE, head: 'hood', weapon: 'staff', robe: true });
  g.traverse(o => { if (o.isMesh && o.material.color && o.material.color.getHex() === 0x8a5a32) o.material.color.setHex(0x4a4a4e); });
  g.traverse(o => { if (o.isMesh && o.material.emissive && o.material.emissive.getHex() === 0x7b4dff) { o.material.color.setHex(0xffa040); o.material.emissive.setHex(0xff5a10); } });
  g.userData.body.scale.setScalar(1.25); return g;
};
// Gargoyle: flygende steinfigur med flaggermusvinger og glødende øyne
MODELS.gargoyle = () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const stone = mat(0x6f6c68), dark = mat(0x4a4845), eye = mat(0xffa040, { emissive: 0xff5a10, emissiveIntensity: 1.3 });
  const t = put(body, gs(0.2, 12, 10), stone, 0, 0.32, 0, true); t.scale.set(1, 1.1, 0.9); t.rotation.x = 0.35;
  const head = new THREE.Group(); head.position.set(0, 0.55, 0.12); body.add(head);
  put(head, gs(0.13, 12, 10), stone, 0, 0, 0, true);
  put(head, gb(0.12, 0.07, 0.1), dark, 0, -0.05, 0.1);
  for (const s of [-1, 1]) {
    const h = put(head, gk(0.03, 0.16, 5), dark, s * 0.08, 0.12, -0.03); h.rotation.set(-0.6, 0, -s * 0.4);
    put(head, gs(0.025, 6, 5), eye, s * 0.05, 0.03, 0.11);
    // vinger (flagger via wing-referansene)
    const wing = new THREE.Group(); wing.position.set(s * 0.14, 0.42, -0.08); body.add(wing);
    const bone = put(wing, gb(0.42, 0.03, 0.03), dark, s * 0.21, 0.06, 0); bone.rotation.z = s * 0.25;
    for (let k = 0; k < 3; k++) { const m = put(wing, gb(0.13, 0.02, 0.28), stone, s * (0.1 + k * 0.12), 0.02 - k * 0.03, -0.1 - k * 0.02); m.rotation.y = s * k * 0.15; }
    body['wing' + s] = wing;
    // armer med klør
    const arm = put(body, gc(0.035, 0.03, 0.26, 6), stone, s * 0.16, 0.22, 0.1); arm.rotation.x = 0.8;
    for (let k = 0; k < 3; k++) put(body, gk(0.012, 0.06, 4), mat(0xd8cfb8), s * 0.16 + (k - 1) * 0.02, 0.12, 0.22).rotation.x = Math.PI / 1.5;
    put(body, gc(0.045, 0.035, 0.18, 6), stone, s * 0.08, 0.1, -0.02);
  }
  const tail = put(body, gc(0.03, 0.01, 0.35, 5), dark, 0, 0.2, -0.25); tail.rotation.x = -1.1;
  put(body, gb(0.18, 0.04, 0.03), mat(BLUE), 0, 0.36, 0.17);
  g.userData.swing = head; g.userData.swingAmt = 0.4;
  body.scale.setScalar(1.25);
  return g;
};
// Archmage (id er fortsatt flamepriest): lilla kappe, spiss trollmannshatt og en svevende krystall over staven
MODELS.flamepriest = () => {
  const robe = 0x3b2a78, gold = mat(0xe0b040, { metalness: 0.5, roughness: 0.35 });
  const g = humanoid({ armor: 'Light', team: robe, head: 'none', hair: 0xd8d4e0, weapon: 'staff', robe: true });
  const b = g.userData.body;
  const arcane = () => mat(0xc9a8ff, { emissive: 0x8a4dff, emissiveIntensity: 1.1 });
  g.traverse(o => { if (o.isMesh && o.material.emissive && o.material.emissive.getHex() === 0x7b4dff) o.visible = false; });
  put(b, gc(0.2, 0.2, 0.025, 16), mat(robe), 0, 0.85, 0);
  put(b, gc(0.115, 0.115, 0.04, 12), gold, 0, 0.88, 0);
  put(b, gk(0.11, 0.32, 10), mat(robe), 0, 1.03, -0.02).rotation.x = -0.15;
  put(b, gb(0.12, 0.14, 0.05), mat(0xd8d4e0), 0, 0.66, 0.1);   // skjegg
  const tip = new THREE.Group(); tip.position.set(0, 0.74, 0.02); (g.userData.swing.children[1] || b).add(tip);
  put(tip, new THREE.OctahedronGeometry(0.1), arcane(), 0, 0.06, 0).scale.set(0.8, 1.5, 0.8);
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; put(tip, new THREE.OctahedronGeometry(0.03), arcane(), Math.cos(a) * 0.15, 0.04, Math.sin(a) * 0.15); }
  g.userData.muzzle = tip;   // skuddet starter her (toppen av staven)
  put(b, gb(0.26, 0.06, 0.03), mat(BLUE), 0, 0.3, 0.14);
  b.scale.setScalar(1.3); return g;
};
// Ogre: stor, gråbrun kjempe med vom, støttenner og pigget kølle
MODELS.ogre = () => {
  const g = humanoid({ armor: 'Medium', team: BLUE, head: 'bare', hair: 0x2a1a10, weapon: 'club' });
  const b = g.userData.body, skin = mat(0x9a8660), tusk = mat(0xf0e6c8), hide = mat(0x6b4a2c);
  g.traverse(o => { if (o.isMesh && o.material.color && o.material.color.getHex() === 0xe0b08a) o.material = skin; });
  [g.userData.swing, g.userData.armL].forEach(arm => arm.children.forEach(o => { if (o.isMesh) { o.material = skin; o.scale.set(1.5, 1.1, 1.5); } }));
  put(b, gs(0.2, 12, 10), skin, 0, 0.44, 0.07).scale.set(1.05, 0.9, 0.8);          // vom
  put(b, gb(0.4, 0.08, 0.26), hide, 0, 0.3, 0);                                     // lendeklede
  for (const s of [-1, 1]) { const t = put(b, gk(0.02, 0.08, 4), tusk, s * 0.05, 0.71, 0.09); t.rotation.x = Math.PI; }
  put(b, gb(0.14, 0.03, 0.02), mat(0x1a1410), 0, 0.8, 0.1);                         // tunge bryn
  put(b, gs(0.1), mat(0x7a7a80, { metalness: 0.6, roughness: 0.4 }), -0.22, 0.64, 0).scale.set(1.3, 0.6, 1.2);   // skulderplate
  b.scale.set(1.25, 1.1, 1.25);
  return g;
};
// Grove: druide i grønn kappe med gevir, stav med grønt lys og blader på skuldrene
MODELS.grove = () => {
  const g = humanoid({ armor: 'Light', team: 0x4a6b2e, head: 'hood', weapon: 'staff', robe: true });
  const b = g.userData.body, leaf = mat(0x6fa83a), bark = mat(0x5a3d24);
  g.traverse(o => { if (o.isMesh && o.material.emissive && o.material.emissive.getHex() === 0x7b4dff) o.material = mat(0x9dff7a, { emissive: 0x3fbf2a, emissiveIntensity: 1.1 }); });
  for (const s of [-1, 1]) {                                                         // gevir
    const a = put(b, gc(0.015, 0.02, 0.22, 5), bark, s * 0.09, 0.95, -0.02); a.rotation.z = -s * 0.5;
    const t = put(b, gc(0.012, 0.015, 0.1, 5), bark, s * 0.17, 1.02, -0.02); t.rotation.z = s * 0.3;
    for (let k = 0; k < 3; k++) { const l = put(b, gs(0.05, 6, 5), leaf, s * (0.2 + k * 0.03), 0.62 + k * 0.02, -0.02 + k * 0.04); l.scale.set(1, 0.4, 1.4); }
  }
  put(b, gb(0.26, 0.06, 0.03), mat(BLUE), 0, 0.3, 0.13);                           // lagfarge-belte
  b.scale.setScalar(1.3); return g;
};
// Pit Fiend: stor demon med vinger og horn som kaster ildkuler fra hånda
MODELS.pitfiend = () => {
  const g = MODELS.blastdemon(), b = g.userData.body, wingM = mat(0x3a0e0c, { side: THREE.DoubleSide }), horn = mat(0xd8cfb8);
  for (const s of [-1, 1]) {
    const wing = new THREE.Group(); wing.position.set(s * 0.15, 0.8, -0.2); wing.scale.setScalar(0.6); wing.rotation.set(0.3, -s * 0.5, s * 0.5); b.add(wing);
    put(wing, gb(0.6, 0.04, 0.04), mat(0x2a0e0c), s * 0.3, 0.15, 0).rotation.z = s * 0.35;
    for (let k = 0; k < 3; k++) { const m = put(wing, gb(0.18, 0.02, 0.4 - k * 0.08), wingM, s * (0.12 + k * 0.17), 0.02 + k * 0.05, -0.12); m.rotation.y = s * k * 0.15; }
    b['wing' + s] = wing;
    const h = put(b, gk(0.04, 0.22, 6), horn, s * 0.17, 1.05, -0.04); h.rotation.set(-0.6, 0, -s * 1.0);
  }
  // ildkule i høyre hånd: her starter skuddet
  g.userData.muzzle = flames(g.userData.swing, 0, -0.45, 0.06, 1.2);
  b.scale.setScalar(1.3); return g;
};
// Drage: rød skjellkropp, lang hals, store vinger som flagrer
MODELS.dragon = () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const red = mat(0x8e2a1e), dark = mat(0x4e1610), belly = mat(0xd8a85a), horn = mat(0xe8dcc0), eye = mat(0xffe060, { emissive: 0xffa000, emissiveIntensity: 1.4 });
  const t = put(body, gs(0.26, 14, 10), red, 0, 0.34, 0, true); t.scale.set(0.9, 0.8, 1.5);
  const bl = put(body, gs(0.2, 12, 8), belly, 0, 0.28, 0.05); bl.scale.set(0.8, 0.6, 1.4);
  const neck = put(body, gc(0.07, 0.11, 0.36, 8), red, 0, 0.5, 0.36, true); neck.rotation.x = 0.8;
  const head = new THREE.Group(); head.position.set(0, 0.64, 0.56); body.add(head);
  put(head, gb(0.16, 0.13, 0.24), red, 0, 0, 0, true);
  put(head, gb(0.13, 0.05, 0.16), dark, 0, -0.06, 0.12);
  for (const s of [-1, 1]) {
    const h = put(head, gk(0.03, 0.18, 5), horn, s * 0.06, 0.1, -0.1); h.rotation.set(-1.0, 0, -s * 0.3);
    put(head, gs(0.025, 6, 5), eye, s * 0.07, 0.04, 0.08);
    // vinger (flagger via wing-referansene)
    const wing = new THREE.Group(); wing.position.set(s * 0.18, 0.46, 0.05); body.add(wing);
    const bone = put(wing, gb(0.7, 0.04, 0.04), dark, s * 0.35, 0.08, 0); bone.rotation.z = s * 0.2;
    for (let k = 0; k < 4; k++) { const m = put(wing, gb(0.17, 0.02, 0.42 - k * 0.06), red, s * (0.12 + k * 0.17), 0.04 - k * 0.02, -0.18 + k * 0.02); m.rotation.y = s * k * 0.12; }
    body['wing' + s] = wing;
    const leg = put(body, gc(0.05, 0.04, 0.2, 6), red, s * 0.14, 0.14, 0.12); leg.rotation.x = 0.4;
    put(body, gc(0.06, 0.04, 0.22, 6), red, s * 0.13, 0.14, -0.2).rotation.x = -0.3;
  }
  for (let k = 0; k < 4; k++) put(body, gk(0.035, 0.09, 4), dark, 0, 0.58 - k * 0.02, 0.12 - k * 0.16);
  const tail = put(body, gc(0.08, 0.015, 0.7, 6), red, 0, 0.3, -0.62); tail.rotation.x = -1.35;
  put(body, gk(0.06, 0.12, 4), dark, 0, 0.26, -0.98).rotation.x = -Math.PI / 2;
  put(body, gb(0.3, 0.05, 0.03), mat(BLUE), 0, 0.42, 0.32);
  g.userData.swing = head; g.userData.swingAmt = 0.35; g.userData.muzzle = head;   // ildpusten starter i munnen
  body.scale.setScalar(1.4);
  return g;
};
MODELS.bloodsinger = () => {
  const g = humanoid({ armor: 'Medium', team: BLUE, head: 'bare', hair: 0x1a1214, weapon: 'none', robe: true, horns: true });
  const b = g.userData.body;
  g.traverse(o => { if (o.isMesh && o.material.color && o.material.color.getHex() === 0x8a5a32) o.material.color.setHex(0x5a1a22); });
  // svevende blodrunering rundt hodet
  const ring = put(b, new THREE.TorusGeometry(0.22, 0.02, 6, 20), BLOOD(), 0, 0.98, 0); ring.rotation.x = Math.PI / 2;
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2; put(b, gs(0.03, 6, 5), BLOOD(), Math.cos(a) * 0.22, 0.98, Math.sin(a) * 0.22); }
  put(g.userData.swing, gs(0.07, 8, 6), BLOOD(), 0, -0.28, 0.06);
  b.scale.setScalar(1.25); return g;
};
MODELS.blastdemon = () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const skin = mat(0x5a1c16), dark = mat(0x2a0e0c), horn = mat(0xd8cfb8);
  for (const s of [-1, 1]) { put(body, gc(0.09, 0.11, 0.32, 8), skin, s * 0.13, 0.16, 0, true); put(body, gb(0.16, 0.06, 0.22), dark, s * 0.13, 0.03, 0.03); }
  const torso = put(body, gs(0.3, 14, 10), skin, 0, 0.55, 0, true); torso.scale.set(1.15, 1, 0.9);
  put(body, gs(0.17, 10, 8), mat(0xff8a30, { emissive: 0xff4a10, emissiveIntensity: 1.3 }), 0, 0.55, 0.15).scale.set(1, 1, 0.5);
  for (let k = 0; k < 5; k++) { const c = put(body, gb(0.02, 0.16, 0.01), EMBER(), (k - 2) * 0.1, 0.55 + (k % 2) * 0.12, 0.26); c.rotation.z = (k - 2) * 0.3; }
  put(body, gs(0.15, 12, 10), skin, 0, 0.92, 0.05, true);
  for (const s of [-1, 1]) {
    const h = put(body, gk(0.05, 0.28, 6), horn, s * 0.13, 1.1, 0); h.rotation.z = -s * 0.5;
    put(body, gs(0.03, 6, 5), mat(0xffe08a, { emissive: 0xffc040, emissiveIntensity: 1.3 }), s * 0.06, 0.95, 0.17);
  }
  flames(body, 0, 1.03, 0, 1.3);
  const armL = new THREE.Group(); armL.position.set(-0.36, 0.72, 0); body.add(armL);
  put(armL, gc(0.07, 0.09, 0.4, 8), skin, 0, -0.18, 0); put(armL, gs(0.11, 8, 6), dark, 0, -0.4, 0.02);
  const armR = new THREE.Group(); armR.position.set(0.36, 0.72, 0); body.add(armR);
  put(armR, gc(0.07, 0.09, 0.4, 8), skin, 0, -0.18, 0); put(armR, gs(0.11, 8, 6), dark, 0, -0.4, 0.02);
  put(body, gb(0.4, 0.06, 0.04), mat(BLUE), 0, 0.3, 0.24);
  g.userData.swing = armR; g.userData.body = body;
  body.scale.setScalar(1.15); return g;
};
MODELS.seeress = () => {
  const g = humanoid({ armor: 'Light', team: BLUE, head: 'hood', weapon: 'bow', robe: true });
  const b = g.userData.body;
  g.traverse(o => { if (o.isMesh && o.material.color && o.material.color.getHex() === 0xd9c9a0) o.material.color.setHex(0x3a2a3a); });
  // svevende øye over hodet
  const eye = new THREE.Group(); eye.position.set(0, 1.15, 0.05); b.add(eye);
  put(eye, gs(0.08, 12, 10), mat(0xf4f0e6), 0, 0, 0).scale.set(1.3, 0.8, 0.8);
  put(eye, gs(0.04, 8, 6), EMBER(), 0, 0, 0.05);
  b.scale.setScalar(1.25); return g;
};

// Wave-enemies: menneskefigurer i rødt. Armor styrer rustning og hodeplagg, damage type styrer våpen.
function enemyModel(e) {
  const head = e.armor === 'Heavy' ? 'helm' : e.armor === 'Medium' ? 'hood' : 'bare';
  const weaponFor = { Slashing: e.armor === 'Heavy' ? 'axe' : 'sword', Piercing: e.armor === 'Light' ? 'bow' : 'spear', Spell: 'staff' };
  const g = humanoid({
    armor: e.armor, team: e.boss ? 0x6a1f1a : e.merc ? 0x6b2f9a : RED, head, weapon: weaponFor[e.dmgType],
    robe: e.dmgType === 'Spell', shield: e.shield > 0, wings: e.flying, horns: !!e.charge, crown: !!e.boss
  });
  g.userData.body.scale.setScalar(1.25);
  return g;
}

// De detaljerte figurene fra models.js tar over for de enkle over. Mangler filen, brukes de enkle.
const HD = window.ArenaModels;
if (HD) { HD.makeEnv(renderer); Object.assign(MODELS, HD.models); }

// ---------- Grafikk-effekter ----------
// Omriss: en litt større, mørk kopi av hver del, tegnet med baksiden ut (som i tegneserie-spill)
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1c140e, side: THREE.BackSide });
function addOutline(model) {
  const list = []; model.traverse(o => { if (o.isMesh && !o.material.transparent && o.geometry) list.push(o); });
  for (const o of list) {
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const r = Math.max(0.02, o.geometry.boundingSphere.radius), s = Math.min(1.225, 1 + 0.0225 / r);
    const ol = new THREE.Mesh(o.geometry, outlineMat); ol.scale.setScalar(s); ol.userData.ol = true; ol.raycast = () => {};
    ol.position.copy(o.geometry.boundingSphere.center).multiplyScalar(1 - s);   // skaler rundt midten av delen
    o.add(ol);
  }
}
// Glød rundt deler som lyser (øyne, flammer, magi)
function addGlow(model) {
  const list = []; model.traverse(o => { if (o.isMesh && !o.userData.ol && o.material.emissive && (o.material.emissiveIntensity >= 1 || o.material.userData.k) && o.material.emissive.getHex() !== 0 && !(o.parent === model.userData.spin && o.parent !== model.userData.muzzle)) list.push(o); });   // krystallene som svever rundt Archmage sin stav, får ikke egen glød
  for (const o of list) {
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const sp = new THREE.Sprite(glowMat(o.material.emissive.getHex(), model.userData.hd && o.parent !== model.userData.muzzle ? 0.6 : model.userData.glowA || 0.95)); sp.material.opacity *= o.material.userData.k || 1; sp.userData.ol = true;
    sp.scale.setScalar(Math.min(0.75, Math.max(0.22, o.geometry.boundingSphere.radius * 5)) * (model.userData.glowK || 1)); sp.position.copy(o.geometry.boundingSphere.center); o.add(sp);
  }
}
// Myk mørk flekk under hver figur, så de ser ut til å stå på bakken
const blobTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const blobGeo = new THREE.PlaneGeometry(1, 1);
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
// ---------- Partikler ----------
// Alle partikler ligger i to store lister (lysende og røyk/støv) som skjermkortet tegner i ett jafs hver.
// Derfor kan det være tusenvis samtidig. Er lista full, skrives de eldste over.
const pSize = { value: 600 };
function particleSystem(max, additive) {
  const g = new THREE.BufferGeometry(), A = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a.array; };
  const pos = A('position', 3), col = A('pcol', 3), dat = A('pdat', 2);   // pdat: størrelse, gjennomsiktighet
  const mt = new THREE.ShaderMaterial({
    uniforms: { map: { value: glowTex }, k: pSize }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec3 pcol; attribute vec2 pdat; uniform float k; varying vec3 c; varying float a; void main() { c = pcol; a = pdat.y; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = pdat.x * k / -m.z; }',
    // lysende partikler får en hvitglødende kjerne
    fragmentShader: 'uniform sampler2D map; varying vec3 c; varying float a; void main() { float t = texture2D(map, gl_PointCoord).a; ' + (additive ? 'gl_FragColor = vec4(c * 1.35 + vec3(0.75) * pow(t, 5.0), t * a);' : 'gl_FragColor = vec4(c, t * a);') + ' }'
  });
  const pts = new THREE.Points(g, mt); pts.frustumCulled = false; pts.renderOrder = additive ? 6 : 5; pts.raycast = () => {}; scene.add(pts);
  const v = new Float32Array(max * 3), life = new Float32Array(max), age = new Float32Array(max), sz = new Float32Array(max), gr = new Float32Array(max), c0 = new Float32Array(max * 3), c1 = new Float32Array(max * 3), al = new Float32Array(max), tmp = new THREE.Color();
  let at = 0, top = 0;
  return {
    add(x, y, z, vx, vy, vz, L, size, hex, hex2, grav, alpha) {
      const i = at; at = (at + 1) % max; top = Math.max(top, i + 1);
      pos.set([x, y, z], i * 3); v.set([vx, vy, vz], i * 3); life[i] = L; age[i] = 0; sz[i] = size; gr[i] = grav; al[i] = alpha;
      tmp.setHex(hex); c0.set([tmp.r, tmp.g, tmp.b], i * 3); tmp.setHex(hex2); c1.set([tmp.r, tmp.g, tmp.b], i * 3);
    },
    step(dt) {
      const drag = Math.exp(-dt * (additive ? 1.6 : 2.2)); let last = 0;
      for (let i = 0; i < top; i++) {
        if (life[i] <= 0) continue; age[i] += dt; const p = age[i] / life[i], j = i * 3;
        if (p >= 1) { life[i] = 0; dat[i * 2] = dat[i * 2 + 1] = 0; continue; }
        last = i + 1; v[j] *= drag; v[j + 2] *= drag; v[j + 1] -= gr[i] * dt;
        pos[j] += v[j] * dt; pos[j + 1] += v[j + 1] * dt; pos[j + 2] += v[j + 2] * dt; if (pos[j + 1] < 0.05) { pos[j + 1] = 0.05; v[j + 1] *= -0.35; }
        for (let q = 0; q < 3; q++) col[j + q] = c0[j + q] + (c1[j + q] - c0[j + q]) * p;
        dat[i * 2] = sz[i] * (additive ? 1 - p * 0.6 : 0.6 + p * 1.6); dat[i * 2 + 1] = al[i] * (additive ? 1 - p * p : Math.min(1, p * 8) * (1 - p));
      }
      top = last; if (!last) at = 0; g.setDrawRange(0, last); for (const n of ['position', 'pcol', 'pdat']) g.attributes[n].needsUpdate = true;
    },
    get count() { let n = 0; for (let i = 0; i < top; i++) if (life[i] > 0) n++; return n; }
  };
}
const SPARKS = particleSystem(5000, true), SMOKE = particleSystem(1600, false);
let pDensity = 1;                          // senkes av autoQuality på trege maskiner
const rnd = (a, b) => a + Math.random() * (b - a);
const many = n => { const k = n * pDensity; return Math.floor(k) + (Math.random() < k % 1 ? 1 : 0); };
// En partikkel dør ut i en mørkere, varmere tone enn den starter
const COOL = { 0xff7a20: 0xc01804, 0xff8a30: 0xc81c04, 0xffc060: 0xff3a08, 0xfff0d0: 0xff8a2a, 0xffe6b0: 0xff8a2a };
const coolOf = hex => COOL[hex] ?? new THREE.Color(hex).multiplyScalar(0.55).getHex();
function burst(x, y, z, col, n, speed, life, size, grav = 6, additive = true) {
  const c2 = coolOf(col);
  for (let i = many(n * (additive ? 3 : 1.6)); i > 0; i--) {
    const a = Math.random() * Math.PI * 2, f = rnd(0.25, 1.1), s = size * rnd(0.45, 1.15);
    (additive ? SPARKS : SMOKE).add(x + rnd(-1, 1) * size * 0.4, y + rnd(-1, 1) * size * 0.4, z + rnd(-1, 1) * size * 0.4, Math.cos(a) * speed * f, speed * rnd(0.3, 1.4), Math.sin(a) * speed * f, life * rnd(0.5, 1.3), s, col, c2, grav, additive ? 1 : 0.5);
  }
}
// Røyk som stiger rolig
function smoke(x, y, z, n, size, hex = 0x4a443e, up = 0.7) { for (let i = many(n); i > 0; i--) SMOKE.add(x + rnd(-0.12, 0.12), y, z + rnd(-0.12, 0.12), rnd(-0.25, 0.25), up * rnd(0.6, 1.3), rnd(-0.25, 0.25), rnd(0.8, 1.7), size * rnd(0.7, 1.2), hex, hex, -0.1, 0.38); }
// Glør og flammetunger som stiger
function embers(x, y, z, n, spread, size = 0.1, a = 0xffb040, b = 0xe02a04, up = 1) { for (let i = many(n); i > 0; i--) SPARKS.add(x + rnd(-spread, spread), y + rnd(-spread, spread) * 0.6, z + rnd(-spread, spread), rnd(-0.25, 0.25), up * rnd(0.4, 1.2), rnd(-0.25, 0.25), rnd(0.5, 1.2), size * rnd(0.5, 1.2), a, b, -0.5, 0.95); }
// Kort lysglimt: en stor glødeflekk, og et ekte lys som skinner på figurene og bakken rundt
const FLASH = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 7, 1.6); l.userData.t = 1; scene.add(l); return l; }); let flashAt = 0;
function flash(x, y, z, hex, size, power = 1.6) {
  SPARKS.add(x, y, z, 0, 0, 0, 0.22, size * 1.7, hex, coolOf(hex), 0, 0.9); SPARKS.add(x, y, z, 0, 0, 0, 0.12, size * 0.8, 0xffffff, hex, 0, 0.9);
  const l = FLASH[flashAt = (flashAt + 1) % 3]; l.position.set(x, y + 0.5, z); l.color.setHex(hex); l.userData.t = 0; l.userData.p = power;
}
// Faste ildsteder i terrenget (bål og fakler), og partikler som hører til figurene selv
let ambT = 0;
function ambientFx(dt, t) {
  for (const l of FLASH) { l.userData.t += dt; l.intensity = Math.max(0, 1 - l.userData.t / 0.28) * (l.userData.p || 0); }
  for (const m of G.mist || []) { const o = m.material.map.offset; o.x = (o.x + m.userData.v[0] * dt) % 1; o.y = (o.y + m.userData.v[1] * dt) % 1; }
  ambT += dt; if (ambT < 0.05) return; const k = Math.min(3, ambT / 0.05); ambT = 0;
  for (const f of G.fires || []) { embers(f.x, f.y, f.z, 1.1 * k * f.s, 0.1 * f.s, 0.2 * f.s, 0xffc050, 0xe02a04, 1.1); if (f.s > 0.8) smoke(f.x, f.y + 0.5, f.z, 0.14 * k, 0.5); }
  // lysende støv i sola over slagmarken
  if (Math.random() < 0.5 * k * pDensity) SPARKS.add(rnd(-1, W + 1), rnd(0.4, 3), rnd(0, D), rnd(-0.2, 0.2), rnd(0, 0.15), rnd(-0.2, 0.2), rnd(2, 4), rnd(0.05, 0.09), 0xffe2a8, 0xa88a50, 0, 0.45);
  if (!G.battle) return;
  const wp = new THREE.Vector3();
  for (const e of G.battle.entities) {
    const m = meshes.get(e.id + ':' + (e.level || 0) + ':' + (e.growth || 0)); if (!m || !m.visible || !e.alive) continue;
    const u = m.userData.model.userData, s = VIS * (e.def ? e.def.size : 1);
    if (u.muzzle) u.muzzle.getWorldPosition(wp);
    if (e.type === 'cinderknight') { embers(e.x, 0.75 * s, e.z, 0.9 * k, 0.3 * s, 0.13); if (Math.random() < 0.06 * k) smoke(e.x, 1.1 * s, e.z, 1, 0.35, 0x2e2826); }
    else if (e.type === 'pitfiend' && u.muzzle) { const c = firePal(e); embers(wp.x, wp.y, wp.z, 1.5 * k, 0.09, 0.22, c.hot, c.cool); }
    else if (e.type === 'infernal') { const q = Math.random() * 6.28, w = Math.sqrt(Math.random()) * e.burnR; embers(e.x, 0.9 * s, e.z, 1.6 * k, 0.32 * s, 0.24, FEL.hot, FEL.cool, 1.3); embers(e.x + Math.cos(q) * w, 0.1, e.z + Math.sin(q) * w, 1.8 * k, 0.12, 0.2, FEL.hot, FEL.cool, 0.9); if (Math.random() < 0.08 * k) smoke(e.x, 1.4 * s, e.z, 1, 0.4, 0x1e2a1c); }
    else if (e.type === 'dragon' && u.muzzle) { smoke(wp.x, wp.y + 0.1, wp.z, 0.08 * k, 0.3); }   // ingen glør rundt hodet når den ikke angriper (Aron 23.12)
    else if (e.type === 'flamepriest' && u.muzzle) { if (e.tech.id) embers(wp.x, wp.y, wp.z, 1.2 * k, 0.24, 0.13, 0xffffff, 0xb08aff, 0.4); else embers(wp.x, wp.y, wp.z, 0.8 * k, 0.16, 0.12, 0xc08aff, 0x5a30ff, 0.4); }
    else if (e.type === 'gargoyle' && u.muzzle) { if (e.tech.id) embers(wp.x, wp.y, wp.z, 1.1 * k, 0.06, 0.13, 0x90ff70, 0x0c9a18, 0.3); else embers(wp.x, wp.y, wp.z, 0.4 * k, 0.05, 0.1, 0xff5a40, 0xc00808, 0.3); }
    else if (e.type === 'wolfpack' && e.tech.id && Math.random() < 0.35 * k) { const h = u.head; h.updateWorldMatrix(true, false); h.getWorldPosition(wp); embers(wp.x, wp.y, wp.z, 0.5, 0.05, 0.08, 0xff4030, 0x900808, 0.2); }
    else if (e.type === 'priest') embers(e.x, 1.1 * s, e.z, 0.3 * k, 0.35 * s, 0.09, 0xfff0b0, 0xe0a030, 0.35);
    // støv rundt føttene når de går
    if (e.moving && !e.flying && Math.random() < 0.3 * k * pDensity) SMOKE.add(e.x + rnd(-0.25, 0.25), 0.08, e.z + rnd(-0.25, 0.25), rnd(-0.3, 0.3), rnd(0.15, 0.4), rnd(-0.3, 0.3), rnd(0.5, 0.9), 0.4 * s, 0xa89a86, 0xa89a86, 0, 0.32);
  }
}
const FEL = { hot: 0xc8ff70, glow: 0x5cff30, cool: 0x0c8a18 };   // grønn demonild
const FIRE = { dragon: 1, cinderknight: 1, blastdemon: 1, pitfiend: 1, imp: 1, wizard: 1, warlock: 1 };

// Fargene på ild og magi. Med abilityen kjøpt (Aron 23.12) skyter Dragon blodrød ild, og Pit Fiend kaster grønn demonild.
const FIREPAL = { glow: 0xff7a20, core: 0xffc060, hot: 0xffc050, cool: 0xe02a04, smoke: 0x3a3430 };
const UPPAL = { dragon: { glow: 0xff1408, core: 0xff7a60, hot: 0xff4030, cool: 0x8a0002, smoke: 0x1c1416 }, pitfiend: { glow: FEL.glow, core: 0xd8ffb0, hot: FEL.hot, cool: FEL.cool, smoke: 0x1e2a1c } };
const firePal = a => a && a.type === 'warlock' ? UPPAL.pitfiend : a && a.tech && a.tech.id && UPPAL[a.type] || FIREPAL;
const SHOW_RINGS = false;   // Aron 23.12: ingen ringer under units (sett true for å få dem tilbake)
const ringGeo = new THREE.RingGeometry(0.36, 0.46, 24);
const barGeo = new THREE.PlaneGeometry(1, 0.09);
const bubbleGeo = new THREE.SphereGeometry(0.6, 16, 12);

function createMesh(e) {
  const root = new THREE.Group();
  const id = e.def ? e.def.model : e.variant;
  const model = MODELS[id] ? MODELS[id](e) : e.team === 'e' ? enemyModel(e) : placeholder(e);
  model.traverse(o => { if (o.isMesh && !o.userData.ol) { const m = o.material, c = o.material = m.clone(); if (m.userData.shaded) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; } } });   // clone() tar ikke med skyggesidene fra shadeMat
  if (!model.userData.hd) addOutline(model);   // de detaljerte har ferdig omriss
  addGlow(model);
  root.add(model); root.userData.model = model;
  // Cinder Knight: oransje glød rundt hele figuren og et varmt skjær på bakken
  if (e.type === 'cinderknight') {
    const au = new THREE.Sprite(glowMat(0xff6a18, 0.35)); au.scale.set(1.7, 2.1, 1); au.position.y = 0.6; au.userData.ol = true; model.add(au); model.userData.aura = au;
    const gl = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff5a10, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); gl.rotation.x = -Math.PI / 2; gl.position.y = 0.04; gl.scale.setScalar(2.4); root.add(gl); root.userData.warm = gl;
  }
  const blob = new THREE.Mesh(blobGeo, blobMat); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.045; root.add(blob); root.userData.blob = blob;
  const scale = VIS * (e.def ? e.def.size : e.merc ? e.size : e.boss ? 2.4 : e.small ? 0.68 : 1);
  model.scale.setScalar(scale);
  blob.scale.setScalar(scale * (e.flying ? 0.9 : 1.1));
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: mine(e) ? COLORS.you : COLORS.foe, transparent: true, opacity: 0.9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.055; ring.scale.setScalar(scale); root.add(ring); root.userData.ring = ring;
  const top = (e.type === 'watchtower' ? 2.4 : e.type === 'catapult' ? (model.userData.sling ? 2.1 : 1.5) : 1.45) * scale + 0.35 + (e.flying ? FLY : 0);   // HP-baren godt over hodet (Aron: mer synlig)
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex[e.dmgType], depthWrite: false }));
  icon.scale.setScalar(0.34); icon.position.y = top + 0.22; if (SHOW_TYPE_ICONS && !e.by) root.add(icon);
  const hb = new THREE.Group(); hb.position.y = top;
  // HP-bar med høy kontrast: svart kant rundt, mørk bakgrunn og sterke farger
  const edge = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x000000, depthWrite: false })); edge.scale.set(1.08, 1.7, 1); edge.position.z = -0.001; hb.add(edge);
  const bg = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x3a0e0e, depthWrite: false }));
  const fg = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: mine(e) ? 0x3dff5a : 0xff2e22, depthWrite: false }));
  fg.position.z = 0.001; hb.add(bg, fg); const len = Math.max(0.28, Math.min(2.6, 0.033 * Math.sqrt(e.maxHp))); hb.scale.x = len; edge.scale.x = 1 + 0.056 / len;   // lengden følger maks HP (kvadratrot, så en Ogre ikke får en bar som er 20 ganger så lang som en Rangers)
  root.add(hb);
  root.userData.hb = hb; root.userData.fg = fg;
  // Én liten gul stjerne per level over 1, midt over HP-baren (Aron 25.12): til venstre for den ville tre stjerner stått over figuren ved siden av. Vises også når baren er skjult.
  if (e.level > 1 && DATA.units[e.type]) {   // Imps og Infernal arver level, men er ikke egne units og har ikke stjerner
    const q = figures(e.type) > 1 ? 0.3 : 0.46, w = q * starsWide(e.level - 1), rs = new THREE.Sprite(rankMat(e.level - 1));
    rs.scale.set(w, q, 1); rs.position.copy(hb.position); rs.center.set(0.5, -0.22); rs.renderOrder = 10; root.add(rs); root.userData.rankUp = q; }
  if (e.shield > 0) {
    const bub = new THREE.Mesh(bubbleGeo, new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.28, depthWrite: false }));
    bub.position.y = 0.45; bub.scale.setScalar(scale); root.add(bub); root.userData.bub = bub;
  }
  root.traverse(o => o.userData.eid = e.id);
  scene.add(root);
  return root;
}

// ---------- Borger med HP ----------
// Hver borg har en bred HP-bar. Når den ødelegges, synker muren sammen i støv og steinblokker, og ruinen brenner til neste runde.
function makeCastles(grp) {
  G.castleFx = [0, 1].map(side => {
    const fort = side ? G.fort1 : G.fort0, hb = new THREE.Group(), z = side ? -WZ : D + WZ;
    const m = c => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, fog: false });
    const edge = new THREE.Mesh(barGeo, m(0x000000)), bg = new THREE.Mesh(barGeo, m(0x3a0e0e)), fg = new THREE.Mesh(barGeo, m(0x3dff5a));
    edge.scale.set(1.02, 1.5, 1); edge.renderOrder = 20; bg.renderOrder = 21; fg.renderOrder = 22; hb.add(edge, bg, fg); hb.scale.set(6, 3.2, 1); grp.add(hb);
    const ruin = new THREE.Group(), r = makeRng(5 + side);
    for (let i = 0; i < 34; i++) { const b = boulder(0.25 + r() * 0.5), q = (r() - 0.5) * 2; b.position.set(W / 2 + q * 3.4, 0.12, z + (side ? 1 : -1) * (0.3 + r() * 1.7)); b.rotation.set(r() * 6, r() * 6, r() * 6); ruin.add(b); }
    ruin.visible = false; grp.add(ruin);
    return { fort, hb, fg, ruin, z, side, k: 0, smoke: 0 };
  });
}
function syncCastles(dt) {
  if (!G.battle || !G.battle.castles) return;
  if (G.castleWorld !== G.world) { G.castleWorld = G.world; makeCastles(G.world); }
  for (const c of G.castleFx) {
    const s = G.battle.castles[c.side], my = c.side === SIDE(), near = my, f = Math.max(0, s.hp / s.maxHp);
    // din egen borg står nærmest kameraet, så baren ligger foran muren. Motstanderens henger foran porten, så klokka øverst ikke dekker den (Aron 28.12).
    c.hb.position.set(W / 2, near ? 0.5 : 1, c.z + (c.side ? 1 : -1) * (near ? 2.1 : 1.9)); c.hb.quaternion.copy(camera.quaternion); c.hb.visible = s.alive && (G.phase === 'battle' || G.phase === 'deploy');
    c.fg.scale.x = Math.max(0.001, f); c.fg.position.x = -(1 - f) / 2; c.fg.material.color.setHex(my ? 0x3dff5a : 0xff2e22);
    c.k = s.alive ? 0 : Math.min(1, c.k + dt / 1.1);
    const e = c.k * c.k; c.fort.scale.y = 1 - e * 0.62; c.fort.rotation.z = Math.sin(e * 3) * 0.012; c.fort.position.x = W / 2 + (c.k > 0 && c.k < 1 ? rnd(-0.08, 0.08) : s.hitT > 0 && s.alive ? rnd(-0.02, 0.02) : 0);
    c.ruin.visible = !s.alive; c.ruin.scale.y = 1;
    if (s.hitT > 0) s.hitT -= dt;
    if (!s.alive) {
      const n = c.k < 1 ? 10 : 1.1;
      for (let i = many(n); i > 0; i--) { const x = W / 2 + rnd(-3.4, 3.4); smoke(x, rnd(0.2, 1.4), c.z + rnd(-0.8, 0.8), 1, c.k < 1 ? 1.5 : 1, c.k < 1 ? 0xa8987e : 0x3a3430, 1.1); }
      for (let i = many(1.2); i > 0; i--) { const x = W / 2 + [-2.6, -1, 0.8, 2.4][Math.floor(Math.random() * 4)]; embers(x + rnd(-0.4, 0.4), 0.7, c.z, 1.6, 0.25, 0.26, 0xffb040, 0xe02a04, 1.8); }
    } else if (f < 0.5 && Math.random() < 0.3) smoke(W / 2 + rnd(-2.6, 2.6), 2.2, c.z, 1, 0.7, 0x3a3430, 1);
  }
}
const meshes = new Map();
function syncMeshes(dt, t) {
  const seen = new Set();
  if (!G.battle) return;
  [G.battle].forEach((lane, li) => {
    const ox = 0;
    for (const e of lane.entities) try {
      const key = e.id + ':' + (e.level || 0) + ':' + (e.growth || 0);
      seen.add(key);
      let m = meshes.get(key);
      const looks = !!(e.tech && e.tech.id);   // abilityen er kjøpt: figuren får nytt utseende
      if (m && m.userData.looks !== looks) { scene.remove(m); m = null; }
      if (!m) { m = createMesh(e); m.userData.looks = looks; meshes.set(key, m); }
      // tunge skapninger beveger seg rolig. Flygende løftes i takt med hvert vingeslag.
      const slow = m.userData.model.userData.slow, flapT = t * 18 * (slow || 1) + (slow ? parseInt(e.pid) || 0 : 0) * 1.7;
      const fy = e.flying ? FLY + (slow ? Math.cos(flapT) * 0.13 : Math.sin(t * 4 + e.x) * 0.12) : stepY(e.x, e.z), gy = e.flying ? stepY(e.x, e.z) : fy;
      m.position.set(ox + e.x, fy, e.z);
      m.userData.blob.position.y = 0.045 + gy - fy; m.userData.ring.position.y = 0.055 + gy - fy; m.userData.blob.material.opacity = 1; m.userData.blob.visible = e.alive;
      const model = m.userData.model;
      const up = e.alive, gone = up ? 0 : e.deadT || 0;
      model.rotation.y = lerpAngle(model.rotation.y, e.face || 0, Math.min(1, dt * (e.type === 'marksman' ? 28 : 10)));   // Marksman snur seg raskt mot neste mål
      const gf = model.userData.gaitF || 1;   // hvor raskt beina går (Barkbear: halv fart)
      const bob = e.moving && e.alive ? Math.abs(Math.sin((t * 10 * (slow && !e.flying ? slow : 1) + (slow ? 0 : e.x * 3)) * gf)) * (slow ? 0.11 : 0.08) : 0;
      model.position.y = bob;
      const sw = e.atk > 0 ? Math.sin((1 - e.atk / 0.25) * Math.PI) : 0;
      if (model.userData.anim === 'bear') bearAnim(model, e, dt * playSpeed());
      else if (model.userData.anim === 'talon') talonAnim(model, e, dt * playSpeed());
      else if (model.userData.anim === 'bow') bowAnim(model, e, dt * playSpeed());
      else if (model.userData.anim === 'xbow') xbowAnim(model, e, dt * playSpeed());
      else if (model.userData.anim === 'cast') castAnim(model, e, dt * playSpeed());
      else if (model.userData.anim === 'infernal') infernalAnim(model, e, dt * playSpeed());
      else if (model.userData.anim === 'treb') trebAnim(model, e, dt * playSpeed());
      else if (model.userData.anim) swordAnim(model, e, dt * playSpeed());
      else if (model.userData.swing) model.userData.swing.rotation.x = (model.userData.swingBase || 0) - 1.6 * sw * (model.userData.swingAmt || 1);
      healAnim(model, dt * playSpeed());
      if (model.userData.flap) { const fl = model.userData.flap; fl.position.y = 0.55 + Math.sin(t * 3 + e.x) * 0.06; fl['wing1'].rotation.z = 0.4 + Math.sin(t * 16) * 0.4; fl['wing-1'].rotation.z = -0.4 - Math.sin(t * 16) * 0.4; }
      // Frenzy: ulvene får en liten, pulserende rød glød fra første ulv i squaden er død (Aron 24.12)
      if (e.tech && e.tech.packRage) {
        const on = G.phase === 'battle' && e.alive && e.fallen > 0; let q = m.userData.frz;
        if (on && !q) { q = m.userData.frz = new THREE.Sprite(glowMat(0xf01000, 0)); q.position.y = 0.45; m.add(q); }
        if (q) { q.visible = on; if (on) { const p = 0.5 + 0.5 * Math.sin(t * 9 + e.x); q.material.opacity = 0.25 + 0.4 * p; q.scale.setScalar(1.15 + 0.25 * p); } }
      }
      // Sunder Armor: brennende ring rundt Cinder Knight, og sprukket skjold på dem som er svekket
      const fight = G.phase === 'battle' && e.alive;
      if (e.tech && e.tech.sunder) {
        let q = m.userData.sring; if (!q) { q = m.userData.sring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 72), new THREE.MeshBasicMaterial({ color: 0xff5a08, transparent: true, depthWrite: false })); q.rotation.x = -Math.PI / 2; q.position.y = 0.05; q.add(new THREE.Mesh(sunFillGeo, sunFillMat)); m.add(q); }
        q.scale.setScalar(e.tech.sunder); q.visible = fight;   // Big Blast kan gjøre ringen større
        if (fight && Math.random() < 0.3) { const a = Math.random() * 6.28; embers(e.x + Math.cos(a) * e.tech.sunder, 0.1, e.z + Math.sin(a) * e.tech.sunder, 1, 0.1, 0.15); }
      }
      // Roar: utropstegn over dem som er lokket.
      const lured = fight && e.tauntT > 0 && e.tauntBy && e.tauntBy.alive;
      if (lured && !m.userData.lure) { const w = m.userData.lure = textSprite('!', '#ffb040'); w.scale.set(1.5, 0.75, 1); w.position.set(0, m.userData.hb.position.y + 0.62, 0); m.add(w); }
      if (m.userData.lure) m.userData.lure.visible = lured;
      // Tipped Arrows: små grønne dråper stiger fra den som er forgiftet
      if (fight && e.poison && e.poison.length && Math.random() < 0.5 * pDensity) { const q = Math.random() * 6.283, R = e.radius * 1.1 + 0.1; const bl = e.poison[Math.floor(Math.random() * e.poison.length)].bleed; SPARKS.add(e.x + Math.cos(q) * R, fy + rnd(0.2, 1.1) * VIS * e.def.size, e.z + Math.sin(q) * R, 0, bl ? rnd(-0.9, -0.4) : rnd(0.3, 0.7), 0, rnd(0.5, 0.9), rnd(0.16, 0.26), bl ? 0xff4030 : 0x9ad850, bl ? 0x700808 : 0x2c6a10, 0, 0.9); }
      const sun = fight && e.sunderT > 0;
      if (sun && !m.userData.sund) { const w = m.userData.sund = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunderTex, depthWrite: false })); w.scale.setScalar(0.36); w.position.set(-0.42, m.userData.hb.position.y + 0.22 + (m.userData.rankUp || 0), 0); m.add(w); }
      if (m.userData.sund) m.userData.sund.visible = sun;
      const shat = fight && e.shattered;
      if (shat && !m.userData.shat) { const w = m.userData.shat = new THREE.Sprite(new THREE.SpriteMaterial({ map: shatterTex, depthWrite: false })); w.scale.setScalar(0.36); w.position.set(-0.42, m.userData.hb.position.y + 0.58 + (m.userData.rankUp || 0), 0); m.add(w); }
      if (m.userData.shat) m.userData.shat.visible = shat;
      // laget har mistet borgen: rød pil ned over hodet og mørk røyk rundt figuren
      const weak = e.alive && G.phase === 'battle' && !lane.castles[e.side].alive;
      if (weak && !m.userData.weak) { const w = m.userData.weak = textSprite('▼', '#ff4a3a'); w.scale.set(1.7, 0.85, 1); w.position.set(0.5, m.userData.hb.position.y + 0.24, 0); m.add(w); }
      if (m.userData.weak) m.userData.weak.visible = weak;
      if (weak && Math.random() < 0.05) smoke(e.x, fy + 0.3, e.z, 1, 0.45, 0x2a2430, 0.6);
      // bein som går, og en rolig pust når figuren står stille
      if (model.userData.legs) {
        const u = model.userData, going = e.moving && e.alive; u.gait = (u.gait || 0) + ((going ? 1 : 0) - (u.gait || 0)) * Math.min(1, dt * 10);
        if (e.flying) for (const [leg, ph] of u.legs) leg.rotation.x = 0.75 + Math.sin(flapT + ph) * 0.12;   // beina henger bakover i lufta
        else for (const [leg, ph] of u.legs) leg.rotation.x = Math.sin((t * 10 * (slow || 1) + (slow ? 0 : e.x * 3)) * gf + ph) * (u.beast ? 0.5 : 0.6) * u.gait;
        if (u.bearPose) bearLegs(u);
        if (u.brace) { u.legs[0][0].rotation.x += u.brace; u.legs[1][0].rotation.x -= u.brace; }   // Infernal: steget inn i slaget
        // tunge steg: kroppen vugger, og det smeller støv ut når foten treffer bakken
        if (slow && going && !e.flying) { const st = Math.sin(t * 10 * slow); if (u.body) u.body.rotation.z = st * 0.06; const sg = Math.floor(t * 10 * slow / Math.PI); if (u.stepN !== sg) { if (u.stepN !== undefined) burst(e.x, 0.1, e.z, 0x9a8a74, 9, 2, 0.9, 0.6, 1, false); u.stepN = sg; } } else if (slow && !e.flying && u.body) u.body.rotation.z *= 0.9;
        if (u.body && !u.beast) u.body.position.y = (u.bodyY ?? (u.bodyY = u.body.position.y)) + Math.sin(t * 2.2 + e.x * 2) * 0.008 * (1 - u.gait);
      }
      if (model.userData.aura) { const f = 0.85 + 0.15 * Math.sin(t * 7 + e.x * 5) * Math.sin(t * 11 + e.z); model.userData.aura.material.opacity = 0.35 * f; m.userData.warm.material.opacity = e.alive ? 0.6 * f : 0; }
      if (model.userData.spin) { model.userData.spin.rotation.y = t * 1.6; }
      // katapulten er tom etter skuddet, og en ny stein legges i skåla mens den lader
      if (model.userData.load) model.userData.load.scale.setScalar(Math.max(0.001, Math.min(1, (e.cd * 0.62 - e.cdT) / 0.25)));
      if (model.userData.recoil) model.userData.recoil.scale.y = 1 - 0.25 * sw;
      const punch = e.atk > 0 && !model.userData.anim ? 1 + e.atk * 0.2 : 1;
      model.scale.setScalar(VIS * (e.def ? e.def.size : e.merc ? e.size : e.boss ? 2.4 : e.small ? 0.68 : 1) * (up ? punch : Math.max(0.01, 1 - gone * 1.6)));
      if (model.children[0] && model.children[0]['wing1']) { const w = model.children[0]; const wp = model.userData.wingPose, wz = Math.sin(flapT) * 0.5 * (1 - (wp ? wp.w : 0)) + (wp ? wp.z * wp.w : 0); if (wp) { w['wing1'].rotation.y = wp.y; w['wing-1'].rotation.y = -wp.y; } w['wing1'].rotation.z = wz; w['wing-1'].rotation.z = -wz; }
      const hb = m.userData.hb;
      hb.quaternion.copy(camera.quaternion);
      const f = Math.max(0, e.hp / e.maxHp);
      const fv = Math.max(0.001, healBar(m.userData, f, dt * playSpeed())); m.userData.fg.scale.x = fv; m.userData.fg.position.x = -(1 - fv) / 2;
      // HP-baren vises bare når figuren tar skade, og skjules 3 sekunder etter siste treff
      const ud = m.userData; if (e.hitT > 0 || e.hp < ud.hpSeen) ud.barT = 3; else if (ud.healB > 0) ud.barT = Math.max(ud.barT || 0, 1.2); else ud.barT = Math.max(0, (ud.barT || 0) - dt); ud.hpSeen = e.hp;
      hb.visible = up && G.phase === 'battle' && ud.barT > 0;
      m.userData.ring.material.color.setHex(e.charm > 0 ? COLORS.charm : mine(e) ? (own(e) && G.selPid === e.pid ? 0xf2c14e : own(e) ? COLORS.you : 0x7fd0c0) : COLORS.foe);
      m.userData.ring.visible = SHOW_RINGS || (own(e) && G.selPid === e.pid);   // uten ringer: bare squaden du har valgt er markert
      if (m.userData.bub) m.userData.bub.visible = e.shield > 0 && e.alive;
      // Blinker gull når squaden har nok XP til å gå opp et level
      const lvl = e.place && e.alive && own(e) && G.phase === 'deploy' && rankReady(e.place) && e.place.calm !== G.round;   // aldri i kamp, og ikke mer den runden når squaden nettopp fikk Upgrade (Aron 23.12)
      if (lvl) { const f = 0.5 + 0.5 * Math.sin(t * 8); m.userData.ring.material.color.setHex(f > 0.5 ? 0xffd24a : 0xfff2b0); m.userData.ring.scale.setScalar((e.def ? e.def.size : 1) * VIS * (1.1 + f * 0.35)); }
      else if (m.userData.glowOn) m.userData.ring.scale.setScalar((e.def ? e.def.size : 1) * VIS);
      m.userData.glowOn = lvl;
      if (lvl !== m.userData.goldOn) {
        m.userData.goldOn = lvl;
        model.traverse(o => { if (o.isMesh && o.material.emissive) { if (o.material.userData.em === undefined) { o.material.userData.em = o.material.emissive.getHex(); o.material.userData.ei = o.material.emissiveIntensity; } o.material.emissive.setHex(lvl ? 0xc89a20 : o.material.userData.em); o.material.emissiveIntensity = lvl ? 0.55 : o.material.userData.ei; } });
      }
      const op = e.stealthT > 0 ? 0.25 : e.spirit ? 0.7 : e.raised ? 0.62 : 1;
      if (m.userData.op !== op) {
        // gjennomsiktighet må bygges inn i materialet på nytt (needsUpdate), og omrisset skjules imens
        if (m.userData.op !== undefined || op < 1) model.traverse(o => { if (!o.isMesh) return; if (o.userData.ol) { o.visible = op === 1; return; } const u = o.material.userData; if (u.base === undefined) { u.base = o.material.opacity; u.tr = o.material.transparent; } o.material.transparent = u.tr || op < 1; o.material.opacity = u.base * op; o.material.needsUpdate = true; });
        m.userData.op = op;
      }
      heroMarks(e, m, model, fight, fy, t);
      if (e.hitT > 0 && e.alive) model.position.y += 0.04;
      m.visible = (up || gone < 0.6) && !(G.phase === 'deploy' && !mine(e) && e.fresh === G.round);
    } catch (err) { oopsAt(e.type, err); }   // én figur som feiler, skal ikke stoppe tegningen av resten
  });
  for (const [k, m] of meshes) if (!seen.has(k)) { scene.remove(m); meshes.delete(k); }
}
// ---------- Sverd-animasjon ----------
// Et hugg i tre deler: løft sverdet bak hodet (oppladning), hugg diagonalt ned over kroppen, og tilbake til vakt.
// Oppladningen starter rett før neste angrep (ut fra nedtellingen i kampen), så selve treffet kommer midt i hugget.
// Positurer: arm = rotasjon på skulderen (x = løft fram/opp, z = ut til siden/over kroppen), twist = vri i overkroppen, lean = lene fram.
const POSES = {
  dual: null,
  sword: { guard: { x: -0.55, z: 0.12, twist: 0, lean: 0 }, raised: { x: -2.75, z: 0.55, twist: 0.4, lean: -0.06 }, strike: { x: -0.15, z: -0.75, twist: -0.5, lean: 0.16 } },
  spear: { guard: { x: -0.45, z: 0.12, twist: 0, lean: 0 }, raised: { x: 0.45, z: 0.12, twist: 0.45, lean: -0.04 }, strike: { x: -1.45, z: -0.12, hx: 1, twist: -0.5, lean: 0.22 } },   // Warden stikker rett fram
  // Slayer (Aron 24.12): øksa holdes med eggen framover, og huggene veksler mellom skrått ned (great), rett ned (chop) og fra siden (side).
  // hx (0-1): hvor mye øksa legges i forlengelsen av armene. y = armens vri, twist = overkroppen, roll = vrir øksa rundt skaftet så eggen går først i hugget (0 = mot siden, -1.57 = framover/ned).
  great: { guard: { x: -0.9, z: 0, twist: 0, lean: 0, roll: -1.57 }, raised: { x: -2.6, y: -0.55, z: 0, hx: 0.8, twist: -0.6, lean: -0.14, roll: -1.0 }, strike: { x: -0.8, y: 0.65, z: 0, hx: 1, twist: 0.6, lean: 0.32, roll: -0.85 } },
  side: { guard: { x: -0.9, z: 0, twist: 0, lean: 0, roll: -1.57 }, raised: { x: -1.75, y: -1.15, z: 0, hx: 1, twist: -0.75, lean: -0.04, roll: -0.35 }, strike: { x: -1.2, y: 1.1, z: 0, hx: 1, twist: 0.75, lean: 0.16, roll: -0.3 } },
  // Execution (Slayer-tech, Aron 25.12): øksa bak og ut til siden under løpet, og rett ut når den slår en hel runde rundt seg
  charge: { x: -1.5, y: -1.15, z: 0, hx: 0.8, twist: -0.55, lean: 0.35, roll: -0.35 }, whirl: { x: -1.35, y: -0.2, z: 0, hx: 1, twist: 0, lean: 0.12, roll: -0.3 },
  chop: { guard: { x: -0.9, z: 0, twist: 0, lean: 0, roll: -1.57 }, raised: { x: -3.0, z: 0, hx: 0.75, twist: 0, lean: -0.22, roll: -1.57 }, strike: { x: -0.75, z: 0, hx: 1, twist: 0, lean: 0.42, roll: -1.57 } }
};
const ease = t => t * t * (3 - 2 * t), easeIn = t => t * t * t;
function mixPose(a, b, f) { const m = k => (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * f; return { x: m('x'), y: m('y'), z: m('z'), hx: m('hx'), twist: m('twist'), lean: m('lean'), roll: m('roll') }; }
const SWINGS = ['great', 'chop', 'side'], SPIN = 0.32;   // SPIN = sekunder på en hel runde (Execution)
// Lyst spor etter øksebladet mens Slayeren snurrer, så man ser hvor langt slaget når
// Et lysende spor i lufta der våpenet går: halen er sterkest rett bak bladet. turn = hvor langt rundt det går, to = figuren den følger
const arcGeo = (() => { const g = new THREE.RingGeometry(0.34, 1, 40, 1, 0, 2.6), n = g.attributes.position.count, c = new Float32Array(n * 3), p = g.attributes.position; for (let i = 0; i < n; i++) { let a = Math.atan2(p.getY(i), p.getX(i)); if (a < -1e-6) a += 6.283; const k = Math.pow(1 - a / 2.6, 1.3) * (Math.hypot(p.getX(i), p.getY(i)) > 0.6 ? 1 : 0.25); c.fill(k, i * 3, i * 3 + 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; })();
function swingArc(x, z, r, face, turn, col, to) {
  const m = new THREE.Mesh(arcGeo, new THREE.MeshBasicMaterial({ color: col, vertexColors: true, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })), T = turn > 6 ? SPIN : 0.16;
  m.rotation.order = 'XYZ'; m.scale.setScalar(r); m.userData.keep = true; scene.add(m);
  fx.push({ o: m, t: 0, life: T + 0.22, upd: f => { const q = Math.min(1, f.t / T), a = face + (turn > 6 ? 0 : turn / 2) - turn * q; if (to && to.alive) { x = to.x; z = to.z; } m.position.set(x, 0.75, z); m.rotation.set(-Math.PI / 2, 0, a - Math.PI / 2); m.material.opacity = f.t < T ? 0.95 : 0.95 * (1 - (f.t - T) / 0.22); } });
}
function whirlTrail(e, w, now) {
  const n = many(26); for (let i = 0; i < n; i++) { const a = w.a === undefined ? now : w.a + (now - w.a) * i / n, r = w.r * rnd(0.72, 1); SPARKS.add(e.x + Math.sin(a) * r, 0.75 + rnd(-0.06, 0.06), e.z + Math.cos(a) * r, 0, 0, 0, rnd(0.14, 0.24), rnd(0.2, 0.36), 0xffffff, 0x8a9098, 0, 0.7); }
  w.a = now;
}
function swordAnim(model, e, dt) {
  const ud = model.userData, L = e.leap;
  const P = ud.anim === 'great' ? POSES[SWINGS[(ud.cut || 0) % 3]] : POSES[ud.anim] || POSES.sword;
  if (ud.st === undefined) ud.st = 9;
  if (e.atk > (ud.prevAtk || 0) + 0.01) { ud.st = 0; ud.hit = true; ud.alt = !ud.alt; }     // nytt angrep startet akkurat nå (Berserker veksler mellom øksene)
  ud.prevAtk = e.atk; ud.st += dt;
  if (window.__animST !== undefined && e.alive) ud.st = window.__animST;   // bare for automatiske tester
  const T1 = ud.anim === 'great' ? 0.14 : 0.1, HOLD = 0.1, BACK = 0.35, WIND = ud.anim === 'great' ? 0.45 : 0.3;
  let pose, lunge = 0;
  if (L) {   // stormer fram mot målet
    if (ud.leapOf !== L) { ud.leapOf = L; ud.leapFrom = ud.pose || P.guard; }
    pose = mixPose(ud.leapFrom, POSES.charge, ease(Math.min(1, L.t / 0.14))); ud.st = 9;
  }
  else if (ud.whirl) {   // en hel runde med øksa rett ut, så tilbake til vakt
    const w = ud.whirl; w.t += dt; const f = Math.min(1, w.t / SPIN), b = ease(Math.max(0, Math.min(1, (w.t - SPIN) / BACK)));
    pose = b ? mixPose(POSES.whirl, P.guard, b) : mixPose(POSES.charge, POSES.whirl, Math.min(1, f * 5));
    model.rotation.y = (e.face || 0) - Math.PI * 2 * f; ud.st = 9; ud.hit = false;
    if (f < 1) whirlTrail(e, w, model.rotation.y);
    if (b >= 1 || !e.alive) ud.whirl = null;
  }
  else if (ud.st < T1) { const f = easeIn(ud.st / T1); pose = mixPose(P.raised, P.strike, f); lunge = f; }
  else if (ud.st < T1 + HOLD) { pose = mixPose(P.strike, P.strike, 0); lunge = 1; }   // mixPose fyller inn 0 der positurer mangler y og hx, ellers forsvinner armen
  else if (ud.st < T1 + HOLD + BACK) { const f = ease((ud.st - T1 - HOLD) / BACK); pose = mixPose(P.strike, P.guard, f); lunge = 1 - f; }
  else {
    if (ud.hit) { ud.hit = false; ud.cut = (ud.cut || 0) + 1; }   // neste hugg blir av en annen type
    // står i kamp og venter på neste slag: løft sverdet mens nedtellingen går mot null
    const fighting = e.alive && e.target && e.target.alive && !e.moving && fightTime();
    const w = fighting ? ease(Math.max(0, Math.min(1, 1 - e.cdT / WIND))) : 0;
    pose = mixPose(P.guard, P.raised, w);
  }
  ud.pose = pose;
  // Berserker: annethvert slag med venstre øks (speilvendt), den andre armen holdes i vakt
  const left = ud.anim === 'dual' && ud.alt, g0 = P.guard;
  const arm = left ? ud.armL : ud.swing, other = left ? ud.swing : ud.armL, sg = left ? -1 : 1;
  arm.rotation.order = 'YXZ'; arm.rotation.set(pose.x, pose.y * sg, pose.z * sg);
  if (ud.anim === 'dual' && other) { other.rotation.order = 'YXZ'; other.rotation.set(g0.x, 0, g0.z * -sg); }
  if (left) pose = Object.assign({}, pose, { twist: -pose.twist });
  // flail: kula henger etter og svinger med bevegelsen
  if (ud.flail) ud.flail.rotation.x = 0.8 * Math.sin(ud.st * 18) * Math.exp(-ud.st * 3) + (pose.x - g0.x) * 0.5;
  if (ud.hand && ud.hand.children[0]) {
    // legg klingen i forlengelsen av armen: hånden roteres slik at klingens retning blir armens retning (ned langs armen)
    if (!ud.alongQ) { ud.alongQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI).multiply(ud.hand.children[0].quaternion.clone().invert()); ud.idQ = new THREE.Quaternion(); }
    ud.hand.quaternion.copy(ud.idQ).slerp(ud.alongQ, pose.hx);
    if (ud.anim === 'great') { const w = ud.hand.children[0]; if (!ud.weapQ) { ud.weapQ = w.quaternion.clone(); ud.rollQ = new THREE.Quaternion(); } w.quaternion.copy(ud.weapQ).multiply(ud.rollQ.setFromAxisAngle(UP, pose.roll)); }
  }
  if (ud.anim === 'great' && ud.armL) { ud.armL.rotation.order = 'YXZ'; ud.armL.rotation.set(pose.x + 0.1, pose.y - 0.35, -0.45 - pose.z * 0.3); }   // venstre hånd holder også
  if (ud.body) { ud.body.rotation.y = pose.twist; ud.body.rotation.x = pose.lean; }
  const fc = e.face || 0; const fwd = lunge * 0.12; model.position.x = Math.sin(fc) * fwd; model.position.z = Math.cos(fc) * fwd;
}
// ---------- Great Eagle: stup med klørne ----------
// Før angrepet stiger ørnen, legger hodet bakover og løfter vingene. Så stuper den fram med klørne først, river, og slår seg opp igjen med et kraftig vingeslag.
// y = høyde, out = hvor langt fram, tilt = kroppens vinkel (minus = nesa opp), claw = beina fram, wz/wy = vingene opp/bakover, w = hvor mye positur styrer over vanlig flaksing
const TALON = {
  fly: { y: 0, out: 0, tilt: 0, claw: 0, head: 0, wz: 0, wy: 0, w: 0 },
  rise: { y: 0.55, out: -0.35, tilt: -0.4, claw: -0.5, head: 0.35, wz: 1.0, wy: 0, w: 1 },
  hit: { y: -0.6, out: 0.6, tilt: -0.75, claw: -0.95, head: 0.75, wz: 0.55, wy: 0.45, w: 1 },
  push: { y: 0.1, out: 0.1, tilt: -0.25, claw: -0.3, head: 0.2, wz: -0.75, wy: 0, w: 1 }
};
function mixTalon(a, b, f) { const o = {}; for (const k in a) o[k] = a[k] + (b[k] - a[k]) * f; return o; }
function talonAnim(model, e, dt) {
  const ud = model.userData, P = TALON, HIT = 0.13, HOLD = 0.1, PUSH = 0.24, BACK = 0.16, WIND = 0.26;
  if (ud.st === undefined) ud.st = 9;
  if (e.atk > (ud.prevAtk || 0) + 0.01) ud.st = 0;
  ud.prevAtk = e.atk; ud.st += dt;
  if (window.__animST !== undefined && e.alive) ud.st = window.__animST;   // bare for automatiske tester
  let t = ud.st, p;
  if (t < HIT) p = mixTalon(P.rise, P.hit, easeIn(t / HIT));
  else if ((t -= HIT) < HOLD) p = P.hit;
  else if ((t -= HOLD) < PUSH) p = mixTalon(P.hit, P.push, ease(t / PUSH));
  else if ((t -= PUSH) < BACK) p = mixTalon(P.push, P.fly, ease(t / BACK));
  else {
    const fighting = e.alive && e.target && e.target.alive && !e.moving && fightTime();
    p = mixTalon(P.fly, P.rise, fighting ? ease(Math.max(0, Math.min(1, 1 - e.cdT / WIND))) : 0);
  }
  const air = e.target && e.target.flying, fc = e.face || 0;
  model.position.x = Math.sin(fc) * p.out; model.position.z = Math.cos(fc) * p.out; model.position.y += p.y * (p.y >= 0 ? 1 : air ? 0.15 : (FLY - 0.6) / 0.6);   // mot flygende stuper den ikke ned
  if (ud.body) ud.body.rotation.x = p.tilt;
  if (ud.claws) ud.claws.rotation.x = p.claw;
  if (ud.head) ud.head.rotation.x = p.head;
  ud.wingPose = { z: p.wz, y: p.wy, w: p.w };
}
// ---------- Barkbear og Wolf Pack: reiser seg og slår med labbene ----------
// Bjørnen løfter forkroppen rundt hoftene og slår skrått ned: høyre labb, venstre labb, og så begge labbene i bakken med hele vekta.
// a = hvor mye den reiser seg, p = labben som slår, q = den andre labben (minus = fram og opp), y = labben ut til siden, tw = vri i kroppen, hd = hodet, out = steg fram
const BEAR = {
  rest: { a: 0, p: 0, q: 0, y: 0, tw: 0, hd: 0, out: 0, w: 0 },
  up: { a: 0.8, p: -2.5, q: -0.9, y: 0.75, tw: 0.38, hd: 0.35, out: -0.14, w: 1 }, hit: { a: 0.22, p: -0.75, q: -0.35, y: -0.6, tw: -0.42, hd: 0.3, out: 0.3, w: 1 },
  up2: { a: 1.08, p: -2.5, q: -2.5, y: 0.3, tw: 0, hd: 0.25, out: -0.2, w: 1 }, hit2: { a: -0.06, p: -0.55, q: -0.55, y: -0.05, tw: 0, hd: 0.45, out: 0.34, w: 1 }
};
function bearAnim(model, e, dt) {
  const ud = model.userData, sp = Math.min(1, e.cd || 1), big = e.type === 'wolfpack' ? 0.6 : 1, HIT = 0.11 * sp, HOLD = 0.1 * sp, BACK = 0.3 * sp, WIND = 0.42 * sp;   // raskere angrep = raskere bevegelse
  if (ud.st === undefined) { ud.st = 9; ud.n = 0; }
  if (e.atk > (ud.prevAtk || 0) + 0.01) { ud.st = 0; ud.slam = ud.n % 3 === 2; ud.left = ud.n % 3 === 1; ud.n++; ud.dust = ud.slam; }
  ud.prevAtk = e.atk; ud.st += dt;
  let t = ud.st, k; const now = ud.slam ? [BEAR.up2, BEAR.hit2] : [BEAR.up, BEAR.hit];
  if (t < HIT) k = mixTalon(now[0], now[1], easeIn(t / HIT));
  else if ((t -= HIT) < HOLD) k = now[1];
  else if ((t -= HOLD) < BACK) k = mixTalon(now[1], BEAR.rest, ease(t / BACK));
  else {
    // reiser seg rett før neste slag, ut fra nedtellingen i kampen
    const fighting = e.alive && e.target && e.target.alive && !e.moving && fightTime(), w = fighting ? ease(Math.max(0, Math.min(1, 1 - e.cdT / WIND))) : 0;
    ud.left = ud.n % 3 === 1; k = mixTalon(BEAR.rest, ud.n % 3 === 2 ? BEAR.up2 : BEAR.up, w);
  }
  if (ud.dust && ud.st >= HIT && e.alive) { ud.dust = false; const x = model.parent.position.x + Math.sin(e.face || 0) * 0.95 * big, z = e.z + Math.cos(e.face || 0) * 0.95 * big; burst(x, 0.12, z, 0x9a8a74, 12 * big, 2.4 * big, 0.8, 0.5 * big, 1, false); if (big === 1) ringFx(x, z, 0.8, 0xd8c0a0); }
  ud.bearPose = k; const fc = e.face || 0; model.position.x = Math.sin(fc) * k.out; model.position.z = Math.cos(fc) * k.out;
  // kroppen dreier rundt hoftene (ud.hip), ikke rundt bakken
  const sg = ud.left ? -1 : 1, b = ud.body; if (!ud.bq) { ud.bq = new THREE.Quaternion(); ud.bv = new THREE.Vector3(); ud.be = new THREE.Euler(0, 0, 0, 'YXZ'); }
  ud.bq.setFromEuler(ud.be.set(-k.a, k.tw * sg, 0, 'YXZ')); b.quaternion.copy(ud.bq);
  const hip = ud.hip, s = b.scale.x; b.position.copy(ud.bv.copy(hip).multiplyScalar(-s).applyQuaternion(ud.bq)).addScaledVector(hip, s);
  if (ud.head) ud.head.rotation.x = k.a * 0.55 + k.hd * k.w;
}
// ---------- Infernal: tunge steinnever ----------
// Hammerslag over skulderen med høyre, så venstre, og så begge nevene i bakken. Slaget starter litt før skaden kommer, så neven treffer akkurat da.
// h = armen som slår, o = den andre armen (minus = fram og opp), hz/oz = ut til siden, tw = vri i kroppen, ln = lener seg fram, hd = hodet, out = steg fram, st = bein fram, y = reiser seg eller synker ned
const INFERNAL = {
  rest: { h: -0.5, o: -0.5, hz: 0.14, oz: 0.14, tw: 0, ln: 0.2, hd: 0, out: 0, st: 0, y: 0 },
  up: { h: -3.0, o: -0.95, hz: 0.5, oz: 0.3, tw: 0.6, ln: -0.16, hd: 0.12, out: -0.14, st: -0.18, y: 0.03 }, hit: { h: -0.85, o: 0.45, hz: -0.28, oz: 0.4, tw: -0.6, ln: 0.6, hd: -0.4, out: 0.3, st: 0.45, y: -0.05 },
  up2: { h: -3.05, o: -3.05, hz: 0.16, oz: 0.16, tw: 0, ln: -0.3, hd: 0.2, out: -0.18, st: -0.12, y: 0.06 }, hit2: { h: -0.95, o: -0.95, hz: -0.1, oz: -0.1, tw: 0, ln: 0.85, hd: -0.55, out: 0.32, st: 0.35, y: -0.09 }
};
const infV = new THREE.Vector3();
function infernalAnim(model, e, dt) {
  const ud = model.userData, HIT = 0.13, HOLD = 0.16, BACK = 0.42, WIND = 0.8, I = INFERNAL;
  if (ud.st === undefined) { ud.st = 9; ud.n = 0; }
  if (e.atk > (ud.prevAtk || 0) + 0.01) { ud.st = 0; ud.was = ud.n % 3; ud.n++; }
  ud.prevAtk = e.atk; ud.st += dt;
  const fighting = e.alive && e.target && e.target.alive && !e.moving && fightTime(), left = Math.max(0, e.cdT), next = ud.n % 3;
  let k, mode = next, fall = false;
  if (ud.st < HOLD + BACK) { mode = ud.was; k = mixTalon(mode === 2 ? I.hit2 : I.hit, I.rest, ease(Math.max(0, (ud.st - HOLD) / BACK))); }
  else if (fighting && left < HIT) { fall = true; k = mixTalon(next === 2 ? I.up2 : I.up, next === 2 ? I.hit2 : I.hit, easeIn(1 - left / HIT)); }
  else k = mixTalon(I.rest, next === 2 ? I.up2 : I.up, fighting ? ease(Math.max(0, Math.min(1, (HIT + WIND - left) / (WIND * 0.85)))) : 0);
  // dempet følging, så overgangen er myk også når målet dør midt i et slag
  const sg = mode === 1 ? -1 : 1, R = sg > 0 ? [k.h, k.hz] : [k.o, k.oz], L = sg > 0 ? [k.o, k.oz] : [k.h, k.hz];
  const to = { rx: R[0], rz: R[1], lx: L[0], lz: -L[1], tw: k.tw * sg, ln: k.ln, hd: k.hd, out: k.out, st: k.st * sg, y: k.y }, N = ud.ip || (ud.ip = Object.assign({}, to)), f = 1 - Math.exp(-dt * 45); for (const i in to) N[i] += (to[i] - N[i]) * f;
  ud.swing.rotation.set(N.rx, 0, N.rz); ud.armL.rotation.set(N.lx, 0, N.lz);
  // kroppen bøyer seg i hoftene, ikke rundt føttene
  const b = ud.body, s = b.scale.x, HIP = 0.36 * s; b.rotation.order = 'YXZ'; b.rotation.x = N.ln; b.rotation.y = N.tw; ud.bodyY = HIP * (1 - Math.cos(N.ln)) + N.y; const bz = -Math.sin(N.ln) * HIP; b.position.x = Math.sin(N.tw) * bz; b.position.z = Math.cos(N.tw) * bz;
  if (ud.head) { ud.head.rotation.x = N.hd; ud.head.rotation.y = -N.tw * 0.7; }
  ud.brace = N.st; const fc = e.face || 0; model.position.x = Math.sin(fc) * N.out; model.position.z = Math.cos(fc) * N.out;
  // grønn ild etter nevene på vei ned
  if (e.type === 'infernal' && e.alive && (fall || ud.st < 0.06)) for (const [arm, on] of [[ud.swing, mode !== 1], [ud.armL, mode !== 0]]) if (on) { arm.localToWorld(infV.set(0, -0.34, 0.04)); embers(infV.x, infV.y, infV.z, 3, 0.1, 0.2, FEL.hot, FEL.cool, 0.4); }
}
// Forbeina følger kroppen når den reiser seg. Kalles etter at gangen er satt, og tar over så mye som positurens w sier.
function bearLegs(u) {
  const k = u.bearPose; [0, 1].forEach(i => {
    const L = u.legs[i][0], hits = (i === 0) === !!u.left, out = i ? 1 : -1; if (!L.userData.p0) L.userData.p0 = L.position.clone();
    L.position.copy(L.userData.p0).sub(u.hip).applyQuaternion(u.bq).add(u.hip);
    L.rotation.order = 'YXZ'; L.rotation.set(L.rotation.x * (1 - k.w) + (hits ? k.p : k.q), k.y * out * (hits ? 1 : 0.3), 0);
  });
}
// ---------- Trebuchet ----------
// Motvekta faller og armen slynger steinen over: svingen starter TREB.swing sekunder før skuddet, så steinen slipper akkurat da. Etterpå vipper armen seg til ro og trekkes ned igjen.
// arm = armens vinkel (minus = lang ende nede bak), sl = slyngas vinkel sett fra bakken (0 = henger rett ned, -1.57 = ligger framover i renna)
const TREB = { swing: 0.42, load: -0.85, end: 1.95, slLoad: -1.35, slEnd: 3.5, rest: 0.55, back: 1.5 };
function trebAnim(model, e, dt) {
  const ud = model.userData, T = TREB; if (ud.st === undefined) { ud.st = 9; ud.aA = T.load; ud.aS = T.slLoad; }
  if (e.atk > (ud.prevAtk || 0) + 0.01) ud.st = 0;
  ud.prevAtk = e.atk; ud.st += dt;
  const fighting = e.alive && e.target && e.target.alive && !e.moving && fightTime(), t = ud.st; let a, sl;
  if (t < T.rest) { const q = t / T.rest; a = T.end + Math.sin(q * 9) * 0.28 * (1 - q); sl = T.slEnd + (Math.PI * 2 - T.slEnd) * ease(Math.min(1, q * 1.3)); }
  else if (t < T.rest + T.back) { const q = ease((t - T.rest) / T.back); a = T.end + (T.load - T.end) * q; sl = Math.PI * 2 + T.slLoad * q; }
  else { const f = fighting && e.cdT < T.swing ? easeIn(1 - Math.max(0, e.cdT) / T.swing) : 0; a = T.load + (T.end - T.load) * f; sl = T.slLoad + (T.slEnd - T.slLoad) * f; }
  const k = 1 - Math.exp(-dt * 40); if (Math.abs(sl - ud.aS) > 4.5) ud.aS += Math.PI * 2 * Math.sign(sl - ud.aS);
  ud.aA += (a - ud.aA) * k; ud.aS += (sl - ud.aS) * k;
  ud.swing.rotation.x = ud.aA; ud.counter.rotation.x = -ud.aA + Math.sin(t * 6) * 0.12 * Math.exp(-t * 1.5); ud.sling.rotation.x = ud.aS - ud.aA;
}
// ---------- Ranger: bueskyting ----------
// Én jevn runde som følger nedtellingen i kampen: slipp, hent ny pil i koggeret, legg den på strengen, spenn buen, hold. Skuddet går når buen er helt spent.
// q er hvor langt i runden figuren er (0 = akkurat sluppet, 1 = helt spent). Når den går mot fienden, holder den buen spent.
const BOW = { slip: 0.08, reach: 0.27, nock: 0.42, full: 0.92, rest: -0.1, draw: -0.38, arm: 0.265 }, bowUp = new THREE.Vector3(0, -1, 0), bA = new THREE.Vector3(), bB = new THREE.Vector3(), bC = new THREE.Vector3(), bQ = new THREE.Quaternion(), bLow = new THREE.Quaternion(), bE = new THREE.Euler();
// Ranger og Marksman går med våpenet senket, og løfter det først når de nesten er framme og skal skyte (Aron 23.12). 0 = løftet, 1 = senket.
function weaponLow(ud, e, dt, on) {
  if (ud.wl === undefined) { ud.wl = 0; ud.wlT = 0; }
  if (!e.alive) return ud.wl;
  let walk = on && e.moving; const t = e.target;
  if (walk && t) {   // under 0,4 s igjen å gå: løft våpenet, så det er oppe til første skudd
    const x = t.castle ? Math.max(t.x - A.castleHalf, Math.min(t.x + A.castleHalf, e.x)) : t.x;
    if (Math.hypot(x - e.x, t.z - e.z) - (e.range + t.radius + e.radius * 0.5) < e.speed * 0.4) walk = false;
  }
  ud.wlT = walk ? ud.wlT + dt : 0;   // korte steg mellom to skudd senker det ikke
  ud.wl = walk && ud.wlT > 0.3 ? Math.min(1, ud.wl + dt / 0.35) : walk ? ud.wl : Math.max(0, ud.wl - dt / 0.3);
  return ud.wl;
}
function bowAnim(model, e, dt) {
  const ud = model.userData, B = BOW, on = fightTime() && e.alive;
  if (ud.q === undefined) { ud.q = B.nock; ud.handDir = bowUp.clone().setLength(1).applyAxisAngle(new THREE.Vector3(1, 0, 0), Math.atan2(0.05, 0.26) * -1); }
  if (e.atk > (ud.prevAtk || 0) + 0.01) ud.q = 0;
  ud.prevAtk = e.atk;
  if (e.alive) { const want = on ? Math.max(0, Math.min(1, 1 - e.cdT / (e.cd || 1))) : B.nock, step = dt / (e.cd || 1) * 2; ud.q = want > ud.q ? Math.min(want, ud.q + step) : on ? ud.q : Math.max(want, ud.q - step); }
  const q = ud.q, seg = (a, b) => ease(Math.max(0, Math.min(1, (q - a) / (b - a))));
  const low = ease(weaponLow(ud, e, dt, on)), up = 1 - low;
  const pull = (q < B.nock ? 0 : seg(B.nock, B.full)) * up, snap = (q < B.slip ? 1 : 1 - seg(B.slip, B.reach)) * up;   // snap: overkroppen står igjen et øyeblikk etter skuddet
  const tw = -0.15 - 0.95 * Math.max(pull, snap), arrow = q >= (B.reach + B.nock) / 2 && low < 0.5;
  ud.body.rotation.y = tw; ud.body.rotation.x = 0; if (ud.head) ud.head.rotation.y = -tw * 0.92;
  // buearmen peker rett fram uansett hvor mye overkroppen er vridd, og buen står loddrett
  const inv = bQ.setFromEuler(bE.set(0, -tw, 0)), kick = q < B.slip ? (1 - q / B.slip) * 0.12 : 0;
  bA.set(-0.17 - low * 0.1, 0.12 + kick - low * 1.25, 1 - low * 0.55).normalize().applyQuaternion(inv);
  ud.swing.quaternion.setFromUnitVectors(ud.handDir, bA);
  ud.hand.quaternion.copy(ud.swing.quaternion).invert().multiply(inv); if (low) ud.hand.quaternion.multiply(bLow.setFromEuler(bE.set(low * 1.05, 0, low * 0.15)));   // senket: buen ligger skrått langs siden
  // strengen og pila
  const buzz = q < 0.2 ? Math.sin(q * 160) * 0.03 * (1 - q / 0.2) : 0, z = B.rest + (B.draw - B.rest) * pull + buzz;
  for (const [s, o] of [[1, ud.strT], [-1, ud.strB]]) { bB.set(0, -s * 0.37 * (ud.bowK || 1), z + 0.04); o.scale.y = bB.length() / 0.08; o.quaternion.setFromUnitVectors(bowUp, bB.normalize()); }
  ud.arrow.visible = arrow; ud.arrow.position.z = z;
  // trekkhånda: strengen (nock) -> bakover etter slippet -> koggeret -> strengen igjen
  const L = ud.armL, sh = L.position; bB.copy(bA).multiplyScalar(B.arm).add(ud.swing.position);                       // buehånda
  bC.set(0, 0, z - 0.02).applyQuaternion(inv).add(bB); const nock = bC;
  if (q < B.nock) {
    bA.set(0, 0, B.draw - 0.1).applyQuaternion(inv).add(bB);                                                          // der hånda var da den slapp
    bE.set(-0.2, 0.86, -0.17); const a = seg(B.slip, B.reach), b = seg(B.reach, B.nock);
    bA.lerp(bB.set(bE.x, bE.y, bE.z), a); nock.lerpVectors(bA, nock, b);
  }
  if (low) { bE.set(0.04, -0.26, 0.05 + Math.sin(e.x * 3 + e.z * 3) * 0.05); nock.lerp(bB.set(sh.x + bE.x, sh.y + bE.y, sh.z + bE.z), low); }   // trekkarmen henger
  bA.copy(nock).sub(sh); const d = bA.length(); L.quaternion.setFromUnitVectors(bowUp, bA.normalize()); L.scale.set(1, Math.max(0.9, Math.min(1.5, d / 0.27)), 1);
}
// ---------- Marksman: armbrøst ----------
// Én runde følger nedtellingen: skudd med rekyl, senker armbrøsten, drar strengen bakover, henter en bolt i beltet, løfter og sikter.
// g = hvor høyre hånd holder grepet (sett fra føttene), p = hvor mye armbrøsten peker ned, tw = vri i kroppen, ln = lene
const XBOW = { kick: 0.012, down: 0.1, pull: 0.2, back: 0.5, fetch: 0.58, bolt: 0.68, up: 0.72, aim: 0.86, idle: 0.79, rest: 0.17, drawn: -0.01 };
const XAIM = { g: new THREE.Vector3(0.1, 0.735, 0.12), p: 0, tw: 0.6, ln: 0.03 }, XLOW = { g: new THREE.Vector3(0.09, 0.47, 0.1), p: 0.85, tw: 0.2, ln: 0.2 };
const xG = new THREE.Vector3(), xF = new THREE.Vector3(), xH = new THREE.Vector3(), xI = new THREE.Quaternion(), xP = new THREE.Quaternion(), xE = new THREE.Euler();
function xbowAnim(model, e, dt) {
  const ud = model.userData, B = XBOW, on = fightTime() && e.alive;
  if (ud.q === undefined) { ud.q = B.idle; ud.handDir = new THREE.Vector3(0, -0.26, 0.05).normalize(); }
  if (e.atk > (ud.prevAtk || 0) + 0.01) ud.q = 0;
  ud.prevAtk = e.atk;
  if (e.alive) { const want = on ? Math.max(0, Math.min(1, 1 - e.cdT / (e.cd || 1))) : B.idle, step = dt / (e.cd || 1) * 2; ud.q = want > ud.q ? Math.min(want, ud.q + step) : on ? ud.q : Math.max(want, ud.q - step); }
  const q = ud.q, seg = (a, b) => ease(Math.max(0, Math.min(1, (q - a) / (b - a))));
  const low = Math.max(ease(weaponLow(ud, e, dt, on)), q < B.up ? seg(B.down, B.pull) : 1 - seg(B.up, B.aim)), kick = q < B.kick ? q / B.kick : 1 - seg(B.kick, B.down), drawn = q < B.kick * 0.5 ? 0 : seg(B.pull, B.back);
  const tug = q > B.pull && q < B.back ? Math.sin((q - B.pull) / (B.back - B.pull) * Math.PI) : 0, k = q < B.down ? kick : 0;
  xG.lerpVectors(XAIM.g, XLOW.g, low); xG.z -= k * 0.14; xG.y += k * 0.05; const p = XLOW.p * low - k * 0.55;   // tydelig rekyl: armbrøsten slår opp og bakover, og hele kroppen får et dytt (Aron 23.12)
  ud.body.rotation.set(XAIM.ln + (XLOW.ln - XAIM.ln) * low - tug * 0.12 - k * 0.3, XAIM.tw + (XLOW.tw - XAIM.tw) * low, 0);
  const fc = e.face || 0; model.position.x = -Math.sin(fc) * k * 0.2; model.position.z = -Math.cos(fc) * k * 0.2;
  if (ud.head) ud.head.rotation.set(low * 0.25 + k * 0.18, -ud.body.rotation.y * 0.95, (1 - low) * -0.1);
  xI.copy(ud.body.quaternion).invert(); xP.setFromEuler(xE.set(p, 0, 0));
  // høyre arm holder grepet, og armbrøsten peker dit den skal uansett hvordan kroppen er vridd
  const S = ud.swing, L = ud.armL; bA.copy(xG).applyQuaternion(xI).sub(S.position); S.quaternion.setFromUnitVectors(ud.handDir, bA.normalize());
  ud.hand.quaternion.copy(S.quaternion).invert().multiply(xI).multiply(xP);
  bB.copy(bA).multiplyScalar(0.265).add(S.position);   // der hånda faktisk er, sett fra kroppen
  // strengen og bolten
  const z = q < B.kick ? B.rest : B.rest + (B.drawn - B.rest) * drawn, buzz = q < 0.06 ? Math.sin(q * 900) * 0.012 * (1 - q / 0.06) : 0;
  for (const [s, o] of [[1, ud.strT], [-1, ud.strB]]) { bC.set(-s * 0.33, 0, z - 0.17 + buzz); o.scale.y = bC.length() / 0.08; o.quaternion.setFromUnitVectors(bowUp, bC.normalize()); }
  ud.arrow.visible = q >= B.bolt; ud.arrow.position.z = B.drawn;
  // venstre hånd: under stokken når den sikter, på strengen når den spenner, i beltet når den henter bolten
  const at = (o, x, y, zz) => o.set(x, y, zz).multiplyScalar(ud.bowK || 1).applyQuaternion(xP).applyQuaternion(xI).add(bB);
  at(xF, -0.01, -0.03, 0.22);
  const belt = xH.set(-0.21, 0.42, 0.1);
  if (q < B.back) xF.lerp(at(bC, -0.03, 0.06, z), seg(B.down, B.pull));
  else if (q < B.fetch) xF.copy(at(bC, -0.03, 0.06, z)).lerp(belt, seg(B.back, B.fetch));
  else if (q < B.bolt) xF.copy(belt).lerp(at(bC, 0, 0.08, 0.1), seg(B.fetch, B.bolt));
  else if (q < B.aim) xF.lerp(at(bC, 0, 0.08, 0.1), 1 - seg(B.bolt, (B.up + B.aim) / 2));
  bA.copy(xF).sub(L.position); const d = bA.length(); L.quaternion.setFromUnitVectors(bowUp, bA.normalize()); L.scale.set(1, Math.max(0.8, Math.min(1.5, d / 0.27)), 1);
}
// ---------- Archmage, Field Priest og Pit Fiend: kaster magi ----------
// Lader opp før skuddet (raised), kaster idet nedtellingen når null (strike), og går rolig tilbake (guard).
// ax/ay/az = høyre arm, s = hvor mye staven heller framover, lx/lz = venstre arm, tw = vri, ln = lene, hd = hodet, out = steg fram, wz/ww = vinger
const CAST = {
  flamepriest: { wind: 0.62, hot: 0xc08aff, cool: 0x5a30ff,   // løfter staven med begge armer mot himmelen og drar kometene ned
    guard: { ax: -0.45, az: 0.05, s: 0.04, lx: -0.25, lz: -0.12 }, raised: { ax: -2.75, az: 0.12, s: -0.2, lx: -2.6, lz: -0.55, ln: -0.17, hd: -0.35, out: -0.06 }, strike: { ax: -1.3, az: -0.1, s: 1.0, lx: -1.2, lz: -0.3, ln: 0.22, hd: 0.12, out: 0.14 } },
  priest: { wind: 0.5, hot: 0xfff0b0, cool: 0xe0a030,         // trekker staven bak skulderen og svinger den fram mot fienden
    guard: { ax: -0.45, az: 0.05, s: 0.04, lx: -0.25, lz: -0.12 }, raised: { ax: -1.0, az: 0.55, s: -0.6, lx: -1.35, lz: 0.2, tw: 0.6, ln: -0.1, hd: -0.05, out: -0.1 }, strike: { ax: -1.5, az: -0.15, s: 0.95, lx: 0.35, lz: -0.5, tw: -0.45, ln: 0.16, hd: 0.05, out: 0.18 } },
  pitfiend: { wind: 0.8, hot: 0xffc050, cool: 0xe02a04,       // kaster ildkula over skulderen som et spyd, med hele kroppen
    guard: { ax: -0.35, az: 0.12, lx: -0.05, lz: -0.12 }, raised: { ax: -3.35, az: 0.3, lx: -1.45, lz: -0.05, tw: 0.6, ln: -0.2, hd: -0.12, out: -0.18, wz: 0.8, ww: 0.8 }, strike: { ax: -1.05, az: -0.35, lx: 0.55, lz: -0.45, tw: -0.6, ln: 0.3, hd: 0.05, out: 0.32, wz: -0.45, ww: 0.8 } }
};
CAST.warlock = Object.assign({}, CAST.priest, { hot: FEL.hot, cool: FEL.cool }); CAST.wizard = Object.assign({}, CAST.priest, { hot: 0xffc050, cool: 0xe02a04 });
const CASTK = ['ax', 'az', 's', 'lx', 'lz', 'tw', 'ln', 'hd', 'out', 'wz', 'ww'], castV = new THREE.Vector3();
function castAnim(model, e, dt) {
  const ud = model.userData, C = CAST[e.type] || CAST.priest, sp = Math.min(1, (e.cd || 1) / 1.2), HIT = 0.1 * sp, HOLD = 0.16 * sp, BACK = 0.4 * sp, WIND = C.wind * sp;
  if (ud.st === undefined) ud.st = 9;
  if (e.atk > (ud.prevAtk || 0) + 0.01) ud.st = 0;
  ud.prevAtk = e.atk; ud.st += dt;
  const fighting = e.alive && e.target && e.target.alive && !e.moving && fightTime(), left = Math.max(0, e.cdT - 0.05);   // kastet er ferdig 0,05 s før skuddet, så kula kommer fra staven eller hånda der den faktisk er
  let a = C.guard, b = C.guard, f = 0, w = 0;
  if (ud.st < HOLD) a = b = C.strike;
  else if (fighting && left < HIT) { a = C.raised; b = C.strike; f = easeIn(1 - left / HIT); w = 1; }
  else if (fighting && left < HIT + WIND) { b = C.raised; f = w = ease(Math.min(1, (HIT + WIND - left) / (WIND * 0.8))); if (ud.st < HOLD + BACK) a = mixCast(C.strike, C.guard, ease((ud.st - HOLD) / BACK)); }
  else if (ud.st < HOLD + BACK) { a = C.strike; f = ease((ud.st - HOLD) / BACK); }
  const P = mixCast(a, b, f), N = ud.cp || (ud.cp = Object.assign({}, P)), k = 1 - Math.exp(-dt * 32); for (const i of CASTK) N[i] += (P[i] - N[i]) * k;
  ud.swing.rotation.set(N.ax, 0, N.az); if (ud.hand) ud.hand.rotation.set(N.s - N.ax, 0, 0);
  if (ud.armL) ud.armL.rotation.set(N.lx, 0, N.lz);
  if (ud.body) { ud.body.rotation.y = N.tw; ud.body.rotation.x = N.ln; }
  if (ud.head) { ud.head.rotation.x = N.hd; ud.head.rotation.y = -N.tw * 0.75; }
  const fc = e.face || 0; model.position.x = Math.sin(fc) * N.out; model.position.z = Math.cos(fc) * N.out;
  if (e.type === 'pitfiend') { ud.wingPose = { z: N.wz, y: 0, w: N.ww }; ud.muzzle.scale.setScalar(ud.st < 0.5 ? 0.15 + 0.85 * ease(ud.st / 0.5) : 1 + 0.9 * w); }   // ilden slipper hånda, vokser fram igjen og sveller før neste kast
  // kraften samles rundt staven eller hånda mens den lader
  if (w > 0.15 && e.alive && Math.random() < 0.9) { ud.muzzle.getWorldPosition(castV); const up = e.tech && e.tech.id, c = up && e.type === 'pitfiend' ? FEL : up && e.type === 'flamepriest' ? { hot: 0xffffff, cool: 0xb08aff } : C; embers(castV.x, castV.y, castV.z, 2.2 * w * (up && e.type === 'flamepriest' ? ARCANE : 1), 0.22 * (1.2 - w), 0.1 + 0.1 * w, c.hot, c.cool, 0.6); }
}
function mixCast(a, b, f) { const o = {}; for (const i of CASTK) o[i] = (a[i] || 0) + ((b[i] || 0) - (a[i] || 0)) * f; return o; }
// ---------- Field Priest: velsignelse ----------
// Presten løfter staven mot himmelen og den andre hånden ut, staven lyser opp, og lyset faller ned over den som blir helbredet.
const HEAL = { UP: 0.18, HOLD: 0.42, DOWN: 0.35 };
function healAnim(model, dt) {
  const ud = model.userData; if (!(ud.healT < HEAL.UP + HEAL.HOLD + HEAL.DOWN)) return;
  const t = ud.healT += dt, f = t < HEAL.UP ? ease(t / HEAL.UP) : t < HEAL.UP + HEAL.HOLD ? 1 : ease(Math.max(0, 1 - (t - HEAL.UP - HEAL.HOLD) / HEAL.DOWN)), sway = Math.sin(t * 14) * 0.05 * f;
  ud.swing.rotation.x += (-2.5 + sway - ud.swing.rotation.x) * f; ud.swing.rotation.z += (0.15 - ud.swing.rotation.z) * f;
  if (ud.hand) ud.hand.rotation.x += (2.5 - ud.hand.rotation.x) * f;                              // staven holdes loddrett mens armen går opp
  if (ud.armL) { ud.armL.rotation.x += (-1.9 - ud.armL.rotation.x) * f; ud.armL.rotation.z += (-0.55 - ud.armL.rotation.z) * f; }   // castAnim setter grunnstillingen hvert bilde
  if (ud.body) { ud.body.rotation.x += (-0.13 - ud.body.rotation.x) * f; ud.body.rotation.y *= 1 - f; }
  if (ud.head) { ud.head.rotation.x += (-0.25 - ud.head.rotation.x) * f; ud.head.rotation.y *= 1 - f; }
  if (f > 0.5 && ud.hand && Math.random() < 0.8) { const p = ud.muzzle.getWorldPosition(healV); embers(p.x, p.y, p.z, 2, 0.1, 0.13, 0xfff0b0, 0xe0a030, 0.8); }
}
const healV = new THREE.Vector3(), rayGeo = new THREE.CylinderGeometry(0.5, 0.62, 1, 24, 1, true).translate(0, 0.5, 0);
const rayTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d'), r = makeRng(12); for (let i = 0; i < 26; i++) { const X = r() * 128, w = 2 + r() * 9; x.fillStyle = `rgba(255,255,255,${0.12 + r() * 0.3})`; x.fillRect(X, 0, w, 128); } x.globalCompositeOperation = 'destination-in'; const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
// Grønt kors med mørk kant: healing, både på uniten og på HP-baren
const HEALBAR = 1.3;   // hvor lenge HP-baren viser at uniten blir healet
// HP-baren under healing: grønn glød rundt baren, et kors ved siden av, og biten som kom tilbake lyser hvitt mens baren fylles
function healBar(ud, f, dt) {
  if (!(ud.healB > 0)) return f;
  ud.healB = Math.max(0, ud.healB - dt); const p = 1 - ud.healB / HEALBAR, hb = ud.hb, len = hb.scale.x;
  if (!ud.healM) {
    const mk = (c, z) => { const o = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false })); o.position.z = z; hb.add(o); return o; };
    ud.healM = { glow: [0, 1, 2, 3].map(() => mk(0x6dff92, -0.002)), part: mk(0xffffff, 0.002) };
  }
  const M = ud.healM, on = ud.healB > 0, from = Math.min(f, ud.healFrom), now = from + (f - from) * ease(Math.max(0, Math.min(1, (p - 0.25) / 0.6))), out = Math.min(1, (1 - p) * 4);
  for (const o of [...M.glow, M.part]) o.visible = on;
  // ramme rundt den svarte kanten (fire striper, så den aldri dekker selve baren)
  const w = 0.055 + Math.sin(p * 19) * 0.012, hx = 0.5 + 0.028 / len, hy = 0.0765;
  M.glow.forEach((o, i) => { const v = i > 1, d = i % 2 ? 1 : -1; o.scale.set(v ? w / len : 2 * (hx + w / len), (v ? 2 * hy : w) / 0.09, 1); o.position.set(v ? d * (hx + w / len / 2) : 0, v ? 0 : d * (hy + w / 2), -0.002); o.material.opacity = out; });
  M.part.scale.x = Math.max(0.001, f - now); M.part.position.x = -0.5 + (f + now) / 2;
  return on ? now : f;
}
function healFx(a, to, n) {
  // HP-baren: vis den også når uniten ikke tar skade
  for (const [id, m] of meshes) if (m && id.startsWith(to.id + ':')) { const ud = m.userData; if (!(ud.healB > 0)) ud.healFrom = Math.max(0, (to.hp - (n || 0)) / to.maxHp); ud.healB = HEALBAR; }
  const am = meshes.get(a.id + ':' + (a.level || 0) + ':' + (a.growth || 0)); if (am) { const u = am.userData.model.userData; if (u.swing) u.healT = 0; }
  const k = Math.max(0.8, (to.def ? to.def.size : 1) * 1.15), y0 = () => to.flying ? FLY - 0.3 : stepY(to.x, to.z), add = (o, life, upd) => { o.userData.keep = true; scene.add(o); fx.push({ o, t: 0, life, upd: (f, p) => { o.position.x = to.x; o.position.z = to.z; upd(p); } }); };
  // lyssøylen: strålene faller ned, blir stående et øyeblikk og blekner
  const ray = new THREE.Mesh(rayGeo, new THREE.MeshBasicMaterial({ map: rayTex, color: 0xa6ffab, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  add(ray, 0.95, p => { const q = Math.min(1, p * 5); ray.position.y = y0() + (1 - q) * 1.6; ray.scale.set(k * (1.35 + p * 0.15), 3.6, k * (1.35 + p * 0.15)); ray.rotation.y = p * 1.2; ray.material.opacity = q * Math.min(1, (1 - p) * 1.8); });
  // en grønn lysflekk på bakken (strålen fra staven er fjernet, Aron 23.12)
  const spot = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: 0x3dff6a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); spot.rotation.x = -Math.PI / 2;
  add(spot, 1.1, p => { spot.position.y = stepY(to.x, to.z) + 0.09; spot.scale.setScalar(k * 2.6); spot.material.opacity = Math.min(1, p * 6) * Math.min(1, (1 - p) * 1.6); });
  // to lysringer som stiger opp rundt figuren
  for (const d of [0, 0.28]) { const g = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ color: d ? 0xa8ff9a : 0xffe08a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); g.rotation.x = -Math.PI / 2; add(g, 1, p => { const q = Math.max(0, Math.min(1, (p - d) / (1 - 0.28))); g.position.y = y0() + 0.08 + ease(q) * 1.5 * k; g.scale.setScalar(k * (0.72 - q * 0.2)); g.material.opacity = q > 0 ? 0.9 * (1 - q) : 0; }); }
  // gnister i spiral (uten kors, Aron 23.12)
  for (let i = many(26); i > 0; i--) { const q = Math.random() * 12, h = q / 12, R = 0.55 * k, g = Math.random() < 0.5; SPARKS.add(to.x + Math.cos(q) * R, y0() + 0.1 + h * 1.4, to.z + Math.sin(q) * R, -Math.sin(q) * 0.7, 0.8, Math.cos(q) * 0.7, rnd(0.5, 1.1), rnd(0.1, 0.2), g ? 0xb8ffb0 : 0xfff0b0, g ? 0x2faa50 : 0xc88a20, -0.4, 0.9); }
  flash(to.x, y0() + 0.7, to.z, 0x7dff8a, 1.1, 0.7);
}
// Tre lysende klospor på skrå over målet, og noen fjær som virvler
const clawGeo = (() => { const g = new THREE.BufferGeometry(), v = []; for (let l = -1; l < 2; l++) for (let k = 0; k < 10; k++) { const q = i => { const u = i / 10 * 2 - 1, w = 0.05 * (1 - u * u), x = l * 0.2 + u * u * 0.12, y = u * (0.55 - Math.abs(l) * 0.1); return [x - w, y, x + w, y]; }, a = q(k), b = q(k + 1); v.push(a[0], a[1], 0, a[2], a[3], 0, b[2], b[3], 0, a[0], a[1], 0, b[2], b[3], 0, b[0], b[1], 0); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; })();
function clawMarks(x, y, z, size = 1) {
  const c = new THREE.Mesh(clawGeo, new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, side: THREE.DoubleSide, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  c.position.set(x, y, z); c.quaternion.copy(camera.quaternion); c.rotateZ(-0.6); c.userData.keep = true; scene.add(c);
  fx.push({ o: c, t: 0, life: 0.32, upd: (f, p) => { f.o.scale.set(1.2 * size, 1.2 * size * Math.min(1, 0.25 + p * 4), 1); f.o.material.opacity = Math.min(1, (1 - p) * 1.6); } });
  for (let k = many(5 * size); k > 0; k--) SMOKE.add(x + rnd(-0.2, 0.2), y + rnd(0.1, 0.4), z + rnd(-0.2, 0.2), rnd(-1, 1), rnd(0.6, 1.6), rnd(-1, 1), rnd(0.6, 1.1), rnd(0.1, 0.16), 0xe8dcc8, 0x7a4c28, 2, 0.9);
}

function lerpAngle(a, b, f) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * f; }

// ---------- Effekter ----------
const fx = [];
const projGeo = new THREE.SphereGeometry(0.09, 8, 6);
// ---------- Øyelaser (Gargoyles) ----------
// To tynne røde stråler, én fra hvert øye, som følger figuren og målet mens de lyser. Hver stråle har en lys kjerne og en rød glød.
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), UP = new THREE.Vector3(0, 1, 0);
function eyeLaser(a, ev) {
  const am = meshes.get(a.id + ':' + (a.level || 0) + ':' + (a.growth || 0)), mz = am && am.userData.model.userData.muzzle, to = ev.to;
  const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }), up = !!(a.tech && a.tech.id), C = up ? { core: 0x60ff40, glow: 0x10e010, flash: 0x30ff20, hit: 0x50ff38, a: 0xa0ff80, b: 0x0a9a10 } : { core: 0xff3a28, glow: 0xff0804, flash: 0xff2010, hit: 0xff3018, a: 0xff7050, b: 0xb00404 }, core = mat(C.core, 1), glow = mat(C.glow, 0.6), g = new THREE.Group(), th = up ? 1.35 : 1;   // Burning Gaze: grønn og litt tykkere
  const beams = [-1, 1].map(s => { const b = new THREE.Group(), c = new THREE.Mesh(beamGeo, core), h = new THREE.Mesh(beamGeo, glow); c.scale.set(0.014 * th, 1, 0.014 * th); h.scale.set(0.055 * th, 1, 0.055 * th); b.add(c, h); b.userData.s = s; g.add(b); return b; });
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), d = new THREE.Vector3(); scene.add(g);
  const eye = (s, v) => { if (mz) { mz.updateWorldMatrix(true, false); return mz.localToWorld(v.set(s * 0.046, 0, 0)); } return v.set(a.x + s * 0.05, FLY + 0.7, a.z); };
  const aim = v => v.set(to ? to.x : ev.x, to && to.flying ? AIRY : 0.6, to ? to.z : ev.z);
  eye(0, p0); aim(p1); flash(p0.x, p0.y, p0.z, C.flash, 0.5, 0.5); flash(p1.x, p1.y, p1.z, C.flash, 0.7, 0.7); hitSparks(p1.x, p1.y, p1.z, C.hit, a.dmgType);
  fx.push({ o: g, t: 0, life: 0.28, upd: (f, p) => {
    aim(p1); const w = (p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85) * (0.9 + Math.random() * 0.2);
    for (const b of beams) { eye(b.userData.s, p0); d.subVectors(p1, p0); const L = d.length() || 0.01; b.position.copy(p0).addScaledVector(d, 0.5); b.quaternion.setFromUnitVectors(UP, d.divideScalar(L)); b.scale.set(0.25 + w * 0.75, L, 0.25 + w * 0.75); }
    core.opacity = Math.min(1, w * 1.5); glow.opacity = 0.6 * w;
    embers(p1.x, p1.y, p1.z, 1.3, 0.08, 0.12, C.a, C.b, 1);
  }, end: () => { core.dispose(); glow.dispose(); } });
}
// ---------- Kampestein (Catapult) ----------
// Ujevn stein med groper, lyse kanter og sprekker. Samme form brukes for bitene som spretter når den treffer.
const boulderGeo = (() => {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, col = [], v = new THREE.Vector3(), r = makeRng(41);
  const cuts = [...Array(15)].map(() => ({ n: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), d: 0.74 + r() * 0.16 })), pits = [...Array(9)].map(() => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const n = v.clone(); let h = 1, near = 9;
    for (const c of cuts) { const k = n.dot(c.n); if (k > 0) { const l = c.d / k; if (l < h) { near = h - l; h = l; } else near = Math.min(near, l - h); } }   // flate hogg
    let pit = 0; for (const q of pits) pit = Math.max(pit, 1 - n.distanceTo(q) / 0.24);
    h += Math.sin(n.x * 17 + n.y * 9) * Math.sin(n.z * 15 - n.y * 7) * 0.018 - pit * 0.09;
    const crack = Math.abs(Math.sin(n.x * 5 + Math.sin(n.y * 6) * 1.2 + n.z * 3)) < 0.05; if (crack) h -= 0.035;
    p.setXYZ(i, n.x * h, n.y * h * 0.92, n.z * h);
    const b = crack ? 0.05 : (0.24 + Math.sin(n.x * 31) * Math.sin(n.y * 29 + n.z * 23) * 0.05 + (near < 0.03 ? 0.13 : 0)) * (1 - pit * 0.5); col.push(b * 1.04, b, b * 0.92);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
})(), boulderMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
const felRockMat = new THREE.MeshStandardMaterial({ color: 0x2a3028, emissive: 0x2c9a14, emissiveIntensity: 0.9, roughness: 1, flatShading: true });
const arrowGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.62, 5).rotateX(Math.PI / 2);
// Marksman: en lang lysstripe bak bolten, grønn med Tipped Arrows (Aron 25.12). To kryssede flater fra z = 0 (hale, gjennomsiktig) til z = 1 (spiss).
const streakGeo = (() => {
  const g = new THREE.BufferGeometry(), w = 0.5, P = [], C = [];
  for (const [x, y] of [[1, 0], [0, 1]]) for (const [s, z] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { const k = z ? 1 : 0.25; P.push(s * x * w * k, s * y * w * k, z); C.push(1, 1, 1, z); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); return g;
})();
function boltStreak(a, b, fly, hex) {   // a, b: funksjoner som gir start og mål. Halen følger samme bane, STREAK sekunder etter spissen
  const STREAK = 0.22, m = new THREE.Mesh(streakGeo, new THREE.MeshBasicMaterial({ color: hex, vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  const A = new THREE.Vector3(), B = new THREE.Vector3(); m.userData.keep = true; m.visible = false; scene.add(m);
  fx.push({ o: m, t: 0, life: fly + STREAK, upd: f => {
    const s = a(), e = b(), h = Math.min(1, f.t / fly), q = Math.max(0, (f.t - STREAK) / fly); if (h - q < 0.01) { m.visible = false; return; }
    A.lerpVectors(s, e, q); B.lerpVectors(s, e, h); m.visible = true; m.position.copy(A); m.lookAt(B); m.scale.set(0.16, 0.16, A.distanceTo(B));
    m.material.opacity = 0.85 * (1 - Math.max(0, f.t - fly) / STREAK);
  } });
}
const boltHeadGeo = new THREE.ConeGeometry(0.045, 0.17, 4).rotateX(Math.PI / 2).translate(0, 0, 0.37), boltHeadMat = new THREE.MeshBasicMaterial({ color: 0xdfe8f2 }), boltFinMat = new THREE.MeshBasicMaterial({ color: 0xc8301f, side: THREE.DoubleSide });
const boltFinGeo = [0, 1].map(k => new THREE.PlaneGeometry(0.11, 0.15).rotateX(Math.PI / 2).rotateZ(k * Math.PI / 2).translate(0, 0, -0.25));
function boulder(R) { const m = new THREE.Mesh(boulderGeo, boulderMat); m.scale.setScalar(R); m.castShadow = true; m.userData.keep = true; return m; }
function throwBoulder(ev, sx, sy, sz) {
  let tx = ev.x, tz = ev.z; const ty = 0.35, d = Math.hypot(tx - sx, tz - sz), R = 0.5, H = 2.2 + d * 0.22, b = boulder(R), ax = rnd(4, 6), az = rnd(-3, 3); let px = sx, py = sy, pz = sz;
  b.position.set(sx, sy, sz); scene.add(b); burst(sx, sy, sz, 0xa8957a, 9, 1.6, 0.7, 0.4, 1, false);
  fx.push({ o: b, t: 0, life: ev.ball.fly, upd: (f, q) => {
    tx = ev.ball.x; tz = ev.ball.z;
    const x = sx + (tx - sx) * q, y = sy + (ty - sy) * q + Math.sin(q * Math.PI) * H, z = sz + (tz - sz) * q; f.o.position.set(x, y, z); f.o.rotation.set(f.t * ax, 0, f.t * az);
    // hale: tett støv som blir bredere bakover, og småstein som drysser av
    for (let i = many(20); i > 0; i--) { const u = Math.random(), w = R * 0.4; SMOKE.add(px + (x - px) * u + rnd(-w, w), py + (y - py) * u + rnd(-w, w), pz + (z - pz) * u + rnd(-w, w), rnd(-0.2, 0.2), rnd(-0.1, 0.3), rnd(-0.2, 0.2), rnd(0.4, 1.05), rnd(0.4, 0.85), 0xdccdb0, 0x9a8a74, 0, 0.62); }
    if (Math.random() < 0.8) SMOKE.add(x, y - R * 0.5, z, rnd(-0.7, 0.7), rnd(-0.5, 0.4), rnd(-0.7, 0.7), 0.7, rnd(0.08, 0.15), 0x55504a, 0x3a3632, 7, 1);
    px = x; py = y; pz = z;
  }, end: () => {
    ringFx(tx, tz, ev.splash, 0xc8a070); burst(tx, 0.3, tz, 0x9a8a74, 26, 3.2, 1.1, 0.85, 1, false); burst(tx, 0.3, tz, 0xffe6b0, 12, 5, 0.45, 0.15); smoke(tx, 0.3, tz, 12, 1, 0xa8987e, 1.1);
    for (let k = 0; k < 8; k++) {
      const c = boulder(rnd(0.1, 0.24)), q = k / 8 * 6.28 + rnd(-0.3, 0.3), v = rnd(1.4, 3.2), up = rnd(3, 5.5); scene.add(c);
      fx.push({ o: c, t: 0, life: rnd(0.8, 1.2), upd: (f, p) => { let y = 0.4 + up * f.t - 7 * f.t * f.t, s = f.t; if (y < 0.1) y = 0.1; f.o.position.set(tx + Math.cos(q) * v * s, y, tz + Math.sin(q) * v * s); f.o.rotation.set(s * 7, q, s * 5); if (f.r0 === undefined) f.r0 = f.o.scale.x; f.o.scale.setScalar(f.r0 * Math.min(1, (1 - p) * 4) + 0.001); } });
    }
  } });
}
// ---------- Arkane kometer (Archmage) ----------
// Staven sender en lysstråle opp, en runesirkel lyser opp på bakken, og så faller én stor og to små kometer ned på målet.
const cometGeo = new THREE.IcosahedronGeometry(0.2, 0), ARC = { hot: 0x8a5cff, glow: 0x5a2cff, cool: 0x2a08b0 };
const runeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.translate(128, 128); x.strokeStyle = '#fff'; x.lineWidth = 5;
  for (const r of [120, 100, 46]) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
  x.lineWidth = 4; for (const o of [0, Math.PI / 3]) { x.beginPath(); for (let k = 0; k < 3; k++) x.lineTo(Math.cos(o + k * 2.094) * 100, Math.sin(o + k * 2.094) * 100); x.closePath(); x.stroke(); }
  for (let k = 0; k < 12; k++) { x.save(); x.rotate(k * Math.PI / 6); x.translate(0, -110); x.beginPath(); x.moveTo(-5, 5); x.lineTo(0, -6); x.lineTo(5, 5); if (k % 2) x.lineTo(-5, 0); x.stroke(); x.restore(); }
  return new THREE.CanvasTexture(c);
})();
function comets(a, ev) {
  const R = ev.splash || 1, air = ev.to && ev.to.flying, tx = ev.x, tz = ev.z, FALL = ev.ball.fly, B = ev.ball;
  const am = meshes.get(a.id + ':' + (a.level || 0) + ':' + (a.growth || 0)), mz = am && am.userData.model.userData.muzzle, wp = new THREE.Vector3(a.x, 1.9, a.z);
  if (mz) mz.getWorldPosition(wp);
  flash(wp.x, wp.y, wp.z, ARC.glow, 0.9, 0.9);
  for (let i = many(26); i > 0; i--) SPARKS.add(wp.x + rnd(-0.07, 0.07), wp.y + rnd(0, 0.5), wp.z + rnd(-0.07, 0.07), rnd(-0.3, 0.3), rnd(4, 13), rnd(-0.3, 0.3), rnd(0.25, 0.5), rnd(0.12, 0.28), ARC.hot, ARC.cool, 0, 0.95);
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: runeTex, color: 0x6a40e8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  rune.rotation.x = -Math.PI / 2; rune.position.set(tx, 0.07, tz); scene.add(rune);
  fx.push({ o: rune, t: 0, life: FALL + 0.4, upd: (f, p) => { f.o.rotation.z = p * 1.2; f.o.position.x = B.x; f.o.position.z = B.z; f.o.scale.setScalar(R * (0.7 + 0.3 * Math.min(1, p * 4))); f.o.material.opacity = Math.min(1, p * 5) * Math.min(1, (1 - p) * 2.5); } });
  const side = Math.random() < 0.5 ? -1 : 1;
  for (let k = 0; k < 3; k++) {
    const big = k === 0, q0 = Math.random() * 6.28, off = big ? 0 : R * 0.65, dx = Math.cos(q0) * off, dz = Math.sin(q0) * off, y1 = air ? AIRY : 0.15, sz = big ? 1.5 : 0.7;
    let x1 = tx + dx, z1 = tz + dz; const x0 = x1 + side * rnd(3, 4), y0 = 11, z0 = z1 - rnd(1.5, 2.5);
    const c = new THREE.Mesh(cometGeo, new THREE.MeshBasicMaterial({ color: 0xcbb8ff })); c.scale.setScalar(sz); c.visible = false;
    const halo = new THREE.Sprite(glowMat(ARC.glow, 1)); halo.scale.setScalar(1.7); c.add(halo); scene.add(c); let px = x0, py = y0, pz = z0;
    fx.push({ o: c, t: big ? 0 : -0.06 - k * 0.06, life: FALL, upd: (f, q) => {
      if (q <= 0) return; x1 = B.x + dx; z1 = B.z + dz; const e = q * q * 0.6 + q * 0.4, x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e, z = z0 + (z1 - z0) * e; f.o.visible = true; f.o.position.set(x, y, z); f.o.rotation.set(q * 9, q * 7, 0);
      // halen legges ut tett langs hele strekningen siden forrige bilde, så den ikke får hull
      for (let i = many(big ? 20 : 9); i > 0; i--) { const u = Math.random(), w = 0.12 * sz; SPARKS.add(px + (x - px) * u + rnd(-w, w), py + (y - py) * u + rnd(-w, w), pz + (z - pz) * u + rnd(-w, w), rnd(-0.4, 0.4), rnd(0, 1), rnd(-0.4, 0.4), rnd(0.2, 0.6), rnd(0.18, 0.46) * sz, ARC.hot, ARC.cool, 0, 0.9); }
      px = x; py = y; pz = z;
    }, end: () => {
      flash(x1, y1 + 0.3, z1, ARC.glow, big ? R * 1.5 : 0.8, big ? 2.2 : 0.7); burst(x1, y1 + 0.1, z1, ARC.hot, big ? 16 : 5, big ? 4.6 : 2.6, 0.6, 0.24); embers(x1, y1 + 0.2, z1, big ? 22 : 6, big ? R * 0.5 : 0.2, 0.18, ARC.hot, ARC.cool, 1.6);
      if (big) { ringFx(x1, z1, R, ARC.glow); if (!air) burst(x1, 0.15, z1, 0x7a7484, 12, 2.2, 1, 0.6, 1, false); }
    } });
  }
}
// Infernal Comet (Pit Fiend): ring på bakken som varsler, så en stor grønn komet som slår ned og etterlater et brennende krater
// Første gang noe tegnes, må skjermkortet gjøre det klart, og det gir et hakk. Infernal og kometen tegnes derfor en gang under bakken idet kampen starter.
let felWarm = false;
function warmFel() {
  if (felWarm || G.warm || !G.armies.some(a => a.techs.includes('pitfiend:infernal'))) return;
  felWarm = true; const g = G.warm = new THREE.Group(), c = boulder(0.5), plain = new THREE.MeshBasicMaterial({ color: 0, transparent: true, side: THREE.DoubleSide, depthWrite: false }); c.material = felRockMat;
  g.add(createMesh({ def: DATA.summons.infernal, type: 'infernal', side: 0, tech: {}, hp: 1, maxHp: 1 }), c, new THREE.Mesh(new THREE.RingGeometry(0.1, 0.2, 8), plain), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), new THREE.Sprite(glowMat(FEL.glow, 1)));
  g.position.set(W / 2, -6, D / 2); g.traverse(o => { o.frustumCulled = false; }); scene.add(g);
}
function felComet(ev) {
  const tx = ev.x, tz = ev.z, R = ev.r, side = Math.random() < 0.5 ? -1 : 1, x0 = tx + side * 5, y0 = 15, z0 = tz - 4;
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: runeTex, color: FEL.glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  rune.rotation.x = -Math.PI / 2; rune.position.set(tx, 0.07, tz); scene.add(rune);
  fx.push({ o: rune, t: 0, life: ev.fall + 0.5, upd: (f, p) => { f.o.rotation.z = -p * 1.5; f.o.scale.setScalar(R * (0.7 + 0.3 * Math.min(1, p * 3))); f.o.material.opacity = Math.min(1, p * 4) * Math.min(1, (1 - p) * 3); } });
  const c = boulder(0.55), halo = new THREE.Sprite(glowMat(FEL.glow, 1)); c.material = felRockMat; halo.scale.setScalar(6); c.add(halo); c.visible = false; scene.add(c); let px = x0, py = y0, pz = z0;
  fx.push({ o: c, t: 0, life: ev.fall, upd: (f, p) => {
    const q = Math.max(0, (p - 0.3) / 0.7); if (!q) return; const e = q * (0.5 + 0.5 * q), x = x0 + (tx - x0) * e, y = y0 + (0.3 - y0) * e, z = z0 + (tz - z0) * e; f.o.visible = true; f.o.position.set(x, y, z); f.o.rotation.set(q * 8, q * 5, 0);
    for (let i = many(46); i > 0; i--) { const u = Math.random(); SPARKS.add(px + (x - px) * u + rnd(-0.35, 0.35), py + (y - py) * u + rnd(-0.35, 0.35), pz + (z - pz) * u + rnd(-0.35, 0.35), rnd(-0.6, 0.6), rnd(0, 1.6), rnd(-0.6, 0.6), rnd(0.3, 0.9), rnd(0.3, 0.8), FEL.hot, FEL.cool, 0, 0.95); }
    smoke(px, py, pz, 2, 0.8, 0x1e2a1c, 0.2); px = x; py = y; pz = z;
  }, end: () => {
    flash(tx, 0.7, tz, FEL.glow, R * 1.6, 3); ringFx(tx, tz, R, FEL.glow); burst(tx, 0.3, tz, FEL.glow, 34, 7, 0.8, 0.36); burst(tx, 0.2, tz, 0x6a6862, 22, 3.6, 1.2, 0.9, 1.5, false); embers(tx, 0.3, tz, 50, R * 0.5, 0.26, FEL.hot, FEL.cool, 2.2); smoke(tx, 0.4, tz, 12, 1.1, 0x1e2a1c, 1);
    for (let k = 0; k < 8; k++) { const b = boulder(rnd(0.08, 0.2)), a = k / 8 * 6.28 + rnd(-0.3, 0.3), v = rnd(2, 4.5); scene.add(b); fx.push({ o: b, t: 0, life: 1, upd: (g, p) => { const s = g.t; g.o.position.set(tx + Math.cos(a) * v * s, Math.max(0.06, 0.3 + 5 * s - 8 * s * s), tz + Math.sin(a) * v * s); g.o.rotation.set(s * 8, a, s * 5); } }); }
    const scar = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.5, R * 1.5), new THREE.MeshBasicMaterial({ map: glowMat(0xffffff, 1).map, color: 0x2a8a1c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scar.rotation.x = -Math.PI / 2; scar.position.set(tx, 0.05, tz); scene.add(scar);
    fx.push({ o: scar, t: 0, life: 3, upd: (g, p) => { g.o.material.opacity = 0.8 * (1 - p); } });
  } });
}
// Tekst som stiger og blekner
function floatText(txt, col, x, y, z) { const s = textSprite(txt, col); s.scale.set(1.5, 0.75, 1); s.position.set(x, y, z); scene.add(s); fx.push({ o: s, t: 0, life: 0.9, upd: (f, p) => { f.o.position.y = y + p * 0.9; f.o.material.opacity = Math.min(1, (1 - p) * 2); } }); }
// Lysende bue etter et tungt hugg
function slashArc(x, y, z, col, R) {
  const m = new THREE.Mesh(new THREE.RingGeometry(R * 0.72, R, 28, 1, 0.3, 2.4), new THREE.MeshBasicMaterial({ color: col, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.set(x, y - 0.5, z); m.quaternion.copy(camera.quaternion); scene.add(m);
  fx.push({ o: m, t: 0, life: 0.3, upd: (f, p) => { f.o.material.opacity = 1 - p; f.o.scale.setScalar(0.8 + p * 0.35); } });
}
// Airburst (Mortar): glødende granat som stiger bratt og sprenger i lufta ved målet
function flakShell(ev) {
  const a = ev.from, x0 = a.x, y0 = 1.1, z0 = a.z, c = boulder(0.16); c.material = flakMat; scene.add(c); let px = x0, py = y0, pz = z0;
  flash(x0, y0 + 0.2, z0, 0xffc060, 1.4, 1.8); smoke(x0, y0 + 0.2, z0, 12, 0.7, 0x8a847c, 1.4);
  fx.push({ o: c, t: 0, life: ev.ball.fly, upd: (f, q) => {
    const tx = ev.ball.x, tz = ev.ball.z, x = x0 + (tx - x0) * q, y = y0 + (AIRY + 0.1 - y0) * q + Math.sin(q * Math.PI) * 1.4, z = z0 + (tz - z0) * q; f.o.position.set(x, y, z); f.ex = tx; f.ez = tz; ev.x = tx; ev.z = tz;
    for (let i = many(9); i > 0; i--) { const u = Math.random(); SPARKS.add(px + (x - px) * u, py + (y - py) * u, pz + (z - pz) * u, rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(0.2, 0.45), rnd(0.16, 0.34), 0xffd080, 0xe03804, 0, 0.9); }
    px = x; py = y; pz = z;
  }, end: () => {
    flash(ev.x, AIRY + 0.2, ev.z, 0xffa040, 1.9, 2.2); burst(ev.x, AIRY + 0.2, ev.z, 0xffc060, 26, 5.5, 0.5, 0.22, 3); smoke(ev.x, AIRY + 0.2, ev.z, 16, 0.9, 0x2a2624, 0.3); embers(ev.x, AIRY + 0.2, ev.z, 16, 0.5, 0.2);
    // splintene når alle flygende fiender innen ev.r
    ringFx(ev.x, ev.z, ev.r, 0xffa040); burst(ev.x, AIRY + 0.2, ev.z, 0xffa040, 30, ev.r * 3.4, 0.45, 0.17);
    for (let k = 0; k < 7; k++) { const an = k / 7 * 6.283 + 0.4, x = ev.x + Math.cos(an) * ev.r * 0.62, z = ev.z + Math.sin(an) * ev.r * 0.62; flash(x, AIRY + 0.2, z, 0xff8a30, 0.9, 1); smoke(x, AIRY + 0.2, z, 4, 0.5, 0x2a2624, 0.3); }
  } });
}
const flakMat = new THREE.MeshBasicMaterial({ color: 0xffb050 });
// Barrier (Field Priest): blå kuppel som står stille på bakken til den går bort (Aron 24.12). Fargen er den samme som Holy Ward hadde.
// Kuppelen lyser sterkest i kanten
const wardMat = () => new THREE.ShaderMaterial({ uniforms: { a: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying float r; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); r = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying float r; uniform float a; void main() { gl_FragColor = vec4(vec3(0.35, 0.65, 1.0) * (0.10 + 1.1 * pow(r, 2.2)) * a, 1.0); }' });
const domeGeo = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2);
function barrierFx(b) {
  const g = new THREE.Group(), y = stepY(b.x, b.z), dome = new THREE.Mesh(domeGeo, wardMat()), flat = (geo, o) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(Object.assign({ color: 0x3a86f0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }, o))); m.rotation.x = -Math.PI / 2; g.add(m); return m; };
  const ring = flat(new THREE.RingGeometry(0.96, 1, 64)), spot = flat(blobGeo, { map: glowTex }); ring.position.y = 0.07; spot.position.y = 0.06; spot.scale.setScalar(2); g.add(dome); g.position.set(b.x, y, b.z); scene.add(g);
  const T = b.t; fx.push({ o: g, t: 0, life: T + 0.1, upd: () => { const on = Math.min(1, (T - b.t) * 5), k = Math.min(on, Math.max(0, b.t) * 2.5); g.scale.set(b.r * (0.6 + 0.4 * ease(on)), b.r * 0.8 * (0.6 + 0.4 * ease(on)), b.r * (0.6 + 0.4 * ease(on))); dome.material.uniforms.a.value = 0.6 * k * (1 + 0.1 * Math.sin(b.t * 4)); ring.material.opacity = 0.75 * k; spot.material.opacity = 0.3 * k; } });
}
// Sprukket skjold: vises på fiender som har fått svekket armor av Cinder Knight
const shieldIcon = col => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.lineWidth = 5; x.lineJoin = 'round'; x.strokeStyle = '#1a0a04'; x.fillStyle = col;
  x.beginPath(); x.moveTo(32, 5); x.lineTo(56, 13); x.lineTo(53, 37); x.lineTo(32, 60); x.lineTo(11, 37); x.lineTo(8, 13); x.closePath(); x.fill(); x.stroke();
  x.lineWidth = 6; x.beginPath(); x.moveTo(36, 6); x.lineTo(26, 24); x.lineTo(39, 34); x.lineTo(29, 58); x.stroke(); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
};
// Sunder Armor: svak oransje glød inni sirkelen (Aron 25.12)
const sunFillGeo = new THREE.CircleGeometry(0.985, 56), sunFillMat = new THREE.MeshBasicMaterial({ color: 0xff6a14, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending });
const sunderTex = shieldIcon('#ff8a2a'), shatterTex = shieldIcon('#c9d2dc');   // oransje = Sunder Armor (Cinder Knight), grå = Shatter (Catapult)
// ---------- Arcane Beam (Archmage) ----------
// Tykk fiolett laser fra staven til fienden som er lengst unna. Strålen står i BEAM.hold sekunder og følger staven,
// alle den går gjennom gnistrer så lenge, og et glødende spor blir liggende på bakken etterpå. Skaden gis én gang, i starten (se battle.js).
const BEAM = { grow: 0.1, hold: 1.1, fade: 0.45, trail: 2.8 };
const ARCANE = 0.75;   // styrken på lyset fra oppgradert Archmage: 25 % svakere enn først (Aron 25.12)
function arcaneBeam(ev) {
  const a = ev.from, key = a.id + ':' + (a.level || 0) + ':' + (a.growth || 0), p0 = new THREE.Vector3(a.x, 1.6, a.z), life = BEAM.grow + BEAM.hold + BEAM.fade;
  const aim = () => { const am = meshes.get(key), mz = am && am.userData.model.userData.muzzle; if (mz && a.alive) { mz.updateWorldMatrix(true, false); mz.getWorldPosition(p0); } };
  aim();
  const p1 = new THREE.Vector3(ev.x, ev.to.flying ? AIRY : 0.7, ev.z), d = new THREE.Vector3(), g = new THREE.Group();
  const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }), core = mat(0xffffff, 1), glow = mat(0xa070ff, 0.75), wide = mat(ARC.glow, 0.4), haze = mat(ARC.glow, 0.16);
  for (const [m, w] of [[core, 0.09], [glow, 0.24], [wide, 0.52], [haze, 0.95]]) { const b = new THREE.Mesh(beamGeo, m); b.scale.set(w, 1, w); g.add(b); }
  const orbs = [p0, p1].map((p, k) => { const o = new THREE.Sprite(glowMat(0xa070ff, ARCANE)); o.userData.s = k ? 2 : 1.5; scene.add(o); return o; });
  scene.add(g); flash(p0.x, p0.y, p0.z, ARC.hot, 1.8 * ARCANE, 2.4 * ARCANE); ringFx(p1.x, p1.z, 1.1, ARC.hot);
  for (const h of ev.hits) { const y = h.flying ? AIRY : 0.7; flash(h.x, y, h.z, ARC.hot, 1.3 * ARCANE, 1.2 * ARCANE); burst(h.x, y, h.z, 0xc8b0ff, 14 * ARCANE, 3.4, 0.6, 0.22); }
  let pulse = 0;
  fx.push({ o: g, t: 0, life, upd: (f, p) => {
    aim(); d.subVectors(p1, p0); const L = d.length() || 0.01, t = p * life, k = t < BEAM.grow ? t / BEAM.grow : t < BEAM.grow + BEAM.hold ? 1 : Math.max(0, 1 - (t - BEAM.grow - BEAM.hold) / BEAM.fade), w = k * (0.88 + Math.random() * 0.24);
    g.position.copy(p0).addScaledVector(d, 0.5); g.quaternion.setFromUnitVectors(UP, d.clone().divideScalar(L)); g.scale.set(Math.max(0.001, w), L, Math.max(0.001, w));
    core.opacity = ARCANE * Math.min(1, k * 1.5); glow.opacity = ARCANE * 0.75 * k; wide.opacity = ARCANE * 0.4 * k; haze.opacity = ARCANE * 0.16 * k;
    orbs.forEach((o, n) => { o.position.copy(n ? p1 : p0); o.scale.setScalar(Math.max(0.001, o.userData.s * w)); });
    for (let i = many(L * 0.9 * k * ARCANE); i > 0; i--) { const u = Math.random(); SPARKS.add(p0.x + d.x * u, p0.y + d.y * u, p0.z + d.z * u, rnd(-1.1, 1.1), rnd(-0.6, 1.2), rnd(-1.1, 1.1), rnd(0.4, 1), rnd(0.12, 0.3), ARC.hot, ARC.cool, 0, 0.9); }
    if (t >= pulse && k === 1) { pulse = t + 0.16; for (const h of ev.hits) burst(h.x, h.flying ? AIRY : 0.7, h.z, 0xc8b0ff, 4 * ARCANE, 2.6, 0.45, 0.18); }
  }, end: () => { [core, glow, wide, haze].forEach(m => m.dispose()); orbs.forEach(o => { scene.remove(o); o.material.dispose(); }); } });
  // glødende spor på bakken under strålen
  const x0 = a.x, z0 = a.z, gx = p1.x - x0, gz = p1.z - z0, G2 = Math.hypot(gx, gz) || 0.01, line = new THREE.Mesh(new THREE.PlaneGeometry(1, G2), new THREE.MeshBasicMaterial({ map: runeStripe, color: 0x7a44ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  line.rotation.order = 'YXZ'; line.rotation.set(-Math.PI / 2, Math.atan2(gx, gz), 0); line.position.set(x0 + gx / 2, 0.055, z0 + gz / 2); scene.add(line);
  fx.push({ o: line, t: 0, life: BEAM.trail, upd: (f, p) => {
    f.o.material.opacity = ARCANE * Math.min(1, p * 20) * Math.min(1, (1 - p) * 1.7);
    for (let i = many(G2 * 0.22 * (1 - p) * ARCANE); i > 0; i--) { const u = Math.random(); SPARKS.add(x0 + gx * u + rnd(-0.2, 0.2), 0.08, z0 + gz * u + rnd(-0.2, 0.2), rnd(-0.1, 0.1), rnd(0.5, 1.5), rnd(-0.1, 0.1), rnd(0.4, 0.9), rnd(0.1, 0.22), ARC.hot, ARC.cool, 0, 0.9); }
  } });
}
// myk stripe: sterkest i midten, tynner ut mot sidene
const runeStripe = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 4; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 64, 0); [[0, 0], [0.3, 0.25], [0.44, 0.7], [0.5, 1], [0.56, 0.7], [0.7, 0.25], [1, 0]].forEach(([p, o]) => g.addColorStop(p, `rgba(255,255,255,${o})`)); x.fillStyle = g; x.fillRect(0, 0, 64, 4); return new THREE.CanvasTexture(c); })();
// ---------- Drageild ----------
// En kort ildsprut ut av munnen mot målet, så lenge ildkula er på vei (Aron 23.12: kraftigere og lengre)
function dragonBreath(a, pal, mz, tx, ty, tz) {
  const o = new THREE.Object3D(), p0 = new THREE.Vector3(), d = new THREE.Vector3(); scene.add(o);
  fx.push({ o, t: 0, life: 0.55, upd: (f, p) => {
    if (mz) mz.getWorldPosition(p0); else p0.set(a.x, FLY + 0.9, a.z);
    d.set(tx - p0.x, ty - p0.y, tz - p0.z).normalize(); const w = 1 - p * 0.7;
    for (let i = many(13 * w); i > 0; i--) { const v = rnd(5, 11), q = 1.7; SPARKS.add(p0.x, p0.y, p0.z, d.x * v + rnd(-q, q), d.y * v + rnd(-q, q), d.z * v + rnd(-q, q), rnd(0.25, 0.55), rnd(0.35, 0.9), Math.random() < 0.35 ? pal.core : pal.hot, pal.cool, -1, 0.9); }
  } });
}
// Bålet der ildkula treffer: brenner i halvannet sekund. h = 0 er bakken, ellers en flygende figur, og da drysser ilden nedover
const BURN = 1.5;
function dragonBurn(x, h, z, R, pal) {
  const g = new THREE.Group(), y = h || stepY(x, z), spot = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: pal.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  spot.rotation.x = -Math.PI / 2; spot.position.set(x, stepY(x, z) + 0.08, z); spot.scale.setScalar(R * 2.4); g.add(spot); scene.add(g);
  flash(x, y + 0.5, z, pal.glow, R * 1.8, 2.6); embers(x, y + 0.3, z, 26, R * 0.5, 0.26, pal.hot, pal.cool, 2);
  fx.push({ o: g, t: 0, life: BURN, upd: (f, p) => {
    const w = p < 0.6 ? 1 : (1 - p) / 0.4; spot.material.opacity = (h ? 0.3 : 0.75) * w * (0.85 + 0.15 * Math.sin(f.t * 23));
    for (let i = many((R > 1 ? 11 : 5) * w); i > 0; i--) { const q = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R * 0.75, k = 1 - r / R * 0.6; SPARKS.add(x + Math.cos(q) * r, y + 0.1, z + Math.sin(q) * r, rnd(-0.2, 0.2), h ? rnd(-3, -0.6) : rnd(1.2, 3.4) * k, rnd(-0.2, 0.2), rnd(0.35, 0.8), rnd(0.4, 0.95) * k, Math.random() < 0.4 ? pal.core : pal.hot, pal.cool, -0.4, 0.9); }
    if (Math.random() < 0.16 * w) smoke(x + rnd(-R, R) * 0.4, y + 0.6, z + rnd(-R, R) * 0.4, 1, 0.6, pal.smoke, 1);
  }, end: () => spot.material.dispose() });
}
// Når ildkula treffer, spretter tre mindre kuler videre i bue til hver sitt mål
// ---------- Lyd (lydene selv ligger i sound.js) ----------
// Hvilken lyd hver unit lager når den angriper, og når skuddet treffer. Nærkamp har bare den første.
const ATK_SND = {
  shieldbearer: ['sword'], cinderknight: ['sword'], greatsword: ['axe'], wolfpack: ['bite'], barkbear: ['claw'], owl: ['talon'], ogre: ['slam'], imp: ['claw', null, 0.5], infernal: ['slam'],
  crossbowman: ['bow', 'arrowhit'], marksman: ['xbow', 'arrowhit'], mortar: ['mortar', 'boom'], catapult: ['sling', 'boulder'], priest: ['zap'], gargoyle: ['laser'],
  dragon: ['fire', 'firehit'], pitfiend: ['fireball', 'firehit'], flamepriest: ['arcane', 'arcanehit']
};
const EV_SND = { castle: 'castle', roar: 'roar', barrier: 'barrier', beam: 'beam', imp: 'poof', infernal: 'infernal', split: 'stone', vanish: 'poof', shatter: 'stone', whirl: 'axe', blast: 'firehit', heal: 'heal', death: 'down' };
const sndV = new THREE.Vector3();
// Lyden kommer fra den siden av skjermen der det skjer. Er du zoomet inn, er det som er utenfor bildet mye svakere.
function soundAt(name, x, z, at, v = 1) {
  if (!name || SND.muted) return;
  sndV.set(x, 0.6, z).project(camera); const off = Math.max(Math.abs(sndV.x), Math.abs(sndV.y)) > 1.15;
  SND.play(name, { v: v * (off ? 0.3 : 1), pan: sndV.x * 0.55, at });
}
function soundFx(ev) {
  const sp = playSpeed();   // går kampen i 4x, kommer treffet tilsvarende raskere
  if (ev.k === 'shot') {
    const a = ev.from, s = ATK_SND[a.type]; if (!s) return;
    const fly = ev.ball ? ev.ball.fly / sp : 0, v = s[2] || 1;
    soundAt(s[0], a.x, a.z, 0, ev.twin ? v * 0.6 : v); if (s[1]) soundAt(s[1], ev.x, ev.z, fly, v);
  } else if (ev.k === 'comet') { soundAt('fall', ev.x, ev.z, Math.max(0, ev.fall - 0.85) / sp); soundAt('bigboom', ev.x, ev.z, ev.fall / sp); }
  else if (ev.k === 'airburst') { soundAt('mortar', ev.from.x, ev.from.z, 0); soundAt('boom', ev.x, ev.z, ev.ball.fly / sp, 0.8); }
  else if (ev.k === 'heal') soundAt('heal', ev.to.x, ev.to.z, 0);
  else if (ev.k === 'death') soundAt(ev.e.type === 'gargoyle' || ev.e.type === 'infernal' ? 'stone' : 'down', ev.e.x, ev.e.z, 0);
  else if (EV_SND[ev.k] && ev.x !== undefined) soundAt(EV_SND[ev.k], ev.x, ev.z, 0);
}
// Mute og volum: samme innstilling i menyen og i kampen, og den huskes i nettleseren
const SPK = { on: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11', off: 'M4 9v6h4l5 4V5L8 9zM16.500 9.500l5 5M21.500 9.500l-5 5' };
function setSound(muted, vol) {
  SND.set(muted, vol); store.set('arenaSound', { m: SND.muted, v: SND.vol });
  document.querySelectorAll('.snd').forEach(s => { s.hidden = !SND.on; });   // ingen lyder i spillet: ingen lydknapp
  document.querySelectorAll('.bMute').forEach(b => { b.innerHTML = lineIcon(SND.muted ? SPK.off : SPK.on); b.title = SND.muted ? 'Turn sound on (M)' : 'Mute (M)'; b.setAttribute('aria-label', SND.muted ? 'Turn sound on' : 'Mute'); });
  document.querySelectorAll('.vol').forEach(r => { r.value = Math.round((SND.muted ? 0 : SND.vol) * 100); });
}
function toggleMute() { if (!SND.on) return; setSound(!SND.muted, SND.vol || 0.7); SND.wake(); if (!SND.muted) SND.play('click'); }
// ---------- Effekter til de nye oppgraderingene og heltene (Aron 26.12) ----------
const flatRing = (geo, col, o) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.userData.keep = true; return m; };
const auraGeo = new THREE.RingGeometry(0.975, 1, 72), shellGeo = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
// En bølge langs bakken ut til radiusen, så man ser nøyaktig hvor langt evnen når
function waveFx(x, z, r, col, life = 0.45, n = 2) {
  for (let k = 0; k < n; k++) { const w = flatRing(new THREE.RingGeometry(0.86, 1, 56), col, 0); w.userData.keep = false; w.position.set(x, 0.08 + k * 0.02, z); scene.add(w); fx.push({ o: w, t: -k * 0.1, life, upd: (f, p) => { const q = Math.max(0, p); w.scale.setScalar(0.2 + (r - 0.2) * (1 - (1 - q) * (1 - q))); w.material.opacity = p > 0 ? 0.85 * (1 - q) : 0; } }); }
}
const dust = (x, z, r, n = 18) => { for (let k = many(n); k > 0; k--) { const q = Math.random() * 6.283, v = rnd(0.6, 1) * r * 2; SMOKE.add(x, 0.1, z, Math.cos(q) * v, rnd(0.1, 0.5), Math.sin(q) * v, rnd(0.35, 0.6), 0.5, 0xa89a86, 0xa89a86, 0, 0.45); } };
function stones(x, y, z, n, speed) { for (let k = 0; k < n; k++) { const c = boulder(rnd(0.05, 0.11)), q = Math.random() * 6.28, v = rnd(0.5, 1) * speed; scene.add(c); fx.push({ o: c, t: 0, life: 0.75, upd: f => { const s = f.t; c.position.set(x + Math.cos(q) * v * s, Math.max(0.06, y + 2.2 * s - 7 * s * s), z + Math.sin(q) * v * s); c.rotation.set(s * 7, q, s * 5); } }); } }
// Takkete lyn mellom to punkter
function bolt(a, b, col, life = 0.3) {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), n = 6, P = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3().lerpVectors(a, b, i / n).add(new THREE.Vector3(rnd(-0.22, 0.22), rnd(-0.2, 0.2), rnd(-0.22, 0.22)).multiplyScalar(i && i < n ? 1 : 0)));
  for (let i = 0; i < n; i++) for (const w of [0.025, 0.075]) { const c = new THREE.Mesh(beamGeo, m), d = new THREE.Vector3().subVectors(P[i + 1], P[i]); c.userData.keep = true; c.scale.set(w, d.length(), w); c.position.lerpVectors(P[i], P[i + 1], 0.5); c.quaternion.setFromUnitVectors(UP, d.normalize()); g.add(c); }
  scene.add(g); fx.push({ o: g, t: 0, life, upd: (f, p) => { m.opacity = (1 - p) * (0.6 + 0.4 * Math.random()); } });
}
const muzzleOf = (a, h) => { const m = meshes.get(a.id + ':' + (a.level || 0) + ':' + (a.growth || 0)), mz = m && m.userData.model.userData.muzzle, v = new THREE.Vector3(a.x, h, a.z); if (mz) { mz.updateWorldMatrix(true, false); mz.getWorldPosition(v); } return v; };
const NEWFX = {
  stone: ev => { const y = ev.e.flying ? AIRY : 0.6; stones(ev.e.x, y, ev.e.z, 6, 2.4); burst(ev.e.x, y, ev.e.z, 0xc8ccd2, 10, 3, 0.5, 0.2, 5, false); flash(ev.e.x, y, ev.e.z, 0xffffff, 0.9, 0.8); },
  stoneup: ev => { const y = ev.e.flying ? AIRY : 0.6; smoke(ev.e.x, y, ev.e.z, 5, 0.5, 0x9aa0a8, 0.2); },
  clap: ev => { waveFx(ev.x, ev.z, ev.r, 0xc8a8ff); dust(ev.x, ev.z, ev.r); flash(ev.x, 0.4, ev.z, 0xc8a8ff, 0.8, 0.8); },
  slam: ev => { waveFx(ev.x, ev.z, ev.r, 0xe6d2b0); dust(ev.x, ev.z, ev.r, 26); stones(ev.x, 0.2, ev.z, 5, ev.r); },
  paralyze: ev => {
    const y = ev.flying ? AIRY : 0.4; waveFx(ev.x, ev.z, ev.r, 0xb48aff, 0.5, 3); flash(ev.x, y, ev.z, 0xb48aff, 1.6, 1.6); const a = muzzleOf(ev.from, 1.5); bolt(a, new THREE.Vector3(ev.x, y, ev.z), 0xc8a8ff);
    for (let k = 0; k < 5; k++) { const q = k * 1.257 + Math.random(), R = ev.r * rnd(0.6, 1); bolt(new THREE.Vector3(ev.x, y + 0.3, ev.z), new THREE.Vector3(ev.x + Math.cos(q) * R, y, ev.z + Math.sin(q) * R), 0xb48aff, 0.4); }
  },
  wash: ev => {   // Scorching Fire: ilden fortsetter over bakken bak målet
    const pal = firePal(ev.from), o = new THREE.Object3D(); scene.add(o); const y = ev.flying ? AIRY : 0.25, sx = ev.x - ev.dx * ev.len * 0.5, sz = ev.z - ev.dz * ev.len * 0.5;
    fx.push({ o, t: 0, life: 0.6, upd: (f, p) => { for (let i = many(ev.from.tech.stream ? 4 : 15); i > 0; i--) { const d = Math.min(1, p * 2.2) * ev.len * Math.random(), w = rnd(-0.5, 0.5) * ev.w; SPARKS.add(ev.x + ev.dx * d - ev.dz * w, y + rnd(0, 0.35), ev.z + ev.dz * d + ev.dx * w, ev.dx * 1.6, rnd(0.4, 1.4), ev.dz * 1.6, rnd(0.25, 0.5), rnd(0.25, 0.5), pal.hot, pal.cool, -0.8, 0.9 * (1 - p * 0.6)); } } });
  },
  zone: ev => {   // brennende bakke
    const q = ev.z0, spot = flatRing(blobGeo, 0xff5a10, 0); spot.material.map = glowTex; spot.material.blending = THREE.AdditiveBlending; spot.position.set(q.x, 0.07, q.z); spot.scale.setScalar(q.r * 2.3); scene.add(spot);
    fx.push({ o: spot, t: 0, life: q.t, upd: (f, p) => { spot.material.opacity = 0.75 * Math.min(1, p * 12, (1 - p) * 6) * (0.8 + 0.2 * Math.random()); for (let i = many(q.r * 1.6); i > 0; i--) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * q.r; embers(q.x + Math.cos(a) * d, 0.15, q.z + Math.sin(a) * d, 1, 0.05, 0.24, 0xffb040, 0xd02404, 1.3); } } });
  },
  shard: ev => { const b = boulder(0.24); scene.add(b); fx.push({ o: b, t: 0, life: ev.ball.fly, upd: (f, p) => { const x = ev.x + (ev.ball.x - ev.x) * p, z = ev.z + (ev.ball.z - ev.z) * p, y = 0.4 + Math.sin(p * Math.PI) * 1.3; b.position.set(x, y, z); b.rotation.set(f.t * 9, 0, f.t * 7); smoke(x, y, z, 0.7, 0.22, 0x9a8a74, 0.1); }, end: () => { ringFx(ev.ball.x, ev.ball.z, ev.r, 0xc8a070); dust(ev.ball.x, ev.ball.z, ev.r, 12); } }); },
  pop: ev => { const y = ev.flying ? AIRY : 0.4; ringFx(ev.x, ev.z, ev.r, 0xffa040); flash(ev.x, y, ev.z, 0xff8a30, 0.9, 1); embers(ev.x, y, ev.z, 9, ev.r * 0.4, 0.18); burst(ev.x, y, ev.z, 0xffc070, 7, 3, 0.35, 0.16); },
  skewer: ev => { const y = ev.flying ? AIRY : 0.55, a = new THREE.Vector3(ev.x, y, ev.z), b = new THREE.Vector3(ev.x + ev.dx * ev.len, y, ev.z + ev.dz * ev.len); boltStreak(() => a, () => b, Math.max(0.08, ev.len / 26), 0xfff0d2); },
  dive: ev => { smoke(ev.from.x, AIRY + 0.1, ev.from.z, 5, 0.45, 0xdfe6e0, 0.3); burst(ev.from.x, AIRY + 0.1, ev.from.z, 0xf4efe2, 8, 1.8, 0.8, 0.2, 1.2, false); },
  cleave: ev => { swingArc(ev.x, ev.z, ev.r, ev.from.face || 0, 3.4, 0xffffff, ev.from); },
  chain: ev => { let a = muzzleOf(ev.from, 1.5); for (const t of ev.to) { const b = new THREE.Vector3(t.x, t.flying ? AIRY : 0.6, t.z); bolt(a, b, 0xe8c8ff, 0.38); flash(b.x, b.y, b.z, 0xc8a0ff, 0.8, 0.8); a = b; } },
  meteor: ev => {
    const c = ev.frost ? { glow: 0xe8f4f4, hot: 0xffffff, cool: 0x9ab0b0 } : { glow: 0xff7a20, hot: 0xffc050, cool: 0xe02a04 }, b = boulder(Math.max(0.3, ev.r * 0.2)), mark = flatRing(auraGeo, c.glow, 0.8), halo = new THREE.Sprite(glowMat(c.glow, 0.9)); halo.scale.setScalar(3.4); b.add(halo);
    mark.position.set(ev.x, 0.08, ev.z); mark.scale.setScalar(ev.r); scene.add(b, mark); const x0 = ev.x + 3.5, z0 = ev.z - 3;
    fx.push({ o: mark, t: 0, life: ev.fall, upd: (f, p) => { mark.material.opacity = 0.25 + 0.6 * p; } });
    fx.push({ o: b, t: 0, life: ev.fall, upd: (f, p) => { b.position.set(x0 + (ev.x - x0) * p, 12 * (1 - p) + 0.2, z0 + (ev.z - z0) * p); b.rotation.set(f.t * 6, f.t * 4, 0); embers(b.position.x, b.position.y, b.position.z, 6, 0.2, 0.34, c.hot, c.cool, 0.4); }, end: () => {
      waveFx(ev.x, ev.z, ev.r, c.glow, 0.4, 1); flash(ev.x, 0.5, ev.z, c.glow, ev.r * 1.3, 2.2); embers(ev.x, 0.3, ev.z, 28, ev.r * 0.45, 0.24, c.hot, c.cool, 1.8); burst(ev.x, 0.3, ev.z, c.hot, 18, 4, 0.5, 0.24); dust(ev.x, ev.z, ev.r, 14); stones(ev.x, 0.2, ev.z, 4, ev.r); } });
  },
  blink: ev => { for (const [x, z] of [[ev.x0, ev.z0], [ev.x, ev.z]]) { smoke(x, 0.6, z, 14, 0.6, 0x1d1a22, 0.6); burst(x, 0.6, z, 0x4a3c50, 8, 2, 0.6, 0.3, 1, false); } flash(ev.x, 0.7, ev.z, 0xff3a30, 0.7, 0.8); },
  domebreak: ev => { waveFx(ev.x, ev.z, ev.r, 0xf4f0e4, 0.5); burst(ev.x, 1.2, ev.z, 0xf4f0e4, 34, 5, 0.7, 0.2, 5, false); flash(ev.x, 1, ev.z, 0xffffff, 1.8, 1.4); },
  domeup: ev => { waveFx(ev.x, ev.z, ev.e.dome ? ev.e.dome.r : 3, 0xf4f0e4, 0.6, 1); },
  ghoul: ev => { embers(ev.x, 0.2, ev.z, 14, 0.3, 0.2, FEL.hot, FEL.cool, 1.6); burst(ev.x, 0.1, ev.z, 0x6a5438, 10, 1.6, 0.8, 0.4, 2, false); },
  raise: ev => { const y = ev.e.flying ? AIRY : 0.3; ringFx(ev.x, ev.z, 0.9, FEL.glow); embers(ev.x, y, ev.z, 26, 0.45, 0.24, FEL.hot, FEL.cool, 2.2); flash(ev.x, y + 0.3, ev.z, FEL.glow, 1, 1); },
  angel: ev => { flash(ev.x, 0.9, ev.z, 0xfff4d8, 1.4, 1.2); embers(ev.x, 0.5, ev.z, 22, 0.4, 0.2, 0xffffff, 0xd8d0b8, 2.4); }
};
// Ting som vises på figurene hele tiden: ringen til Warlord, skjoldet til Warden, steinhud, lamme og trege figurer
function heroMarks(e, m, model, fight, fy, t) {
  const u = m.userData, H = e.hero;
  if (H && H.auraR) { let q = u.aring; if (!q) { q = u.aring = flatRing(auraGeo, 0xe04a30, 0.6); q.position.y = 0.06; const f = flatRing(new THREE.CircleGeometry(1, 48), 0xe04a30, 0.07); f.rotation.x = 0; q.add(f); m.add(q); } q.visible = fight; q.scale.setScalar(H.auraR); q.material.opacity = 0.45 + 0.2 * Math.sin(t * 3); }
  if (e.dome) {
    let q = u.dome; const D = e.dome; if (!q) { q = u.dome = new THREE.Group(); q.add(new THREE.Mesh(shellGeo, new THREE.MeshBasicMaterial({ color: 0xf2efe4, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }))); const g = flatRing(auraGeo, 0xf2efe4, 0.7); g.position.y = 0.06; q.add(g); m.add(q); }
    q.visible = fight && D.hp > 0; if (q.visible) { const f = D.hp / D.max, hit = Math.max(0, D.hitT || 0) * 5; if (D.hitT > 0) D.hitT -= 0.016; q.scale.set(D.r, Math.min(D.r, 2.6), D.r); q.children[0].material.opacity = 0.05 + 0.1 * f + 0.12 * Math.min(1, hit); q.children[1].material.opacity = 0.25 + 0.5 * f; }
  }
  if (e.tech && e.tech.stoneskin) {   // tre steiner som kretser rundt figuren så lenge steinhuden er hel
    let q = u.skin; if (!q) { q = u.skin = new THREE.Group(); for (let k = 0; k < 3; k++) { const b = boulder(0.13); b.position.set(Math.cos(k * 2.094) * 0.75, 0.75, Math.sin(k * 2.094) * 0.75); q.add(b); } m.add(q); } q.visible = e.alive && !!e.stone; q.rotation.y = t * 1.8;
  }
  if (e.wardT > 0 || u.ward) { let q = u.ward; if (!q) { q = u.ward = new THREE.Sprite(glowMat(0xcfa8ff, 0)); q.position.y = 0.9; q.scale.setScalar(3.6); m.add(q); } q.visible = fight && e.wardT > 0; q.material.opacity = Math.min(1, Math.max(0, e.wardT) * 4); }   // Spell Ward: glimt når magi blir stoppet
  if (e.leap && e.leap.jump === 1) model.position.y += Math.sin(Math.min(1, e.leap.t / e.leap.dur) * Math.PI) * 1.2;
  if (!fight) return;
  const top = fy + 1.25 * VIS * e.def.size;
  if (e.stun > 0) for (let k = 0; k < 2; k++) { const a = t * 7 + k * 3.14; SPARKS.add(e.x + Math.cos(a) * 0.34, top, e.z + Math.sin(a) * 0.34, 0, 0, 0, 0.12, 0.2, 0xffffff, 0xd8c8ff, 0, 0.95); }
  if (e.slowT > 0 && Math.random() < 0.35 * pDensity) SMOKE.add(e.x + rnd(-0.3, 0.3), fy + 0.12, e.z + rnd(-0.3, 0.3), 0, 0.15, 0, 0.6, 0.45, 0xb8a8d8, 0x8878a8, 0, 0.45);
  if (e.raised && Math.random() < 0.3 * pDensity) embers(e.x, fy + 0.4, e.z, 1, 0.3, 0.16, FEL.hot, FEL.cool, 1);
  if (e.stealthT <= 0 && e.type === 'assassin' && Math.random() < 0.2 * pDensity) smoke(e.x, 0.3, e.z, 1, 0.3, 0x1d1a22, 0.3);
}
function spawnFx(li, ev) {
  const ox = 0;
  if (ev.k === 'castle') {
    const my = ev.side === SIDE(), dir = ev.side ? 1 : -1;
    toast(my ? 'Your castle has fallen! Your units are crippled for the rest of this battle.' : 'Enemy castle destroyed! Their units are crippled for the rest of this battle.');
    for (let k = 0; k < 9; k++) { const x = W / 2 + (k - 4) * 0.8; burst(x, 1.2, ev.z, 0xa8987e, 12, 3.5, 1.4, 1.1, 2, false); if (k % 2) { flash(x, 1.2, ev.z, 0xff8a30, 2.4, 2); embers(x, 1, ev.z, 16, 0.8, 0.24); } }
    for (let k = 0; k < 16; k++) {
      const c = boulder(rnd(0.2, 0.5)), x0 = W / 2 + rnd(-3, 3), vx = rnd(-2.5, 2.5), vz = dir * rnd(0.5, 3), up = rnd(4, 8); scene.add(c);
      fx.push({ o: c, t: 0, life: 1.8, upd: (f, p) => { const s = f.t; f.o.position.set(x0 + vx * s, Math.max(0.15, 1.5 + up * s - 7 * s * s), ev.z + vz * s); f.o.rotation.set(s * 6, x0, s * 4); if (f.r0 === undefined) f.r0 = f.o.scale.x; f.o.scale.setScalar(f.r0 * Math.min(1, (1 - p) * 4) + 0.001); } });
    }
    return;
  }
  if (ev.k === 'shot') {
    const a = ev.from, melee = a.def.range < 2;
    const col = new THREE.Color(CSSC[a.dmgType]);
    if (melee) {
      if (a.type === 'owl') { const y = ev.to && ev.to.flying ? AIRY : ev.to && ev.to.castle ? 1.1 : 0.75; clawMarks(ox + ev.x, y, ev.z); hitSparks(ox + ev.x, y, ev.z, 0xffe6b0, a.dmgType); return; }
      if (a.type === 'barkbear' || a.type === 'wolfpack') { const y = ev.to && ev.to.castle ? 1.1 : 0.75; clawMarks(ox + ev.x, y, ev.z, a.type === 'wolfpack' ? 0.6 : 1); hitSparks(ox + ev.x, y, ev.z, 0xffd890, a.dmgType); return; }
      if (a.type === 'infernal') {   // steinnever: gnister der de treffer, og støv og stein fra bakken når begge slår
        const y = ev.to && ev.to.flying ? AIRY - 0.1 : 0.6, m = meshes.get(a.id + ':' + (a.level || 0) + ':' + (a.growth || 0)), slam = m && (m.userData.model.userData.n || 0) % 3 === 2;
        hitSparks(ox + ev.x, y, ev.z, FEL.glow, a.dmgType); embers(ox + ev.x, y, ev.z, slam ? 12 : 7, 0.22, 0.22, FEL.hot, FEL.cool, 1.4);
        if (slam) { const x = ox + a.x + Math.sin(a.face || 0) * 0.95, z = a.z + Math.cos(a.face || 0) * 0.95; burst(x, 0.12, z, 0x9a8a74, 14, 2.4, 0.8, 0.5, 1, false); flash(x, 0.3, z, FEL.glow, 0.6, 0.7);
          for (let i = 0; i < 3; i++) { const c = boulder(rnd(0.05, 0.1)), q = Math.random() * 6.28, v = rnd(0.7, 1.7); scene.add(c); fx.push({ o: c, t: 0, life: 0.7, upd: f => { const t = f.t; f.o.position.set(x + Math.cos(q) * v * t, Math.max(0.05, 0.1 + 2.6 * t - 7 * t * t), z + Math.sin(q) * v * t); f.o.rotation.set(t * 7, q, t * 5); } }); } }
        return;
      }
      const s = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.3, 12, 1, 0, Math.PI), new THREE.MeshBasicMaterial({ color: col, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      s.position.set(ox + ev.x, 0.6, ev.z); s.lookAt(camera.position); scene.add(s);
      fx.push({ o: s, t: 0, life: 0.18, upd: (f, p) => { f.o.material.opacity = 1 - p; f.o.scale.setScalar(1 + p); } });
      hitSparks(ox + ev.x, ev.to && ev.to.flying ? AIRY - 0.1 : 0.6, ev.z, a.def && FIRE[a.type] ? 0xff7a20 : col.getHex(), a.dmgType);
      if (a.type === 'cinderknight') { embers(ox + ev.x, 0.7, ev.z, 9, 0.2, 0.2, 0xffc050, 0xe02a04, 1.6); flash(ox + ev.x, 0.7, ev.z, 0xff7a20, 0.7, 0.8); }
      if (ev.splash) { ringFx(ox + ev.x, ev.z, ev.splash, 0xd8c0a0); burst(ox + ev.x, 0.15, ev.z, 0x9a8a74, 14, 2.4, 0.9, 0.55, 1, false); burst(ox + ev.x, 0.2, ev.z, 0xffe6b0, 7, 3.4, 0.45, 0.13); }
    } else {
      if (a.type === 'flamepriest') { comets(a, ev); return; }
      if (a.type === 'angel') return;
      if (a.type === 'gargoyle') { eyeLaser(a, ev); return; }
      const bolt = a.type === 'marksman', arrow = bolt || a.type === 'crossbowman', p = new THREE.Mesh(arrow ? arrowGeo : projGeo, new THREE.MeshBasicMaterial({ color: arrow ? 0xe8d8b0 : col })); p.userData.keep = arrow;
      const fire = a.def && FIRE[a.type], pal = firePal(a), glowC = fire ? pal.glow : col.getHex();
      const halo = new THREE.Sprite(glowMat(glowC, a.dmgType === 'Spell' || fire ? 0.9 : 0.5)); halo.scale.setScalar(a.dmgType === 'Spell' || fire ? 1.1 : 0.4); p.add(halo);
      if (bolt) p.scale.set(2, 2, 1.3);
      if (bolt && a.tech && a.tech.id) { p.scale.set(2.6, 2.6, 1.55); p.add(new THREE.Mesh(boltHeadGeo, boltHeadMat)); for (const g of boltFinGeo) p.add(new THREE.Mesh(g, boltFinMat)); }   // Tipped Arrows: grove bolter med stålspiss og røde styrefjær
      if (ev.first) { p.material.color.setHex(0xb4e070); halo.material = glowMat(0x5ab020, 0.8); halo.scale.setScalar(0.4); }   // Tipped Arrows: grønn gift på pila
      if (ev.pierce) { p.scale.setScalar(1.5); p.material.color.setHex(0xd8c8ff); halo.material = glowMat(0x9b7bff, 0.8); halo.scale.setScalar(0.35); }   // Piercing Arrows: lilla, samme farge som Spell damage ellers
      if (fire) p.material.color.setHex(pal.core);
      // Dragon skyter fra munnen og Pit Fiend fra hånda: rett fram, ingen bue
      const straight = a.type === 'dragon' || a.type === 'pitfiend';
      if (a.type === 'pitfiend') p.scale.setScalar(2);
      if (a.type === 'dragon') p.scale.setScalar(2.4);
      const fwd = a.type === 'flamepriest' ? 0.35 : a.type === 'dragon' ? 1.1 : 0, side = a.type === 'flamepriest' ? 0.3 : 0;
      const fc = a.face || 0;
      let sx = ox + a.x + Math.sin(fc) * fwd + Math.cos(fc) * side, sz = a.z + Math.cos(fc) * fwd - Math.sin(fc) * side;
      let sy = a.type === 'watchtower' ? 1.8 : a.type === 'catapult' ? 1.3 : a.type === 'pitfiend' ? 1.62 : a.type === 'ogre' ? 1.2 : a.type === 'flamepriest' ? 1.45 : a.type === 'dragon' ? FLY + 0.9 : a.boss ? 1.5 : 0.7;
      // bruk den ekte posisjonen til staven / munnen hvis modellen har en
      const am = meshes.get(a.id + ':' + (a.level || 0) + ':' + (a.growth || 0)), mz = am && am.userData.model.userData.muzzle;
      if (mz) { const wp = new THREE.Vector3(); mz.updateWorldMatrix(true, false); mz.getWorldPosition(wp); sx = wp.x; sy = wp.y + 0.1; sz = wp.z; }
      const ty = ev.to && ev.to.flying ? AIRY : 0.5; let tx = ox + ev.x, tz = ev.z;
      const d = Math.hypot(tx - sx, tz - sz), lob = arrow && a.tech && a.tech.rangeMult ? 0.6 + d * 0.24 : 0, arc = lob || (a.def && a.def.splash && !straight ? 2.5 : 0);   // lob: oppgraderinger som gir lengre rekkevidde sender pila i en høy bue
      if (a.type === 'dragon') dragonBreath(a, pal, mz, tx, ty, tz);
      if (a.type === 'dragon' && a.tech.stream) { embers(tx, ty, tz, 7, 0.45, 0.26, pal.hot, pal.cool, 1.6); if (Math.random() < 0.25) flash(tx, ty, tz, pal.glow, 1.1, 1.1); return; }   // Inferno Breath: ilden spruter uten stopp, uten ildkuler
      // munningsglimt
      const magic = a.dmgType === 'Spell' || fire;
      if (a.type === 'dragon') { /* ildspruten er nok, ingen lyskule rundt hodet (Aron 23.12) */ }
      else if (magic) { flash(sx, sy, sz, glowC, 0.8, 0.9); burst(sx, sy, sz, glowC, 4, 1.4, 0.3, 0.16, 0); }
      else if (a.type === 'mortar') { flash(sx, sy + 0.3, sz, 0xffa040, 1, 1.4); burst(sx, sy + 0.3, sz, 0xff8a30, 6, 2.4, 0.3, 0.2, 0); smoke(sx, sy + 0.3, sz, 9, 0.6, 0x8a847c, 1.1); }
      if (a.type === 'catapult') { throwBoulder(ev, sx, a.tech && a.tech.id ? sy : 1.7, sz); return; }
      if (ev.twin) p.scale.multiplyScalar(0.75);   // Twin Shot: ekstrapilen er litt mindre
      scene.add(p);
      let trailT = 0; const venom = bolt && a.tech && a.tech.id;
      if (bolt) { const s0 = new THREE.Vector3(sx, sy, sz), e0 = new THREE.Vector3(); boltStreak(() => s0, () => e0.set(tx, ty, tz), ev.ball.fly, venom ? 0x62e028 : 0xfff0d2); }
      // Prosjektilet følger ev.ball fra kampmotoren, og lander i samme øyeblikk som skaden gis (Aron 24.12)
      fx.push({ o: p, t: 0, life: ev.ball.fly, upd: (f, q) => {
        tx = ox + ev.ball.x; tz = ev.ball.z;
        f.o.position.set(sx + (tx - sx) * q, sy + (ty - sy) * q + Math.sin(q * Math.PI) * arc, sz + (tz - sz) * q);
        if (arrow) f.o.lookAt(tx + (tx - sx) * 0.001, f.o.position.y + ((ty - sy) + Math.cos(q * Math.PI) * Math.PI * arc) * (1.001 - q), tz + (tz - sz) * 0.001);   // spissen følger buen
        // spor bak magi, ild og tunge skudd
        const o = f.o.position; trailT++;
        if (ev.pierce || ev.first) for (let i = many(3); i > 0; i--) SPARKS.add(o.x, o.y, o.z, rnd(-0.2, 0.2), rnd(-0.1, 0.3), rnd(-0.2, 0.2), rnd(0.2, 0.4), rnd(0.1, 0.22), ev.first ? 0x9ad850 : 0xb09aff, ev.first ? 0x2c6a10 : 0x5a30c0, 0, 0.9);
        if (magic) {
          for (let i = many(a.type === 'dragon' ? 12 : a.type === 'pitfiend' ? 6 : 4); i > 0; i--) { const w = a.type === 'dragon' ? 0.26 : a.type === 'pitfiend' ? 0.2 : 0.1; SPARKS.add(o.x + rnd(-w, w), o.y + rnd(-w, w), o.z + rnd(-w, w), rnd(-0.5, 0.5), rnd(-0.2, 0.7), rnd(-0.5, 0.5), rnd(0.2, 0.55), rnd(0.12, 0.34) * (w > 0.1 ? 1.4 : 1), fire ? pal.core : glowC, fire ? pal.cool : coolOf(glowC), fire ? -1.2 : 0, 0.9); }
          if (fire && trailT % 3 === 0) smoke(o.x, o.y + 0.1, o.z, 1, 0.4, pal.smoke, 0.5);
        } else if (arc && !arrow) { smoke(o.x, o.y, o.z, 1.2, 0.32, 0x8a7a66, 0.2); if (a.type === 'mortar') embers(o.x, o.y, o.z, 1.2, 0.04, 0.13); }
        else SPARKS.add(o.x, o.y, o.z, 0, 0, 0, 0.16, 0.13, venom ? 0xb8f080 : 0xfff0d0, venom ? 0x3a8a18 : 0xb08040, 0, 0.55);
      }, end: () => {
        if (a.type === 'dragon') dragonBurn(tx, ev.to && ev.to.flying ? ty : 0, tz, ev.splash || 1.6, pal);
        if (ev.splash) {
          const hot = fire || a.type === 'mortar', c = hot ? pal.glow : magic ? glowC : 0xc8a070, y = ev.to && ev.to.flying ? ty : 0.3;
          ringFx(tx, tz, ev.splash, c); burst(tx, y, tz, c, 16, 3.4, 0.6, 0.28); burst(tx, y, tz, hot ? pal.core : 0xfff0d0, 7, 5, 0.45, 0.12);
          if (magic || hot) { flash(tx, y + 0.2, tz, c, ev.splash * 1.3, 1.8); embers(tx, y, tz, 12, ev.splash * 0.5, 0.17, hot ? pal.hot : c, hot ? pal.cool : coolOf(c), 1.5); }
          if (hot) smoke(tx, y + 0.2, tz, 8, 0.8, 0x3a3430, 1); if (!magic) burst(tx, 0.2, tz, 0x9a8a74, 12, 2, 1, 0.6, 1, false);
        }
        else hitSparks(tx, ty, tz, glowC, a.dmgType);
      } });
    }
  } else if (ev.k === 'roar') {
    // Roar: tre lydbølger ut fra bjørnen
    for (let k = 0; k < 3; k++) {
      const w = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 56), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0, depthWrite: false })); w.rotation.x = -Math.PI / 2; w.position.set(ev.x, 0.08 + k * 0.02, ev.z); scene.add(w);
      fx.push({ o: w, t: -k * 0.13, life: 0.55, upd: (f, p) => { const q = Math.max(0, p); f.o.scale.setScalar(0.3 + ev.r * q); f.o.material.opacity = p > 0 ? 0.8 * (1 - q) : 0; } });
    }
    flash(ev.x, 1.1, ev.z, 0xff8a3a, 1.2, 1.2); burst(ev.x, 0.15, ev.z, 0x9a8a74, 14, 3.4, 0.9, 0.5, 1, false);
  } else if (ev.k === 'barrier') {
    barrierFx(ev.b);
  } else if (ev.k === 'beam') {
    arcaneBeam(ev);
  } else if (NEWFX[ev.k]) {
    NEWFX[ev.k](ev);
  } else if (ev.k === 'imp') {
    // Imp: spretter opp av en ildsprekk i bakken
    flash(ev.x, 0.4, ev.z, 0xff6a18, 0.9, 0.9); embers(ev.x, 0.2, ev.z, 16, 0.25, 0.2, 0xffc050, 0xe02a04, 2); smoke(ev.x, 0.3, ev.z, 3, 0.4, 0x3a2420, 0.7); ringFx(ev.x, ev.z, 0.5, 0xff5a10);
  } else if (ev.k === 'comet') {
    felComet(ev);
  } else if (ev.k === 'infernal') {
    embers(ev.x, 0.6, ev.z, 26, 0.6, 0.26, FEL.hot, FEL.cool, 2);
  } else if (ev.k === 'split') {
    // Gargoyle deler seg: steinbiter spruter der den halve figuren kommer fram
    burst(ev.x, AIRY + 0.1, ev.z, 0x8a909a, 12, 3, 0.8, 0.4, 5, false); flash(ev.x, AIRY + 0.1, ev.z, 0xff2a18, 0.7, 0.7);
    for (let k = 0; k < 3; k++) { const c = boulder(rnd(0.05, 0.11)), q = Math.random() * 6.28, v = rnd(0.8, 2); scene.add(c); fx.push({ o: c, t: 0, life: 0.8, upd: (f, p) => { const s = f.t; f.o.position.set(ev.x + Math.cos(q) * v * s, Math.max(0.06, AIRY + 0.1 + 2 * s - 7 * s * s), ev.z + Math.sin(q) * v * s); f.o.rotation.set(s * 7, q, s * 5); } }); }
  } else if (ev.k === 'vanish') {
    // Great Eagle forsvinner i en sky av fjær og dis
    smoke(ev.x, AIRY + 0.1, ev.z, 14, 0.7, 0xdfe6f0, 0.8); burst(ev.x, AIRY + 0.1, ev.z, 0xf4efe2, 16, 2.2, 1.1, 0.24, 1.2, false); flash(ev.x, AIRY + 0.1, ev.z, 0xbcd8ff, 1.2, 1); ringFx(ev.x, ev.z, 1, 0xbcd8ff);
  } else if (ev.k === 'shatter') {
    burst(ev.e.x, 0.8, ev.e.z, 0xd6dee8, 12, 3.6, 0.6, 0.18, 5);
  } else if (ev.k === 'whirl') {
    // Execution: Slayeren slår en hel runde. Gnister i alle som blir truffet, og støv langs bakken ut til radiusen
    const a = ev.from, m = meshes.get(a.id + ':' + (a.level || 0) + ':' + (a.growth || 0)); if (m) m.userData.model.userData.whirl = { t: 0, r: ev.r };
    swingArc(ev.x, ev.z, ev.r, a.face || 0, 6.283, 0xffffff, a); ringFx(ev.x, ev.z, ev.r, 0xffffff);
    for (const h of ev.hits) hitSparks(h.x, 0.7, h.z, 0xffffff, 'Physical');
    for (let k = many(26); k > 0; k--) { const q = Math.random() * 6.283, v = rnd(1.5, 3); SMOKE.add(ev.x + Math.cos(q) * ev.r * 0.5, 0.1, ev.z + Math.sin(q) * ev.r * 0.5, Math.cos(q) * v, rnd(0.1, 0.4), Math.sin(q) * v, rnd(0.35, 0.6), 0.45, 0xa89a86, 0xa89a86, 0, 0.4); }
  } else if (ev.k === 'airburst') {
    flakShell(ev);
  } else if (ev.k === 'death') {
    // støv og gnister når en figur dør
    const e = ev.e, y = e.flying ? FLY : 0.3;
    burst(ox + e.x, y, e.z, 0xa08a70, 12, 1.5, 1.1, 0.6, 0.6, false);
    burst(ox + e.x, y + 0.3, e.z, 0xffe6b0, 9, 2.6, 0.6, 0.16);
    if (FIRE[e.type]) { const c = firePal(e); flash(ox + e.x, y + 0.4, e.z, c.glow, 1.4, 1.5); embers(ox + e.x, y + 0.4, e.z, 26, 0.4, 0.2, c.hot, c.cool, 1.7); }
  } else if (ev.k === 'heal') {
    healFx(ev.from, ev.to, ev.n);
  } else if (ev.k === 'blast') {
    // eksplosjon når en Imp (eller Blast Demon) dør
    const b = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, depthWrite: false }));
    b.position.set(ox + ev.x, 0.4, ev.z); scene.add(b);
    fx.push({ o: b, t: 0, life: 0.5, upd: (f, p) => { f.o.scale.setScalar(ev.r * (0.3 + p * 0.8)); f.o.material.opacity = 0.8 * (1 - p); } });
    ringFx(ox + ev.x, ev.z, ev.r, 0xff5a10);
    burst(ox + ev.x, 0.5, ev.z, 0xff7a20, 24, 5, 0.7, 0.35); flash(ev.x, 0.5, ev.z, 0xff7a20, 1.6, 1.5); embers(ev.x, 0.4, ev.z, 14, 0.4, 0.2);
    burst(ox + ev.x, 0.4, ev.z, 0x5a4a40, 10, 1.5, 1.2, 0.8, 0.5, false);
  } else if (ev.k === 'curse') {
    const s = textSprite('cursed', '#ff9a5a'); s.position.set(ox + ev.e.x, 1.6, ev.e.z); scene.add(s);
    fx.push({ o: s, t: 0, life: 1.2, upd: (f, p) => { f.o.position.y = 1.6 + p * 0.5; f.o.material.opacity = 1 - p; } });
  } else if (ev.k === 'root') {
    // Røtter som binder fienden fast
    embers(ox + ev.e.x, 0.3, ev.e.z, 20, 0.45, 0.15, 0xb8ff6a, 0x2f9a20, 1.1); burst(ox + ev.e.x, 0.1, ev.e.z, 0x6a5438, 9, 1.4, 0.8, 0.45, 2, false);
    const grp = new THREE.Group(); grp.position.set(ox + ev.e.x, 0, ev.e.z); scene.add(grp);
    const rm = new THREE.MeshStandardMaterial({ color: 0x5aa84a, transparent: true });
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, v = new THREE.Mesh(gk(0.05, 0.6, 5), rm); v.position.set(Math.cos(a) * 0.32, 0.25, Math.sin(a) * 0.32); v.rotation.z = -Math.cos(a) * 0.5; v.rotation.x = Math.sin(a) * 0.5; grp.add(v); }
    fx.push({ o: grp, t: 0, life: 1.5, upd: (f, p) => { f.o.scale.y = Math.min(1, p * 6); rm.opacity = p > 0.8 ? (1 - p) * 5 : 1; } });
  } else if (ev.k === 'gold' && li === 0) {
    const s = textSprite('+' + ev.v, '#f2c14e'); s.position.set(ox + ev.x, 1.2, ev.z); scene.add(s);
    fx.push({ o: s, t: 0, life: 0.9, upd: (f, p) => { f.o.position.y = 1.2 + p * 1.2; f.o.material.opacity = 1 - p; } });
  } else if (ev.k === 'leak') {
    const king = G['king' + li];
    fx.push({ o: null, t: 0, life: 0.4, upd: (f, p) => { king.position.x = ox + L.cols / 2 + Math.sin(p * 40) * 0.12 * (1 - p); } });
    if (li === 0) toast('Leak! Your King loses ' + ev.e.leak + ' HP');
  } else if (ev.k === 'stun') {
    const s = textSprite('stun', '#ffffff'); s.position.set(ox + ev.e.x, 1.4, ev.e.z); scene.add(s);
    fx.push({ o: s, t: 0, life: 0.9, upd: (f, p) => { f.o.material.opacity = 1 - p; } });
  } else if (ev.k === 'charm' && li === 0) toast('Mind control on ' + ev.e.def.name + '!');
}
// Gnister der et angrep treffer. Magi gir lilla glitter, ild gir flammer, stål gir hvite gnister.
function hitSparks(x, y, z, col, type) {
  if (type === 'Slashing' || type === 'Physical') burst(x, y, z, 0xfff0d0, 5, 3.2, 0.28, 0.11);
  else flash(x, y, z, col, 0.8, 0.8);
  SPARKS.add(x, y, z, 0, 0, 0, 0.12, 0.7, type === 'Spell' ? col : 0xffe6b0, coolOf(col), 0, 0.7);
  burst(x, y, z, col, type === 'Spell' ? 9 : 3, type === 'Spell' ? 1.6 : 2, 0.35, type === 'Spell' ? 0.22 : 0.14, type === 'Spell' ? 0 : 6);
  const fl = new THREE.Sprite(glowMat(col, 0.9)); fl.position.set(x, y, z); scene.add(fl);
  fx.push({ o: fl, t: 0, life: 0.15, upd: (f, p) => { f.o.scale.setScalar(0.3 + p * 0.5); f.o.material.opacity = 0.9 * (1 - p); } });
}
function ringFx(x, z, r, col) {
  const s = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false }));
  s.rotation.x = -Math.PI / 2; s.position.set(x, 0.06, z); scene.add(s);
  s.material.blending = THREE.AdditiveBlending;
  fx.push({ o: s, t: 0, life: 0.4, upd: (f, p) => { f.o.scale.setScalar(r * (0.3 + ease(p) * 0.75)); f.o.material.opacity = 1 - p; } });
  const hex = new THREE.Color(col).getHex(), c2 = coolOf(hex); for (let k = many(26); k > 0; k--) { const a = Math.random() * 6.283, v = r * rnd(1.4, 2.4); SPARKS.add(x + Math.cos(a) * r * 0.3, 0.12, z + Math.sin(a) * r * 0.3, Math.cos(a) * v, rnd(0, 0.6), Math.sin(a) * v, rnd(0.3, 0.55), rnd(0.12, 0.24), hex, c2, 0, 0.9); }
}
// En feil i en effekt eller et bilde skal aldri fryse spillet: feilen vises lite nederst, og neste bilde tegnes som vanlig
const oops = { n: 0 };
function oopsAt(where, err) {
  console.error(where, err); window.__oops = where + ': ' + (err && err.stack || err); if (oops.n++) return;
  const b = document.createElement('div'); b.id = 'oops'; b.style.cssText = 'position:fixed;left:8px;bottom:4px;z-index:99;font:11px sans-serif;color:#aaa;pointer-events:none'; b.textContent = 'Error (' + where + '): ' + String(err && err.message || err).slice(0, 120); document.body.appendChild(b);
}
// Skjermkortet kan slippe taket i tegningen når det er overbelastet. Da ber vi om å få det tilbake i stedet for at bildet blir stående.
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); toast('The graphics card stopped responding. Trying to recover...', true); });
renderer.domElement.addEventListener('webglcontextrestored', () => { if (pDensity > 0.36) pDensity *= 0.6; renderer.shadowMap.needsUpdate = true; });
function updateFx(dt) {
  pSize.value = renderer.domElement.height * 0.5 * camera.projectionMatrix.elements[5]; SPARKS.step(dt); SMOKE.step(dt); ambientFx(dt, clock); waveFlags(clock);
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.t += dt;
    let p = Math.min(1, f.t / f.life);
    try { f.upd(f, p); if (p >= 1 && f.end) f.end(); } catch (err) { oopsAt('effect', err); p = 1; }
    if (p >= 1) {
      if (f.o) { scene.remove(f.o); if (f.o.isSprite) f.o.material.dispose(); else if (f.o.geometry && !f.o.userData.keep && f.o.geometry !== projGeo && f.o.geometry !== cometGeo) f.o.geometry.dispose(); }
      fx.splice(i, 1);
    }
  }
}


// ---------- Kamera ----------
// Standardutsnittet: toppen av motstanderens borg står helt øverst i bildet og din egen borg helt nederst. Er skjermen for smal for banen, trekkes kameraet bakover til hele bredden er med.
// u = avstand langs banen fra motstanderens side (0) mot deg (D). Gir k (avstand) og u (punktet kameraet ser på).
const CAM = { y: 30, u: 27.5 };
function fitCamera() {
  const th = Math.atan2(CAM.y, CAM.u), hf = camera.fov * Math.PI / 360, ta = Math.tan(th - hf), tb = Math.tan(th + hf), topY = 5 + TOP, topU = -WZ - 1, botU = D + WZ + 1;
  let y = (topY + ta * (botU - topU)) / (1 - ta / tb), u = 0;
  for (let i = 0; i < 200; i++) {
    u = topU + (y - topY) / ta; const u1 = D + WZ, depth = (u - u1) * Math.cos(th) + y * Math.sin(th);
    if ((W / 2 + WALL + 0.9) <= depth * Math.tan(hf) * camera.aspect) break; y *= 1.01;
  }
  return { k: y / CAM.y, u: u - CAM.u * y / CAM.y };
}
// Zoom og flytting: ZOOM.to er målet, ZOOM.at er der kameraet er nå (glir mykt mot målet). z = 1 viser hele banen, x/z er hvor langt blikket er flyttet fra midten.
const ZOOM = { min: 0.7, max: 6, to: { z: 1, px: 0, pz: 0 }, at: { z: 1, px: 0, pz: 0 } };
function placeCamera() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; aimCamera(ZOOM.at);
}
function aimCamera(q) {
  // Kameraet står alltid bak din egen ende av slagmarken
  const s0 = SIDE() === 0, fit = fitCamera(), k = fit.k / q.z, look = new THREE.Vector3(W / 2, 0, s0 ? fit.u : D - fit.u), pos = new THREE.Vector3(0, CAM.y * k, (s0 ? 1 : -1) * CAM.u * k);
  look.x += q.px; look.z += q.pz; pos.add(look);
  camera.position.copy(pos); camera.lookAt(look); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
// Blikket holdes innenfor banen. Jo mindre zoom, jo nærmere midten, så hele banen alltid er tilbake når man zoomer ut.
function clampZoom() {
  const t = ZOOM.to, f = Math.max(0, 1 - 1 / t.z) * 1.15; t.z = Math.max(ZOOM.min, Math.min(ZOOM.max, t.z));
  t.px = Math.max(-W / 2 * f, Math.min(W / 2 * f, t.px)); t.pz = Math.max(-D / 2 * f, Math.min(D / 2 * f, t.pz));
  $('bZoom0').disabled = Math.abs(t.z - 1) < 0.01;
}
// Zoom mot et punkt på skjermen (musa eller midten mellom to fingre), så det punktet blir stående stille
function zoomBy(f, at) {
  const t = ZOOM.to, z = Math.max(ZOOM.min, Math.min(ZOOM.max, t.z * f)); if (z === t.z) return;
  aimCamera(t); const a = at && groundAt(at); t.z = z;
  if (a) { aimCamera(t); const b = groundAt(at); if (b) { t.px += a.x - b.x; t.pz += a.z - b.z; } }
  clampZoom(); aimCamera(ZOOM.at);
}
// Flytter kameraet så bakken følger fingeren eller musa fra ett punkt til et annet
function panBy(from, to) {
  aimCamera(ZOOM.to); const a = groundAt(from), b = groundAt(to);
  if (a && b) { ZOOM.to.px += a.x - b.x; ZOOM.to.pz += a.z - b.z; clampZoom(); }
  Object.assign(ZOOM.at, ZOOM.to); aimCamera(ZOOM.at);
}
function resetZoom(now) { Object.assign(ZOOM.to, { z: 1, px: 0, pz: 0 }); clampZoom(); if (now) Object.assign(ZOOM.at, ZOOM.to); }
function stepZoom(dt) {
  const t = ZOOM.to, a = ZOOM.at, f = 1 - Math.exp(-dt * 14); if (a.z === t.z && a.px === t.px && a.pz === t.pz) return;
  for (const k in a) { a[k] += (t[k] - a[k]) * f; if (Math.abs(t[k] - a[k]) < 0.002) a[k] = t[k]; }
  aimCamera(a);
}
const ro = new ResizeObserver(placeCamera); ro.observe(view);

// ---------- UI ----------
// Små ikoner på merkelappene: sverd = Physical, gnist = Spell, og en rustning for hver armor-type
const D_ = '#1a1410';
const ICONS = {
  Physical: c => `<path d="M19.5 3.5 21 3l-.5 1.5L9.8 15.2l-1-1z" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/><path d="M4.5 12.5 11.5 19.5" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><path d="M8 16 4.5 19.5" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><circle cx="3.8" cy="20.2" r="1.6" fill="${c}"/>`,
  Spell: c => `<path d="M11 2c.8 5 3 7.2 8 8-5 .8-7.2 3-8 8-.8-5-3-7.2-8-8 5-.8 7.2-3 8-8z" fill="${c}"/><path d="M19 14c.4 2.2 1.3 3.1 3.5 3.5-2.2.4-3.1 1.3-3.5 3.5-.4-2.2-1.3-3.1-3.5-3.5 2.2-.4 3.1-1.3 3.5-3.5z" fill="${c}"/>`,
  Light: c => `<path d="M8 3 4.5 5 2.5 10l3.3 1.2L7 9v12h10V9l1.2 2.2L21.5 10l-2-5L16 3c-1 2.2-7 2.2-8 0z" fill="${c}"/><path d="M12 7v13" stroke="${D_}" stroke-width="1.2" stroke-dasharray="1.6 1.6"/>`,
  Medium: c => `<path d="M5.5 4 9 3c1 2 5 2 6 0l3.5 1 1 5.5-2.5 2V20c-3.2 2-7.8 2-11 0v-8.5L4.5 9.5z" fill="${c}"/><path d="M12 6.5V20M7.5 11.5h9M7.5 15.5h9" stroke="${D_}" stroke-width="1.1"/>`,
  Heavy: c => `<path d="M4.5 10.5C4.5 5.5 7.8 2 12 2s7.5 3.5 7.5 8.5V21h-15z" fill="${c}"/><path d="M6.5 10.2h11v2.2h-11z" fill="${D_}"/><path d="M12 13.5V20" stroke="${D_}" stroke-width="1.4"/><circle cx="9" cy="16.5" r=".9" fill="${D_}"/><circle cx="15" cy="16.5" r=".9" fill="${D_}"/>`,
  Magic: c => `<path d="M12 2l8 3v6c0 5-3.6 9-8 11-4.4-2-8-6-8-11V5z" fill="${c}"/><path d="M12 6.5c.5 3 1.8 4.3 4.6 4.8-2.8.5-4.1 1.8-4.6 4.8-.5-3-1.8-4.3-4.6-4.8 2.8-.5 4.1-1.8 4.6-4.8z" fill="${D_}"/>`
};
const chipIcon = key => ICONS[key] ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[key](CSSC[key])}</svg>` : `<b style="background:${CSSC[key]}"></b>`;
const chip = (label, key) => `<span class="chip">${chipIcon(key)}${label}</span>`;
// Melee eller ranged: lite ikon uten tekst på kortene (tekst ved hover), med tekst i fiende-boksen
ICONS.Melee = c => `<path d="M4 3l3.5.5L18 14l-2 2L5.5 6.5z" fill="${c}"/><path d="M20 3l-3.5.5L6 14l2 2L18.5 6.5z" fill="${c}"/><path d="M3.5 17.5l3 3M17.5 20.5l3-3" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
ICONS.Ranged = c => `<circle cx="11" cy="13" r="8" fill="none" stroke="${c}" stroke-width="2"/><circle cx="11" cy="13" r="4" fill="none" stroke="${c}" stroke-width="2"/><circle cx="11" cy="13" r="1.4" fill="${c}"/><path d="M11 13 21 3M17 3h4v4" stroke="${c}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
CSSC.Melee = '#e8dcc0'; CSSC.Ranged = '#e8dcc0';
// rekkevidde med kjøpte oppgraderinger
// rekkefølgen på kortene i menyen, fire i hver rad (Aron 24.12). Bare visning, motoren bruker allUnits(). Units som ikke står her, kommer sist.
const MENU_ORDER = ['shieldbearer', 'crossbowman', 'wolfpack', 'priest', 'barkbear', 'mortar', 'greatsword', 'gargoyle', 'cinderknight', 'marksman', 'owl', 'flamepriest', 'dragon', 'catapult', 'ogre', 'pitfiend'];
const menuUnits = () => { const U = allUnits(); return MENU_ORDER.filter(id => U.includes(id)).concat(U.filter(id => !MENU_ORDER.includes(id))); };
const techNow = (a, id) => techStats(a, id, cardMods(a, id));   // hva kort og kjøpte oppgraderinger gjør med uniten
const rangeWith = id => { const T = techNow(ME(), id); return DATA.units[id].range * T.rangeMult + (T.reach || 0); };
// Heltene har ikke noe bilde ennå: et nøytralt ikon på mørk bunn brukes i panelene
// Helter med eget bilde (pic i data.js) bruker det, de andre får ikonet sitt på mørk bunn
const CUTS = Object.values(DATA.units).filter(d => d.art && d.art.endsWith('.jpg')).map(d => { const i = new Image(); i.src = d.art.replace('.jpg', '-cut.webp'); return i; });   // hentes med en gang, så kortene ikke står tomme et øyeblikk
HERO_IDS.forEach(id => { const d = DATA.heroes[id]; d.art = d.pic || 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 36 36"><path fill="#1d1f22" d="M-6-6h36v36h-36z"/><path d="${d.icon}" fill="none" stroke="#e9ebe5" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`).replace(/[()']/g, escape); });
const rangeKey = d => d.range >= 2 ? 'Ranged' : 'Melee';
const pct = v => Math.round(v * 100) + '%';
const TIPS = {
  Physical: () => 'Physical damage (reduced by armor)', Spell: () => 'Spell damage (ignores armor, reduced by Magic armor)',
  Magic: () => `Magic armor: ${pct(DATA.magicArmor)} less Spell damage`
};
const tipOf = k => TIPS[k] ? TIPS[k]() : `${k} armor: ${pct(1 - DATA.matrix.Physical[k])} less Physical damage`;
const iconChip = (k, tip = tipOf(k)) => `<span class="chip only" data-tip="${tip}" title="" role="img" aria-label="${tip}">${chipIcon(k)}</span>`;   // bare ikon, med tekst når man holder over
const rangeChip = (d, label) => `<span class="chip${label ? '' : ' only'}" title="${rangeKey(d)} (range ${d.range})">${chipIcon(rangeKey(d))}${label ? rangeKey(d) : ''}</span>`;
const unitChips = d => chip(d.dmgType, d.dmgType) + armorChips(d) + rangeChip(d);
const cardChips = d => iconChip(d.dmgType) + iconChip(d.armor) + (d.magicArmor ? iconChip('Magic') : '');
// på kortene står melee/ranged som et lite merke oppe til høyre
const rangeBadge = d => `<span class="rbadge" data-tip="${rangeKey(d)}: range ${d.range}" title="" role="img" aria-label="${rangeKey(d)}">${chipIcon(rangeKey(d))}</span>`;
// Liten tekstboks over ikonene. På mobil vises den når man trykker på ikonet, og forsvinner av seg selv.
const tipBox = document.createElement('div'); tipBox.id = 'tipbox'; tipBox.hidden = true; document.body.appendChild(tipBox); let tipT = 0;
document.addEventListener('pointerover', ev => {
  const o = ev.target.closest && ev.target.closest('[data-tip]'); clearTimeout(tipT); if (!o) { tipBox.hidden = true; return; }
  tipBox.textContent = o.dataset.tip; tipBox.hidden = false; const b = o.getBoundingClientRect(), w = tipBox.offsetWidth, h = tipBox.offsetHeight;
  tipBox.style.left = Math.max(6, Math.min(innerWidth - w - 6, b.left + b.width / 2 - w / 2)) + 'px'; tipBox.style.top = (b.top - h - 7 < 4 ? b.bottom + 7 : b.top - h - 7) + 'px';
  if (o.closest('.act,.tech') && b.right + w + 16 < innerWidth) { tipBox.style.left = b.right + 14 + 'px'; tipBox.style.top = Math.max(6, Math.min(innerHeight - h - 6, b.top)) + 'px'; }   // ved siden av panelet, så den ikke dekker de andre upgradene
  if (ev.pointerType === 'touch') tipT = setTimeout(() => { tipBox.hidden = true; }, 2200);
});
// armor-chip, pluss en Magic-chip for units med magic armor
const armorChips = (d, suffix = '') => chip(d.armor + suffix, d.armor) + (d.magicArmor ? chip('Magic' + suffix, 'Magic') : '');
function toast(t, warn) { const m = $('msg'); m.textContent = t; m.classList.toggle('warn', !!warn); m.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => m.classList.remove('show'), warn ? 3500 : 2200); }
const figs = id => squadSize(id) * (DATA.units[id].pack || 1);
const uname = id => DATA.units[id].name + (figs(id) > 1 ? ' ×' + figs(id) : '');

// Butikken: bare opplåste units nederst. Pluss-feltet åpner hele unit-menyen der du låser opp nye (maks 6).
function unitCard(id, me, key) {
  const d = DATA.units[id], open = me.unlocked.includes(id);
  const keyH = key ? `<span class="key">${key}</span>` : open ? '<span class="key">✓</span>' : '';
  const chipsH = `<span class="chips">${cardChips(d)}</span>${rangeBadge(d)}`;
  const costH = me.offer ? '' : `<span class="cs">${open ? (me.free.includes(id) ? 'Free' : me.priceOf(id) + ' gold') : me.unlocked.length >= A.maxUnlocked ? 'Max 6' : me.recruit ? 'Free' : 'Unlock ' + A.unlockCost}</span>`;
  // Kort med splash art: bildet fyller kortet, navnet står øverst på mørk toning, typer og pris nederst på en svart stripe
  if (d.art) return `<button class="card art c${squadCost(id)}${open ? '' : ' locked'}${G.sel === id ? ' on' : ''}" data-unit="${id}" title="${d.name}: ${d.role}" style="--art:url('${d.art.replace('.jpg', '-cut.webp')}')">
    ${keyH}<span class="top"><span class="nm">${uname(id)}</span><span class="rl">${d.role.replace(/ \(.*\)/, '')}</span></span><span class="bot">${chipsH}${costH}</span></button>`;
  return `<button class="card c${squadCost(id)}${open ? '' : ' locked'}${G.sel === id ? ' on' : ''}" data-unit="${id}" title="${d.name}: ${d.role}">
    ${keyH}<span class="nm">${uname(id)}</span><span class="rl">${d.role}</span>
    ${chipsH}${costH}</button>`;
}
function renderShop() {
  const me = ME();
  if (!me) return;
  const head = `<div class="unl"><b>${me.unlocked.length} / ${A.maxUnlocked}</b><span>units unlocked</span></div>`;
  const plus = me.unlocked.length < A.maxUnlocked ? `<button class="card plus" id="bPlus" title="Open the unit menu to unlock a new unit"><span class="pl">+</span><span class="rl">Unlock a unit<br>${me.recruit ? 'Free' : A.unlockCost + ' gold'}</span></button>` : '';
  $('shop').innerHTML = head + me.unlocked.map((id, i) => unitCard(id, me, i + 1)).join('') + plus + `<button class="card plus" id="bItems" title="Open the shop">${lineIcon(ITEM_ICON.shop)}<span class="rl">Shop<br>Effects and more</span></button>`;
  renderUnlock();
  updateShop();
}
// Kortene (runde 3, 6, 9 og 12): enkle strekikoner i samme stil som resten av menyen
const CARD_ICON = {
  titancontract: 'M8 9c-4 0-5-3-5-6 1 2 3 3 5 3M16 9c4 0 5-3 5-6-1 2-3 3-5 3M8 6h8v7c0 4-2 7-4 8-2-1-4-4-4-8zM10 11h.5M13.500 11h.5',
  traderoute: 'M2 7h12v9H2zM14 10h4l4 3v3h-8M6 18.5a2 2 0 1 0 .1 0M17.500 18.500a2 2 0 1 0 .1 0',
  recruiter: 'M9 11a4 4 0 1 0-.1 0M2 20c0-4 3-6 7-6s7 2 7 6M19 7v6M16 10h6',
  bulkorders: 'M3 3h8l10 10-8 8L3 11zM7.500 6.500a1 1 0 1 0 .1 0',
  mastersmith: 'M3 9h12c0 3 2 4 6 4-1 3-4 4-7 4v3H7v-3C5 16 3 13 3 9zM8 5h8',
  twinshot: 'M3 15 15 3M10 3h5v5M9 21 21 9M16 9h5v5',
  tailwind: 'M2 8h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M2 16h8a3 3 0 1 1-3 3',
  bigblast: 'M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3M12 14a2 2 0 1 0-.1 0',
  battlefury: 'M4 20 19 5V2h-3L4 14zM2 14l8 8M14 14l6 6',
  irondiscipline: 'M12 2l8 3v6c0 6-4 9-8 11-4-2-8-5-8-11V5z'
};
const lineIcon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ITEM_ICON = { shop: 'M4 8h16l-1.500 13h-13zM8 10V7a4 4 0 0 1 8 0v3', sellorder: 'M8 4L3 9l5 5M3 9h12a5.500 5.500 0 0 1 0 11H8',
  reposition: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3', training: 'M5 13l7-7 7 7M5 20l7-7 7 7', walls: 'M4 21V6h4v3h2.500V6h3v3H16V6h4v15zM4 13h16M9 13v8M15 13v8' };
const ITEM_USE = { sellorder: 'sell', reposition: 'move', training: 'train' };
// Shop-menyen: ting og effekter man kan kjøpe (Aron 24.12). Er noe ikke mulig å kjøpe, står grunnen nederst på kortet.
function itemState(me, id) {
  const it = itemOf(id), w = me.itemWait(id, G.round);
  if (me.held[id]) return { on: false, txt: `Bought. Select a squad to ${ITEM_USE[id]} it` };
  if (id === 'walls' && me.walls) return { on: false, txt: 'Bought for the next battle' };
  if (w) return { on: false, txt: 'Ready again in round ' + (G.round + w + 1) };
  if (me.supply < it.price) return { on: false, txt: `${it.price} gold · need ${Math.ceil(it.price - me.supply)} more` };
  return { on: G.phase === 'deploy' && !G.ready, txt: it.price + ' gold' };
}
const cardIcon = id => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CARD_ICON[id]}"/></svg>`;
function renderUnlock() {
  const me = ME(), box = $('unlock');
  if (!me || box.hidden) return;
  box.classList.toggle('heroes', !!me.heroOffer);
  if (me.heroOffer) {
    box.classList.remove('items', 'offer'); box.classList.add('pick');
    box.innerHTML = `<div class="uh"><h3>Choose your hero</h3></div><div class="bcs">${me.heroOffer.map(id => { const d = DATA.heroes[id]; return `<button class="card art bc" data-hero="${id}"><span class="top"><span class="nm">${d.name}</span><span class="rl">${d.role.split(': ')[0]}</span></span>${d.pic ? `<img class="hpic" src="${d.pic}" alt="">` : lineIcon(d.icon)}<span class="bot"><b>${d.skill}</b>${d.skillDesc}<small>${d.renown.desc}</small></span></button>`; }).join('')}</div>`;
    return;
  }
  if (me.talentOffer) {
    const h = heroOf(me), d = DATA.heroes[h.type]; box.classList.remove('items', 'offer'); box.classList.add('pick');
    box.innerHTML = `<div class="uh"><h3>Choose a talent</h3><button id="bCardHide">Hide</button></div><div class="bcs tal">${talentsOf(h.type).filter(t => me.talentOffer.includes(t.id)).map(t => `<button class="card art bc" data-talent="${t.id}"><span class="top"><span class="nm">${t.name}</span><span class="rl">Talent ${h.tal.length + 1} of 3</span></span><span class="bot">${talentDesc(t, G.round)}</span></button>`).join('')}</div>`;
    return;
  }
  box.classList.toggle('items', G.menu === 'shop' && !me.offer && !me.cardOffer); box.classList.toggle('offer', !!me.offer); box.classList.toggle('pick', !me.offer && !!me.cardOffer);
  if (!me.offer && me.cardOffer) {
    box.innerHTML = `<div class="uh"><h3>Choose a card</h3><button id="bCardHide">Hide cards</button></div><div class="bcs">${me.cardOffer.map(id => { const c = cardOf(id); return `<button class="card art bc" data-card="${id}"><span class="top"><span class="nm">${c.name}</span><span class="rl">${c.kind}</span></span>${cardIcon(id)}<span class="bot">${c.desc}</span></button>`; }).join('')}</div>`;
    return;
  }
  if (me.offer) {
    box.innerHTML = `<div class="uh"><h3>Choose your starting units</h3></div><div class="packs">${me.offer.map(pack => `<div class="pack">${pack.map(id => unitCard(id, me)).join('')}</div>`).join('<span class="or">or</span>')}</div>`;
    updateShop(); return;
  }
  if (G.menu === 'shop') {
    box.innerHTML = `<div class="uh"><h3>Shop</h3><button id="bClose" aria-label="Close">✕</button></div><div class="bcs">${ITEMS.map(it => `<button class="card art bc" data-item="${it.id}"><span class="top"><span class="nm">${it.name}</span><span class="rl">${it.cooldown ? it.cooldown + ' round cooldown' : it.castle ? 'Next battle' : 'No cooldown'}</span></span>${lineIcon(ITEM_ICON[it.id])}<span class="bot">${it.desc}<b class="pr"></b></span></button>`).join('')}</div>`;
    updateShop(); return;
  }
  box.innerHTML = `<div class="uh"><h3>All units</h3><span>${me.unlocked.length} / ${A.maxUnlocked} unlocked · ${me.recruit ? 'choose one for free' : `unlock costs ${A.unlockCost} gold`}</span><button id="bClose" aria-label="Close">✕</button></div>
    <div class="ug">${menuUnits().map(id => unitCard(id, me)).join('')}</div>`;
  updateShop();
}
function toggleUnlock(show, menu) { G.menu = menu || 'units'; $('unlock').hidden = !show; renderUnlock(); cardButton(); rotButton(); }
// Bonuskortene kan skjules så man ser banen. Da ligger det en knapp øverst som henter dem fram igjen (Aron 24.12).
const cardPending = () => { const me = ME(); return !!me && G.phase === 'deploy' && !G.ready && !me.heroOffer && !me.offer && (!!me.cardOffer || !!me.talentOffer); };
function cardButton() { $('bCardShow').hidden = !cardPending() || !$('unlock').hidden; if (cardPending()) $('bCardShow').textContent = ME().talentOffer ? 'Choose a talent' : 'Choose a card'; }
function updateShop() {
  const me = ME(); if (!me) return;
  document.querySelectorAll('.card[data-unit]').forEach(c => {
    const id = c.dataset.unit, open = me.unlocked.includes(id), inMenu = !!c.closest('#unlock');
    c.disabled = G.phase !== 'deploy' || G.ready || (inMenu ? !me.offer && (open || !me.canUnlock(id)) : me.priceOf(id) > me.supply);
    c.classList.toggle('on', !inMenu && G.sel === id);
  });
  document.querySelectorAll('[data-item]').forEach(c => { const s = itemState(me, c.dataset.item); c.disabled = !s.on; c.querySelector('.pr').textContent = s.txt; });
  const q = $('bItems'); if (q) q.disabled = G.phase !== 'deploy' || G.ready;
  const p = $('bPlus'); if (p) p.disabled = G.phase !== 'deploy' || G.ready || me.supply < me.unlockPrice();
}
const DEPLOY_WARN = 10;   // sekunder igjen av deploy når spilleren får varsel
// Klokka øverst i midten av banen (Aron 28.12). Under 10 sekunder blir den rød og større, og i deploy banker den for hvert sekund.
function renderClock() {
  const box = $('clock'), dep = G.phase === 'deploy' && !G.ready, bat = G.phase === 'battle', on = dep || bat;
  const s = on ? Math.max(0, Math.ceil(dep ? G.timer : G.battle.maxT - G.battle.t)) : 0, warn = on && s <= DEPLOY_WARN;
  box.hidden = !(on || G.phase === 'deploy' || G.phase === 'strike');
  $('hPhase').textContent = G.phase === 'deploy' ? (G.ready ? 'Waiting for the others' : 'Deploy') : G.phase === 'strike' ? 'Final strikes' : 'Battle' + (lateBoost() > 1 ? ' · ' + playSpeed() + '× speed' : '');
  const t = $('hTime'), txt = on ? String(s) : ''; if (t.textContent !== txt) { t.textContent = txt; if (warn && dep) { t.classList.remove('beat'); void t.offsetWidth; t.classList.add('beat'); } }
  t.hidden = !on; box.classList.toggle('warn', warn);
}
function renderHud() {
  const me = ME(), ai = OPP(), K = G.maxHp || A.startHp;
  if (!me) return;
  $('hRound').textContent = 'Round ' + (G.round + 1);
  renderClock();
  $('hSup').textContent = Math.floor(me.supply) + ' gold';
  $('hud').classList.toggle('duo', G.mode === '2v2'); $('hInc').textContent = 'Next round +' + me.income(G.round);
  $('hOppL').textContent = G.mode === '2v2' ? 'Enemy team' : G.online ? 'Friend' : 'AI';
  $('hMeL').textContent = G.mode === '2v2' ? 'Your team' : 'You';
  $('bStart').textContent = G.online ? (G.ready ? 'Waiting…' : 'Ready') : 'Start battle';
  const hp = a => G.strike ? Math.max(a.last ? 0 : 1, G.strike.hp[a.side]) : a.hp;   // under avslutningen faller HP-en slag for slag
  $('hMe').style.width = Math.max(0, hp(me) / K * 100) + '%'; $('hMeN').textContent = Math.max(0, hp(me));
  $('hAi').style.width = Math.max(0, hp(ai) / K * 100) + '%'; $('hAiN').textContent = Math.max(0, hp(ai)); [[me, 'hMeN'], [ai, 'hAiN']].forEach(([a, k]) => { const c = $(k).parentElement.classList; c.toggle('lastc', !!a.last && G.phase !== 'end'); });
  $('bStart').disabled = G.phase !== 'deploy' || G.ready;
  const hide = G.phase !== 'deploy';
  if ($('shop').hidden !== hide) $('shop').hidden = hide;
  if (hide && !$('unlock').hidden) $('unlock').hidden = true;
  cardButton();
}
// Skadeboksen helt til høyre (som i TFT): hvor mye skade hver unit-type gjorde forrige runde. Under kampen teller den fortløpende.
const short = v => v >= 10000 ? Math.round(v / 1000) + 'k' : v >= 1000 ? (v / 1000).toFixed(1) + 'k' : String(Math.round(v));
function renderDmg() {
  const box = $('dmg'), sums = [true, false].map(own => {
    const by = {}; G.armies.forEach(a => { if ((a.side === SIDE()) === own) a.placed.forEach(p => { if (!fightTime() && p.round === G.round) return; const o = by[p.type] || (by[p.type] = { id: p.type, n: 0, d: 0 }); o.n++; o.d += p.waveDmg || 0; }); });   // nye fiende-squads er hemmelige til kampen starter
    return Object.values(by).sort((a, b) => b.d - a.d);
  }), max = Math.max(1, ...sums.flat().map(o => o.d));
  box.hidden = !(fightTime() || (G.phase === 'deploy' && sums.flat().some(o => o.d > 0))); if (box.hidden) return;
  // kortene hvert lag har. Det fienden valgte denne runden, er hemmelig til kampen starter
  const cards = own => { const L = G.armies.filter(a => (a.side === SIDE()) === own).flatMap(a => a.cards.filter(id => own || fightTime() || !a.newCard || a.newCard.id !== id || a.newCard.round !== G.round));
    return L.length ? `<div class="cds">${L.map(id => `<i data-tip="${cardOf(id).name}: ${cardOf(id).desc}">${cardIcon(id)}</i>`).join('')}</div>` : ''; };
  const rows = (L, cls) => L.map(o => { const d = DATA.units[o.id]; return `<div class="dr ${cls}${d.hero ? ' hero-dr' : ''}" data-tip="${d.name}${o.n > 1 ? ' · ' + o.n + ' squads' : ''}: ${Math.round(o.d).toLocaleString('en-US')} damage"><i style="background-image:url(${d.art})"></i><span><b>${short(o.d)}</b><u><s style="width:${(o.d / max * 100).toFixed(1)}%"></s></u></span></div>`; }).join('');
  box.innerHTML = `<h3>Damage</h3><small>${fightTime() ? 'This round' : 'Last round'}</small><h4>${G.mode === '2v2' ? 'Your team' : 'You'}</h4>${rows(sums[0], 'me')}${cards(true)}<h4>${G.mode === '2v2' ? 'Enemies' : 'Enemy'}</h4>${rows(sums[1], 'foe')}${cards(false)}`;
}
// Boksen øverst til venstre i 2 mot 2: hva lagkameraten planlegger. Tallet er nye squads denne runden, gullramme er uniten hen har valgt nå.
const nameOf = i => { const p = G.online && G.roster[i] && netPeer(G.roster[i]); return p && p.presence ? cleanName(p.presence.name) : ''; };
function renderMate() {
  const box = $('mate'), i = MATE(), a = G.armies[i]; box.hidden = !a || G.phase !== 'deploy'; if (box.hidden) return;
  const human = G.online && G.human.includes(i), m = human ? (G.mate && G.mate.round === G.round ? G.mate : { ready: false, sel: null, gold: null }) : { ready: true, sel: null, gold: null };
  const fresh = {}; a.placed.forEach(p => { if (p.round === G.round) fresh[p.type] = (fresh[p.type] || 0) + 1; });
  const units = a.unlocked.map(id => { const d = DATA.units[id], n = fresh[id] || 0; return `<i class="${n ? 'new' : ''}${m.sel === id ? ' pick' : ''}" style="background-image:url(${d.art})" data-tip="${d.name}${n ? ': ' + n + ' new squad' + (n > 1 ? 's' : '') + ' this round' : ''}${m.sel === id ? ' (choosing where to place it)' : ''}">${n ? `<b>+${n}</b>` : ''}</i>`; }).join('');
  box.innerHTML = `<h3>${human ? nameOf(i) || 'Teammate' : 'AI teammate'}</h3><small class="${m.ready ? 'ok' : ''}">${m.ready ? 'Ready' : 'Planning' + (m.gold === null ? '' : ' · ' + m.gold + ' gold')}</small><div>${units || '<small>Choosing starting units</small>'}</div>`;
}
// Boksen med «Deploy your army» og «Battle!» er skjult (Aron 23.12). Sett SHOW_INFO til true for å få den tilbake.
const SHOW_INFO = false;
document.body.classList.toggle('withinfo', SHOW_INFO);
function renderInfo() {
  renderDmg(); renderMate(); if (!SHOW_INFO) return;
  const me = ME(), ai = OPP();
  if (!me) return;
  const count = (side, filt) => G.battle ? G.battle.entities.filter(e => e.side === side && e.alive && (!filt || filt(e))).length : 0;
  const foes = G.armies.filter(a => a.side !== SIDE()), fp = [].concat(...foes.map(a => a.placed));
  const fresh = fp.filter(p => p.round === G.round).length;
  const seen = [...new Set(fp.filter(p => p.round < G.round).map(p => p.type))];
  let h = `<div class="lbl">Enemy units seen: ${seen.length ? seen.map(id => DATA.units[id].name).join(', ') : 'none yet'}</div>`;
  if (G.phase === 'deploy') {
    h += `<h2>Deploy your army</h2><p>Both sides deploy at the same time. ${G.ready ? 'You are ready. Waiting for the other players to finish deploying.' : G.online ? 'The other players are deploying too. You see enemy squads placed this round when the battle starts.' : `The enemy is placing <b>${fresh}</b> new squad${fresh === 1 ? '' : 's'} you cannot see yet.`}</p>`;
    const arm = { Heavy: 0, Medium: 0, Light: 0 };
    fp.filter(p => p.round < G.round).forEach(p => arm[DATA.units[p.type].armor] += squadCost(p.type) * p.level);
    const tot = arm.Heavy + arm.Medium + arm.Light;
    if (tot) {
      const bd = bestDmgVs(fp.filter(p => p.round < G.round));
      let mag = 0; fp.filter(p => p.round < G.round && DATA.units[p.type].magicArmor).forEach(p => mag += squadCost(p.type) * p.level);
      h += `<p>Visible enemy army: ${Object.keys(arm).filter(k => arm[k]).map(k => chip(k + ' ' + Math.round(arm[k] / tot * 100) + '%', k)).join(' ')}${mag ? ' ' + chip('Magic ' + Math.round(mag / tot * 100) + '%', 'Magic') : ''}</p><p class="ctr">Physical hits them for ${Math.round(bd.Physical * 100)}%, Spell for ${Math.round(bd.Spell * 100)}%: ${bd.type} works best.</p>`;
    } else h += `<p class="ctr">Round 1: the enemy army is still unknown.</p>`;
  } else if (G.phase === 'battle') {
    h += `<h2>Battle!</h2><p>Your team alive: <b>${count(SIDE())}</b> · Enemy alive: <b>${count(1 - SIDE())}</b></p>`;
  }
  if (G.last) h += `<p class="lst">Last round: ${G.last}</p>`;
  h += `<details><summary>How damage works</summary><p>Each enemy figure still standing after a battle damages your Commander (expensive units hit harder). The side that wins the battle deals extra damage equal to the round number.</p></details>`;
  $('info').innerHTML = h;
}
// Handlingene i panelet: hva du får, hvem det gjelder og hva det koster. Er knappen grå, står grunnen på selve knappen.
const techTip = t => t.short ? ` data-tip="${t.desc.replace(/"/g, '&quot;')}"` : '';   // kort tekst på knappen, hele forklaringen når musa holdes over (Aron 26.12) og på Units-siden
const act = (attr, on, title, sub, cost) => `<button class="act${on ? ' can' : ''}" ${attr} ${on ? '' : 'disabled'}><span><b>${title}</b><small>${sub}</small></span>${cost ? `<em>${cost}</em>` : ''}</button>`;
// Hva helten har vokst til: renown er det den har samlet ved å gjøre det bra
const heroGrown = p => { const R = DATA.heroes[p.type].renown, v = Math.min(R.cap, (p.rn || 0) / 10); return { v, cap: R.cap, w: v / R.cap * 100 }; };
function heroText(p, round) {
  const d = DATA.heroes[p.type], own = talentsOf(p.type).filter(t => (p.tal || []).includes(t.id)), g = heroGrown(p);
  return `<div class="tech own"><b>${d.skill}</b><small>${d.skillDesc}</small></div>${own.map(t => `<div class="tech own"><b>${t.name}</b><small>${talentDesc(t, round)}</small></div>`).join('')}
    <div class="xp"><i style="width:${g.w}%"></i><span>Renown +${+g.v.toFixed(1)}% of ${g.cap}%</span></div><div class="st pf">${d.renown.desc}</div>`;
}
function renderHero(box, p, d, stats) {
  const me = ME(), H = heroParams(p, G.round), k = 1 + heroGrow(p.type) * G.round, moving = G.moving === p.id;
  box.classList.toggle('moving', moving && G.phase === 'deploy'); box.classList.remove('pick');
  const move = G.phase === 'deploy' && !G.ready ? `<div class="acts">${act('id="bMove"', true, moving ? 'Choose a new place' : 'Move hero', moving ? 'Tap the field, or tap here to cancel' : 'Free every round')}</div>` : '';
  if (moving && move) { box.innerHTML = move; return; }
  const pow = p.type === 'warmonger' ? 1 + H.power : 1, dp = pow * (p.type === 'assassin' ? 1 + H.power : 1);
  box.innerHTML = `${SEL_X}${d.pic ? `<img class="hpic" src="${d.pic}" alt="">` : ''}<h3>${d.name}</h3><div class="st">Your hero · ${d.role.split(': ')[1]}</div>${move}${heroText(p, G.round)}<div class="chips">${unitChips(d)}</div>${stats}
    <div class="st pf">HP ${Math.round(d.hp * k * (1 + H.hp) * pow)} · damage ${Math.round(d.dmg * k * (1 + H.dmg) * dp)} · range ${d.range}. Heroes gain ${Math.round(heroGrow(p.type) * 100)}% HP and damage every round.</div>`;
  if (G.phase !== 'deploy') { rangeRing.visible = false; return; }
  const c = squadCenter(SIDE(), p, me.slot); rangeRing.visible = true; sizeRings(p.type, d.range); rangeRing.position.set(c.x, 0.05, c.z);
}
const SEL_X = '<button class="px" data-close aria-label="Close">✕</button>';   // bare synlig på mobil
function closeSel() { G.selPid = null; G.foe = null; G.moving = null; refresh(); }
function renderSel() {
  const box = $('sel'), me = ME();
  const p = me && me.placed.find(q => q.id === G.selPid);
  if (!p || (G.phase !== 'deploy' && G.phase !== 'battle')) { box.style.display = 'none'; rangeRing.visible = !!(G.sel && hover.visible); return; }
  const d = DATA.units[p.type], s = rankStats(p.type, p.level, p.growth), up = squadUpCost(p.type, p.level), ready = rankReady(p), n = squadSize(p.type) * (d.pack || 1);
  const fmt = v => Math.round(v || 0).toLocaleString('en-US'), wl = G.phase === 'battle' ? 'this battle' : 'last battle';
  const grow = d.grow ? ` · Growth +${Math.round(d.grow * (p.growth || 0) * 100)}%` : '';
  const stats = `<div class="kills"><div><span>Damage dealt</span><b>${fmt(p.dmgDone)}</b><small>${fmt(p.waveDmg)} ${wl}</small></div>
    <div><span>Kills</span><b>${fmt(p.kills)}</b><small>${fmt(p.waveKills)} ${wl}</small></div></div>`;
  box.style.display = 'block';
  if (p.hero) { renderHero(box, p, d, stats); return; }
  const head = `${SEL_X}<h3>${d.name}${n > 1 ? ' ×' + n : ''}</h3><div class="st">${rankImg(p.level)}Level ${p.level}${up === null ? ' (max)' : ''}${grow} · ${d.role}</div>
    ${up === null ? '' : `<div class="xp"><i style="width:${Math.min(100, (p.xp || 0) / xpNeed(p) * 100)}%"></i><span>XP ${fmt(p.xp)} / ${fmt(xpNeed(p))}${ready ? ' · ready to level up!' : ''}</span></div>`}`;
  const T = techNow(me, p.type), M = cardMods(me, p.type), rng = +rangeWith(p.type).toFixed(2);
  if (G.phase === 'battle') { box.classList.remove('moving'); box.innerHTML = head + stats; rangeRing.visible = false; return; }
  const fresh = p.round === G.round, few = c => `Need ${c - me.supply} more gold`;
  // Handlingene står øverst: hva du får, hvem det gjelder og hva det koster. Er knappen grå, står grunnen på selve knappen.
  const techs = techsOf(p.type).map(t => {
    const own = me.hasTech(p.type, t.id), cost = me.techCost(p.type, t.id), can = me.canBuyTech(p.type, t.id);
    return own ? `<div class="tech own"${techTip(t)}><b>${t.name}</b><small>${t.short || t.desc}</small></div>` : act(`data-tech="${t.id}" data-ttype="${p.type}"${techTip(t)}`, can, t.name, (t.short || t.desc) + (can ? '' : `<u>${few(cost)}</u>`), cost); }).join('');
  const wait = !ready ? `Needs a full XP bar (${Math.floor((p.xp || 0) / xpNeed(p) * 100)}%)` : me.supply < up ? few(up) : '', can = ready && me.supply >= up;
  const rank = up === null ? '' : act('id="bUp"', can, 'Level up', wait || '+100% HP and damage', up);
  const moving = G.moving === p.id, again = p.moved === G.round;
  const can2 = me.canMove(p, G.round), free = again || fresh ? 'Free this round' : 'Uses your Reposition';
  const row = can2 || fresh ? `<div class="row">${can2 ? `<button id="bMove" title="${free}">Move</button>${n > 1 ? `<button id="bTurn" title="Turn the squad 90 degrees (R). ${free}">Rotate</button>` : ''}` : ''}${fresh ? '<button id="bSell">Refund</button>' : ''}</div>` : '';
  box.classList.toggle('moving', moving); box.classList.remove('pick');
  const train = me.canTrain(p) ? act('id="bTrain"', true, 'Train squad', 'Fills the XP bar') : '';
  if (moving) { box.innerHTML = `<div class="acts">${act('id="bMove"', true, 'Choose a new place', 'Tap the field, or tap here to cancel')}${n > 1 ? act('id="bTurn"', true, 'Rotate squad', 'Turns it 90 degrees (R)') : ''}</div>`; return; }   // bare avbryt-knappen, så panelet ikke dekker banen på mobil
  const sell = me.held.sellorder && !fresh ? act('id="bSellFull"', true, 'Sell squad', p.paid ? 'Full price and level ups back' : 'Full price back', '+' + me.sellValue(p)) : '';
  box.innerHTML = head + (rank || sell || train ? `<div class="acts">${rank}${train}${sell}</div>` : '') + row + `<div class="chips">${unitChips(T.magic ? Object.assign({}, d, { magicArmor: true }) : d)}</div>
    <div class="st pf">Damage dealt ${fmt(p.dmgDone)} (${fmt(p.waveDmg)} ${wl}) · kills ${fmt(p.kills)}</div><div class="st pf">Per figure: HP ${Math.round(s.hp / (d.pack || 1) * M.hp)} · damage ${Math.round(s.dmg / (d.pack || 1) * T.dmgMult)}${d.maxHpDmg ? ` + ${+(d.maxHpDmg * 100).toFixed(1)}% of the target\'s max HP` : ''}${d.burst ? ' × ' + d.burst + ' shots' : ''} · range ${rng}</div>` +
    `<div class="acts up"><h4>Upgrades for all your ${d.name}</h4>${techs}</div>`;   // Upgrade nederst (Aron 23.12)
  const c = squadCenter(SIDE(), p, ME().slot);
  rangeRing.visible = true; sizeRings(p.type, rng); rangeRing.position.set(c.x, 0.05, c.z);
}
// Tooltip i topplinjen: hvilke damage-typer er gode mot hvilke armor-typer (fra DATA.matrix)
function renderDmgTip() {
  const arm = ['Heavy', 'Medium', 'Light'], cell = v => `<td class="${v >= 1 ? 'hi' : v <= 0.6 ? 'lo' : 'mid'}">${Math.round(v * 100)}%</td>`;
  let h = '<table><tr><th></th>' + arm.map(a => `<th>${chip(a, a)}</th>`).join('') + `<th>${chip('Magic', 'Magic')}</th></tr>`;
  h += `<tr><th style="text-align:left">${chip('Physical', 'Physical')}</th>` + arm.map(a => cell(DATA.matrix.Physical[a])).join('') + `<td class="mid">—</td></tr>`;
  h += `<tr><th style="text-align:left">${chip('Spell', 'Spell')}</th>` + arm.map(a => DATA.matrix.Spell[a] === 1 ? '<td class="mid">—</td>' : cell(DATA.matrix.Spell[a])).join('') + cell(1 - DATA.magicArmor) + '</tr>';
  h += `</table><p>Damage dealt. Heavy, Medium and Light armor only reduce Physical damage (−${Math.round((1 - DATA.matrix.Physical.Heavy) * 100)}% / −${Math.round((1 - DATA.matrix.Physical.Medium) * 100)}% / −${Math.round((1 - DATA.matrix.Physical.Light) * 100)}%). Spell damage hits everything fully, except units with Magic armor (−${Math.round(DATA.magicArmor * 100)}%).</p>`;
  $('dmgTip').innerHTML = h;
}
// Klikk på en fiende: vis bare navn, damage-type og armor-type
function renderFoe() {
  const box = $('foe'), e = G.foe;
  if (!e || (G.phase !== 'deploy' && G.phase !== 'battle')) { box.style.display = 'none'; return; }
  const d = e.def;
  box.innerHTML = `${SEL_X}<div class="who">Enemy</div><h3>${d.name}</h3><span class="chips">${chip(d.dmgType + ' damage', d.dmgType)}${armorChips(e.magic ? Object.assign({}, d, { magicArmor: true }) : d, ' armor')}${rangeChip(d, true)}</span>`;
  const p = e.place, oa = G.armies[e.owner];
  if (p && p.hero) box.innerHTML += heroText(p, G.phase === 'battle' ? G.round : Math.max(0, G.round - 1));
  else if (p && oa) { const L = techsOf(e.type).filter(t => (oa.seenTechs || []).includes(e.type + ':' + t.id)); if (L.length) box.innerHTML += L.map(t => `<div class="tech own"${techTip(t)}><b>${t.name}</b><small>${t.short || t.desc}</small></div>`).join(''); }
  box.style.display = 'block';
}
function pickFoe(ev) {
  const h = groundAt(ev); if (!h || !G.battle) return null;
  let best = null, bd = 1.2;
  G.battle.entities.forEach(e => {
    if (mine(e) || !(e.alive) || (G.phase === 'deploy' && e.fresh === G.round)) return;   // nye fiende-squads er skjult i deploy
    const r = Math.max(bd, (e.radius || 0.4) + 0.4), dd = Math.hypot(e.x - h.x, e.z - h.z); if (dd < r && dd < (best ? best.d : 99)) best = { e, d: dd };
  });
  return best ? best.e : null;
}
function refresh() { rotButton(); levelButton(); renderHud(); renderFoe(); updateShop(); renderSel(); renderInfo(); }

// ---------- Spillflyt ----------
// Map: spilleren velger mot AI, verten velger i lobbyen, og i køen er det tilfeldig. Samme seed gir samme map hos alle.
const MAP_PICK = ['random', ...MAPS.map(m => m.id)], mapPick = () => { const v = store.get('arenaMap'); return MAP_PICK.includes(v) ? v : 'random'; };
const setMap = (pick, seed) => { A.map = mapOf(pick) ? pick : pickMap(seed); };
const mapName = id => id === 'random' ? 'Random map' : mapOf(id).name;
function renderMaps() {
  const lobby = !$('lobby').hidden, host = NET.role === 'host', now = lobby ? (MAP_PICK.includes(NET.map) ? NET.map : 'random') : mapPick();
  document.querySelectorAll('.maps').forEach(box => {
    const inLob = box.id === 'lMap', html = MAP_PICK.map(id => `<button data-map="${id}">${mapName(id)}</button>`).join(''); if (box.childElementCount !== MAP_PICK.length) box.innerHTML = html;
    box.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.map === now); b.disabled = inLob && (!host || !NET.room); });
  });
}
function newSeed() { return Math.floor(Math.random() * 900000) + 100000; }
// Setter opp hærene. 1 mot 1: [deg, motstander]. 2 mot 2: [lag 0 venstre, lag 1 venstre, lag 0 høyre, lag 1 høyre].
function setupArmies(mode, starts) {
  const n = mode === '2v2' ? 2 : 1;
  setPlayersPerSide(n); setMap(G.mapPick, G.seed); buildWorld(); tuftCount(); holdQuality(10000);
  const layout = n === 1 ? [[0, 0], [1, 0]] : [[0, 0], [1, 0], [0, 1], [1, 1]];
  G.armies = layout.map(([side, slot]) => new Army(side, null, slot));
  G.armies.forEach((a, i) => { const packs = startPacks(G.seed); if (starts[i] != null) a.giveStart(packs[starts[i]]); else { a.offer = packs; a.heroOffer = HERO_IDS.slice(); } });   // AI-ene har alt valgt, spillere får valget
  G.maxHp = n === 2 ? A.startHp2v2 : A.startHp;
  G.armies.forEach(a => a.hp = G.maxHp);
  G.wins = [0, 0]; G.mate = null; NET.sent = NET.seen = '';
  // AI-ene får en tilfeldig helt. Den trekkes fra matchens seed, så alle maskiner gir samme svar.
  G.armies.forEach((a, i) => { if (starts[i] != null) a.giveHero(HERO_IDS[Math.floor(makeRng((G.seed + 9001 + i * 137) >>> 0)() * HERO_IDS.length)], 0); });
  G.battle = new Battle(G.armies);
  for (const [k, m] of meshes) scene.remove(m);
  meshes.clear();
}
function startMatch(seed, mode) {
  G.online = false; G.mapPick = mapPick(); G.me = 0; G.mode = mode || '1v1'; G.human = [0]; G.left = false; netLeave();
  G.seed = seed; G.round = 0; G.last = null; G.foe = null; G.rng = makeRng(seed);
  const starts = [null];   // du velger selv; AI-ene velger tilfeldig mellom de samme to parene (0 eller 1)
  for (let i = 1; i < (G.mode === '2v2' ? 4 : 2); i++) starts.push(Math.floor(G.rng() * 2));
  setupArmies(G.mode, starts);
  $('start').hidden = true; $('end').hidden = true;
  speedButtons(); $('bRestart').hidden = G.online;   // online kan ikke én spiller starte på nytt alene, bare gå ut
  resetZoom(true); placeCamera(); colorForts(); renderShop(); enterDeploy();
  toast(mapOf(A.map).name + '. Choose your hero.' + (G.mode === '2v2' ? ' Your AI teammate builds on the right.' : ''));
  toggleUnlock(true);
}
// Avbryter kampen og går tilbake til startmenyen. Online forlates rommet, så de andre får beskjed om at en spiller har gått.
// Går ut midt i en online-kamp: det er et tap, og de andre får beskjed med en gang
function quitOnline() {
  if (!G.online || G.phase === 'end' || !NET.room) return false;
  endElo(0); statEnd(1 - SIDE()); NET.room.presence({ quit: G.seed }); return true;
}
window.addEventListener('pagehide', quitOnline);
function toMenu() { netLeave(quitOnline() ? 700 : 0); clearMatch(); }
// Tilbake til samme lobby etter en online-kamp. Alle må trykke Ready på nytt.
function toLobby() {
  if (!NET.room) { toMenu(); netStatus('The lobby is closed.'); return; }
  clearMatch(); $('start').hidden = true; $('lobby').hidden = false; NET.view = ''; NET.lready = true; NET.hadHost = true;   // Play again: du er klar med en gang
  NET.room.presence(Object.assign({ at: 'lobby', lready: true, ready: false, round: -1, army: null, plan: null }, NET.role === 'host' ? { go: false } : {}));
  netCheck();
}
function clearMatch() {
  G.online = false; G.left = false; G.ready = false;
  clearStrike(); toggleUnlock(false);
  G.phase = 'start'; G.think = null; G.sel = null; G.selPid = null; hover.visible = false; rangeRing.visible = false;
  G.armies.forEach(a => { a.placed = []; }); G.last = null;
  if (G.battle) { G.battle.reset(); G.battle.active = false; G.battle.events = []; }
  $('end').hidden = true; $('start').hidden = false; netStatus(''); $('seed').value = newSeed();
  refresh();
}
// AI-en tenker litt i hvert bilde mens du plasserer units. Squadene den kjøper er uansett skjult til kampen starter.
function stepThink(ms) {
  const T = G.think; if (!T) return; const end = performance.now() + ms;
  while (T.length && performance.now() < end) if (T[0].next().done) T.shift();
  if (T.length) return;
  G.think = null; if (G.phase === 'deploy' && G.battle) { G.battle.reset(); G.battle.events = []; }
  if (G.hurry) { G.hurry = false; beginBattle(); }
}
function enterDeploy() {
  holdQuality(3000);
  G.phase = 'deploy'; G.timer = A.deployTime; G.sel = null; G.ready = false;
  if (cardRound(G.round)) G.armies.forEach(a => { const L = drawCards(a, G.seed, G.round); a.cardOffer = L.length ? L : null; });   // samme seed på alle maskiner
  G.armies.forEach(a => a.offerTalent(G.round));   // runde 2, 5 og 8
  // AI-spillere bygger (online regner alle maskiner ut det samme fordi tilfeldighetene har samme seed)
  // AI-en får se hærene slik de er nå, ikke det spillerne kjøper mens den tenker. Da blir svaret også likt på alle maskiner.
  const now = G.armies.map(cloneArmy), ais = G.armies.map((a, i) => i).filter(i => !G.human.includes(i)), jobs = ais.map(i => { const a = G.armies[i], S = a.side;
    return aiThink(a, now.filter(o => o.side !== S), G.round, G.rng, G.armies.map((o, k) => k === i || o.side !== S ? null : G.human.includes(k) ? now[k] : o).filter(Boolean), A.aiLimit / Math.sqrt(ais.length)); });   // flere AI-spillere deler på tenketiden
  G.think = jobs.length ? jobs : null; G.hurry = false; stepThink(4);
  clearStrike(); G.battle.reset(); G.battle.events = [];
  renderShop(); if (ME().cardOffer || ME().talentOffer) toggleUnlock(true); refresh();
}
function startBattle() {
  if (G.phase !== 'deploy') return;
  // Ikke valgt eller plassert den gratis squaden? Da gjøres det automatisk, så ingen starter uten den.
  const me = ME(); if (!G.ready) { if (me.heroOffer) me.giveHero(me.heroOffer[Math.floor(Math.random() * me.heroOffer.length)], G.round); if (me.talentOffer) { me.giveTalent(me.talentOffer[0]); toggleUnlock(false); } if (me.offer) me.giveStart(me.offer[0]); if (me.cardOffer) { me.giveCard(me.cardOffer[0], G.round); toggleUnlock(false); } if (me.free.length) { aiPlaceFree(me, G.round); G.battle.reset(); renderShop(); } if ($('unlock').classList.contains('heroes') || $('unlock').classList.contains('offer')) toggleUnlock(false); }
  if (G.online && !G.ready) { G.ready = true; G.sel = null; hover.visible = false; netSendReady(); refresh(); return; }
  if (G.online) return;   // venter på vennen (netCheck starter kampen)
  beginBattle();
}
function beginBattle() {
  if (G.think) { if (!G.hurry) { G.hurry = true; toast('The AI is placing its last units...'); } return; }   // stepThink starter kampen når AI-en er ferdig
  warmFel(); holdQuality(3000);
  G.phase = 'battle'; G.sel = null; hover.visible = false; rangeRing.visible = false;
  G.armies.forEach(a => { a.seenTechs = a.techs.slice(); });   // oppgraderinger motstanderen har brukt i kamp, vises når du trykker på uniten
  G.battle.start(G.round); SND.play('start');
  const strong = [true, false].filter(own => G.armies.some(a => a.walls && (a.side === SIDE()) === own));   // begge lag får vite om forsterkede borger når kampen starter
  toast('Round ' + (G.round + 1) + ': battle!' + (strong.length === 2 ? ' Both castles are reinforced' : strong.length ? (strong[0] ? ' Your' : ' The enemy') + ' castle is reinforced' : ''));
  refresh();
}
// ---------- Avslutning: units som står igjen angriper motstanderens HP ----------
// Skaden er nøyaktig den samme som battle.result() regner ut. Her vises den bare slag for slag: hver squad angriper på tur,
// en lysende kule flyr fra hver figur til HP-baren, og tallet ved siden av bildet viser hva akkurat den squaden tok.
const ORB = { Physical: '#ffd890', Spell: '#b79cff' };
function startStrike() {
  const b = G.battle, res = b.result(G.round), by = new Map();
  for (const e of b.entities) {
    e.target = null; e.moving = false; e.leap = null; e.atk = 0; e.hitT = 0; e.stealthT = 0;
    const v = e.alive ? figureValue(e) : 0; if (!v) continue;
    if (!by.has(e.pid)) by.set(e.pid, { es: [], side: e.side, id: e.type, x: 0 });
    const q = by.get(e.pid); q.es.push({ e, dmg: Math.max(1, Math.ceil(v / 40)) }); q.x += e.x;
  }
  const L = [...by.values()].sort((p, q) => p.side - q.side || p.x / p.es.length - q.x / q.es.length);
  if (!L.length) { endBattle(); return; }
  const gap = Math.max(0.16, Math.min(0.7, 6 / L.length));
  L.forEach((q, i) => { q.t = 0.55 + i * gap; });
  if (res.winner >= 0) L.push({ bonus: G.round + 1, side: res.winner, es: [], t: 0.55 + L.length * gap + 0.35 });   // den som vinner slaget, tar i tillegg litt mer jo senere runden er
  G.phase = 'strike'; G.strike = { t: 0, L, hp: {}, orbs: [], sum: [0, 0], box: [null, null], end: L[L.length - 1].t + 1.9 };
  G.armies.forEach(a => { G.strike.hp[a.side] = a.hp; });
  toast(res.winner < 0 ? 'Time is up: the remaining units strike' : res.winner === SIDE() ? 'Battle won! Your units strike the enemy' : 'Battle lost! The enemy units strike you');
  if (res.winner >= 0) SND.play(res.winner === SIDE() ? 'won' : 'lost');
  G.selPid = null; refresh();
}
function stepStrike(dt) {
  const S = G.strike, HIT = 0.42; S.t += dt;
  for (const e of G.battle.entities) { if (!e.alive) e.deadT = (e.deadT || 0) + dt; else { e.atk -= dt; if (e.target) e.cdT -= dt; } }
  for (const q of S.L) {
    if (S.t < q.t) break;
    if (!q.on) {
      q.on = true; q.n = 0;
      if (q.bonus) { strikeHit(q, q.bonus); continue; }
      const z = q.side === 0 ? G.battle.castles[1].z : G.battle.castles[0].z;
      q.es.forEach((o, i) => { o.at = q.t + HIT + Math.min(0.09, 0.4 / q.es.length) * i; o.e.face = Math.atan2(W / 2 - o.e.x, z - o.e.z); o.e.target = { alive: true, castle: true, flying: false, x: W / 2, z }; o.e.cdT = o.at - q.t; });
    }
    for (const o of q.es) if (!o.done && S.t >= o.at) { o.done = true; o.e.atk = 0.25; o.e.swings = (o.e.swings || 0) + 1; o.e.cdT = o.e.cd; o.e.target = null; launchOrb(q, o); }
  }
  for (const o of S.orbs) {
    o.t += dt; const p = Math.min(1, o.t / 0.45), f = p * p * (3 - 2 * p), r = barRect(1 - o.q.side), x1 = r.left + r.width / 2, y1 = r.top + r.height / 2;
    o.el.style.transform = `translate(${o.x + (x1 - o.x) * f}px,${o.y + (y1 - o.y) * f}px) translate(-50%,-50%) scale(${1.15 - 0.45 * p})`;
    if (p >= 1) { o.el.remove(); o.dead = true; strikeHit(o.q, o.dmg); }
  }
  S.orbs = S.orbs.filter(o => !o.dead);
  if (S.t >= S.end && !S.orbs.length) endBattle();
}
const barEl = side => (side === SIDE() ? $('hMe') : $('hAi')).parentElement, barRect = side => barEl(side).getBoundingClientRect();
function launchOrb(q, o) {
  const e = o.e, r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(e.x, (e.flying ? FLY : 0) + (e.flying ? 0.6 : 0.9) * (e.def.size || 1), e.z).project(camera), el = document.createElement('div');
  el.className = 'orb'; el.style.fontSize = 18 * Math.max(0.25, Math.min(1.3, 0.25 + 0.75 * (o.dmg - 1) / 9)) + 'px';   // størrelse etter skade: 1 HP = 25 %, 10 HP = 100 %
  el.style.setProperty('--c', ORB[e.dmgType] || ORB.Physical); $('strike').append(el);
  G.strike.orbs.push({ q, el, dmg: o.dmg, t: 0, x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height });
}
// treff på HP-baren: baren faller og rister, og raden til squaden teller opp
function strikeHit(q, dmg) {
  SND.play('strike', { v: Math.min(1.2, 0.6 + dmg / 15) });
  const S = G.strike, side = 1 - q.side; S.hp[side] -= dmg; S.sum[side] += dmg; q.n += dmg; renderHud();
  const bar = barEl(side); bar.classList.remove('hit'); void bar.offsetWidth; bar.classList.add('hit');
  let box = S.box[side];
  if (!box) { box = S.box[side] = document.createElement('div'); box.className = 'hits'; box.innerHTML = '<b class="sum"></b>'; $('strike').append(box); }
  if (!q.el) { const d = DATA.units[q.id]; q.el = document.createElement('div'); q.el.className = 'hr'; q.el.innerHTML = (d ? `<i style="background-image:url(${d.art})"></i>` : '<i class="won"></i>') + `<b></b><span>${d ? d.name : 'Battle won'}</span>`; box.children[0].after(q.el); while (box.children.length > 7) box.lastChild.remove(); }
  q.el.querySelector('b').textContent = '−' + q.n; box.querySelector('.sum').textContent = '−' + S.sum[side] + ' HP';
  const r = bar.getBoundingClientRect(), w = box.offsetWidth; box.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px'; box.style.top = $('hud').getBoundingClientRect().bottom + 6 + 'px';
}
function clearStrike() { G.strike = null; $('strike').innerHTML = ''; document.querySelectorAll('.bar.hit').forEach(b => b.classList.remove('hit')); }
function endBattle() {
  const b = G.battle, res = b.result(G.round);
  b.grow();
  const ups = b.rankUps().filter(u => u.owner === G.me);
  const fell = settleHp(G.armies, res);   // siste sjanse: på 1 HP eller mindre blir man stående på 1 HP, og taper først ved neste tap (Aron 26.12)
  const meS = SIDE(), opS = 1 - meS, won = res.winner === meS, lost = res.winner === opS;
  const foe = G.mode === '2v2' ? 'the enemy team' : G.online ? 'your friend' : 'the AI', us = G.mode === '2v2' ? 'Your team' : 'You';
  const inc = ME().income(G.round);
  G.armies.forEach(a => { a.supply += a.income(G.round); a.walls = false; });   // Reinforced Walls varer bare én kamp
  G.last = (won ? 'you won the battle. ' : lost ? foe + ' won the battle. ' : 'time ran out. ') + us + ' lost ' + res.dmg[meS] + ' HP, ' + foe + ' lost ' + res.dmg[opS] + ' HP.';
  if (res.winner >= 0) G.wins[res.winner]++;
  if (b.gold[G.me]) G.last += ' Your Warmonger earned ' + Math.floor(b.gold[G.me]) + ' gold.';
  statBattle(res.winner);
  G.round++;
  if (G.armies.some(a => a.hp <= 0) || G.round >= A.maxRounds) return endMatch();
  toast((won ? 'Battle won! ' : lost ? 'Battle lost. ' : 'Draw. ') + '+' + inc + ' gold' + (b.gold[G.me] >= 1 ? ' and ' + Math.floor(b.gold[G.me]) + ' from your Warmonger' : '') + (ups.length ? ' · Ready to level up: ' + ups.map(u => DATA.units[u.p.type].name).join(', ') : ''));
  if (fell.includes(meS)) toast('Last chance! ' + us + (G.mode === '2v2' ? ' is' : ' are') + ' down to 1 HP. Lose the next battle and the match is over', true);
  else if (fell.includes(opS)) toast('Last chance for the enemy: win the next battle to win the match', true);
  enterDeploy();
}
function endMatch() {
  clearStrike(); G.think = null;
  G.phase = 'end';
  const me = ME(), ai = OPP();
  // Går en motstander ut med vilje, vinner du. Går lagkameraten ut, eller ryker forbindelsen, teller kampen ikke for deg.
  const quit = G.left && Number.isInteger(G.quitter) ? G.armies[G.quitter] : null, foeQuit = !!quit && quit.side !== SIDE();
  const score = foeQuit ? 1 : G.left ? null : me.hp > ai.hp ? 1 : me.hp < ai.hp ? 0 : 0.5;
  statEnd(quit ? 1 - quit.side : G.left ? 'x' : me.hp === ai.hp ? 'd' : me.hp > ai.hp ? SIDE() : 1 - SIDE());
  $('eTitle').textContent = score === null ? 'Match over' : score === 1 ? 'Victory' : score ? 'Draw' : 'Defeat';
  if (score !== null) SND.play(score === 0 ? 'defeat' : score === 1 ? 'victory' : 'won');
  const elo = endElo(score), who = quit ? nameOf(G.quitter) || (foeQuit ? 'An opponent' : 'Your teammate') : '';
  $('eElo').hidden = !G.online;
  $('eElo').innerHTML = !elo ? 'Not ranked: Elo needs a real player in every place.' : elo.void ? `No Elo change · <b>${elo.r}</b>` : `Elo <b>${elo.r}</b> <i class="${elo.d < 0 ? 'down' : 'up'}">${elo.d < 0 ? '−' : '+'}${Math.abs(elo.d)}</i>`;
  $('eRes').textContent = G.left ? (quit ? who + ' left the match.' : 'The connection to another player was lost.') : ai.hp <= 0 && me.hp > 0 ? 'The enemy Commander has fallen.' : me.hp <= 0 && ai.hp > 0 ? 'Your Commander fell in round ' + G.round + '.' : 'The match is over after ' + G.round + ' rounds.';
  const st = [[G.mode === '2v2' ? 'Your team HP' : 'Your HP', Math.max(0, me.hp)], ['Enemy HP', Math.max(0, ai.hp)], ['Battles won', G.wins[SIDE()]], ['Battles lost', G.wins[1 - SIDE()]], ['Your squads at the end', me.placed.filter(p => !p.hero).length], ['Mode', G.mode === '2v2' ? '2 vs 2' : '1 vs 1']];
  $('eGrid').innerHTML = st.map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join('');
  // Online: rommet lever videre, så alle kan gå tilbake til samme lobby. Er verten borte, finnes ikke lobbyen lenger.
  const back = G.online && !!NET.room && (NET.role === 'host' || !!netHost());
  $('end').hidden = false; $('bSame').hidden = G.online; $('bLobby').hidden = !back; $('bQAgain').hidden = !G.online || !NET.queued;
  $('bNew').textContent = G.online ? 'Main menu' : 'New match'; $('bNew').classList.toggle('primary', !back);
  if (G.online && !back) netLeave();
  refresh();
}
function colorForts() {
  const s = SIDE(); placeSun(s === 0 ? 1 : -1);
  for (const o of [G.fort0, G.wall0]) o.userData.cloth.color.setHex(s === 0 ? 0x143263 : 0x6b130e);
  for (const o of [G.fort1, G.wall1]) o.userData.cloth.color.setHex(s === 1 ? 0x143263 : 0x6b130e);
  G.edge0.material.color.setHex(s === 0 ? 0x3d8bfd : 0xe0453a); G.edge1.material.color.setHex(s === 1 ? 0x3d8bfd : 0xe0453a);
}

// ---------- Units ----------
// Oversikt fra forsiden (Aron 25.12): alle units med stats, upgrade og de to effektene på level 4. Alt hentes fra data.js, så siden følger med når tall endres.
function unitStats(id) {
  const d = DATA.units[id], k = d.pack || 1, n = v => +v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0), L = [
    ['Figures', figs(id)], ['HP', n(d.hp / k)],
    ['Damage', n(d.dmg / k) + (d.burst ? ' × ' + d.burst + ' shots' : '') + (d.maxHpDmg ? ' + ' + pct(d.maxHpDmg) + ' max HP' : '')],
    ['Attacks every', n(d.cd) + ' s'], ['Range', d.range >= 2 ? (d.minRange ? d.minRange + '–' : '') + n(d.range) + ' squares' : 'Melee'], ['Move speed', n(d.speed)]];
  if (d.splash) L.push(['Area radius', n(d.splash) + ' squares']);
  if (d.heal) L.push(['Heals', n(d.heal) + ' every ' + n(d.healCd) + ' s']);
  if (d.imps) L.push(['Summons', `${d.imps.count} Imps every ${d.imps.every} s, for ${DATA.summonLife.imp} s each`]);
  return L;
}
function openUnits() {
  $('uList').innerHTML = menuUnits().map(id => {
    const d = DATA.units[id], row = (tag, x) => `<li><small>${tag}</small><b>${x.name}</b><span>${x.desc}</span></li>`;
    return `<article class="ucard c${squadCost(id)}"><header><i style="background-image:url('${d.art}')"></i><div><h3>${uname(id)}</h3><p>${d.role}</p><span class="chips">${unitChips(d)}</span></div><em>${squadCost(id)} gold</em></header>
      <dl>${unitStats(id).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      <ul>${techsOf(id).map(t => row(`Upgrade · ${t.price} gold`, t)).join('')}</ul></article>`;
  }).join('') + '<h2 class="uh2">Heroes</h2>' + HERO_IDS.map(id => {
    const d = DATA.heroes[id];
    return `<article class="ucard hcard"><header><i style="background-image:url('${d.art}')"></i><div><h3>${d.name}</h3><p>${d.role}</p><span class="chips">${unitChips(d)}</span></div></header>
      <dl>${unitStats(id).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      <ul><li><small>Ability</small><b>${d.skill}</b><span>${d.skillDesc}</span></li><li><small>Renown</small><b>Up to ${d.renown.cap}%</b><span>${d.renown.desc}</span></li>${d.talents.map((T, k) => T.map(t => `<li><small>Talent · round ${[2, 5, 8][k]}</small><b>${t.name}</b><span>${talentDesc(t, [1, 4, 7][k])}</span></li>`).join('')).join('')}</ul>
      <p class="small">You choose one hero before round 1, and one of three talents in rounds 2, 5 and 8. Heroes gain ${pct(heroGrow(id))} HP and damage every round, and talents get ${pct(A.talentGrow)} stronger every round.</p></article>`; }).join('');
  $('start').hidden = true; $('units').hidden = false; $('units').scrollTop = 0;
}
// ---------- Patch notes ----------
// Teksten ligger i patchnotes.js. Knappen får et merke når det er kommet noe nytt siden sist du leste.
const PATCH = window.PATCH_NOTES || [];
function openPatch() {
  $('pList').innerHTML = PATCH.map(p => `<section><h2>${p.title}<small>${p.v}</small></h2><ul>${p.items.map(([a, t]) => `<li><b>${a}</b><span>${t}</span></li>`).join('')}</ul></section>`).join('');
  $('start').hidden = true; $('patch').hidden = false; $('patch').scrollTop = 0;
  if (PATCH[0]) store.set('arenaPatch', PATCH[0].v); $('bPatch').classList.remove('new');
}
// ---------- Winrates ----------
// Hver online-kamp lagres i nettleseren (stats.js). Det finnes ingen server, så spillere i samme lobby bytter kamper de mangler med hverandre.
// Bare ekte spilleres hærer telles, og bare kamper med minst én ekte spiller på hvert lag. Kamper mot AI ville gjort tallene skjeve.
const STATS = window.ArenaStats, STAT = { mode: 'all', sort: 'match', i: 0, sent: '', heard: {} };
let statLog = null;
const statList = () => {
  if (statLog) return statLog;
  if (!store.get('arenaMatchesOld') && store.get('arenaMatches')) store.set('arenaMatchesOld', store.get('arenaMatches'));   // kopi av kampene fra før nullstillingen 27.12
  return statLog = STATS.merge(store.get('arenaMatches'), []);
};
function statAdd(L) {
  // En annen fane kan ha lagret kamper siden sist, og de skal ikke skrives over.
  const old = statList(), now = STATS.merge(STATS.merge(old, L), store.get('arenaMatches')); if (STATS.hash(now) === STATS.hash(old)) return;
  statLog = now; store.set('arenaMatches', now); if (!$('rates').hidden) renderRates();
}
function statStart(d) {
  G.stat = [0, 1].every(s => G.human.some(i => i % 2 === s)) ? { t: Number.isFinite(d.t) ? Math.floor(d.t) : Date.now(), seats: d.roster.map(p => p ? {} : null), n: 0 } : null;
}
function statBattle(winner) {   // kalles etter hvert slag: hvilke units hver spiller hadde på banen, og om laget vant
  if (!G.stat) return; G.stat.n++;
  G.armies.forEach((a, i) => { const o = G.stat.seats[i]; if (o) new Set(a.placed.filter(p => !p.hero).map(p => p.type)).forEach(id => { const q = o[id] || (o[id] = [0, 0, 0, 0]), pts = winner < 0 ? 1 : winner === a.side ? 2 : 0; q[0]++; q[1] += pts; if (a.techs.some(t => t.startsWith(id + ':'))) { q[2]++; q[3] += pts; } }); });
}
function statEnd(win) {   // win: 0 eller 1 = laget som vant, 'd' = uavgjort, 'x' = forbindelsen røk
  const q = G.stat; G.stat = null; if (!q || !q.n) return;
  statAdd([STATS.pack(G.seed.toString(36) + q.t.toString(36), q.t, G.mode, win, q.seats)]);
}
// Deling: alle viser et fingeravtrykk av lista si. Er noen ulike, sendes kampene i små biter til alle har det samme. Aldri midt i en kamp.
function statSync() {
  if (!NET.room || (G.online && G.phase !== 'end')) return;
  const L = statList(), all = NET.room.peers().filter(p => !p.sameTab && p.kind !== 'agent' && p.presence && typeof p.presence.lh === 'string');
  for (const p of all) {
    const log = p.presence.log; if (!Array.isArray(log) || !log.length) continue;
    const key = String(p.presence.ln) + p.presence.lh; if (STAT.heard[p.peer] === key) continue;
    STAT.heard[p.peer] = key; statAdd(log.slice(0, 16));
  }
  const now = statList(), lh = STATS.hash(now), differ = all.some(p => p.presence.lh !== lh);
  if (!differ || !now.length) { if (STAT.sent !== lh || STAT.log) { STAT.sent = lh; STAT.log = false; NET.room.presence({ lh, log: null }); } return; }
  const pages = Math.ceil(now.length / 12), k = STAT.i++ % pages; STAT.sent = lh; STAT.log = true;
  NET.room.presence({ lh, ln: STAT.i, log: now.slice(k * 12, k * 12 + 12) });
}
setInterval(statSync, 900);
const RATE_COLS = [['match', 'Match wins', 'Share of matches won by players who used this unit'], ['use', 'Used', 'Share of players who had this unit on the field'], ['ability', 'With ability', 'Share of single battles won with this unit on the field and its ability bought']];
// Kolonnen "With ability" er skjult for spillerne (Aron 24.12). Fem trykk på overskriften viser eller skjuler den, og nettleseren husker valget.
const rateCols = () => RATE_COLS.filter(c => c[0] !== 'ability' || store.get('arenaAbilityCol'));
$('rTitle').addEventListener('click', () => { STAT.taps = Date.now() - (STAT.tapT || 0) < 1500 ? STAT.taps + 1 : 1; STAT.tapT = Date.now(); if (STAT.taps < 5) return; STAT.taps = 0; store.set('arenaAbilityCol', !store.get('arenaAbilityCol')); if (STAT.sort === 'ability') STAT.sort = 'match'; renderRates(); });
function renderRates() {
  const T = STATS.table(statList(), STAT.mode, allUnits()), key = STAT.sort, v = o => o[key] === null || !o.used ? -1 : o[key];
  const rows = T.rows.sort((a, b) => v(b) - v(a) || b.used - a.used || DATA.units[a.id].name.localeCompare(DATA.units[b.id].name));
  document.querySelectorAll('[data-rmode]').forEach(b => b.classList.toggle('on', b.dataset.rmode === STAT.mode));
  $('rSum').textContent = T.matches ? T.matches + (T.matches === 1 ? ' online match' : ' online matches') + (T.matches < 20 ? '. The numbers get more reliable with more matches.' : '') : 'No online matches yet. Play one with a friend, and it shows up here.';
  const cell = (x, n, k) => `<td class="${k === key ? 'by' : ''}">${x === null || !n ? '<span>–</span>' : `<b>${Math.round(x * 100)}%</b><small>${n}</small>`}</td>`;
  $('rTable').innerHTML = `<thead><tr><th>Unit</th>${rateCols().map(([k, t, tip]) => `<th class="${k === key ? 'by' : ''}"${k === key ? ' aria-sort="descending"' : ''}><button data-rsort="${k}" data-tip="${tip}">${t}</button></th>`).join('')}</tr></thead><tbody>`
    + rows.map(o => { const d = DATA.units[o.id]; return `<tr class="${o.used ? '' : 'none'}"><th><div><i style="background-image:url(${d.art})"></i>${d.name}</div></th>${cell(o.match, o.m, 'match')}${cell(T.players ? o.use : null, T.players && o.used, 'use')}${store.get('arenaAbilityCol') ? cell(o.ability, o.t, 'ability') : ''}</tr>`; }).join('') + '</tbody>';
}
function openRates() { $('start').hidden = true; $('rates').hidden = false; $('rates').scrollTop = 0; renderRates(); }
// ---------- Elo ----------
// Én rating for både 1 mot 1 og 2 mot 2 (Aron 23.12). Den teller bare i online-kamper der alle plassene er ekte spillere, aldri mot AI.
// Det finnes ingen egen server, så ratingen lagres i nettleseren til hver spiller og vises til de andre gjennom rommet.
// Alle maskiner bruker ratingene verten la ved da kampen startet, så begge sider regner ut samme endring.
const ELO = { start: 1000, k: 32, min: 100, mem: {} };
const store = {   // faller tilbake til minnet hvis nettleseren ikke lar oss lagre
  get(k) { try { const v = localStorage.getItem(k); if (v !== null) return JSON.parse(v); } catch (e) {} return ELO.mem[k] === undefined ? null : ELO.mem[k]; },
  set(k, v) { ELO.mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { delete ELO.mem[k]; try { localStorage.removeItem(k); } catch (e) {} }
};
{ const o = store.get('arenaSound') || {}; setSound(!!o.m, typeof o.v === 'number' ? o.v : 0.7); }
const cleanElo = v => Number.isFinite(v) ? Math.round(Math.max(ELO.min, Math.min(4000, v))) : ELO.start;   // tall fra andre spillere er ikke til å stole på
function myElo() { const e = store.get('arenaElo') || {}, n = v => Number.isInteger(v) && v > 0 ? v : 0; return { r: cleanElo(e.r), w: n(e.w), l: n(e.l), d: n(e.d) }; }
function browserId() { let id = store.get('arenaId'); if (typeof id !== 'string') store.set('arenaId', id = Math.random().toString(36).slice(2, 12)); return id; }
// Endring for et lag med snittrating a mot et lag med snittrating b. score: 1 = vant, 0.5 = uavgjort, 0 = tapte
const eloDelta = (a, b, score) => Math.round(ELO.k * (score - 1 / (1 + Math.pow(10, (b - a) / 400))));
function saveElo(delta, score) {
  const e = myElo(); e.r = Math.max(ELO.min, e.r + delta); e[score === 1 ? 'w' : score ? 'd' : 'l']++;
  store.set('arenaElo', e); store.del('arenaPending'); renderElo();
  if (NET.room) NET.room.presence({ elo: e.r });
}
// Starter en rangert kamp. Tapet skrives ned med en gang, så det teller hvis noen lukker siden for å slippe unna.
function startElo(d) {
  G.elo = null; if (!d.ranked || !Array.isArray(d.elos) || d.roster.some(p => !p)) return;
  const old = store.get('arenaPending'); if (old && old.seed !== d.seed) saveElo(Number.isFinite(old.loss) ? Math.max(-ELO.k, Math.min(0, old.loss)) : 0, 0);   // forrige kamp ble aldri fullført
  const avg = side => { const L = d.elos.filter((_, i) => i % 2 === side).map(cleanElo); return L.reduce((a, b) => a + b, 0) / L.length; };
  const s = G.me % 2; G.elo = { a: avg(s), b: avg(1 - s), seed: d.seed }; beatElo();
}
function beatElo() { if (G.elo) store.set('arenaPending', { seed: G.elo.seed, loss: eloDelta(G.elo.a, G.elo.b, 0), t: Date.now() }); }
// score = null: kampen teller ikke (forbindelsen røk). Gir endringen tilbake, eller null hvis kampen ikke var rangert.
function endElo(score) {
  const q = G.elo; G.elo = null; if (!q) return null;
  if (score === null) { store.del('arenaPending'); return { d: 0, r: myElo().r, void: true }; }
  const d = eloDelta(q.a, q.b, score), from = myElo().r; saveElo(d, score); return { d: myElo().r - from, r: myElo().r };
}
// En kamp som ble forlatt ved å lukke siden, regnes som tap. En kamp i en annen fane melder seg jevnlig, så den får stå.
function checkPending() {
  const p = store.get('arenaPending'); if (!p || G.elo) return;
  if (!Number.isFinite(p.t) || Date.now() - p.t > 90000) saveElo(Number.isFinite(p.loss) ? Math.max(-ELO.k, Math.min(0, p.loss)) : 0, 0); else setTimeout(checkPending, 30000);
}
setInterval(beatElo, 5000);
function renderElo() { const e = myElo(), n = e.w + e.l + e.d; $('eloMe').innerHTML = `Your Elo <b>${e.r}</b><small>${n ? e.w + ' won · ' + e.l + ' lost' + (e.d ? ' · ' + e.d + ' drawn' : '') : 'No ranked matches yet'}</small>`; }
renderElo(); setTimeout(checkPending, 0);
if (PATCH[0] && store.get('arenaPatch') !== PATCH[0].v) $('bPatch').classList.add('new');

// ---------- Online: spill med venner (1 mot 1 eller 2 mot 2) ----------
// Kampene er deterministiske (samme plasseringer gir samme kamp), så spillerne sender bare hæren sin
// når de trykker Ready. Alle maskiner regner ut kampen og AI-spillerne selv, med samme seed.
// Alt går gjennom "presence" i et navngitt rom: hver spiller viser sin siste tilstand, og motpartene
// får den nyeste tilstanden også om en melding skulle forsvinne. Verten bestemmer plassene (rosteret).
const NET = { api: null, room: null, role: null, code: null, mode: '1v1', lostT: 0, seats: [], wants: {}, me: {}, view: '' };
// Online-boksen vises alltid. Knappene virker først når forbindelsen er klar (det kan ta litt tid).
(async () => {
  const btns = ['bHost', 'bJoin', 'bQ1', 'bQ2'].map($);
  btns.forEach(b => b.disabled = true); netStatus('Connecting to the online service…');
  // I Claude brukes Claudes rom-tjeneste. På en vanlig nettside (f.eks. GitHub Pages) brukes WebRTC via PeerJS (net-web.js).
  try { NET.api = window.claude && window.claude.use ? await window.claude.use('room') : null; } catch (e) { NET.api = null; }
  if (!NET.api && window.WebRoomAPI) NET.api = window.WebRoomAPI;
  if (NET.api) { btns.forEach(b => b.disabled = false); netStatus(''); }
  else netStatus('Online play is not available in this view. Reload the page and try again.');
})();
const UIDS = allUnits().concat(HERO_IDS), UIDX = id => UIDS.indexOf(id), UID = i => UIDS[i];
function packArmy(a) { return { u: a.unlocked.map(UIDX), c: a.cards.slice(), w: a.walls ? 1 : 0, t: a.techs.map(s => { const [ty, id] = s.split(':'); return [UIDX(ty), id]; }), p: a.placed.map(p => [p.id, UIDX(p.type), p.gx, p.gz, p.level, p.round, p.growth || 0, Math.round((p.xp || 0) * 1000) / 1000, p.paid || 0, p.rot ? 1 : 0].concat(p.hero ? [p.tal, p.rn || 0, p.moved === undefined ? -1 : p.moved] : [])) }; }
function unpackArmy(a, d) {
  if (!d || !Array.isArray(d.p) || !Array.isArray(d.u)) return;
  const ok = i => Number.isInteger(i) && UID(i);
  a.unlocked = d.u.filter(ok).map(UID).filter(id => !DATA.heroes[id]).slice(0, A.maxUnlocked);
  a.techs = (Array.isArray(d.t) ? d.t : []).filter(q => Array.isArray(q) && ok(q[0]) && techsOf(UID(q[0])).some(t => t.id === q[1])).map(q => UID(q[0]) + ':' + q[1]);
  a.walls = !!d.w;
  const had = a.cards; a.cards = (Array.isArray(d.c) ? d.c : []).filter((id, i, L) => typeof id === 'string' && cardOf(id) && L.indexOf(id) === i).slice(0, Math.floor((G.round + 1) / 3));
  a.cards.forEach(id => { if (!had.includes(id)) a.newCard = { id, round: G.round }; });
  const old = new Map(a.placed.map(p => [p.id, p]));   // skadetallene fra forrige runde sendes ikke, så de beholdes herfra
  let heroes = 0;   // høyst én helt per spiller
  a.placed = d.p.filter(q => Array.isArray(q) && ok(q[1]) && (!DATA.heroes[UID(q[1])] || ++heroes === 1)).slice(0, A.cols * A.rows).map(q => Object.assign({}, old.get(q[0] | 0), {
    id: q[0] | 0, type: UID(q[1]), gx: Math.max(0, Math.min(A.cols - 1, q[2] | 0)), gz: Math.max(0, Math.min(A.rows - 1, q[3] | 0)),
    level: Math.max(1, Math.min(A.maxRank, q[4] | 0)), round: q[5] | 0, growth: Math.max(0, Math.min(5, q[6] | 0)), xp: Math.max(0, +q[7] || 0), paid: Math.max(0, q[8] | 0), rot: q[9] === 1 ? 1 : 0
  }, DATA.heroes[UID(q[1])] ? { hero: true, level: 1, round: 0, moved: q[12] >= 0 ? q[12] | 0 : undefined, rn: Math.max(0, Math.min(DATA.heroes[UID(q[1])].renown.cap * 10, +q[11] || 0)),
    tal: DATA.heroes[UID(q[1])].talents.filter((T, k) => G.round >= [1, 4, 7][k]).map(T => (T.find(t => Array.isArray(q[10]) && q[10].includes(t.id)) || {}).id).filter(Boolean) } : {}));
  a.heroOffer = null; a.talentOffer = null;
}
$('lName').addEventListener('change', ev => setName(ev.target.value));
async function copyCode(b) {
  let ok = false; try { await navigator.clipboard.writeText(NET.code.toUpperCase()); ok = true; } catch (e) { getSelection().selectAllChildren($('lCode')); }   // får vi ikke lov å kopiere, merkes koden i stedet
  b.textContent = ok ? 'Copied' : 'Press Cmd/Ctrl + C'; setTimeout(() => { b.textContent = 'Copy code'; }, 1800);
}
function netStatus(t) { $('netMsg').textContent = t; }
async function netLeave(wait) {   // wait: ms å vente, så siste beskjed rekker fram før forbindelsen lukkes
  NET.token = (NET.token || 0) + 1; NET.auto = null; $('lobby').hidden = true; NET.role = null; if (NET.room) { const r = NET.room; NET.room = null; if (wait) await new Promise(f => setTimeout(f, wait)); try { await r.leave(); } catch (e) {} } }
const inLobby = () => !G.online && !$('lobby').hidden;
// Åpner lobbyen: verten lager rommet, gjestene kommer inn med koden. Kampen starter først når verten trykker Start.
// auto: kampen kommer fra køen ({ mode, need }): alle er klare med en gang, og verten starter når alle er inne
async function netOpen(role, code, auto) {
  if (!NET.api) return;
  await netLeave();
  code = String(code || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
  if (!code) { netStatus('Type the code your friend gave you.'); return; }
  const token = NET.token; netStatus('');
  NET.role = role; NET.code = code; NET.mode = auto ? auto.mode : '1v1'; NET.auto = auto || null; NET.queued = auto ? auto.mode : null; NET.seats = []; NET.wants = {}; NET.view = ''; NET.hadHost = false; NET.lready = !!auto; NET.map = null;
  $('start').hidden = true; $('lobby').hidden = false; $('lName').value = NET.name = NET.name || loadName();
  renderLobby('Connecting…');
  let room = null;
  for (let k = auto ? 4 : 1; k > 0 && !room && token === NET.token; k--) {   // fra køen åpner alle rommet samtidig, så det kan trengs et nytt forsøk
    try { room = await NET.api.join('arena-' + code); } catch (e) { if (k > 1) await new Promise(f => setTimeout(f, 700)); }
  }
  if (!room) { if (token === NET.token) { if (auto) queueRetry(auto); else { toMenu(); netStatus('Could not open the lobby. Try again.'); } } return; }
  if (token !== NET.token) { try { await room.leave(); } catch (e) {} return; }   // spilleren gikk ut mens det koblet til
  NET.room = room; STAT.sent = ''; STAT.heard = {};
  room.presence({ v: 1, at: 'lobby', role, name: NET.name, elo: myElo().r, bid: browserId(), mode: NET.mode, seats: [], want: null, lready: NET.lready, go: false, round: -1, ready: false, ver: window.GAME_VERSION || '' });
  room.onPeers(() => netCheck());
  netCheck();
}
function loadName() { try { return cleanName(localStorage.getItem('arenaName')); } catch (e) { return ''; } }
const cleanName = t => String(t || '').replace(/[\u0000-\u001f<>&"'`]/g, '').trim().slice(0, 14);   // navn kommer fra andre spillere og settes inn i HTML
function setName(t) { NET.name = cleanName(t); try { localStorage.setItem('arenaName', NET.name); } catch (e) {} if (NET.room) NET.room.presence({ name: NET.name }); netCheck(); }
const netSelf = () => NET.room && NET.room.peers().find(p => p.sameTab);
const netGuests = () => NET.room ? NET.room.peers().filter(p => !p.sameTab && p.kind !== 'agent' && p.presence && p.presence.v === 1 && p.presence.role === 'guest') : [];
const netHost = () => NET.room ? NET.room.peers().find(p => !p.sameTab && p.kind !== 'agent' && p.presence && p.presence.v === 1 && p.presence.role === 'host') : null;
const netPeer = label => NET.room ? NET.room.peers().find(p => p.peer === label) : null;
// Plassene i lobbyen er de samme som i setupArmies: 0 og 2 er lag 1, 1 og 3 er lag 2. Bare verten endrer dem, gjestene ber om en plass (want).
const seatCount = () => NET.mode === '2v2' ? 4 : 2;
function hostSeats() {
  const me = netSelf(); if (!me) return;
  const here = [me, ...netGuests()], ids = here.map(p => p.peer), n = seatCount();
  const S = Array.from({ length: n }, (_, i) => ids.includes(NET.seats[i]) ? NET.seats[i] : null);
  for (const p of here) {   // noen vil bytte plass
    const w = p.presence.want; if (!w || !Number.isInteger(w.s) || NET.wants[p.peer] === w.n) continue;
    NET.wants[p.peer] = w.n; if (w.s >= 0 && w.s < n && !S[w.s]) { const o = S.indexOf(p.peer); if (o >= 0) S[o] = null; S[w.s] = p.peer; }
  }
  // nye spillere: verten først, så lagkamerat, så motstandere
  for (const id of ids) if (!S.includes(id)) { const f = [0, ...(n === 4 ? [2, 1, 3] : [1])].find(i => !S[i]); if (f !== undefined) S[f] = id; else if (id === me.peer) S[n - 1] = id; }   // verten får alltid plass, også når 2 mot 2 blir til 1 mot 1
  if (!NET.map) NET.map = mapPick();
  const key = NET.mode + NET.map + JSON.stringify(S); NET.seats = S;
  if (key !== NET.seatKey || !me.presence.seats || !me.presence.seats.length) { NET.seatKey = key; NET.room.presence({ mode: NET.mode, map: NET.map, seats: S }); }
}
function takeSeat(s) {
  if (!NET.room || !inLobby()) return;
  NET.wantN = (NET.wantN || 0) + 1; NET.room.presence({ want: { s, n: NET.wantN } }); netCheck();
}
const badVersion = p => (p.presence.ver || '') !== (window.GAME_VERSION || '');
// Hvorfor kampen ikke kan starte ennå ('' = klar)
function lobbyWait() {
  const seated = NET.seats.filter(Boolean), guests = netGuests().filter(p => seated.includes(p.peer));
  if (guests.some(badVersion)) return 'You have different game versions. Everyone reloads the page with Cmd + Shift + R (Ctrl + F5 on Windows).';
  if (!guests.length) return 'Send the code to your friends.';
  const slow = guests.filter(p => !p.presence.lready).length;
  return slow ? 'Waiting for ' + slow + ' player' + (slow > 1 ? 's' : '') + ' to press Ready.' : '';
}
function renderLobby(msg) {
  const self = netSelf(), host = NET.role === 'host', people = new Map((NET.room ? NET.room.peers() : []).filter(p => p.presence && p.presence.v === 1).map(p => [p.peer, p]));
  const hostId = host ? self && self.peer : (netHost() || {}).peer, names = [hostId, ...[...people.keys()].filter(id => id !== hostId).sort()];
  const seat = i => {
    const p = people.get(NET.seats[i]);
    if (!p) return `<div class="seat free"><span>${NET.mode === '2v2' ? 'AI player' : 'Empty'}<small>${NET.mode === '2v2' ? 'until a friend takes it' : 'waiting for a friend'}</small></span>${self ? `<button data-seat="${i}">Take</button>` : ''}</div>`;
    const me = self && p.peer === self.peer, q = p.presence, isHost = p.peer === hostId, away = q.at === 'match';
    return `<div class="seat${me ? ' me' : ''}"><span>${cleanName(q.name) || 'Player ' + (names.indexOf(p.peer) + 1)}<small>${['Elo ' + cleanElo(q.elo), me && 'You', isHost && 'Host'].filter(Boolean).join(' · ')}</small></span><em class="${away ? '' : isHost || q.lready ? 'ok' : ''}">${badVersion(p) && !me ? 'Other version' : away ? 'Not back yet' : isHost || q.lready ? 'Ready' : 'Not ready'}</em></div>`;
  };
  const cols = NET.mode === '2v2' ? [[0, 2], [1, 3]] : [[0], [1]];
  const html = cols.map((c, k) => `<section><h3>Team ${k + 1}</h3>${c.map(seat).join('')}</section>`).join('');
  $('lTeams').hidden = !hostId;
  if (html !== NET.view) { NET.view = html; $('lTeams').innerHTML = html; }   // tegnes bare på nytt når noe er endret, så knappene ikke forsvinner under et klikk
  $('lCode').textContent = NET.code.toUpperCase();
  const ranked = isRanked(); $('lRank').hidden = !hostId; $('lRank').className = ranked ? 'on' : ''; $('lRank').textContent = ranked ? 'Ranked match: it counts for Elo' : 'Not ranked: Elo needs a real player in every place';
  document.querySelectorAll('[data-lmode]').forEach(b => { b.classList.toggle('on', b.dataset.lmode === NET.mode); b.disabled = !host || !NET.room; });
  if (!host) NET.map = ((netHost() || {}).presence || {}).map;
  renderMaps(); $('lMap').hidden = !!NET.auto;
  const wait = host ? lobbyWait() : '';
  $('bNetGo').hidden = !host; $('bNetGo').disabled = !NET.room || !!wait;
  $('bLReady').hidden = host; $('bLReady').disabled = !hostId; $('bLReady').textContent = NET.lready ? 'Not ready' : 'Ready';
  if (NET.auto) { $('bNetGo').hidden = $('bLReady').hidden = true; msg = 'Match found! Connecting the players…'; }
  $('lMsg').textContent = msg || (host ? wait || 'Everyone is ready. Press Start match.' : '');
}
// Rangert: ekte spiller på hver plass, og ikke samme nettleser på to plasser
function isRanked() {
  const L = NET.seats.map(id => id && (netPeer(id) || {}).presence);
  return L.length === seatCount() && L.every(Boolean) && new Set(L.map(q => q.bid)).size === L.length;
}
function netStart() {
  const me = netSelf(); if (!me || NET.role !== 'host' || !inLobby()) return;
  hostSeats(); if (lobbyWait()) { renderLobby(); return; }
  const roster = NET.seats.slice(), starts = roster.map(p => p ? -2 : -1);   // -2 = menneske uten startunit, -1 = AI-plass som får et tilfeldig startpar (0 eller 1)
  const seed = Math.floor(Math.random() * 1e9), rng = makeRng(seed);
  for (let i = 0; i < starts.length; i++) if (starts[i] === -1) starts[i] = Math.floor(rng() * 2);
  const at = roster.map(id => id && (netPeer(id) || {}).presence), elos = at.map(q => q ? cleanElo(q.elo) : null);
  const d = { go: true, mode: NET.mode, map: NET.auto ? 'random' : NET.map || 'random', seed, roster, starts, elos, ranked: isRanked(), t: Date.now() };
  NET.room.presence(d);
  startOnlineMatch(d);
}
function startOnlineMatch(d) {
  const me = netSelf(); if (!me) return;
  NET.auto = null; if (document.hidden) document.title = 'Match found!';
  G.online = true; G.mapPick = d.map; G.left = false; G.quitter = null; G.mode = d.mode === '2v2' ? '2v2' : '1v1';
  G.roster = d.roster; G.me = d.roster.indexOf(me.peer);
  G.human = d.roster.map((p, i) => p ? i : -1).filter(i => i >= 0);
  G.seed = NET.played = d.seed; G.round = 0; G.last = null; G.rng = makeRng(d.seed + 1);
  startElo(d); statStart(d);
  NET.lready = false; NET.room.presence({ at: 'match', log: null, lready: false, ready: false, round: -1, army: null, plan: null });
  setupArmies(G.mode, d.starts.map(i => i >= 0 ? i : null));
  $('lobby').hidden = true; $('start').hidden = true; $('end').hidden = true;
  speedButtons(); $('bRestart').hidden = G.online;   // online kan ikke én spiller starte på nytt alene, bare gå ut
  resetZoom(true); placeCamera(); colorForts(); renderShop(); enterDeploy();
  const mate = MATE();
  toast('Connected! Map: ' + mapOf(A.map).name + '. ' + (G.mode === '2v2' ? 'Your teammate is ' + (G.human.includes(mate) ? nameOf(mate) || 'a friend' : 'the AI') + '.' : 'Good luck.') + ' Choose your hero.');
  toggleUnlock(true);
}
// Er spilleren klar i denne runden av denne kampen? Kampens seed (m) er med, så noe som henger igjen fra forrige kamp i samme lobby aldri teller.
const netReady = q => !!q.ready && q.m === G.seed && q.round === G.round;
function netSendReady() {
  if (!NET.room) return;
  NET.room.presence({ m: G.seed, round: G.round, ready: true, army: packArmy(ME()), plan: null }); NET.sent = '';
}
// 2 mot 2: mens du bygger, får lagkameraten se hæren din slik den er akkurat nå, og hvilken unit du har valgt.
// Planen er bare til visning. Det er hæren fra Ready som gjelder i kampen. Motstanderne får aldri se den.
function netSendPlan() {
  const m = MATE(); if (m < 0 || !G.human.includes(m) || !NET.room || G.phase !== 'deploy' || G.ready) return;
  const plan = { m: G.seed, r: G.round, a: packArmy(ME()), s: G.sel ? UIDX(G.sel) : -1, g: ME().supply }, key = JSON.stringify(plan);
  if (key === NET.sent) return;
  NET.sent = key; NET.room.presence({ plan });
}
function netReadPlan() {
  const m = MATE(); if (m < 0 || !G.human.includes(m) || G.phase !== 'deploy') return;
  const peer = netPeer(G.roster[m]), q = peer && peer.presence; if (!q) return;
  const ready = netReady(q), plan = ready ? { a: q.army, s: -1 } : q.plan && q.plan.m === G.seed && q.plan.r === G.round ? q.plan : null;
  if (!plan) return;
  const key = G.round + ':' + ready + JSON.stringify(plan); if (key === NET.seen) return;
  NET.seen = key;
  unpackArmy(G.armies[m], plan.a);
  G.mate = { round: G.round, ready, sel: Number.isInteger(plan.s) ? UID(plan.s) || null : null, gold: ready || !Number.isFinite(plan.g) ? null : Math.max(0, Math.floor(plan.g)) };
  G.battle.reset(); refresh();
}
// Kalles når rommet endrer seg og jevnlig fra hovedløkken
function netCheck() {
  if (!NET.room) return;
  if (G.online && G.phase !== 'end') {
    const quitter = G.human.find(i => { const p = i !== G.me && netPeer(G.roster[i]); return p && p.presence && p.presence.quit === G.seed; });
    if (quitter !== undefined) { G.left = true; G.quitter = quitter; endMatch(); return; }
    const others = G.human.filter(i => i !== G.me).map(i => netPeer(G.roster[i]));
    if (others.some(p => !p)) return;   // noen er midlertidig borte: hovedløkken teller ned
    NET.lostT = 0; netReadPlan();
    if (G.phase === 'deploy' && G.ready && others.every(p => netReady(p.presence))) {
      G.human.forEach(i => { if (i !== G.me) unpackArmy(G.armies[i], netPeer(G.roster[i]).presence.army); });
      beginBattle();
    }
    return;
  }
  if (!inLobby()) return;
  if (NET.role === 'host') {
    hostSeats(); renderLobby();
    if (NET.auto && netGuests().length >= NET.auto.need - 1 && !lobbyWait()) { NET.auto = null; netStart(); }   // auto nulles først: netStart utløser netCheck på nytt
    return;
  }
  const h = netHost(), me = netSelf();
  if (!h) { NET.seats = []; renderLobby(NET.hadHost ? 'The host left the lobby.' : 'Looking for the lobby… Check the code if nothing happens.'); return; }
  NET.hadHost = true; NET.mode = h.presence.mode === '2v2' ? '2v2' : '1v1';
  NET.seats = (Array.isArray(h.presence.seats) ? h.presence.seats : []).slice(0, seatCount());
  const odd = badVersion(h);
  if (h.presence.go && h.presence.seed !== NET.played && me && Array.isArray(h.presence.roster) && !odd) {
    if (h.presence.roster.includes(me.peer)) { startOnlineMatch(h.presence); return; }
    renderLobby('A match is being played. You can join when it is over.'); return;
  }
  renderLobby(odd ? 'You and the host have different game versions. Both reload the page with Cmd + Shift + R (Ctrl + F5 on Windows).'
    : me && !NET.seats.includes(me.peer) ? 'The lobby is full. You can take a place when one is free.' : h.presence.at === 'match' ? 'Waiting for the host to come back to the lobby.' : NET.lready ? 'Waiting for the host to start.' : 'Press Ready when you are set.');
}

// ---------- Kø ----------
// Alle som venter, står i samme rom og viser når de begynte å vente. Den som har ventet lengst, lager en lobby og sier fra til
// de neste i køen, og så går alle dit. Køen har versjonen i navnet, så bare spillere med samme versjon møtes.
const QUEUE = { room: null, mode: null, t: 0, token: 0, busy: false, key: '', since: 0, timer: 0 };
const queueNeed = m => m === '2v2' ? 4 : 2;
function queueStart(mode, t) {
  if (!NET.api) return;
  queueStop(); netLeave(); clearQueueTitle();
  QUEUE.mode = mode; QUEUE.t = t || Date.now(); QUEUE.key = '';
  $('start').hidden = true; $('queue').hidden = false; $('qMode').textContent = mode === '2v2' ? '2 vs 2' : '1 vs 1'; $('qMsg').textContent = 'Connecting…'; $('qCount').textContent = '';
  QUEUE.timer = setInterval(queueCheck, 500);
  queueJoin();
}
function queueStop() { QUEUE.token++; clearInterval(QUEUE.timer); $('queue').hidden = true; const r = QUEUE.room; QUEUE.room = null; QUEUE.busy = false; if (r) Promise.resolve(r.leave()).catch(() => {}); }
async function queueJoin() {
  if (QUEUE.busy) return; QUEUE.busy = true; const token = QUEUE.token;
  let room = null; try { room = await NET.api.join('arena-queue-' + QUEUE.mode + '-' + String(window.GAME_VERSION || '').replace(/[^0-9]/g, '')); } catch (e) {}
  if (token !== QUEUE.token) { if (room) Promise.resolve(room.leave()).catch(() => {}); return; }
  if (!room) { $('qMsg').textContent = 'Reconnecting…'; await new Promise(f => setTimeout(f, 600 + Math.random() * 1400)); if (token === QUEUE.token) { QUEUE.busy = false; queueJoin(); } return; }
  QUEUE.busy = false; QUEUE.room = room;
  room.presence({ v: 1, q: QUEUE.mode, t: QUEUE.t, match: null }); room.onPeers(() => { if (QUEUE.room === room) queueCheck(); }); queueCheck();
}
function queueCheck() {
  if (!QUEUE.mode || $('queue').hidden) return;
  const s = Math.max(0, Math.floor((Date.now() - QUEUE.t) / 1000)), n = queueNeed(QUEUE.mode);
  if (!QUEUE.room) return;
  $('qMsg').textContent = `Waiting ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (QUEUE.room.lost) { const r = QUEUE.room; QUEUE.room = null; QUEUE.key = ''; Promise.resolve(r.leave()).catch(() => {}); queueJoin(); return; }   // den som holdt rommet, gikk ut
  const all = QUEUE.room.peers().filter(p => p.kind !== 'agent' && p.presence && p.presence.v === 1 && p.presence.q === QUEUE.mode), me = all.find(p => p.sameTab); if (!me) return;
  // har noen laget en kamp med meg?
  const call = all.map(p => p.sameTab ? null : p.presence.match).find(m => m && typeof m.code === 'string' && /^[a-z0-9]{4,8}$/.test(m.code) && Array.isArray(m.ids) && m.ids.length === n && m.ids.includes(me.peer));
  if (call) { queueGo('guest', call.code, { code: '', ids: [] }); return; }   // opptatt: ikke regn meg med i køen lenger
  const wait = all.filter(p => !p.presence.match).sort((a, b) => (+a.presence.t || 0) - (+b.presence.t || 0) || (a.peer < b.peer ? -1 : 1)), group = wait.slice(0, n).map(p => p.peer);
  $('qCount').textContent = `${Math.min(n, wait.length)} of ${n} players found`;
  if (group.length < n) { QUEUE.key = ''; return; }
  // gruppen må være den samme en liten stund, så alle rekker å se de samme spillerne
  const key = group.join(); if (key !== QUEUE.key) { QUEUE.key = key; QUEUE.since = Date.now(); return; }
  if (Date.now() - QUEUE.since < 1200 || group[0] !== me.peer) return;
  const code = Math.random().toString(36).slice(2, 7).padEnd(5, 'x'); queueGo('host', code, { code, ids: group });
}
function queueGo(role, code, match) {
  const room = QUEUE.room, mode = QUEUE.mode, t = QUEUE.t; QUEUE.room = null; queueStop(); room.presence({ match });   // etter at QUEUE.room er tømt, for presence kaller queueCheck med en gang
  setTimeout(() => Promise.resolve(room.leave()).catch(() => {}), 6000);   // bli litt til, så alle rekker å se beskjeden
  const auto = { mode, need: queueNeed(mode), t }; netOpen(role, code, auto);
  setTimeout(() => { if (NET.auto === auto) queueRetry(auto); }, 25000);   // noen kom aldri inn: tilbake i køen
}
function queueRetry(auto) { netLeave(); queueStart(auto.mode, auto.t); }
function clearQueueTitle() { if (document.title === 'Match found!') document.title = 'Arena prototype'; }
document.addEventListener('visibilitychange', () => { if (!document.hidden) clearQueueTitle(); });

// ---------- Input ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
function groundAt(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
}
// Squaden legges med musruten i midten av feltet sitt, flyttet inn hvis den er nær kanten
function anchorFor(type, c, rot) {
  const f = footprint(type, rot);
  return { gx: Math.max(0, Math.min(A.cols - f.w, c.gx - Math.floor((f.w - 1) / 2))), gz: Math.max(0, Math.min(A.rows - f.h, c.gz - Math.floor((f.h - 1) / 2))) };
}
function cellAt(ev) {
  const h = groundAt(ev); if (!h) return null;
  const gx = Math.floor((h.x - ME().slot * A.cols * C) / C), gz = SIDE() === 0 ? Math.floor((h.z - (D - A.rows * C)) / C) : Math.floor((A.rows * C - h.z) / C);
  if (gx < 0 || gx >= A.cols || gz < 0 || gz >= A.rows) return null;
  return { gx, gz };
}
// Reposition: squaden som er i ferd med å flyttes. Velger man noe annet, avbrytes flyttingen av seg selv.
function movingSquad() {
  const p = G.moving && G.phase === 'deploy' && !G.ready && !G.sel && G.selPid === G.moving && ME().placed.find(q => q.id === G.moving);
  if (!p) G.moving = null; return p || null;
}
let lastMove = null;   // der musa sist var, så feltet snur seg med en gang når man trykker R
renderer.domElement.addEventListener('pointermove', ev => {
  if (ev.isTrusted) lastMove = ev;
  hoverAt(ev);
});
function hoverAt(ev) {
  const mv = movingSquad();
  if (mv) {
    const c = cellAt(ev); hover.visible = !!c; if (!c) return;
    const an = anchorFor(mv.type, c, G.rot), f = footprint(mv.type, G.rot), p = squadCenter(SIDE(), { type: mv.type, gx: an.gx, gz: an.gz, rot: G.rot }, ME().slot);
    hover.position.set(p.x, 0.05, p.z); hover.scale.set(f.w, f.h, 1); hover.material.color.setHex(ME().roomFor(mv, an.gx, an.gz, G.rot) ? 0x7fe08a : 0xe0453a);
    rangeRing.visible = true; sizeRings(mv.type, rangeWith(mv.type)); rangeRing.position.copy(hover.position); return;
  }
  if (G.phase !== 'deploy' || !G.sel) { hover.visible = false; if (!G.selPid) rangeRing.visible = false; return; }
  const c = cellAt(ev);
  if (!c) { hover.visible = false; rangeRing.visible = false; return; }
  const me = ME(), an = anchorFor(G.sel, c, G.rot), f = footprint(G.sel, G.rot);
  const ok = me.canPlace(G.sel, an.gx, an.gz, G.rot) && me.supply >= me.priceOf(G.sel), p = squadCenter(SIDE(), { type: G.sel, gx: an.gx, gz: an.gz, rot: G.rot }, me.slot);
  hover.visible = true; hover.position.set(p.x, 0.05, p.z); hover.scale.set(f.w, f.h, 1); hover.material.color.setHex(ok ? 0x7fe08a : 0xe0453a);
  rangeRing.visible = true; sizeRings(G.sel, rangeWith(G.sel)); rangeRing.position.copy(hover.position);
}
// Snu squaden 90 grader (Aron 26.12): før den settes ut, mens den flyttes, eller når den er valgt
const turnable = () => { if (G.phase !== 'deploy' || G.ready || !G.armies.length || !$('unlock').hidden) return null; const mv = movingSquad(), id = G.sel || mv && mv.type; return id && figs(id) > 1 ? id : null; };
function turnSquad() {
  if (turnable()) { G.rot = !G.rot; SND.play('click'); if (lastMove && lastMove.pointerType === 'mouse') hoverAt(lastMove); rotButton(); return; }
  if (G.phase !== 'deploy' || G.ready || !G.selPid) return;
  const me = ME(), p = me.placed.find(q => q.id === G.selPid); if (!p || figs(p.type) < 2) return;
  if (!me.canMove(p, G.round)) toast('Squads from earlier rounds stay where they are. Buy Reposition in the shop to turn one');
  else if (me.rotate(p.id, G.round)) { SND.play('place'); G.battle.reset(); refresh(); } else toast('Not enough room to turn here');
}
// Level up all (Aron 27.12): alle squads med full XP på ett trykk. Er det ikke nok gold til alle, tas de billigste først, så flest mulig kommer opp.
function levelPlan() {
  const me = ME(); if (!me || G.phase !== 'deploy' || G.ready) return null;
  const L = me.placed.filter(rankReady).map(p => ({ id: p.id, c: squadUpCost(p.type, p.level) })).sort((a, b) => a.c - b.c); if (!L.length) return null;
  let sum = 0; const ids = []; for (const q of L) if (sum + q.c <= me.supply) { sum += q.c; ids.push(q.id); }
  return { all: L.length, ids, cost: ids.length ? sum : L[0].c };
}
function levelButton() {
  const b = $('bLvAll'), P = levelPlan(), small = matchMedia('(max-width: 700px)').matches; b.hidden = !P || (small && !!(G.selPid || G.foe)); if (!P) return;   // på mobil ligger squad-panelet der knappen står
  const n = P.ids.length, sq = k => k + (k === 1 ? ' squad' : ' squads'); b.disabled = !n; b.classList.toggle('can', !!n);
  const html = `<span><b>Level up all</b><small>${!n ? `Need ${P.cost - ME().supply} more gold` : n < P.all ? `${n} of ${sq(P.all)}` : sq(n)}</small></span><em>${P.cost}</em>`; if (b.dataset.h !== html) { b.dataset.h = html; b.innerHTML = html; }
}
function levelAll() {
  const P = levelPlan(); if (!P || !P.ids.length) return;
  const n = P.ids.filter(id => ME().upgrade(id)).length; SND.play('rankup'); G.battle.reset(); toast(n + (n === 1 ? ' squad' : ' squads') + ' leveled up' + (n < P.all ? ', ' + (P.all - n) + ' need more gold' : '')); refresh();
}
function rotButton() { const b = $('bRot'), id = turnable(); b.hidden = !id; if (id) b.textContent = G.rot ? 'Rotated 90°' : 'Rotate'; }
// Zoom: musehjul eller to fingre. Flytte: hold inne høyre eller midterste museknapp og dra, eller dra med én finger når man har zoomet.
const touch = new Map(); let drag = null, tap = null, lastFinger = null;
const pt = q => ({ clientX: q.clientX, clientY: q.clientY });
renderer.domElement.addEventListener('wheel', ev => { ev.preventDefault(); zoomBy(Math.exp(-Math.max(-120, Math.min(120, ev.deltaY * (ev.deltaMode === 1 ? 33 : 1))) * 0.0016), ev); }, { passive: false });
renderer.domElement.addEventListener('contextmenu', ev => ev.preventDefault());
renderer.domElement.addEventListener('pointerdown', ev => {
  if (ev.pointerType === 'touch') {
    if (ev.isPrimary) touch.clear();   // første finger på skjermen: alt som ligger igjen fra før, er fingre som er borte
    touch.set(ev.pointerId, pt(ev)); renderer.domElement.setPointerCapture(ev.pointerId);
    tap = touch.size === 1 ? pt(ev) : null; return;   // trykket teller først når fingeren slippes uten å ha flyttet seg
  }
  if (ev.button) { ev.preventDefault(); drag = pt(ev); renderer.domElement.setPointerCapture(ev.pointerId); return; }
  press(ev);
});
renderer.domElement.addEventListener('pointermove', ev => {
  if (drag && ev.pointerType !== 'touch') { panBy(drag, ev); drag = pt(ev); return; }
  const old = touch.get(ev.pointerId); if (!old) return; lastFinger = ev.pointerId;
  if (touch.size === 1) {
    if (tap && Math.hypot(ev.clientX - tap.clientX, ev.clientY - tap.clientY) < 9) return;
    tap = null; panBy(old, ev);
  } else if (touch.size === 2) {
    const o = [...touch].find(q => q[0] !== ev.pointerId)[1], mid = q => ({ clientX: (q.clientX + o.clientX) / 2, clientY: (q.clientY + o.clientY) / 2 }), len = q => Math.hypot(q.clientX - o.clientX, q.clientY - o.clientY) || 1;
    panBy(mid(old), mid(ev)); zoomBy(len(ev) / len(old), mid(ev)); Object.assign(ZOOM.at, ZOOM.to); aimCamera(ZOOM.at);
  }
  touch.set(ev.pointerId, pt(ev));
});
for (const n of ['pointerup', 'pointercancel']) renderer.domElement.addEventListener(n, ev => {
  drag = null; if (!touch.delete(ev.pointerId)) return;
  if (tap && n === 'pointerup') press(ev); tap = null;
});
// Telefonen sier ikke alltid fra når en finger slippes (varsel, bytte av app, håndflaten på skjermen). Da ble den gamle fingeren
// liggende igjen, og én finger zoomet som om det var to (Aron 26.12). Derfor sjekkes det mot fingrene som faktisk er på banen.
renderer.domElement.addEventListener('lostpointercapture', ev => { touch.delete(ev.pointerId); });
renderer.domElement.addEventListener('touchmove', ev => { if (ev.targetTouches.length < touch.size) for (const id of [...touch.keys()]) if (id !== lastFinger) touch.delete(id); }, { passive: true });
const dropFingers = () => { touch.clear(); tap = null; };
window.addEventListener('blur', dropFingers); document.addEventListener('visibilitychange', dropFingers);
// Hvilken unit trykker du på? Alle figurer måles der de vises på skjermen, og den du er nærmest midten av, vinner (Aron 27.12).
// Slik kan du treffe en liten unit bak vingen til en drage. Trykker du en gang til på samme sted, velges den som er bak eller foran den flygende.
const flyBox = new THREE.Box3(), flyV = new THREE.Vector3(), TAP = { x: 0, y: 0, key: '' };
const tapKey = e => e.side + ':' + e.owner + ':' + e.pid;
function unitsUnder(ev) {
  if (!G.battle) return [];
  const r = renderer.domElement.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top, pad = ev.pointerType === 'touch' ? 16 : 8, L = new Map();
  const px = (x, y, z) => { flyV.set(x, y, z).project(camera); return [(flyV.x + 1) / 2 * r.width, (1 - flyV.y) / 2 * r.height]; };
  for (const e of G.battle.entities) {
    if (!e.alive || !(own(e) || !mine(e)) || (!mine(e) && G.phase === 'deploy' && e.fresh === G.round)) continue;
    let d;   // 0 = midt på figuren, 1 = kanten av den, 2 = ytterst i slingringsmonnet
    if (e.flying) {
      const m = meshes.get(e.id + ':' + (e.level || 0) + ':' + (e.growth || 0)); if (!m) continue;
      flyBox.setFromObject(m.userData.model); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let k = 0; k < 8; k++) { const [x, y] = px(k & 1 ? flyBox.max.x : flyBox.min.x, k & 2 ? flyBox.max.y : flyBox.min.y, k & 4 ? flyBox.max.z : flyBox.min.z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const q = Math.hypot((mx - (x0 + x1) / 2) / ((x1 - x0) / 2 + pad), (my - (y0 + y1) / 2) / ((y1 - y0) / 2 + pad)); d = q < 0.6 ? q / 0.6 : 1 + (q - 0.6) / 0.4;   // kroppen er midt i boksen, vingespissene ytterst
    } else {
      const y = stepY(e.x, e.z), [ax, ay] = px(e.x, y + 0.15, e.z), [bx, by] = px(e.x, y + 1.25 * (e.def.size || 1), e.z), [cx, cy] = px(e.x + Math.max(0.35, e.radius || 0.4), y + 0.15, e.z);
      const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((mx - ax) * vx + (my - ay) * vy) / (vx * vx + vy * vy || 1))), dist = Math.hypot(mx - ax - vx * t, my - ay - vy * t), w = Math.max(4, Math.hypot(cx - ax, cy - ay));
      d = dist < w ? 0.7 * dist / w : 1 + (dist - w) / pad;   // 0.7: på bakken er figurene små, så de får litt forrang foran store vinger
    }
    if (d >= 2) continue;
    const key = tapKey(e), had = L.get(key); if (!had || d < had.d) L.set(key, { e, d, key });
  }
  return [...L.values()].sort((a, b) => a.d - b.d);
}
function pickUnit(ev) {
  const L = unitsUnder(ev); if (!L.length) { TAP.key = ''; return null; }
  let p = L[0];
  if (TAP.key && Math.hypot(ev.clientX - TAP.x, ev.clientY - TAP.y) < 24) {
    const i = L.findIndex(q => q.key === TAP.key), sel = G.foe ? tapKey(G.foe) : G.selPid;
    if (i >= 0 && sel && (sel === TAP.key || sel === L[i].e.pid)) p = L[i].e.flying ? L.find(q => !q.e.flying) || L[i] : L.find(q => q.e.flying) || L[i];
  }
  TAP.x = ev.clientX; TAP.y = ev.clientY; TAP.key = p.key; return p.e;
}
function choose(e) {
  if (!mine(e)) { G.foe = e; G.selPid = null; renderSel(); renderFoe(); return; }
  if (G.foe) { G.foe = null; renderFoe(); }
  G.selPid = e.pid; if (G.phase === 'deploy') { G.sel = null; hover.visible = false; refresh(); } else renderSel();
}
function press(ev) {
  if (!$('unlock').hidden && !ME().offer && !ME().heroOffer) { toggleUnlock(false); if (!(G.sel && cellAt(ev))) return; }   // et trykk utenfor menyen lukker den
  const mv = movingSquad();
  if (mv) {
    const c = cellAt(ev); if (!c) return; const an = anchorFor(mv.type, c, G.rot);
    if (ME().move(mv.id, an.gx, an.gz, G.round, G.rot)) { G.moving = null; hover.visible = false; SND.play('place'); G.battle.reset(); toast(DATA.units[mv.type].name + ' moved'); refresh(); }
    else if (mv.gx !== an.gx || mv.gz !== an.gz) toast('Not enough room here');
    return;
  }
  // står du med et kort klart til å plassere, gjelder ruten, ellers får du ikke satt noe under en drage
  const placing = G.phase === 'deploy' && G.sel && cellAt(ev), open = (G.phase === 'deploy' && !G.ready) || G.phase === 'battle';
  const hitU = open && !placing ? pickUnit(ev) : null; if (hitU) { choose(hitU); return; }
  const foe = pickFoe(ev);
  if (foe && !(G.phase === 'deploy' && G.sel && cellAt(ev))) { G.foe = foe; G.selPid = null; renderSel(); renderFoe(); return; }
  if (G.foe) { G.foe = null; renderFoe(); }
  if (G.phase === 'battle') {
    const h = groundAt(ev); if (!h) return;
    let best = null, bd = 1.4;
    G.battle.entities.forEach(e => { if (own(e) && e.alive) { const d = Math.hypot(e.x - h.x, e.z - h.z); if (d < bd) { bd = d; best = e; } } });
    G.selPid = best ? best.pid : null; renderSel(); return;
  }
  if (G.phase !== 'deploy' || G.ready) return;
  const c = cellAt(ev), me = ME(), ex = c && me.squadAt(c.gx, c.gz);
  if (!c) { if (G.selPid) { G.selPid = null; refresh(); } return; }   // trykk utenfor din halvdel lukker panelet
  if (ex) { G.selPid = ex.id; G.sel = null; hover.visible = false; refresh(); return; }
  if (G.sel) {
    if (me.supply < me.priceOf(G.sel)) { toast('Not enough gold'); return; }
    const an = anchorFor(G.sel, c, G.rot);
    const free = me.free.includes(G.sel), deal = me.deal === G.sel;
    if (me.buy(G.sel, an.gx, an.gz, G.round, G.rot)) { SND.play('place'); G.battle.reset(); if (free) { if (me.free.length) { G.sel = me.free[0]; toast('Now place your free squad: ' + DATA.units[G.sel].name); } renderShop(); } else if (deal) renderShop(); refresh(); }
    else toast('Not enough room here');
  } else { G.selPid = null; refresh(); }
}
for (const k of ['pointerdown', 'pointerup', 'keydown', 'touchend']) document.addEventListener(k, () => SND.wake(), true);   // nettleseren tillater ikke lyd før spilleren har trykket på noe
document.addEventListener('visibilitychange', () => { if (!document.hidden && SND.state !== 'none') SND.wake(); });
document.addEventListener('input', ev => { if (ev.target.classList.contains('vol')) { const v = ev.target.value / 100; setSound(v === 0, v || SND.vol); } });
document.addEventListener('change', ev => { if (ev.target.classList.contains('vol')) { SND.play('place'); ev.target.blur(); } });   // slipp taket, ellers virker ikke hurtigtastene etterpå
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.classList.contains('bMute')) { toggleMute(); return; }
  if (!['bUp', 'bLvAll', 'bSell', 'bSellFull'].includes(b.id) && !b.dataset.tech && !b.dataset.item) SND.play('click');
  if ('close' in b.dataset) { closeSel(); return; }
  if (b.dataset.card) {
    const me = ME(), id = b.dataset.card; if (G.ready || !me.giveCard(id, G.round)) return;
    G.battle.reset(); renderShop(); toggleUnlock(id === 'recruiter'); toast(id === 'recruiter' ? 'Choose a unit to unlock for free' : cardOf(id).name + ' chosen'); refresh(); return;
  }
  if (b.dataset.hero) {
    const me = ME(); if (G.ready || !me.heroOffer || !me.giveHero(b.dataset.hero, G.round)) return;
    G.battle.reset(); toggleUnlock(!!me.offer); toast(DATA.heroes[b.dataset.hero].name + ' chosen. Now choose your starting units'); refresh(); return;
  }
  if (b.dataset.talent) {
    const me = ME(), id = b.dataset.talent; if (G.ready || !me.giveTalent(id)) return;
    SND.play('upgrade'); G.battle.reset(); toggleUnlock(false); toast(talentsOf(heroOf(me).type).find(t => t.id === id).name + ' chosen'); refresh(); return;
  }
  if (b.dataset.unit) {
    if (G.ready) return;
    let id = b.dataset.unit; const me = ME();
    if (me.offer) { const pack = me.offer.find(q => q.includes(id)); if (pack) { me.giveStart(pack); G.sel = pack[0]; id = pack[0]; toggleUnlock(false); renderShop(); toast('Place your free squad: ' + DATA.units[id].name); } }
    else if (!me.unlocked.includes(id)) { const rec = me.recruit; if (me.unlock(id)) { G.sel = id; toggleUnlock(false); toast(rec ? DATA.units[id].name + ' unlocked. The first squad costs ' + me.priceOf(id) + ' gold' : DATA.units[id].name + ' unlocked (' + me.unlocked.length + '/' + A.maxUnlocked + ')'); renderShop(); } }
    else G.sel = G.sel === id ? null : id;
    G.selPid = null; refresh();
  }
  else if (b.id === 'bPlus') toggleUnlock($('unlock').hidden || G.menu === 'shop');
  else if (b.id === 'bItems') toggleUnlock($('unlock').hidden || G.menu !== 'shop', 'shop');
  else if (b.dataset.item) { if (!G.ready && ME().buyItem(b.dataset.item, G.round)) { SND.play('coin'); toggleUnlock(false); G.sel = null; hover.visible = false; const it = itemOf(b.dataset.item); if (!it.squad) G.battle.reset(); toast(it.squad ? 'Now select the squad to ' + ITEM_USE[it.id] : it.name + ' ready for the next battle'); refresh(); } }
  else if (b.id === 'bClose' || b.id === 'bCardHide') toggleUnlock(false);
  else if (b.id === 'bCardShow') toggleUnlock(true);
  else if (b.dataset.speed) { G.speed = +b.dataset.speed; document.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('on', x === b)); }
  else if (b.id === 'bZoomIn') zoomBy(1.4);
  else if (b.id === 'bZoomOut') zoomBy(1 / 1.4);
  else if (b.id === 'bZoom0') resetZoom();
  else if (b.id === 'bStart') { if (cardPending() && $('unlock').hidden) { toggleUnlock(true); toast(ME().talentOffer ? 'Choose a talent first' : 'Choose a card first'); } else startBattle(); }   // skjulte kort skal ikke glemmes
  else if (b.id === 'bToNet') $('netHead').scrollIntoView({ behavior: 'smooth' });
  else if (b.id === 'bRnd') $('seed').value = newSeed();
  else if (b.id === 'bPatch') openPatch();
  else if (b.id === 'bPatchX' || b.id === 'bPatchTop') { $('patch').hidden = true; $('start').hidden = false; }
  else if (b.id === 'bUnits') openUnits();
  else if (b.id === 'bUnitsX' || b.id === 'bUnitsTop') { $('units').hidden = true; $('start').hidden = false; }
  else if (b.id === 'bRates') openRates();
  else if (b.id === 'bRatesX' || b.id === 'bRatesTop') { $('rates').hidden = true; $('start').hidden = false; }
  else if (b.dataset.rmode) { STAT.mode = b.dataset.rmode; renderRates(); }
  else if (b.dataset.rsort) { STAT.sort = b.dataset.rsort; renderRates(); }
  else if (b.id === 'bHost') netOpen('host', Math.random().toString(36).slice(2, 7));
  else if (b.dataset.map) { if ($('lobby').hidden) store.set('arenaMap', b.dataset.map); else if (NET.role === 'host' && NET.room) { NET.map = b.dataset.map; store.set('arenaMap', NET.map); netCheck(); } renderMaps(); }
  else if (b.dataset.lmode) { if (NET.role === 'host' && NET.room) { NET.mode = b.dataset.lmode; netCheck(); } }
  else if (b.dataset.seat) takeSeat(+b.dataset.seat);
  else if (b.id === 'bLReady') { if (NET.room) { NET.lready = !NET.lready; NET.room.presence({ lready: NET.lready }); netCheck(); } }
  else if (b.id === 'bLLeave') toMenu();
  else if (b.id === 'bLCopy') copyCode(b);
  else if (b.id === 'bJoin') netOpen('guest', $('code').value);
  else if (b.id === 'bNetGo') netStart();
  else if (b.id === 'bGo') startMatch(parseInt($('seed').value, 10) || newSeed(), '1v1');
  else if (b.id === 'bGo2') startMatch(parseInt($('seed').value, 10) || newSeed(), '2v2');
  else if (b.id === 'bSame') startMatch(newSeed(), G.mode);
  else if (b.id === 'bRestart' || b.id === 'bQuit') {
    // to trykk: første trykk spør, andre trykk utfører (ingen popup-vindu)
    const label = b.id === 'bQuit' ? 'Quit' : 'Restart', reset = () => { b.classList.remove('confirm'); b.textContent = label; };
    if (!b.classList.contains('confirm')) { b.classList.add('confirm'); b.textContent = 'Sure?'; if (G.elo && b.id === 'bQuit') toast('Leaving a ranked match counts as a loss'); clearTimeout(b.sureT); b.sureT = setTimeout(reset, 3000); return; }
    clearTimeout(b.sureT); reset();
    if (b.id === 'bQuit') toMenu(); else startMatch(newSeed(), G.mode || '1v1');
  }
  else if (b.id === 'bLobby') toLobby();
  else if (b.id === 'bQ1') queueStart('1v1');
  else if (b.id === 'bQ2') queueStart('2v2');
  else if (b.id === 'bQStop') { queueStop(); $('start').hidden = false; }
  else if (b.id === 'bQAgain') { const m = NET.queued; toMenu(); queueStart(m); }
  else if (b.id === 'bNew') toMenu();
  else if ((b.id === 'bUp' || b.id === 'bSell' || b.id === 'bSellFull' || b.id === 'bMove' || b.id === 'bTrain' || b.id === 'bTurn' || b.dataset.tech) && G.ready) return;
  else if (b.dataset.tech) { if (ME().buyTech(b.dataset.ttype, b.dataset.tech)) { SND.play('upgrade'); toast(DATA.units[b.dataset.ttype].techs.find(t => t.id === b.dataset.tech).name + ' bought'); for (const p of ME().placed) if (p.type === b.dataset.ttype) p.calm = G.round; G.battle.reset(); refresh(); } }
  else if (b.id === 'bLvAll') levelAll();
  else if (b.id === 'bUp') { if (ME().upgrade(G.selPid)) { SND.play('rankup'); G.battle.reset(); refresh(); } }
  else if (b.id === 'bMove') { G.moving = G.moving === G.selPid ? null : G.selPid; if (G.moving) G.rot = !!ME().placed.find(q => q.id === G.moving).rot; hover.visible = false; if (G.moving) toast('Tap where the squad should stand'); refresh(); }
  else if (b.id === 'bTurn' || b.id === 'bRot') turnSquad();
  else if (b.id === 'bTrain') { if (ME().train(G.selPid)) { SND.play('rankup'); toast('XP bar full: ready to level up'); refresh(); } }
  else if (b.id === 'bSellFull') { const v = ME().sell(G.selPid); if (v) { SND.play('coin'); G.selPid = null; G.battle.reset(); toast('Sold for ' + v + ' gold'); renderShop(); refresh(); } }
  else if (b.id === 'bSell') { const v = ME().refund(G.selPid, G.round); if (v || ME().free.length || ME().deal) { SND.play('coin'); G.selPid = null; G.battle.reset(); toast(v ? 'Refunded ' + v + ' gold' : 'Taken back: place it again for free'); renderShop(); refresh(); } }
});
document.addEventListener('keydown', ev => {
  if (ev.target.tagName === 'INPUT') return;
  const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
  if (mv) { if (ZOOM.to.z > 1) { const s = (SIDE() === 0 ? 1 : -1) * 5 / ZOOM.to.z; ev.preventDefault(); ZOOM.to.px += mv[0] * s; ZOOM.to.pz += mv[1] * s; clampZoom(); } return; }
  if (ev.key === '+' || ev.key === '-') { zoomBy(ev.key === '+' ? 1.25 : 0.8); return; }
  if (ev.key === '0') { resetZoom(); return; }
  if (ev.key === 'r' || ev.key === 'R') { if (!ev.ctrlKey && !ev.metaKey) turnSquad(); return; }
  if (ev.key === 'm' || ev.key === 'M') { toggleMute(); return; }
  const n = parseInt(ev.key, 10), un = G.armies.length ? ME().unlocked : [];
  if (n >= 1 && n <= un.length && G.phase === 'deploy') { G.sel = un[n - 1]; G.selPid = null; refresh(); }
  else if (ev.key === 'Escape') { if (!ME().heroOffer && !ME().offer) toggleUnlock(false); G.sel = null; G.selPid = null; G.moving = null; hover.visible = false; refresh(); }
  else if (ev.key === ' ' && G.phase === 'deploy') { ev.preventDefault(); startBattle(); }
});

// ---------- Hovedløkke ----------
const STEP = 1 / 30;
// Avslutningen etter slaget (phase 'strike') spilles av i samme fart som kampen
// Online kan ingen øke farten selv (Aron 23.12), bare den automatiske speedupen på slutten gjelder. Valget mot AI huskes.
function baseSpeed() { return G.online ? 1 : G.speed; }
function speedButtons() { document.querySelectorAll('[data-speed]').forEach(x => { x.hidden = G.online; }); }
const fightTime = () => G.phase === 'battle' || G.phase === 'strike', playSpeed = () => fightTime() ? baseSpeed() * lateBoost() : 1;
// 4x fart mot slutten av slaget (Aron 23.12, før 2x; har du selv valgt 4x, går det i 8x som før): de siste LATE sekundene på klokka (Aron 23.12: 35, før 15), og resten av slaget når en borg er tatt (Aron 28.12). Bare avspillingen går fortere, utfallet er det samme.
const LATE = 35, lateBoost = () => G.phase === 'battle' && G.battle && (G.battle.maxT - G.battle.t <= LATE || G.battle.castles.some(c => !c.alive)) ? Math.max(4, baseSpeed() * 2) / baseSpeed() : 1;
let last = performance.now(), clock = 0, hudT = 0;
// Går spillet tregt lenge (tre målinger på tre sekunder på rad), skrus kvaliteten ned ett hakk: først lavere oppløsning, så uten skygger.
// Flyter det godt igjen, går den opp (Aron 27.12). Starten av matchen og AI-ens tenketid måles ikke, for da er det tungt uansett.
const QUAL = { step: 0, from: 0, n: 0, prev: 0, slow: 0, good: 0, need: 5, wait: 0 };
function holdQuality(ms) { QUAL.wait = Math.max(QUAL.wait, performance.now() + ms); }
function tuftCount() { if (G.tufts) { const u = G.tufts.userData; u.full = u.full || G.tufts.count; G.tufts.count = Math.round(u.full * [1, 0.45, 0.2][QUAL.step]); } }
function setQuality(step) {
  if (step < QUAL.step) QUAL.need = Math.min(60, QUAL.need * 3);   // går den opp og så ned igjen, venter den lenger før neste forsøk
  QUAL.step = step; QUAL.slow = QUAL.good = 0; holdQuality(6000);
  pDensity = [1, 0.6, 0.36][step]; tuftCount(); sun.castShadow = step < 2;
  const r = step ? 1 : Math.min(devicePixelRatio, 2); if (renderer.getPixelRatio() !== r) { renderer.setPixelRatio(r); placeCamera(); }
}
function autoQuality(now) {
  if (now - QUAL.prev > 500 || now < QUAL.wait || G.think) { QUAL.from = now; QUAL.n = 0; }       // fanen har vært skjult, eller noe tungt ble lastet: start målingen på nytt
  QUAL.prev = now; QUAL.n++;
  if (now - QUAL.from < 3000) return;
  const fps = QUAL.n / (now - QUAL.from) * 1000; QUAL.from = now; QUAL.n = 0;
  QUAL.slow = fps <= 27 ? QUAL.slow + 1 : 0; QUAL.good = fps > 50 ? QUAL.good + 1 : 0;
  const one = Math.min(devicePixelRatio, 2) <= 1;   // vanlig skjerm: det finnes ingen lavere oppløsning, så hakk 1 hoppes over
  if (QUAL.slow >= 3 && QUAL.step < 2) setQuality(one ? 2 : QUAL.step + 1);
  else if (QUAL.good >= QUAL.need && QUAL.step > 0) setQuality(one ? 0 : QUAL.step - 1);
}
// Selve spillet, uten tegning. Online går klokka videre når fanen ligger i bakgrunnen (Aron 27.12): da slutter nettleseren å tegne, så bakgrunnspulsen under
// kaller advance i stedet. Tid som er gått tapt (owed) spilles av fort, uten lyd og effekter. Mot AI står spillet fortsatt stille når du er borte.
let owed = 0;
const liveOnline = () => G.online && G.phase !== 'end';
function advance(now, budget) {
  const gap = Math.max(0, (now - last) / 1000), dt = Math.min(0.1, gap); last = now; clock += dt;
  stepNet(Math.min(1, gap));
  if (!liveOnline()) { owed = 0; if (document.hidden) return dt; }
  else if (document.hidden || gap > 0.5) {
    owed = Math.min(900, owed + gap); const t0 = performance.now();
    while (owed > 0.001 && liveOnline() && performance.now() - t0 < budget) { const d = Math.min(0.1, owed); owed -= d; stepGame(d, true); }
    return dt;
  } else if (owed > 0) { const t0 = performance.now(); while (owed > 0.001 && liveOnline() && performance.now() - t0 < budget) { const d = Math.min(0.1, owed); owed -= d; stepGame(d, true); } }
  return stepGame(dt, false) === false ? null : dt;
}
function stepNet(dt) {
  if (NET.room && inLobby()) { G.netT = (G.netT || 0) - dt; if (G.netT <= 0) { G.netT = 0.5; netCheck(); } }
  if (G.online && G.phase !== 'end') {
    G.netT = (G.netT || 0) - dt;
    if (G.netT <= 0) { G.netT = 0.3; netSendPlan(); netCheck(); }
    // Under selve slaget er utfallet alt bestemt, så da gjør det ikke noe om en som er ferdig før deg, har gått
    const gone = G.phase === 'deploy' && G.human.some(i => i !== G.me && !netPeer(G.roster[i]));
    if (gone) { NET.lostT += dt; if (NET.lostT > 15) { G.left = true; endMatch(); } } else NET.lostT = 0;
  }
}
function stepGame(dt, quiet) {
  if (G.phase === 'deploy') {
    stepThink(G.hurry || document.hidden ? 40 : 7); if (G.phase !== 'deploy') return false;
    const was = G.timer; G.timer -= dt;
    if (was > DEPLOY_WARN && G.timer <= DEPLOY_WARN && !G.ready) { toast(DEPLOY_WARN + ' seconds left!', true); SND.play('warn'); }   // varsel før tiden går ut
    if (G.timer <= 0 && !G.ready) startBattle();
  } else if (G.phase === 'battle') {
    // de siste sekundene av kampen (LATE) går i minst 4x (bare avspillingen, selve kampen regnes likt)
    G.acc += dt * baseSpeed() * lateBoost();
    let n = 0;
    while (G.acc >= STEP && n++ < 40) { G.acc -= STEP; G.battle.step(STEP); }
    const evs = G.battle.events; G.battle.events = []; if (!quiet) for (const ev of evs) try { soundFx(ev); spawnFx(0, ev); } catch (err) { oopsAt(ev.k, err); }
    if (!G.battle.active) startStrike();
  } else if (G.phase === 'strike') stepStrike(dt * baseSpeed());
}
// Bakgrunnspulsen: en egen tråd (Worker), fordi nettleseren bremser vanlige klokker i skjulte faner. Får vi ikke lage den, brukes en vanlig klokke.
const pulse = () => { if (document.hidden && NET.room) try { advance(performance.now(), 150); } catch (err) { oopsAt('background', err); } };
setInterval(pulse, 500);
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},200)'], { type: 'text/javascript' }))); w.onmessage = pulse; w.onerror = () => {}; } catch (e) {}
function frame(now) {
  try { drawFrame(now); } catch (err) { oopsAt('frame', err); }
  requestAnimationFrame(frame);
}
function drawFrame(now) {
  const dt = advance(now, 25); if (dt === null) return;
  const part = (name, f) => { try { f(); } catch (err) { oopsAt(name, err); } };   // bildet skal tegnes selv om en del feiler
  autoQuality(now); stepZoom(Math.min(0.1, dt));
  part('figures', () => syncMeshes(dt, clock));
  part('castles', () => syncCastles(dt * (G.phase === 'battle' ? baseSpeed() : 1)));
  if (G.water) G.water.offset.x = -(clock * 0.06) % 1;   // strømmen
  if (G.marks) G.marks.visible = G.phase !== 'battle'; showGrid(Math.min(0.1, dt));
  part('effects', () => updateFx(dt * playSpeed()));
  hudT -= dt; if (hudT <= 0) { hudT = 0.25; part('panels', () => { renderHud(); if (G.phase === 'battle') { renderInfo(); if (G.selPid) renderSel(); } }); }
  renderer.render(scene, camera);
  if (G.warm) { scene.remove(G.warm); G.warm = null; }
}
// Hjelp for automatiske tester: skjermposisjon for midten av en rute i din sone
window.__cell = (gx, gz) => { const c = cellCenter(SIDE(), gx, gz, ME().slot), v = new THREE.Vector3(c.x, 0, c.z).project(camera), r = renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; };
window.__pt = (x, z) => { const v = new THREE.Vector3(x, 0, z).project(camera), r = renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; };
window.__G = G; window.__R = renderer; window.__P = [SPARKS, SMOKE]; window.__meshes = meshes; window.__NET = NET;   // hjelp for automatiske tester

// ---------- Start ----------
renderMaps(); renderDmgTip(); $('ver').textContent = 'Prototype · version ' + (window.GAME_VERSION || '?');
$('seed').value = newSeed();
placeCamera();
// En liten demo bak startskjermen
G.human = [0]; buildWorld();
G.armies = [new Army(0, 'shieldbearer'), new Army(1, 'barkbear')];
G.armies[0].unlocked.push('crossbowman'); G.armies[1].unlocked.push('gargoyle');
arenaAI(G.armies[0], G.armies[1], 0, makeRng(3), [], 1); arenaAI(G.armies[1], G.armies[0], 0, makeRng(4), [], 1);   // bare pynt bak startmenyen, så nesten ingen tenketid
G.armies.forEach(a => a.placed.forEach(p => p.round = -1));
G.battle = new Battle(G.armies);
requestAnimationFrame(frame);
}
