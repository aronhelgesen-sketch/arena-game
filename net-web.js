// Online-spill på vanlig nettside (uten Claude): spillerne kobles direkte til hverandre med WebRTC via PeerJS.
// Gir samme "rom"-grensesnitt som spillet bruker i Claude: join(navn) -> { presence(), peers(), onPeers(), leave() }.
// Den første som åpner et rom blir "nav" (hub). Alle andre kobler seg til navet, og navet sender alles tilstand videre til alle.
(function () {
  if (typeof Peer === 'undefined') return;
  var HUB = 'mbarena-v1-';                 // prefiks, så rom-navnene ikke kolliderer med andre PeerJS-brukere
  var OPTS = window.ARENA_PEER_OPTS || {};  // tom = PeerJS sin gratis offentlige server

  function join(name) {
    return new Promise(function (resolve, reject) {
      var hubId = HUB + name, me = null, isHub = false, hubConn = null, conns = {}, state = {}, cbs = [], closed = false, myId = null;
      function changed() { cbs.forEach(function (f) { try { f(); } catch (e) {} }); }
      function broadcast() { var msg = { t: 'all', s: state }; Object.keys(conns).forEach(function (k) { try { conns[k].send(msg); } catch (e) {} }); }
      var room = {
        presence: function (obj) {
          if (closed) return;
          state[myId] = Object.assign({}, state[myId] || {}, obj);
          if (isHub) { broadcast(); changed(); }
          else if (hubConn && hubConn.open) { hubConn.send({ t: 'me', p: state[myId] }); changed(); }
        },
        peers: function () { return Object.keys(state).map(function (id) { return { peer: id, sameTab: id === myId, kind: 'user', presence: state[id] }; }); },
        onPeers: function (f) { cbs.push(f); },
        lost: false,                       // mistet navet: rommet er tomt og må åpnes på nytt (brukes av køen)
        leave: function () { closed = true; try { me && me.destroy(); } catch (e) {} return Promise.resolve(); }
      };
      function asHub() {
        isHub = true; myId = hubId; state[myId] = state[myId] || {};
        me.on('connection', function (c) {
          c.on('open', function () { conns[c.peer] = c; c.send({ t: 'all', s: state }); });
          c.on('data', function (m) { if (m && m.t === 'me' && m.p && typeof m.p === 'object') { state[c.peer] = m.p; broadcast(); changed(); } });
          var gone = function () { if (conns[c.peer]) { delete conns[c.peer]; delete state[c.peer]; broadcast(); changed(); } };
          c.on('close', gone); c.on('error', gone);
        });
        // mister navet kontakten med PeerJS-serveren, kan ingen nye finne rommet. Koble til igjen.
        me.on('disconnected', function () { if (!closed) setTimeout(function () { try { if (!closed && !me.destroyed) me.reconnect(); } catch (e) {} }, 1000); });
        resolve(room);
      }
      function asGuest() {
        me = new Peer(OPTS);
        me.on('open', function (id) {
          myId = id; state[myId] = state[myId] || {};
          hubConn = me.connect(hubId, { reliable: true });
          var done = false;
          hubConn.on('open', function () { done = true; hubConn.send({ t: 'me', p: state[myId] }); resolve(room); });
          hubConn.on('data', function (m) { if (m && m.t === 'all' && m.s) { var mine = state[myId]; state = m.s; state[myId] = mine; changed(); } });
          hubConn.on('close', function () { Object.keys(state).forEach(function (k) { if (k !== myId) delete state[k]; }); room.lost = true; changed(); });
          setTimeout(function () { if (!done) reject(new Error('timeout')); }, 15000);
        });
        me.on('error', function (e) { if (!myId || !hubConn || !hubConn.open) reject(e); });
      }
      // prøv å bli nav; er navnet opptatt finnes rommet allerede, og vi kobler oss til det
      me = new Peer(hubId, OPTS);
      me.on('open', function () { asHub(); });
      me.on('error', function (e) {
        if (e && e.type === 'unavailable-id' && !isHub) { try { me.destroy(); } catch (x) {} asGuest(); }
        else if (!isHub && !myId) reject(e);
        else if (isHub && e && e.type === 'unavailable-id') { room.lost = true; changed(); }   // noen andre har tatt over navnet
      });
    });
  }
  window.WebRoomAPI = { join: join };
})();
