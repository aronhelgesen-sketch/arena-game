// Spillmotor uten grafikk: seed, wave-trekning, kamp og AI.
// Grafikken (game.js) leser bare entities herfra, så motoren kan testes headless.

function makeRng(seed) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Trekker én variant per wave. Samme armor type maks tre waves på rad.
function drawVariants(seed) {
  var rng = makeRng(seed);
  var picks = [];
  for (var i = 0; i < DATA.waves.length; i++) {
    var w = DATA.waves[i], idx, tries = 0;
    do {
      idx = Math.floor(rng() * w.variants.length);
      tries++;
      var arm = w.variants[idx].armor;
      var run = picks.length >= 3 && picks.slice(-3).every(function (p, k) {
        return DATA.waves[i - 3 + k].variants[p].armor === arm;
      });
    } while (run && tries < 50);
    picks.push(idx);
  }
  return picks;
}

// Full beskrivelse av en wave-variant, med ability-verdier slått sammen.
function waveInfo(waveIdx, variantIdx) {
  var w = DATA.waves[waveIdx], v = w.variants[variantIdx];
  var ab = Object.assign({}, DATA.abilityDefaults[v.ability] || {}, v);
  var count = Math.round(w.count * (ab.countMul || 1));
  return {
    wave: w, variant: v, ab: ab, count: count,
    hp: Math.round(w.hp * (w.boss ? 1 : ab.hpMul)),
    bossHp: w.boss ? Math.round(w.bossHp * (v.bossHpMul || 1)) : 0
  };
}

function levelMult(def, level) {
  var s = DATA.economy.levelSteps, total = def.cost;
  if (level >= 2) total += s[0];
  if (level >= 3) total += s[1];
  return total / def.cost;
}
function invested(def, level) { return Math.round(def.cost * levelMult(def, level)); }
function upgradeCost(def, level) { return level >= 3 ? null : DATA.economy.levelSteps[level - 1]; }

// growth = antall waves en Antler Stag har overlevd
function growMult(d, growth) { return d.grow ? 1 + d.grow * Math.min(growth || 0, d.maxGrow || 5) : 1; }

function unitStats(type, level, growth) {
  var d = DATA.units[type], m = levelMult(d, level) * growMult(d, growth);
  var as = level === 2 ? 1.1 : level === 3 ? 1.25 : 1;
  return {
    hp: Math.round(d.hp * m), dmg: d.dmg * m, cd: d.cd / as,
    range: d.range + (level === 3 && d.range > 2 ? 0.5 : 0),
    heal: d.heal ? d.heal * m : 0
  };
}

var _eid = 1;

function Lane(index, faction) {
  this.index = index;
  this.faction = faction || 'human';
  this.placed = [];        // {id, type, gx, gz, level, boughtRound}
  this.gold = DATA.economy.startGold;
  this.king = DATA.economy.kingHp;
  this.entities = [];
  this.events = [];
  this.leaks = 0;
  this.kills = 0;
  this.nextPid = 1;
  this.active = false;
  this.essence = DATA.economy.startEssence;
  this.workers = 0;
  this.incomeBonus = 0;
  this.sendQueue = [];     // mercenaries denne lanen sender til motstanderen med neste wave
  this.sent = 0;
}

// ---------- Essence, workers og mercenaries ----------
Lane.prototype.essenceRate = function () {
  var E = DATA.economy;
  return (E.essencePer10s + this.workers * E.workerPer10s) / 10;
};
Lane.prototype.tickEssence = function (dt) { this.essence += this.essenceRate() * dt; };
Lane.prototype.buyWorker = function () {
  var E = DATA.economy;
  if (this.essence < E.workerCost || this.workers >= E.maxWorkers) return false;
  this.essence -= E.workerCost; this.workers++;
  return true;
};
Lane.prototype.sendMerc = function (id) {
  var m = DATA.mercenaries[id];
  if (!m || this.essence < m.cost) return false;
  this.essence -= m.cost; this.sendQueue.push(id);
  this.incomeBonus += m.income; this.sent++;
  return true;
};
Lane.prototype.income = function (waveIdx) { return incomeFor(waveIdx) + this.incomeBonus; };

// Mercenaries fra motstanderen kommer inn bak waven.
Lane.prototype.spawnMercs = function (list, waveIdx, rng) {
  var self = this, cols = DATA.lane.cols, scale = 1 + DATA.economy.mercScalePerWave * waveIdx;
  list.forEach(function (id, i) {
    var m = DATA.mercenaries[id];
    var hp = Math.round(m.hp * scale);
    self.entities.push({
      id: 'e' + (_eid++), team: 'e', merc: true, variant: id, name: m.name, size: m.size,
      dmgType: m.dmgType, armor: m.armor, cdT: rng() * 0.8, stun: 0, charm: 0, alive: true,
      target: null, retarget: 0, flying: !!m.flying, moving: true, atk: 0, face: 0,
      stealthUsed: false, stealthT: 0, shield: 0, charged: false,
      x: 1.5 + ((i * 2.3) % (cols - 3)) + rng() * 0.5, z: -2.6 - Math.floor(i / 3) * 1.1,
      hp: hp, maxHp: hp, dmg: m.dmg * scale, cd: m.cd, range: m.range, speed: m.speed,
      radius: 0.3 * m.size, bounty: m.bounty, leak: m.leak, split: 0, regen: 0, burn: 0, rage: 0
    });
  });
  if (list.length) this.active = true;
};

Lane.prototype.cellFree = function (gx, gz) {
  return !this.placed.some(function (p) { return p.gx === gx && p.gz === gz; });
};

Lane.prototype.buy = function (type, gx, gz, round) {
  var d = DATA.units[type];
  if (!d || this.gold < d.cost || !this.cellFree(gx, gz)) return null;
  if (gx < 0 || gz < 0 || gx >= DATA.lane.cols || gz >= DATA.lane.rows) return null;
  this.gold -= d.cost;
  var p = { id: this.nextPid++, type: type, gx: gx, gz: gz, level: 1, boughtRound: round };
  this.placed.push(p);
  return p;
};

Lane.prototype.upgrade = function (pid) {
  var p = this.placed.find(function (q) { return q.id === pid; });
  if (!p) return false;
  var c = upgradeCost(DATA.units[p.type], p.level);
  if (c === null || this.gold < c) return false;
  this.gold -= c; p.level++;
  return true;
};

Lane.prototype.sellValue = function (p, round) {
  var f = p.boughtRound === round ? DATA.economy.sellRefundSameRound : DATA.economy.sellRefund;
  return Math.floor(invested(DATA.units[p.type], p.level) * f);
};

Lane.prototype.sell = function (pid, round) {
  var i = this.placed.findIndex(function (q) { return q.id === pid; });
  if (i < 0) return 0;
  var v = this.sellValue(this.placed[i], round);
  this.gold += v; this.placed.splice(i, 1);
  return v;
};

// Units på startplass, brukes både til visning i build phase og som start på kampen.
Lane.prototype.reset = function () {
  var L = DATA.lane;
  var out = [];
  this.placed.forEach(function (p) {
    var d = DATA.units[p.type], s = unitStats(p.type, p.level, p.growth);
    var n = d.pack || 1;
    for (var k = 0; k < n; k++) {
      var e = mkUnit(p, d, s, n, k);
      out.push(e);
    }
  });
  this.entities = out;
  function mkUnit(p, d, s, n, k) {
    var ox = n > 1 ? [-0.25, 0.25, 0][k] : 0, oz = n > 1 ? [-0.18, -0.18, 0.25][k] : 0;
    var hp = Math.round(s.hp / n);
    return {
      id: 'u' + p.id + (n > 1 ? '_' + k : ''), pid: p.id, packIdx: k, team: 'u', type: p.type, def: d, level: p.level,
      place: p,
      x: p.gx + 0.5 + ox, z: L.buildStart + p.gz + 0.5 + oz, hx: p.gx + 0.5 + ox, hz: L.buildStart + p.gz + 0.5 + oz,
      hp: hp, maxHp: hp, dmg: s.dmg / n, cd: s.cd, range: s.range, heal: s.heal,
      speed: d.speed, dmgType: d.dmgType, armor: d.armor, radius: 0.35 * d.size,
      cdT: 0, healT: 0, rootT: d.root ? 1 : 0, stun: 0, charm: 0, alive: true, target: null, retarget: 0,
      flying: false, moving: false, atk: 0, face: Math.PI, growth: p.growth || 0
    };
  }
};

// Etter en wave: units som overlevde og kan vokse (Antler Stag) blir sterkere.
Lane.prototype.endWave = function () {
  var alive = {};
  this.entities.forEach(function (e) { if (e.team === 'u' && e.alive) alive[e.pid] = true; });
  this.placed.forEach(function (p) {
    var d = DATA.units[p.type];
    if (d.grow && alive[p.id]) p.growth = Math.min((p.growth || 0) + 1, d.maxGrow || 5);
  });
};

Lane.prototype.spawnWave = function (info, rng) {
  this.placed.forEach(function (p) { p.waveDmg = 0; p.waveKills = 0; });
  var w = info.wave, ab = info.ab, v = info.variant;
  var self = this;
  function mk(o) {
    var e = Object.assign({
      id: 'e' + (_eid++), team: 'e', variant: v.id, name: v.name,
      dmgType: v.dmgType, armor: v.armor, cdT: rng() * 0.8, stun: 0, charm: 0, alive: true,
      target: null, retarget: 0, flying: !!ab.flying, moving: true, atk: 0, face: 0,
      stealthUsed: false, stealthT: 0, shield: 0, charged: false, spawnT: 0
    }, o);
    e.maxHp = e.hp;
    self.entities.push(e);
    return e;
  }
  var cols = DATA.lane.cols, n = info.count;
  var perRow = Math.min(n, 6);
  for (var i = 0; i < n; i++) {
    var row = Math.floor(i / perRow), col = i % perRow;
    mk({
      x: 1 + (col + 0.5) * (cols - 2) / perRow + (rng() - 0.5) * 0.4,
      z: 1.2 - row * 0.9 + (rng() - 0.5) * 0.3,
      hp: info.hp, dmg: w.dmg, cd: w.cd, range: DATA.enemyRange[v.dmgType],
      speed: w.speed * (ab.speedMul || 1), radius: ab.countMul ? 0.24 : 0.32,
      bounty: ab.countMul ? Math.ceil(w.bounty / 2) : w.bounty, leak: ab.countMul ? Math.max(1, Math.floor(w.leak / 2)) : w.leak,
      shield: ab.shieldFrac ? info.hp * ab.shieldFrac : 0,
      stealth: !!ab.stealth, split: w.boss ? 0 : (ab.split || 0), splitFrac: ab.splitFrac,
      charge: ab.charge || 0, regen: w.boss ? 0 : (ab.regen || 0),
      burn: ab.burn ? w.dmg * ab.burn : 0, burnRadius: ab.burnRadius || 2,
      rage: ab.rage || 0, minion: !!w.boss, small: !!ab.countMul
    });
  }
  if (w.boss) {
    this.boss = mk({
      boss: true, x: cols / 2, z: -1.2, hp: info.bossHp, dmg: w.bossDmg, cd: w.bossCd,
      range: v.dmgType === 'Slashing' ? 1.4 : 3.2, speed: w.bossSpeed, radius: 0.8,
      bounty: w.bossBounty, leak: w.bossLeak,
      regen: ab.ability === 'regen' ? ab.regen : 0,
      burn: ab.ability === 'burn' ? (v.burnDps || 15) : 0, burnRadius: 2.5,
      frontal: ab.frontal || 0, minionHeal: ab.minionHeal || 0,
      mindControl: !!ab.mindControl, mcT: 6
    });
  } else this.boss = null;
  this.active = true;
};

function teamOf(e) { return e.team === 'u' && e.charm > 0 ? 'e' : e.team; }
function dist2(a, b) { var dx = a.x - b.x, dz = a.z - b.z; return dx * dx + dz * dz; }

Lane.prototype.detected = function (e) {
  return this.entities.some(function (u) {
    var r = u.def && u.def.detect;
    return r && u.alive && teamOf(u) === 'u' && dist2(u, e) <= r * r;
  });
};

Lane.prototype.canHit = function (a, t) {
  if (!t.alive || teamOf(t) === teamOf(a)) return false;
  if (t.flying && (a.range < 2 || (a.def && a.def.groundOnly))) return false;
  if (t.stealthT > 0 && !this.detected(t)) return false;
  return true;
};

Lane.prototype.damage = function (src, t, amount, rng) {
  if (!t.alive) return;
  var m = DATA.matrix[src.dmgType][t.armor];
  var a = amount * m;
  if (src.def && src.def.vsFlying && t.flying) a *= src.def.vsFlying;
  if (src.rage && src.hp < src.maxHp / 2) a *= src.rage;
  if (t.frontal && src.z > t.z) a *= t.frontal;
  if (t.shield > 0) { var s = Math.min(t.shield, a); t.shield -= s; a -= s; }
  // Statistikk: damage som faktisk traff HP (og skjold) teller for unitens totale damage
  if (src.place && t.team === 'e') { var done = Math.min(a, Math.max(0, t.hp)) + (s || 0); src.place.dmgDone = (src.place.dmgDone || 0) + done; src.place.waveDmg = (src.place.waveDmg || 0) + done; }
  t.hp -= a;
  t.hitT = 0.15;
  if (t.stealth && !t.stealthUsed) { t.stealthUsed = true; t.stealthT = 2; }
  if (t.hp <= 0) this.kill(t, src, rng);
};

Lane.prototype.kill = function (t, src, rng) {
  t.alive = false; t.hp = 0; t.deadT = 0;
  if (src && src.place && t.team === 'e') { src.place.kills = (src.place.kills || 0) + 1; src.place.waveKills = (src.place.waveKills || 0) + 1; }
  this.events.push({ k: 'death', e: t });
  if (t.team === 'e') {
    this.gold += t.bounty; this.kills++;
    this.events.push({ k: 'gold', x: t.x, z: t.z, v: t.bounty });
    if (t.split) {
      for (var i = 0; i < t.split; i++) {
        var c = Object.assign({}, t, {
          id: 'e' + (_eid++), hp: t.maxHp * t.splitFrac, maxHp: t.maxHp * t.splitFrac,
          alive: true, split: 0, small: true, radius: t.radius * 0.7, bounty: 1, leak: 1,
          x: t.x + (i ? 0.35 : -0.35), z: t.z, target: null, shield: 0, stealthUsed: true, cdT: 0.5
        });
        this.entities.push(c);
      }
    }
  }
};

Lane.prototype.step = function (dt, rng) {
  if (!this.active) return;
  var ents = this.entities, self = this, L = DATA.lane;
  var units = ents.filter(function (e) { return e.team === 'u' && e.alive; });
  var enemies = ents.filter(function (e) { return e.team === 'e' && e.alive; });
  var minionsAlive = enemies.filter(function (e) { return e.minion; }).length;

  for (var i = 0; i < ents.length; i++) {
    var e = ents[i];
    if (!e.alive) { e.deadT = (e.deadT || 0) + dt; continue; }
    e.cdT -= dt; e.stun -= dt; e.charm -= dt; e.atk -= dt; e.retarget -= dt;
    if (e.hitT) e.hitT -= dt;
    if (e.stealthT > 0) e.stealthT -= dt;
    if (e.regen) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.regen * dt);
    if (e.minionHeal && minionsAlive) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.minionHeal * minionsAlive * dt);
    if (e.burn) {
      for (var b = 0; b < units.length; b++) {
        var u = units[b];
        if (u.alive && dist2(u, e) < e.burnRadius * e.burnRadius) {
          u.hp -= e.burn * dt * DATA.matrix[e.dmgType][u.armor];
          if (u.hp <= 0) this.kill(u, e, rng);
        }
      }
    }
    if (e.mindControl) {
      e.mcT -= dt;
      if (e.mcT <= 0) {
        e.mcT = 10;
        var near = null, nd = 1e9;
        units.forEach(function (u) { var d = dist2(u, e); if (u.alive && u.charm <= 0 && d < nd) { nd = d; near = u; } });
        if (near && nd < 64) { near.charm = 5; near.target = null; this.events.push({ k: 'charm', e: near }); }
      }
    }
    if (e.stun > 0) { e.moving = false; continue; }

    // Velg mål
    if (!e.target || !e.target.alive || e.retarget <= 0 || !this.canHit(e, e.target)) {
      e.retarget = 0.3;
      var best = null, bd = 1e9;
      if (teamOf(e) === 'u') {
        for (var j = 0; j < ents.length; j++) {
          var t = ents[j];
          if (t === e || !this.canHit(e, t)) continue;
          var d = dist2(e, t);
          if (d < bd) { bd = d; best = t; }
        }
      } else {
        var aggro = e.boss ? 4 : 3.2;
        for (var j2 = 0; j2 < ents.length; j2++) {
          var t2 = ents[j2];
          if (t2.team !== 'u' || !this.canHit(e, t2)) continue;
          var d2 = dist2(e, t2);
          if (d2 < bd && d2 < aggro * aggro + (e.range * e.range)) { bd = d2; best = t2; }
        }
      }
      e.target = best;
    }

    // Healer
    if (e.heal && teamOf(e) === 'u') {
      e.healT -= dt;
      if (e.healT <= 0) {
        var hr = e.def.healRange, low = null, lr = 0.999;
        for (var h = 0; h < ents.length; h++) {
          var a = ents[h];
          if (a.alive && a.team === 'u' && teamOf(a) === 'u' && dist2(a, e) < hr * hr && a.hp / a.maxHp < lr) { lr = a.hp / a.maxHp; low = a; }
        }
        if (low) {
          low.hp = Math.min(low.maxHp, low.hp + e.heal);
          e.healT = e.def.healCd;
          this.events.push({ k: 'heal', from: e, to: low });
        }
      }
    }

    // Root: binder nærmeste fiende fast en kort stund
    if (e.def && e.def.root && teamOf(e) === 'u') {
      e.rootT -= dt;
      if (e.rootT <= 0) {
        var rr = e.def.rootRange, rt = null, rd = rr * rr;
        for (var q0 = 0; q0 < ents.length; q0++) {
          var o0 = ents[q0];
          if (o0.alive && o0.team === 'e' && !o0.flying && !o0.boss && o0.stun <= 0 && dist2(o0, e) < rd) { rd = dist2(o0, e); rt = o0; }
        }
        if (rt) { rt.stun = e.def.root; e.rootT = e.def.rootCd; this.events.push({ k: 'root', from: e, e: rt }); }
      }
    }

    var t3 = e.target;
    e.moving = false;
    if (t3) {
      var dx = t3.x - e.x, dz = t3.z - e.z, dd = Math.sqrt(dx * dx + dz * dz) || 0.001;
      var reach = e.range + (t3.radius || 0.3) + e.radius * 0.5;
      e.face = Math.atan2(dx, dz);
      if (dd > reach) {
        if (e.speed > 0) {
          var sp = e.speed * (e.charge && !e.charged ? 2.2 : 1);
          var mv = Math.min(sp * dt, dd - reach + 0.01);
          e.x += dx / dd * mv; e.z += dz / dd * mv; e.moving = true;
        } else e.target = null;
      } else if (e.cdT <= 0) {
        e.cdT = e.cd; e.atk = 0.25;
        if (e.charge && !e.charged) { e.charged = true; t3.stun = e.charge; this.events.push({ k: 'stun', e: t3 }); }
        if (e.def && e.def.splash) {
          var r = e.def.splash;
          for (var s = 0; s < ents.length; s++) {
            var o = ents[s];
            if (o.alive && teamOf(o) !== teamOf(e) && (o === t3 || (!o.flying && !t3.flying)) && dist2(o, t3) <= r * r) this.damage(e, o, e.dmg, rng);
          }
          this.events.push({ k: 'shot', from: e, to: t3, x: t3.x, z: t3.z, splash: r });
        } else {
          this.events.push({ k: 'shot', from: e, to: t3, x: t3.x, z: t3.z });
          this.damage(e, t3, e.dmg, rng);
        }
      }
    } else if (e.team === 'e') {
      e.z += e.speed * dt; e.moving = true; e.face = 0;
      var cx = L.cols / 2; e.x += (cx - e.x) * 0.15 * dt;
      if (e.z >= L.length) {
        e.alive = false; e.leaked = true; e.deadT = 0;
        this.king = Math.max(0, this.king - e.leak); this.leaks += e.leak;
        this.events.push({ k: 'leak', e: e });
      }
    } else if (e.speed > 0) {
      // Ingen mål: gå hjem igjen
      var hx = e.hx - e.x, hz = e.hz - e.z, hd = Math.sqrt(hx * hx + hz * hz);
      if (hd > 0.1) { var m2 = Math.min(e.speed * dt, hd); e.x += hx / hd * m2; e.z += hz / hd * m2; e.moving = true; e.face = Math.atan2(hx, hz); }
    }
  }

  // Skyv fra hverandre så de ikke står i samme punkt
  var live = ents.filter(function (e) { return e.alive && !e.flying; });
  for (var p = 0; p < live.length; p++) {
    for (var q = p + 1; q < live.length; q++) {
      var A = live[p], B = live[q];
      var ddx = B.x - A.x, ddz = B.z - A.z, d3 = Math.sqrt(ddx * ddx + ddz * ddz), min = A.radius + B.radius;
      if (d3 < min && d3 > 0.0001) {
        var push = (min - d3) / 2, nx = ddx / d3, nz = ddz / d3;
        var wa = A.speed === 0 ? 0 : 1, wb = B.speed === 0 ? 0 : 1;
        if (wa + wb === 0) continue;
        var tot = push * 2 / (wa + wb);
        A.x -= nx * tot * wa; A.z -= nz * tot * wa;
        B.x += nx * tot * wb; B.z += nz * tot * wb;
      }
    }
  }
  for (var c = 0; c < live.length; c++) {
    live[c].x = Math.max(0.2, Math.min(L.cols - 0.2, live[c].x));
  }

  if (!ents.some(function (e) { return e.team === 'e' && e.alive; })) this.active = false;
};

// AI: kjøper units som countrer neste wave og plasserer tanks foran.
function factionOf(id) { return DATA.factions.find(function (f) { return f.id === id; }) || DATA.factions[0]; }

// AI-bygging for hvilken som helst faction: plukker units ut fra rolle, damage type og abilities.
function aiBuild(lane, info, round, rng) {
  var arm = info.variant.armor, ab = info.ab, ctr = DATA.counter[arm];
  var flying = !!ab.flying, stealth = !!ab.stealth;
  var ids = factionOf(lane.faction).units, U = DATA.units;
  var tank = ids.filter(function (id) { return U[id].role === 'Tank'; })[0];
  var antiAir = ids.filter(function (id) { return U[id].detect || U[id].vsFlying; })[0];
  var ranged = ids.filter(function (id) { return U[id].range >= 2 && !U[id].groundOnly && !U[id].heal && id !== antiAir; });
  var splash = ids.filter(function (id) { return U[id].splash; });
  var healer = ids.filter(function (id) { return U[id].heal; })[0];
  var dps = ids.filter(function (id) { return id !== tank && id !== antiAir && !U[id].heal; });
  var ctrUnits = ids.filter(function (id) { return U[id].dmgType === ctr && id !== tank; });
  var dpsPick;
  if (flying) dpsPick = [antiAir, antiAir].concat(ranged, ranged, healer && ranged.length < 2 ? [healer] : []);
  else {
    dpsPick = ctrUnits.length ? ctrUnits.concat(ctrUnits) : dps.slice();
    if (ab.countMul) dpsPick = dpsPick.concat(splash, splash);
    dpsPick = dpsPick.concat(dps);
    if (healer && ctr === U[healer].dmgType) dpsPick.push(healer);
    if (healer && rng() < 0.3) dpsPick.push(healer);
  }
  dpsPick = dpsPick.filter(Boolean);
  if (stealth && antiAir && !lane.placed.some(function (p) { return p.type === antiAir; })) dpsPick.unshift(antiAir);

  var guard = 0;
  while (guard++ < 60) {
    var tanks = lane.placed.filter(function (p) { return p.type === tank; });
    var others = lane.placed.length - tanks.length;
    var want;
    if (rng() < 0.2) want = ids[Math.floor(rng() * ids.length)];
    else if (tanks.length * 2 < others && !flying) want = tank;
    else want = dpsPick[Math.floor(rng() * dpsPick.length)];

    // Oppgrader når griden begynner å bli full, eller av og til
    if (lane.placed.length > 10 || (lane.placed.length > 5 && rng() < 0.3)) {
      var up = lane.placed.filter(function (p) {
        var c = upgradeCost(DATA.units[p.type], p.level); return c !== null && c <= lane.gold;
      });
      if (up.length) {
        up.sort(function (a, b) { return a.level - b.level || DATA.units[b.type].cost - DATA.units[a.type].cost; });
        lane.upgrade(up[0].id);
        continue;
      }
    }
    var d = DATA.units[want];
    if (lane.gold < d.cost) {
      if (lane.gold < 30) break;
      continue;
    }
    var front = want === tank;
    var rows = front ? [1, 2, 0, 3] : DATA.units[want].speed === 0 ? [5, 6, 4] : [4, 5, 3, 6, 7, 8];
    var colsOrder = [4, 3, 5, 2, 6, 1, 7, 0, 8];
    var placed = false;
    for (var r = 0; r < rows.length && !placed; r++) {
      for (var c = 0; c < colsOrder.length && !placed; c++) {
        if (lane.cellFree(colsOrder[c], rows[r])) { lane.buy(want, colsOrder[c], rows[r], round); placed = true; }
      }
    }
    if (!placed) break;
  }
}

// AI-economy: workers tidlig, deretter mercenaries. Foretrekker armor type motstanderens faction er svak mot.
function aiEconomy(lane, waveIdx, rng, oppWeakArmor) {
  var E = DATA.economy, ids = Object.keys(DATA.mercenaries);
  var wantWorkers = waveIdx < 3 ? 4 + waveIdx * 2 : waveIdx < 6 ? 8 : 0;
  while (lane.workers < wantWorkers && lane.essence >= E.workerCost) lane.buyWorker();
  if (waveIdx < 1 || (lane.workers < wantWorkers && waveIdx < 4)) return;   // sparer til workers først
  var guard = 0;
  while (lane.essence >= 20 && guard++ < 30) {
    var ok = ids.filter(function (id) { return DATA.mercenaries[id].cost <= lane.essence; });
    if (!ok.length) break;
    var pref = ok.filter(function (id) { return DATA.mercenaries[id].armor === oppWeakArmor; });
    var pool = pref.length && rng() < 0.55 ? pref : ok;
    pool.sort(function (a, b) { return DATA.mercenaries[b].cost - DATA.mercenaries[a].cost; });
    var pick = rng() < 0.6 ? pool[0] : pool[Math.floor(rng() * pool.length)];
    lane.sendMerc(pick);
  }
}

if (typeof module !== 'undefined') module.exports = {};

function incomeFor(waveIdx) { return DATA.economy.baseIncome + DATA.economy.incomePerWave * (waveIdx + 1); }
