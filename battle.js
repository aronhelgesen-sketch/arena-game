// Arena-modus (Mechabellum-aktig): to hærer på én slagmark, runde for runde.
// Bygger på DATA (units, matrix) og hjelpefunksjoner fra sim.js (makeRng, growMult).

var ARENA = {
  cols: 24, rows: 14, cell: 1,          // 14 rader hver, så midtfeltet er 7 m (Aron 26.12: 50 % kortere midtfelt, var 10 rader og 15 m). Utplasseringssone per spiller: 24 x 14 ruter à 1 x 1 meter, én figur per rute (Aron 22.12: prøvde 36, gikk tilbake til 24)
  cols1v1: 24, cols2v2: 18,             // ruter i bredden per spiller. 2 mot 2 er 36 totalt (Aron 23.12, var 48)
  width: 24, depth: 35,                 // hele slagmarken i meter
  // Borger (Aron 22.12): når en side av banen er ryddet, angriper figurene der motstanderens borg.
  castleHp: function (round) { return 600 + 500 * round; },   // vokser med rundene, fordi hærene gjør det (x antall spillere på laget)
  castleLane: 6,                        // en side er ryddet når ingen fiende er nærmere enn dette sidelengs (en fjerdedel av bredden til hver side)
  castleGuard: 6,                       // figurer som alt slår på borgen, snur bare for fiender så nær
  castleZ: 2.7,                         // hvor langt utenfor banen borgen står
  castleHalf: 3,                        // borgen er 6 m bred, midt på muren. Bare den kan angripes, ikke muren ved siden av
  broken: { speed: 0.4, dmg: 0.325, taken: 1.375 },   // borgen ødelagt: -60 % fart, -67,5 % skade, tar 37,5 % mer skade resten av kampen (Aron 23.12: 25 % svakere enn -80/-90/+50)
  startHp: 300,                         // HP per lag i 1 mot 1 (Aron 26.12, var 150)
  startHp2v2: 600,                      // HP per lag i 2 mot 2, delt av de to på laget (Aron 26.12, var 300)
  startSupply: 200,                     // Aron 25.12 (var 375)
  income: function (round) { return 350 + 150 * round; },   // supply etter hver runde: runde 1 starter med 200, runde 2 får 350, runde 3 får 500 osv. (Aron 26.12 i test)
  deployTime: 55, battleTime: function (round) { return 60 + 10 * round; }, maxRounds: Infinity,   // ingen rundegrense, matchen varer til et lag er ute (Aron 27.12, var 12)
  techMore: 200,                        // hver oppgradering har sin egen pris (data.js), og koster så mye mer for hver oppgradering samme unit alt har (Aron 26.12)
  heroGrow: 0.5,                        // helten får så mye mer HP og damage for hver runde (andel av grunntallene)
  talentGrow: 0.06,                     // talents blir så mye sterkere for hver runde
  castleRush: 40,                       // er en borg tatt, er det høyst så mange sekunder igjen på klokka, og de spilles av i minst 4x (Aron 28.12)
  castleXp: 400,                        // XP for å ødelegge borgen, delt som XP for et drap (Aron 26.12)
  maxUnlocked: 6, unlockCost: 75,       // alle units i én pool: start med én type, lås opp flere (maks 6)
  // hvor mange figurer en kjøpt squad har. Prisen (cost i data.js) gjelder hele squaden, og stats (hp, dmg) gjelder hver figur.
  squad: { shieldbearer: 4, crossbowman: 5, mortar: 3, priest: 1, greatsword: 2, catapult: 1,
           barkbear: 2, gargoyle: 3, wolfpack: 1, marksman: 2, owl: 2,
           cinderknight: 2, ogre: 1, flamepriest: 1, dragon: 1, pitfiend: 1 }
};

// Små justeringer av stats som bare gjelder arena-modus (fra AI-mot-AI-simulering)
ARENA.tune = {};
Object.keys(ARENA.tune).forEach(function (k) { Object.assign(DATA.units[k], ARENA.tune[k]); });

function squadSize(type) { return ARENA.squad[type] || 1; }
function squadCost(type) { return DATA.units[type].cost; }   // cost = pris for hele squaden
// ---------- Levels (Aron 25.12, het ranks før) ----------
// Maks 4 levels (Aron 25.12, var 3). Hvert level gir +100 % av grunnstats (level 2 = 200 %, level 4 = 400 %) og koster 50 % av squadens grunnpris i deploy.
ARENA.maxRank = 4;
ARENA.xpNeedMul = 4;                    // XP som trengs for neste rank = 4 x grunnpris x nåværende rank (antatt, lett å justere)
// Rank up (Aron): squaden må først ha samlet 100 % XP i kamp. Da kan man ranke den opp i neste deploy-fase for 50 % av grunnprisen.
// Man kan ikke kjøpe rank-ups uten XP. XP går til 0 når man ranker opp.
function squadUpCost(type, level) { return level >= ARENA.maxRank || DATA.units[type].hero ? null : Math.round(squadCost(type) * 0.5); }
function rankReady(p) { return p.level < ARENA.maxRank && !p.hero && (p.xp || 0) >= xpNeed(p); }
function figures(type) { return squadSize(type) * (DATA.units[type].pack || 1); }
function xpNeed(p) { return ARENA.xpNeedMul * squadCost(p.type) * p.level * (DATA.units[p.type].xpNeed || 1); }   // xpNeed i data.js: Priest og Footmen trenger 25 % mer (Aron 29.12), Mortars 15 % (30.12)
// XP en squad er verdt når den dør: 2 x grunnpris per rank, delt på figurene i squaden
function xpValue(type, rank) { return 2 * squadCost(type) * rank / figures(type); }
function rankStats(type, rank, growth) {
  var d = DATA.units[type], m = rank * growMult(d, growth);
  return { hp: Math.round(d.hp * m), dmg: d.dmg * m, cd: d.cd, range: d.range, heal: d.heal ? d.heal * m : 0 };
}

// Alle units fra alle factions er med i poolen
function allUnits() { var out = []; DATA.factions.forEach(function (f) { out = out.concat(f.units); }); return out; }

// Units som kan velges som første unit (tårn som står stille kan ikke holde stand alene)
function startChoices() { return allUnits().filter(function (id) { return DATA.units[id].speed > 0; }); }

// 1 mot 1 eller 2 mot 2: i 2 mot 2 får hver spiller sin egen halvdel av lagets sone, og slagmarken blir 36 ruter bred
function setPlayersPerSide(n) { ARENA.perSide = n; ARENA.cols = n === 2 ? ARENA.cols2v2 : ARENA.cols1v1; ARENA.width = ARENA.cols * ARENA.cell * n; }

// ---------- Maps (Aron 25.12) ----------
// open = uten hinder, pass = ruiner på begge sider med en åpning i midten, river = elv tvers over med to broer. Bakkeunits må gå rundt. Flygende units og skudd går over.
var MAPS = [
  { id: 'open', name: 'Open Field' },                                                // den opprinnelige banen, uten hinder (Aron 25.12)
  { id: 'pass', name: 'The Pass', sides: { w: 1 / 3, less: 3, d: 1.2 } },            // ruiner på begge sider, hver en tredel av bredden minus 3 ruter (Aron 25.12), 1,2 m tykke
  { id: 'river', name: 'River', river: { d: 4, bridge: 8.5, at: [0.25, 0.75] } }   // elva: 4 m bred, broene 8,5 m (Aron 25.12, var 4,5), midten av hver bro som andel av bredden
];
ARENA.map = 'pass';
function mapOf(id) { return MAPS.find(function (m) { return m.id === id; }); }
function pickMap(seed) { return MAPS[Math.floor(makeRng(seed + 77)() * MAPS.length)].id; }   // tilfeldig map, likt for alle med samme seed
// Feltene på bakken man ikke kan gå på. Banen er lik for begge lag.
function mapRects() {
  var m = mapOf(ARENA.map), W = ARENA.width, z = ARENA.depth / 2, out = [];
  if (m && m.sides) { var L = W * m.sides.w - m.sides.less * ARENA.cell; [[-9, L], [W - L, W + 9]].forEach(function (q) { out.push({ x0: q[0], x1: q[1], z0: z - m.sides.d / 2, z1: z + m.sides.d / 2 }); }); }
  if (m && m.river) {
    var x = -9, r = m.river;
    r.at.forEach(function (a) { out.push({ x0: x, x1: W * a - r.bridge / 2, z0: z - r.d / 2, z1: z + r.d / 2 }); x = W * a + r.bridge / 2; });
    out.push({ x0: x, x1: W + 9, z0: z - r.d / 2, z1: z + r.d / 2 });
  }
  return out;
}
// Krysser linja fra a til b et av feltene, når feltene gjøres r større på alle kanter?
function crosses(rects, ax, az, bx, bz, r) {
  for (var i = 0; i < rects.length; i++) {
    var q = rects[i], t0 = 0, t1 = 1, dx = bx - ax, dz = bz - az, ok = true;
    for (var k = 0; k < 2 && ok; k++) {
      var p = k ? az : ax, d = k ? dz : dx, lo = (k ? q.z0 : q.x0) - r, hi = (k ? q.z1 : q.x1) + r;
      if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) ok = false; continue; }
      var a = (lo - p) / d, b = (hi - p) / d; if (a > b) { var c = a; a = b; b = c; }
      if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 >= t1) ok = false;
    }
    if (ok) return true;
  }
  return false;
}
// Hvor langt et punkt er fra nærmeste felt (0 = oppi det)
function gapTo(rects, x, z) {
  var m = 1e9; for (var i = 0; i < rects.length; i++) { var q = rects[i]; m = Math.min(m, Math.max(0, q.x0 - x, x - q.x1, q.z0 - z, z - q.z1)); } return m;
}

// ---------- Kort (Aron 23.12) ----------
// I runde 3, 6, 9 og 12 velger hver spiller ett av tre tilfeldige kort. Kortet gjelder resten av matchen, og bare for spillerens egne squads.
// need: hvilke units et combat-kort virker på (samme test brukes i cardMods, så kortene bare tilbys når de er til nytte)
var MELEE = function (d) { return d.range < 2; };
var CARDS = [
  { id: 'titancontract', name: 'Titan Contract', kind: 'Economy', price: { from: 400, to: 325 }, desc: 'Units that cost 400 gold cost 325 instead.' },
  { id: 'traderoute', name: 'Trade Route', kind: 'Economy', income: 100, desc: 'Gain 100 extra gold every round.' },
  { id: 'recruiter', name: 'Recruiter', kind: 'Economy', deal: 50, desc: 'Unlock any unit for free. Your first squad of it costs 50 less gold.' },
  { id: 'bulkorders', name: 'Bulk Orders', kind: 'Economy', price: { from: 100, to: 75 }, desc: 'Units that cost 100 gold cost 75 instead.' },
  { id: 'mastersmith', name: 'Master Smith', kind: 'Economy', tech: 0.6, desc: 'Unit upgrades cost 40% less gold.' },
  { id: 'twinshot', name: 'Twin Shot', kind: 'Combat', twin: 0.4, need: function (d, id) { return id === 'crossbowman' || id === 'marksman'; }, desc: 'Rangers and Marksmen fire an extra arrow at the nearest other enemy. It deals 40% damage.' },
  { id: 'tailwind', name: 'Tailwind', kind: 'Combat', speed: 1.3, hp: 1.35, need: function (d) { return !!d.flying; }, desc: 'Flying units move 30% faster and have 35% more HP.' },
  { id: 'bigblast', name: 'Big Blast', kind: 'Combat', splash: 1.4, need: function (d, id, army) { return !!d.splash || !!army && techsOf(id).some(function (t) { return (t.cometR || t.sunder || t.slam || t.clap) && army.hasTech(id, t.id); }); }, desc: 'Units with area damage hit a 40% larger radius. Also works on area upgrades such as Airburst, Infernal Comet and Sunder Armor.' },
  { id: 'battlefury', name: 'Battle Fury', kind: 'Combat', rapid: 1.4, need: MELEE, desc: 'Melee units attack 40% faster.' },
  { id: 'irondiscipline', name: 'Iron Discipline', kind: 'Combat', hp: 1.35, need: function (d) { return d.armor === 'Heavy'; }, desc: 'Units with Heavy armor have 35% more HP.' }
];
function cardOf(id) { return CARDS.find(function (c) { return c.id === id; }); }
function cardRound(round) { return (round + 1) % 3 === 0; }
// Bonusene kortene til en hær gir en unit-type
function cardMods(army, type) {
  var d = DATA.units[type], m = { hp: 1, speed: 1, rapid: 1, splash: 1, twin: 0 };
  (army.cards || []).forEach(function (id) {
    var c = cardOf(id); if (!c.need || !c.need(d, type, army)) return;
    m.hp *= c.hp || 1; m.speed *= c.speed || 1; m.rapid *= c.rapid || 1; m.splash *= c.splash || 1; m.twin += c.twin || 0;
  });
  return m;
}
// Rekkefølgen trekkes fra matchens seed, så alle får de samme kortene så langt det passer. Kort man har, eller ikke har bruk for, hoppes over.
function drawCards(army, seed, round) {
  var rng = makeRng((seed * 17 + round * 101 + 5) >>> 0), L = CARDS.slice();
  for (var i = L.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = L[i]; L[i] = L[j]; L[j] = t; }
  L = L.filter(function (c) {
    if (army.cards.indexOf(c.id) >= 0 || c.id === 'recruiter' && (army.recruit || army.unlocked.length >= ARENA.maxUnlocked)) return false;
    return !(c.id === 'traderoute' && round > 2);   // bare i runde 3 (Aron 23.12): senere er det for lite igjen av matchen
  });
  var fits = function (c) { return !c.need || army.unlocked.some(function (id) { return c.need(DATA.units[id], id, army); }); };
  return L.filter(fits).concat(L.filter(function (c) { return !fits(c); })).slice(0, 3).map(function (c) { return c.id; });
}

// Ting man kan kjøpe i Shop-menyen (Aron 24.12). cooldown = antall runder man må vente etter runden man kjøpte i (0 = én gang per runde, uten cooldown = så ofte man vil).
// squad: kjøpet brukes på en squad etterpå, og ligger i Army.held til det er brukt.
var ITEMS = [
  { id: 'sellorder', name: 'Sell Order', price: 100, cooldown: 1, squad: true, desc: 'Sell one of your squads for its full price, plus all the gold you have spent on leveling it up' },
  { id: 'reposition', name: 'Reposition', price: 50, squad: true, desc: 'Move one of your old squads to another place in your half' },
  { id: 'training', name: 'Training', price: 100, cooldown: 1, squad: true, desc: 'Fill the XP bar of one squad, so you can level it up right away' },
  { id: 'walls', name: 'Reinforced Walls', price: 100, cooldown: 0, castle: 1, desc: 'Your castle has twice as much HP in the next battle' }
];
function itemOf(id) { return ITEMS.find(function (q) { return q.id === id; }); }

function Army(side, startUnit, slot) {
  this.side = side;                     // lag: 0 = nederst, 1 = øverst
  this.slot = slot || 0;                // plass i lagets sone (0 = venstre, 1 = høyre i 2 mot 2)
  this.unlocked = startUnit ? [startUnit] : [];   // unit-typer denne spilleren kan kjøpe (Aron: spillere starter uten units)
  this.techs = [];                      // kjøpte oppgraderinger, 'type:techId'
  this.placed = [];                     // squads: {id, type, gx, gz, level, round, growth}
  this.supply = ARENA.startSupply;
  this.hp = ARENA.startHp;
  this.nextId = 1;
  this.heroOffer = null;                // heltene spilleren kan velge mellom (bare før runde 1)
  this.talentOffer = null;              // de tre talentene helten kan velge mellom akkurat nå
  this.gold = 0;                        // gull helten har tjent (Warmonger)
  this.offer = null;                    // de to startparene spilleren kan velge mellom (bare runde 1)
  this.free = [];                       // unit-typer der neste squad er gratis
  this.cards = [];                      // kortene spilleren har valgt (id-er fra CARDS)
  this.cardOffer = null;                // de tre kortene det velges mellom akkurat nå
  this.newCard = null;                  // {id, round}: siste valg, hemmelig for fienden til kampen starter
  this.recruit = false;                 // Recruiter: neste unit som låses opp, er gratis
  this.deal = null;                     // Recruiter: unit-typen der neste squad er 50 gull billigere (Aron 26.12)
  this.bought = {};                     // ting fra Shop-menyen: id -> runden den sist ble kjøpt i
  this.held = {};                       // ting som er kjøpt, men ikke brukt på en squad ennå: id -> true
  this.walls = false;                   // Reinforced Walls gjelder i neste kamp
  this.wins = 0;
  if (startUnit) this.supply -= ARENA.unlockCost;   // en ferdig valgt startunit (AI) koster det samme som å låse den opp selv
}
// Runde 1 (Aron 23.12): spilleren velger mellom to par: Shieldbearer + en tilfeldig DPS-unit til 200, eller Barkbear + en tilfeldig DPS-unit til 100.
// Begge i paret er låst opp gratis, og den første squaden av hver koster ingenting.
// Parene trekkes fra matchens seed, så alle spillere i samme match velger mellom de samme.
function startPacks(seed) {
  var rng = makeRng((seed * 31 + 77) >>> 0);
  return [['shieldbearer', 200], ['barkbear', 100]].map(function (p) {
    var L = startChoices().filter(function (id) { return squadCost(id) === p[1] && /DPS/.test(DATA.units[id].role); });
    return [p[0], L[Math.floor(rng() * L.length)]];
  });
}
Army.prototype.giveStart = function (pack) {
  var me = this;
  pack.forEach(function (type) { if (me.unlocked.indexOf(type) < 0) me.unlocked.push(type); });
  this.free = pack.slice(); this.offer = null;
};
// ---------- Helter (Aron 26.12) ----------
var HERO_IDS = Object.keys(DATA.heroes).filter(function (id) { return !DATA.heroes[id].off; });   // off = tatt ut inntil videre
// Hvor mye sterkere en helt blir hver runde (melee-helter litt mer, siden de dør lettere sent i matchen)
function heroGrow(type) { return DATA.heroes[type].grow || ARENA.heroGrow; }
function heroOf(a) { return a.placed.find(function (p) { return p.hero; }) || null; }
function talentRound(round) { return round === 1 || round === 4 || round === 7; }   // runde 2, 5 og 8
function talentsOf(type) { return [].concat.apply([], DATA.heroes[type].talents); }
function talentScale(round) { return 1 + ARENA.talentGrow * round; }
// Teksten til et talent med tallene slik de er i denne runden
function talentDesc(t, round) {
  var k = talentScale(round);
  return t.desc.replace(/\{(\w+)(%?)\}/g, function (m, key, pc) { var v = t.add[key] * k; return pc ? +(v * 100).toFixed(v < 0.05 ? 1 : 0) + '%' : +v.toFixed(v < 10 ? 1 : 0); });
}
// Alle tallene heltens evner bruker: grunntallene, pluss valgte talents, pluss det helten har vokst av å gjøre det bra (power)
function heroParams(p, round) {
  var d = DATA.heroes[p.type], k = talentScale(round), H = Object.assign({ hp: 0, dmg: 0, less: 0, leech: 0, minion: 0 }, d.base);
  talentsOf(p.type).forEach(function (t) {
    if ((p.tal || []).indexOf(t.id) < 0) return;
    for (var a in t.add) H[a] = (H[a] || 0) + t.add[a] * k;
    for (var b in t.set) H[b] = (H[b] || 0) + t.set[b];
  });
  H.power = Math.min(d.renown.cap / 100, (p.rn || 0) / 1000);
  return H;
}
Army.prototype.giveHero = function (type, round) {
  if (!DATA.heroes[type] || heroOf(this)) return null;
  var back = DATA.heroes[type].range >= 2, cols = aiCols();
  for (var gz = back ? 4 : 0; gz < ARENA.rows; gz++) for (var i = 0; i < cols.length; i++) if (this.canPlace(type, cols[i], gz)) {
    var p = { id: this.nextId++, type: type, gx: cols[i], gz: gz, level: 1, round: round, growth: 0, xp: 0, paid: 0, hero: true, tal: [], rn: 0 };
    this.placed.push(p); this.heroOffer = null; return p;
  }
  return null;
};
Army.prototype.offerTalent = function (round) {
  var h = heroOf(this); this.talentOffer = h && talentRound(round) ? DATA.heroes[h.type].talents[(round - 1) / 3].map(function (t) { return t.id; }) : null;
};
Army.prototype.giveTalent = function (id) {
  var h = heroOf(this); if (!h || !this.talentOffer || this.talentOffer.indexOf(id) < 0) return false;
  h.tal.push(id); this.talentOffer = null; return true;
};
Army.prototype.giveCard = function (id, round) {
  if (!this.cardOffer || this.cardOffer.indexOf(id) < 0) return false;
  this.cards.push(id); this.cardOffer = null; this.newCard = { id: id, round: round };
  this.supply += cardOf(id).gold || 0;
  if (id === 'recruiter') this.recruit = true;
  return true;
};
Army.prototype.income = function (round) { return this.cards.reduce(function (a, id) { return a + (cardOf(id).income || 0); }, ARENA.income(round)); };
Army.prototype.basePrice = function (type) {   // prisen uten gratissquads
  return this.cards.reduce(function (c, id) { var p = cardOf(id).price; return p && squadCost(type) === p.from ? p.to : c; }, squadCost(type));
};
Army.prototype.priceOf = function (type) { return this.free.indexOf(type) >= 0 ? 0 : Math.max(0, this.basePrice(type) - (this.deal === type ? cardOf('recruiter').deal : 0)); };
Army.prototype.unlockPrice = function () { return this.recruit ? 0 : ARENA.unlockCost; };
Army.prototype.canUnlock = function (type) {
  return this.unlocked.indexOf(type) < 0 && this.unlocked.length < ARENA.maxUnlocked && this.supply >= this.unlockPrice();
};
Army.prototype.unlock = function (type) {
  if (!this.canUnlock(type)) return false;
  this.supply -= this.unlockPrice(); this.unlocked.push(type);
  if (this.recruit) { this.recruit = false; this.deal = type; }
  return true;
};
// Tech-oppgraderinger (som i Mechabellum): kjøpes én gang per unit-type, gjelder alle squads av typen
function techsOf(type) { return DATA.units[type].techs || []; }
Army.prototype.hasTech = function (type, id) { return this.techs.indexOf(type + ':' + id) >= 0; };
Army.prototype.techCost = function (type, id) {
  var t = techsOf(type).find(function (x) { return x.id === id; }), own = this.techs.filter(function (s) { return s.indexOf(type + ':') === 0; }).length;
  return Math.round(this.cards.reduce(function (c, k) { return c * (cardOf(k).tech || 1); }, t.price + ARENA.techMore * own));
};
Army.prototype.canBuyTech = function (type, id) {
  var t = techsOf(type).find(function (x) { return x.id === id; });
  return !!t && this.unlocked.indexOf(type) >= 0 && !this.hasTech(type, id) && this.supply >= this.techCost(type, id);
};
Army.prototype.buyTech = function (type, id) {
  if (!this.canBuyTech(type, id)) return false;
  var paid = this.techCost(type, id); this.supply -= paid; this.techGold = (this.techGold || 0) + paid; this.techs.push(type + ':' + id); return true;
};
// Hver figur står på sin egen rute, opptil 5 på én rekke. 6 figurer (Wolf Pack) står på to rekker, 3x2.
// rot: squaden er snudd 90 grader (Aron 26.12), så rekkene går bakover i stedet for bortover
function footprint(type, rot) { var n = figures(type), w = n > 5 ? Math.ceil(n / 2) : n, h = n > 5 ? 2 : 1; return rot ? { w: h, h: w } : { w: w, h: h }; }
// Ankerruten (gx, gz) er fremste rute til venstre sett fra din side
function covers(p, gx, gz) { var f = footprint(p.type, p.rot); return gx >= p.gx && gx < p.gx + f.w && gz >= p.gz && gz < p.gz + f.h; }
Army.prototype.squadAt = function (gx, gz) { return this.placed.find(function (p) { return covers(p, gx, gz); }) || null; };
Army.prototype.cellFree = function (gx, gz) { return !this.squadAt(gx, gz); };
Army.prototype.canPlace = function (type, gx, gz, rot) {
  var f = footprint(type, rot);
  if (gx < 0 || gz < 0 || gx + f.w > ARENA.cols || gz + f.h > ARENA.rows) return false;
  for (var x = gx; x < gx + f.w; x++) for (var z = gz; z < gz + f.h; z++) if (!this.cellFree(x, z)) return false;
  return true;
};
Army.prototype.buy = function (type, gx, gz, round, rot) {
  var c = this.priceOf(type), free = this.free.indexOf(type);
  if (this.unlocked.indexOf(type) < 0 || this.supply < c || !this.canPlace(type, gx, gz, rot)) return null;
  this.supply -= c;
  var p = { id: this.nextId++, type: type, gx: gx, gz: gz, level: 1, round: round, growth: 0, xp: 0, paid: 0, cost: c }; if (rot) p.rot = 1;
  if (free >= 0) { p.free = true; this.free.splice(free, 1); }
  else if (this.deal === type) { p.deal = true; this.deal = null; }
  this.placed.push(p); return p;
};
Army.prototype.upgrade = function (id) {
  var p = this.placed.find(function (q) { return q.id === id; }); if (!p) return false;
  var c = squadUpCost(p.type, p.level); if (c === null || !rankReady(p) || this.supply < c) return false;
  this.supply -= c; p.level++; p.xp = 0; p.readyShown = false; p.paid = (p.paid || 0) + 1; return true;
};
// Bare squads kjøpt denne runden kan angres (full refusjon). Eldre squads står der de står.
Army.prototype.refund = function (id, round) {
  var i = this.placed.findIndex(function (q) { return q.id === id; }); if (i < 0) return 0;
  var p = this.placed[i]; if (p.round !== round || p.hero) return 0;
  if (p.deal) this.deal = p.type;           // rabatten kan brukes igjen
  if (p.free) this.free.push(p.type);       // gratissquaden kan flyttes: den blir gratis igjen
  var v = (p.free ? 0 : p.cost === undefined ? squadCost(p.type) : p.cost) + (p.paid || 0) * Math.round(squadCost(p.type) * 0.5);
  this.supply += v; this.placed.splice(i, 1); return v;
};
// Shop-menyen: hvor mange runder det er til en ting kan kjøpes igjen (0 = klar)
Army.prototype.itemWait = function (id, round) { var r = this.bought[id]; return r === undefined || itemOf(id).cooldown === undefined ? 0 : Math.max(0, r + itemOf(id).cooldown + 1 - round); };
Army.prototype.canBuyItem = function (id, round) { return this.supply >= itemOf(id).price && !this.itemWait(id, round) && !this.held[id]; };
Army.prototype.buyItem = function (id, round) {
  if (!itemOf(id) || !this.canBuyItem(id, round)) return false;
  this.supply -= itemOf(id).price; this.bought[id] = round;
  if (itemOf(id).squad) this.held[id] = true;
  if (id === 'walls') this.walls = true;
  return true;
};
// Sell Order: full pris for squaden og alt som er betalt for rank ups. Gebyret på 100 dekker rabatten fra Titan Contract og Bulk Orders, så man kan ikke tjene på å kjøpe og selge om igjen.
Army.prototype.sellValue = function (p) { return squadCost(p.type) + (p.paid || 0) * Math.round(squadCost(p.type) * 0.5); };
Army.prototype.sell = function (id) {
  var i = this.placed.findIndex(function (q) { return q.id === id; }); if (i < 0 || !this.held.sellorder || this.placed[i].hero) return 0;
  var v = this.sellValue(this.placed[i]); this.held.sellorder = false; this.supply += v; this.placed.splice(i, 1); return v;
};
// Reposition: squaden flyttes til en ledig plass. Har den alt blitt flyttet denne runden, kan den flyttes igjen gratis, så et feilklikk ikke koster noe.
// Helten kan alltid flyttes, og squads kjøpt denne runden kan fortsatt flyttes og snus (de kunne uansett vært refundert og kjøpt på nytt)
Army.prototype.canMove = function (p, round) { return p.hero || p.round === round || p.moved === round || !!this.held.reposition; };
Army.prototype.roomFor = function (p, gx, gz, rot) {   // squaden kan overlappe der den selv står nå
  var i = this.placed.indexOf(p); this.placed.splice(i, 1); var ok = this.canPlace(p.type, gx, gz, rot === undefined ? p.rot : rot); this.placed.splice(i, 0, p); return ok;
};
Army.prototype.move = function (id, gx, gz, round, rot) {
  var p = this.placed.find(function (q) { return q.id === id; }); if (rot === undefined && p) rot = p.rot;
  if (!p || !this.canMove(p, round) || p.gx === gx && p.gz === gz && !rot === !p.rot || !this.roomFor(p, gx, gz, rot)) return false;
  if (p.moved !== round && p.round !== round && !p.hero) this.held.reposition = false;
  p.gx = gx; p.gz = gz; p.rot = rot ? 1 : 0; p.moved = round; return true;
};
// Snur squaden 90 grader rundt midten sin. Er det ikke plass akkurat der, brukes nærmeste ledige plass i nærheten.
Army.prototype.rotate = function (id, round) {
  var p = this.placed.find(function (q) { return q.id === id; }); if (!p || figures(p.type) < 2 || !this.canMove(p, round)) return false;
  var a = footprint(p.type, p.rot), b = footprint(p.type, !p.rot), x = p.gx + Math.floor((a.w - b.w) / 2), z = p.gz + Math.floor((a.h - b.h) / 2), best = null, bd = 1e9;
  for (var dx = -4; dx <= 4; dx++) for (var dz = -4; dz <= 4; dz++) if (dx * dx + dz * dz < bd && this.roomFor(p, x + dx, z + dz, !p.rot)) { bd = dx * dx + dz * dz; best = [x + dx, z + dz]; }
  return !!best && this.move(id, best[0], best[1], round, !p.rot);
};
// Training: full XP-bar, så squaden kan ranke opp nå
Army.prototype.canTrain = function (p) { return !!this.held.training && !p.hero && p.level < ARENA.maxRank && !rankReady(p); };
Army.prototype.train = function (id) {
  var p = this.placed.find(function (q) { return q.id === id; }); if (!p || !this.canTrain(p)) return false;
  this.held.training = false; p.xp = xpNeed(p); return true;
};
Army.prototype.value = function () {
  return this.placed.reduce(function (a, p) { return p.hero ? a : a + squadCost(p.type) * p.level; }, 0);
};

// Verdenskoordinater for midten av en rute. Rad 0 er fremste rad (mot midten).
function cellCenter(side, gx, gz, slot) {
  var c = ARENA.cell, x = (slot || 0) * ARENA.cols * c + gx * c + c / 2;
  var z = side === 0 ? ARENA.depth - ARENA.rows * c + gz * c + c / 2 : ARENA.rows * c - gz * c - c / 2;
  return { x: x, z: z };
}
// Midten av en squads felt (for range-ring og markering)
function squadCenter(side, p, slot) {
  var f = footprint(p.type, p.rot), a = cellCenter(side, p.gx, p.gz, slot), b = cellCenter(side, p.gx + f.w - 1, p.gz + f.h - 1, slot);
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}

// Tallene fra oppgraderingene en unit-type har. M er bonusene fra kort, og ganges sammen med oppgraderingene.
function techStats(A, type, M) {
  var T = { dmgMult: 1, rangeMult: 1, healMult: 1, vsFlying: 1, lifesteal: 0, less: 0, projectileResist: 0, haste: 0, thorns: DATA.units[type].thorns || 0 }, first = true;
  techsOf(type).forEach(function (t, i) {
    if (!A.hasTech(type, t.id)) return;
    for (var k in t) if (['id', 'name', 'price', 'desc', 'mul', 'leech'].indexOf(k) < 0) T[k] = t[k];
    if (!i) T.id = t.id;                 // bare den første oppgraderingen gir nytt utseende
    var m = t.mul || {}; T.dmgMult *= m.dmg || 1; T.rangeMult *= m.range || 1; T.healMult *= m.heal || 1; T.vsFlying *= m.air || 1; T.lifesteal += t.leech || 0;
    M.hp *= m.hp || 1; M.speed *= m.speed || 1; M.rapid *= m.rapid || 1; M.splash *= m.splash || 1;
  });
  ['airburstR', 'cometR', 'sunder', 'slam', 'clapR', 'blastRad', 'shardR', 'paralyzeR'].forEach(function (k) { if (T[k]) T[k] *= cardMods(A, type).splash; });   // Big Blast gjelder også områdene til oppgraderingene (Aron 24.12), T er en kopi
  if (T.comet) T.comet *= 1 - T.haste;
  return T;
}
function Battle(armies) {
  this.armies = armies;
  this.entities = [];
  this.events = [];
  this.active = false;
  this.t = 0;
  this.reset();
}
Battle.prototype.reset = function () {
  var out = [], round = 0;
  this.armies.forEach(function (A) { A.placed.forEach(function (p) { if (p.round > round) round = p.round; }); });
  var now = this.round === undefined ? round : this.round;   // runden helten og talentene regnes etter
  this.armies.forEach(function (A, ai) {
    A.placed.forEach(function (p) {
      var d = DATA.units[p.type], s = rankStats(p.type, p.level, p.growth);
      var pack = d.pack || 1, n = squadSize(p.type) * pack, fp = footprint(p.type, p.rot);
      var H = p.hero ? heroParams(p, now) : null, M = cardMods(A, p.type), T = techStats(A, p.type, M);
      if (H) {
        var g = 1 + heroGrow(p.type) * now, own = p.type === 'warmonger' ? 1 + H.power : 1;
        M.hp *= g * (1 + H.hp) * own; T.dmgMult *= g * (1 + H.dmg) * own * (p.type === 'assassin' ? 1 + H.power : 1);
        T.lifesteal += H.leech; T.less = 1 - (1 - T.less) * (1 - Math.min(0.7, H.less));
      }
      for (var k = 0; k < n; k++) {
        var c = cellCenter(A.side, p.gx + (k % fp.w), p.gz + Math.floor(k / fp.w) % fp.h, A.slot);
        var hp = Math.round(s.hp / pack * M.hp);
        out.push({
          id: 'a' + ai + '_' + p.id + '_' + k, owner: ai, side: A.side, team: A.side === 0 ? 'u' : 'e',
          pid: p.id, place: p, type: p.type, def: d, level: p.level, growth: p.growth || 0, fresh: p.hero && p.moved > p.round ? p.moved : p.round,
          x: c.x, z: c.z, hx: c.x, hz: c.z, hero: H,
          hp: hp, maxHp: hp, dmg: s.dmg / pack * T.dmgMult / (T.stream || 1), mhd: (d.maxHpDmg || 0) / (T.stream || 1), cd: s.cd / M.rapid / (T.stream || 1), range: s.range * T.rangeMult + (T.reach || 0), heal: s.heal * T.healMult, regen: T.regen || 0, magic: !!T.magic, tech: T, sunderT: 0, tauntT: 0, tauntBy: null, roarT: 0, guardT: 0, airT: 1.5 + k * 0.3, beamT: T.beam ? T.beamFirst : 0, impEvery: d.imps ? d.imps.every * (1 - T.haste) : 0, impT: d.imps ? d.imps.every * (1 - T.haste) : 0, less: T.less, imps: 0, cometT: T.comet ? 0.01 : 0, burnT: 0, stealthT: 0, faded: false, shattered: false, share: d.splits ? 0.5 : 1,
          speed: d.speed * M.speed, splashUp: M.splash, twin: M.twin, twinT: 0, twinAt: null, dmgType: d.dmgType, armor: d.armor, radius: d.radius || 0.35 * 1.5 * d.size * (pack > 1 ? 0.8 : 1),   // kollisjonsradius (+50 %)
          cdT: 0.2 + k * 0.07, fallen: 0, healT: 0, rootT: d.root ? 1 : 0, stun: 0, charm: 0, alive: true,
          target: null, retarget: 0, flying: !!d.flying, moving: false, curseT: 0, curseAmt: 0, hasteT: 0, slowT: 0, slowA: 0, auraT: 0,
          clapT: 2 + k * 0.4, parT: 2 + k * 0.4, jumpAt: 0, stone: !!T.stoneskin, stoneAt: 0,
          projRes: T.projectileResist, swings: 0, hits: 0, shotAt: [], deathDmg: d.deathBlast ? d.deathBlast * s.dmg / d.dmg : 0, blastR: d.blastRadius || 0, curseCdT: 1, atk: 0, face: A.side === 0 ? Math.PI : 0
        });
        if (H) heroSetup(out[out.length - 1]);
      }
    });
  });
  this.rects = mapRects(); this.nets = {};   // hindringene på banen, og hjørnene man går via (se detour)
  this.entities = out; this.born = []; this.bornN = 0; this.falling = []; this.balls = []; this.barriers = []; this.zones = []; this.dead = []; this.gold = this.armies.map(function () { return 0; }); this.wardens = out.filter(function (e) { return e.dome; });   // falling = kometer på vei ned, balls = prosjektiler i lufta
  // borgene har full HP i hver kamp
  this.maxT = ARENA.battleTime(round);   // maks tid: 60 s i runde 1, 10 s mer for hver runde
  var base = ARENA.castleHp(round), all = this.armies;
  this.castles = [0, 1].map(function (side) {
    var chp = base * (ARENA.perSide || 1); all.forEach(function (A) { if (A.side === side && A.walls) chp += base * itemOf('walls').castle; });   // Reinforced Walls: spillerens del av borgen dobles
    return { castle: true, id: 'castle' + side, side: side, hp: chp, maxHp: chp, alive: true, x: ARENA.width / 2, z: side === 0 ? ARENA.depth + ARENA.castleZ : -ARENA.castleZ, radius: 0.4, flying: false, def: { armor: 'Medium' } };
  });
};
// Skade på borgen: armor teller ikke. Når den faller, blir hele laget svekket resten av kampen.
Battle.prototype.hitCastle = function (src, c, amount) {
  if (!c.alive) return;
  if (!this.castles[src.side].alive) amount *= ARENA.broken.dmg;
  var done = Math.min(amount, c.hp);
  if (src.place) { src.place.dmgDone = (src.place.dmgDone || 0) + done; src.place.waveDmg = (src.place.waveDmg || 0) + done; }
  c.hp -= amount; c.hitT = 0.15;
  if (src.place) { c.hitBy = c.hitBy || []; if (c.hitBy.indexOf(src.place) < 0) c.hitBy.push(src.place); }
  if (c.hp <= 0) { this.shareXp(ARENA.castleXp, src, c.hitBy); this.siegePay(src.side); c.hp = 0; c.alive = false; this.maxT = Math.min(this.maxT, this.t + ARENA.castleRush); this.events.push({ k: 'castle', side: c.side, x: c.x, z: c.z }); }
};
Battle.prototype.start = function (round) {
  this.armies.forEach(function (A) { A.placed.forEach(function (p) { p.waveDmg = 0; p.waveKills = 0; }); });
  if (round !== undefined) this.round = round;
  this.reset(); if (round !== undefined) this.maxT = ARENA.battleTime(round);
  this.active = true; this.t = 0;
};

// Skade-multiplikator: armor demper Physical, magic armor demper Spell (DATA.matrix + DATA.magicArmor)
// sundered (Cinder Knight-tech): all armor er borte (Aron 23.12). Magic armor er noe annet og virker fortsatt.
// shattered (Catapult-tech): all armor er borte resten av kampen (Aron 24.12, før halvparten).
function dmgMult(type, def, sundered, shattered, covered) {
  var row = DATA.matrix[type] || DATA.matrix.Physical, m = row[def.armor];
  if (sundered || shattered) m = 1;
  if (type === 'Spell' && (def.magicArmor || covered)) m *= 1 - DATA.magicArmor;
  return m;
}
// Hvilken damage-type gjør mest skade mot disse squadene (vektet med pris og rank)? Brukes av AI og infoboksen.
function bestDmgVs(placed) {
  var tot = { Physical: 0, Spell: 0 }, w = 0;
  placed.forEach(function (p) { var d = DATA.units[p.type], v = squadCost(p.type) * p.level; w += v; tot.Physical += v * dmgMult('Physical', d); tot.Spell += v * dmgMult('Spell', d); });
  if (!w) return null;
  return { type: tot.Spell >= tot.Physical ? 'Spell' : 'Physical', Physical: tot.Physical / w, Spell: tot.Spell / w };
}
// Barrier (Field Priest-tech, Aron 24.12): står stille på bakken og gir magic armor til egne units som er inni. Har uniten magic armor fra før, får den ikke mer.
Battle.prototype.covered = function (t) {
  if (t.magic || t.shellT > this.t) return true;   // Ancient Scales (Dragon) og Spell Shell (Warden)
  for (var i = 0; i < this.barriers.length; i++) { var q = this.barriers[i]; if (q.side === t.side && d2(q, t) <= q.r * q.r) return true; }
  return false;
};
Battle.prototype.stepBarrier = function (e, dt) {
  if ((e.barT = (e.barT || 0) - dt) > 0) return;
  var low = null, lr = 0.999, T = e.tech;   // den med lavest andel HP som er skadet og ikke alt står i en barrier
  for (var i = 0; i < this.entities.length; i++) {
    var a = this.entities[i];
    if (a.alive && a.side === e.side && a.hp / a.maxHp < lr && d2(a, e) <= T.barrierReach * T.barrierReach && !this.covered(a)) { lr = a.hp / a.maxHp; low = a; }
  }
  if (!low) return;
  var q = { from: e, side: e.side, x: low.x, z: low.z, r: T.barrierR, t: T.barrierDur };
  this.barriers.push(q); e.barT = T.barrierCd; this.events.push({ k: 'barrier', from: e, x: q.x, z: q.z, b: q });
};
var TICKS = { poison: 1, burn: 1, bleed: 1 };   // skade over tid: gir XP som vanlig, og bryter ikke Stoneskin
function isMelee(e) { return e.def.range < 2; }   // Flame Lash rekker lenger, men er fortsatt nærkamp
Battle.prototype.damage = function (src, t, amount, raw, effect, bonus) {   // bonus = ekstra skade som armor ikke demper
  if (!t.alive || t.spirit) return;
  if (t.stone && !TICKS[effect] && !raw) { t.stone = false; t.stoneAt = this.t + t.tech.stoneskin; t.hitT = 0.15; this.events.push({ k: 'stone', e: t }); return; }
  var a = raw ? amount : amount * dmgMult(src.asSpell ? 'Spell' : src.dmgType, t.def, t.sunderT > 0, t.shattered, this.covered(t));
  if (!raw && t.flying) a *= (src.def.vsFlying || 1) * (src.tech && src.tech.vsFlying || 1);
  if (bonus) a += bonus;
  if (!this.castles[src.side].alive) a *= ARENA.broken.dmg;     // eget lag har mistet borgen
  if (!this.castles[t.side].alive) a *= ARENA.broken.taken;
  if (src.auraT > 0 && src.auraD) a *= 1 + src.auraD;          // Battle Aura (Warlord)
  if (this.paid && this.paid[src.owner] && !src.hero) a *= 1 + this.paid[src.owner];   // Bonus Pay (Warmonger)
  if (t.auraT > 0 && t.auraL) a *= 1 - t.auraL;                // Iron Will (Warlord)
  if (src.hero && src.hero.execute && t.hp < t.maxHp * 0.4) a *= 1 + src.hero.execute;
  if (t.tech.spellWard && !raw && (src.asSpell || src.dmgType === 'Spell')) { a *= 1 - t.tech.spellWard; t.wardT = 0.25; }   // Spell Ward (Golem): lyser opp når den blokkerer
  if (t.less) a *= 1 - t.less;                                 // Hardened (Shieldbearer, level 4)
  if (t.curseT > 0) a *= 1 + t.curseAmt;                       // Seeress-curse
  if (t.projRes && !raw && !effect && !isMelee(src)) a *= 1 - t.projRes;   // Shield Wall: mindre skade fra prosjektiler (alle angrep med range 2+)
  if (t.guardT > 0) a *= 1 - t.tech.tauntGuard;   // Roar: bjørnen tåler mer mens den lokker
  // Thorns (Cinder Knight): nærkampangripere får en del av skaden tilbake
  if (!raw && !effect && t.tech.thorns && src.alive && isMelee(src)) this.damage(t, src, a * t.tech.thorns, true);
  if (t.tech.stoneskin) t.stoneAt = this.t + t.tech.stoneskin;
  if (this.wardens.length && !raw) a = this.shieldBy(src, t, a, effect);
  if (a <= 0) return;
  if (t.tech.vanish && !t.faded) a = Math.min(a, Math.max(0, t.hp - t.maxHp * t.tech.vanish) || a);
  var done = Math.min(a, Math.max(0, t.hp));
  if (src.place) { src.place.dmgDone = (src.place.dmgDone || 0) + done; src.place.waveDmg = (src.place.waveDmg || 0) + done; }
  // husk hvem som har skadet målet (for XP-deling); effekter (raw) teller ikke som assist
  if (src.place && !raw && !effect) { t.hitBy = t.hitBy || []; if (t.hitBy.indexOf(src.place) < 0) t.hitBy.push(src.place); }
  t.hp -= a; t.hitT = 0.15;
  // Bloodlust, Feast og lignende (level 4): får igjen en del av skaden som liv
  var ls = raw ? 0 : (src.tech && src.tech.lifesteal || 0) + (src.auraT > 0 && src.auraH || 0);
  if (ls && src.alive && src.hp < src.maxHp) src.hp = Math.min(src.maxHp, src.hp + done * ls);
  // Vanish (Great Eagle-tech): én gang per kamp, når HP faller til 25 %, mister alle fiender målet sitt på ørnen
  // Treffet som utløser den, kan ikke ta mer enn ned til 25 %, ellers ville store treff drept den før den rakk å forsvinne.
  if (t.tech.vanish && !t.faded && t.hp <= t.maxHp * t.tech.vanish + 0.01) {
    t.faded = true; t.stealthT = t.tech.vanishDur; t.hp = Math.min(t.maxHp, t.hp + t.maxHp * (t.tech.vanishHeal || 0));
    this.entities.forEach(function (o) { if (o.target === t) { o.target = null; o.retarget = 0; } });
    this.events.push({ k: 'vanish', e: t, x: t.x, z: t.z });
  }
  if (t.hp <= 0) {
    t.alive = false; t.hp = 0; t.deadT = 0;
    if (!raw && !effect && src.alive && src.tech && src.tech.charge && this.t >= (src.chargeAt || 0)) src.wantLeap = true;   // Execution (Slayer-tech)
    // Frenzy (Wolf Pack-tech): de andre i squaden angriper raskere og hardere for hver som er død
    if (t.tech.packRage) for (var w = 0; w < this.entities.length; w++) { var pal = this.entities[w]; if (pal.alive && pal.place === t.place) { var n0 = pal.fallen++; pal.cd *= (1 + t.tech.packRage * n0) / (1 + t.tech.packRage * pal.fallen); pal.dmg *= (1 + t.tech.packDmg * pal.fallen) / (1 + t.tech.packDmg * n0); } }
    if (src.place) { src.place.kills = (src.place.kills || 0) + 1; src.place.waveKills = (src.place.waveKills || 0) + 1; }
    this.events.push({ k: 'death', e: t });
    this.giveXp(t, src, !!(raw || (effect && !TICKS[effect])));   // gift gir XP som et vanlig drap
    this.heroKill(t, src);
    if (t.by && t.type === 'imp') t.by.imps--;
    // Gargoyles: første gang en dør, deler den seg i to halvt så store
    if (t.def.splits && !t.mini) for (var g = -1; g < 2; g += 2) this.birth(t, {
      def: halfDef(t.def), mini: true, x: t.x + g * t.radius, z: t.z, radius: t.radius / 2, hp: Math.round(t.maxHp / 2), dmg: t.dmg / 2, share: 0.25, cdT: 0.35 + g * 0.1
    }, 'split');
    this.lastWords(t);
  }
};
// Det som skjer når en figur dør: eksplosjoner (Imps med Implosion, skapninger med Corpse Burst) og Field Priest som blir en engel
Battle.prototype.lastWords = function (t) {
    if (t.tech.angel && !t.by) this.birth(t, { def: DATA.summons.angel, type: 'angel', by: t, spirit: true, share: 0, level: 1, lifeT: t.tech.angelT, stealthT: 99, flying: true, speed: 0, dmg: 0, heal: t.heal * t.tech.angel, healT: 0.3, tech: {}, hp: t.maxHp }, 'angel');
    if (t.deathDmg) {
      var r = t.blastR, dmg = t.deathDmg; t.deathDmg = 0;
      this.events.push({ k: 'blast', x: t.x, z: t.z, r: r });
      for (var i = 0; i < this.entities.length; i++) {
        var o = this.entities[i];
        if (o.alive && o.side !== t.side && !o.flying && d2(o, t) <= r * r) this.damage(t, o, dmg, false, true);
      }
    }
};

// Halv størrelse av en unit (Gargoyles som deler seg)
function halfDef(d) { return d.half || (Object.defineProperty(d, 'half', { value: Object.assign({}, d, { size: d.size / 2 }) }), d.half); }
// En figur som kommer til midt i kampen. Den arver lag, squad og stats fra `from`, og settes inn på slutten av steget.
Battle.prototype.birth = function (from, over, how) {
  var e = Object.assign({}, from, {
    id: from.id + '_b' + (this.bornN++), alive: true, deadT: 0, hitT: 0, hitBy: null, target: null, retarget: 0, stun: 0, charm: 0, curseT: 0, hasteT: 0, sunderT: 0, shattered: false,
    tauntT: 0, tauntBy: null, guardT: 0, stealthT: 0, faded: false, slowT: 0, auraT: 0, hero: null, dome: null, stone: false, hits: 0, bleeds: null, deathDmg: 0, atk: 0, moving: false, leap: null, wantLeap: false, fallen: 0, lastHit: null, by: null, imps: 0, poison: null,
    path: null, goal: null, ghostT: 0, stuckN: 0, wayT: 0, wayD: 0, wayX: undefined, wayZ: undefined
  }, over);
  e.maxHp = e.hp; this.born.push(e);
  this.events.push({ k: how, from: from, e: e, x: e.x, z: e.z });
};
// Tiden er ute for en Imp eller Infernal: den forsvinner uten at noen får drapet eller XP
Battle.prototype.expire = function (e) {
  e.alive = false; e.hp = 0; e.deadT = 0; if (e.type === 'imp') e.by.imps--;
  this.events.push({ k: 'death', e: e }); this.lastWords(e);
};
// ---------- Heltenes evner ----------
function heroSetup(e) {
  var H = e.hero;
  if (H.shield) { var hp = e.maxHp * H.shield * (1 + H.power); e.dome = { hp: hp, max: hp, r: H.shieldR, t: 0, again: H.again || 0 }; }
  e.sumT = 1.5; e.raiseT = 3; e.spellT = 2.5; e.chainT = 4; e.cryT = 5; e.stepAt = H.step || 0; if (H.step) e.stealthT = H.step + 0.3;
}
function addSlow(t, a, T) { if (t.slowT <= 0 || a >= t.slowA) { t.slowA = a; t.slowT = Math.max(t.slowT, T); } }
Battle.prototype.addRenown = function (e, tenths) { var p = e.place; p.rn = Math.min(DATA.heroes[p.type].renown.cap * 10, (p.rn || 0) + tenths); };
// Skjoldet til Warden tar imot skaden til alle på laget som står inni det. Gir tilbake det som er igjen.
Battle.prototype.shieldBy = function (src, t, a, effect) {
  for (var i = 0; i < this.wardens.length && a > 0; i++) {
    var w = this.wardens[i], D = w.dome; if (!w.alive || w.side !== t.side || D.hp <= 0 || d2(w, t) > D.r * D.r) continue;
    var take = Math.min(D.hp, a), H = w.hero; D.hp -= take; a -= take; D.hitT = 0.2; D.sum = (D.sum || 0) + take;
    if (D.sum >= D.max) { D.sum -= D.max; this.addRenown(w, DATA.heroes.warden.renown.absorb); }
    if (H.reflect && !effect && src.alive && src !== w) this.damage(w, src, take * H.reflect, true);
    if (D.hp <= 0) {
      this.events.push({ k: 'domebreak', e: w, x: w.x, z: w.z, r: D.r });
      if (H.burst) this.area(w, w.x, w.z, H.burstR, w.dmg * H.burst, { spell: true, stun: 1.5 });
      if (D.again) { D.again = 0; D.hp = D.max; } else D.t = H.shieldCd;
    }
  }
  return a;
};
// Områdeskade fra en evne. o: spell = regnes som Spell, stun/slow = sekunder og styrke, ground = bare bakken. Gir tilbake dem som ble truffet.
Battle.prototype.area = function (e, x, z, r, dmg, o) {
  var hits = this.entities.filter(function (t) { return t.alive && t.side !== e.side && !t.spirit && !(o.ground && t.flying) && d2(t, { x: x, z: z }) <= r * r; });
  for (var i = 0; i < hits.length; i++) {
    if (dmg) { if (o.spell) this.spellHit(e, hits[i], dmg, true); else this.damage(e, hits[i], dmg, false, true); }
    if (o.stun) hits[i].stun = Math.max(hits[i].stun, o.stun);
    if (o.slow) addSlow(hits[i], o.slow, o.slowT);
  }
  return hits;
};
// Fienden med flest andre rundt seg innen rekkevidde (ved likt antall: den nærmeste). skip = plasser som alt er valgt.
Battle.prototype.crowd = function (e, reach, r, skip, ground) {   // ground = bare bakkeunits teller
  var spot = null, sn = 0, sd = 0, ents = this.entities;
  for (var i = 0; i < ents.length; i++) {
    var c = ents[i]; if (!c.alive || c.side === e.side || c.stealthT > 0 || ground && c.flying) continue;
    var d = d2(c, e); if (d > reach * reach || skip && skip.some(function (q) { return d2(q, c) < r * r * 2; })) continue;
    var n = 0; for (var j = 0; j < ents.length; j++) if (ents[j].alive && ents[j].side !== e.side && !ents[j].spirit && !(ground && ents[j].flying) && d2(ents[j], c) <= r * r) n++;
    if (n > sn || n === sn && d < sd) { spot = c; sn = n; sd = d; }
  }
  return spot;
};
Battle.prototype.siegePay = function (side) { for (var i = 0; i < this.entities.length; i++) { var e = this.entities[i]; if (e.alive && e.side === side && e.hero && e.hero.siege) this.earn(e, e.hero.siege); } };
Battle.prototype.earn = function (e, gold) { this.gold[e.owner] += gold; };
// Et drap: gull til Warmonger, og renown til heltene som fortjener det
Battle.prototype.heroKill = function (t, src) {
  if (t.share && !t.by && !t.hero) { this.dead.push({ e: t, x: t.x, z: t.z, t: this.t }); }
  for (var i = 0; i < this.entities.length; i++) {
    var h = this.entities[i]; if (!h.hero || h.side !== src.side || !h.alive) continue;
    var H = h.hero, R = h.def.renown;
    if (R.kill && src.auraT > 0 && src.auraBy === h && t.share) this.addRenown(h, R.kill);
    if (R.own && src === h && t.share) { this.addRenown(h, R.own); if (H.smoke) h.stealthT = Math.max(h.stealthT, H.smoke); }
    if (H.bounty && src.owner === h.owner) { var v = figureValue(t); if (v) this.earn(h, v * (H.bounty + (src === h ? H.ownBounty || 0 : 0) + (t.level > 1 ? H.rich || 0 : 0))); }
  }
};
// Skapningene til Warlock: ghouls, og døde units som reiser seg igjen
Battle.prototype.creature = function (e, over, how) {
  var H = e.hero, up = (1 + H.minion) * (1 + H.power);
  over.hp = Math.round(over.hp * up); over.dmg *= up; over.level = 1; over.share = 0; over.by = e; over.regen = 0; over.heal = 0; over.less = 0; over.magic = false;
  over.tech = { lifesteal: H.minionLeech || 0 };
  this.birth(e, over, how);
  if (H.corpse) { var b = this.born[this.born.length - 1]; b.deathDmg = e.dmg * H.corpse; b.blastR = 1.8; }
};
Battle.prototype.stepHero = function (e, dt) {
  var H = e.hero, ents = this.entities, i, o, self = this;
  // Warlord: auraen gjelder nærkampunits på laget (alle units med Great Banner), men ikke ham selv
  if (H.auraR) {
    for (i = 0; i < ents.length; i++) {
      o = ents[i]; if (!o.alive || o.side !== e.side || o === e || o.spirit || !H.auraAll && !isMelee(o) || d2(o, e) > H.auraR * H.auraR) continue;
      var D = H.auraDmg * (1 + H.power); if (o.auraT > 0 && o.auraBy !== e && o.auraD > D) continue;   // to Warlords på laget: den sterkeste teller
      o.auraT = 0.25; o.auraBy = e; o.auraD = D; o.auraR = H.auraRapid || 0; o.auraL = Math.min(0.5, H.auraLess || 0); o.auraS = H.auraSpeed || 0; o.auraH = H.auraLeech || 0;
      if (H.auraRegen && o.hp < o.maxHp) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * H.auraRegen * dt);
    }
    if (H.cry && (e.cryT -= dt) <= 0) { if (this.area(e, e.x, e.z, H.cryR, 0, { stun: H.cry }).length) { e.cryT = 10; this.events.push({ k: 'roar', from: e, x: e.x, z: e.z, r: H.cryR }); } else e.cryT = 0.3; }
  }
  // Warden: skjoldet kommer tilbake en stund etter at det gikk i stykker
  if (e.dome) {
    var w = e.dome; if (w.hp <= 0 && (w.t -= dt) <= 0) { w.hp = w.max; this.events.push({ k: 'domeup', e: e, x: e.x, z: e.z }); }
    if (w.hp > 0 && (H.domeRegen || H.domeMagic)) for (i = 0; i < ents.length; i++) { o = ents[i]; if (o.alive && o.side === e.side && d2(o, e) <= w.r * w.r) { if (H.domeRegen && o.hp < o.maxHp) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * H.domeRegen * dt); if (H.domeMagic) o.shellT = this.t + 0.2; } }
  }
  // Warlock
  if (H.ghouls && (e.sumT -= dt) <= 0) {
    e.sumT = H.ghoulEvery; var G = DATA.summons.ghoul; e.atk = 0.25;
    for (i = 0; i < H.ghouls; i++) { var a = e.face + (i - (H.ghouls - 1) / 2) * 0.9;
      this.creature(e, { def: G, type: 'ghoul', lifeT: DATA.summonLife.ghoul, x: e.x + Math.sin(a) * (e.radius + 0.5), z: e.z + Math.cos(a) * (e.radius + 0.5), radius: 0.35 * 1.5 * G.size, flying: false, hp: e.maxHp * 0.3, dmg: e.dmg * 0.4, cd: G.cd, range: G.range, speed: G.speed, armor: G.armor, dmgType: G.dmgType, cdT: 0.3 + i * 0.1 }, 'ghoul'); }
  }
  if (H.raise && (e.raiseT -= dt) <= 0) {
    var L = this.dead.filter(function (q) { return self.t - q.t < 8 && d2(q, e) < 144; }).sort(function (p, q) { return figureValue(q.e) - figureValue(p.e) || q.t - p.t || (p.e.id < q.e.id ? -1 : 1); }).slice(0, H.raise);
    e.raiseT = L.length ? H.raiseEvery : 0.5;
    L.forEach(function (q) {
      var u = q.e; self.dead.splice(self.dead.indexOf(q), 1); e.atk = 0.25;
      self.creature(e, { def: u.def, type: u.type, raised: true, mini: true, lifeT: H.raiseLife, x: q.x, z: q.z, radius: u.radius, flying: u.flying, hp: u.maxHp * H.raiseHp, dmg: u.dmg * H.raiseHp, mhd: 0, cd: u.cd, range: u.range, speed: u.def.speed, armor: u.armor, dmgType: u.dmgType, splashUp: 1, impT: 99, cdT: 0.6 }, 'raise');
      self.addRenown(e, e.def.renown.raise);
    });
  }
  // Wizard
  if (H.spell) {
    if ((e.spellT -= dt) <= 0) {
      var R = H.spellR * (1 + (H.spellWide || 0)), at = [];
      for (i = 0; i < H.spells; i++) { var c = this.crowd(e, 13, R, at, true); if (!c) break; at.push({ x: c.x, z: c.z }); }
      e.spellT = at.length ? H.spellEvery : 0.3; if (at.length) e.atk = 0.25;
      var dmg = e.dmg * H.spell * (1 + H.power) * (1 + (H.spellUp || 0)) * (1 - (H.spellCut || 0));
      at.forEach(function (q, k) {
        self.falling.push({ from: e, x: q.x, z: q.z, t: 0.8 + k * 0.2, land: function (c) {
          var hit = this.area(e, c.x, c.z, R, dmg, { spell: true, ground: true, stun: H.spellStun || 0, slow: H.spellSlow ? Math.min(0.6, H.spellSlow) : 0, slowT: 3 }); this.addRenown(e, e.def.renown.hit * hit.length);
          if (H.scorch) this.zones.push({ from: e, side: e.side, x: c.x, z: c.z, r: R, t: 4, dps: dmg * H.scorch, tick: 0.5 }), this.events.push({ k: 'zone', from: e, z0: this.zones[this.zones.length - 1] });
        } });
        self.events.push({ k: 'meteor', from: e, x: q.x, z: q.z, r: R, fall: 0.8 + k * 0.2, frost: !!H.spellSlow });
      });
    }
    if (H.chain && (e.chainT -= dt) <= 0) {
      var cur = e, jumps = [], best;
      for (i = 0; i < H.chains; i++) { best = null; var bd = i ? 25 : 144; ents.forEach(function (t) { if (t.alive && t.side !== e.side && !(t.stealthT > 0) && jumps.indexOf(t) < 0 && d2(t, cur) < bd) { bd = d2(t, cur); best = t; } }); if (!best) break; jumps.push(best); cur = best; }
      e.chainT = jumps.length ? 5 : 0.3;
      if (jumps.length) { e.atk = 0.25; this.events.push({ k: 'chain', from: e, to: jumps.map(function (t) { return { x: t.x, z: t.z, flying: t.flying }; }) }); jumps.forEach(function (t) { self.damage(e, t, e.dmg * H.chain * (1 + H.power) * (1 + (H.spellUp || 0)), false, true); }); this.addRenown(e, e.def.renown.hit * jumps.length); }
    }
  }
  // Assassin: dukker opp bak den fienden som står lengst bak. Skyttere og healere først.
  if (H.step && this.t >= e.stepAt && !(e.prey && e.prey.alive)) {
    var far = null, fs = -1e9; ents.forEach(function (t) { if (!t.alive || t.side === e.side || t.stealthT > 0 || t.by || !canHit(e, t)) return; var v = (t.side ? -t.z : t.z) + (isMelee(t) ? 0 : 6); if (v > fs) { fs = v; far = t; } });
    if (far) {
      var back = far.side ? -1 : 1, z = far.z + back * (far.radius + e.radius + 0.05); this.events.push({ k: 'blink', from: e, x0: e.x, z0: e.z, x: far.x, z: z });
      e.x = far.x; e.z = Math.max(0.3, Math.min(ARENA.depth - 0.3, z)); e.target = e.prey = far; e.path = null; e.stepAt = this.t + H.stepCd; e.first = true; e.cdT = Math.min(e.cdT, 0.25); e.stealthT = 0;
    }
  }
};
// Helt i nærkamp: ekstra ting som skjer ved hvert vanlige slag
Battle.prototype.heroStrike = function (e, t) {
  var H = e.hero, dmg = e.dmg; if (e.first) { e.first = false; dmg *= 1 + (H.ambush || 0); }
  if (H.cleave) { this.events.push({ k: 'cleave', from: e, x: e.x, z: e.z, r: H.cleave }); var L = this.entities.filter(function (o) { return o !== t && o.alive && o.side !== e.side && canHit(e, o) && d2(o, e) <= H.cleave * H.cleave; }); for (var i = 0; i < L.length; i++) this.damage(e, L[i], e.dmg); }
  if (H.venom) (t.poison = t.poison || []).push({ from: e, dmg: dmg * H.venom / 8, n: 8, t: 0.5 });
  return dmg;
};
// Ild på bakken (Napalm og Scorched Earth): brenner bakkeunits to ganger i sekundet
Battle.prototype.stepZones = function (dt) {
  for (var i = 0; i < this.zones.length; i++) {
    var q = this.zones[i]; q.t -= dt; q.tick -= dt; if (q.tick > 1e-9) continue; q.tick += 0.5;
    for (var k = 0; k < this.entities.length; k++) { var o = this.entities[k]; if (o.alive && o.side !== q.side && !o.flying && d2(o, q) <= q.r * q.r) this.spellHit(q.from, o, q.dps * 0.5, 'burn'); }
  }
  this.zones = this.zones.filter(function (q) { return q.t > 1e-9; });
};
// Healer: helbreder den på egen side som har lavest andel HP
Battle.prototype.stepHeal = function (e, dt) {
  if ((e.healT -= dt) > 0) return;
  var hr = e.def.healRange, low = null, lr = 0.999, ents = this.entities;
  for (var h = 0; h < ents.length; h++) { var a = ents[h]; if (a.alive && !a.spirit && a.side === e.side && d2(a, e) < hr * hr && a.hp / a.maxHp < lr) { lr = a.hp / a.maxHp; low = a; } }
  if (low) { var got = Math.min(low.maxHp - low.hp, e.heal); low.hp = Math.min(low.maxHp, low.hp + e.heal); e.healT = e.def.healCd; this.events.push({ k: 'heal', from: e, to: low, n: got }); }
};
// Fart akkurat nå: borgen, slow og Forced March teller med
Battle.prototype.pace = function (e) { return e.speed * (this.castles[e.side].alive ? 1 : ARENA.broken.speed) * (e.slowT > 0 ? 1 - e.slowA : 1) * (e.auraT > 0 ? 1 + e.auraS : 1); };
// Kometen treffer: alle fiender i nedslaget mister en andel av sin egen max HP (magic armor demper), og en Infernal reiser seg av krateret
Battle.prototype.landComet = function (c) {
  var e = c.from, T = e.tech, I = e.def.infernal, d = DATA.summons.infernal;
  for (var i = 0; i < this.entities.length; i++) { var o = this.entities[i]; if (o.alive && o.side !== e.side && d2(o, c) <= T.cometR * T.cometR) this.damage(e, o, o.maxHp * T.cometHp, false, true); }
  this.birth(e, {
    def: d, type: 'infernal', by: e, share: 0, deathDmg: T.implodeBig ? e.dmg * T.implodeBig : 0, blastR: T.implodeBigR || 0, lifeT: DATA.summonLife.infernal, x: c.x, z: c.z, radius: 0.35 * 1.5 * d.size, flying: false, tech: { lifesteal: T.lifesteal }, cdT: 0.6, burnT: 0.5, burn: e.dmg * I.burn, burnR: I.burnR,
    hp: Math.round(e.maxHp * I.hp), dmg: e.dmg * I.dmg, cd: d.cd, range: d.range, speed: d.speed, armor: d.armor, dmgType: d.dmgType
  }, 'infernal');
};
// Hvor stor del av squadens verdi en figur er verdt (Imps er gratis og teller ikke, halve Gargoyles teller en fjerdedel)
function figureValue(e) { return e.share ? squadCost(e.type) * e.level / figures(e.type) * e.share : 0; }

// Bakkenære nærkampunits og units som bare skyter på bakken når ikke flygende units
// Beleiringsunits (minRange) kan ikke treffe fiender som er for nære
function tooClose(a, t) { return !!a.def.minRange && !t.castle && d2(a, t) < a.def.minRange * a.def.minRange; }
function canHit(a, t) { return !t.flying || a.flying || (!isMelee(a) && !a.def.groundOnly); }   // flyvende kan treffes av ranged og av andre flyvende (f.eks. Great Owl i nærkamp)
// XP: 50 % til den som drepte, 50 % delt på alle andre som skadet målet.
// Drept av en effekt (eksplosjon eller thorns): XP deles likt på alle overlevende squads på drapssiden.
// Tanks og Field Priest gjør lite skade og fikk lite XP, så de får litt ekstra: xpMult i data.js (Aron 23.12)
function addXp(p, xp) { p.xp = (p.xp || 0) + xp * (DATA.units[p.type].xpMult || 1); }
Battle.prototype.giveXp = function (t, src, effect) {
  if (t.share) this.shareXp(xpValue(t.type, t.level) * t.share, src, t.hitBy, effect);
};
// Heltene bruker ikke XP, så det de skulle hatt går til resten av laget
Battle.prototype.shareXp = function (xp, src, hitBy, effect) {
  var side = src.side;
  if (effect || src.place.hero) {
    var alive = [];
    this.entities.forEach(function (e) { if (e.alive && e.side === side && !e.place.hero && alive.indexOf(e.place) < 0) alive.push(e.place); });
    alive.forEach(function (p) { addXp(p, xp / alive.length); });
    return;
  }
  var killer = src.place, assists = (hitBy || []).filter(function (p) { return p !== killer && !p.hero; });
  if (!assists.length) { addXp(killer, xp); return; }
  addXp(killer, xp / 2);
  assists.forEach(function (p) { addXp(p, xp / 2 / assists.length); });
};
// Etter kampen: squads med nok XP går opp i rank (kan bli flere ranks på én gang)
Battle.prototype.rankUps = function () {
  var ups = [];
  this.armies.forEach(function (A, ai) {
    A.placed.forEach(function (p) {
      var n = 0;
      // ingen automatisk rank-up lenger: XP stopper på 100 %, og squaden er klar til å ranke opp i neste runde
      if (rankReady(p)) { if (!p.readyShown) ups.push({ owner: ai, p: p, n: 1 }); p.readyShown = true; p.xp = xpNeed(p); }
    });
  });
  return ups;
};

function d2(a, b) { var dx = a.x - b.x, dz = a.z - b.z; return dx * dx + dz * dz; }

Battle.prototype.twinShot = function (e) {
  var main = e.twinAt, bd = 1e9, t = null; e.twinAt = null;
  this.entities.forEach(function (o) {   // nærmeste andre fiende innen rekkevidde, aldri samme mål som den vanlige pilen (Aron 23.12)
    if (o === main || !o.alive || o.side === e.side || o.stealthT > 0 || !canHit(e, o)) return;
    var d = d2(e, o), r = e.range + o.radius + e.radius * 0.5; if (d < bd && d <= r * r) { bd = d; t = o; }
  });
  if (!t) return;
  var hit = hitOne(e.dmg * e.twin), tip = tipped(e, t);
  this.events.push({ k: 'shot', from: e, to: t, x: t.x, z: t.z, twin: true, first: tip, ball: this.launch(e, t, t.x, t.z, flyTime(e, t), tip ? function (b) { hit.call(this, b); addPoison(e, b.to); } : hit) });
};

// ---------- Prosjektiler (Aron 24.12) ----------
// Skaden kommer når prosjektilet lander, ikke når det skytes. Det følger målet sitt, så det treffer selv om målet går.
// Unntak (Aron 26.12): skudd fra units med aimed (Mortars, Catapult) lander der de ble siktet, så fiender som flytter seg kan slippe unna.
// Dør målet underveis, lander det der målet falt: piler treffer da ingen, mens granater og steiner fortsatt treffer alle som står i nærheten.
var SHOT_SPEED = { marksman: 110, crossbowman: 20, priest: 20, dragon: 14, pitfiend: 14, mortar: 9, catapult: 13.5 };   // ruter i sekundet
function flyTime(e, p) {
  if (isMelee(e) || e.type === 'gargoyle') return 0;   // nærkamp og laser treffer med en gang
  if (e.tech.stream) return 0.12;                       // Inferno Breath: flammen når fram nesten med en gang
  if (e.type === 'flamepriest') return 0.45;            // Archmages kometer faller fra himmelen, like fort uansett avstand
  return Math.max(e.type === 'marksman' ? 0.04 : 0.08, Math.sqrt(d2(e, p)) / ((SHOT_SPEED[e.type] || 20) * (e.tech.shotSpeed || 1)));
}
Battle.prototype.launch = function (from, to, x, z, fly, hit) {
  var b = { from: from, to: to, x: x, z: z, x0: from.x, z0: from.z, fly: fly, t: fly, hit: hit, fixed: !!from.def.aimed && !to.flying };   // Airburst (mot flygende) følger fortsatt målet
  if (fly > 0) this.balls.push(b); else hit.call(this, b);
  return b;
};
Battle.prototype.stepBalls = function (dt) {
  var landed = [];
  this.balls = this.balls.filter(function (b) {
    if (!b.fixed && !b.to.castle && b.to.alive) { b.x = b.to.x; b.z = b.to.z; }
    return (b.t -= dt) > 0 || !landed.push(b);
  });
  for (var i = 0; i < landed.length; i++) landed[i].hit.call(this, landed[i]);
};
// Airburst: alle flygende fiender innen r. Samles først, så nye småfigurer (Gargoyles som deler seg) ikke treffes av samme skudd.
function hitAir(dmg, r) {
  return function (b) {
    var L = this.entities.filter(function (o) { return o.alive && o.side !== b.from.side && o.flying && d2(o, b) <= r * r; });
    for (var i = 0; i < L.length; i++) this.damage(b.from, L[i], dmg);
  };
}
// Områdeskade rundt nedslaget
function hitArea(dmg, r) {
  return function (b) {
    var e = b.from, hit = [], k = 1;
    if (e.tech.stream) {   // Inferno Breath: vokser så lenge målet er det samme
      if (e.rampOn !== b.to) { e.rampOn = b.to; e.rampN = 0; }
      k = 1 + Math.min(e.tech.rampMax, e.tech.ramp * e.cd * e.rampN++);
    }
    for (var s = 0; s < this.entities.length; s++) {
      var o = this.entities[s];
      if (o.alive && o.side !== e.side && (o === b.to || o.flying === b.to.flying) && d2(o, b) <= r * r) {
        if (e.tech.shatter && !o.shattered) { o.shattered = true; this.events.push({ k: 'shatter', e: o }); }   // Shatter (Catapult-tech): gjelder også treffet selv
        if (e.def.chill) addSlow(o, e.def.chill, e.def.chillT);   // Mage (Aron 26.12)
        hit.push(o); this.damage(e, o, dmg * k, false, false, e.mhd ? o.maxHp * e.mhd * k : 0);   // Dragon: i tillegg en andel av målets max HP, som armor ikke demper (Aron 24.12). Gjelder ikke ildkulene som spretter videre.
      }
    }
    // Scorching Fire (Dragon): ilden slår videre en rute bak nedslaget, tre ruter bredt
    if (e.tech.wash) {
      var dx = b.x - e.x, dz = b.z - e.z, L = Math.sqrt(dx * dx + dz * dz) || 1, far = r + e.tech.wash; dx /= L; dz /= L;
      for (s = 0; s < this.entities.length; s++) {
        o = this.entities[s]; if (!o.alive || o.side === e.side || o.flying !== b.to.flying || hit.indexOf(o) >= 0) continue;
        var ax = o.x - b.x, az = o.z - b.z, al = ax * dx + az * dz; if (al > 0 && al <= far && Math.abs(ax * dz - az * dx) <= e.tech.washW / 2) this.damage(e, o, dmg * k, false, false, e.mhd ? o.maxHp * e.mhd * k : 0);
      }
      this.events.push({ k: 'wash', from: e, x: b.x + dx * r * 0.6, z: b.z + dz * r * 0.6, dx: dx, dz: dz, len: e.tech.wash + r * 0.4, w: e.tech.washW, flying: b.to.flying });
    }
    // Napalm (Mortars): bare det første skuddet i hvert angrep tenner bakken
    if (e.tech.napalm && b.nap) { var q = { from: e, side: e.side, x: b.x, z: b.z, r: r, t: e.tech.napalmT, dps: e.dmg * e.tech.napalm, tick: 0.5 }; this.zones.push(q); this.events.push({ k: 'zone', from: e, z0: q }); }
    // Fire Boulder (Catapult): steinen sprekker i biter som lander rundt nedslaget
    if (e.tech.shards && !b.shard) for (s = 0; s < e.tech.shards; s++) {
      var an = Math.atan2(b.x - e.x, b.z - e.z) + (s - (e.tech.shards - 1) / 2) * 1.9, sx = b.x + Math.sin(an) * e.tech.shardAt, sz = b.z + Math.cos(an) * e.tech.shardAt;
      var bit = this.launch(e, b.to, sx, sz, 0.4, hitArea(e.dmg * e.tech.shardDmg, e.tech.shardR)); bit.shard = true; bit.fixed = true; this.events.push({ k: 'shard', from: e, x: b.x, z: b.z, ball: bit, r: e.tech.shardR });
    }
  };
}
// Marksman (spread): er målet allerede dødsdømt av bolter i lufta eller gift, skyter den på den nærmeste andre fienden den når (Aron 24.12)
Battle.prototype.dueShots = function (side, t) {   // skaden bolter i lufta kommer til å gjøre på t
  var sum = 0;
  for (var i = 0; i < this.balls.length; i++) { var b = this.balls[i]; if (b.to === t && b.due && b.from.side === side) sum += b.due * (t.flying ? b.from.tech.vsFlying : 1) * dmgMult(b.from.dmgType, t.def, t.sunderT > 0, t.shattered); }
  return sum * (1 - (t.less || 0)) * (t.projRes ? 1 - t.projRes : 1) * (t.guardT > 0 ? 1 - t.tech.tauntGuard : 1);
};
function duePoison(t, cov) { return (1 - (t.less || 0)) * (t.poison || []).reduce(function (s, q) { return s + q.n * q.dmg * dmgMult('Spell', t.def, false, false, cov); }, 0); }
Battle.prototype.freshTarget = function (e, not) {
  var best = null, bd = 1e9;
  for (var i = 0; i < this.entities.length; i++) {
    var o = this.entities[i]; if (o === not || !o.alive || o.side === e.side || o.stealthT > 0 || !canHit(e, o) || tooClose(e, o)) continue;
    var d = d2(e, o), r = e.range + o.radius + e.radius * 0.5;
    if (d < bd && d <= r * r && this.dueShots(e.side, o) + duePoison(o, this.covered(o)) < o.hp) { bd = d; best = o; }
  }
  return best;
};
// Skade fra en unit som ellers gjør Physical, men som her teller som Spell: vanlig armor hjelper ikke, magic armor gjør (Aron 24.12)
Battle.prototype.spellHit = function (e, t, dmg, effect) { var was = e.asSpell; e.asSpell = true; this.damage(e, t, dmg, false, effect); e.asSpell = was; };
// Tipped Arrows (Marksman-tech): hver skytter forgifter hvert mål én gang, med den første pila den treffer det med. Gjelder også ekstrapila fra Twin Shot.
function tipped(e, t) { if (!e.tech.poison || e.shotAt.indexOf(t.id) >= 0) return false; e.shotAt.push(t.id); return true; }
var POISON_TICK = 0.5;
function addPoison(e, t) { if (t.alive) (t.poison = t.poison || []).push({ from: e, dmg: e.dmg * e.tech.poison * POISON_TICK / e.tech.poisonT, n: Math.round(e.tech.poisonT / POISON_TICK), t: POISON_TICK }); }
Battle.prototype.stepPoison = function (dt) {
  for (var i = 0; i < this.entities.length; i++) {
    var t = this.entities[i]; if (!t.poison || !t.poison.length) continue;
    for (var j = 0; j < t.poison.length && t.alive; j++) { var q = t.poison[j]; if ((q.t -= dt) <= 1e-9) { q.t += POISON_TICK; q.n--; if (q.bleed) this.damage(q.from, t, 0, false, 'bleed', q.dmg); else this.spellHit(q.from, t, q.dmg, 'poison'); } }
    t.poison = t.alive ? t.poison.filter(function (q) { return q.n > 0; }) : null;
  }
};
// Ett mål. spell = Piercing Arrows: pila gjør Spell damage, pluss en andel av målets max HP (Aron 26.12, spratt videre før). tip = pila er forgiftet.
function hitTarget(dmg, bonus, spell, tip) {
  return function (b) {
    var e = b.from, t = b.to, T = e.tech, i, o;
    if (T.blast || T.skewer) {
      var L = [], dx = t.x - b.x0, dz = t.z - b.z0, d = Math.sqrt(dx * dx + dz * dz) || 1; dx /= d; dz /= d;
      for (i = 0; i < this.entities.length; i++) {
        o = this.entities[i]; if (o === t || !o.alive || o.side === e.side || o.flying !== t.flying) continue;
        if (T.blast ? d2(o, b) <= T.blastRad * T.blastRad : (function () { var ax = o.x - t.x, az = o.z - t.z, al = ax * dx + az * dz; return al > 0 && al <= T.skewer + o.radius && Math.abs(ax * dz - az * dx) <= o.radius + 0.2; })()) L.push(o);
      }
      for (i = 0; i < L.length; i++) this.damage(e, L[i], dmg * (T.blast || 1));   // Explosive Arrows eller Skewer
      this.events.push(T.blast ? { k: 'pop', from: e, x: b.x, z: b.z, flying: t.flying, r: T.blastRad } : { k: 'skewer', from: e, x: t.x, z: t.z, dx: dx, dz: dz, len: T.skewer, flying: t.flying });
    }
    if (!t.alive) return;
    if (tip) addPoison(e, t);
    if (spell) this.spellHit(e, t, dmg + t.maxHp * (T.hpShot || 0)); else this.damage(e, t, dmg, false, false, bonus);
    // Deep Wounds (Slayers): hvert angrep legger til et sår som blør
    if (T.bleed && t.alive) { var P = t.poison = t.poison || [], mine = P.filter(function (q) { return q.bleed; }); if (mine.length >= T.bleedMax) P.splice(P.indexOf(mine[0]), 1); P.push({ from: e, bleed: true, dmg: e.dmg * T.bleed * POISON_TICK / T.bleedT, n: Math.round(T.bleedT / POISON_TICK), t: POISON_TICK }); }
  };
}
function hitWall(dmg) { return function (b) { this.hitCastle(b.from, b.to, dmg); }; }
function hitOne(dmg) { return function (b) { this.damage(b.from, b.to, dmg); }; }
Battle.prototype.step = function (dt) {
  if (!this.active) return;
  var ents = this.entities, self = this;
  this.t += dt;
  for (var fc = this.falling.length - 1; fc >= 0; fc--) if ((this.falling[fc].t -= dt) <= 0) { var fallen = this.falling.splice(fc, 1)[0]; if (fallen.land) fallen.land.call(this, fallen); else this.landComet(fallen); }
  this.barriers = this.barriers.filter(function (q) { return (q.t -= dt) > 0; });
  this.stepBalls(dt); this.stepPoison(dt); if (this.zones.length) this.stepZones(dt);
  this.paid = null; for (var hq = 0; hq < ents.length; hq++) if (ents[hq].hero && ents[hq].alive && ents[hq].hero.armyDmg) (this.paid = this.paid || {})[ents[hq].owner] = ents[hq].hero.armyDmg;
  for (var i = 0; i < ents.length; i++) {
    var e = ents[i];
    if (!e.alive) { e.deadT = (e.deadT || 0) + dt; continue; }
    e.slowT -= dt; e.auraT -= dt;
    e.cdT -= dt * (e.slowT > 0 ? 1 - e.slowA : 1) * (e.auraT > 0 ? 1 + e.auraR : 1); e.stun -= dt; e.atk -= dt; e.retarget -= dt; e.curseT -= dt; e.hasteT -= dt; e.sunderT -= dt; e.tauntT -= dt; e.roarT -= dt; e.guardT -= dt; e.stealthT -= dt; if (e.ghostT > 0) e.ghostT -= dt;
    if (e.lifeT && (e.lifeT -= dt) <= 0) { this.expire(e); continue; }
    // Blood Singer: ofrer egen HP for raskere angrep hos naboer
    if (e.def.aura) {
      var gave = false, ar = e.def.aura;
      for (var b = 0; b < ents.length; b++) {
        var al = ents[b];
        if (al !== e && al.alive && al.side === e.side && d2(al, e) < ar * ar) { al.hasteT = 0.3; al.haste = e.def.haste; gave = true; }
      }
      if (gave && e.hp > e.maxHp * 0.25) e.hp -= e.def.bleed * dt;
    }
    // Seeress: forbanner den tøffeste fienden innenfor rekkevidde
    if (e.def.curse) {
      e.curseCdT -= dt;
      if (e.curseCdT <= 0) {
        var cr = e.def.curseRange, ct = null;
        for (var c0 = 0; c0 < ents.length; c0++) {
          var o1 = ents[c0];
          if (o1.alive && o1.side !== e.side && d2(o1, e) < cr * cr && o1.curseT <= 0 && (!ct || o1.maxHp > ct.maxHp)) ct = o1;
        }
        if (ct) { ct.curseT = e.def.curseDur; ct.curseAmt = e.def.curse; e.curseCdT = e.def.curseCd; this.events.push({ k: 'curse', from: e, e: ct }); }
      }
    }
    if (e.hitT) e.hitT -= dt; if (e.wardT) e.wardT -= dt;
    if (e.tech.stoneskin && !e.stone && !e.mini && this.t >= e.stoneAt) { e.stone = true; this.events.push({ k: 'stoneup', e: e }); }
    if (e.regen && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.regen * dt);
    if (e.stun > 0) { e.moving = false; continue; }
    // Execution (Slayer-tech): etter et drap løper Slayeren rett mot fienden med lavest andel HP innen rekkevidde og slår alle rundt seg. 5 s mellom hver gang (Aron 25.12). Den står et øyeblikk (0,15 s) så hugget rekker å synes.
    if (e.hero) this.stepHero(e, dt);
    if (e.leap) { this.stepCharge(e, dt); continue; }
    if (e.wantLeap) { if (e.atk > 0.1) { e.moving = false; continue; } e.wantLeap = false; if (this.startCharge(e)) continue; }
    if ((e.tech.pounce || e.tech.dive) && this.t >= e.jumpAt && !(e.tauntT > 0) && this.startJump(e)) continue;
    // Thunder Clap (Soldiers) og Paralyze (Mage)
    if (e.tech.clap && (e.clapT -= dt) <= 0) {
      if (this.area(e, e.x, e.z, e.tech.clapR, e.dmg * e.tech.clap, { spell: true, ground: true, slow: e.tech.slow, slowT: e.tech.slowT }).length) { e.clapT = e.tech.clapCd; e.atk = 0.25; this.events.push({ k: 'clap', from: e, x: e.x, z: e.z, r: e.tech.clapR }); } else e.clapT = 0.3;
    }
    if (e.tech.paralyze && (e.parT -= dt) <= 0) {
      var pz = this.crowd(e, e.range + 1, e.tech.paralyzeR);
      if (pz) { e.parT = e.tech.paralyzeCd; e.atk = 0.25; this.area(e, pz.x, pz.z, e.tech.paralyzeR, 0, { stun: e.tech.paralyze }); this.events.push({ k: 'paralyze', from: e, x: pz.x, z: pz.z, r: e.tech.paralyzeR, t: e.tech.paralyze, flying: pz.flying }); } else e.parT = 0.3;
    }
    // Twin Shot (kort): en ekstra pil like etter den vanlige. Den går til den nærmeste andre fienden innen rekkevidde.
    if (e.twinT > 0 && (e.twinT -= dt) <= 0) this.twinShot(e);
    // Sunder Armor (Cinder Knight-tech): fiender i nærheten får svakere armor
    if (e.tech.sunder) for (var sa = 0; sa < ents.length; sa++) { var so = ents[sa]; if (so.alive && so.side !== e.side && d2(so, e) <= e.tech.sunder * e.tech.sunder) so.sunderT = 0.25; }
    // Roar (Barkbear-tech): brøler når det er fiender i nærheten som ikke alt er lokket, og tvinger dem til å angripe bjørnen
    if (e.tech.taunt && e.roarT <= 0) {
      var rr2 = e.tech.taunt * e.tech.taunt, called = [];
      for (var ta = 0; ta < ents.length; ta++) { var to = ents[ta]; if (to.alive && to.side !== e.side && to.tauntT <= 0 && canHit(to, e) && d2(to, e) <= rr2) called.push(to); }
      if (called.length) { called.forEach(function (o) { o.tauntT = e.tech.tauntDur; o.tauntBy = e; }); e.roarT = e.tech.tauntCd; e.guardT = e.tech.tauntDur; this.events.push({ k: 'roar', from: e, x: e.x, z: e.z, r: e.tech.taunt }); }
    }
    // Airburst (Mortar-tech): et kraftig skudd mot en flygende fiende med jevne mellomrom, i tillegg til vanlige skudd. Treffer alle flygende fiender innen airburstR.
    if (e.tech.airburst) {
      e.airT -= dt;
      if (e.airT <= 0) {
        var ab = null, abd = Math.pow(e.range * (e.tech.airburstRange || 1), 2);
        for (var ai2 = 0; ai2 < ents.length; ai2++) { var ao = ents[ai2]; if (ao.alive && ao.side !== e.side && ao.flying && !(ao.stealthT > 0) && d2(ao, e) <= abd) { abd = d2(ao, e); ab = ao; } }
        if (ab) {
          e.airT = e.tech.airburstCd; e.atk = 0.25;
          this.events.push({ k: 'airburst', from: e, to: ab, x: ab.x, z: ab.z, r: e.tech.airburstR, ball: this.launch(e, ab, ab.x, ab.z, Math.max(0.3, Math.sqrt(abd) / 16), hitAir(e.dmg * e.tech.airburst, e.tech.airburstR)) });
        }
      }
    }

    // Pit Fiend: slipper løs Imps med jevne mellomrom
    if (e.def.imps && !e.raised) {   // også med Infernal Comet (Aron 26.12)
      e.impT -= dt;
      if (e.impT <= 0 && e.imps < e.def.imps.max) {   // er det fullt, venter den til neste Imp er borte
        var I = e.def.imps, idef = DATA.summons[I.type]; e.impT += e.impEvery;
        for (var im = 0; im < I.count && e.imps < I.max; im++) {
          var ia = e.face + (im - (I.count - 1) / 2) * 0.9, idmg = e.dmg * I.dmg; e.imps++;
          this.birth(e, {
            def: idef, type: I.type, by: e, share: 0, deathDmg: e.tech.implode ? e.dmg * e.tech.implode : 0, blastR: e.tech.implodeR || 0, lifeT: DATA.summonLife.imp, x: e.x + Math.sin(ia) * (e.radius + 0.5), z: e.z + Math.cos(ia) * (e.radius + 0.5), radius: 0.35 * 1.5 * idef.size, flying: false,
            hp: Math.round(e.maxHp * I.hp), dmg: idmg, cd: idef.cd, range: idef.range, speed: idef.speed, armor: idef.armor, dmgType: idef.dmgType, cdT: 0.3 + im * 0.1, tech: { lifesteal: e.tech.lifesteal }
          }, 'imp');
        }
      }
    }
    // Infernal Comet (Pit Fiend-tech): sikter der flest fiender står samlet innen rekkevidde (ved likt antall: nærmest)
    if (e.tech.comet) {
      e.cometT -= dt;
      if (e.cometT <= 0) {
        var spot = this.crowd(e, e.tech.cometReach, e.tech.cometR);
        if (spot) { e.cometT = e.tech.comet; e.atk = 0.25; this.falling.push({ from: e, x: spot.x, z: spot.z, t: e.tech.cometFall }); this.events.push({ k: 'comet', from: e, x: spot.x, z: spot.z, r: e.tech.cometR, fall: e.tech.cometFall }); }
      }
    }
    // Infernal: brenner alle fiender rundt seg, to ganger i sekundet
    if (e.burn) {
      e.burnT -= dt;
      if (e.burnT <= 0) { e.burnT += 0.5; for (var bn = 0; bn < ents.length; bn++) { var bo2 = ents[bn]; if (bo2.alive && bo2.side !== e.side && d2(bo2, e) <= e.burnR * e.burnR) this.damage(e, bo2, e.burn * 0.5, false, true); } }
    }
    // Arcane Beam (Archmage-tech): laser mot fienden som er lengst unna. Treffer alle fiender på linja, også flygende.
    if (e.tech.beam) {
      e.beamT -= dt;
      if (e.beamT <= 0) {
        var far = null, fd = 0;
        for (var b1 = 0; b1 < ents.length; b1++) { var bo = ents[b1], bd2 = d2(bo, e); if (bo.alive && bo.side !== e.side && !(bo.stealthT > 0) && bd2 > fd) { fd = bd2; far = bo; } }
        if (far) {
          e.beamT = e.tech.beamCd; e.atk = 0.25; var L = Math.sqrt(fd), ux = (far.x - e.x) / L, uz = (far.z - e.z) / L, hits = [];
          for (var b2 = 0; b2 < ents.length; b2++) {
            var bt = ents[b2]; if (!bt.alive || bt.side === e.side) continue;
            var along = (bt.x - e.x) * ux + (bt.z - e.z) * uz, off = Math.abs((bt.x - e.x) * uz - (bt.z - e.z) * ux);
            if (along > 0 && along <= L + 0.01 && off <= bt.radius + e.tech.beamW) hits.push(bt);
          }
          this.events.push({ k: 'beam', from: e, to: far, x: far.x, z: far.z, hits: hits.map(function (h) { return { x: h.x, z: h.z, flying: h.flying }; }) });
          for (var b3 = 0; b3 < hits.length; b3++) this.damage(e, hits[b3], e.dmg * e.tech.beam);
        }
      }
    }

    if (e.spirit) { this.stepHeal(e, dt); continue; }
    // nærmeste fiende (eller bjørnen som har brølt)
    if (e.prey && e.prey.alive && !(e.prey.stealthT > 0)) e.target = e.prey;
    else if (e.tauntT > 0 && e.tauntBy.alive && !tooClose(e, e.tauntBy)) e.target = e.tauntBy;
    else if (!e.target || !e.target.alive || e.retarget <= 0 || tooClose(e, e.target)) {
      e.retarget = 0.4;
      var best = null, bd = 1e9, near = null, nd = 1e9, hit = null, hd = 1e9, air = null, ad = 1e9, fort = this.castles[1 - e.side];   // near = nærmeste på samme side av banen
      for (var j = 0; j < ents.length; j++) {
        var t = ents[j]; if (!t.alive || t.side === e.side || t.stealthT > 0 || !canHit(e, t) || tooClose(e, t)) continue;
        var dd = d2(e, t); if (dd < bd) { bd = dd; best = t; }
        if (e.def.huntsFlying && t.flying && dd < ad) { ad = dd; air = t; }
        if (dd < nd && Math.abs(t.x - e.x) <= ARENA.castleLane) { nd = dd; near = t; }
        if (dd < hd) { var rh = e.range + t.radius + e.radius * 0.5; if (dd <= rh * rh) { hd = dd; hit = t; } }   // kan slås herfra, uten å gå
      }
      // siden er ryddet: gå løs på borgen. De som alt slår på den, snur bare for fiender som er helt inntil.
      // Great Eagle (Aron 23.12): flygende fiender først, uansett hvor på banen de er
      if (air) { if (e.path && e.goal.alive && e.goal.flying && !(e.goal.stealthT > 0) && d2(e, air) > 9) e.target = e.goal; else { e.target = air; e.path = null; } }
      else if (!fort.alive || e.speed <= 0) e.target = best;
      else if (e.target === fort) e.target = near && nd < ARENA.castleGuard * ARENA.castleGuard ? near : fort;
      else if (hit) { e.target = hit; e.path = null; }
      else if (e.path && e.goal.alive && !(e.goal.stealthT > 0) && !tooClose(e, e.goal)) e.target = e.goal;   // på vei rundt en hindring: hold på målet
      else { e.target = near || fort; e.path = null; }
    }
    if (e.tech.barrier) this.stepBarrier(e, dt);
    if (e.heal) this.stepHeal(e, dt);
    // root: binder nærmeste fiende fast
    if (e.def.root) {
      e.rootT -= dt;
      if (e.rootT <= 0) {
        var rr = e.def.rootRange, rt = null, rd = rr * rr;
        for (var q = 0; q < ents.length; q++) {
          var o0 = ents[q];
          if (o0.alive && o0.side !== e.side && !o0.flying && o0.stun <= 0 && o0.speed > 0 && d2(o0, e) < rd) { rd = d2(o0, e); rt = o0; }
        }
        if (rt) { rt.stun = e.def.root; e.rootT = e.def.rootCd; this.events.push({ k: 'root', from: e, e: rt }); }
      }
    }

    var t3 = e.target; e.moving = false;
    if (!t3) { e.path = null; continue; }
    var aimX = t3.castle ? Math.max(t3.x - ARENA.castleHalf, Math.min(t3.x + ARENA.castleHalf, e.x)) : t3.x;   // nærmeste punkt på borgen
    var dx = aimX - e.x, dz = t3.z - e.z, dist = Math.sqrt(dx * dx + dz * dz) || 0.001;
    var reach = e.range + t3.radius + e.radius * 0.5;
    e.face = Math.atan2(dx, dz);
    var over = dist <= reach && e.ghostT > 0 && !!e.path && this.onTop(e);   // på vei gjennom sine egne: gå helt fram til den ledige plassen før den slår
    if (dist > reach || over) {
      if (e.speed > 0) {
        var mv = over ? this.pace(e) * dt : Math.min(this.pace(e) * dt, dist - reach + 0.01);
        // står den fast? Sjekk hvert 0,4 s om den faktisk kommer noen vei, og finn i så fall en vei rundt (eller et annet mål)
        e.wayT = (e.wayT || 0) + dt; e.wayD = (e.wayD || 0) + mv;
        if (e.wayX === undefined) { e.wayX = e.x; e.wayZ = e.z; }
        if (e.wayT >= 0.4) {
          var gx = e.x - e.wayX, gz = e.z - e.wayZ, free = Math.sqrt(gx * gx + gz * gz) > e.wayD * 0.4;
          e.stuckN = free ? 0 : (e.stuckN || 0) + 1;
          e.wayT = 0; e.wayD = 0; e.wayX = e.x; e.wayZ = e.z;
          if (!free && !(near0 && dist < reach + MOVE.look && e.seekT > this.t) && (!this.rects.length || e.stuckN % 3 === 1)) this.findWay(e);   // i kø ved en bro: let sjeldnere, det er tungt å regne ut for mange samtidig
        }
        // Nærkamp (Aron 26.12): står en av våre i veien, finn en ledig plass rundt fienden med en gang i stedet for å dytte bakfra. Er det ikke plass, vent i ro.
        var near0 = MOVE.on && !e.flying && !(e.ghostT > 0) && isMelee(e) && !t3.castle && !(e.goal && e.goal.castle && e.path);
        if (near0 && this.t >= (e.seekT || 0) && (e.path ? this.spotLost(e) : dist < reach + MOVE.look && this.blocked(e, dx / dist, dz / dist, dist - reach))) {
          e.seekT = this.t + MOVE.every; e.path = null; this.findWay(e, MOVE.far + (e.waitN || 0) * MOVE.more);
          if (!e.path) { e.waitT = this.t + MOVE.every; e.waitN = (e.waitN || 0) + 1; e.stuckN = 0; } else { e.waitN = 0; e.waitT = 0; e.wayT = 0; e.wayD = 0; e.wayX = e.x; e.wayZ = e.z; }
        }
        if (e.waitT > this.t) { e.wayT = 0; e.wayD = 0; continue; }
        var turn = !e.path && !e.flying && this.rects.length ? this.detour(e, aimX, t3.z, reach) : null;   // hindring i veien: gå mot hjørnet først
        if (turn) { var tx0 = turn.x - e.x, tz0 = turn.z - e.z, td = Math.sqrt(tx0 * tx0 + tz0 * tz0); if (td > 0.001) { mv = Math.min(this.pace(e) * dt, td); dx = tx0; dz = tz0; dist = td; e.face = Math.atan2(dx, dz); } }
        if (e.path) {
          var wp = e.path[0], px = wp.x - e.x, pz = wp.z - e.z, pd = Math.sqrt(px * px + pz * pz);
          if (pd <= mv + 0.05) { e.path.shift(); if (!e.path.length) e.path = null; }
          if (pd > 0.001) { mv = Math.min(mv, pd); dx = px; dz = pz; dist = pd; e.face = Math.atan2(dx, dz); }
        }
        e.x += dx / dist * mv; e.z += dz / dist * mv; e.moving = true;
      } else e.target = null;   // står i ro (tårn): vent på at noen kommer innenfor rekkevidde
    } else if (e.cdT <= 0) {
      if (e.def.spread && !t3.castle && !(e.tauntT > 0)) {
        var due = this.dueShots(e.side, t3);
        if (due + duePoison(t3, this.covered(t3)) >= t3.hp) {
          var other = this.freshTarget(e, t3);
          if (other) { e.target = t3 = other; e.face = Math.atan2(t3.x - e.x, t3.z - e.z); }
          else if (due >= t3.hp) continue;   // ingen andre å skyte på: spar skuddet til bolten har truffet
        }
      }
      // Berserker-frenzy: +10 % angrepsfart per slag på samme fiende (maks +100 %), starter på nytt ved ny fiende
      var fr = 1;
      if (e.def.frenzy) { e.frenzyN = e.lastHit === t3 ? Math.min(Math.round(e.def.frenzyMax / e.def.frenzy), (e.frenzyN || 0) + 1) : 0; e.lastHit = t3; fr = 1 + e.frenzyN * e.def.frenzy; }
      e.cdT = e.cd / (e.hasteT > 0 ? 1 + e.haste : 1) / fr; e.atk = 0.25;
      // Mortar: flere skudd tett etter hverandre i hvert angrep, så en lengre pause
      if (e.def.burst) { e.shotN = (e.shotN || 0) + 1; if (e.shotN < e.def.burst) e.cdT = e.def.burstGap; else { e.shotN = 0; e.cdT -= e.def.burstGap * (e.def.burst - 1); } }
      var hd2 = e.dmg; e.hits++;
      if (e.rushN > 0) { e.rushN--; hd2 *= e.tech.diveDmg; e.cdT /= 2; }   // Dive (Eagles)
      if (t3.castle) {
        this.events.push({ k: 'shot', from: e, to: { castle: true, x: aimX, z: t3.z, flying: false }, x: aimX, z: t3.z, splash: e.def.splash, ball: this.launch(e, t3, aimX, t3.z, flyTime(e, { x: aimX, z: t3.z }), hitWall(e.dmg * (e.def.castleMult || 1))) });
        if (e.twin) { e.twinT = 0.12; e.twinAt = t3; }
        continue;
      }
      if (e.def.splash) {
        var r = e.def.splash * (e.tech.splashMult || 1) * (e.splashUp || 1);   // Earthshaker (Ogre-tech) gir større radius
        this.events.push({ k: 'shot', from: e, to: t3, x: t3.x, z: t3.z, splash: r, ball: this.launch(e, t3, t3.x, t3.z, flyTime(e, t3), hitArea(e.dmg, r)) });
        if (e.tech.napalm && e.shotN === 1) this.balls[this.balls.length - 1].nap = true;
      } else {
        if (e.hero && isMelee(e)) hd2 = this.heroStrike(e, t3);
        // Ground Slam (Bears): hvert tredje slag treffer alle rundt og lammer dem
        if (e.tech.slam && e.hits % 3 === 0) { var sl = this.entities.filter(function (o) { return o !== t3 && o.alive && o.side !== e.side && canHit(e, o) && d2(o, e) <= e.tech.slam * e.tech.slam; }); t3.stun = Math.max(t3.stun, e.tech.slamStun); for (var sk = 0; sk < sl.length; sk++) { sl[sk].stun = Math.max(sl[sk].stun, e.tech.slamStun); this.damage(e, sl[sk], e.dmg); } this.events.push({ k: 'slam', from: e, x: e.x, z: e.z, r: e.tech.slam }); }
        // Piercing Arrows (Ranger-tech): hvert fjerde skudd gjør Spell damage og en andel av målets max HP
        var first = tipped(e, t3), pierce = !!e.tech.spellEvery && ++e.swings % e.tech.spellEvery === 0;
        this.events.push({ k: 'shot', from: e, to: t3, x: t3.x, z: t3.z, pierce: pierce, first: first, ball: this.launch(e, t3, t3.x, t3.z, flyTime(e, t3), hitTarget(hd2, 0, pierce, first)) });
        if (e.def.spread && this.balls.length) { var shot = this.balls[this.balls.length - 1]; if (shot.from === e) shot.due = e.dmg; }
        if (e.twin) { e.twinT = 0.12; e.twinAt = t3; }
      }
    }
  }
  // nye figurer (Imps, halve Gargoyles) kommer inn, og døde Imps ryddes bort så listen ikke vokser
  if (this.born.length) { this.born.forEach(function (o) { ents.push(o); }); this.born = []; }
  for (var dd0 = ents.length - 1; dd0 >= 0; dd0--) if (ents[dd0].by && !ents[dd0].alive && ents[dd0].deadT > 1) ents.splice(dd0, 1);
  // skyv fra hverandre
  var live = ents.filter(function (e) { return e.alive; });
  var ground = live.filter(function (e) { return !e.flying && !e.leap; }), air = live.filter(function (e) { return e.flying && !e.spirit && !e.leap; });
  [ground, air].forEach(function (live) {
  for (var p = 0; p < live.length; p++) for (var q2 = p + 1; q2 < live.length; q2++) {
    var A = live[p], B = live[q2];
    var ddx = B.x - A.x, ddz = B.z - A.z, dd3 = ddx * ddx + ddz * ddz, min = A.radius + B.radius;
    if (dd3 < min * min && dd3 > 1e-8) {
      var d3 = Math.sqrt(dd3), push = (min - d3) / 2, nx = ddx / d3, nz = ddz / d3;
      // Ingen dytting: en figur som står stille (angriper, venter eller er tårn) kan ikke flyttes.
      // Bare den som går, må vike, og den glir sidelengs rundt den som står.
      var wa = A.moving ? 1 : 0, wb = B.moving ? 1 : 0; if (wa + wb === 0) continue;
      var tot = push * 2 / (wa + wb);
      var side = (A.id < B.id) ? 1 : -1;               // fast retning, så simuleringen er lik på alle maskiner
      var tx = -nz * side * 0.5, tz = nx * side * 0.5;  // sidelengs glid
      if (A.side === B.side && (A.ghostT > 0 || B.ghostT > 0)) continue;   // innesperret: får gå gjennom sine egne
      if (wa && !wb) { A.x -= (nx + tx) * tot; A.z -= (nz + tz) * tot; }
      else if (wb && !wa) { B.x += (nx - tx) * tot; B.z += (nz - tz) * tot; }
      else { A.x -= nx * tot * wa; A.z -= nz * tot * wa; B.x += nx * tot * wb; B.z += nz * tot * wb; }
    }
  }
  });
  if (this.rects.length) this.keepOff(ground);
  live.forEach(function (e) { e.x = Math.max(0.2, Math.min(ARENA.width - 0.2, e.x)); e.z = Math.max(-2, Math.min(ARENA.depth + 2, e.z)); });

  var alive0 = live.some(function (e) { return e.side === 0 && !e.spirit; }), alive1 = live.some(function (e) { return e.side === 1 && !e.spirit; });
  if (!alive0 || !alive1 || this.t >= this.maxT) this.active = false;
};

// Veifinning for en figur som står fast. Banen deles i ruter på en halv meter, og søket går utover fra figuren
// til første rute der den kan slå noe. Figurer som står stille (eller selv står fast) er hindringer.
// Finnes ingen vei, får den gå gjennom sine egne til en ledig plass. Bare heltallskostnader og fast rekkefølge, så svaret er likt på alle maskiner.
var WAY = 0.5, WAY_DIR = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
// Ingen på bakken kan stå i muren eller elva: de skyves ut til nærmeste kant, og glir rundt hjørnene.
Battle.prototype.keepOff = function (ground) {
  for (var i = 0; i < ground.length; i++) for (var k = 0; k < this.rects.length; k++) {
    var e = ground[i], q = this.rects[k], r = e.radius;
    if (e.x <= q.x0 - r || e.x >= q.x1 + r || e.z <= q.z0 - r || e.z >= q.z1 + r) continue;
    var cx = Math.max(q.x0, Math.min(q.x1, e.x)), cz = Math.max(q.z0, Math.min(q.z1, e.z)), dx = e.x - cx, dz = e.z - cz, d = Math.sqrt(dx * dx + dz * dz);
    if (d > 1e-6) { if (d < r) { e.x = cx + dx / d * r; e.z = cz + dz / d * r; } continue; }
    var L = e.x - q.x0, R = q.x1 - e.x, U = e.z - q.z0, B = q.z1 - e.z, m = Math.min(L, R, U, B);   // midt oppi: ut korteste vei
    if (m === U) e.z = q.z0 - r; else if (m === B) e.z = q.z1 + r; else if (m === L) e.x = q.x0 - r; else e.x = q.x1 + r;
  }
};
// Veien rundt hindringene: hjørnene er knutepunkter, og avstanden mellom alle regnes ut én gang per figurstørrelse.
// Gir punktet figuren skal gå mot nå, eller null når det er fritt fram. To som går mot hverandre, velger samme vei og møtes.
Battle.prototype.detour = function (e, tx, tz, reach) {
  var R = this.rects, r = e.radius, i, j, k, dx = tx - e.x, dz = tz - e.z, d = Math.sqrt(dx * dx + dz * dz), f = d > reach ? (d - reach) / d : 0;
  var near = Math.max(0.01, Math.min(r - 0.02, gapTo(R, tx, tz) - 0.02)), self = Math.max(0.01, Math.min(r - 0.02, gapTo(R, e.x, e.z) - 0.01));
  if (!crosses(R, e.x, e.z, e.x + dx * f, e.z + dz * f, Math.min(near, self))) return null;
  var key = r.toFixed(3), N = this.nets[key];
  if (!N) {
    var P = []; R.forEach(function (q) { [[q.x0, -1], [q.x1, 1]].forEach(function (a) { [[q.z0, -1], [q.z1, 1]].forEach(function (b) { var x = a[0] + a[1] * (r + 0.08), z = b[0] + b[1] * (r + 0.08); if (x > 0.2 && x < ARENA.width - 0.2) P.push({ x: x, z: z }); }); }); });
    var D = P.map(function (a, m) { return P.map(function (b, n) { return m === n ? 0 : crosses(R, a.x, a.z, b.x, b.z, r - 0.02) ? 1e9 : Math.sqrt(d2(a, b)); }); }), H = P.map(function (a, m) { return P.map(function (b, n) { return n; }); });
    for (k = 0; k < P.length; k++) for (i = 0; i < P.length; i++) for (j = 0; j < P.length; j++) if (D[i][k] + D[k][j] < D[i][j] - 1e-9) { D[i][j] = D[i][k] + D[k][j]; H[i][j] = H[i][k]; }
    N = this.nets[key] = { P: P, D: D, H: H };
  }
  var ends = [], best = 1e9, go = null;
  for (j = 0; j < N.P.length; j++) {
    var q = N.P[j], ex = tx - q.x, ez = tz - q.z, l = Math.sqrt(ex * ex + ez * ez), g = l > reach ? (l - reach) / l : 0;
    ends.push(crosses(R, q.x, q.z, q.x + ex * g, q.z + ez * g, near) ? 1e9 : l);
  }
  for (i = 0; i < N.P.length; i++) {
    var p = N.P[i], a = Math.sqrt(d2(e, p)); if (a > 1e8 || crosses(R, e.x, e.z, p.x, p.z, self)) continue;
    for (j = 0; j < N.P.length; j++) {
      var c = a + N.D[i][j] + ends[j] + 0.02 * (p.x + N.P[j].x);   // like lange veier: velg den til venstre, så begge lag velger likt
      if (c < best) { best = c; go = a < 0.06 && i !== j ? N.P[N.H[i][j]] : p; }
    }
  }
  return best < 1e8 ? go : null;
};
// MOVE: look = så nær fienden (ruter) den begynner å lete etter ledig plass, far = hvor lang omvei den tar, more = hvor mye lenger for hver gang den har ventet
var MOVE = { on: true, claim: true, look: 5, every: 0.3, far: 6, more: 1.5, thru: true, squeeze: 3, ghost: 1.5 };
Battle.prototype.onTop = function (e) {
  for (var i = 0; i < this.entities.length; i++) { var o = this.entities[i], m = (o.radius + e.radius) * 0.8; if (o !== e && o.alive && !o.flying && !o.leap && o.side === e.side && d2(o, e) < m * m) return true; }
  return false;
};
// Er plassen den er på vei til tatt av en annen, eller har fienden gått fra den?
Battle.prototype.spotLost = function (e) {
  var p = e.path[e.path.length - 1], g = e.goal; if (!g || !g.alive) return true;
  var r = e.range + g.radius + e.radius * 0.5 + 0.6, x = g.x - p.x, z = g.z - p.z; if (x * x + z * z > r * r) return true;
  for (var i = 0; i < this.entities.length; i++) {
    var o = this.entities[i]; if (o === e || !o.alive || o.flying || o.moving || o.leap) continue;
    var m = (o.radius + e.radius) * 0.8; x = o.x - p.x; z = o.z - p.z; if (x * x + z * z < m * m) return true;
  }
  return false;
};
// Står en av våre stille i veien de neste rutene?
Battle.prototype.blocked = function (e, ux, uz, len) {
  len = Math.min(len, 2.5);
  for (var i = 0; i < this.entities.length; i++) {
    var o = this.entities[i]; if (o === e || !o.alive || o.side !== e.side || o.flying || o.moving || o.leap) continue;
    var ox = o.x - e.x, oz = o.z - e.z, along = ox * ux + oz * uz, r = o.radius + e.radius; if (along <= 0 || along > len + r) continue;
    if (Math.abs(ox * uz - oz * ux) < r * 0.8) return true;
  }
  return false;
};
Battle.prototype.findWay = function (e, far) {   // far = lengste omvei i ruter (uten: så langt som trengs)
  var nx = Math.floor(ARENA.width / WAY), nz = Math.floor((ARENA.depth + 4) / WAY), N = nx * nz, ents = this.entities, i, j;
  var fort = this.castles[1 - e.side], goals = [], block = new Uint8Array(N);   // 1 = sperret, 2 = en av våre står der
  for (i = 0; i < ents.length; i++) {
    var o = ents[i]; if (!o.alive || o === e) continue;
    if (o.side !== e.side && !(o.stealthT > 0) && canHit(e, o) && !tooClose(e, o) && (!(e.tauntT > 0) || e.tauntBy === o || tooClose(e, e.tauntBy))) goals.push(o);
    if (o.flying !== e.flying || o.leap || (o.moving && !(o.stuckN > 0))) continue;
    var min = Math.min(o.radius + e.radius - 0.03, Math.sqrt(d2(o, e)) - 0.01), m2 = min * min, v = o.side === e.side ? 2 : 1;
    var x0 = Math.max(0, Math.floor((o.x - min) / WAY)), x1 = Math.min(nx - 1, Math.floor((o.x + min) / WAY));
    var z0 = Math.max(0, Math.floor((o.z + 2 - min) / WAY)), z1 = Math.min(nz - 1, Math.floor((o.z + 2 + min) / WAY));
    for (var cz = z0; cz <= z1; cz++) for (var cx = x0; cx <= x1; cx++) {
      var ax = (cx + 0.5) * WAY - o.x, az = (cz + 0.5) * WAY - 2 - o.z;
      if (ax * ax + az * az < m2 && block[cz * nx + cx] !== 1) block[cz * nx + cx] = v;
    }
  }
  if (!e.flying) for (i = 0; i < this.rects.length; i++) {   // muren og elva
    var bq = this.rects[i], er = e.radius - 0.03;
    for (cz = Math.max(0, Math.floor((bq.z0 - er + 2) / WAY)); cz <= Math.min(nz - 1, Math.floor((bq.z1 + er + 2) / WAY)); cz++) for (cx = Math.max(0, Math.floor((bq.x0 - er) / WAY)); cx <= Math.min(nx - 1, Math.floor((bq.x1 + er) / WAY)); cx++) {
      var qx = (cx + 0.5) * WAY, qz = (cz + 0.5) * WAY - 2; if (qx > bq.x0 - er && qx < bq.x1 + er && qz > bq.z0 - er && qz < bq.z1 + er) block[cz * nx + cx] = 1;
    }
  }
  if (e.def.huntsFlying && goals.some(function (o) { return o.flying; })) goals = goals.filter(function (o) { return o.flying; });
  if (e.target === fort) goals.push(fort);
  if (!goals.length) return;
  var s = Math.max(0, Math.min(nz - 1, Math.floor((e.z + 2) / WAY))) * nx + Math.max(0, Math.min(nx - 1, Math.floor(e.x / WAY)));
  // Nærkamp: merk rutene der hvert mål kan nås på forhånd, så ikke alle mål må sjekkes i hver rute (samme svar, mye raskere i store kamper)
  var spots = null;
  if (e.range < 3) {
    spots = new Int16Array(N).fill(-1);
    for (j = goals.length - 1; j >= 0; j--) {
      var go = goals[j], rr = e.range + go.radius + e.radius * 0.5 - 0.03, hw = go.castle ? ARENA.castleHalf : 0;
      for (var gz = Math.max(0, Math.floor((go.z + 2 - rr) / WAY)); gz <= Math.min(nz - 1, Math.floor((go.z + 2 + rr) / WAY)); gz++) for (var gx = Math.max(0, Math.floor((go.x - hw - rr) / WAY)); gx <= Math.min(nx - 1, Math.floor((go.x + hw + rr) / WAY)); gx++) {
        var ux = (gx + 0.5) * WAY, uz = go.z - ((gz + 0.5) * WAY - 2); ux = Math.max(go.x - hw, Math.min(go.x + hw, ux)) - ux; if (ux * ux + uz * uz <= rr * rr) spots[gz * nx + gx] = j;
      }
    }
  }
  // Plasser som andre av våre alt er på vei til, er opptatt
  var taken = null;
  if (MOVE.claim && spots) for (i = 0; i < ents.length; i++) {
    var ot = ents[i]; if (ot === e || !ot.alive || ot.side !== e.side || !ot.path || ot.flying !== e.flying || !isMelee(ot)) continue;
    var pe = ot.path[ot.path.length - 1], cr = (ot.radius + e.radius) * 0.9; taken = taken || new Uint8Array(N);
    for (gz = Math.max(0, Math.floor((pe.z + 2 - cr) / WAY)); gz <= Math.min(nz - 1, Math.floor((pe.z + 2 + cr) / WAY)); gz++) for (gx = Math.max(0, Math.floor((pe.x - cr) / WAY)); gx <= Math.min(nx - 1, Math.floor((pe.x + cr) / WAY)); gx++) {
      ux = (gx + 0.5) * WAY - pe.x; uz = (gz + 0.5) * WAY - 2 - pe.z; if (ux * ux + uz * uz < cr * cr) taken[gz * nx + gx] = 1;
    }
  }
  var maxC = far ? far / WAY * 10 : 1e9;
  for (var pass = far && MOVE.thru ? 1 : 0; pass < 2; pass++) {
    var cost = new Int32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), q = [[s]], found = null, end = -1;
    cost[s] = 0;
    for (var c = 0; c < q.length && end < 0 && c <= maxC; c++) {
      var b = q[c]; if (!b) continue;
      for (i = 0; i < b.length && end < 0; i++) {
        var k = b[i]; if (cost[k] !== c) continue;
        var kx = k % nx, kz = (k - kx) / nx, wx = (kx + 0.5) * WAY, wz = (kz + 0.5) * WAY - 2;
        if (spots) { if (k !== s && !block[k] && spots[k] >= 0 && !(taken && taken[k])) { found = goals[spots[k]]; end = k; } }
        else if (k !== s && !block[k]) for (j = 0; j < goals.length; j++) {
          var g = goals[j], hx = (g.castle ? Math.max(g.x - ARENA.castleHalf, Math.min(g.x + ARENA.castleHalf, wx)) : g.x) - wx, hz = g.z - wz, re = e.range + g.radius + e.radius * 0.5 - 0.03;
          if (hx * hx + hz * hz <= re * re && (g.castle || !e.def.minRange || hx * hx + hz * hz > e.def.minRange * e.def.minRange)) { found = g; end = k; break; }
        }
        if (end >= 0) break;
        for (j = 0; j < 8; j++) {
          var D = WAY_DIR[j], tx = kx + D[0], tz = kz + D[1]; if (tx < 0 || tz < 0 || tx >= nx || tz >= nz) continue;
          var n = tz * nx + tx, bl = block[n]; if (bl === 1 || (bl === 2 && !pass)) continue;
          var nc = c + D[2] + (bl ? far ? MOVE.squeeze : 20 : 0);
          if (nc < cost[n]) { cost[n] = nc; from[n] = k; (q[nc] || (q[nc] = [])).push(n); }
        }
      }
    }
    if (end < 0) continue;
    var way = [];
    for (k = end; k !== s && k >= 0; k = from[k]) { kx = k % nx; way.unshift({ x: (kx + 0.5) * WAY, z: ((k - kx) / nx + 0.5) * WAY - 2 }); }
    // rett ut svinger: hopp over punkter som kan nås i rett linje
    var out = [], cur = e, a = 0;
    while (a < way.length) {
      var far = a;
      if (!pass) for (j = a + 1; j < way.length; j++) {
        var lx = way[j].x - cur.x, lz = way[j].z - cur.z, st = Math.ceil(Math.sqrt(lx * lx + lz * lz) / (WAY * 0.5)), ok = true;
        for (i = 1; i < st && ok; i++) if (block[Math.min(nz - 1, Math.max(0, Math.floor((cur.z + lz * i / st + 2) / WAY))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((cur.x + lx * i / st) / WAY)))]) ok = false;
        if (!ok) break; far = j;
      }
      out.push(way[far]); cur = way[far]; a = far + 1;
    }
    e.path = out; e.goal = found; e.target = found;
    for (k = end, i = 0; k !== s && k >= 0; k = from[k]) if (block[k] === 2) i = 1;
    if (pass && i) e.ghostT = far ? MOVE.ghost : 1.2;
    return;
  }
};

// Execution (Slayer): løp rett mot fienden med lavest andel HP innen rekkevidde (den nærmeste hvis flere har like mye). Den løper ikke gjennom ruiner eller elva.
Battle.prototype.startCharge = function (e) {
  var best = null, bh = 9, bd = 0, r = e.tech.charge;
  for (var i = 0; i < this.entities.length; i++) {
    var o = this.entities[i], h = o.hp / o.maxHp, d = d2(o, e);
    if (!o.alive || o.side === e.side || o.stealthT > 0 || !canHit(e, o) || d > r * r || h > bh || h === bh && d >= bd) continue;
    if (crosses(this.rects, e.x, e.z, o.x, o.z, e.radius * 0.5)) continue;
    best = o; bh = h; bd = d;
  }
  if (!best) return false;
  e.chargeAt = this.t + e.tech.chargeCd;
  e.leap = { x0: e.x, z0: e.z, t: 0, dur: Math.max(0.2, (Math.sqrt(bd) - best.radius - e.radius) / e.tech.chargeSpeed), to: best }; e.target = best; e.path = null; e.moving = true;
  return true;
};
// Pounce (Wolves) og Dive (Eagles): hopper på en fiende som er et stykke unna. Ulvene hopper over dem som står foran, ørnene velger flygende først.
Battle.prototype.startJump = function (e) {
  var T = e.tech, best = null, bs = 1e9, r = T.pounce || T.dive;
  for (var i = 0; i < this.entities.length; i++) {
    var o = this.entities[i], d = Math.sqrt(d2(o, e)); if (!o.alive || o.side === e.side || o.stealthT > 0 || !canHit(e, o) || d > r || d < e.radius + o.radius + 1.2) continue;
    if (T.dive && !o.flying) d += 100;
    if (d < bs) { bs = d; best = o; }
  }
  if (!best || !T.dive && crosses(this.rects, e.x, e.z, best.x, best.z, e.radius * 0.5)) { e.jumpAt = this.t + 0.4; return false; }
  var len = Math.sqrt(d2(best, e)); e.jumpAt = this.t + (T.pounceCd || T.diveCd);
  e.leap = { x0: e.x, z0: e.z, t: 0, dur: Math.max(0.25, (len - best.radius - e.radius) / T.chargeSpeed), to: best, jump: T.pounce ? 1 : 2 }; e.target = best; e.path = null; e.moving = true;
  if (T.dive) this.events.push({ k: 'dive', from: e });
  return true;
};
Battle.prototype.stepCharge = function (e, dt) {
  var L = e.leap, o = L.to, dx = o.x - L.x0, dz = o.z - L.z0, d = Math.sqrt(dx * dx + dz * dz) || 0.001;
  var go = Math.max(0, d - o.radius - e.radius - 0.1) / d, p;
  L.t += dt; p = Math.min(1, L.t / L.dur);
  e.x = L.x0 + dx * go * p; e.z = L.z0 + dz * go * p; e.face = Math.atan2(dx, dz);
  if (p < 1) return;
  e.leap = null; e.retarget = 0.4; e.atk = 0.25; e.cdT = e.cd;
  if (L.jump === 2) { e.rushN = 3; e.cdT = 0; e.atk = 0; return; }
  if (L.jump) { e.hits++; this.events.push({ k: 'shot', from: e, to: o, x: o.x, z: o.z }); this.damage(e, o, e.dmg * e.tech.pounceDmg); return; }
  // slaget rundt seg: et vanlig hugg mot alle fiender på bakken med midten innenfor radiusen, også når målet døde på veien
  var r = e.tech.whirl, hits = this.entities.filter(function (q) { return q.alive && q.side !== e.side && canHit(e, q) && d2(q, e) <= r * r; });
  this.events.push({ k: 'whirl', from: e, x: e.x, z: e.z, r: r, hits: hits });
  for (var i = 0; i < hits.length; i++) this.damage(e, hits[i], e.dmg);
};

// Etter kampen: hver overlevende fiende-figur skader Commander. Den som taper mister i tillegg runde-nummeret.
Battle.prototype.result = function (round) {
  var surv = [0, 0], dmg = [0, 0];
  this.entities.forEach(function (e) {
    if (!e.alive || e.spirit) return;
    surv[e.side]++;
    var per = figureValue(e);
    if (per) dmg[1 - e.side] += Math.max(1, Math.ceil(per / 40));
  });
  var winner = surv[0] && !surv[1] ? 0 : surv[1] && !surv[0] ? 1 : -1;
  if (winner >= 0) dmg[1 - winner] += round + 1;
  return { surv: surv, dmg: dmg, winner: winner };
};
// Overlevende Antler Stags vokser
// Heltens gull deles ut etter kampen
Battle.prototype.pay = function () {
  var self = this;
  this.armies.forEach(function (A, ai) {
    var h = heroOf(A); if (!h || h.type !== 'warmonger') return;
    var g = Math.floor(self.gold[ai] + (heroParams(h, self.round || 0).tax || 0)); self.gold[ai] = 0; A.supply += g; A.gold += g; h.earned = g;
    h.rn = Math.min(DATA.heroes.warmonger.renown.cap * 10, (h.rn || 0) + Math.round(g * DATA.heroes.warmonger.renown.gold));
  });
};
// HP etter kampen, med siste sjanse (Aron 26.12): et lag som kommer til 1 HP eller mindre, blir stående på 1 HP én runde til. Taper det den også, er det ute.
// Tapt = laget mistet mer HP enn det tok. Gir tilbake lagene som nettopp fikk siste sjanse.
function settleHp(armies, res) {
  var fresh = [];
  [0, 1].forEach(function (s) {
    var A = armies.filter(function (a) { return a.side === s; }), hp = A[0].hp, last = !!A[0].last, lost = res.dmg[s] > res.dmg[1 - s];
    if (last) hp = lost ? 0 : 1;
    else if ((hp -= res.dmg[s]) <= 1) { hp = 1; last = true; fresh.push(s); }
    A.forEach(function (a) { a.hp = hp; a.last = last; });
  });
  return fresh;
}
Battle.prototype.grow = function () {
  this.pay();
  var alive = {};
  this.entities.forEach(function (e) { if (e.alive) alive[e.owner + ':' + e.pid] = true; });
  this.armies.forEach(function (A, ai) {
    A.placed.forEach(function (p) { var d = DATA.units[p.type]; if (d.grow && alive[ai + ':' + p.id]) p.growth = Math.min((p.growth || 0) + 1, d.maxGrow || 5); });
  });
};

// ---------- AI ----------
// Kolonner fra midten og utover (eller fra en flanke og innover)
function aiCols(flank) {
  var n = ARENA.cols, out = [], m = Math.floor(n / 2) - 1;
  if (flank === 'L') for (var i = 1; i < n; i++) out.push(i);
  else if (flank === 'R') for (var j = n - 4; j >= 0; j--) out.push(j);
  else for (var k = 0; k < n; k++) out.push(m + (k % 2 ? -1 : 1) * Math.ceil(k / 2));
  return out;
}
// AI-en (Aron 26.12: gjort bedre) lager hele planer for runden: hva den låser opp, kjøper, oppgraderer og hvor alt skal stå.
// Hver plan prøves i raske kamper mot det den har SETT av motstanderens hær (squads fra tidligere runder, ikke det som er kjøpt nå),
// pluss en gjetning på hva motstanderen kjøper for gullet alle får denne runden. Så endrer den litt på den beste planen om og om igjen og beholder det som blir bedre.
function cloneArmy(a) {
  var c = Object.create(Army.prototype);
  for (var k in a) if (Object.prototype.hasOwnProperty.call(a, k)) c[k] = a[k];
  c.unlocked = a.unlocked.slice(); c.techs = (a.techs || []).slice(); c.free = (a.free || []).slice(); c.cards = (a.cards || []).slice();
  c.bought = Object.assign({}, a.bought); c.held = Object.assign({}, a.held);
  c.placed = a.placed.map(function (p) { return { rot: p.rot, hero: p.hero, tal: p.tal && p.tal.slice(), rn: p.rn, moved: p.moved, id: p.id, type: p.type, gx: p.gx, gz: p.gz, level: p.level, round: p.round, growth: p.growth || 0, xp: p.xp || 0, paid: p.paid || 0 }; });
  return c;
}
function seenArmy(a, round) { var c = cloneArmy(a); c.placed = c.placed.filter(function (p) { return p.round < round; }); c.walls = false; return c; }
// Prøvekamp: poeng = verdien av egne overlevende minus fiendens overlevende, pluss bonus for seier
// Prøvekampen er delt i biter (yield), så spillet kan regne litt i hvert bilde i stedet for å fryse til AI-en er ferdig.
function* aiScore(me, allies, opps, round) {
  var arm = [me].concat(allies, opps), b = new Battle(arm); b.start(round);
  var guard = 0, pause = aiScore.work + 1e4; while (b.active && guard++ < 2000) { if (aiScore.work > pause) { pause = aiScore.work + 1e4; yield; } b.step(0.1); var alv = 0; for (var q = 0; q < b.entities.length; q++) if (b.entities[q].alive) alv++; aiScore.work += alv * alv + 60; }
  var sc = 0, alive = [0, 0];
  b.entities.forEach(function (e) {
    if (!e.alive || e.spirit) return;
    var v = figureValue(e) * (0.4 + 0.6 * e.hp / e.maxHp);
    if (e.side === me.side) { sc += v; alive[0]++; } else { sc -= v * 1.2; alive[1]++; }
  });
  if (!alive[1]) sc += 200; if (!alive[0]) sc -= 200;
  return sc;
}
// Teller hvor mye regning prøvekampene har brukt. Et fast tak gjør at AI-en ikke fryser spillet i store kamper (lik på alle maskiner, i motsetning til en klokke).
aiScore.work = 0; ARENA.aiLimit = 1.2e7;
ARENA.aiKeep = 0.3;   // hvor mye gull brukt på varige ting (squads, levels og oppgraderinger) teller i poengene
// Hvor en ny squad skal stå: tanks og nærkamp foran, skyttere bak, fra midten og utover
function aiPlace(me, type, round, flank) {
  var U = DATA.units[type];
  var rows = U.role === 'Tank' ? [0, 1, 2, 3, 4, 5, 6] : U.range >= 2 ? [5, 6, 4, 7, 3, 8, 2, 9, 1, 0] : [1, 2, 0, 3, 4, 5, 6];
  var cols = aiCols(flank);
  for (var r = 0; r < rows.length; r++) for (var c = 0; c < cols.length; c++) if (me.canPlace(type, cols[c], rows[r])) return !!me.buy(type, cols[c], rows[r], round);
  return false;
}
// Setter ut squads som er gratis fra starten
function aiPlaceFree(me, round) { me.free.slice().forEach(function (type) { aiPlace(me, type, round); }); }
// AI-ens kortvalg: et anslag på hva hvert kort er verdt i gull. Combat-kort er verdt mer jo mer av hæren de gjelder.
function aiCard(me, round, rng) {
  if (!me.cardOffer) return;
  var left = Math.max(4, 14 - round), best = null, bs = -1;
  me.cardOffer.forEach(function (id) {
    var c = cardOf(id), v = c.gold || 0;
    if (c.income) v = c.income * left * 0.6;
    if (id === 'recruiter') v = 125;
    if (c.price) v = me.unlocked.some(function (u) { return squadCost(u) === c.price.from; }) ? 40 * left : 60;
    if (c.tech) v = 60 * Math.min(left, 5);
    if (c.need) v = me.placed.reduce(function (a, p) { return a + (c.need(DATA.units[p.type], p.type, me) ? squadCost(p.type) * p.level : 0); }, 0) * 0.35;
    v *= 0.85 + rng() * 0.3; if (v > bs) { bs = v; best = id; }
  });
  me.giveCard(best, round);
}
// Bruker resten av gullet på squads av en bestemt type (eller den dyreste den har råd til)
function aiFill(a, round, type) {
  for (var g = 0; g < 40; g++) {
    var aff = a.unlocked.filter(function (id) { return DATA.units[id].speed > 0 && a.priceOf(id) <= a.supply; }); if (!aff.length) break;
    aff.sort(function (x, y) { return (y === type) - (x === type) || squadCost(y) - squadCost(x); });
    if (!aff.some(function (id) { return aiPlace(a, id, round, ['', 'L', 'R'][g % 3]); })) break;
  }
  return a;
}
// Gjetning på motstanderens hær i kampen som kommer: det AI-en har sett, pluss kjøp for denne rundens gull av units den har sett.
// Gullet er det alle får (ikke hva motstanderen faktisk har spart).
function aiGuess(o, round, rng) {
  var a = seenArmy(o, round); a.free = []; a.deal = null; a.held = {};
  a.nextId = 1 + a.placed.reduce(function (m, p) { return Math.max(m, p.id); }, 0);   // online sendes ikke nextId, så den regnes ut her. Ellers får maskinene ulike AI-hærer
  if (!round) {   // første runde: en tilfeldig startpakke
    var pack = startPacks(Math.floor(rng() * 1e6))[Math.floor(rng() * 2)]; a.techs = []; a.unlocked = []; a.supply = ARENA.startSupply; a.giveStart(pack); aiPlaceFree(a, round);
    return aiFill(a, round, pack[Math.floor(rng() * 2)]);
  }
  var types = a.placed.filter(function (p) { return !p.hero; }).map(function (p) { return p.type; }); a.unlocked = types.filter(function (t, i) { return types.indexOf(t) === i; });
  a.supply = ARENA.income(round - 1);
  a.placed.forEach(function (p) { p.xp += 0.01; if (rankReady(p)) a.upgrade(p.id, 0); });   // XP avrundes når den sendes online, så litt slingringsmonn gir samme svar på alle maskiner
  for (var g = 0; g < 40 && types.length; g++) { var t = types[Math.floor(rng() * types.length)]; if (a.priceOf(t) > a.supply || !aiPlace(a, t, round, ['', 'L', 'R'][Math.floor(rng() * 3)])) break; }
  return aiFill(a, round);
}
// En plan er en liste med steg. Steg som ikke går (for lite gull, opptatt rute), hoppes over. Det som er igjen av gull, brukes på plan.fill.
function aiDo(a, plan, round) {
  plan.steps.forEach(function (s) {
    if (s.k === 'unlock') a.unlock(s.id);
    else if (s.k === 'tech') { if (a.placed.some(function (p) { return p.type === s.id; }) || plan.steps.some(function (q) { return q.k === 'buy' && q.id === s.id; })) a.buyTech(s.id, s.t); }
    else if (s.k === 'up') a.upgrade(s.pid);
    else if (s.k === 'train') { var p = a.placed.find(function (q) { return q.id === s.pid; }); if (p && !rankReady(p) && a.supply >= itemOf('training').price + squadUpCost(p.type, p.level) && a.buyItem('training', round)) { a.train(s.pid); a.upgrade(s.pid); } }
    else if (s.k === 'hero') { var h = heroOf(a); if (h) a.move(h.id, s.gx, s.gz, round); }
    else if (s.k === 'walls') a.buyItem('walls', round);
    else if (s.gx !== undefined && a.canPlace(s.id, s.gx, s.gz, s.rot)) a.buy(s.id, s.gx, s.gz, round, s.rot);
    else aiPlace(a, s.id, round, s.flank);
  });
  aiPlaceFree(a, round);
  return aiFill(a, round, plan.fill);
}
// Hele turen på en gang (startskjermen og testverktøy). Spillet bruker aiThink og regner videre i hvert bilde.
function arenaAI(me, opps, round, rng, allies, limit) { var g = aiThink(me, opps, round, rng, allies, limit); while (!g.next().done); }
function* aiThink(me, opps, round, rng, allies, limit) {
  limit = limit || ARENA.aiLimit;
  aiCard(me, round, rng);
  opps = [].concat(opps); allies = allies || []; aiScore.work = 0;
  var pickOf = function (L) { return L[Math.floor(rng() * L.length)]; };
  var foes = [0, 1].map(function () { return opps.map(function (o) { return aiGuess(o, round, rng); }); });
  var mates = allies.map(function (o) { return seenArmy(o, round + 1); });
  var pool = allUnits().filter(function (id) { return me.unlocked.indexOf(id) < 0 && DATA.units[id].speed > 0; }), canNew = me.canUnlock(pool[0]);
  var val0 = me.value();
  // Poeng for en plan. Ting som varer resten av matchen (oppgraderinger, levels, squads) er verdt mer enn det prøvekampen viser.
  function* test(plan) {
    var c = aiDo(cloneArmy(me), plan, round), left = 1, sc = 0;
    for (var i = 0; i < foes.length; i++) sc += yield* aiScore(cloneArmy(c), mates.map(cloneArmy), foes[i], round);
    return sc / foes.length + left * (ARENA.aiKeep * (c.value() - val0 + (c.techGold || 0) - (me.techGold || 0)));
  }
  var hero = heroOf(me);
  // Talent til helten: prøv alle tre med den samme enkle planen, og velg det som gir best kamp
  if (me.talentOffer && hero) {
    var tb = null, ts = -Infinity, L3 = me.talentOffer.slice();
    for (var ti = 0; ti < L3.length; ti++) { hero.tal.push(L3[ti]); var tv = (yield* test({ steps: [], fill: me.unlocked[0] })) + rng() * 40; hero.tal.pop(); if (tv > ts) { ts = tv; tb = L3[ti]; } }
    me.giveTalent(tb);
  }
  // Faste steg først: levels er halv pris for like mye styrke
  var ups = me.placed.filter(rankReady).sort(function (a, b) { return squadUpCost(b.type, b.level) - squadUpCost(a.type, a.level); }).map(function (p) { return { k: 'up', pid: p.id }; });
  var techs = []; me.unlocked.forEach(function (id) { techsOf(id).forEach(function (t) { if (!me.hasTech(id, t.id)) techs.push({ k: 'tech', id: id, t: t.id }); }); });
  var starts = me.unlocked.map(function (id) { return { steps: ups.slice(), fill: id }; });
  if (canNew) pool.forEach(function (id) { starts.push({ steps: ups.concat({ k: 'unlock', id: id }), fill: id }); });
  techs.forEach(function (t) { if (me.placed.some(function (p) { return p.type === t.id; })) starts.push({ steps: ups.concat(t), fill: t.id }); });
  for (var i = starts.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t0 = starts[i]; starts[i] = starts[j]; starts[j] = t0; }
  var best = null, bs = -Infinity, evals = 0, sc;
  for (var n = 0; n < starts.length && (!best || aiScore.work < limit * 0.5); n++) { sc = yield* test(starts[n]); evals++; if (sc > bs) { bs = sc; best = starts[n]; } }
  // Kjøpene i planen som egne steg med faste plasser, så de kan byttes ut og flyttes en og en
  function open(plan) {
    var c = aiDo(cloneArmy(me), plan, round);
    return { fill: plan.fill, steps: plan.steps.filter(function (s) { return s.k !== 'buy'; }).concat(c.placed.filter(function (p) { return p.round === round && !p.hero && !me.placed.some(function (q) { return q.id === p.id; }); }).map(function (p) { return { k: 'buy', id: p.type, gx: p.gx, gz: p.gz, rot: p.rot }; })) };
  }
  function change(plan) {
    var p = { fill: plan.fill, steps: plan.steps.slice() }, S = p.steps, x = rng();
    var buys = S.filter(function (s) { return s.k === 'buy'; }), un = S.filter(function (s) { return s.k === 'unlock'; }).map(function (s) { return s.id; }), types = me.unlocked.concat(un);
    var one = buys.length ? S.indexOf(pickOf(buys)) : -1;
    if (x < 0.4 && one >= 0) {   // flytt en squad
      var b = S[one], R = DATA.units[b.id].range >= 2;
      S[one] = { k: 'buy', id: b.id, gx: Math.floor(rng() * ARENA.cols), gz: Math.floor(rng() * ARENA.rows * (R ? 1 : 0.7)), rot: rng() < 0.15 ? !b.rot : b.rot };
      if (rng() < 0.3) buys.forEach(function (q) { var i = S.indexOf(q); if (i >= 0 && i !== one && rng() < 0.5) S[i] = { k: 'buy', id: q.id, gx: Math.max(0, Math.min(ARENA.cols - 1, S[one].gx + Math.floor(rng() * 9) - 4)), gz: q.gz, rot: q.rot }; });
    } else if (x < 0.75 && one >= 0) {   // bytt en eller flere squads mot en annen type
      p.fill = pickOf(types);
      for (var k = 1 + Math.floor(rng() * 3); k > 0 && buys.length; k--) S.splice(S.indexOf(buys.splice(Math.floor(rng() * buys.length), 1)[0]), 1);
      S.push({ k: 'buy', id: p.fill, flank: pickOf(['', 'L', 'R']) });
    } else {   // oppgradering, trening, murer eller en annen ny unit. Det koster gull, så noen kjøp må ut.
      var o = [], old = me.placed.filter(function (q) { return !q.hero && q.level < ARENA.maxRank && !rankReady(q) && squadCost(q.type) >= 200; });
      if (techs.length) o.push(pickOf(techs)); if (old.length) o.push({ k: 'train', pid: pickOf(old).id });
      if (round > 1) o.push({ k: 'walls' }); if (canNew && pool.length) o.push({ k: 'unlock', id: pickOf(pool) });
      if (hero) { o.push({ k: 'hero' }); o.push({ k: 'hero' }); }
      if (!o.length) return p; var q = pickOf(o);
      if (q.k === 'hero') { S = p.steps = S.filter(function (s) { return s.k !== 'hero'; }); S.unshift({ k: 'hero', gx: Math.floor(rng() * ARENA.cols), gz: Math.floor(rng() * ARENA.rows) }); return p; }
      var has = S.findIndex(function (s) { return s.k === q.k && (s.k !== 'tech' || s.id === q.id && s.t === q.t); });
      if (has >= 0) S.splice(has, 1);
      if (has < 0 || q.k === 'unlock' && rng() < 0.7) S.unshift(q);
      if (q.k === 'unlock') p.fill = q.id;
    }
    return p;
  }
  best = open(best);
  while (aiScore.work < limit && evals < 400) { var next = open(change(best)); sc = yield* test(next); evals++; if (sc > bs) { bs = sc; best = next; } }
  aiDo(me, best, round);
  me.aiEvals = evals;
}
setPlayersPerSide(1);

if (typeof module !== 'undefined') module.exports = {};
