// Detaljerte figurer til arena-spillet. Alt bygges av kode, ingen modellfiler trengs.
//
// Slik henger det sammen:
//  - En figur består av ledd (kropp, armer, bein, hode, våpen). Hvert ledd kan roteres av animasjonene i game.js.
//  - Alle delene i et ledd slås sammen til én mesh per materialtype. Da kan en figur ha hundrevis av deler
//    uten at skjermkortet får mer å gjøre enn med de gamle, enkle figurene.
//  - Fargen males rett på hjørnene (vertex colors): lysere øverst, mørkere nederst og lyse kanter, som håndmalte figurer.
//  - Geometrien lages én gang per figurtype og deles av alle figurer av den typen.
// Mål: føttene i y = 0, figuren ser mot +z, 1 enhet = 1 rute.
window.ArenaModels = (() => {
  'use strict';
  const T = THREE, V3 = T.Vector3, PI = Math.PI;
  // Begge lag har samme farger på figurene. Hvem som er hvem ser man på ringen under og HP-baren.
  const CLOTH = new T.Color(0x1d4fc4).convertSRGBToLinear();

  // ---------- Teksturer og materialer ----------
  function canvasTexture(n, draw, repeat = 1) {
    const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4; return t;
  }
  function rng(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  // Riper og flekker i metall
  const scratchTex = canvasTexture(128, (x, n) => {
    const r = rng(11); x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, n, n);
    for (let k = 0; k < 60; k++) { const v = 170 + r() * 70 | 0; x.fillStyle = `rgba(${v},${v},${v},0.35)`; x.beginPath(); x.arc(r() * n, r() * n, 3 + r() * 10, 0, 7); x.fill(); }
    for (let k = 0; k < 90; k++) { const v = r() < 0.5 ? 255 : 120; x.strokeStyle = `rgba(${v},${v},${v},0.4)`; x.lineWidth = 0.6 + r(); const a = r() * n, b = r() * n; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - 0.5) * 26, b + (r() - 0.5) * 26); x.stroke(); }
  });
  // Penselstrøk til tøy, skinn, pels og hud
  const brushTex = canvasTexture(128, (x, n) => {
    const r = rng(5); x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, n, n);
    for (let k = 0; k < 420; k++) { const v = 150 + r() * 105 | 0; x.strokeStyle = `rgba(${v},${v},${v},0.3)`; x.lineWidth = 1 + r() * 2.5; const a = r() * n, b = r() * n; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + (r() - 0.5) * 6, b + 6, a + (r() - 0.5) * 8, b + 8 + r() * 12); x.stroke(); }
  });
  const M = {
    matte: new T.MeshStandardMaterial({ vertexColors: true, map: brushTex, roughness: 0.88 }),
    metal: new T.MeshStandardMaterial({ vertexColors: true, map: scratchTex, roughness: 0.36, metalness: 0.78, envMapIntensity: 1.15 }),
    team: new T.MeshStandardMaterial({ vertexColors: true, map: brushTex, roughness: 0.75, color: CLOTH })
  };
  const glowMats = {}, DIM = { [0xff2c17]: 0.25, [0xffb021]: 0.5, [0xfffffe]: 0.852, [0xf2ecfe]: 0.852, [0xc9a2fe]: 0.852 };   // DIM: farger som lyser svakere enn normalt (klørne til oppgraderte ulver og øynene til vanlige ulver, Aron 23.12). De tre siste er staven til oppgradert Archmage: 25 % svakere (Aron 25.12), 0.852 ** 1.8 = 0.75
  const glowMat = hex => glowMats[hex] || (glowMats[hex] = new T.MeshStandardMaterial({ color: new T.Color(hex).convertSRGBToLinear().multiplyScalar(0.35), emissive: new T.Color(hex).convertSRGBToLinear(), emissiveIntensity: (DIM[hex] || 1) ** 1.8, roughness: 0.5, userData: { k: (DIM[hex] || 1) } }));
  // Speiling i metall: et lite, malt himmelrom som bare brukes til refleksjoner
  function makeEnv(renderer) {
    const sc = new T.Scene();
    const c = document.createElement('canvas'); c.width = 16; c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.32, '#b9d3f2'); g.addColorStop(0.49, '#e9dcc4'); g.addColorStop(0.53, '#5a4c3c'); g.addColorStop(1, '#241d18');
    x.fillStyle = g; x.fillRect(0, 0, 16, 128);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    sc.add(new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.MeshBasicMaterial({ map: t, side: T.BackSide })));
    const lamp = new T.Mesh(new T.SphereGeometry(2.2, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(9, 8, 6.4) })); lamp.position.set(-4, 7, 4); sc.add(lamp);
    const p = new T.PMREMGenerator(renderer), env = p.fromScene(sc, 0.03).texture; p.dispose();
    M.metal.envMap = env; M.metal.needsUpdate = true;
    return env;
  }

  // ---------- Former ----------
  // Boks med fasede kanter. taper < 1 gjør toppen smalere, > 1 bredere.
  function box(w, h, d, r = 0.02, taper = 1) {
    if (Math.max(w, h, d) < 0.075) return new T.BoxGeometry(w, h, d);   // bittesmå deler trenger ikke fasede kanter
    r = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
    const g = new T.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, nn = g.attributes.normal, e = new Float32Array(p.count), H = [w / 2, h / 2, d / 2], a = [0, 0, 0], q = [0, 0, 0];
    for (let i = 0; i < p.count; i++) {
      let edge = 0, l = 0;
      for (let k = 0; k < 3; k++) {
        const v = p.array[i * 3 + k], s = Math.sign(v) || 1, outer = Math.abs(v) > H[k] * 0.9;
        q[k] = s * (H[k] - r); a[k] = outer ? s : 0; if (outer) { edge++; l++; }
      }
      l = Math.sqrt(l) || 1;
      for (let k = 0; k < 3; k++) { p.array[i * 3 + k] = q[k] + a[k] / l * r; nn.array[i * 3 + k] = a[k] / l; }
      const f = 1 + (taper - 1) * (p.getY(i) / h + 0.5); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f);
      e[i] = edge > 1 ? 1 : 0;
    }
    g.setAttribute('edge', new T.BufferAttribute(e, 1)); return g;
  }
  const ball = (r, a = 12, b = 9) => new T.SphereGeometry(r, a, b);
  const dome = (r, part = 0.5, a = 16, b = 7) => new T.SphereGeometry(r, a, b, 0, PI * 2, 0, PI * part);
  const cyl = (rt, rb, h, n = 12) => new T.CylinderGeometry(rt, rb, h, n);
  const cone = (r, h, n = 10) => new T.ConeGeometry(r, h, n, 2);
  const ring = (r, t, a = 6, b = 20) => new T.TorusGeometry(r, t, Math.min(a, t > 0.02 ? 6 : 4), r < 0.07 ? Math.min(b, 10) : Math.min(b, 18));
  // Rotasjonsform: profilen er [radius, høyde]-par nedenfra og opp
  const lathe = (pts, n = 16) => new T.LatheGeometry(pts.map(p => new T.Vector2(Math.max(0.0005, p[0]), p[1])), n);
  // Rør langs en kurve med skiftende tykkelse: horn, haler, halser, ribber, tau
  function tube(points, radii, sides = 8, seg = 0) {
    const cv = new T.CatmullRomCurve3(points.map(p => new V3(...p))), n = seg || Math.max(4, (points.length - 1) * 4);
    const g = new T.TubeGeometry(cv, n, 1, sides, false), p = g.attributes.position, c = new V3();
    for (let i = 0; i <= n; i++) {
      cv.getPointAt(i / n, c); const f = i / n * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(f)), r = Math.max(0.001, radii[k] + (radii[k + 1] - radii[k]) * (f - k));
      for (let j = 0; j <= sides; j++) { const q = i * (sides + 1) + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * r, c.y + (p.getY(q) - c.y) * r, c.z + (p.getZ(q) - c.z) * r); }
    }
    g.computeVertexNormals(); return g;
  }
  // Plate med fasede kanter fra et omriss i xy-planet: skjold, blad, fjær, vingehud
  function plate(pts, depth, bevel = 0.012, curve = 0) {
    const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
    const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1, curveSegments: 4 });
    g.translate(0, 0, -depth / 2);
    const p = g.attributes.position, n = g.attributes.normal, e = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const z = Math.abs(n.getZ(i)); e[i] = z > 0.15 && z < 0.95 ? 1 : 0; if (curve) p.setZ(i, p.getZ(i) - p.getX(i) * p.getX(i) * curve); }
    if (curve) g.computeVertexNormals();
    g.setAttribute('edge', new T.BufferAttribute(e, 1)); return g;
  }
  const mirror = pts => pts.concat(pts.slice().reverse().filter(p => Math.abs(p[0]) > 1e-4).map(p => [-p[0], p[1]]));   // høyre halvdel (nedenfra og opp) blir et helt omriss
  // Kantet stein / krystall
  function rock(r, seed = 1, detail = 0) {
    const g = new T.IcosahedronGeometry(r, detail), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const h = Math.sin(p.getX(i) * 91.7 / r + p.getY(i) * 47.3 / r + p.getZ(i) * 71.1 / r + seed) * 0.13 + 1; p.setXYZ(i, p.getX(i) * h, p.getY(i) * h, p.getZ(i) * h); }
    g.computeVertexNormals(); return g;
  }
  const gem = (r, h) => { const g = new T.OctahedronGeometry(r, 0); g.scale(1, h, 1); g.computeVertexNormals(); return g; };
  const leafShape = (w, l) => mirror([[0, 0], [w * 0.7, l * 0.25], [w, l * 0.5], [w * 0.6, l * 0.8], [0, l]]);
  const featherShape = (w, l) => [[-w * 0.3, 0], [w * 0.3, 0], [w * 0.55, l * 0.4], [w * 0.5, l * 0.8], [0, l], [-w * 0.45, l * 0.85], [-w * 0.55, l * 0.4]];

  // ---------- Bygger ----------
  const _c = new T.Color(), _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _v = new V3(), _n = new V3();
  function push(bucket, geo, hex, mtx, o) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, ed = g.attributes.edge;
    g.computeBoundingBox(); const y0 = g.boundingBox.min.y, yh = Math.max(1e-4, g.boundingBox.max.y - y0);
    const nm = new T.Matrix3().getNormalMatrix(mtx), base = _c.set(hex).convertSRGBToLinear(), R = base.r, G = base.g, B = base.b, grad = o.grad === undefined ? 0.35 : o.grad;
    const tip = o.tip !== undefined ? new T.Color(o.tip).convertSRGBToLinear() : null;
    for (let i = 0; i < p.count; i++) {
      const ly = (p.getY(i) - y0) / yh;
      _v.fromBufferAttribute(p, i).applyMatrix4(mtx); _n.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      bucket.pos.push(_v.x, _v.y, _v.z); bucket.nor.push(_n.x, _n.y, _n.z); bucket.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      // malt lys: toppen av hver del er lysere enn bunnen, flater som vender ned er mørke, kanter er lyse
      let k = (1 - grad * 0.6 + grad * ly) * (1 + 0.16 * _n.y); if (ed && ed.getX(i)) k *= 1.5;
      if (tip) { const f = ly * ly; bucket.col.push((R + (tip.r - R) * f) * k, (G + (tip.g - G) * f) * k, (B + (tip.b - B) * f) * k); } else bucket.col.push(R * k, G * k, B * k);
    }
  }
  // Omriss: hver del blåses litt opp langs normalene og tegnes med baksiden ut, som en blekkstrek
  function pushOutline(out, geo, mtx, thick) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, sum = new Map(), key = i => Math.round(p.getX(i) * 2000) + ',' + Math.round(p.getY(i) * 2000) + ',' + Math.round(p.getZ(i) * 2000), nm = new T.Matrix3().getNormalMatrix(mtx);
    for (let i = 0; i < p.count; i++) { const k = key(i); let s = sum.get(k); if (!s) sum.set(k, s = new V3()); s.add(_n.fromBufferAttribute(n, i)); }
    for (let i = 0; i < p.count; i++) { _n.copy(sum.get(key(i))).applyMatrix3(nm).normalize(); _v.fromBufferAttribute(p, i).applyMatrix4(mtx).addScaledVector(_n, thick); out.push(_v.x, _v.y, _v.z); }
  }
  class Rig {
    constructor() { this.joints = { root: { parent: null, p: [0, 0, 0], r: [0, 0, 0], s: 1, b: {}, ol: [] } }; this.order = []; this.cur = 'root'; this.cloth = 0x4a4038; }   // nøytralt stoff som standard, aldri blått (Aron 23.12)
    joint(name, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.joints[name] = { parent, p: [x, y, z], r: [rx, ry, rz], s, b: {}, ol: [] }; this.order.push(name); this.cur = name; return this; }
    on(name) { this.cur = name; return this; }
    // legg til en del: geometri, materialtype ('matte', 'metal', 'team' eller 'glow'), farge, plassering, rotasjon, skala
    add(geo, cls, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, o = {}) {
      if (cls === 'team' && this.cloth !== undefined) { cls = 'matte'; hex = this.cloth; }   // egen farge i stedet for det blå tøyet
      if (this.map && cls !== 'glow' && this.map[hex] !== undefined) hex = this.map[hex];   // bytt ut enkelte farger på hele figuren, f.eks. gull med grått
      if (!this.gold && cls !== 'glow') hex = hex === C.gold ? 0x7d848e : hex === C.bronze ? 0x666b73 : hex;   // gull og bronse blir grått på alle unntatt Field Priest (Aron 23.12)
      const j = this.joints[this.cur], k = cls === 'glow' ? 'glow:' + hex : cls;
      const b = j.b[k] || (j.b[k] = { pos: [], nor: [], uv: [], col: [] });
      _m.compose(new V3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new V3(sx, sy, sz));
      geo.computeBoundingSphere(); const size = geo.boundingSphere.radius * Math.min(sx, sy, sz);
      if (this.warp) {   // form om ferdig plasserte punkter, f.eks. for å gjøre hele kroppen smalere
        geo = geo.clone().applyMatrix4(_m); _m.identity(); const q = geo.attributes.position;
        for (let i = 0; i < q.count; i++) { const w = this.warp(q.getX(i), q.getY(i), q.getZ(i)); q.setXYZ(i, w[0], w[1], w[2]); }
      }
      push(b, geo, cls === 'glow' ? 0xffffff : hex, _m, o);
      if (cls !== 'glow') { if (size > 0.045) pushOutline(j.ol, geo, _m, Math.min(0.00825, size * 0.0825)); }
      return this;
    }
    // maling: et strøk som legges utenpå delene som allerede ligger i leddet. pts = [vinkel rundt leddet, høyde], w = halv bredde
    paint(name, pts, w, hex, z0 = 0) {
      const src = this.joints[name].b.matte.pos.slice(), c = new T.CatmullRomCurve3(pts.map(p => new V3(p[0], p[1], 0))), N = 22, M = 4, ray = new T.Ray(), A = new V3(), B = new V3(), C1 = new V3(), hit = new V3(), out = [], cu = c.getPoints(N);
      const at = (a, y) => {   // treff ytterst på figuren, sett utenfra
        const d = new V3(Math.sin(a), 0, Math.cos(a)); ray.origin.set(d.x, y, d.z + z0); ray.direction.copy(d).negate(); let best = 9, P = null;
        for (let i = 0; i < src.length; i += 9) { if (Math.min(src[i + 1], src[i + 4], src[i + 7]) > y || Math.max(src[i + 1], src[i + 4], src[i + 7]) < y) continue; A.fromArray(src, i); B.fromArray(src, i + 3); C1.fromArray(src, i + 6); if (ray.intersectTriangle(A, B, C1, true, hit)) { const q = hit.distanceTo(ray.origin); if (q < best) { best = q; P = hit.clone(); } } }
        return P && P.addScaledVector(d, 0.0045);
      };
      const R0 = 0.2, row = cu.map((p, i) => { const q = cu[Math.min(N, i + 1)], o = cu[Math.max(0, i - 1)], tx = (q.x - o.x) * R0, ty = q.y - o.y, l = Math.hypot(tx, ty) || 1, u = i / N, ww = w * Math.min(1, 0.35 + Math.sin(u * PI) * 1.1) * (1 + 0.12 * Math.sin(i * 2.3)); return Array.from({ length: M + 1 }, (_, j) => { const k = (j / M * 2 - 1) * ww; return at(p.x - ty / l * k / R0, p.y + tx / l * k); }); });
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = row[i][j], b = row[i + 1][j], d = row[i][j + 1], e = row[i + 1][j + 1]; if (a && b && d && e && Math.max(a.distanceTo(b), a.distanceTo(d), b.distanceTo(e), d.distanceTo(e)) < 0.09) for (const v of [a, b, d, d, b, e]) out.push(v.x, v.y, v.z); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array(out.length / 3 * 2).fill(0), 2)); g.computeVertexNormals();
      push(this.joints[name].b.matte, g, hex, _m.identity(), { grad: 0 }); return this;
    }
    // gjør delene om til ferdig geometri (kjøres én gang per figurtype)
    bake() {
      for (const n in this.joints) {
        const j = this.joints[n]; j.meshes = [];
        for (const k in j.b) {
          const b = j.b[k], g = new T.BufferGeometry();
          g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
          if (!k.startsWith('glow')) g.setAttribute('color', new T.Float32BufferAttribute(b.col, 3));
          g.computeBoundingSphere(); j.meshes.push([k, g]);
        }
        if (j.ol.length) { j.outline = new T.BufferGeometry(); j.outline.setAttribute('position', new T.Float32BufferAttribute(j.ol, 3)); j.outline.computeBoundingSphere(); }
        delete j.b; delete j.ol;
      }
      return this;
    }
    instance() {
      const root = new T.Group(), out = { root }, fill = (g, j) => {
        for (const [k, geo] of j.meshes) { const m = new T.Mesh(geo, k.startsWith('glow:') ? glowMat(+k.slice(5)) : M[k]); m.castShadow = !k.startsWith('glow'); m.receiveShadow = m.castShadow; g.add(m); }
        if (j.outline) { const o = new T.Mesh(j.outline, outlineMat); o.userData.ol = true; o.raycast = () => {}; g.add(o); }
      };
      for (const n of this.order) { const j = this.joints[n], g = out[n] = new T.Group(); g.position.set(...j.p); g.rotation.set(...j.r); g.scale.setScalar(j.s); out[j.parent].add(g); }
      fill(root, this.joints.root); for (const n of this.order) fill(out[n], this.joints[n]);
      return out;
    }
  }
  const outlineMat = new T.MeshBasicMaterial({ color: 0x0d0906, side: T.BackSide });

  // ---------- Fargepalett ----------
  const C = {
    steel: 0xaeb6c2, steelD: 0x6d7580, iron: 0x565a62, black: 0x2c2b30, gold: 0xe3a93a, bronze: 0xa8763a, bone: 0xe6d8b4,
    leather: 0x6e4526, leatherD: 0x442a18, wood: 0x7d5230, woodD: 0x4e311c, skin: 0xd79c70, white: 0xece4d2, cream: 0xcdbb94,
    red: 0xb02a20, bark: 0x5c3c24, moss: 0x5f8f34, leaf: 0x7fb23a, stone: 0x99948a, W: 0xffffff
  };
  const S2 = fn => { fn(-1); fn(1); };

  // ---------- Menneskekropp ----------
  // Ledd: body (bryst, vri og lening), legL/legR (gange), armL/armR, hand (våpenhånd) med weapon inni, og head.
  function human(o) {
    const R = new Rig(); R.map = o.map; R.gold = !!o.gold; const sk = o.skin || C.skin, sc = o.scale || 1.3, w = o.wide || 1;
    R.joint('body', 'root', 0, 0, 0, 0, 0, 0, sc).joint('legs', 'root', 0, 0, 0, 0, 0, 0, sc);
    R.joint('legL', 'legs', -0.095 * w, 0.35, 0).joint('legR', 'legs', 0.095 * w, 0.35, 0);
    R.joint('armL', 'body', -0.235 * w, 0.62, 0.01).joint('armR', 'body', 0.235 * w, 0.62, 0.01).joint('hand', 'armR', 0, -0.26, 0.05).joint('weapon', 'hand');
    R.joint('head', 'body', 0, 0.74, 0.02);
    // bein
    for (const [n, s] of [['legL', -1], ['legR', 1]]) {
      R.on(n);
      if (o.legs === 'plate') {
        R.add(tube([[0, 0, 0], [0, -0.16, 0.01]], [0.075, 0.062]), 'metal', o.metal2 || C.steelD).add(ball(0.055, 10, 8), 'metal', o.trim || C.gold, 0, -0.17, 0.035, 0, 0, 0, 1, 1, 0.8);
        R.add(lathe([[0.05, 0], [0.068, 0.08], [0.056, 0.15]], 10), 'metal', o.metal || C.steel, 0, -0.31, 0).add(box(0.12, 0.06, 0.2, 0.022), 'metal', o.metal || C.steel, 0, -0.32, 0.03).add(box(0.1, 0.035, 0.07, 0.015), 'metal', o.metal2 || C.steelD, 0, -0.29, 0.09, 0.3);
        R.add(ring(0.062, 0.01, 5, 12), 'metal', o.trim || C.gold, 0, -0.2, 0, PI / 2);
      } else if (o.legs === 'bare') {
        R.add(tube([[0, 0, 0], [s * 0.01, -0.15, 0.015], [0, -0.3, 0]], [0.085, 0.072, 0.05]), 'matte', sk).add(box(0.12, 0.055, 0.19, 0.025), 'matte', sk, 0, -0.32, 0.035);
        for (let k = -1; k < 2; k++) R.add(ball(0.018, 6, 5), 'matte', C.bone, k * 0.034, -0.328, 0.13);
        R.add(cyl(0.062, 0.058, 0.07, 10), 'matte', C.leatherD, 0, -0.25, 0);
      } else {
        R.add(tube([[0, 0, 0], [0, -0.17, 0.01]], [0.075, 0.056]), 'matte', o.pants || C.leatherD);
        R.add(lathe([[0.048, 0], [0.054, 0.09], [0.07, 0.17]], 10), 'matte', o.boots || C.leather, 0, -0.31, 0).add(box(0.11, 0.06, 0.19, 0.025), 'matte', o.boots || C.leather, 0, -0.32, 0.035).add(ring(0.066, 0.013, 5, 12), 'matte', o.cuff || C.leatherD, 0, -0.145, 0, PI / 2);
        R.add(box(0.03, 0.03, 0.015, 0.005), 'metal', C.bronze, 0, -0.25, 0.058);
      }
    }
    // hofter og overkropp
    R.on('body').add(ball(0.135, 14, 8), 'matte', o.pants || C.leatherD, 0, 0.36, 0, 0, 0, 0, 1.12 * w, 0.62, 0.86);
    const chest = lathe([[0.125, 0], [0.13, 0.05], [0.17, 0.16], [0.182, 0.23], [0.14, 0.3], [0.06, 0.335]], 18);
    if (o.torso === 'plate') {
      R.add(chest, 'metal', o.metal || C.steel, 0, 0.375, 0, 0, 0, 0, w, 1, 0.76);
      R.add(plate(mirror([[0, -0.1], [0.075, -0.03], [0.1, 0.06], [0.05, 0.11], [0, 0.12]]), 0.012, 0.01, 1.2), 'metal', o.metal || C.steel, 0, 0.565, 0.137);
      R.add(ring(0.085, 0.017, 6, 16), 'metal', o.trim || C.gold, 0, 0.695, 0, PI / 2, 0, 0, 1, 0.85, 1).add(ring(0.158 * w, 0.01, 5, 20), 'metal', o.trim || C.gold, 0, 0.475, 0, PI / 2, 0, 0, 1, 0.77, 1);
      for (let k = 0; k < 3; k++) R.add(lathe([[0.137 + k * 0.012, 0], [0.132 + k * 0.01, 0.045]], 16), 'metal', o.metal2 || C.steelD, 0, 0.385 - k * 0.034, 0, 0, 0, 0, w, 1, 0.8);
    } else if (o.torso === 'bare') {
      R.add(chest, 'matte', sk, 0, 0.375, 0, 0, 0, 0, w, 1, 0.8);
      S2(s => R.add(ball(0.082, 12, 8), 'matte', sk, s * 0.072 * w, 0.585, 0.082, 0, 0, 0, 1.1, 0.75, 0.6));
      for (let k = 0; k < 2; k++) S2(s => R.add(ball(0.035, 8, 6), 'matte', sk, s * 0.035, 0.495 - k * 0.055, 0.103, 0, 0, 0, 1, 0.75, 0.6));
    } else {
      const col = o.torso === 'cloth' ? o.cloth || C.white : o.jerkin || C.leather;
      R.add(chest, 'matte', col, 0, 0.375, 0, 0, 0, 0, w, 1, 0.76);
      if (o.torso !== 'cloth') {                                                    // skinnbrynje med sømmer og nagler
        for (let k = 0; k < 3; k++) R.add(ring(0.137 + k * 0.021, 0.008, 5, 20), 'matte', C.leatherD, 0, 0.42 + k * 0.055, 0, PI / 2, 0, 0, w, 0.79, 1);
        for (let k = 0; k < 4; k++) S2(s => R.add(ball(0.009, 6, 5), 'metal', C.bronze, s * 0.03, 0.42 + k * 0.05, 0.103 + k * 0.012));
      }
    }
    if (o.belt !== false) {
      R.add(ring(0.142 * w, 0.022, 6, 20), 'matte', C.leatherD, 0, 0.375, 0, PI / 2, 0, 0, 1, 0.82, 1.5);
      R.add(box(0.075, 0.06, 0.025, 0.012), 'metal', o.trim || C.gold, 0, 0.375, 0.128).add(gem(0.018, 1), 'metal', C.steel, 0, 0.375, 0.143);
    }
    // armer
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      R.on(n); const f = o.arm || 1;
      if (o.arms === 'plate') {
        R.add(tube([[0, 0.01, 0], [0, -0.13, 0]], [0.056, 0.047]), 'metal', o.metal2 || C.steelD).add(ball(0.045, 10, 8), 'metal', o.trim || C.gold, s * 0.01, -0.135, -0.005);
        R.add(lathe([[0.043, 0], [0.05, 0.05], [0.066, 0.1]], 10), 'metal', o.metal || C.steel, 0, -0.245, 0.02).add(ring(0.063, 0.009, 5, 12), 'metal', o.trim || C.gold, 0, -0.15, 0.02, PI / 2).add(box(0.082, 0.075, 0.09, 0.025), 'metal', o.metal2 || C.steelD, 0, -0.27, 0.035);
      } else {
        const up = o.arms === 'bare' ? sk : o.sleeve || C.cream;
        R.add(ball(0.06 * f, 12, 8), 'matte', up, 0, 0.012, 0).add(tube([[0, 0.01, 0], [s * 0.012, -0.07, 0], [0, -0.14, 0.005]], [0.056 * f, 0.062 * f, 0.043 * f]), 'matte', up).add(tube([[0, -0.13, 0.005], [0, -0.17, 0.015], [0, -0.24, 0.03]], [0.045 * f, 0.054 * f, 0.036 * f]), 'matte', o.arms === 'sleeve' ? up : sk);
        if (o.arms === 'sleeve') R.add(lathe([[0.085, 0], [0.06, 0.09], [0.045, 0.13]], 12), 'matte', up, 0, -0.25, 0.025).add(ring(0.082, 0.011, 5, 14), o.trimCls || 'metal', o.trim || C.gold, 0, -0.245, 0.025, PI / 2);
        else R.add(lathe([[0.043 * f, 0], [0.058 * f, 0.085]], 10), 'matte', o.bracer || C.leatherD, 0, -0.235, 0.022).add(ring(0.055 * f, 0.007, 5, 12), 'metal', C.bronze, 0, -0.155, 0.02, PI / 2);
        R.add(box(0.075 * f, 0.07 * f, 0.08 * f, 0.026), 'matte', o.glove || sk, 0, -0.27, 0.037);
      }
    }
    // hode og hals
    if (o.face !== false) {
      R.on('head').add(cyl(0.055, 0.065, 0.08, 10), 'matte', sk, 0, -0.06, -0.01).add(ball(0.1, 16, 12), 'matte', sk, 0, 0.035, 0, 0, 0, 0, 0.9, 1.06, 0.96).add(box(0.1, 0.06, 0.07, 0.028), 'matte', sk, 0, -0.02, 0.045);
      R.add(cone(0.017, 0.05, 6), 'matte', sk, 0, 0.022, 0.1, -0.35).add(box(0.12, 0.018, 0.03, 0.008), 'matte', o.brow || C.leatherD, 0, 0.062, 0.083);
      S2(s => R.add(ball(0.014, 6, 5), 'matte', C.white, s * 0.036, 0.04, 0.086).add(ball(0.008, 5, 4), 'matte', 0x1a120c, s * 0.036, 0.039, 0.098));
    }
    return R;
  }
  // Skulderplate i lag med kant og nagler
  function pauldron(R, joint, s, m, trim, size = 1, spikes = 0, cls = 'metal') {
    R.on(joint);
    const r = 0.108 * size, tilt = -s * 0.42;
    R.add(dome(r, 0.52, 16, 7), cls, m, s * 0.012, 0.008, 0, 0, 0, tilt, 1.02, 0.7, 1.12).add(ring(r * 1.0, 0.0105 * size, 5, 18), 'metal', trim, s * 0.012, 0.006, 0, PI / 2, -tilt, 0, 1, 1.1, 1);
    for (let k = 0; k < 2; k++) R.add(lathe([[r * (0.86 - k * 0.12), 0], [r * (0.93 - k * 0.12), 0.012], [r * (0.88 - k * 0.12), 0.05]], 14), cls, k ? m : C.steelD, s * (0.004 - k * 0.004), -0.045 - k * 0.032, 0, 0, 0, tilt * 0.6, 0.92, 1, 1.02);
    R.add(ball(0.014 * size, 6, 5), 'metal', trim, s * 0.08 * size, 0.03 * size, 0.055 * size).add(ball(0.014 * size, 6, 5), 'metal', trim, s * 0.08 * size, 0.03 * size, -0.055 * size);
    for (let k = 0; k < spikes; k++) R.add(cone(0.024 * size, 0.1 * size, 7), 'metal', C.bone, s * (0.035 + k * 0.045), 0.1 * size - k * 0.03, 0, 0, 0, -s * (0.25 + k * 0.45));
  }
  // Våpenkjortel foran og bak i lagfarge, med gullkant og emblem
  function tabard(R, len = 0.3, w = 0.17, emblem = true) {
    const sh = [[-w / 2, 0], [-w / 2 * 1.12, -len * 0.82], [0, -len], [w / 2 * 1.12, -len * 0.82], [w / 2, 0]].reverse();
    R.on('body').add(plate(sh, 0.014, 0.008), 'team', C.W, 0, 0.37, 0.137, -0.1).add(plate(sh, 0.014, 0.008), 'team', C.W, 0, 0.37, -0.125, 0.1);
    const edge = [[-w / 2 * 1.06, -len * 0.78], [0, -len * 0.97], [w / 2 * 1.06, -len * 0.78]];
    R.add(tube(edge.map(p => [p[0], p[1], 0]), [0.009, 0.009], 5, 6), 'metal', C.gold, 0, 0.37, 0.149, -0.1);
    if (emblem) R.add(gem(0.032, 1.5), 'metal', C.gold, 0, 0.37 - len * 0.55, 0.156 + len * 0.055, 0, 0, 0, 1, 1, 0.35);
  }
  function cape(R, cls, hex, len = 0.56, w = 0.36) {
    const g = new T.PlaneGeometry(w, len, 8, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const f = 0.5 - p.getY(i) / len; p.setX(i, p.getX(i) * (0.72 + f * 0.5)); p.setZ(i, -f * f * 0.12 + Math.cos(p.getX(i) / w * 16) * 0.018 * f - 0.02); }
    g.computeVertexNormals(); const back = g.clone(), ix = back.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } back.computeVertexNormals();
    R.on('body').add(g, cls, hex, 0, 0.69 - len / 2, -0.12).add(back, cls, hex, 0, 0.69 - len / 2, -0.128);
  }
  // Slitt reisekappe: remser i ulik lengde med revne ender, lapper og en pelskrage
  const raggedCapeOf = (R, br) => raggedCape(R, br, true);
  function raggedCape(R, br = [0x5a3a20, 0x6b4727, 0x4b2f1a, 0x74502e], plain) {
    const len = [0.5, 0.58, 0.45, 0.6, 0.52, 0.62, 0.47, 0.56, 0.49];
    R.on('body');
    for (let k = 0; k < 9; k++) {
      const f = (k - 4) / 4, l = len[k], w = 0.036, e = 0.03 + (k % 3) * 0.02;
      const g = plate([[-w, 0], [-w * 1.5, -l * 0.6], [-w * 1.7, -l + e], [-w * 0.7, -l - 0.015], [-w * 0.2, -l + e * 1.5], [w * 0.5, -l - 0.03], [w * 0.9, -l + e * 0.8], [w * 1.7, -l + 0.01], [w * 1.5, -l * 0.6], [w, 0]].reverse(), 0.01, 0.005), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const q = -p.getY(i) / 0.6; p.setZ(i, p.getZ(i) - q * q * 0.13); p.setX(i, p.getX(i) + f * q * 0.05); } g.computeVertexNormals();
      R.add(g, 'matte', br[k % 4], f * 0.15, 0.69, -0.13 - (k % 2) * 0.014 + f * f * 0.03, 0, -f * 0.25, 0);
    }
    if (plain) return;
    for (const [x, y, a] of [[-0.06, 0.45, 0.3], [0.08, 0.34, -0.4]]) R.add(box(0.075, 0.07, 0.012, 0.005), 'matte', 0x8a6a42, x, y, -0.2 - (0.5 - y) * 0.2, 0.25, 0, a);
    for (let k = 0; k < 13; k++) { const a = (k - 6) * 0.3; R.add(plate(leafShape(0.045, 0.13), 0.014, 0.007), 'matte', k % 2 ? 0x8a6a48 : 0x5e432a, Math.sin(a) * 0.17, 0.735, -Math.cos(a) * 0.125, PI - 0.55 * Math.cos(a), 0, Math.sin(a) * 0.7); }
  }
  // Lang kappe som skjuler beina, med folder, bord og stola
  function robe(R, cls, hex, trim, w = 1) {
    const g = lathe([[0.235, 0], [0.215, 0.06], [0.17, 0.2], [0.135, 0.33]], 24), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), f = 1 + Math.cos(a * 8) * 0.07 * (1 - p.getY(i) / 0.33); p.setX(i, p.getX(i) * f * w); p.setZ(i, p.getZ(i) * f * 0.92); }
    g.computeVertexNormals();
    R.on('body').add(g, cls, hex, 0, 0.05, 0).add(ring(0.232 * w, 0.013, 5, 28), 'metal', trim, 0, 0.065, 0, PI / 2, 0, 0, 1, 0.92, 1);
  }
  const wire = (name, R, bodyJoint = 'body') => ({ name, R, bodyJoint });

  // ---------- Våpen (skaft langs +y, tegnes i leddet 'weapon') ----------
  function grip(R, len = 0.12, r = 0.017, y = 0) { R.add(cyl(r, r, len, 8), 'matte', C.leatherD, 0, y, 0); for (let k = 0; k < 4; k++) R.add(ring(r + 0.002, 0.005, 4, 8), 'matte', C.leather, 0, y - len / 2 + (k + 0.5) * len / 4, 0, PI / 2 + 0.3); }
  function sword(R) {
    grip(R, 0.11); R.add(ball(0.026, 8, 6), 'metal', C.gold, 0, -0.07, 0).add(plate(mirror([[0, -0.02], [0.09, 0.0], [0.105, 0.03], [0.04, 0.022], [0, 0.03]]), 0.03, 0.008), 'metal', C.gold, 0, 0.06, 0);
    R.add(plate(mirror([[0, 0], [0.036, 0], [0.04, 0.3], [0.033, 0.43], [0, 0.52]]), 0.008, 0.013), 'metal', 0xd9e0ea, 0, 0.08, 0).add(box(0.014, 0.36, 0.036, 0.005), 'metal', C.steelD, 0, 0.27, 0);
  }
  // Slayer: stor øks tegnet av etter kortbildet (Aron 24.12), med gull, rødt og steiner som på bildet. Omrissene er punkter i bildet (1254 x 1254 piksler),
  // og AX gjør dem om til våpenets mål: skaftet langs +y, eggen mot +x, hodet 0.62 over hånden.
  const AX = (pts, s = 0.00092, y0 = 0.62) => pts.map(([px, py]) => { const x = px - 730, y = py - 245; return [(x * 865 + y * 565) / 1033 * s, y0 + (x * 565 - y * 865) / 1033 * s]; });
  const AXE = {
    blade: [[700, 175], [780, 165], [845, 205], [915, 195], [960, 212], [1030, 190], [1090, 140], [1133, 58], [1185, 150], [1225, 325], [1180, 440], [1130, 550], [1000, 660], [870, 735], [745, 768], [790, 690], [808, 592], [868, 515], [860, 458], [808, 465], [780, 405], [700, 385]],
    core: [[760, 215], [900, 275], [1010, 318], [1120, 288], [1080, 400], [990, 500], [880, 607], [905, 480], [860, 360], [740, 345]],
    rune: [[828, 345], [885, 320], [960, 332], [992, 385], [1112, 298], [1050, 440], [890, 594], [960, 480], [955, 405], [920, 366]],
    back: [[700, 190], [650, 200], [575, 138], [500, 180], [430, 287], [500, 262], [558, 285], [575, 345], [640, 318], [690, 330]],
    top: [[700, 200], [712, 128], [685, 88], [780, 50], [893, 24], [855, 118], [835, 185], [780, 220]],
    plate: [[645, 205], [678, 168], [768, 165], [806, 290], [722, 350], [700, 440], [668, 432], [662, 300]]
  };
  const RED = 0xa8301f;
  function axeShaft(R, y0, y1, fit, wrap) {
    R.add(cyl(0.024, 0.027, y1 - y0, 8), 'matte', 0x4e3428, 0, (y0 + y1) / 2, 0);
    for (let k = 0; k < 6; k++) R.add(ring(0.029, 0.014, 4, 8), 'matte', wrap, 0, y0 + 0.13 + k * 0.05, 0, PI / 2 + (k % 2 ? 0.45 : 0.2));
    for (const y of [y0 + 0.055, y1 - 0.19, y1 - 0.09]) R.add(cyl(0.041, 0.041, 0.045, 8), 'metal', fit, 0, y, 0);
    R.add(plate(mirror([[0, -0.115], [0.035, -0.045], [0.062, 0.0], [0.03, 0.05], [0, 0.05]]), 0.03, 0.014), 'metal', 0x8b868c, 0, y0, 0);
    S2(s => R.add(gem(0.032, 1.5), 'matte', 0xc42c20, 0, y0 - 0.02, s * 0.028, 0, 0, 0, 1, 1, 0.5));
  }
  const ribbon = (R, y, hex, l = 1) => R.add(plate([[-0.03, 0], [0.03, 0], [0.05, -0.14], [0.025, -0.24], [0.07, -0.36], [0.03, -0.31], [-0.01, -0.26], [-0.045, -0.2], [-0.02, -0.1]].map(p => [p[0], p[1] * l]).reverse(), 0.01, 0.005, 3), 'matte', hex, 0.045, y, 0, 0.1, 0.5, 0.12);
  function battleAxe(R) {
    const G = 0xb98a4a, ST = 0xc4bab6, DK = 0x5d565c;
    axeShaft(R, -0.3, 0.6, G, RED); ribbon(R, 0.44, RED);
    R.add(plate(AX(AXE.back), 0.02, 0.014), 'metal', 0x9a9296).add(plate(AX(AXE.top), 0.02, 0.014), 'metal', 0xa9a1a4);
    R.add(plate(AX(AXE.blade), 0.014, 0.017), 'metal', ST).add(plate(AX(AXE.core), 0.044, 0.008), 'metal', DK).add(plate(AX(AXE.rune), 0.062, 0.006), 'matte', RED);
    R.add(plate(AX(AXE.plate), 0.07, 0.012), 'metal', G);
    S2(s => R.add(gem(0.046, 1.55), 'matte', 0xc42c20, 0.012, 0.63, s * 0.046, 0, 0, -0.12, 1, 1, 0.55));
  }
  // Med Execution: en større, tveegget øks i svart stål. Taggete egger, røde sprekker, pigg i toppen og en rød glødende stein. Beslagene er mørkt jern, ikke gull.
  function executionAxe(R) {
    const F = 0x4b464d, ST = 0xaaa3a8, DK = 0x2c282d, S = 0.00094, Y = 0.68, hot = 0xd02a18;
    axeShaft(R, -0.34, 0.7, F, 0x7d1f18); ribbon(R, 0.52, 0x8f241b, 1.15);
    const jag = [[700, 175], [780, 165], [845, 205], [915, 195], [960, 212], [1035, 185], [1095, 120], [1150, 10], [1190, 130], [1172, 165], [1235, 250], [1240, 335], [1192, 372], [1205, 455], [1140, 565], [1085, 560], [1050, 640], [910, 740], [872, 712], [830, 772], [700, 815], [775, 700], [808, 592], [868, 515], [860, 458], [808, 465], [780, 405], [700, 385]];
    S2(s => {
      const side = (pts, k) => { const L = AX(pts, S * k, Y).map(p => [p[0] * s, p[1]]); return s > 0 ? L : L.reverse(); }, k = s > 0 ? 1 : 0.75;
      R.add(plate(side(jag, k), 0.016, 0.019), 'metal', ST).add(plate(side(AXE.core, k * 1.04), 0.05, 0.009), 'metal', DK).add(plate(side(AXE.rune, k * 1.04), 0.07, 0.006), 'matte', hot);
    });
    R.add(plate(mirror([[0, 0], [0.05, 0.02], [0.035, 0.1], [0.055, 0.13], [0, 0.34]]), 0.022, 0.016), 'metal', ST, 0, Y + 0.06, 0);
    R.add(plate(mirror([[0, -0.13], [0.06, -0.06], [0.075, 0.03], [0.045, 0.11], [0, 0.13]]), 0.08, 0.013), 'metal', F, 0, Y, 0);
    S2(s => R.add(gem(0.042, 1.5), 'glow', 0xff3a22, 0, Y, s * 0.046, 0, 0, 0, 1, 1, 0.55));
  }
  function axe(R) {
    R.add(cyl(0.019, 0.022, 0.6, 8), 'matte', C.wood, 0, 0.16, 0); for (let k = 0; k < 5; k++) R.add(ring(0.024, 0.007, 4, 8), 'matte', C.red, 0, -0.06 + k * 0.028, 0, PI / 2 + 0.35);
    R.add(cone(0.026, 0.07, 6), 'metal', C.steelD, 0, 0.49, 0).add(box(0.05, 0.12, 0.05, 0.012), 'metal', C.iron, 0, 0.39, 0).add(cone(0.028, 0.11, 6), 'metal', C.steelD, 0, 0.39, -0.07, -PI / 2);
    R.add(plate([[0.02, -0.045], [0.1, -0.09], [0.15, -0.15], [0.205, -0.03], [0.205, 0.05], [0.16, 0.15], [0.09, 0.07], [0.02, 0.045]], 0.014, 0.014), 'metal', C.steel, 0, 0.39, 0, 0, -PI / 2);
  }
  // up: stor hvit langbue med gull og blader (Piercing Arrows). K = hvor mye lengre buen er; bowAnim i game.js bruker samme tall (userData.bowK)
  const LONGBOW = 1.932;
  function bow(R, up) {
    // buen står på tvers av siktelinjen, strengen inn mot kroppen
    const K = up ? LONGBOW : 1, w = up ? 1.44 : 1;
    const arc = s => tube([[0, 0, 0.05], [0, s * 0.13 * K, 0.065 * w], [0, s * 0.27 * K, 0.01], [0, s * 0.34 * K, -0.05], [0, s * 0.39 * K, up ? 0.0 : -0.03]], [0.021 * w, 0.021 * w, 0.017 * w, 0.009], 7, 14);
    S2(s => R.add(arc(s), 'matte', up ? 0xffffff : C.wood, 0, 0, 0, 0, 0, 0, 1, 1, 1, up ? { grad: 0.06 } : {})   // oppgradert: helt hvit (Aron 23.12)
      .add(box(0.036 * w, 0.05 * w, 0.045 * w, 0.01), up ? 'matte' : 'metal', up ? 0xffffff : C.steelD, 0, s * 0.16 * K, 0.062, -s * 0.15).add(cone(0.014 * w, 0.05 * w, 6), up ? 'matte' : 'metal', up ? 0xffffff : C.steel, 0, s * 0.39 * K, up ? 0.01 : -0.03, s > 0 ? 0.5 : PI - 0.5));
    for (let k = 0; k < 5; k++) R.add(ring(0.022 * w, 0.007, 4, 8), 'matte', up ? 0xffffff : C.red, 0, -0.045 + k * 0.022, 0.053, PI / 2);
    // strengen er to løse biter (øvre og nedre), og pila er et eget ledd, så bowAnim i game.js kan spenne buen
    for (const [n, s] of [['strT', 1], ['strB', -1]]) R.joint(n, 'weapon', 0, s * 0.37 * K, -0.04).add(cyl(0.0045, 0.0045, 0.08, 5), 'matte', C.white, 0, -0.04, 0);
    R.joint('arrow', 'weapon', 0, 0, -0.1).add(cyl(0.008, 0.008, 0.46, 6), 'matte', C.cream, 0, 0, 0.23, PI / 2).add(cone(0.022, 0.07, 5), 'metal', up ? C.gold : C.steel, 0, 0, 0.49, PI / 2);
    for (let k = 0; k < 3; k++) R.add(plate(leafShape(0.022, 0.08), 0.006, 0.003), 'matte', k ? C.white : C.red, 0, 0, 0.02, PI / 2, 0, k * 2.094);
  }
  function crossbow(R) {
    // peker mot +z. Grepet er i (0, 0, 0), kolben bak og selve buen foran. Strengen (strT/strB) og bolten (arrow) er egne ledd, så xbowAnim i game.js kan spenne den
    R.add(box(0.05, 0.06, 0.52, 0.014), 'matte', C.wood, 0, 0.02, 0.1).add(box(0.05, 0.1, 0.17, 0.02, 0.85), 'matte', C.woodD, 0, -0.005, -0.21, 0.12).add(box(0.054, 0.12, 0.022, 0.006), 'metal', C.steelD, 0, -0.012, -0.295, 0.12)
      .add(box(0.026, 0.012, 0.4, 0.004), 'metal', C.steelD, 0, 0.053, 0.14).add(tube([[0, -0.01, -0.02], [0, -0.065, 0.0], [0, -0.055, 0.07]], [0.008, 0.008, 0.006], 5, 8), 'metal', C.iron)
      .add(cyl(0.022, 0.022, 0.06, 10), 'metal', C.bronze, 0, 0.045, -0.02, 0, 0, PI / 2).add(box(0.066, 0.075, 0.06, 0.012), 'metal', C.steelD, 0, 0.02, 0.33).add(ring(0.045, 0.009, 5, 14), 'metal', C.iron, 0, 0.0, 0.41);
    for (const z of [0.12, 0.24]) R.add(box(0.058, 0.066, 0.02, 0.005), 'metal', C.bronze, 0, 0.02, z);
    S2(s => R.add(tube([[0, 0.035, 0.34], [s * 0.12, 0.035, 0.335], [s * 0.24, 0.035, 0.27], [s * 0.33, 0.035, 0.17]], [0.026, 0.024, 0.018, 0.01], 7, 14), 'metal', C.steel).add(ball(0.016, 7, 5), 'metal', C.bronze, s * 0.33, 0.035, 0.17));
    for (const [n, s] of [['strT', 1], ['strB', -1]]) R.joint(n, 'weapon', s * 0.33, 0.05, 0.17).add(cyl(0.006, 0.006, 0.08, 5), 'matte', C.white, 0, -0.04, 0);
    R.joint('arrow', 'weapon', 0, 0.07, 0).add(cyl(0.011, 0.011, 0.36, 6), 'matte', C.cream, 0, 0, 0.18, PI / 2).add(cone(0.026, 0.08, 5), 'metal', C.steel, 0, 0, 0.39, PI / 2);
    for (let k = 0; k < 3; k++) R.add(plate(leafShape(0.024, 0.08), 0.006, 0.003), 'matte', C.red, 0, 0, 0.02, PI / 2, 0, k * 2.094);
  }
  // Marksman med Tipped Arrows: tung arbalest i svart og grått stål med doble buearmer, kikkert og grove bolter. Strengen har samme mål som på den vanlige.
  function arbalest(R) {
    const K = 0x33363e;
    R.add(box(0.062, 0.075, 0.56, 0.016), 'matte', 0x3b2416, 0, 0.012, 0.1).add(box(0.06, 0.12, 0.13, 0.022, 0.85), 'matte', 0x3b2416, 0, -0.008, -0.165, 0.1).add(box(0.066, 0.135, 0.024, 0.006), 'metal', C.gold, 0, -0.014, -0.235, 0.1)
      .add(box(0.032, 0.014, 0.44, 0.004), 'metal', C.steel, 0, 0.055, 0.15).add(tube([[0, -0.01, -0.02], [0, -0.075, 0.0], [0, -0.062, 0.08]], [0.01, 0.01, 0.007], 5, 8), 'metal', C.gold)
      .add(cyl(0.028, 0.028, 0.08, 10), 'metal', C.gold, 0, 0.045, -0.02, 0, 0, PI / 2).add(box(0.09, 0.1, 0.085, 0.016), 'metal', K, 0, 0.02, 0.35);
    // kikkert på en liten bro
    R.add(cyl(0.022, 0.022, 0.17, 12), 'metal', K, 0.045, 0.125, 0.0, PI / 2).add(cyl(0.029, 0.024, 0.04, 12), 'metal', C.gold, 0.045, 0.125, 0.09, PI / 2).add(cyl(0.02, 0.02, 0.012, 10), 'metal', C.steel, 0.045, 0.125, 0.112, PI / 2).add(box(0.014, 0.08, 0.03, 0.004), 'metal', K, 0.045, 0.08, 0.0);
    // doble stålarmer, glatte uten pigger og blader (Aron 23.12)
    S2(s => {
      R.add(tube([[0, 0.035, 0.36], [s * 0.12, 0.035, 0.37], [s * 0.25, 0.035, 0.3], [s * 0.33, 0.035, 0.17]], [0.036, 0.034, 0.026, 0.013], 7, 14), 'metal', K).add(tube([[s * 0.03, 0.02, 0.41], [s * 0.15, 0.02, 0.42], [s * 0.29, 0.03, 0.33], [s * 0.4, 0.035, 0.22]], [0.024, 0.024, 0.017, 0.004], 7, 14), 'metal', C.gold);
    });
    for (const [n, s] of [['strT', 1], ['strB', -1]]) R.joint(n, 'weapon', s * 0.33, 0.05, 0.17).add(cyl(0.008, 0.008, 0.08, 5), 'matte', C.white, 0, -0.04, 0);
    R.joint('arrow', 'weapon', 0, 0.078, 0).add(cyl(0.02, 0.02, 0.42, 8), 'matte', 0x4a2d1a, 0, 0, 0.21, PI / 2).add(cone(0.05, 0.15, 4), 'metal', 0xdfe6ee, 0, 0, 0.48, PI / 2).add(ring(0.022, 0.008, 5, 10), 'metal', C.gold, 0, 0, 0.4);
    for (let k = 0; k < 3; k++) R.add(plate(leafShape(0.045, 0.14), 0.008, 0.004), 'matte', 0xc8301f, 0, 0, 0.0, PI / 2, 0, k * 2.094);
  }
  // Mange tynne ringer langs en kurve: riller på horn, viklinger på skaft
  // Pit Fiend-horn som på kortet: en C av mørkerød stein
  function lavaHorn(R, s) {
    const pts = [[0.075, 0.075, 0.02], [0.185, 0.05, 0.0], [0.285, 0.115, -0.01], [0.315, 0.235, 0.0], [0.265, 0.34, 0.035], [0.2, 0.425, 0.075]].map(q => [q[0] * s, q[1], q[2]]), rad = [0.05, 0.058, 0.06, 0.05, 0.034, 0.004];
    // roligere (Aron 23.12): glatt, mørkt horn med noen få riller, to tynne oransje ringer ved roten og tre små tagger
    R.add(tube(pts, rad, 9, 28), 'matte', 0x431812, 0, 0, 0, 0, 0, 0, 1, 1, 1, { tip: 0x5a2118 });
    ridges(R, pts, rad, 'matte', 0x34120f, 7, 0.007, 0.12, 0.8); ridges(R, pts, rad.map(q => q * 0.985), 'matte', 0xb8481a, 2, 0.0045, 0.18, 0.32);
    for (const [x, y, l, a] of [[0.29, 0.07, 0.07, 2.2], [0.365, 0.16, 0.075, 1.75], [0.355, 0.275, 0.06, 1.2]]) R.add(cone(0.02, l, 5), 'matte', 0x34120f, s * x, y, 0, 0, 0, -s * a);
  }
  function ridges(R, points, radii, cls, hex, n, t = 0.006, from = 0.06, to = 0.8) {
    const cv = new T.CatmullRomCurve3(points.map(p => new V3(...p))), up = new V3(0, 0, 1);
    for (let k = 0; k < n; k++) { const f = from + (to - from) * k / (n - 1), c = cv.getPointAt(f), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(up, cv.getTangentAt(f))), q = f * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(q)), rr = radii[i] + (radii[i + 1] - radii[i]) * (q - i); R.add(ring(rr, t, 5, 12), cls, hex, c.x, c.y, c.z, e.x, e.y, e.z); }
  }
  const shaft = (R, hex, cls = 'matte') => { R.add(cyl(0.018, 0.021, 0.98, 8), cls, hex, 0, 0.13, 0).add(cone(0.024, 0.08, 7), 'metal', C.bronze, 0, -0.39, 0, PI); };
  function crossStaff(R) {
    shaft(R, C.woodD); R.add(ring(0.025, 0.009, 5, 10), 'metal', C.gold, 0, 0.48, 0, PI / 2).add(ring(0.024, 0.008, 5, 10), 'metal', C.gold, 0, 0.1, 0, PI / 2);
    const arm = mirror([[0, 0], [0.018, 0], [0.026, 0.09], [0.045, 0.115], [0, 0.15]]);
    for (let k = 0; k < 4; k++) R.add(plate(arm, 0.02, 0.01), 'metal', k % 2 ? C.steel : C.white, 0, 0.66, 0, 0, 0, k * PI / 2, k === 2 ? 1.15 : 1);
    R.add(ring(0.085, 0.01, 5, 20), 'metal', C.gold, 0, 0.66, 0).add(gem(0.034, 1), 'glow', 0xffe08a, 0, 0.66, 0.012);
  }
  function arcaneStaff(R) {
    // Archmage: gullkrone av fire kløer rundt en svevende fiolett krystall (ingen blå detaljer, Aron 23.12)
    shaft(R, 0x3a3248); for (let k = 0; k < 4; k++) R.add(ring(0.023, 0.008, 5, 10), 'metal', C.gold, 0, -0.2 + k * 0.17, 0, PI / 2 + (k % 2 ? 0.35 : 0));
    R.add(gem(0.055, 1.3), 'metal', C.gold, 0, 0.57, 0);
    const claw = plate([[0, 0], [0.09, 0.02], [0.15, 0.12], [0.14, 0.22], [0.09, 0.3], [0.1, 0.2], [0.08, 0.12], [0.03, 0.07]], 0.022, 0.011);
    S2(s => R.add(claw, 'metal', C.gold, 0, 0.55, 0, 0, s > 0 ? 0 : PI, 0)); S2(s => R.add(claw, 'metal', C.bronze, 0, 0.56, 0, 0, s * PI / 2, 0, 0.75));
  }
  // Field Priest med Holy Ward: høy, hvit solstav med strålekrans, vinger og en stor lysende stein
  function sunStaff(R) {
    R.add(cyl(0.021, 0.024, 1.12, 10), 'matte', 0xf2ecdc, 0, 0.13, 0).add(cone(0.032, 0.12, 8), 'metal', C.gold, 0, -0.47, 0, PI);
    for (let k = 0; k < 9; k++) R.add(ring(0.025, 0.007, 4, 10), 'metal', C.gold, 0, 0.12 + k * 0.05, 0, PI / 2 + 0.45);
    R.add(ball(0.045, 10, 8), 'metal', C.gold, 0, 0.62, 0).add(cone(0.05, 0.08, 8), 'metal', C.gold, 0, 0.57, 0, PI);
    S2(s => { for (let k = 0; k < 4; k++) R.add(plate(featherShape(0.06, 0.24 - k * 0.035), 0.012, 0.006), 'matte', 0xfbf7ec, s * 0.03, 0.62 - k * 0.022, 0, 0, 0, -s * (0.75 + k * 0.3), 1, 1, 1, { tip: C.gold, grad: 0.1 }); });
    const y = 0.84; for (let k = 0; k < 16; k++) { const a = k * PI / 8, big = k % 2 === 0; R.add(plate(mirror([[0, 0], [big ? 0.024 : 0.015, 0.012], [0, k === 0 ? 0.17 : big ? 0.115 : 0.065]]), 0.012, 0.007), 'metal', C.gold, Math.sin(a) * 0.135, y + Math.cos(a) * 0.135, 0, 0, 0, -a); }
    R.add(ring(0.13, 0.02, 6, 26), 'metal', C.gold, 0, y, 0).add(ring(0.098, 0.009, 5, 22), 'glow', 0xffe08a, 0, y, 0);
    for (let k = 0; k < 4; k++) R.add(plate(mirror([[0, 0.03], [0.014, 0.03], [0.026, 0.1], [0, 0.125]]), 0.018, 0.008), 'metal', C.white, 0, y, 0, 0, 0, k * PI / 2);
    S2(s => R.add(plate([[-0.02, 0], [0.02, 0], [0.028, -0.24], [0, -0.2], [-0.026, -0.27]].reverse(), 0.008, 0.004), 'matte', C.red, s * 0.05, 0.56, 0.01, 0.1, 0, s * 0.22));
  }
  // Archmage med Arcane Beam: sølvhvit stav der lyset svever fritt mellom fire sølvkløer (krystallene rundt er leddet 'orbit')
  function starStaff(R) {
    const SI = 0xe4e4ea; shaft(R, 0xeeedf0); for (let k = 0; k < 5; k++) R.add(ring(0.024, 0.008, 5, 10), 'metal', SI, 0, -0.24 + k * 0.15, 0, PI / 2 + (k % 2 ? 0.4 : -0.2));
    for (const [y, r] of [[-0.05, 0.02], [0.25, 0.022], [0.44, 0.026]]) R.add(gem(r, 1.6), 'glow', 0xf2ecfe, 0, y, 0.022, 0, 0, 0, 1, 1, 0.7);
    R.add(lathe([[0.022, 0], [0.06, 0.05], [0.075, 0.085], [0.05, 0.1], [0, 0.09]], 14), 'metal', SI, 0, 0.5, 0);
    const claw = plate([[0.02, 0], [0.12, 0.04], [0.2, 0.16], [0.2, 0.3], [0.12, 0.44], [0.145, 0.3], [0.125, 0.18], [0.05, 0.08]], 0.02, 0.012);
    for (let k = 0; k < 4; k++) R.add(claw, 'metal', k % 2 ? 0xa8a6b4 : SI, 0, 0.55, 0, 0, k * PI / 2 + PI / 4, 0, k % 2 ? 0.85 : 1);
  }
  function druidStaff(R) {
    // vridd grein som krøller seg rundt en grønn krystall, med blader
    R.add(tube([[0, -0.36, 0], [0.012, -0.1, 0.01], [-0.012, 0.2, 0], [0.01, 0.44, 0], [0.09, 0.58, 0], [0.09, 0.72, 0], [0, 0.79, 0], [-0.08, 0.72, 0], [-0.05, 0.63, 0]], [0.016, 0.022, 0.022, 0.024, 0.024, 0.02, 0.014, 0.008], 7, 34), 'matte', C.wood);
    R.add(tube([[0, 0.3, 0.02], [0.02, 0.4, -0.02], [-0.02, 0.5, 0.01], [-0.06, 0.56, 0.02]], [0.01, 0.012, 0.004], 5, 10), 'matte', C.bark);
    for (const [x, y, a] of [[0.12, 0.62, -1.1], [0.1, 0.78, -0.5], [-0.06, 0.8, 0.7], [-0.03, 0.46, 1.4], [0.04, 0.34, -1.6]]) R.add(plate(leafShape(0.03, 0.09), 0.006, 0.004), 'matte', C.leaf, x, y, 0.01, 0.3, 0, a);
    R.add(gem(0.045, 1.35), 'glow', 0x66ff4a, 0.01, 0.68, 0);
  }
  function flail(R) {
    grip(R, 0.16, 0.02); R.add(cyl(0.018, 0.018, 0.2, 8), 'matte', C.woodD, 0, 0.17, 0).add(cyl(0.032, 0.024, 0.06, 8), 'metal', C.iron, 0, 0.28, 0).add(ball(0.028, 8, 6), 'metal', C.bronze, 0, -0.09, 0);
    R.joint('chain', 'weapon', 0, 0.31, 0); for (let k = 0; k < 5; k++) R.add(ring(0.022, 0.0075, 5, 9), 'metal', C.steelD, 0, 0.018 + k * 0.034, 0, 0, k % 2 * PI / 2, 0, 0.8, 1.15, 1);
    R.add(ball(0.082, 14, 10), 'metal', C.black, 0, 0.255, 0).add(ring(0.084, 0.012, 5, 18), 'metal', C.iron, 0, 0.255, 0, PI / 2);
    const up = new V3(0, 1, 0); for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.6, 0.6, 0.6], [-0.6, 0.6, 0.6], [0.6, 0.6, -0.6], [-0.6, 0.6, -0.6], [0.6, -0.6, 0.6], [-0.6, -0.6, 0.6], [0.6, -0.6, -0.6], [-0.6, -0.6, -0.6]]) { const v = new V3(...d).normalize(), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(up, v)); R.add(cone(0.02, 0.075, 6), 'metal', C.steel, v.x * 0.105, 0.255 + v.y * 0.105, v.z * 0.105, e.x, e.y, e.z); }
  }
  function club(R) {
    // som på kortet: knudrete trestamme med steinpigger, jernbånd, rødt tøy og surret håndtak
    R.add(tube([[0, -0.16, 0], [0, 0.08, 0], [0.01, 0.26, 0], [-0.01, 0.46, 0.01], [0, 0.63, 0]], [0.036, 0.032, 0.07, 0.115, 0.1, 0.02], 9, 14), 'matte', C.wood);
    for (let k = 0; k < 5; k++) R.add(tube([[Math.cos(k * 1.26) * 0.06, 0.2, Math.sin(k * 1.26) * 0.06], [Math.cos(k * 1.26 + 0.3) * 0.112, 0.42, Math.sin(k * 1.26 + 0.3) * 0.112], [Math.cos(k * 1.26) * 0.075, 0.6, Math.sin(k * 1.26) * 0.075]], [0.014, 0.02, 0.012], 5, 6), 'matte', C.woodD);
    for (let k = 0; k < 5; k++) R.add(ring(0.037, 0.011, 5, 10), 'matte', C.cream, 0, -0.1 + k * 0.036, 0, PI / 2 + (k % 2 ? 0.25 : -0.2));
    R.add(cyl(0.085, 0.068, 0.05, 12), 'metal', C.iron, 0, 0.27, 0).add(cyl(0.119, 0.121, 0.07, 14), 'matte', C.red, 0, 0.5, 0, 0.12).add(plate([[-0.03, 0], [0.03, 0], [0.025, -0.13], [0, -0.17], [-0.02, -0.1]], 0.008, 0.004), 'matte', C.red, 0.02, 0.48, 0.125, -0.1);
    for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.3, y = 0.36 + (k % 3) * 0.095; R.add(cone(0.032, 0.13, 6), 'matte', C.bone, Math.cos(a) * 0.14, y, Math.sin(a) * 0.14, Math.sin(a) * PI / 2, 0, -Math.cos(a) * PI / 2); }
    R.add(cone(0.036, 0.14, 6), 'matte', C.bone, 0.03, 0.68, 0, 0, 0, -0.25);
  }
  // Ogre med Earthshaker: jernskodd klubbe med store stålpigger, kjetting og en kampestein i toppen
  function warClub(R) {
    R.add(tube([[0, -0.2, 0], [0, 0.08, 0], [0.01, 0.26, 0], [-0.01, 0.5, 0.01], [0, 0.72, 0]], [0.04, 0.036, 0.085, 0.15, 0.13], 10, 14), 'matte', 0x3f281a).add(ball(0.055, 10, 8), 'metal', C.iron, 0, -0.21, 0);
    for (let k = 0; k < 6; k++) R.add(ring(0.041, 0.012, 5, 10), 'matte', k % 2 ? C.red : C.leather, 0, -0.14 + k * 0.036, 0, PI / 2 + (k % 2 ? 0.25 : -0.2));
    for (const [y, a, b] of [[0.27, 0.115, 0.1], [0.45, 0.165, 0.155], [0.64, 0.162, 0.168]]) R.add(cyl(a, b, 0.075, 14), 'metal', C.iron, 0, y, 0);
    for (let k = 0; k < 4; k++) R.add(box(0.05, 0.44, 0.03, 0.008), 'metal', C.black, Math.sin(k * PI / 2 + 0.78) * 0.145, 0.46, Math.cos(k * PI / 2 + 0.78) * 0.145, 0.12, k * PI / 2 + 0.78, 0);
    const spike = (a, y, len, w) => R.add(cone(w, len, 6), 'metal', 0xc9d0d8, Math.cos(a) * (0.15 + len / 2), y, Math.sin(a) * (0.15 + len / 2), Math.sin(a) * PI / 2, 0, -Math.cos(a) * PI / 2).add(cyl(w * 1.25, w * 1.25, 0.03, 8), 'metal', C.black, Math.cos(a) * 0.165, y, Math.sin(a) * 0.165, Math.sin(a) * PI / 2, 0, -Math.cos(a) * PI / 2);
    for (let k = 0; k < 6; k++) { spike(k * PI / 3, 0.64, 0.2, 0.042); spike(k * PI / 3 + PI / 6, 0.45, 0.17, 0.038); }
    R.add(rock(0.165, 7, 1), 'matte', 0x6d6a66, 0, 0.77, 0, 0, 0, 0, 1, 0.8, 1).add(cone(0.05, 0.22, 7), 'metal', 0xc9d0d8, 0, 0.96, 0);
    for (let k = 0; k < 12; k++) { const a = k * 0.62; R.add(ring(0.022, 0.0075, 4, 8), 'metal', C.steel, Math.cos(a) * 0.135, 0.31 + k * 0.007, Math.sin(a) * 0.135, k % 2 ? PI / 2 : 0, -a, 0, 1, 1.3, 1); }
    // hodeskalle bundet fast under piggene
    R.add(ball(0.056, 10, 8), 'matte', C.bone, 0, 0.35, 0.145, 0, 0, 0, 1, 1.05, 0.8).add(box(0.055, 0.035, 0.035, 0.01), 'matte', C.bone, 0, 0.3, 0.155); S2(s => R.add(ball(0.015, 6, 5), 'matte', 0x120c08, s * 0.021, 0.352, 0.182));
  }
  // Shieldbearer med Shield Wall
  function towerShield(R) {   // rektangulært, i rent stål, 15 % større enn det vanlige skjoldet (Aron 23.12)
    const w = 0.172, h = 0.26, z = x => -x * x * 1.1, o = mirror([[0, -h], [w * 0.5, -h], [w - 0.012, -h], [w, -h + 0.012], [w, 0], [w, h - 0.012], [w - 0.012, h], [w * 0.5, h], [0, h]]);
    R.add(plate(o, 0.034, 0.016, 1.1), 'metal', 0x7d8692).add(plate(o.map(p => [p[0] * 0.84, p[1] * 0.88]), 0.054, 0.01, 1.1), 'metal', 0xc3cbd6, 0, 0, 0.008);
    for (const y of [-h, h]) R.add(tube([[-w, y, z(w) + 0.022], [-w / 2, y, z(w / 2) + 0.022], [0, y, 0.022], [w / 2, y, z(w / 2) + 0.022], [w, y, z(w) + 0.022]], [0.013, 0.013], 5, 12), 'metal', 0x6b7480);
    S2(s => R.add(cyl(0.013, 0.013, h * 2, 6), 'metal', 0x6b7480, s * w, 0, z(w) + 0.022));
    R.add(box(0.03, h * 1.75, 0.022, 0.006), 'metal', 0x6b7480, 0, 0, 0.042); for (const y of [-0.125, 0.125]) R.add(tube([[-w * 0.84, y, z(w * 0.84) + 0.036], [0, y, 0.042], [w * 0.84, y, z(w * 0.84) + 0.036]], [0.012, 0.012], 5, 10), 'metal', 0x6b7480);
    R.add(dome(0.06, 0.5, 16, 6), 'metal', 0xe4eaf2, 0, 0, 0.04, PI / 2, 0, 0, 1, 0.75, 1).add(ring(0.061, 0.01, 5, 20), 'metal', 0x59616c, 0, 0, 0.044);
    for (const [x, y] of [[0.155, 0.235], [0.155, 0], [0.155, -0.235], [0.075, 0.235], [0.075, -0.235]]) S2(s => R.add(ball(0.0115, 6, 5), 'metal', 0xe4eaf2, s * x, y, 0.04 + z(x)));
  }
  // Skjold i lagfarge med tykk stålkant, nagler og midtbule. Tegnes i leddet 'shield'.
  function shieldPlate(R, m, trim, emblem) {
    const o = mirror([[0, -0.29], [0.1, -0.2], [0.175, -0.04], [0.185, 0.17], [0.1, 0.2], [0, 0.245]]), inn = o.map(p => [p[0] * 0.78, p[1] * 0.8]);
    R.add(plate(o, 0.03, 0.02, 1.1), 'metal', m).add(plate(inn, 0.05, 0.008, 1.1), 'team', C.W, 0, 0.0, 0.012);
    for (const [x, y] of [[0, 0.22], [0.09, 0.183], [0.165, 0.13], [0.16, -0.02], [0.115, -0.14], [0.04, -0.235]]) S2(s => R.add(ball(0.0135, 6, 5), 'metal', C.steelD, s * x, y, 0.036 - x * x * 1.1));
    if (emblem === 'flame') R.add(plate([[0, -0.13], [0.06, -0.08], [0.07, 0], [0.04, -0.01], [0.045, 0.09], [0.015, 0.04], [0, 0.15], [-0.02, 0.04], [-0.05, 0.08], [-0.035, -0.01], [-0.07, 0.01], [-0.055, -0.08]], 0.01, 0.006), 'glow', 0xff6a18, 0, -0.02, 0.05);
    else R.add(dome(0.066, 0.5, 14, 6), 'metal', m, 0, 0, 0.034, PI / 2, 0, 0, 1, 0.8, 1).add(ring(0.066, 0.011, 5, 18), 'metal', trim, 0, 0, 0.036).add(ball(0.02, 8, 6), 'metal', trim, 0, 0, 0.09);
    S2(s => R.add(box(0.014, 0.12, 0.014, 0.004), 'metal', trim, 0, s * 0.128, 0.046));
  }
  // Lukket hjelm med visir og gullkant. Fjærbusken er i lagfarge.
  function greatHelm(R, m, trim, plume = true) {
    R.on('head').add(lathe([[0.105, 0], [0.118, 0.05], [0.12, 0.12], [0.1, 0.185], [0.055, 0.22], [0, 0.232]], 18), 'metal', m, 0, -0.055, 0, 0, 0, 0, 0.95, 1, 1.08).add(cyl(0.08, 0.1, 0.05, 14), 'metal', C.steelD, 0, -0.07, -0.005);
    R.add(plate(mirror([[0, -0.1], [0.05, -0.085], [0.085, 0], [0.08, 0.025], [0.02, 0.012], [0.013, -0.05], [0, -0.05]]), 0.018, 0.01, 3), 'metal', m, 0, 0.02, 0.135).add(box(0.16, 0.03, 0.05, 0.008), 'matte', 0x0c0908, 0, 0.055, 0.1);
    R.add(ring(0.119, 0.0105, 5, 22), 'metal', trim, 0, 0.082, 0, PI / 2, 0, 0, 0.96, 1.09, 1).add(tube([[0, 0.08, 0.133], [0, 0.15, 0.1], [0, 0.182, 0.02], [0, 0.15, -0.09]], [0.013, 0.012], 5, 12), 'metal', trim).add(box(0.024, 0.075, 0.03, 0.008), 'metal', trim, 0, 0.05, 0.135);
    if (plume) { R.add(cyl(0.018, 0.028, 0.06, 8), 'metal', trim, 0, 0.2, -0.02); R.add(tube([[0, 0.21, -0.01], [0, 0.3, -0.04], [0, 0.31, -0.14], [0, 0.2, -0.22], [0, 0.07, -0.22]], [0.02, 0.05, 0.062, 0.05, 0.012], 8, 18), 'team', C.W); }
  }

  // ---------- Figurene ----------
  const DEF = {};
  // up: figuren slik den ser ut når abilityen er kjøpt (Aron 23.12). Se models nederst.
  DEF.shieldbearer = up => {
    const R = human({ legs: 'plate', torso: 'plate', arms: 'plate', face: false, map: { [C.gold]: 0x7b828c } });   // grå detaljer i stedet for gull (Aron 23.12)
    greatHelm(R, C.steel, C.gold, false); R.cloth = 0x5c5852; tabard(R); cape(R, 'matte', 0x7f7d79, 0.54, 0.38);   // ingen blåfarger (Aron 23.12): grå kjortel, skjold i tre som på kortet
    pauldron(R, 'armR', 1, C.steel, C.gold, 1.05); pauldron(R, 'armL', -1, C.steel, C.gold, 1.05);
    R.on('weapon'); sword(R); R.joints.weapon.r = [PI / 2.3, 0, 0];
    if (up) { R.joint('shield', 'body', -0.265, 0.46, 0.215, 0, -0.25, 0, 1.288); towerShield(R); }
    else { R.joint('shield', 'body', -0.26, 0.45, 0.2, 0, -0.25, 0, 1.12); R.cloth = 0x7d4f2a; shieldPlate(R, C.steel, C.gold); }
    return { R, anim: 'sword' };
  };
  DEF.crossbowman = up => {
    const CL = 0x1f4526;   // mørkegrønn hette og kappe
    const R = human({ torso: 'leather', arms: 'leather', sleeve: 0x4f5a34, pants: 0x4a4028, trim: C.bronze, glove: C.leather });
    // hette og kappe i lagfarge
    R.on('head').add(lathe([[0.135, 0], [0.128, 0.08], [0.122, 0.16], [0.075, 0.225], [0, 0.25]], 16), 'matte', CL, 0, -0.07, -0.022, -0.12, 0, 0, 0.98, 1, 1.02).add(ball(0.082, 12, 9), 'matte', C.skin, 0, 0.025, 0.05).add(tube([[0, 0.16, -0.06], [0, 0.17, -0.13], [0, 0.11, -0.19]], [0.06, 0.036, 0.005], 7, 8), 'matte', CL);
    R.add(ring(0.092, 0.017, 6, 18), 'matte', CL, 0, 0.03, 0.077, -0.1, 0, 0, 0.95, 1.12, 1).add(ball(0.078, 12, 7), 'matte', CL, 0, -0.032, 0.058, 0, 0, 0, 1, 0.62, 1.02);
    S2(s => R.add(ball(0.0155, 8, 6), 'matte', C.white, s * 0.031, 0.04, 0.12).add(ball(0.009, 6, 5), 'matte', 0x24401c, s * 0.03, 0.039, 0.132).add(box(0.046, 0.012, 0.016, 0.004), 'matte', 0x5a3416, s * 0.032, 0.063, 0.122, 0, 0, s * 0.16)); R.add(cone(0.014, 0.045, 5), 'matte', C.skin, 0, 0.018, 0.137, -0.35);
    R.on('body').add(ring(0.105, 0.045, 7, 18), 'matte', CL, 0, 0.675, -0.005, PI / 2, 0, 0, 1.25, 0.95, 0.9); cape(R, 'matte', CL, 0.56, 0.4);
    // kogger med piler, reim, vesker og kniv
    R.on('body').add(cyl(0.056, 0.046, 0.34, 10), 'matte', C.leather, -0.09, 0.56, -0.2, 0, 0, 0.4).add(ring(0.057, 0.01, 5, 12), 'metal', C.bronze, -0.152, 0.71, -0.2, PI / 2, -0.4, 0);
    for (let k = 0; k < 5; k++) { const a = k * 1.26, x = -0.175 + Math.cos(a) * 0.026, z = -0.2 + Math.sin(a) * 0.026; R.add(cyl(0.006, 0.006, 0.14, 5), 'matte', C.cream, x, 0.77, z, 0, 0, 0.4).add(plate(leafShape(0.02, 0.07), 0.006, 0.003), 'matte', k % 2 ? C.red : C.white, x - 0.022, 0.8, z, 0, a, 0.4); }
    R.add(tube([[-0.13, 0.67, 0.06], [0, 0.55, 0.15], [0.13, 0.4, 0.09]], [0.016, 0.016], 5, 10), 'matte', C.leatherD); S2(s => R.add(box(0.07, 0.07, 0.045, 0.015), 'matte', C.leather, s * 0.11, 0.34, 0.1, 0, s * 0.6));
    pauldron(R, 'armL', -1, C.leather, C.bronze, 0.92, 0, 'matte');
    R.on('weapon'); bow(R, up); R.joints.weapon.r = [0, 0, 0]; R.joints.weapon.p = [0, 0, 0.02]; R.joints.armR.r = [-1.15, 0, 0]; R.joints.hand.r = [1.15, 0, 0]; R.joints.armL.r = [-1.0, 0, 0.45];
    R.joint('muzzle', 'weapon', 0, -0.05, 0.1);
    return { R, anim: 'bow', muzzle: 'muzzle', bowK: up ? LONGBOW : 1 };
  };
  // Marksman: armbrøstskytter med jernhatt, vattert vams, kort kappe og bolter i beltet
  DEF.marksman = up => {
    const V = 0x2b2a2b, V2 = 0x1c1b1c, K = 0x5d5850;   // rustning i mørkt skinn, uten brune detaljer og skulderplater (Aron 23.12)
    const R = human({ torso: 'leather', jerkin: V, arms: 'sleeve', sleeve: V, pants: V2, boots: V2, cuff: V, trim: C.steelD, trimCls: 'matte', glove: V2, map: { [C.bronze]: C.steelD, [C.leather]: V, [C.leatherD]: V2 } });
    // jernhatt med brem, hakestropp og skjerf over haka
    R.on('head').add(dome(0.118, 0.6, 18, 8), 'metal', C.steel, 0, 0.085, 0, 0, 0, 0, 1, 1.0, 1.06).add(lathe([[0.112, 0.012], [0.172, -0.012], [0.176, -0.002], [0.112, 0.03]], 24), 'metal', C.steelD, 0, 0.09, 0, -0.1).add(ring(0.12, 0.011, 5, 22), 'metal', C.bronze, 0, 0.112, 0, PI / 2, 0, 0, 1, 1.04, 1).add(box(0.016, 0.1, 0.2, 0.006), 'metal', C.steelD, 0, 0.192, 0, 0, 0, 0, 1, 0.5, 1);
    R.add(ball(0.088, 14, 8), 'matte', K, 0, -0.065, 0.025, 0, 0, 0, 1.08, 0.5, 1.05);
    // skjerf, kort kappe og brystplate
    R.on('body').add(ring(0.105, 0.042, 7, 18), 'matte', K, 0, 0.675, 0, PI / 2, 0, 0, 1.25, 0.95, 0.9); cape(R, 'matte', K, 0.36, 0.36);
    // brystplate av herdet skinn i to lag, med sømmer, nagler og reim på skrå
    for (let k = 0; k < 2; k++) R.add(plate(mirror([[0, -0.1], [0.095, -0.05], [0.13, 0.06], [0.07, 0.11], [0, 0.1]]), 0.018, 0.012, 1.2), 'matte', k ? 0x3b393a : V2, 0, 0.6 - k * 0.075, 0.128 + (k ? -0.008 : 0.008), k ? 0.1 : -0.05, 0, 0, 1 - k * 0.12);
    for (const [x, y] of [[0.1, 0.655], [0.115, 0.6], [0.08, 0.5], [0.06, 0.45]]) S2(s => R.add(ball(0.011, 6, 5), 'metal', C.steel, s * x, y, 0.157 - x * x * 1.6));
    R.add(tube([[-0.15, 0.68, 0.06], [0, 0.56, 0.165], [0.15, 0.4, 0.09]], [0.018, 0.018], 5, 10), 'matte', V2).add(box(0.05, 0.05, 0.02, 0.006), 'metal', C.steelD, 0.03, 0.535, 0.17, 0, 0, 0.8);
    // vamsen går ned over hoftene, med sømmer
    R.add(lathe([[0.2, 0], [0.165, 0.09], [0.14, 0.16]], 18), 'matte', V, 0, 0.235, 0, 0, 0, 0, 1.02, 1, 0.82).add(ring(0.152, 0.02, 6, 20), 'matte', C.leatherD, 0, 0.385, 0, PI / 2, 0, 0, 1.05, 0.82, 1).add(box(0.05, 0.045, 0.016, 0.005), 'metal', C.bronze, 0, 0.385, 0.13);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; R.add(box(0.008, 0.13, 0.008, 0.002), 'matte', 0x141314, Math.sin(a) * 0.187, 0.29, Math.cos(a) * 0.152); }
    // kogger med bolter på venstre hofte og veske på høyre
    R.add(box(0.085, 0.17, 0.07, 0.016, 1.15), 'matte', C.leather, -0.2, 0.3, 0.05, 0.12, -0.5, 0.12).add(box(0.1, 0.02, 0.082, 0.006), 'metal', C.bronze, -0.208, 0.375, 0.058, 0.12, -0.5, 0.12);
    for (let k = 0; k < 6; k++) R.add(cyl(0.007, 0.007, 0.1, 5), 'matte', C.cream, -0.235 + (k % 3) * 0.024, 0.42, 0.045 + (k > 2 ? 0.026 : 0), 0.1, 0, 0.1).add(box(0.018, 0.035, 0.004, 0.001), 'matte', C.red, -0.24 + (k % 3) * 0.024, 0.45, 0.045 + (k > 2 ? 0.026 : 0), 0.1, 0, 0.1);
    R.add(box(0.08, 0.08, 0.05, 0.015), 'matte', C.leather, 0.17, 0.32, 0.08, 0, 0.7);
    for (const n of ['armL', 'armR']) { R.on(n); for (let k = 0; k < 2; k++) R.add(ring(0.066 - k * 0.006, 0.01, 5, 14), 'matte', V2, 0, -0.03 - k * 0.05, 0, PI / 2); }   // reimer rundt overarmen
    R.map = null; R.on('weapon'); if (up) { R.map = { [C.gold]: 0x7d848e }; arbalest(R); R.map = null; R.joints.weapon.s = 1.105; } else crossbow(R); R.joints.weapon.r = [0, 0, 0]; R.joints.armR.r = [-1.0, 0, -0.5]; R.joints.hand.r = [1.0, 0, 0.5]; R.joints.armL.r = [-1.2, 0, 0.6];
    R.joint('muzzle', 'weapon', 0, 0.07, 0.42);
    return { R, anim: 'xbow', muzzle: 'muzzle', bowK: up ? 1.105 : 1 };
  };
  DEF.priest = up => {
    const R = human({ gold: true, torso: 'cloth', cloth: C.white, arms: 'sleeve', sleeve: C.white, boots: C.leather });
    robe(R, 'matte', C.white, C.gold);
    // hvit stola med gullkors, skulderkappe og bok i beltet
    R.cloth = 0xfdfcf8; S2(s => R.on('body').add(plate([[-0.032, 0], [0.032, 0], [0.038, -0.46], [0, -0.5], [-0.038, -0.46]].reverse(), 0.012, 0.006), 'team', C.W, s * 0.065, 0.655, 0.15, -0.14, 0, s * 0.05).add(box(0.012, 0.055, 0.012, 0.003), 'metal', C.gold, s * 0.085, 0.22, 0.226).add(box(0.036, 0.012, 0.012, 0.003), 'metal', C.gold, s * 0.085, 0.228, 0.226));
    R.add(lathe([[0.235, 0], [0.2, 0.06], [0.1, 0.13]], 20), 'matte', C.cream, 0, 0.575, 0, 0, 0, 0, 1.08, 1, 0.8).add(ring(0.232, 0.011, 5, 24), 'metal', C.gold, 0, 0.58, 0, PI / 2, 0, 0, 1.08, 0.8, 1);
    R.add(box(0.05, 0.12, 0.1, 0.012), 'matte', C.red, -0.17, 0.32, 0.05, 0, 0.3).add(box(0.054, 0.03, 0.03, 0.006), 'metal', C.gold, -0.175, 0.32, 0.1, 0, 0.3);
    // mitra
    R.on('head').add(plate(mirror([[0, 0], [0.085, 0], [0.105, 0.1], [0, 0.25]]), 0.03, 0.014, 2.6), 'matte', C.white, 0, 0.085, 0.066, -0.1).add(plate(mirror([[0, 0], [0.085, 0], [0.105, 0.1], [0, 0.25]]), 0.03, 0.014, -2.6), 'matte', C.cream, 0, 0.085, -0.06, 0.1).add(ring(0.1, 0.019, 6, 18), 'metal', C.gold, 0, 0.085, 0, PI / 2).add(box(0.016, 0.14, 0.016, 0.004), 'metal', C.gold, 0, 0.195, 0.09, -0.1).add(box(0.075, 0.016, 0.016, 0.004), 'metal', C.gold, 0, 0.2, 0.09, -0.1);
    R.add(ball(0.07, 10, 8), 'matte', 0xd8d2c8, 0, -0.045, 0.05, 0, 0, 0, 0.95, 1.1, 0.7);
    R.on('weapon'); if (up) sunStaff(R); else crossStaff(R);
    R.joint('muzzle', 'weapon', 0, up ? 0.84 : 0.62, 0); if (up) R.add(gem(0.05, 1.25), 'glow', 0xffeeb0);
    return { R, anim: 'cast', muzzle: 'muzzle' };
  };
  DEF.mortar = up => {
    // tykk kanonér med smedforkle, hjelm og skjegg, ved en kraftig bombekaster på hjul
    const R = human({ torso: 'leather', arms: 'bare', arm: 1.15, wide: 1.12, scale: 1.12, jerkin: C.leather, trim: C.bronze, glove: C.leatherD });
    R.joints.body.p = [0.3, 0, -0.3]; R.joints.legs.p = [0.3, 0, -0.3];
    R.on('head').add(dome(0.12, 0.55, 16, 7), 'metal', C.steel, 0, 0.055, 0, 0, 0, 0, 1, 1.05, 1.05).add(ring(0.122, 0.014, 5, 20), 'metal', C.bronze, 0, 0.055, 0, PI / 2, 0, 0, 1, 1.05, 1).add(cone(0.02, 0.07, 7), 'metal', C.bronze, 0, 0.2, 0);
    R.add(tube([[0, -0.02, 0.07], [0, -0.1, 0.11], [0, -0.21, 0.1]], [0.062, 0.075, 0.01], 8, 8), 'matte', 0xa85a22); S2(s => R.add(tube([[0, 0.0, 0.1], [s * 0.05, -0.02, 0.1], [s * 0.09, 0.01, 0.08]], [0.02, 0.016, 0.003], 6, 6), 'matte', 0xb8682a));
    R.cloth = 0x4a2f1c; tabard(R, 0.22, 0.2, false); pauldron(R, 'armL', -1, C.steelD, C.bronze, 0.95); pauldron(R, 'armR', 1, C.steelD, C.bronze, 0.95);
    R.on('weapon').add(cyl(0.013, 0.013, 0.6, 7), 'matte', C.wood, 0, 0.12, 0).add(cyl(0.035, 0.035, 0.1, 9), 'matte', C.cream, 0, 0.45, 0);   // pussestokk
    R.joint('gun', 'root', -0.16, 0, 0.14);
    S2(s => { R.on('gun').add(box(0.075, 0.13, 0.6, 0.018), 'matte', C.wood, s * 0.165, 0.18, -0.03).add(plate([[-0.14, 0], [0.14, 0], [0.09, 0.2], [-0.09, 0.2]], 0.05, 0.012), 'matte', C.wood, s * 0.165, 0.22, 0.02, 0, PI / 2);
      R.add(ring(0.155, 0.026, 6, 20), 'matte', C.woodD, s * 0.255, 0.165, 0.12, 0, PI / 2).add(ring(0.176, 0.01, 5, 20), 'metal', C.iron, s * 0.255, 0.165, 0.12, 0, PI / 2).add(cyl(0.042, 0.042, 0.08, 10), 'metal', C.steelD, s * 0.26, 0.165, 0.12, 0, 0, PI / 2);
      for (let k = 0; k < 4; k++) R.add(box(0.026, 0.3, 0.024, 0.006), 'matte', C.wood, s * 0.255, 0.165, 0.12, k * PI / 4);
      R.add(box(0.085, 0.045, 0.09, 0.01), 'metal', C.iron, s * 0.165, 0.42, 0.02).add(ball(0.013, 6, 5), 'metal', C.steel, s * 0.205, 0.19, -0.22).add(ball(0.013, 6, 5), 'metal', C.steel, s * 0.205, 0.19, -0.08); });
    R.add(box(0.36, 0.09, 0.09, 0.015), 'matte', C.woodD, 0, 0.16, -0.27).add(box(0.36, 0.09, 0.09, 0.015), 'matte', C.woodD, 0, 0.16, 0.2).add(box(0.28, 0.06, 0.02, 0.006), 'team', C.W, 0, 0.165, 0.26);
    R.joint('barrel', 'gun', 0, up ? 0.4 : 0.36, 0, 0.62);
    if (up) {
      // grått løp som smalner svakt mot en kraftig munning, med bånd, nagler, håndtak og fenghull (Aron 23.12)
      const K = 0xa9aeb6, K2 = 0x7a7f87, K3 = 0x5b6069, rad = y => 0.182 - (y + 0.17) * 0.078;
      R.add(lathe([[0, -0.29], [0.05, -0.285], [0.06, -0.265], [0.15, -0.25], [0.186, -0.225], [0.186, -0.17], [rad(0.48), 0.48], [0.158, 0.5], [0.166, 0.52], [0.166, 0.6], [0.15, 0.625], [0.112, 0.625], [0.102, 0.6], [0.1, 0.2]], 26), 'metal', K).add(ball(0.045, 10, 8), 'metal', K2, 0, -0.31, 0);
      R.add(cyl(0.194, 0.197, 0.04, 26), 'metal', K2, 0, -0.19, 0); for (const y of [0.05, 0.27, 0.45]) R.add(cyl(rad(y) + 0.01, rad(y) + 0.012, 0.034, 26), 'metal', K2, 0, y, 0).add(ring(rad(y) + 0.012, 0.0055, 5, 26), 'metal', K3, 0, y + 0.02, 0, PI / 2).add(ring(rad(y) + 0.013, 0.0055, 5, 26), 'metal', K3, 0, y - 0.02, 0, PI / 2);
      R.add(ring(0.168, 0.009, 6, 26), 'metal', K2, 0, 0.53, 0, PI / 2).add(ring(0.168, 0.009, 6, 26), 'metal', K2, 0, 0.592, 0, PI / 2).add(cyl(0.101, 0.101, 0.01, 18), 'matte', 0x0a0808, 0, 0.6, 0);
      for (let k = 0; k < 10; k++) { const q = k * PI / 5; for (const y of [0.05, 0.27]) R.add(ball(0.0105, 6, 5), 'metal', 0xd5dae1, Math.cos(q) * (rad(y) + 0.013), y, Math.sin(q) * (rad(y) + 0.013)); R.add(ball(0.011, 6, 5), 'metal', 0xd5dae1, Math.cos(q) * 0.168, 0.561, Math.sin(q) * 0.168); }
      // langsgående skinner, to buede håndtak oppå og et fenghull med lunte
      for (let k = 0; k < 4; k++) { const q = k * PI / 2 + PI / 4, y = 0.36; R.add(box(0.03, 0.14, 0.014, 0.004), 'metal', K3, Math.cos(q) * rad(y), y, Math.sin(q) * rad(y), 0, PI / 2 - q, 0); }
      S2(s => R.add(tube([[s * 0.05, 0.09, rad(0.09) - 0.008], [s * 0.055, 0.12, rad(0.12) + 0.05], [s * 0.055, 0.2, rad(0.2) + 0.05], [s * 0.05, 0.23, rad(0.23) - 0.008]], [0.011, 0.011], 6, 12), 'metal', K3));
      R.add(cyl(0.02, 0.024, 0.03, 8), 'metal', K3, 0, -0.11, rad(-0.11) + 0.006, PI / 2).add(tube([[0, -0.11, rad(-0.11) + 0.015], [0.015, -0.12, rad(-0.11) + 0.06], [0.045, -0.15, rad(-0.11) + 0.08]], [0.006, 0.005], 5, 8), 'matte', C.cream).add(ball(0.011, 6, 5), 'glow', 0xff8a2a, 0.045, -0.15, rad(-0.11) + 0.082);
      R.add(cyl(0.05, 0.05, 0.42, 10), 'metal', C.steelD, 0, 0.02, 0, 0, 0, PI / 2);
    } else {
      R.add(lathe([[0, -0.2], [0.09, -0.19], [0.135, -0.12], [0.135, 0.05], [0.12, 0.2], [0.13, 0.27], [0.165, 0.3], [0.165, 0.37], [0.11, 0.375], [0.095, 0.3], [0.09, 0.0]], 20), 'metal', C.iron);
      for (const y of [-0.08, 0.06, 0.2]) R.add(cyl(0.147, 0.147, 0.036, 20), 'metal', C.steelD, 0, y, 0); for (let k = 0; k < 8; k++) R.add(ball(0.014, 6, 5), 'metal', C.steel, Math.cos(k * PI / 4) * 0.149, 0.06, Math.sin(k * PI / 4) * 0.149);
      R.add(cyl(0.092, 0.092, 0.01, 14), 'matte', 0x0a0808, 0, 0.29, 0).add(cyl(0.045, 0.045, 0.36, 10), 'metal', C.steelD, 0, 0.02, 0, 0, 0, PI / 2);
    }
    R.on('gun'); for (const [x, y, z] of [[-0.3, 0.075, 0.42], [-0.42, 0.075, 0.33], [-0.36, 0.19, 0.38]]) R.add(ball(0.075, 12, 9), 'metal', C.black, x + 0.02, y, z - 0.75).add(cyl(0.013, 0.013, 0.04, 6), 'metal', C.bronze, x + 0.02, y + 0.08, z - 0.75);
    return { R, recoil: 'barrel' };
  };
  DEF.greatsword = up => {
    const K = 0x656a74, K2 = 0x464b53, K3 = 0x878e99;   // grå rustning, litt lysere (Aron 23.12), uten gull (Aron 23.12)
    const R = human({ legs: 'plate', torso: 'plate', arms: 'plate', face: false, scale: 1.35, metal: K, metal2: K2, trim: K3, map: { [C.gold]: K3 } });
    // lukket hjelm: spisst visir med smal øyespalte, pustehull, kam av stål og tre blader som sveiper bakover på hver side
    R.on('head').add(lathe([[0.1, 0], [0.116, 0.05], [0.12, 0.12], [0.104, 0.185], [0.06, 0.235], [0, 0.255]], 18), 'metal', K, 0, -0.06, 0, 0, 0, 0, 0.95, 1, 1.1).add(cyl(0.08, 0.1, 0.05, 14), 'metal', K2, 0, -0.075, -0.005);
    R.add(box(0.19, 0.022, 0.06, 0.006), 'matte', 0x070608, 0, 0.055, 0.1);
    S2(s => {
      R.add(plate([[0, -0.15], [0.07, -0.075], [0.115, 0.0], [0.108, 0.034], [0, 0.0]].map(p => [p[0] * s, p[1]])[s > 0 ? 'slice' : 'reverse'](), 0.018, 0.01), 'metal', K3, s * 0.002, 0.012, 0.142, 0.05, s * 0.62);   // spisst visir
      R.add(plate([[0, 0.0], [0.105, 0.045], [0.1, 0.085], [0, 0.05]].map(p => [p[0] * s, p[1]])[s > 0 ? 'slice' : 'reverse'](), 0.022, 0.009), 'metal', K2, s * 0.002, 0.058, 0.142, -0.15, s * 0.62);   // tung, skrå panne
      for (let k = 0; k < 3; k++) R.add(box(0.007, 0.034, 0.01, 0.002), 'matte', 0x070608, s * (0.026 + k * 0.02), -0.055 + k * 0.012, 0.14 - k * 0.013, 0, s * 0.62, s * 0.2);
      for (let k = 0; k < 3; k++) R.add(plate([[0, -0.018], [0.09, 0.012], [0.2 - k * 0.035, 0.085], [0.075, 0.05], [0, 0.03]], 0.014, 0.008), 'metal', k ? K2 : K3, s * 0.1, 0.1 - k * 0.055, 0.0, 0, PI / 2 + s * 0.28, 0);
    });
    R.add(plate([[0.13, 0.02], [0.1, 0.1], [0.0, 0.16], [-0.12, 0.14], [-0.22, 0.05], [-0.12, 0.06], [0.0, 0.075], [0.07, 0.03]], 0.016, 0.009), 'metal', K3, 0, 0.1, 0.005, 0, -PI / 2);
    R.on('body').add(ring(0.1, 0.034, 7, 18), 'matte', C.red, 0, 0.69, 0, PI / 2 + 0.1, 0, 0, 1.12, 0.95, 1).add(plate([[-0.03, 0], [0.035, 0], [0.045, -0.24], [0.01, -0.3], [-0.03, -0.22]].reverse(), 0.012, 0.006), 'matte', C.red, -0.08, 0.68, -0.15, 0.12);
    raggedCape(R); R.cloth = 0x3b3937; tabard(R, 0.32, 0.2); pauldron(R, 'armR', 1, K, K3, 0.8); pauldron(R, 'armL', -1, K, K3, 0.8); R.map = null;
    R.on('weapon'); if (up) executionAxe(R); else battleAxe(R); R.joints.weapon.s = 0.8; R.joints.weapon.r = [PI / 2.6, 0, 0.5];
    return { R, anim: 'great' };
  };
  DEF.berserker = () => {
    const G = 0x5f8f30, R = human({ skin: G, torso: 'bare', arms: 'bare', legs: 'boots', arm: 1.32, wide: 1.2, scale: 1.35, pants: 0x4b3220, glove: G, brow: 0x3c5c1c, trim: C.iron });
    R.joints.head.p = [0, 0.72, 0.06];
    // orkehode: kraftig underkjeve, støttenner, spisse ører, hanekam og krigsmaling
    R.on('head').add(box(0.14, 0.075, 0.1, 0.03), 'matte', G, 0, -0.03, 0.055); S2(s => R.add(cone(0.018, 0.075, 6), 'matte', C.bone, s * 0.046, 0.012, 0.108, 0.15, 0, -s * 0.12).add(plate([[0, -0.02], [0.07, 0.0], [0.13, 0.05], [0.05, 0.04], [0, 0.03]], 0.012, 0.006), 'matte', G, s * 0.08, 0.035, 0, 0, s > 0 ? 0.4 : PI - 0.4).add(box(0.024, 0.07, 0.012, 0.004), 'matte', C.red, s * 0.052, 0.022, 0.088, 0, 0, s * 0.2));
    for (let k = 0; k < 6; k++) R.add(cone(0.03, 0.13 - Math.abs(k - 2) * 0.012, 6), 'matte', k % 2 ? 0x1c1512 : 0x2c211a, 0, 0.165 - k * k * 0.0045, 0.055 - k * 0.032, -0.25 - k * 0.24);
    S2(s => R.add(ring(0.016, 0.0045, 4, 10), 'metal', C.gold, s * 0.15, 0.04, -0.045));
    // skinnreim, tannkjede, pelsskjørt, lagfarget lendeklede, piggete skulderplate
    R.on('body').add(tube([[-0.17, 0.66, 0.04], [-0.03, 0.56, 0.16], [0.14, 0.4, 0.1]], [0.021, 0.021], 6, 10), 'matte', C.leatherD).add(tube([[-0.17, 0.66, -0.04], [0, 0.55, -0.155], [0.14, 0.4, -0.08]], [0.021, 0.021], 6, 10), 'matte', C.leatherD).add(ring(0.032, 0.01, 5, 12), 'metal', C.iron, -0.025, 0.56, 0.165);
    for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.3; R.add(cone(0.013, 0.05, 5), 'matte', C.bone, Math.sin(a) * 0.13, 0.645 - Math.cos(a) * 0.03, 0.085 + Math.cos(a) * 0.045, PI - 0.3); }
    for (let k = 0; k < 14; k++) { const a = k / 14 * PI * 2; R.add(plate(leafShape(0.042, 0.13), 0.012, 0.006), 'matte', k % 2 ? 0x7d5a38 : 0x5c3f26, Math.sin(a) * 0.165, 0.375, Math.cos(a) * 0.135, PI + 0.22, 0, 0, 1, 1, 1); }
    tabard(R, 0.25, 0.14, false); S2(s => R.on('body').add(box(0.012, 0.1, 0.01, 0.003), 'matte', C.red, s * 0.09, 0.6, 0.143, -0.1, 0, s * 0.5).add(box(0.012, 0.08, 0.01, 0.003), 'matte', C.red, s * 0.12, 0.6, 0.132, -0.1, 0, s * 0.5));
    pauldron(R, 'armR', 1, C.iron, C.bronze, 1.12, 3); R.on('armL').add(ring(0.075, 0.012, 5, 14), 'metal', C.iron, 0, -0.05, 0, PI / 2);
    R.on('weapon'); axe(R); R.joints.weapon.r = [PI / 2.3, 0, 0];
    R.joint('handL', 'armL', 0, -0.26, 0.05).joint('weaponL', 'handL', 0, 0, 0, PI / 2.3); axe(R);
    return { R, anim: 'dual', gaitF: 0.6 };
  };
  DEF.cinderknight = () => {
    const m = 0x4a474e, m2 = 0x2b292e, tr = 0xa8522a, R = human({ legs: 'plate', torso: 'plate', arms: 'plate', face: false, metal: m, metal2: m2, trim: tr });
    greatHelm(R, m, tr, false);
    S2(s => R.on('head').add(tube([[s * 0.085, 0.1, 0], [s * 0.18, 0.13, 0], [s * 0.225, 0.22, 0.02], [s * 0.19, 0.31, 0.05]], [0.034, 0.03, 0.019, 0.003], 7, 12), 'matte', 0x3a2622, 0, 0, 0, 0, 0, 0, 1, 1, 1, { tip: 0xe8a060 }).add(box(0.036, 0.012, 0.02, 0.004), 'glow', 0xff7a1a, s * 0.04, 0.055, 0.12, 0, 0, s * 0.2));
    // sprekker med glo i brystplata, brente kappefiller
    R.on('body'); for (const [x, y, a, l] of [[0, 0.6, 0.1, 0.12], [0.045, 0.55, -0.8, 0.08], [-0.05, 0.56, 0.9, 0.08], [0.06, 0.63, 0.7, 0.06], [-0.06, 0.64, -0.6, 0.06]]) R.add(box(0.012, l, 0.012, 0.003), 'glow', 0xff5a12, x, y, 0.155 - x * x * 5, 0, 0, a);
    R.cloth = 0x26232a; tabard(R, 0.3, 0.18, false); cape(R, 'matte', 0x141216, 0.52, 0.36); pauldron(R, 'armR', 1, m, tr, 1.18, 2); pauldron(R, 'armL', -1, m, tr, 1.18, 2);
    for (const n of ['armL', 'armR']) R.on(n).add(ring(0.1, 0.01, 5, 16), 'glow', 0xff5a12, n === 'armL' ? -0.03 : 0.03, -0.045, 0, PI / 2);
    for (const n of ['legL', 'legR']) R.on(n).add(ring(0.066, 0.008, 5, 12), 'glow', 0xff5a12, 0, -0.205, 0, PI / 2).add(box(0.012, 0.09, 0.012, 0.003), 'glow', 0xff5a12, 0, -0.255, 0.066, 0, 0, 0.35);
    R.on('body').add(ring(0.16, 0.007, 5, 20), 'glow', 0xff5a12, 0, 0.452, 0, PI / 2, 0, 0, 1, 0.8, 1);
    R.on('weapon'); flail(R); R.joints.weapon.r = [PI / 2.3, 0, 0];
    R.on('chain').add(ring(0.088, 0.009, 5, 18), 'glow', 0xff5a12, 0, 0.255, 0).add(ring(0.088, 0.009, 5, 18), 'glow', 0xff5a12, 0, 0.255, 0, 0, PI / 2);
    R.joint('shield', 'body', -0.26, 0.45, 0.2, 0, -0.25, 0, 1.1); R.cloth = 0x3d3a41; shieldPlate(R, m, tr, 'flame');   // mørkegrått skjold som rustningen (Aron 23.12)
    return { R, anim: 'sword', flail: 'chain' };
  };
  // Golem (id ogre, Aron 26.12): kjempe av grå granittblokker med mose, jernbånd og ildfargede sprekker. Ingen gull- eller blåfarger.
  DEF.ogre = up => {
    const st = up ? 0x6f6c68 : 0x8d8880, li = up ? 0x8b8781 : 0xaca69b, d = up ? 0x46433f : 0x5d5953, mo = 0x64743a, G = 0xff7a26;
    const R = human({ skin: d, torso: 'bare', arms: 'bare', legs: 'bare', arm: 1.55, wide: 1.45, scale: 1.2, glove: d, face: false, belt: false });
    R.joints.body.r = [0.12, 0, 0]; R.joints.head.p = [0, 0.76, 0.15];
    const block = (w, h, dd, c, x, y, z, rx = 0, ry = 0, rz = 0, t = 1) => R.add(box(w, h, dd, 0.028, t), 'matte', c, x, y, z, rx, ry, rz);
    // overkropp: brede blokker med mørke fuger, og en rund kjerne som lyser i brystet
    R.on('body'); block(0.5, 0.2, 0.32, st, 0, 0.67, 0.0, 0.05, 0, 0, 0.88); block(0.4, 0.17, 0.29, li, 0, 0.5, 0.02, -0.03, 0, 0, 1.12); block(0.32, 0.13, 0.25, d, 0, 0.385, 0.0);
    S2(s => { block(0.2, 0.16, 0.1, li, s * 0.115, 0.645, 0.15, -0.12, s * 0.12, s * 0.05, 0.92); block(0.13, 0.12, 0.08, st, s * 0.14, 0.49, 0.15, 0, s * 0.2, 0); block(0.16, 0.13, 0.1, d, s * 0.13, 0.67, -0.17, 0.1, 0, 0); });
    R.add(cyl(0.078, 0.078, 0.05, 8), 'matte', d, 0, 0.545, 0.17, PI / 2, 0.39).add(gem(0.056, 1), 'glow', G, 0, 0.545, 0.187, 0, 0, 0, 1, 1, 0.5);
    for (const [x, y, z, a, l] of [[0.06, 0.62, 0.204, 0.7, 0.09], [-0.075, 0.6, 0.204, -0.9, 0.08], [0.11, 0.47, 0.196, 1.2, 0.07], [-0.1, 0.46, 0.196, -0.5, 0.08], [0.02, 0.44, 0.17, 0.1, 0.06]]) R.add(box(0.012, l, 0.012, 0.002), 'glow', G, x, y, z, 0, 0, a);
    for (const [x, y, z, r] of [[0.19, 0.775, 0.02, 0.085], [-0.13, 0.785, -0.08, 0.1], [-0.2, 0.74, 0.08, 0.05], [0.05, 0.775, -0.12, 0.07]]) R.add(ball(r, 8, 5), 'matte', mo, x, y, z, 0, 0, 0, 1.2, 0.35, 1);
    for (let k = 0; k < 4; k++) R.add(rock(0.06 - k * 0.006, k + 3), 'matte', k % 2 ? li : st, (k % 2 - 0.5) * 0.07, 0.76 - k * 0.1, -0.2);
    // lavt hode mellom skuldrene: tung panne, dype øyne som gløder og en kjeve av stein
    R.on('head'); block(0.19, 0.13, 0.17, st, 0, 0.045, 0, 0, 0, 0, 0.9); block(0.21, 0.05, 0.09, li, 0, 0.085, 0.07, 0.12); block(0.17, 0.065, 0.13, d, 0, -0.045, 0.04, 0, 0, 0, 1.08); block(0.045, 0.06, 0.04, li, 0, 0.03, 0.1);
    S2(s => R.add(box(0.045, 0.02, 0.02, 0.003), 'glow', G, s * 0.048, 0.042, 0.09, 0, 0, s * 0.15)); R.add(ball(0.07, 8, 5), 'matte', mo, -0.03, 0.115, -0.02, 0, 0, 0, 1.2, 0.35, 1);
    // armer: små overarmer, enorme underarmer og never. Oppgradert: jernbånd med pigger og sprekker som lyser
    for (const n of ['armL', 'armR']) {
      const s = n === 'armL' ? -1 : 1; R.on(n).add(rock(0.145, s * 2 + 5, 1), 'matte', st, s * 0.05, 0.03, 0); block(0.13, 0.12, 0.14, d, s * 0.02, -0.09, 0.0);
      block(0.2, 0.18, 0.2, li, s * 0.025, -0.21, 0.02, 0, 0.2, 0, 0.88); block(0.24, 0.17, 0.24, st, s * 0.025, -0.365, 0.045, 0, 0.1, 0);
      for (let k = 0; k < 3; k++) block(0.066, 0.075, 0.07, li, s * 0.025 + (k - 1) * 0.075, -0.41, 0.155);
      R.add(ball(0.075, 8, 5), 'matte', mo, s * 0.09, 0.14, -0.02, 0, 0, 0, 1.2, 0.4, 1).add(box(0.012, 0.1, 0.012, 0.002), 'glow', G, s * 0.05, -0.2, 0.124, 0, 0, 0.5);
      if (up) { R.add(box(0.262, 0.06, 0.262, 0.01), 'matte', 0x35322f, s * 0.025, -0.31, 0.045, 0, 0.1, 0).add(box(0.225, 0.045, 0.225, 0.01), 'matte', 0x35322f, s * 0.025, -0.15, 0.02, 0, 0.2, 0);
        for (let k = 0; k < 3; k++) R.add(cone(0.036, 0.13, 6), 'matte', 0x55504b, s * 0.025 + (k - 1) * 0.078, -0.41, 0.24, PI / 2);
        for (let k = 0; k < 2; k++) R.add(cone(0.045, 0.17, 6), 'matte', 0x55504b, s * (0.1 + k * 0.05), 0.17 - k * 0.07, 0, 0, 0, -s * (0.35 + k * 0.6)); }
    }
    for (const n of ['legL', 'legR']) { const s = n === 'legL' ? -1 : 1; R.on(n); block(0.17, 0.15, 0.18, st, 0, -0.06, 0, 0, s * 0.1, 0); block(0.12, 0.08, 0.13, d, 0, -0.165, 0); block(0.21, 0.16, 0.25, li, 0, -0.265, 0.02, 0, s * 0.12, 0, 0.86); if (up) R.add(box(0.215, 0.045, 0.25, 0.01), 'matte', 0x35322f, 0, -0.22, 0.02, 0, s * 0.12, 0); }
    if (up) R.on('body').add(ring(0.112, 0.022, 6, 8), 'matte', 0x35322f, 0, 0.545, 0.185, 0, 0, 0.39);
    return { R, anim: 'infernal', glowK: up ? 1.3 : 1 };
  };
  // ---------- Heltene (Aron 26.12) ----------
  // Ingen gull- eller blåfarger. Hver helt skal kjennes igjen på omrisset: Warlord = øks, horn og rød kappe, Warden = høy hjelmkam, kantet stjerneskjold og spyd, Warlock = hodeskalle og grønn ild,
  // Assassin = hette og to dolker, Wizard = spiss hatt og ildstav, Warmonger = bred, skjeggete, med pengeposer og piggklubbe.
  // Egne våpen til heltene, så de ikke ligner på øksen til Slayers (Aron 26.12): stor stridshammer og piggklubbe
  const warHammer = R => {
    R.add(cyl(0.021, 0.024, 0.98, 9), 'matte', C.woodD, 0, 0.235, 0).add(cone(0.034, 0.09, 6), 'metal', 0x6d7076, 0, -0.3, 0, PI);
    for (const y of [-0.08, -0.04, 0.0, 0.04, 0.2, 0.24]) R.add(ring(0.024, 0.007, 5, 12), 'matte', C.leatherD, 0, y, 0, PI / 2);
    R.add(box(0.098, 0.128, 0.225, 0.016), 'metal', 0x5b5e64, 0, 0.7, 0).add(box(0.124, 0.154, 0.056, 0.014), 'metal', 0x8d8f94, 0, 0.7, 0.128).add(box(0.124, 0.154, 0.056, 0.014), 'metal', 0x8d8f94, 0, 0.7, -0.128);
    R.add(box(0.109, 0.038, 0.232, 0.008), 'metal', 0x343235, 0, 0.7, 0).add(cone(0.027, 0.1, 6), 'metal', 0x8d8f94, 0, 0.805, 0);
  };
  const spikedMace = R => {
    R.add(cyl(0.02, 0.026, 0.72, 9), 'matte', C.wood, 0, 0.15, 0).add(ball(0.036, 10, 8), 'metal', C.iron, 0, -0.22, 0);
    for (const y of [-0.06, -0.01, 0.04, 0.09]) R.add(ring(0.026, 0.008, 5, 12), 'matte', C.leatherD, 0, y, 0, PI / 2);
    R.add(cyl(0.036, 0.03, 0.08, 10), 'metal', 0x8d8f94, 0, 0.47, 0).add(ball(0.125, 16, 12), 'metal', C.iron, 0, 0.6, 0).add(ring(0.126, 0.014, 6, 22), 'metal', 0x8d8f94, 0, 0.6, 0, PI / 2).add(cone(0.028, 0.12, 6), 'metal', 0xb4b8be, 0, 0.77, 0);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; R.add(cone(0.026, 0.1, 6), 'metal', 0xb4b8be, Math.sin(a) * 0.165, 0.6, Math.cos(a) * 0.165, PI / 2, 0, -a); }
    for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6 * PI * 2; for (const u of [1, -1]) R.add(ball(0.02, 6, 5), 'metal', 0xb4b8be, Math.sin(a) * 0.095, 0.6 + u * 0.08, Math.cos(a) * 0.095); }
  };
  DEF.warlord = () => {
    const R = human({ legs: 'plate', torso: 'plate', arms: 'plate', metal: 0x4d4a4c, metal2: 0x343235, trim: 0x8d8f94, wide: 1.12, scale: 1.3, map: { [0xb98a4a]: 0x8d8f94 } }), red = 0x8e1f18;
    cape(R, 'matte', red, 0.6, 0.44); pauldron(R, 'armR', 1, 0x4d4a4c, 0x8d8f94, 1.3, 2); pauldron(R, 'armL', -1, 0x4d4a4c, 0x8d8f94, 1.3, 2);
    for (let k = 0; k < 13; k++) { const a = (k - 6) * 0.42; R.on('body').add(cone(0.045, 0.13, 5), 'matte', k % 2 ? 0x4a3423 : 0x6b4d33, Math.sin(a) * 0.185, 0.71, -Math.cos(a) * 0.14, PI - 0.7 * Math.cos(a), 0, Math.sin(a) * 0.8); }
    R.cloth = red; tabard(R, 0.3, 0.17, false);
    greatHelm(R, 0x4d4a4c, 0x8d8f94, false); S2(s => R.on('head').add(tube([[s * 0.09, 0.1, 0], [s * 0.2, 0.13, 0.01], [s * 0.26, 0.24, 0.03], [s * 0.22, 0.35, 0.06]], [0.036, 0.034, 0.024, 0.003], 7, 14), 'matte', C.bone));
    // hærfane på ryggen, så han er lett å finne i mengden
    R.on('body').add(cyl(0.014, 0.014, 0.95, 7), 'matte', C.woodD, -0.12, 0.82, -0.17, -0.1).add(cyl(0.011, 0.011, 0.34, 6), 'matte', C.woodD, -0.12, 1.24, -0.215, 0, 0, PI / 2).add(plate([[-0.15, 0], [0.15, 0], [0.15, -0.3], [0.075, -0.24], [0, -0.33], [-0.075, -0.24], [-0.15, -0.3]].reverse(), 0.012, 0.005), 'matte', red, -0.12, 1.24, -0.205).add(ball(0.045, 10, 8), 'matte', C.bone, -0.12, 1.11, -0.19, 0, 0, 0, 1, 1.05, 0.5);
    R.on('weapon'); warHammer(R); R.joints.weapon.r = [PI / 2.3, 0, 0];
    return { R, anim: 'sword' };
  };
  // Warden etter bildet til Aron (26.12): mørk rustning, hjelm med høy kam, vinger og T-spalte, høy krage, skjerf med spenne, stort kantet skjold med stjerne, og spyd
  DEF.warden = () => {
    const m = 0x5d5963, d = 0x35323a, t = 0xb9b6b0, cr = 0xd9d4c6, R = human({ legs: 'plate', torso: 'plate', arms: 'plate', metal: m, metal2: d, trim: t, wide: 1.16, scale: 1.34, map: { [0xb98a4a]: t } });
    cape(R, 'matte', cr, 0.58, 0.46); R.cloth = cr; tabard(R, 0.32, 0.16, false);
    for (const [j, k] of [['armR', 1], ['armL', -1]]) { pauldron(R, j, k, m, t, 1.5);   // brede skuldre med en høy, buet krage innerst
      R.on('body').add(plate([[-0.13, 0], [0.13, 0], [0.12, 0.1], [0.05, 0.19], [-0.05, 0.17], [-0.13, 0.08]], 0.026, 0.01), 'metal', d, k * 0.19, 0.67, 0, 0, PI / 2, 0).add(tube([[0, 0.02, 0.13], [0, 0.1, 0.13], [0, 0.18, 0.06], [0, 0.19, -0.03], [0, 0.09, -0.13]].map(q => [q[0], q[1], -q[2]]), [0.015, 0.015], 6, 16), 'metal', t, k * 0.19, 0.67, 0); }
    // skjerf og rund spenne med et lite skjold
    R.on('body').add(ring(0.115, 0.05, 7, 18), 'matte', cr, 0, 0.66, 0.005, PI / 2, 0, 0, 1.25, 1.05, 0.85).add(plate([[-0.045, 0], [0.05, 0], [0.075, -0.2], [0.03, -0.17], [0.0, -0.25], [-0.05, -0.18]].reverse(), 0.014, 0.007), 'matte', cr, 0.1, 0.62, 0.165, -0.1, 0.15, 0.12);
    R.add(cyl(0.05, 0.05, 0.022, 16), 'metal', t, 0.09, 0.62, 0.175, PI / 2).add(plate(mirror([[0, -0.028], [0.021, -0.004], [0.022, 0.02], [0, 0.026]]), 0.01, 0.004), 'metal', d, 0.09, 0.62, 0.19);
    // hjelm
    R.on('head').add(lathe([[0.112, -0.03], [0.122, 0.05], [0.12, 0.12], [0.098, 0.185], [0.055, 0.225], [0, 0.24]], 18), 'metal', m, 0, -0.055, 0, 0, 0, 0, 0.97, 1, 1.1).add(cyl(0.08, 0.1, 0.05, 14), 'metal', d, 0, -0.08, -0.005);
    R.add(box(0.15, 0.036, 0.06, 0.008), 'matte', 0x0c0908, 0, 0.055, 0.1).add(box(0.04, 0.16, 0.05, 0.006), 'matte', 0x0c0908, 0, -0.02, 0.11);
    S2(k => R.add(plate([[0.016, -0.13], [0.06, -0.1], [0.098, -0.02], [0.095, 0.032], [0.022, 0.012]].map(q => [q[0] * k, q[1]])[k > 0 ? 'slice' : 'reverse'](), 0.02, 0.01, 3), 'metal', m, 0, 0.02, 0.138).add(tube([[k * 0.017, -0.105, 0.148], [k * 0.022, 0.03, 0.152], [k * 0.09, 0.045, 0.12]], [0.009, 0.009], 5, 10), 'metal', t)
      .add(tube([[0, 0.085, 0.145], [k * 0.07, 0.1, 0.12], [k * 0.12, 0.15, 0.04]], [0.016, 0.018, 0.012], 6, 10), 'metal', t)
      .add(plate([[0, -0.03], [0.12, 0], [0.19, 0.13], [0.09, 0.075], [0.02, 0.06]], 0.018, 0.008), 'metal', t, k * 0.122, 0.07, 0.03, 0, PI / 2, 0));   // vingene i tinningen peker bakover og opp
    R.add(plate([[0.13, 0], [0.15, 0.08], [0.06, 0.2], [-0.05, 0.19], [-0.15, 0.08], [-0.16, -0.05], [-0.1, 0.0]], 0.014, 0.012), 'metal', t, 0, 0.115, 0, 0, -PI / 2, 0);
    // spyd med bredt blad
    R.on('weapon').add(cyl(0.017, 0.019, 1.25, 9), 'matte', C.woodD, 0, 0.18, 0).add(cone(0.028, 0.1, 6), 'metal', d, 0, -0.49, 0, PI).add(cyl(0.026, 0.03, 0.09, 8), 'metal', t, 0, 0.8, 0);
    for (const y of [-0.05, 0, 0.05]) R.add(ring(0.021, 0.007, 5, 12), 'matte', C.leatherD, 0, y, 0, PI / 2);
    R.add(plate(mirror([[0, 0], [0.03, 0.02], [0.07, 0.09], [0.038, 0.12], [0.03, 0.2], [0, 0.32]]), 0.014, 0.012), 'metal', 0xc3cbd6, 0, 0.83, 0); R.joints.weapon.r = [PI / 2.3, 0, 0];
    // kantet skjold, spisst oppe og nede, tykk ramme og en firetagget stjerne
    R.joint('shield', 'body', -0.3, 0.47, 0.24, 0, -0.3, 0, 1.12); const o = mirror([[0, -0.33], [0.19, -0.17], [0.215, 0.15], [0, 0.3]]), g = f => o.map(q => [q[0] * f, q[1] * f]);
    R.add(plate(o, 0.036, 0.018, 1.1), 'metal', t).add(plate(g(0.82), 0.056, 0.01, 1.1), 'metal', 0x46424c, 0, 0, 0.008);
    R.add(plate(mirror([[0, -0.21], [0.026, -0.035], [0.13, 0], [0.026, 0.035], [0, 0.18]]), 0.014, 0.012), 'metal', t, 0, 0, 0.05);
    return { R, anim: 'spear' };
  };
  DEF.warlock = () => {
    const c = 0x26301f, d = 0x171c14, G = 0x74e04a, R = human({ torso: 'cloth', cloth: c, arms: 'sleeve', sleeve: c, trim: 0x565a62, skin: 0xa9ab8c, face: false, glove: 0x8b8d72 });
    robe(R, 'matte', c, 0x565a62); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; R.on('body').add(cone(0.05, 0.16, 4), 'matte', k % 2 ? d : c, Math.sin(a) * 0.215, 0.04, Math.cos(a) * 0.2, PI, a, 0, 1, 1, 0.35); }
    // hette med hodeskallemaske og horn, skulderkappe av bein, bok i beltet
    R.on('head').add(lathe([[0.15, 0], [0.145, 0.1], [0.125, 0.19], [0.07, 0.25], [0, 0.27]], 16), 'matte', d, 0, -0.09, -0.03, -0.1).add(ball(0.088, 14, 10), 'matte', C.bone, 0, 0.045, 0.055, 0, 0, 0, 0.95, 1.05, 0.9).add(box(0.085, 0.05, 0.06, 0.014), 'matte', C.bone, 0, -0.045, 0.085).add(cone(0.012, 0.03, 4), 'matte', 0x120c08, 0, 0.012, 0.135);
    for (let k = -2; k < 3; k++) R.add(box(0.005, 0.03, 0.008, 0.001), 'matte', 0x120c08, k * 0.015, -0.05, 0.116);
    S2(s => R.add(ball(0.024, 8, 6), 'matte', 0x120c08, s * 0.035, 0.055, 0.118).add(gem(0.013, 1), 'glow', G, s * 0.035, 0.055, 0.137).add(tube([[s * 0.09, 0.13, -0.02], [s * 0.18, 0.2, -0.05], [s * 0.19, 0.31, -0.02], [s * 0.12, 0.38, 0.03]], [0.03, 0.028, 0.018, 0.002], 7, 12), 'matte', 0x8f8568));
    R.on('body').add(lathe([[0.25, 0], [0.21, 0.06], [0.1, 0.14]], 20), 'matte', d, 0, 0.57, 0, 0, 0, 0, 1.1, 1, 0.85); for (let k = 0; k < 9; k++) { const a = (k - 4) * 0.36; R.add(cone(0.02, 0.12, 5), 'matte', C.bone, Math.sin(a) * 0.23, 0.55, Math.cos(a) * 0.185, PI - 0.25 * Math.cos(a), 0, Math.sin(a) * 0.35); }
    R.add(box(0.055, 0.15, 0.12, 0.012), 'matte', 0x4b1e18, 0.2, 0.31, 0.07, 0, -0.35).add(gem(0.022, 1), 'glow', G, 0.231, 0.31, 0.085);
    R.on('weapon').add(tube([[0, -0.4, 0], [0.012, -0.1, 0.01], [-0.012, 0.2, 0], [0, 0.55, 0]], [0.014, 0.021, 0.02, 0.026], 7, 20), 'matte', 0x3a2c20).add(ball(0.075, 12, 9), 'matte', C.bone, 0, 0.65, 0.01, 0, 0, 0, 0.95, 1.05, 1).add(box(0.075, 0.045, 0.06, 0.012), 'matte', C.bone, 0, 0.575, 0.035);
    S2(s => R.add(ball(0.021, 8, 6), 'glow', G, s * 0.03, 0.655, 0.066).add(tube([[s * 0.05, 0.7, 0], [s * 0.13, 0.75, 0], [s * 0.13, 0.86, 0]], [0.022, 0.018, 0.002], 6, 10), 'matte', 0x8f8568));
    R.joint('muzzle', 'weapon', 0, 0.8, 0).add(gem(0.05, 1.7), 'glow', G);
    return { R, anim: 'cast', muzzle: 'muzzle', spin: 'muzzle' };
  };
  DEF.assassin = () => {
    const c = 0x2b2a30, d = 0x1b1a1f, red = 0x7c1c1a, R = human({ torso: 'leather', jerkin: c, arms: 'sleeve', sleeve: d, trim: 0x565a62, pants: d, boots: 0x231d1c, cuff: red, brow: d, wide: 0.92, glove: 0x231d1c });
    raggedCapeOf(R, [0x2b2a30, 0x232227, 0x35333a, 0x201f24]);
    R.on('head').add(lathe([[0.145, 0], [0.138, 0.09], [0.12, 0.17], [0.065, 0.24], [0, 0.27]], 16), 'matte', c, 0, -0.085, -0.035, -0.16).add(box(0.17, 0.09, 0.1, 0.03), 'matte', red, 0, -0.02, 0.058).add(tube([[0.03, -0.02, -0.09], [0.1, -0.1, -0.17], [0.09, -0.26, -0.22]], [0.03, 0.028, 0.006], 6, 10), 'matte', red);
    R.on('body').add(tube([[0.17, 0.66, 0.03], [0.02, 0.53, 0.15], [-0.14, 0.4, 0.11]], [0.016, 0.016], 5, 12), 'matte', C.leatherD); for (let k = 0; k < 4; k++) R.add(plate([[-0.012, 0], [0.012, 0], [0, -0.075]].reverse(), 0.008, 0.003), 'metal', C.steel, 0.1 - k * 0.065, 0.61 - k * 0.055, 0.135 + (k === 1 || k === 2 ? 0.022 : 0), 0, 0, 0.6);
    const dagger = () => { grip(R, 0.1, 0.015); R.add(box(0.1, 0.02, 0.03, 0.006), 'metal', 0x565a62, 0, 0.065, 0).add(plate([[-0.022, 0], [0.022, 0], [0.034, 0.12], [0.02, 0.27], [0, 0.36], [-0.012, 0.24]], 0.012, 0.007), 'metal', 0xc9d0d8, 0, 0.075, 0).add(box(0.005, 0.2, 0.018, 0.001), 'glow', 0xe02a20, 0, 0.19, 0); };
    R.on('weapon'); dagger(); R.joints.weapon.r = [PI / 2.1, 0, 0]; R.joint('offhand', 'armL', 0, -0.26, 0.05, PI / 2.1); dagger();
    return { R, anim: 'dual' };
  };
  DEF.wizard = () => {
    const c = 0x6a1f22, d = 0x43151a, R = human({ torso: 'cloth', cloth: c, arms: 'sleeve', sleeve: c, trim: 0x8d8f94, brow: 0xd8d4d0 }), hair = 0xe6e2dc, F = 0xff8a30;
    robe(R, 'matte', c, 0x8d8f94); R.cloth = 0x2c1a1c; R.on('body').add(plate([[-0.05, 0], [0.05, 0], [0.08, -0.5], [0, -0.55], [-0.08, -0.5]].reverse(), 0.012, 0.007), 'team', C.W, 0, 0.625, 0.148, -0.15);
    for (let k = 0; k < 3; k++) R.add(gem(0.022, 1.5), 'glow', F, 0, 0.18 + k * 0.1, 0.235 - k * 0.014, 0, 0, 0, 1, 1, 0.5);
    R.add(lathe([[0.25, 0], [0.21, 0.06], [0.11, 0.14]], 20), 'matte', d, 0, 0.57, 0, 0, 0, 0, 1.08, 1, 0.84).add(ring(0.246, 0.013, 5, 24), 'metal', 0x8d8f94, 0, 0.575, 0, PI / 2, 0, 0, 1.08, 0.84, 1);
    // spiss, knekt hatt med bred brem, langt skjegg
    R.on('head').add(lathe([[0.27, 0], [0.262, 0.018], [0.13, 0.035], [0.12, 0.04]], 24), 'matte', d, 0, 0.085, 0, -0.08).add(tube([[0, 0.1, 0], [0, 0.23, -0.02], [0.02, 0.36, -0.07], [0.06, 0.43, -0.17]], [0.125, 0.09, 0.05, 0.004], 12, 16), 'matte', c).add(ring(0.122, 0.018, 6, 22), 'matte', 0x2c1a1c, 0, 0.125, 0, PI / 2 - 0.08).add(gem(0.026, 1.2), 'glow', F, 0, 0.13, 0.128);
    R.add(tube([[0, -0.02, 0.07], [0, -0.13, 0.125], [0.01, -0.33, 0.11]], [0.07, 0.075, 0.005], 8, 10), 'matte', hair); S2(s => R.add(tube([[0, 0.0, 0.105], [s * 0.05, -0.03, 0.115], [s * 0.09, -0.1, 0.1]], [0.018, 0.017, 0.003], 6, 6), 'matte', hair).add(ball(0.05, 8, 6), 'matte', hair, s * 0.08, 0.0, -0.03, 0, 0, 0, 0.7, 1.4, 1));
    R.on('weapon'); shaft(R, 0x3a2c24); for (let k = 0; k < 4; k++) { const a = k * PI / 2; R.add(tube([[0, 0.46, 0], [Math.cos(a) * 0.09, 0.54, Math.sin(a) * 0.09], [Math.cos(a) * 0.1, 0.66, Math.sin(a) * 0.1], [Math.cos(a) * 0.045, 0.78, Math.sin(a) * 0.045]], [0.02, 0.02, 0.016, 0.003], 6, 12), 'matte', 0x3a2c24); }
    R.joint('muzzle', 'weapon', 0, 0.64, 0).add(ball(0.056, 14, 10), 'glow', F); for (let k = 0; k < 3; k++) { const a = k * 2.094; R.add(gem(0.018, 1.5), 'glow', 0xffd08a, Math.cos(a) * 0.15, 0.05 * (k - 1), Math.sin(a) * 0.15); }
    return { R, anim: 'cast', muzzle: 'muzzle', spin: 'muzzle' };
  };
  DEF.warmonger = () => {
    const fur = [0x4a3423, 0x6b4d33], R = human({ legs: 'leather', torso: 'leather', arms: 'bare', jerkin: 0x5a3a24, pants: 0x3b2a1f, wide: 1.28, arm: 1.35, scale: 1.26, trim: 0x8d8f94, brow: 0x6e2a14, map: { [0xb98a4a]: 0x8d8f94 } }), hair = 0x8a3416;
    R.on('body').add(ball(0.17, 16, 12), 'matte', 0x5a3a24, 0, 0.46, 0.05, 0, 0, 0, 1.15, 0.95, 0.95).add(ring(0.205, 0.034, 7, 22), 'matte', C.leatherD, 0, 0.365, 0.02, PI / 2, 0, 0, 1.02, 0.9, 1.3).add(ball(0.05, 12, 9), 'metal', 0x8d8f94, 0, 0.365, 0.215, 0, 0, 0, 1.2, 1.1, 0.5);
    // pengeposer i beltet og en kiste på ryggen
    for (const [x, z, r] of [[0.2, 0.1, 0.07], [0.115, 0.185, 0.058], [-0.17, 0.14, 0.068]]) R.add(ball(r, 10, 8), 'matte', 0x9a7446, x, 0.285, z, 0, 0, 0, 1, 1.1, 1).add(cyl(r * 0.4, r * 0.62, 0.035, 8), 'matte', 0x7a5a34, x, 0.285 + r * 1.12, z).add(ring(r * 0.42, 0.007, 4, 10), 'matte', C.cream, x, 0.28 + r, z, PI / 2);
    R.add(box(0.34, 0.2, 0.17, 0.02), 'matte', C.wood, 0, 0.56, -0.24).add(cyl(0.085, 0.085, 0.34, 12), 'matte', C.wood, 0, 0.66, -0.24, 0, 0, PI / 2); for (const x of [-0.12, 0.12]) R.add(box(0.035, 0.21, 0.185, 0.006), 'metal', C.iron, x, 0.56, -0.24).add(ring(0.088, 0.014, 5, 16), 'metal', C.iron, x, 0.66, -0.24, 0, PI / 2); R.add(box(0.06, 0.07, 0.03, 0.008), 'metal', 0x8d8f94, 0, 0.64, -0.335);
    for (let k = 0; k < 15; k++) { const a = k / 15 * PI * 2; R.add(cone(0.05, 0.14, 5), 'matte', fur[k % 2], Math.sin(a) * 0.21, 0.69, Math.cos(a) * 0.15 - 0.01, PI - Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.8); }
    pauldron(R, 'armR', 1, C.iron, 0x8d8f94, 1.25, 1); pauldron(R, 'armL', -1, C.iron, 0x8d8f94, 1.25, 1);
    // rødt skjegg i to fletter, rund hjelm med små horn
    R.on('head').add(tube([[0, -0.01, 0.07], [0, -0.13, 0.13], [0, -0.25, 0.12]], [0.082, 0.085, 0.02], 9, 10), 'matte', hair); S2(s => R.add(tube([[s * 0.04, -0.12, 0.13], [s * 0.065, -0.25, 0.15], [s * 0.055, -0.38, 0.13]], [0.034, 0.028, 0.012], 7, 10), 'matte', hair).add(ring(0.024, 0.009, 5, 10), 'metal', 0x8d8f94, s * 0.06, -0.31, 0.143, PI / 2).add(tube([[0, 0.0, 0.108], [s * 0.055, -0.015, 0.125], [s * 0.115, 0.0, 0.1]], [0.024, 0.021, 0.003], 6, 8), 'matte', hair));
    R.add(dome(0.125, 0.52, 18, 8), 'metal', C.iron, 0, 0.055, -0.005).add(ring(0.124, 0.017, 6, 22), 'metal', 0x8d8f94, 0, 0.07, -0.005, PI / 2).add(box(0.026, 0.09, 0.02, 0.006), 'metal', 0x8d8f94, 0, 0.045, 0.122); S2(s => R.add(tube([[s * 0.11, 0.11, 0], [s * 0.19, 0.15, 0], [s * 0.2, 0.24, 0.03]], [0.03, 0.024, 0.003], 7, 10), 'matte', C.bone));
    R.on('weapon'); spikedMace(R); R.joints.weapon.r = [PI / 2.3, 0, 0];
    return { R, anim: 'sword' };
  };
  // Ghoul: krumrygget, blek skikkelse med lange klør (Warlock kaller dem fram)
  DEF.ghoul = () => {
    const f = 0x8f9a78, d = 0x4e5742, R = human({ skin: f, torso: 'bare', arms: 'bare', legs: 'bare', arm: 0.9, wide: 0.9, scale: 1.25, glove: d, face: false, belt: false });
    R.joints.body.r = [0.45, 0, 0]; R.joints.head.p = [0, 0.73, 0.1]; R.joints.head.r = [-0.4, 0, 0];
    for (let k = 0; k < 3; k++) R.on('body').add(ring(0.135 + k * 0.012, 0.011, 5, 16), 'matte', C.bone, 0, 0.47 + k * 0.06, 0.008, PI / 2, 0, 0, 0.95, 0.85, 1); for (let k = 0; k < 5; k++) R.add(cone(0.022, 0.07, 4), 'matte', C.bone, 0, 0.72 - k * 0.075, -0.14, -1.2);
    for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2; R.add(cone(0.05, 0.17, 4), 'matte', k % 2 ? 0x3d3428 : 0x2f281f, Math.sin(a) * 0.13, 0.28, Math.cos(a) * 0.1, PI, a, 0, 1, 1, 0.4); }
    R.on('head').add(ball(0.11, 12, 9), 'matte', f, 0, 0.045, 0, 0, 0, 0, 0.92, 1, 1).add(box(0.095, 0.055, 0.08, 0.018), 'matte', d, 0, -0.045, 0.06).add(box(0.075, 0.025, 0.02, 0.004), 'matte', 0x180c0a, 0, -0.022, 0.1); for (let k = -1; k < 2; k++) R.add(cone(0.008, 0.028, 4), 'matte', C.bone, k * 0.022, -0.025, 0.112, PI);
    S2(s => R.add(gem(0.02, 0.8), 'glow', 0x9af06a, s * 0.042, 0.05, 0.096).add(plate([[0, -0.03], [0.13 * s, 0.05], [0, 0.035]], 0.012, 0.006), 'matte', f, s * 0.085, 0.045, -0.01, 0, s * 0.35));
    for (const n of ['armL', 'armR']) { R.on(n); for (let k = -1; k < 2; k++) R.add(cone(0.014, 0.15, 5), 'matte', C.bone, k * 0.03, -0.36, 0.07, PI - 0.35); }
    return { R, swingBase: -0.8 };
  };
  // Angel: ånden til en død Field Priest
  DEF.angel = () => {
    const w = 0xf4efe2, R = human({ torso: 'cloth', cloth: w, arms: 'sleeve', sleeve: w, trim: 0xe9e4d6, trimCls: 'matte', skin: 0xf2dcc4 }); robe(R, 'matte', w, 0xe9e4d6);
    R.on('head').add(dome(0.115, 0.6, 14, 8), 'matte', 0xe8dcc0, 0, 0.05, -0.012, -0.3).add(ring(0.115, 0.012, 5, 24), 'glow', 0xfff0c4, 0, 0.245, -0.01, PI / 2 - 0.15);
    S2(s => { R.joint('wing' + s, 'body', s * 0.08, 0.64, -0.12); for (let k = 0; k < 7; k++) R.add(plate(featherShape(0.075, 0.55 - k * 0.045), 0.01, 0.005), 'matte', w, s * (0.05 + k * 0.012), 0.12 - k * 0.05, -k * 0.006, 0, 0, -s * (0.75 + k * 0.26), 1, 1, 1, { tip: 0xffffff, grad: 0.1 }); });
    R.joint('muzzle', 'body', 0, 0.55, 0.2).add(gem(0.04, 1.3), 'glow', 0xfff0c4);
    return { R, muzzle: 'muzzle', wings: true };
  };
  DEF.flamepriest = up => {
    const pu = 0x4a2f96, R = human({ torso: 'cloth', cloth: pu, arms: 'sleeve', sleeve: pu, brow: 0xd8d4e0 });
    robe(R, 'matte', pu, C.gold); R.cloth = 0x3a2278;
    // stjernebord, stola i lagfarge, langt hvitt skjegg
    R.on('body').add(plate([[-0.06, 0], [0.06, 0], [0.085, -0.5], [0, -0.55], [-0.085, -0.5]].reverse(), 0.012, 0.007), 'team', C.W, 0, 0.625, 0.148, -0.15); for (const y of [0.17, 0.27]) R.add(gem(0.024, 1.6), 'metal', C.gold, 0, y, 0.232 - (y - 0.17) * 0.14, 0, 0, 0, 1, 1, 0.4);
    R.add(lathe([[0.24, 0], [0.2, 0.055], [0.11, 0.13]], 20), 'matte', 0x33207a, 0, 0.575, 0, 0, 0, 0, 1.08, 1, 0.82).add(ring(0.236, 0.013, 5, 24), 'metal', C.gold, 0, 0.58, 0, PI / 2, 0, 0, 1.08, 0.82, 1).add(gem(0.03, 1.2), 'glow', 0xb070ff, 0, 0.64, 0.165);
    R.on('head').add(tube([[0, -0.02, 0.07], [0, -0.13, 0.12], [0.01, -0.28, 0.11]], [0.068, 0.07, 0.006], 8, 10), 'matte', 0xe6e2ea); S2(s => R.add(tube([[0, 0.0, 0.105], [s * 0.05, -0.03, 0.11], [s * 0.085, -0.09, 0.1]], [0.018, 0.016, 0.003], 6, 6), 'matte', 0xf2eff4).add(ball(0.05, 8, 6), 'matte', 0xe6e2ea, s * 0.075, 0.0, -0.02, 0, 0, 0, 0.7, 1.3, 1));
    // langt hvitt hår (Aron 23.12, erstatter hatten): skill i midten, lokker nedover ryggen og foran skuldrene, og en smal gullring med blå stein
    const hw = 0xf1eef5, hs = 0xcfcad8, lock = (pts, r, c) => R.add(tube(pts, r, 7, 12), 'matte', c, 0, 0, 0, 0, 0, 0, 1, 1, 1, { tip: hs });
    R.add(dome(0.142, 0.56, 18, 9), 'matte', hw, 0, 0.055, -0.018, -0.32, 0, 0, 1.02, 0.98, 1.04);
    for (let k = 0; k < 9; k++) { const a = (k - 4) / 4, x = Math.sin(a * 1.45), z = -Math.cos(a * 1.45); lock([[x * 0.05, 0.155, z * 0.05 - 0.02], [x * 0.118, 0.07, z * 0.11 - 0.025], [x * 0.135, -0.08, z * 0.15 - 0.035], [x * 0.165, -0.24, z * 0.185 - 0.05], [x * 0.14 + (k % 2 - 0.5) * 0.03, -0.44 + Math.abs(a) * 0.07 - (k % 2) * 0.03, z * 0.2 - 0.05]], [0.03, 0.042, 0.046, 0.038, 0.004], k % 2 ? hs : hw); }
    S2(s => { lock([[s * 0.016, 0.168, 0.035], [s * 0.088, 0.13, 0.07], [s * 0.132, 0.03, 0.04], [s * 0.148, -0.1, 0.07], [s * 0.155, -0.22, 0.13], [s * 0.135, -0.34, 0.155]], [0.016, 0.024, 0.027, 0.028, 0.024, 0.003], hw); });
    R.add(ring(0.143, 0.009, 5, 26), 'metal', C.gold, 0, 0.105, -0.002, PI / 2 - 0.1, 0, 0, 1, 1.03, 1).add(gem(0.02, 1.3), 'glow', 0xb070ff, 0, 0.12, 0.146);
    if (up) {
      R.on('weapon'); starStaff(R); R.joint('muzzle', 'weapon', 0, 0.79, 0).add(gem(0.078, 1.5), 'glow', 0xfffffe);
      R.joint('orbit', 'weapon', 0, 0.79, 0); for (let k = 0; k < 6; k++) { const a = k * PI / 3; R.add(gem(k % 2 ? 0.032 : 0.042, 1.9), 'glow', k % 2 ? 0xc9a2fe : 0xf2ecfe, Math.cos(a) * 0.29, k % 2 ? 0.09 : -0.06, Math.sin(a) * 0.27, 0, a, 0.25); }
      return { R, anim: 'cast', muzzle: 'muzzle', spin: 'orbit', glowK: 1.45, glowA: 0.53 };
    }
    R.on('weapon'); arcaneStaff(R); R.joint('muzzle', 'weapon', 0, 0.75, 0).add(gem(0.058, 1.55), 'glow', 0xb060ff);
    return { R, anim: 'cast', muzzle: 'muzzle', spin: 'muzzle' };
  };
  DEF.grove = () => {
    const gr = 0x47682a, R = human({ torso: 'cloth', cloth: gr, arms: 'sleeve', sleeve: 0x3a5524, trim: 0x8a6a3a });
    robe(R, 'matte', gr, 0x8a6a3a);
    for (let k = 0; k < 18; k++) { const a = k / 18 * PI * 2; R.on('body').add(plate(leafShape(0.045, 0.15), 0.01, 0.006), 'matte', [C.leaf, C.moss, 0xa0a83a][k % 3], Math.sin(a) * (0.17 + (k % 2) * 0.03), 0.36 - (k % 2) * 0.09, Math.cos(a) * (0.145 + (k % 2) * 0.03), PI - Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3); }
    R.add(plate([[-0.05, 0], [0.05, 0], [0.06, -0.3], [0, -0.36], [-0.06, -0.3]].reverse(), 0.012, 0.007), 'team', C.W, 0, 0.375, 0.165, -0.18);
    for (const n of ['armL', 'armR']) { const s = n === 'armL' ? -1 : 1; for (let k = 0; k < 7; k++) R.on(n).add(plate(leafShape(0.05, 0.17), 0.012, 0.007), 'matte', [C.leaf, C.moss, 0xa0a83a][k % 3], s * (0.01 + (k % 2) * 0.03), 0.05 - (k % 2) * 0.02, (k - 3) * 0.032, PI - (k - 3) * 0.22, 0, s * (0.75 + (k % 2) * 0.25)); }
    // hette, barkmaske med glødende øyne, stort gevir og mosekrage
    R.on('head').add(lathe([[0.14, 0], [0.13, 0.09], [0.12, 0.17], [0.07, 0.225], [0, 0.245]], 16), 'matte', 0x3a5524, 0, -0.08, -0.025, -0.1).add(plate(mirror([[0, -0.13], [0.05, -0.08], [0.075, 0.02], [0.06, 0.08], [0, 0.1]]), 0.02, 0.012, 4), 'matte', C.wood, 0, 0.03, 0.125).add(ring(0.1, 0.016, 6, 18), 'matte', C.moss, 0, 0.03, 0.078, -0.08, 0, 0, 0.95, 1.12, 1);
    S2(s => { R.add(gem(0.017, 0.8), 'glow', 0x8aff5a, s * 0.032, 0.05, 0.142); const A = (p, r) => R.add(tube(p.map(q => [q[0] * s, q[1], q[2]]), r, 6, 10), 'matte', C.wood, 0, 0, 0, 0, 0, 0, 1, 1, 1, { tip: C.bone }); A([[0.06, 0.12, 0], [0.13, 0.2, -0.03], [0.17, 0.32, -0.02], [0.15, 0.43, 0.02]], [0.026, 0.02, 0.014, 0.003]); A([[0.12, 0.19, -0.03], [0.2, 0.22, 0], [0.25, 0.3, 0.03]], [0.017, 0.012, 0.003]); A([[0.165, 0.3, -0.02], [0.23, 0.36, -0.03], [0.24, 0.43, -0.02]], [0.013, 0.009, 0.003]); A([[0.1, 0.165, -0.01], [0.11, 0.2, 0.06], [0.1, 0.27, 0.09]], [0.013, 0.01, 0.003]); });
    R.on('body').add(ring(0.12, 0.045, 7, 18), 'matte', C.moss, 0, 0.68, -0.01, PI / 2, 0, 0, 1.2, 0.95, 0.8);
    R.on('weapon'); druidStaff(R);
    return { R };
  };

  // ---------- Dyr ----------
  // Firbeint kropp. Bein er egne ledd, så de kan gå.
  function beast(o) {
    const R = new Rig(), f = o.fur, d = o.dark; R.joint('body', 'root', 0, 0, 0, 0, 0, 0, o.scale).joint('legs', 'root', 0, 0, 0, 0, 0, 0, o.scale);
    const { len: L, w: W, h: H } = o, T0 = o.girth;
    [['legA', -1, 1], ['legB', 1, 1], ['legC', -1, -1], ['legD', 1, -1]].forEach(([n, sx, sz]) => {
      R.joint(n, 'legs', sx * W * 0.62, H + 0.04, sz * L * 0.34); const r = o.leg;
      if (sz > 0) R.add(tube([[0, 0.05, 0], [sx * 0.01, -H * 0.4, -0.01], [0, -H * 0.72, 0.0], [0, -H, 0.01]], [r * 1.75, r * 1.25, r * 0.85, r * 0.9], 8, 10), 'matte', f);
      else R.add(tube([[0, 0.05, 0.02], [sx * 0.01, -H * 0.38, 0.05], [0, -H * 0.62, -0.05], [0, -H, 0.0]], [r * 2.1, r * 1.5, r * 0.8, r * 0.85], 8, 10), 'matte', f);
      R.add(box(r * 2.3, r * 1.1, r * 3, r * 0.45), 'matte', d, 0, -H + 0.005 - 0.04 + r * 0.55, r * 0.7); for (let k = -1; k < 2; k++) R.add(cone(r * 0.26, r * 1.1, 5), 'matte', C.bone, k * r * 0.72, -H - 0.04 + r * 0.45, r * 2.3, PI / 2 + 0.3);
    });
    const y = H + T0 * 0.8;
    R.on('body').add(tube([[0, y - 0.02, -L * 0.52], [0, y + 0.02, -L * 0.3], [0, y, 0], [0, y + T0 * 0.12, L * 0.3], [0, y + T0 * 0.1, L * 0.5]], [T0 * 0.45, T0 * 0.95, T0 * 0.86, T0 * 1.08, T0 * 0.62], 14, 18), 'matte', f, 0, 0, 0, 0, 0, 0, W / T0 * 1.0, 1, 1);
    R.joint('head', 'body', 0, y + T0 * o.headY, L * 0.52);
    return { R, y };
  }
  // Pelstust: en smal, bøyd pigg. a = vinkel rundt ryggraden (0 = rett opp), lean = hvor mye den ligger bakover.
  function furSpike(R, x, y, z, a, lean, len, w, col, tip) {
    const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -a).multiply(new T.Quaternion().setFromAxisAngle(new V3(1, 0, 0), -lean)));
    R.add(tube([[0, -0.02, 0], [0, len * 0.5, len * 0.1], [0, len, -len * 0.06]], [w, w * 0.8, 0.002], 5, 4), 'matte', col, x, y, z, e.x, e.y, e.z, 1.25, 1, 0.7, { tip });
  }
  DEF.wolf = up => {
    const f = 0x474a4f, d = 0x303236, li = 0x757a81, tip = 0x55595f, H = 0.35, L = 0.8, y = 0.47, R = new Rig();
    R.joint('body', 'root', 0, 0, 0, 0, 0, 0, 1.08).joint('legs', 'root', 0, 0, 0, 0, 0, 0, 1.08);
    // bein: kraftige skuldre og lår, smale legger, store poter med klør
    [['legA', -1, 1], ['legB', 1, 1], ['legC', -1, -1], ['legD', 1, -1]].forEach(([n, sx, sz]) => {
      R.joint(n, 'legs', sx * 0.1, H + 0.04, sz * L * 0.34);
      if (sz > 0) R.add(tube([[-sx * 0.01, 0.1, -0.02], [sx * 0.012, -0.06, -0.02], [sx * 0.012, -0.2, 0.01], [sx * 0.01, -H - 0.01, 0.0]], [0.075, 0.066, 0.036, 0.032], 8, 10), 'matte', f);
      else R.add(tube([[-sx * 0.015, 0.09, 0.03], [sx * 0.012, -0.05, 0.055], [sx * 0.012, -0.17, -0.055], [sx * 0.01, -0.22, -0.075], [sx * 0.01, -H - 0.01, -0.01]], [0.08, 0.082, 0.036, 0.03, 0.03], 8, 12), 'matte', f);
      furSpike(R, sx * 0.02, sz > 0 ? -0.1 : -0.02, sz > 0 ? -0.06 : -0.03, sx * 0.5, 2.3, 0.1, 0.022, d, f);
      R.add(box(0.088, 0.045, 0.12, 0.018), 'matte', d, sx * 0.01, -H - 0.015, 0.03);
      if (up) for (let k = -1; k < 2; k++) R.add(tube([[0, 0, 0], [0, 0.028, 0.055], [0, 0.0, 0.115], [0, -0.03, 0.14]], [0.019, 0.018, 0.011, 0.001], 6, 8), 'glow', 0xff2c17, sx * 0.01 + k * 0.034, -H - 0.012, 0.075, 0, k * 0.22, 0);
      else for (let k = -1; k < 2; k++) R.add(cone(0.011, 0.05, 5), 'matte', C.bone, sx * 0.01 + k * 0.028, -H - 0.02, 0.105, PI / 2 + 0.35);
    });
    // kropp: dyp brystkasse, smal midje og høye skuldre
    R.on('body').add(tube([[0, y + 0.02, -0.42], [0, y + 0.035, -0.27], [0, y + 0.045, -0.06], [0, y + 0.03, 0.17], [0, y + 0.06, 0.34], [0, y + 0.13, 0.45]], [0.06, 0.122, 0.105, 0.165, 0.15, 0.095], 14, 20), 'matte', f, 0, 0, 0, 0, 0, 0, 0.92, 1, 1);
    // man i fire rader, lengst øverst, og en bust langs hele ryggen
    [[0.4, 0.125, 0.17], [0.31, 0.145, 0.2], [0.21, 0.15, 0.2], [0.11, 0.135, 0.17]].forEach(([z, r, l], row) => {
      const n = row % 2 ? 8 : 9; for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * 0.5; furSpike(R, Math.sin(a) * r * 0.88, y + 0.08 - row * 0.012 + Math.cos(a) * r * 0.92, z, a, 1.05 + Math.abs(a) * 0.16, l * (1.1 - Math.abs(a) * 0.16), 0.036, (k + row) % 2 ? d : f, (k + row) % 2 ? f : tip); }
    });
    for (let k = 0; k < 8; k++) furSpike(R, (k % 2 - 0.5) * 0.03, y + 0.145 - k * 0.002, 0.04 - k * 0.055, (k % 2 - 0.5) * 0.4, 1.05, 0.13 - k * 0.005, 0.026, d, f);
    for (let k = 0; k < 5; k++) furSpike(R, (k % 2 - 0.5) * 0.07, y - 0.085 + k * 0.012, 0.2 + k * 0.05, PI + (k % 2 - 0.5) * 0.7, 0.95, 0.11, 0.03, li, tip);   // lys brystpels
    // buskete hale
    R.add(tube([[0, y + 0.03, -0.4], [0, y + 0.06, -0.53], [0, y - 0.03, -0.63], [0, y - 0.13, -0.74]], [0.045, 0.075, 0.07, 0.004], 9, 12), 'matte', f, 0, 0, 0, 0, 0, 0, 1, 1, 1, { tip: d });
    for (let k = 0; k < 9; k++) { const a = k * 2.4; furSpike(R, Math.sin(a) * 0.04, y + 0.045 - (k / 9) * 0.12 + Math.cos(a) * 0.035, -0.49 - k * 0.019, a, 1.3, 0.12, 0.028, k % 2 ? d : f, k % 2 ? f : tip); }
    // hode: lavt og framstrakt, med åpent gap
    R.joint('head', 'body', 0, y + 0.17, 0.47, 0.12);
    R.add(tube([[0, -0.02, -0.08], [0, 0.015, 0.02], [0, 0.005, 0.11], [0, -0.012, 0.19], [0, -0.018, 0.275]], [0.085, 0.1, 0.075, 0.048, 0.034], 10, 14), 'matte', f, 0, 0, 0, 0, 0, 0, 1.08, 0.95, 1);
    R.add(box(0.05, 0.026, 0.2, 0.011), 'matte', d, 0, 0.035, 0.165, 0.16).add(ball(0.023, 8, 6), 'matte', 0x0d0c0c, 0, 0.0, 0.283, 0, 0, 0, 1.15, 0.85, 0.9);
    R.add(box(0.062, 0.024, 0.17, 0.01), 'matte', d, 0, -0.098, 0.16, 0.42).add(box(0.044, 0.012, 0.15, 0.005), 'matte', 0x7d1f1f, 0, -0.082, 0.165, 0.42).add(box(0.05, 0.05, 0.08, 0.01), 'matte', 0x3a0d0d, 0, -0.05, 0.085);
    S2(s => {
      R.add(plate(mirror([[0, 0.17], [0.03, 0.08], [0.046, 0.0]].reverse()), 0.022, 0.008), 'matte', d, s * 0.066, 0.075, -0.015, -0.45, s * 0.35, -s * 0.22).add(plate(mirror([[0, 0.11], [0.024, 0.0]].reverse()), 0.012, 0.004), 'matte', li, s * 0.066, 0.085, 0.004, -0.45, s * 0.35, -s * 0.22);
      if (up) R.joint('eye' + s, 'head', s * 0.064, 0.042, 0.12).add(gem(0.031, 0.65), 'glow', 0xff1408, 0, 0, 0, 0, s * 0.6, s * 0.45).on('head'); else R.add(gem(0.025, 0.6), 'glow', 0xffb021, s * 0.062, 0.042, 0.118, 0, s * 0.6, s * 0.45);
      R.add(box(0.07, 0.016, 0.034, 0.006), 'matte', d, s * 0.05, 0.073, 0.1, 0.3, s * 0.3, s * 0.42);   // skrå bryn gir et sint blikk
      R.add(cone(0.0125, 0.062, 6), 'matte', C.white, s * 0.03, -0.062, 0.252, PI).add(cone(0.011, 0.05, 6), 'matte', C.white, s * 0.024, -0.1, 0.228, 0.25);
      for (let k = 0; k < 3; k++) R.add(cone(0.009, 0.032, 5), 'matte', C.white, s * (0.036 + k * 0.005), -0.052, 0.215 - k * 0.032, PI);
      for (let k = 0; k < 3; k++) furSpike(R, s * 0.075, 0.0 - k * 0.035, 0.03 - k * 0.012, s * (1.45 + k * 0.4), 1.0, 0.12 - k * 0.012, 0.028, k % 2 ? f : li, tip);
    });
    return { R, swing: 'head', anim: 'bear', beast: true, hip: [0, 0.38, -L * 0.34] };
  };
  DEF.barkbear = up => {
    const f = up ? 0x33221a : 0x6a452a, d = up ? 0x17100c : 0x2c1c12, snout = up ? 0x6b4c36 : 0xa5784c, { R, y } = beast({ fur: f, dark: d, len: 0.92, w: 0.3, h: 0.27, girth: 0.28, leg: 0.074, headY: 0.55, scale: 1.12 });
    // barkplater som rustning, mose, sopp og små greiner på ryggen
    R.on('body'); const bark = (x, py, z, rx, rz, s, c) => R.add(plate([[-0.1, -0.09], [0.02, -0.12], [0.11, -0.07], [0.12, 0.05], [0.04, 0.13], [-0.08, 0.1], [-0.13, 0.01]], 0.03, 0.018), 'matte', c, x, py, z, rx - PI / 2, 0, rz, s);
    let k = 0; for (const z of [0.32, 0.14, -0.05, -0.24]) for (const a of [-0.95, -0.35, 0.35, 0.95]) { k++; const r = 0.3 + (k % 2) * 0.012; R.add(plate([[-0.085, -0.1], [0.03, -0.12], [0.09, -0.06], [0.1, 0.06], [0.03, 0.12], [-0.07, 0.09], [-0.11, 0.0]], 0.03, 0.017), 'matte', up ? (k % 3 ? 0x3e2a1c : 0x553b27) : k % 3 ? C.bark : 0x7d5734, Math.sin(a) * r * 1.02, y + 0.02 + Math.cos(a) * r, z, -PI / 2 + 0.12, a, k * 0.7, 1.05); }
    for (const [x, z, s] of [[0.05, 0.24, 0.12], [-0.13, 0.05, 0.1], [0.12, -0.12, 0.13], [-0.05, -0.27, 0.11], [0.2, 0.12, 0.08]]) R.add(rock(s, x * 9, 1), 'matte', C.moss, x, y + 0.31 - x * x, z, 0, 0, 0, 1, 0.42, 1);
    for (const [x, z, h] of [[-0.12, 0.2, 0.09], [-0.17, 0.24, 0.06], [0.16, -0.24, 0.08]]) R.add(cyl(0.012, 0.016, h, 6), 'matte', C.cream, x, y + 0.31 + h / 2, z).add(dome(0.042, 0.5, 10, 5), 'matte', C.red, x, y + 0.31 + h, z, 0, 0, 0, 1, 0.75, 1);
    S2(s => R.add(tube([[s * 0.13, y + 0.26, -0.02], [s * 0.2, y + 0.4, -0.05], [s * 0.18, y + 0.5, -0.09]], [0.022, 0.015, 0.004], 6, 8), 'matte', C.bark).add(plate(leafShape(0.035, 0.1), 0.008, 0.004), 'matte', C.leaf, s * 0.2, y + 0.41, -0.04, 0.4, 0, -s * 0.9));
    R.add(ball(0.055, 8, 6), 'matte', f, 0, y + 0.06, -0.49);
    R.on('head').add(ball(0.175, 16, 12), 'matte', f, 0, 0.02, 0.09, 0, 0, 0, 1.06, 0.95, 1).add(box(0.15, 0.11, 0.18, 0.045), 'matte', snout, 0, -0.045, 0.27).add(ball(0.036, 8, 6), 'matte', 0x15100c, 0, 0.0, 0.365, 0, 0, 0, 1.2, 0.85, 0.8).add(box(0.11, 0.035, 0.13, 0.015), 'matte', d, 0, -0.112, 0.245, 0.15).add(plate([[-0.08, -0.06], [0.07, -0.07], [0.09, 0.03], [0, 0.09], [-0.09, 0.04]], 0.025, 0.014), 'matte', C.bark, 0, 0.165, 0.13, -1.0);
    S2(s => R.add(ball(0.06, 10, 7), 'matte', f, s * 0.13, 0.155, 0.02, 0, 0, 0, 1, 1, 0.6).add(ball(0.036, 8, 6), 'matte', snout, s * 0.13, 0.155, 0.045, 0, 0, 0, 1, 1, 0.5).add(gem(0.021, 0.8), 'matte', 0xc98a2c, s * 0.075, 0.055, 0.235).add(box(0.075, 0.024, 0.04, 0.009), 'matte', d, s * 0.075, 0.092, 0.225, 0, 0, s * 0.3).add(cone(0.017, 0.07, 6), 'matte', C.bone, s * 0.048, -0.105, 0.335, PI));
    // gevir med Roar: tykke, greinete stenger med lyse spisser og litt mose ved roten
    if (up) S2(s => {
      const A = (p, r) => R.add(tube(p.map(q => [q[0] * s, q[1], q[2]]), r, 7, 12), 'matte', 0x6b4a30, 0, 0, 0, 0, 0, 0, 1, 1, 1, { tip: 0xe6d8b4 });
      A([[0.08, 0.16, 0.06], [0.2, 0.27, 0.02], [0.34, 0.36, 0.0], [0.42, 0.52, 0.05], [0.37, 0.69, 0.12]], [0.044, 0.038, 0.032, 0.023, 0.004]);
      A([[0.18, 0.255, 0.02], [0.21, 0.35, 0.1], [0.2, 0.47, 0.17]], [0.028, 0.02, 0.003]); A([[0.31, 0.34, 0.0], [0.31, 0.46, -0.05], [0.27, 0.6, -0.06]], [0.027, 0.019, 0.003]);
      A([[0.36, 0.38, 0.01], [0.48, 0.42, 0.04], [0.56, 0.52, 0.09]], [0.026, 0.018, 0.003]); A([[0.42, 0.52, 0.05], [0.51, 0.6, 0.05], [0.53, 0.7, 0.09]], [0.021, 0.014, 0.003]);
      R.add(rock(0.055, s + 3, 1), 'matte', C.moss, s * 0.1, 0.18, 0.06, 0, 0, 0, 1, 0.6, 1);
    });
    return { R, swing: 'head', anim: 'bear', beast: true, gaitF: 0.5, hip: [0, 0.31, -0.92 * 0.34] };   // hip = hoftene, som kroppen reiser seg rundt
  };
  // Fjærvinge: overarm, hånd og to lag svingfjær
  function featherWing(R, s, col, tip, len, cov = [0x74492a, 0x8a5a34]) {
    R.add(tube([[0, 0, 0], [s * len * 0.4, 0.05, 0.05], [s * len * 0.78, 0.03, 0.03], [s * len, 0, -0.04]], [0.06, 0.055, 0.036, 0.01], 8, 12), 'matte', col);
    for (let k = 0; k < 11; k++) { const f = k / 10, x = s * len * (0.1 + f * 0.88), l = 0.24 + Math.sin(f * 2.3) * 0.14 + f * 0.1; R.add(plate(featherShape(0.082, l), 0.008, 0.005), 'matte', col, x, 0.012 - (k % 2) * 0.012, 0.015 - f * 0.03, -PI / 2, 0, -s * (0.05 + f * f * 1.05), 1, 1, 1, { tip, grad: 0.15 }); }
    for (let k = 0; k < 8; k++) { const f = k / 7; R.add(plate(featherShape(0.076, 0.17), 0.01, 0.006), 'matte', cov[k % 2], s * len * (0.08 + f * 0.8), 0.045, 0.045 - f * 0.02, -PI / 2 + 0.1, 0, -s * (0.05 + f * 0.7), 1, 1, 1, { grad: 0.2 }); }
  }
  // Oppgradert ørn: dempet hvit i stedet for kritthvit (Aron 23.12)
  DEF.owl = up => {
    const f = up ? 0xaca491 : 0x67401f, d = up ? 0x6f6450 : 0x2e1b10, W = up ? 0xbdb6a5 : C.white, G = C.gold, R = new Rig(); R.joint('body', 'root', 0, 0, 0, 0, 0, 0, 1.25);
    R.add(tube([[0, 0.2, -0.27], [0, 0.23, -0.1], [0, 0.27, 0.08], [0, 0.39, 0.17]], [0.06, 0.15, 0.17, 0.09], 14, 14), 'matte', f);
    for (let k = 0; k < 20; k++) { const row = k / 5 | 0, a = (k % 5 - 2) * 0.42 + (row % 2) * 0.2; R.add(plate(featherShape(0.075, 0.13), 0.01, 0.006), 'matte', up ? (row % 2 ? 0xb5ad9b : 0x978c74) : row % 2 ? 0x8a5a34 : 0x9c6a3e, Math.sin(a) * 0.155, 0.17 + row * 0.055, 0.12 + Math.cos(a) * 0.05 + row * 0.012, PI + 0.35, a * 0.8, 0, 0.95); }
    for (let k = 0; k < 7; k++) R.add(plate(featherShape(0.08, 0.3 - Math.abs(k - 3) * 0.02), 0.01, 0.006), 'matte', W, (k - 3) * 0.022, 0.2 - Math.abs(k - 3) * 0.006, -0.23, -PI / 2 - 0.18, 0, -(k - 3) * 0.16, 1, 1, 1, { tip: up ? d : 0xffffff });
    // beina er et eget ledd, så klørne kan strekkes fram i angrepet
    R.joint('claws', 'body', 0, 0.14, -0.02);
    S2(s => { R.add(ball(0.066, 10, 8), 'matte', f, s * 0.08, -0.01, 0, 0, 0, 0, 0.9, 1.3, 1).add(tube([[s * 0.08, 0.09, -0.02], [s * 0.085, 0.0, 0.03]], [0.026, 0.022], 7, 4), 'matte', 0xe2a63a, 0, -0.14, 0.02); for (let k = -1; k < 3; k++) { const a = k < 2 ? k * 0.55 : PI; R.add(tube([[s * 0.085, 0, 0.03], [s * 0.085 + Math.sin(a) * 0.05, 0.005, 0.03 + Math.cos(a) * 0.06], [s * 0.085 + Math.sin(a) * 0.07, -0.05, 0.03 + Math.cos(a) * 0.085]], [0.019, 0.02, 0.004], 6, 6), 'matte', 0xe2a63a, 0, -0.14, 0.02).add(cone(0.014, 0.065, 6), 'matte', 0x3a3336, s * 0.085 + Math.sin(a) * 0.073, -0.195, 0.05 + Math.cos(a) * 0.09, PI); } });
    R.joint('head', 'body', 0, 0.46, 0.2); R.add(ball(0.112, 16, 12), 'matte', W, 0, 0, 0, 0, 0, 0, 0.92, 0.95, 1.12); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; R.add(plate(featherShape(0.058, 0.12), 0.01, 0.006), 'matte', W, Math.sin(a) * 0.075, -0.045 + Math.cos(a) * 0.03, -0.045 - Math.cos(a) * 0.03, PI + 0.5 * Math.cos(a), 0, -Math.sin(a) * 0.55); }
    for (let k = 0; k < 3; k++) R.add(plate(featherShape(0.045, 0.11), 0.01, 0.006), 'matte', W, (k - 1) * 0.035, 0.07, -0.07, -1.2, 0, -(k - 1) * 0.3);
    R.add(tube([[0, 0.0, 0.09], [0, 0.012, 0.17], [0, -0.03, 0.225], [0, -0.085, 0.225]], [0.046, 0.042, 0.026, 0.003], 8, 12), 'matte', 0xf2ab1c).add(box(0.05, 0.02, 0.09, 0.008), 'matte', 0xc47e12, 0, -0.045, 0.14, 0.15);
    S2(s => R.add(gem(0.019, 0.8), 'matte', 0xe0a020, s * 0.064, 0.022, 0.085).add(box(0.07, 0.02, 0.04, 0.008), 'matte', C.cream, s * 0.062, 0.05, 0.085, 0.1, s * 0.5, s * 0.32));
    S2(s => { R.joint('wing' + s, 'body', s * 0.12, 0.36, 0.04); featherWing(R, s, f, d, 0.78, up ? [0x92866c, 0xb5ad9b] : undefined); });
    if (up) {   // liten gullplate på brystet og en smal gullring rundt hodet, hvit fjærkrone (Aron 23.12: mindre gull)
      R.on('body').add(plate(mirror([[0, -0.13], [0.06, -0.06], [0.105, 0.03], [0.07, 0.07], [0, 0.05]]), 0.016, 0.01, 2), 'metal', G, 0, 0.3, 0.232, -0.35).add(gem(0.03, 1.5), 'matte', 0xf4ead0, 0, 0.31, 0.25);
      R.on('head').add(ring(0.106, 0.011, 5, 20), 'metal', G, 0, 0.045, -0.005, PI / 2 - 0.25); for (let k = 0; k < 5; k++) R.add(plate(featherShape(0.045, 0.2 - Math.abs(k - 2) * 0.03), 0.01, 0.006), 'matte', W, (k - 2) * 0.03, 0.085 - Math.abs(k - 2) * 0.008, -0.04, -0.85, 0, -(k - 2) * 0.28);
    }
    return { R, swing: 'head', anim: 'talon', wings: true, slow: 0.25 };
  };
  // Skinnvinge: fingerbein med hud spent imellom
  function skinWing(R, s, L, bone, skin, claw) {
    const y = 0.1 * L, fingers = [[1.0, 0.34], [0.86, 0.66], [0.6, 0.8], [0.28, 0.74]].map(p => [p[0] * L, p[1] * L]), wrist = [0.46 * L, -0.12 * L];
    const pts = [[0, 0], [0.24 * L, -0.12 * L], wrist, [0.78 * L, 0.02 * L], fingers[0], [0.9 * L, 0.46 * L], fingers[1], [0.7 * L, 0.64 * L], fingers[2], [0.42 * L, 0.64 * L], fingers[3], [0.12 * L, 0.52 * L], [0, 0.36 * L]].map(p => [p[0] * s, p[1]]); if (s > 0) pts.reverse();
    const g = plate(pts, 0.008, 0.004), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = Math.abs(p.getX(i)) / L; p.setZ(i, p.getZ(i) + Math.sin(Math.min(1, u) * PI) * y); } g.computeVertexNormals();
    // omriss i xy, legges flatt: +y i omrisset blir bakover (-z)
    R.add(g, 'matte', skin, 0, 0, 0, -PI / 2, 0, 0, 1, 1, 1, { grad: 0.5 });
    const at = q => [q[0] * s, Math.sin(Math.min(1, q[0] / L) * PI) * y + 0.012, -q[1]];
    R.add(tube([[0, 0, 0], at([0.24 * L, -0.13 * L]), at(wrist)], [0.05 * L, 0.042 * L, 0.034 * L], 7, 10), 'matte', bone);
    for (const q of fingers) R.add(tube([at(wrist), at([(wrist[0] + q[0]) / 2 + 0.03 * L, (wrist[1] + q[1]) / 2 - 0.03 * L]), at(q)], [0.028 * L, 0.02 * L, 0.006 * L], 6, 8), 'matte', bone);
    const w = at(wrist); R.add(tube([w, [w[0] + s * 0.02 * L, w[1] + 0.06 * L, w[2] + 0.07 * L], [w[0] + s * 0.07 * L, w[1] + 0.05 * L, w[2] + 0.13 * L]], [0.03 * L, 0.02 * L, 0.003 * L], 6, 6), 'matte', claw);
  }
  DEF.dragon = up => {
    const f = up ? 0x480b0d : 0xa92c1c, d = up ? 0x1e0506 : 0x4b120e, be = up ? 0x7d3a30 : 0xe0a350, ho = 0x17151a, HT = { tip: 0x2c2930 }, cl = up ? 0x17151a : C.bone, ti = up ? 0xc01810 : 0xe07a30, R = new Rig(); R.joint('body', 'root', 0, 0, 0, 0, 0, 0, 1.4);
    // Slankere (Aron 23.12): kroppen klemmes sammen mot ryggraden, beina og hodet bare i bredden
    const SP = [[-1.08, 0.4], [-0.88, 0.31], [-0.64, 0.29], [-0.38, 0.35], [-0.1, 0.44], [0.16, 0.5], [0.36, 0.53], [0.6, 0.53]], mid = z => { let k = 0; while (k < SP.length - 2 && z > SP[k + 1][0]) k++; const [a, b] = [SP[k], SP[k + 1]], t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; };
    const slim = (x, y, z) => [x * 0.55, mid(z) + (y - mid(z)) * 0.68, z]; R.warp = slim;
    // Bygd som en proto-drake (Aron 23.12): framoverlent kropp, kort nakke, enormt underbitt, to kraftige bein, vinger som armer og piggklubbe på halen
    R.add(tube([[0, 0.4, -1.08], [0.04, 0.31, -0.88], [0, 0.29, -0.64], [0, 0.35, -0.38], [0, 0.44, -0.1], [0, 0.5, 0.16], [0, 0.53, 0.36], [0, 0.53, 0.52]], [0.06, 0.058, 0.09, 0.165, 0.245, 0.27, 0.215, 0.165], 14, 34), 'matte', f);
    R.add(ball(0.2, 14, 10), 'matte', f, 0, 0.62, 0.1, 0, 0, 0, 1.35, 0.75, 1.15);   // pukkel av skuldermuskler
    for (let k = 0; k < 13; k++) { const z = -0.46 + k * 0.078, q = Math.max(0, Math.min(1, (z + 0.5) / 0.6)), rr = z < 0.16 ? 0.12 + q * 0.145 : 0.265 - (z - 0.16) * 0.25, yc = 0.33 + q * 0.17; R.add(box(rr * 1.15, 0.045, 0.1, 0.018), 'matte', be, 0, yc - rr * 0.88, z, z < 0.16 ? -0.2 : -0.32); }
    // rygg: store, skjeve pigger i midten og mindre på hver side
    for (let k = 0; k < 13; k++) { const z = 0.36 - k * 0.105, q = k / 12, y = z > 0.1 ? 0.72 : z > -0.4 ? 0.72 - (0.1 - z) * 0.5 : 0.47 - (-0.4 - z) * 0.25, h = (k % 2 ? 0.17 : 0.25) * (1 - q * 0.5); R.add(cone(0.045 - q * 0.018, h, 5), 'matte', d, (k % 2 - 0.5) * 0.015, y + h * 0.25, z, -0.6, 0, 0, 1, 1, 1, { tip: ti }); if (k < 6) S2(s => R.add(cone(0.028, 0.11, 5), 'matte', d, s * (0.15 - k * 0.012), y - 0.035, z - 0.03, -0.6, 0, -s * 0.6, 1, 1, 1, { tip: ti })); }
    for (let k = 0; k < 24; k++) { const row = k / 6 | 0, a = 0.62 + (k % 6) * 0.25; S2(s => R.add(plate(leafShape(0.046, 0.105), 0.014, 0.008), 'matte', up ? (row % 2 ? 0x5c1012 : 0x36080a) : row % 2 ? 0xc23a24 : 0x8c2216, s * Math.sin(a) * (0.262 - row * 0.014), 0.485 - row * 0.024 + Math.cos(a) * (0.25 - row * 0.014), 0.2 - row * 0.115, -PI / 2, s * a, 0)); }
    R.warp = null;
    // halen ender i en klubbe med pigger
    R.add(rock(0.095, 4, 1), 'matte', d, 0, 0.42, -1.12); for (const [x, y, rx, rz] of [[1, 0, 0, -1.57], [-1, 0, 0, 1.57], [0, 1, 0, 0], [0.7, 0.7, -0.5, -0.8], [-0.7, 0.7, -0.5, 0.8], [0, 0, -1.57, 0]]) R.add(cone(0.032, 0.17, 6), 'matte', ho, x * 0.13, 0.42 + y * 0.13, -1.12 - (x || y ? 0 : 0.15), rx, 0, rz, 1, 1, 1, HT);
    // to kraftige bakbein med grove klør
    R.warp = (x, y, z) => [x * 0.68, y, z];
    S2(s => { const z = -0.12; R.add(tube([[s * 0.17, 0.38, z], [s * 0.27, 0.25, z + 0.08], [s * 0.24, 0.12, z - 0.05], [s * 0.24, 0.04, z + 0.02]], [0.12, 0.1, 0.05, 0.05], 9, 12), 'matte', f).add(box(0.12, 0.05, 0.15, 0.02), 'matte', d, s * 0.24, 0.02, z + 0.06); for (let k = -1; k < 2; k++) R.add(tube([[s * 0.24 + k * 0.042, 0.03, z + 0.11], [s * 0.24 + k * 0.055, 0.04, z + 0.18], [s * 0.24 + k * 0.058, -0.03, z + 0.225]], [0.026, 0.022, 0.002], 6, 7), 'matte', cl); R.add(cone(0.022, 0.09, 5), 'matte', cl, s * 0.24, 0.02, z - 0.06, -PI / 2 - 0.4); });
    // hode: bredt og flatt med tung panne, kort butt snute og en kjeve som stikker lenger fram enn overmunnen
    R.joint('head', 'body', 0, 0.55, 0.6, 0.05, 0, 0, 0.8); R.warp = (x, y, z) => [x * 0.84, y * 0.92, z];   // hodet 20 % mindre (Aron 23.12)
    R.add(ball(0.17, 14, 10), 'matte', f, 0, 0.03, 0.0, 0, 0, 0, 1.12, 0.8, 1.05).add(box(0.25, 0.115, 0.25, 0.045), 'matte', f, 0, 0.035, 0.14).add(box(0.19, 0.075, 0.1, 0.03), 'matte', f, 0, 0.03, 0.28).add(box(0.07, 0.035, 0.24, 0.014), 'matte', d, 0, 0.1, 0.17);
    R.add(box(0.27, 0.085, 0.32, 0.035), 'matte', f, 0, -0.13, 0.13, 0.2).add(box(0.24, 0.08, 0.13, 0.035), 'matte', f, 0, -0.165, 0.31, 0.02).add(box(0.2, 0.03, 0.3, 0.01), 'matte', 0x3a0d0d, 0, -0.085, 0.15, 0.2).add(ball(0.07, 10, 7), 'matte', 0x7a1a10, 0, -0.045, 0.1, 0, 0, 0, 1.1, 0.5, 1.5);
    for (let k = 0; k < 3; k++) R.add(cone(0.026, 0.13 - k * 0.02, 5), 'matte', ho, 0, -0.225 + k * 0.012, 0.3 - k * 0.09, PI + 0.35, 0, 0, 1, 1, 1, HT);   // haketapper
    S2(s => {
      R.add(cone(0.026, 0.15, 6), 'matte', C.white, s * 0.095, -0.075, 0.335, -0.1, 0, -s * 0.12);   // hoggtennene i underkjeven stikker opp utenfor snuten
      for (let k = 0; k < 4; k++) R.add(cone(0.016, 0.075 - k * 0.006, 5), 'matte', C.white, s * 0.118, -0.075 + k * 0.012, 0.25 - k * 0.055, 0, 0, -s * 0.1).add(cone(0.013, 0.055, 5), 'matte', C.white, s * (0.075 + k * 0.012), -0.02, 0.31 - k * 0.055, PI);
      R.add(box(0.12, 0.05, 0.16, 0.018), 'matte', d, s * 0.095, 0.1, 0.1, 0.15, 0, -s * 0.32).add(gem(0.029, 0.7), 'matte', up ? 0xd02a1c : 0xe8b832, s * 0.127, 0.05, 0.175, 0, s * 0.7, s * 0.3).add(ball(0.017, 6, 5), 'matte', 0x120808, s * 0.05, 0.055, 0.332);
      // horn: ett stort par bakover og en krans av pigger langs kinn og kjeve
      R.add(tube([[s * 0.1, 0.1, -0.03], [s * 0.18, 0.18, -0.14], [s * 0.22, 0.2, -0.28], [s * 0.19, 0.29, -0.4]], [0.052, 0.046, 0.03, 0.002], 8, 14), 'matte', ho, 0, 0, 0, 0, 0, 0, 1, 1, 1, HT);
      for (const [x, y, z, h, a] of [[0.17, 0.06, -0.06, 0.2, 1.25], [0.17, -0.03, -0.05, 0.18, 1.6], [0.155, -0.12, 0.0, 0.16, 1.95], [0.145, -0.16, 0.1, 0.12, 2.1]]) R.add(cone(0.032, h, 6), 'matte', ho, s * (x + h * 0.3), y, z - h * 0.32, -0.75, 0, -s * a, 1, 1, 1, HT);
    });
    for (let k = -1; k < 2; k++) R.add(cone(0.03, 0.17 - Math.abs(k) * 0.04, 5), 'matte', d, k * 0.055, 0.17, -0.08, -0.75, 0, -k * 0.3, 1, 1, 1, { tip: ti });
    R.joint('muzzle', 'head', 0, -0.04, 0.34);
    S2(s => { R.warp = slim; R.on('body').add(ball(0.12, 10, 8), 'matte', f, s * 0.2, 0.6, 0.12, 0, 0, 0, 1.1, 0.9, 1.1); R.warp = null; R.joint('wing' + s, 'body', s * 0.115, 0.585, 0.12); R.warp = (x, y, z) => [x, y, z * 0.78];   /* smalere vinger, samme lengde */ skinWing(R, s, 0.98, d, up ? 0x500d0f : 0xc4562a, 0x17151a); R.add(tube([[0, 0, 0], [s * 0.2, 0.035, 0.08], [s * 0.42, 0.09, 0.1]], [0.08, 0.062, 0.042], 8, 10), 'matte', f); R.warp = null; });
    if (up) { R.warp = slim; R.on('body'); for (const [x, y, z, a] of [[0.235, 0.55, 0.26, 0.5], [0.26, 0.45, 0.02, -0.4], [0.2, 0.4, -0.25, 0.4]]) S2(s => R.add(box(0.014, 0.12, 0.014, 0.003), 'matte', 0x8a1a12, s * x, y, z, a, 0, s * 0.35)); }   // røde sprekker langs siden, uten glød (Aron 23.12)
    return { R, swing: 'head', swingAmt: 0.3, muzzle: 'muzzle', wings: true, slow: 0.25 };
  };
  DEF.pitfiend = up => {
    const f = 0xa5382a, d = 0x351310, R = human({ skin: f, torso: 'bare', arms: 'bare', legs: 'bare', arm: 1.1, wide: 0.98, scale: 1.46, glove: f, face: false, belt: false });
    R.joints.head.p = [0, 0.73, 0.1];
    // bryst med glosprekker, ryggpigger, hale
    R.on('body').add(ball(0.14, 14, 9), 'matte', f, 0, 0.65, -0.03, 0, 0, 0, 1.2, 0.68, 0.82); for (const [x, y, a, l] of [[0, 0.53, 0, 0.17], [0.05, 0.6, -0.9, 0.1], [-0.05, 0.6, 0.9, 0.1], [0.045, 0.49, 0.8, 0.08], [-0.045, 0.49, -0.8, 0.08], [0.11, 0.55, 0.2, 0.08], [-0.11, 0.55, -0.2, 0.08]]) R.add(box(0.014, l, 0.014, 0.004), 'glow', 0xff5a12, x, y, 0.15 - x * x * 3.2, 0.05, 0, a);
    for (let k = 0; k < 5; k++) R.add(cone(0.032 - k * 0.003, 0.13 - k * 0.012, 6), 'matte', d, 0, 0.75 - k * 0.085, -0.17 - (k < 2 ? k * 0.01 : 0), -1.15 - k * 0.1, 0, 0, 1, 1, 1, { tip: 0xff7a30 }); R.add(tube([[0, 0.38, -0.1], [0.05, 0.22, -0.28], [0.16, 0.12, -0.4], [0.27, 0.2, -0.44]], [0.065, 0.045, 0.028, 0.012], 8, 14), 'matte', f).add(plate(mirror([[0, 0], [0.05, 0.03], [0, 0.13]]), 0.014, 0.007), 'matte', d, 0.27, 0.19, -0.44, 0, 0, -0.9);
    // jernbelte med lagfarget klede
    R.add(ring(0.146, 0.025, 7, 22), 'metal', C.black, 0, 0.365, 0, PI / 2, 0, 0, 1.0, 0.84, 1.3).add(ball(0.042, 10, 8), 'metal', C.bronze, 0, 0.365, 0.145); R.cloth = 0x3a1a14; tabard(R, 0.27, 0.19, false);
    // hode: kraftig kjeve, glødende øyne og de store kroklete hornene fra kortet
    R.on('head').add(ball(0.105, 14, 11), 'matte', f, 0, 0.035, 0, 0, 0, 0, 0.98, 1.05, 1).add(box(0.13, 0.08, 0.1, 0.03), 'matte', f, 0, -0.025, 0.06).add(box(0.085, 0.022, 0.03, 0.006), 'matte', 0xb8481a, 0, -0.012, 0.104).add(box(0.15, 0.03, 0.05, 0.012), 'matte', d, 0, 0.072, 0.082); for (let k = 0; k < 4; k++) R.add(cone(0.01, 0.034, 5), 'matte', C.bone, -0.033 + k * 0.022, -0.01, 0.12, k % 2 ? 0 : PI);
    S2(s => {
      R.add(gem(0.021, 0.75), 'matte', 0xe0a828, s * 0.042, 0.045, 0.1).add(cone(0.02, 0.06, 5), 'matte', d, s * 0.05, -0.09, 0.07, PI);
      R.warp = (x, y, z) => [s * 0.07 + (x - s * 0.07) * 0.8, 0.085 + (y - 0.085) * 0.8, z * 0.8];   // hornene 20 % mindre, ut fra festet (Aron 23.12)
      if (!up) { lavaHorn(R, s); R.warp = null; return; }
      // Infernal Comet: riflete, sorte horn som svinger ut, opp og fram, med tagger, og et mindre par under (Aron 23.12: mindre, sorte, uten gull)
      const HS = 0.82, BK = 0x141216, BR = 0x2b282e, M1 = [[0.07, 0.085, 0.01], [0.2, 0.1, -0.05], [0.34, 0.18, -0.05], [0.41, 0.34, 0.0], [0.36, 0.5, 0.09], [0.24, 0.6, 0.17]].map(q => [(0.07 + (q[0] - 0.07) * HS) * s, 0.085 + (q[1] - 0.085) * HS, q[2] * HS]), R1 = [0.054, 0.058, 0.052, 0.04, 0.024, 0.002];
      R.add(tube(M1, R1, 9, 28), 'matte', BK); ridges(R, M1, R1, 'matte', BR, 13, 0.0075);
      for (const [x, y, z, l, a] of [[0.27, 0.1, -0.06, 0.1, 2.5], [0.4, 0.2, -0.04, 0.12, 1.9], [0.465, 0.34, 0.0, 0.11, 1.45], [0.42, 0.48, 0.07, 0.08, 1.0]]) R.add(cone(0.022, l * HS, 6), 'matte', BK, s * (0.07 + (x - 0.07) * HS), 0.085 + (y - 0.085) * HS, z * HS, 0, 0, -s * a);
      const M2 = [[0.085, 0.03, -0.02], [0.155, 0.005, -0.035], [0.18, -0.06, 0.015], [0.15, -0.105, 0.09]].map(q => [q[0] * s, q[1], q[2]]), R2 = [0.03, 0.029, 0.02, 0.002];
      R.add(tube(M2, R2, 7, 14), 'matte', BK); ridges(R, M2, R2, 'matte', BR, 6, 0.005); R.warp = null;
    });
    for (const n of ['armL', 'armR']) { const s = n === 'armL' ? -1 : 1; R.on(n); for (let k = 0; k < 3; k++) R.add(cone(0.028, 0.12 - k * 0.02, 6), 'matte', d, s * (0.05 + k * 0.03), 0.07 - k * 0.045, 0, 0, 0, -s * (0.5 + k * 0.45), 1, 1, 1, { tip: 0xff7a30 }); for (let k = -1; k < 2; k++) R.add(cone(0.014, 0.07, 5), 'matte', 0x1d1210, k * 0.032, -0.33, 0.055, PI - 0.2); R.add(ring(0.082, 0.014, 5, 14), 'metal', C.black, 0, -0.18, 0.018, PI / 2); }
    if (up) {
      // hodeskalle av grønn demonild i hånda: panne, kinn og kjeve som lyser, mørke øyehuler og flammer bak
      const SK = 0x86e052, FL = 0x1fae10; R.joint('muzzle', 'armR', 0, -0.39, 0.15).add(ball(0.088, 12, 10), 'glow', SK, 0, 0.03, 0, 0, 0, 0, 0.95, 1, 1.02).add(box(0.095, 0.05, 0.075, 0.015), 'glow', SK, 0, -0.045, 0.035).add(box(0.075, 0.03, 0.07, 0.01), 'glow', SK, 0, -0.095, 0.035, 0.2);
      S2(s => R.add(ball(0.027, 8, 6), 'matte', 0x041004, s * 0.036, 0.02, 0.075, 0, 0, 0, 1.05, 1, 0.7)); R.add(cone(0.014, 0.03, 4), 'matte', 0x041004, 0, -0.022, 0.088); for (let k = 0; k < 5; k++) R.add(box(0.006, 0.034, 0.012, 0.002), 'matte', 0x041004, (k - 2) * 0.016, -0.068, 0.072);
      for (const [x, y, z, h, a, b] of [[0, 0.15, -0.03, 0.22, -0.25, 0], [0.07, 0.11, -0.03, 0.17, -0.3, -0.45], [-0.07, 0.11, -0.03, 0.17, -0.3, 0.45], [0.05, 0.05, -0.08, 0.16, -1.0, -0.3], [-0.05, 0.05, -0.08, 0.16, -1.0, 0.3]]) R.add(cone(0.05, h, 7), 'glow', FL, x, y, z, a, 0, b);
    } else {
      R.joint('muzzle', 'armR', 0, -0.36, 0.13).add(ball(0.062, 12, 9), 'glow', 0xff6a14).add(cone(0.05, 0.13, 7), 'glow', 0xffa52a, 0, 0.07, 0).add(cone(0.026, 0.09, 6), 'glow', 0xffa52a, 0.04, 0.05, 0.01, 0, 0, -0.4).add(cone(0.026, 0.09, 6), 'glow', 0xffa52a, -0.04, 0.05, 0.01, 0, 0, 0.4);
    }
    S2(s => { R.joint('wing' + s, 'body', s * 0.1, 0.7, -0.15); R.joint('wingIn' + s, 'wing' + s, 0, 0, 0, 0.55, s * 0.35, s * 0.35); skinWing(R, s, 0.72, d, 0x82281e, 0x17151a); });
    return { R, anim: 'cast', muzzle: 'muzzle', wings: true, swingBase: -0.35, slow: 0.25, glowA: up ? 0.34 : undefined }   // slow: farten på vinger og bein, 0.25 = 75 % roligere;
  };
  // Gargoyle: levende steinstatue. Lutende kropp, flaggermusvinger, horn, hale og glødende røde øyne (muzzle = mellom øynene, laseren kommer derfra)
  DEF.gargoyle = up => {
    const dim = c => !up ? c : [16, 8, 0].reduce((o, k) => o + (Math.round((c >> k & 255) * 0.74) << k), 0);   // med oppgraderingen er steinen 26 % mørkere (Aron 25.12)
    const f = dim(0x747a84), d = dim(0x3c4048), li = dim(0x9aa1ab), mo = dim(0x5f7040), R = human({ skin: f, torso: 'bare', arms: 'bare', legs: 'bare', arm: 1.3, wide: 1.12, scale: 1.3, glove: f, bracer: d, face: false, belt: false });
    R.joints.body.r = [0.32, 0, 0]; R.joints.head.p = [0, 0.75, 0.09]; R.joints.head.r = [-0.25, 0, 0];
    // rygg, steinplater på brystet, sprekker og litt mose
    R.on('body').add(ball(0.14, 12, 8), 'matte', f, 0, 0.64, -0.04, 0, 0, 0, 1.45, 0.8, 0.95);
    for (let k = 0; k < 3; k++) S2(s => R.add(plate([[0, -0.03], [0.085 - k * 0.012, -0.012], [0.07 - k * 0.012, 0.035], [0, 0.028]].map(p => [p[0] * s, p[1]]), 0.014, 0.008), 'matte', k % 2 ? f : li, s * 0.006, 0.5 - k * 0.055, 0.12 - k * 0.008, 0.1));
    for (const [x, y, a, l] of [[0.07, 0.61, 0.6, 0.09], [0.095, 0.56, -0.5, 0.06], [-0.08, 0.63, -0.7, 0.08]]) R.add(box(0.009, l, 0.012, 0.002), 'matte', 0x1e2025, x, y, 0.132, 0, 0, a);
    for (const [x, y, z, r] of [[0.13, 0.7, 0.0, 0.05], [-0.1, 0.71, -0.06, 0.06], [-0.15, 0.63, 0.05, 0.035]]) R.add(ball(r, 7, 5), 'matte', mo, x, y, z, 0, 0, 0, 1.2, 0.45, 1);
    for (let k = 0; k < 6; k++) R.add(cone(0.03 - k * 0.002, 0.1 - k * 0.009, 5), 'matte', d, 0, 0.75 - k * 0.075, -0.16 + (k > 2 ? (k - 2) * 0.012 : 0), -1.2, 0, 0, 1, 1, 1, { tip: li });
    R.add(tube([[0, 0.37, -0.09], [0.03, 0.24, -0.26], [0.1, 0.18, -0.44], [0.06, 0.26, -0.58]], [0.055, 0.038, 0.024, 0.014], 7, 16), 'matte', f).add(plate(mirror([[0, -0.03], [0.055, 0.02], [0.02, 0.035], [0, 0.11]]), 0.014, 0.008), 'matte', d, 0.06, 0.26, -0.58, -0.7);
    R.add(ring(0.155, 0.024, 6, 20), 'matte', d, 0, 0.375, 0, PI / 2, 0, 0, 1.04, 0.82, 1.3); R.cloth = dim(0x4c5058); tabard(R, 0.22, 0.15, false);
    // hode: tung panne, spisse ører, horn, underbitt med hoggtenner
    R.on('head').add(ball(0.1, 14, 11), 'matte', f, 0, 0.035, 0, 0, 0, 0, 0.96, 1.02, 1.02).add(box(0.125, 0.07, 0.1, 0.026), 'matte', f, 0, -0.03, 0.055).add(box(0.09, 0.014, 0.02, 0.004), 'matte', 0x17181c, 0, -0.01, 0.106).add(cone(0.026, 0.05, 5), 'matte', li, 0, 0.022, 0.108, -0.5);
    S2(s => {
      R.add(box(0.075, 0.03, 0.05, 0.01), 'matte', d, s * 0.04, 0.083, 0.082, 0.2, 0, s * 0.42).add(ball(0.027, 10, 8), 'matte', 0x120608, s * 0.043, 0.045, 0.082, 0, 0, 0, 1.15, 0.9, 0.7);
      if (up) R.joint('eye' + s, 'head', s * 0.045, 0.047, 0.096).add(ball(0.029, 10, 8), 'glow', 0x3cff28, 0, 0, 0, 0, 0, 0, 1.2, 0.9, 0.75).on('head'); else R.add(ball(0.021, 10, 8), 'glow', 0xff1c10, s * 0.043, 0.045, 0.095, 0, 0, 0, 1.2, 0.85, 0.7);
      R.add(cone(0.011, 0.05, 5), 'matte', C.bone, s * 0.036, 0.008, 0.106).add(plate([[0, -0.03], [0.13 * s, 0.05], [0, 0.04]], 0.012, 0.006), 'matte', li, s * 0.08, 0.03, -0.005, 0, s * 0.35);
      R.add(tube([[s * 0.05, 0.1, 0.02], [s * 0.1, 0.18, 0.0], [s * 0.13, 0.26, -0.05], [s * 0.11, 0.33, -0.12]], [0.034, 0.03, 0.02, 0.003], 7, 14), 'matte', d, 0, 0, 0, 0, 0, 0, 1, 1, 1, { tip: li });
    });
    for (const n of ['armL', 'armR']) { R.on(n); for (let k = -1; k < 2; k++) R.add(cone(0.015, 0.085, 5), 'matte', d, k * 0.03, -0.335, 0.06, PI - 0.3); }
    for (const n of ['legL', 'legR']) { R.on(n); for (let k = -1; k < 2; k++) R.add(cone(0.018, 0.08, 5), 'matte', d, k * 0.036, -0.335, 0.15, PI / 2 + 0.3); }
    R.joint('muzzle', 'head', 0, 0.045, 0.115);
    S2(s => { R.joint('wing' + s, 'body', s * 0.09, 0.68, -0.13); R.joint('wingIn' + s, 'wing' + s, 0, 0, 0, -0.1, s * 0.15, s * 0.2); skinWing(R, s, 0.8, d, dim(0x5c626c), li); });
    return { R, swing: 'head', swingAmt: 0.12, muzzle: 'muzzle', wings: true, slow: 0.4, glowK: up ? 1.9 : 1 };
  };
  // Imp: liten ildrød djevel med stort hode, horn, klør og pilhale. Pit Fiend slipper dem løs i kampen, så den er enklere bygd enn de store.
  DEF.imp = () => {
    const f = 0xb8341a, d = 0x3a120e, R = human({ skin: f, torso: 'bare', arms: 'bare', legs: 'bare', arm: 1.05, wide: 0.95, scale: 1.25, glove: d, face: false, belt: false });
    R.joints.body.r = [0.22, 0, 0]; R.joints.head.p = [0, 0.75, 0.07]; R.joints.head.r = [-0.18, 0, 0];
    R.on('body').add(ring(0.145, 0.024, 6, 16), 'matte', d, 0, 0.375, 0, PI / 2, 0, 0, 1, 0.8, 1.4).add(box(0.13, 0.15, 0.02, 0.008), 'matte', d, 0, 0.29, 0.1);
    R.add(tube([[0, 0.37, -0.09], [0.04, 0.24, -0.26], [0.09, 0.3, -0.42], [0.05, 0.44, -0.46]], [0.036, 0.026, 0.018, 0.012], 6, 10), 'matte', f).add(cone(0.05, 0.1, 4), 'matte', d, 0.045, 0.49, -0.46);
    for (let k = 0; k < 3; k++) R.add(cone(0.026, 0.09, 5), 'matte', d, 0, 0.68 - k * 0.1, -0.13, -1.2, 0, 0, 1, 1, 1, { tip: 0xff7a30 });
    R.on('head').add(ball(0.135, 12, 9), 'matte', f, 0, 0.05, 0, 0, 0, 0, 1.05, 0.95, 1).add(box(0.11, 0.05, 0.08, 0.02), 'matte', f, 0, -0.03, 0.09).add(box(0.1, 0.018, 0.02, 0.004), 'glow', 0xff8a1a, 0, -0.012, 0.128);
    S2(s => {
      R.add(gem(0.028, 0.75), 'glow', 0xffd23a, s * 0.052, 0.07, 0.12).add(plate([[0, -0.035], [0.2 * s, 0.07], [0, 0.045]], 0.012, 0.006), 'matte', f, s * 0.11, 0.05, 0, 0, s * 0.35);
      R.add(tube([[s * 0.06, 0.15, 0.02], [s * 0.11, 0.23, 0.02], [s * 0.1, 0.32, 0.07]], [0.034, 0.024, 0.004], 6, 8), 'matte', d, 0, 0, 0, 0, 0, 0, 1, 1, 1, { tip: 0xffb060 });
    });
    for (const n of ['armL', 'armR']) { R.on(n); for (let k = -1; k < 2; k++) R.add(cone(0.016, 0.1, 5), 'matte', C.bone, k * 0.03, -0.34, 0.06, PI - 0.3); }
    return { R, swingBase: -0.7 };
  };
  // Infernal: kjempe av svart stein som holdes sammen av grønn demonild. Kommer ut av krateret etter Pit Fiendens komet.
  DEF.infernal = () => {
    const st = 0x34383a, sd = 0x1f2324, li = 0x4c5250, G = 0x5cff30, R = human({ skin: sd, torso: 'bare', arms: 'bare', legs: 'bare', arm: 1.5, wide: 1.35, scale: 1.35, glove: sd, face: false, belt: false });
    R.joints.body.r = [0.2, 0, 0]; R.joints.head.p = [0, 0.74, 0.12];
    // kropp av kantete blokker med glødende kjerne og sprekker imellom
    R.on('body').add(ball(0.15, 10, 8), 'glow', G, 0, 0.55, 0.02, 0, 0, 0, 1.25, 1, 0.9);
    for (const [x, y, z, r, k] of [[0.12, 0.64, 0.05, 0.13, 1], [-0.12, 0.63, 0.05, 0.135, 2], [0, 0.66, -0.1, 0.16, 3], [0.1, 0.48, 0.07, 0.095, 4], [-0.1, 0.49, 0.07, 0.09, 5], [0, 0.4, 0.01, 0.13, 6], [0.15, 0.52, -0.07, 0.1, 7], [-0.15, 0.52, -0.07, 0.1, 8]]) R.add(rock(r, k * 3), 'matte', k % 3 ? st : li, x, y, z, k, k * 0.7, 0);
    for (let k = 0; k < 4; k++) R.add(cone(0.05 - k * 0.006, 0.2 - k * 0.025, 5), 'matte', sd, (k % 2 ? 1 : -1) * 0.05, 0.8 - k * 0.09, -0.2, -0.9, 0, 0, 1, 1, 1, { tip: G });
    // hode uten hals: steinkjeve, øyne og gap av ild, flammer på toppen
    R.on('head').add(rock(0.115, 5), 'matte', st, 0, 0.05, 0).add(box(0.15, 0.06, 0.1, 0.02), 'matte', sd, 0, -0.045, 0.06).add(box(0.1, 0.026, 0.04, 0.006), 'glow', G, 0, 0.0, 0.1).add(box(0.17, 0.035, 0.06, 0.012), 'matte', sd, 0, 0.1, 0.085);
    for (const [x, h, a] of [[0, 0.2, 0], [0.06, 0.14, -0.3], [-0.06, 0.15, 0.3]]) R.add(cone(0.045, h, 6), 'glow', G, x, 0.12 + h / 2, -0.02, -0.2, 0, a);
    S2(s => R.add(gem(0.026, 0.7), 'glow', 0xd8ff9a, s * 0.048, 0.062, 0.1));
    // tunge never og steinplater på skuldre, armer og bein
    for (const n of ['armL', 'armR']) { const s = n === 'armL' ? -1 : 1; R.on(n).add(rock(0.13, s * 2 + 9), 'matte', li, s * 0.04, 0.03, 0).add(cone(0.05, 0.16, 5), 'matte', sd, s * 0.08, 0.14, 0, 0, 0, -s * 0.5, 1, 1, 1, { tip: G }).add(ring(0.075, 0.018, 6, 14), 'glow', G, 0, -0.13, 0.01, PI / 2).add(rock(0.095, s + 4), 'matte', st, 0, -0.2, 0.02).add(rock(0.125, s + 7), 'matte', sd, 0, -0.34, 0.04); }
    for (const n of ['legL', 'legR']) { const s = n === 'legL' ? -1 : 1; R.on(n).add(rock(0.1, s + 12), 'matte', st, 0, -0.06, 0.01).add(ring(0.07, 0.016, 6, 14), 'glow', G, 0, -0.16, 0, PI / 2).add(rock(0.105, s + 15), 'matte', li, 0, -0.26, 0.02, 0, 0, 0, 1, 0.9, 1.25); }
    return { R, anim: 'infernal' };
  };
  // Trebuchet (Catapult med Shatter): høyt reisverk, lang kastearm med motvekt og slynge. trebAnim i game.js styrer arm, motvekt (counter) og slynge (sling).
  function trebuchet() {
    const R = new Rig(), W1 = C.wood, W2 = C.woodD, H = 1.3; R.joint('body', 'root', 0, 0, 0, 0, 0, 0, 1.1);
    S2(s => {
      R.add(box(0.1, 0.12, 1.5, 0.018), 'matte', W1, s * 0.33, 0.24, 0); for (const z of [-0.66, -0.3, 0.3, 0.66]) R.add(box(0.112, 0.135, 0.05, 0.01), 'metal', C.iron, s * 0.33, 0.24, z).add(ball(0.015, 6, 5), 'metal', C.steel, s * 0.392, 0.24, z);
      for (const z of [-0.5, 0.5]) { R.add(ring(0.15, 0.034, 6, 20), 'matte', W2, s * 0.445, 0.19, z, 0, PI / 2).add(ring(0.178, 0.013, 5, 22), 'metal', C.iron, s * 0.445, 0.19, z, 0, PI / 2, 0, 1, 1, 2.4).add(cyl(0.05, 0.05, 0.12, 10), 'metal', C.steelD, s * 0.45, 0.19, z, 0, 0, PI / 2); for (let k = 0; k < 4; k++) R.add(box(0.034, 0.29, 0.03, 0.008), 'matte', W1, s * 0.445, 0.19, z, k * PI / 4); }
      // A-ramme med tverrstag og jernbeslag, og kort skråstøtte ut til siden
      for (const z of [-0.52, 0.52]) R.add(tube([[s * 0.33, 0.28, z], [s * 0.27, H + 0.03, z * 0.07]], [0.052, 0.044], 6, 4), 'matte', W1);
      R.add(box(0.07, 0.07, 0.62, 0.012), 'matte', W2, s * 0.305, 0.7, 0).add(box(0.13, 0.17, 0.17, 0.02), 'metal', C.iron, s * 0.27, H, 0).add(cyl(0.05, 0.05, 0.07, 12), 'metal', C.gold, s * 0.35, H, 0, 0, 0, PI / 2);
      R.add(plate([[-0.09, 0], [0.09, 0], [0.09, -0.3], [0, -0.38], [-0.09, -0.3]].reverse(), 0.012, 0.006), 'matte', C.red, s * 0.375, 0.68, 0, 0, PI / 2, 0).add(gem(0.035, 1.5), 'metal', C.gold, s * 0.392, 0.5, 0, 0, 0, 0, 0.4, 1, 1);
    });
    for (const z of [-0.68, 0.0, 0.68]) R.add(box(0.74, 0.1, 0.1, 0.018), 'matte', W2, 0, 0.24, z); R.add(cyl(0.036, 0.036, 0.72, 10), 'metal', C.steelD, 0, H, 0, 0, 0, PI / 2);
    for (let k = 0; k < 3; k++) R.add(box(0.075, 0.03, 1.2, 0.006), 'matte', k % 2 ? W1 : W2, (k - 1) * 0.085, 0.3, -0.1);   // renna der steinen ligger
    for (const [x, z, q] of [[-0.2, 0.52, 0.09], [0.2, 0.5, 0.1], [0.19, 0.33, 0.075]]) R.add(rock(q, x * 40, 1), 'matte', C.stone, x, 0.37, z);
    // kastearmen: lang ende bak (-z), kort ende med motvekt foran (+z)
    R.joint('arm', 'body', 0, H, 0, -0.85); R.add(tube([[0, 0, 0.42], [0, 0, 0], [0, 0, -0.6], [0, 0, -1.25]], [0.07, 0.074, 0.054, 0.034], 8, 10), 'matte', W1); for (const z of [0.34, 0.14, -0.14, -0.4, -0.66, -0.92]) R.add(ring(0.079 - Math.max(0, -z) * 0.034, 0.013, 5, 12), Math.abs(z) < 0.2 ? 'metal' : 'matte', Math.abs(z) < 0.2 ? C.iron : C.cream, 0, 0, z);
    R.add(cone(0.022, 0.1, 6), 'metal', C.iron, 0, 0, -1.29, -PI / 2);
    R.joint('counter', 'arm', 0, 0, 0.38, 0.85); S2(s => R.add(box(0.03, 0.2, 0.05, 0.006), 'metal', C.iron, s * 0.1, -0.08, 0)); R.add(box(0.33, 0.34, 0.33, 0.02, 1.18), 'matte', W2, 0, -0.32, 0); for (const y of [-0.2, -0.43]) R.add(box(0.37 + (y + 0.43) * 0.16, 0.05, 0.37 + (y + 0.43) * 0.16, 0.008), 'metal', C.iron, 0, y, 0);
    for (const [x, z, q] of [[-0.08, 0.06, 0.09], [0.08, -0.05, 0.1], [0.05, 0.1, 0.07]]) R.add(rock(q, x * 50, 1), 'matte', C.stone, x, -0.14, z);
    // slynga: to tau ned til en lærlapp med steinen i. Tegnet hengende rett ned.
    R.joint('sling', 'arm', 0, 0, -1.25, -0.7); S2(s => R.add(tube([[s * 0.01, 0, 0], [s * 0.13, -0.42, 0]], [0.009, 0.009], 4, 4), 'matte', C.cream)); R.add(dome(0.17, 0.42, 12, 5), 'matte', C.leatherD, 0, -0.43, 0, PI);
    R.joint('load', 'sling', 0, -0.45, 0).add(rock(0.16, 3, 2), 'matte', C.stone);
    return { R, anim: 'treb', muzzle: 'load', swing: 'arm' };
  }
  DEF.catapult = up => {
    if (up) return trebuchet();
    const R = new Rig(); R.joint('body', 'root', 0, 0, 0, 0, 0, 0, 1.15);
    S2(s => {
      R.add(box(0.09, 0.12, 1.2, 0.018), 'matte', C.wood, s * 0.27, 0.27, 0); for (const z of [-0.5, -0.1, 0.3, 0.55]) R.add(box(0.1, 0.135, 0.05, 0.01), 'metal', C.iron, s * 0.27, 0.27, z).add(ball(0.014, 6, 5), 'metal', C.steel, s * 0.325, 0.27, z);
      for (const z of [-0.38, 0.4]) { R.add(ring(0.165, 0.032, 6, 22), 'matte', C.woodD, s * 0.385, 0.2, z, 0, PI / 2).add(ring(0.193, 0.012, 5, 24), 'metal', C.iron, s * 0.385, 0.2, z, 0, PI / 2, 0, 1, 1, 2.4).add(cyl(0.05, 0.05, 0.12, 10), 'metal', C.steelD, s * 0.39, 0.2, z, 0, 0, PI / 2).add(cone(0.03, 0.06, 8), 'metal', C.bronze, s * 0.475, 0.2, z, 0, 0, -s * PI / 2); for (let k = 0; k < 4; k++) R.add(box(0.034, 0.32, 0.03, 0.008), 'matte', C.wood, s * 0.385, 0.2, z, k * PI / 4); }
      // reisverk med skråstøtter
      R.add(box(0.085, 0.66, 0.1, 0.016), 'matte', C.wood, s * 0.25, 0.62, 0.14, -0.12).add(tube([[s * 0.26, 0.33, 0.5], [s * 0.25, 0.8, 0.16]], [0.032, 0.032], 6, 4), 'matte', C.woodD).add(tube([[s * 0.26, 0.33, -0.28], [s * 0.25, 0.72, 0.1]], [0.028, 0.028], 6, 4), 'matte', C.woodD).add(box(0.1, 0.06, 0.12, 0.012), 'metal', C.iron, s * 0.25, 0.9, 0.105, -0.12);
      for (let k = 0; k < 4; k++) R.add(ring(0.055, 0.014, 5, 12), 'matte', C.cream, s * (0.15 + k * 0.022), 0.42, -0.05, 0, PI / 2);   // tvunnet tau som gir kraften
    });
    for (const z of [-0.52, 0.54]) R.add(box(0.62, 0.1, 0.1, 0.018), 'matte', C.wood, 0, 0.28, z); R.add(box(0.6, 0.11, 0.12, 0.02), 'matte', C.wood, 0, 0.9, 0.12).add(cyl(0.062, 0.062, 0.3, 12), 'matte', C.cream, 0, 0.905, 0.045, 0, 0, PI / 2).add(cyl(0.035, 0.035, 0.74, 10), 'metal', C.steelD, 0, 0.42, -0.05, 0, 0, PI / 2);
    R.add(plate(mirror([[0, -0.26], [0.17, -0.2], [0.17, 0]]), 0.012, 0.007), 'matte', 0x6b4a2c, 0, 0.88, 0.2, -0.12).add(gem(0.045, 1.4), 'metal', C.gold, 0, 0.77, 0.225, 0, 0, 0, 1, 1, 0.35);
    for (const [x, z, s] of [[-0.12, 0.38, 0.085], [0.07, 0.36, 0.095], [-0.02, 0.45, 0.075]]) R.add(rock(s, x * 40, 1), 'matte', C.stone, x, 0.36, z); for (let k = 0; k < 6; k++) R.add(box(0.085, 0.025, 0.36, 0.006), 'matte', k % 2 ? C.wood : C.woodD, -0.22 + k * 0.088, 0.28, 0.38);
    R.joint('arm', 'body', 0, 0.42, -0.05, 0.6); R.add(tube([[0, -0.02, 0.1], [0, 0.03, -0.15], [0, 0.14, -0.5], [0, 0.2, -0.76]], [0.06, 0.056, 0.045, 0.04], 8, 10), 'matte', C.wood); for (const [y, z] of [[0.045, -0.2], [0.105, -0.4], [0.165, -0.62]]) R.add(ring(0.056, 0.014, 5, 12), z < -0.5 ? 'metal' : 'matte', z < -0.5 ? C.iron : C.cream, 0, y, z, 0.25);
    R.add(lathe([[0.03, 0], [0.12, 0.03], [0.155, 0.1], [0.165, 0.11], [0.14, 0.1], [0.1, 0.045], [0, 0.03]], 16), 'matte', C.woodD, 0, 0.19, -0.84).add(ring(0.16, 0.014, 5, 20), 'metal', C.iron, 0, 0.297, -0.84, PI / 2).add(box(0.26, 0.22, 0.2, 0.025), 'metal', C.iron, 0, -0.06, 0.16);
    R.joint('load', 'arm', 0, 0.37, -0.84).add(rock(0.2, 3, 2), 'matte', C.stone);   // steinen som ligger klar, borte rett etter skuddet
    return { R, swing: 'arm', swingAmt: -0.7, swingBase: 0.6 };
  };

  DEF.crossbowIcon = () => { const R = new Rig(); R.joint('body', 'root').joint('weapon', 'body'); crossbow(R); R.joints.strT.r = [0, 0, 0]; return { R }; };   // bare til kortbildet

  // ---------- Oppslag ----------
  // Lager en funksjon per figur med samme grensesnitt som de gamle modellene i game.js (userData.swing, .anim, .muzzle osv.).
  const cache = {};
  function make(id, up) {
    const key = up ? id + '+' : id, d = cache[key] || (cache[key] = (() => { const x = DEF[id](up); x.R.bake(); return x; })()), j = d.R.instance(), g = j.root, u = g.userData;
    u.hd = true; u.body = j.body; u.swing = j[d.swing || 'armR']; u.armL = j.armL; u.hand = j.hand; u.head = j.head; u.claws = j.claws; u.load = j.load; u.arrow = j.arrow; u.strT = j.strT; u.strB = j.strB; u.counter = j.counter; u.sling = j.sling;
    if (d.swingAmt !== undefined) u.swingAmt = d.swingAmt; if (d.swingBase !== undefined) u.swingBase = d.swingBase; if (d.anim) u.anim = d.anim; if (d.bowK) u.bowK = d.bowK; if (d.glowK) u.glowK = d.glowK; if (d.glowA) u.glowA = d.glowA;
    if (d.flail) u.flail = j[d.flail]; if (d.recoil) u.recoil = j[d.recoil]; if (d.muzzle) u.muzzle = j[d.muzzle]; if (d.spin) u.spin = j[d.spin]; if (j.handL) u.handL = j.handL;
    if (d.wings) for (const s of [-1, 1]) j.body['wing' + s] = j['wing' + s];
    // bein: [ledd, fase]. Dyr går diagonalt, mennesker veksler
    u.legs = d.beast ? [[j.legA, 0], [j.legB, PI], [j.legC, PI], [j.legD, 0]] : j.legL ? [[j.legL, 0], [j.legR, PI]] : null; u.beast = !!d.beast; if (d.slow) u.slow = d.slow; if (d.gaitF) u.gaitF = d.gaitF; if (d.hip) u.hip = new THREE.Vector3(...d.hip);
    return g;
  }
  // Figuren skifter utseende når spilleren har kjøpt abilityen (e.tech er abilityens egenskaper, tomt uten)
  const upgraded = e => !!(e && e.tech && e.tech.id);
  const models = {}; for (const id in DEF) models[id] = e => make(id, upgraded(e));

  // ---------- Slå sammen ting som står stille ----------
  // Trær, steiner og murer består av tusenvis av små deler. Alt med samme materiale blir til én mesh,
  // så skjermkortet slipper å tegne dem hver for seg. Deler med userData.keep (flagg, ild) får være i fred.
  function mergeStatic(group) {
    group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), by = new Map(), gone = [];
    group.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.userData.keep || o.material.transparent) return; const k = o.material.uuid + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + (o.geometry.attributes.color ? 'c' : ''); if (!by.has(k)) by.set(k, []); by.get(k).push(o); gone.push(o); });
    const out = [];
    for (const list of by.values()) {
      const b = { p: [], n: [], u: [], c: [] }, hasC = !!list[0].geometry.attributes.color;
      for (const o of list) {
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld), nm = new T.Matrix3().getNormalMatrix(m), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color;
        for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i).applyMatrix4(m); if (n) _n.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); b.p.push(_v.x, _v.y, _v.z); b.n.push(_n.x, _n.y, _n.z); b.u.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); if (hasC) b.c.push(c.getX(i), c.getY(i), c.getZ(i)); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); if (hasC) g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3));
      const m = new T.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; out.push(m);
    }
    gone.forEach(o => { o.parent.remove(o); o.geometry.dispose(); }); out.forEach(m => group.add(m)); return group;
  }
  return { models, upgraded, makeEnv, mergeStatic, Rig, shapes: { box, ball, dome, cyl, cone, ring, lathe, tube, plate, mirror, rock, gem }, C, M };
})();
