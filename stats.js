// Winrates fra online-kamper: ett kort tekststykke per kamp. Ingen navn, bare hvilke units hver spiller brukte og hvem som vant.
// Format: versjon|id|tid|modus|vinnerlag|spiller;spiller;...   der hver spiller er "unit.slag.poeng,unit.slag.poeng" (tom = AI-spiller).
// Var abilityen kjøpt i noen av slagene, kommer to tall til: unit.slag.poeng.slagMedAbility.poengMedAbility (Aron 24.12)
// Vinnerlag: 0 eller 1, d = uavgjort, x = avbrutt (teller ikke som kamp, men slagene teller). Poeng: 2 per vunnet slag, 1 per uavgjort.
// Spiller nummer i er på lag i % 2, samme plasser som ellers i spillet.
(function () {
  var SINCE = 1798330770000;   // win rates er nullstilt: kamper fra før dette tidspunktet teller ikke lenger (Aron 27.12)
  var MAX = 400, RE = /^1\|[a-z0-9]{1,24}\|\d{12,14}\|(1v1|2v2)\|[01dx]\|[a-z0-9.,;]{1,1000}$/, UNIT = /^[a-z]{2,20}\.\d{1,2}\.\d{1,2}(\.\d{1,2}\.\d{1,2})?$/;
  function parse(s) {   // returnerer null for alt som ikke ser ut som en ekte kamp, for noe av dette kommer fra andre spillere
    if (typeof s !== 'string' || !RE.test(s)) return null;
    var f = s.split('|'), seats = f[5].split(';'); if (seats.length !== (f[3] === '2v2' ? 4 : 2) || +f[2] > Date.now() + 864e5 || +f[2] < SINCE) return null;
    var P = [];
    for (var i = 0; i < seats.length; i++) {
      var L = seats[i] ? seats[i].split(',') : [], seen = {}, out = [];
      if (L.length > 6) return null;
      for (var k = 0; k < L.length; k++) { if (!UNIT.test(L[k])) return null; var q = L[k].split('.'); if (seen[q[0]] || +q[1] < 1 || +q[2] > 2 * q[1] || q[3] && (+q[3] > +q[1] || +q[4] > 2 * q[3])) return null; seen[q[0]] = 1; out.push({ id: q[0], n: +q[1], p: +q[2], tn: +(q[3] || 0), tp: +(q[4] || 0) }); }
      P.push(out);
    }
    return { id: f[1], t: +f[2], mode: f[3], win: f[4], seats: P };
  }
  // seats: for hver plass et objekt { unit: [slag, poeng, slag med ability, poeng med ability] }, eller null for AI
  function pack(id, t, mode, win, seats) {
    return ['1', id, t, mode, win, seats.map(function (o) { return o ? Object.keys(o).map(function (u) { return u + '.' + o[u][0] + '.' + o[u][1] + (o[u][2] ? '.' + o[u][2] + '.' + o[u][3] : ''); }).join(',') : ''; }).join(';')].join('|');
  }
  // Slår sammen lister uten å telle samme kamp to ganger. De nyeste beholdes.
  function merge(a, b) {
    var by = {}, L = []; [a, b].forEach(function (x) { (Array.isArray(x) ? x : []).forEach(function (s) { var r = parse(s); if (r && !by['_' + r.id]) { by['_' + r.id] = 1; L.push({ s: s, t: r.t, id: r.id }); } }); });
    return L.sort(function (p, q) { return q.t - p.t || (p.id < q.id ? -1 : 1); }).slice(0, MAX).map(function (o) { return o.s; });
  }
  // Kort fingeravtrykk av hvilke kamper lista inneholder, så to spillere ser om de har det samme
  function hash(L) { var h = 5381, s = L.map(function (r) { return r.split('|')[1]; }).sort().join(); for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return L.length + '-' + h.toString(36); }
  function table(L, mode, ids) {
    var by = {}, players = 0, matches = 0; ids.forEach(function (id) { by[id] = { id: id, used: 0, m: 0, mw: 0, b: 0, bw: 0, t: 0, tw: 0 }; });
    L.map(parse).forEach(function (r) {
      if (!r || (mode !== 'all' && r.mode !== mode)) return; matches++;
      r.seats.forEach(function (S, i) {
        if (!S.length) return; players++;
        S.forEach(function (u) { var o = by[u.id]; if (!o) return; o.used++; o.b += u.n; o.bw += u.p / 2; o.t += u.tn; o.tw += u.tp / 2; if (r.win !== 'x') { o.m++; o.mw += r.win === 'd' ? 0.5 : +r.win === i % 2 ? 1 : 0; } });
      });
    });
    return { matches: matches, players: players, rows: ids.map(function (id) { var o = by[id]; o.use = players ? o.used / players : 0; o.match = o.m ? o.mw / o.m : null; o.battle = o.b ? o.bw / o.b : null; o.ability = o.t ? o.tw / o.t : null; return o; }) };
  }
  window.ArenaStats = { parse: parse, pack: pack, merge: merge, hash: hash, table: table };
})();
