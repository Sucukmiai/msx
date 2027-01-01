/* Menü und Senderlisten für Media Station X. Die Seite msx.html fragt dort einmal nach dem Code und baut danach alles aus der verschlüsselten Liste. ES5.
   Media Station X fragt nach: start (Menü oder Tür), liste-NUMMER (eine Gruppe) und sender-KENNUNG (das braucht der Spieler).
   Merkt sich ein Fernseher nichts, darf der Code statt start auch in der Startadresse stehen: menu:request:interaction:1234567890123456@https://…/msx.html */
(function (fenster) {
  'use strict';
  var S = fenster.Schloss, HIER = fenster.location.href.replace(/[?#].*$/, ''), BASIS = HIER.replace(/[^\/]*$/, ''), LANG = 16, KACHEL = '#1A2646', WOERTER = 'https://msx.benzac.de/dic/de.json';
  var getippt = '', rechnet = false;
  function anfrage(was) { return 'request:interaction:' + was + '@' + HIER; }

  // ---------- Die Tür ----------
  function stellen() { var t = '', i; for (i = 0; i < LANG; i++) t += (i % 4 ? ' ' : i ? '\u2003' : '') + (getippt.charAt(i) || '_'); return t; }
  function tuer(satz) {
    var l = [{ id: 'satz', type: 'space', layout: '0,0,5,2', headline: 'Code eingeben', text: satz || 'Kodu girin' }, { id: 'stellen', type: 'space', layout: '0,2,5,1', headline: stellen() }], z = '1234567890', i;
    for (i = 0; i < 10; i++) l.push({ id: 'z' + z.charAt(i), type: 'button', layout: (i === 9 ? 8 : 6 + 2 * (i % 3)) + ',' + Math.floor(i / 3) + ',2,1', label: z.charAt(i), key: z.charAt(i), focus: i === 4, action: 'interaction:commit:message:' + z.charAt(i) });
    l.push({ id: 'weg', type: 'button', layout: '10,3,2,1', icon: 'backspace', key: 'delete|clear', action: 'interaction:commit:message:weg' });
    return { headline: 'Bizim TV', dictionary: WOERTER, flag: 'bizim-tuer', menu: [{ icon: 'lock', label: 'Code', focus: true, execute: true, data: { flag: 'bizim-code', pages: [{ items: l }] } }] };
  }
  function zeige(satz) {
    TVXInteractionPlugin.executeAction('update:content:stellen', { headline: stellen() });
    if (satz) TVXInteractionPlugin.executeAction('update:content:satz', { text: satz });
  }
  function tippe(z) {
    var voll = getippt.length === LANG;      // der letzte Code war falsch: Löschen verbessert ihn, eine Ziffer fängt neu an
    if (rechnet) return;
    getippt = z === 'weg' ? getippt.slice(0, -1) : (voll ? '' : getippt) + z;
    if (getippt.length < LANG) { zeige(voll ? 'Kodu girin' : ''); return; }
    rechnet = true; zeige('Einen Moment');
    S.oeffne(getippt, function (stand) {
      rechnet = false; if (stand !== 'falsch') getippt = '';
      if (stand === 'offen') { TVXInteractionPlugin.executeAction('replace:menu:bizim-tuer:' + anfrage('start')); return; }
      zeige(stand === 'falsch' ? 'Dieser Code stimmt nicht. Kod yanlış.' : 'Keine Verbindung. Bağlantı yok.');
    });
  }

  // ---------- Dahinter ----------
  function menue() {
    var g = S.daten.gruppen, l = [], i;
    for (i = 0; i < g.length; i++) {
      if (!i || g[i].t !== g[i - 1].t) l.push(g[i].t === g[i].n ? { type: 'separator' } : { type: 'separator', label: g[i].t });
      l.push({ id: g[i].i, icon: g[i].icon, label: g[i].n, extensionLabel: String(g[i].s.length), data: anfrage('liste-' + i) });
    }
    return { headline: 'Bizim TV', dictionary: WOERTER, flag: 'bizim-menue', refocus: 1, menu: l };
  }
  // Ein Sender ohne verschlüsselte Adresse: Eine https-Seite darf ihn nicht laden, der eigene Spieler von Media Station X schon
  function nurHttp(s) { for (var i = 0; i < s.w.length; i++) if (!s.w[i].u || s.w[i].u.indexOf('http:') !== 0) return false; return true; }
  function liste(g, antworte) {
    S.zeichen(g, function () {
      var l = [], i, s;
      for (i = 0; i < g.s.length; i++) {
        s = S.daten.sender[g.s[i]];
        l.push({ id: g.s[i], title: s.n, playerLabel: s.n, image: s.b || null, action: nurHttp(s) ? 'video:' + s.w[0].u.replace(/[{}|]/g, encodeURIComponent) : 'video:plugin:' + BASIS + 'spieler.html?s=' + g.s[i] });
      }
      antworte({
        type: 'list', headline: g.n, flag: 'bizim-' + g.i, refocus: 1, compress: true, items: l,
        template: {
          type: 'separate', layout: '0,0,2,2', color: KACHEL, imageFiller: 'fit',
          properties: { 'control:type': 'extended', 'progress:display': 'false', 'progress:type': 'fix:', 'label:position': '', 'label:duration': '', 'resume:position': 'none', 'button:restart:display': 'false', 'button:rewind:display': 'false', 'button:forward:display': 'false', 'button:speed:display': 'false', 'button:next:key': 'channel_up', 'button:prev:key': 'channel_down' }
        }
      });
    });
  }

  function Menue() {
    this.handleData = function (d) { if (d && d.message) tippe(String(d.message)); };
    this.handleRequest = function (was, _, antworte) {
      S.oeffne(/^\d{16}$/.test(was) ? was : '', function (stand) {
        var m = /^(liste|sender)-(.+)$/.exec(was), x;
        if (!m) { antworte(stand === 'offen' ? menue() : tuer(stand === 'falsch' ? 'Dieser Code stimmt nicht. Kod yanlış.' : stand === 'netz' ? 'Keine Verbindung. Bağlantı yok.' : '')); return; }
        if (stand !== 'offen') { antworte(null); return; }
        if (m[1] === 'liste') { liste(S.daten.gruppen[+m[2]], antworte); return; }
        x = S.daten.sender[m[2]]; antworte(x ? { i: m[2], n: x.n, s: x.s, w: x.w, b: x.b, folgen: S.daten.folgen && S.daten.folgen.sender[m[2]] ? S.daten.folgen : null } : null);
      });
    };
  }
  TVXPluginTools.onReady(function () { TVXInteractionPlugin.setupHandler(new Menue()); TVXInteractionPlugin.init(); });
})(window);
