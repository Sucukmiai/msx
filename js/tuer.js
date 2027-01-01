/* Die Tür der Browser-Seite: fragt einmal nach dem Code, danach merkt sich der Browser den Schlüssel. ES5.
   Der Code darf auch in der Adresse stehen (…/msx/#1234567890123456). So genügt ein Link, um jemanden hereinzulassen. */
(function (fenster) {
  'use strict';
  var dok = fenster.document, S = fenster.Schloss, LANG = 16;
  function $(id) { return dok.getElementById(id); }
  fenster.BizimTuer = function (offen) {
    var knoepfe = [], getippt = '', rechnet = true, zu = true, i;
    function sag(t, fehler) { $('tuertext').innerHTML = ''; $('tuertext').appendChild(dok.createTextNode(t)); $('tuertext').className = fehler ? 'fehler' : ''; }
    function zeige() {
      var k = $('stellen'), g, j, s; k.innerHTML = '';
      for (j = 0; j < LANG; j++) {
        if (j % 4 === 0) { g = dok.createElement('span'); k.appendChild(g); }
        s = dok.createElement('i'); if (j < getippt.length) s.className = 'voll'; s.appendChild(dok.createTextNode(getippt.charAt(j) || '\u00a0')); g.appendChild(s);
      }
    }
    function pruefe(code) {
      rechnet = true; sag('Einen Moment');
      S.oeffne(code, function (stand) {
        rechnet = false; if (stand !== 'falsch') getippt = ''; zeige();
        if (stand === 'offen') { zu = false; $('tuer').style.display = 'none'; offen(); return; }
        if (!knoepfe.length) baue();
        if (stand === 'netz') { sag('Keine Verbindung · Bağlantı yok', true); setTimeout(function () { if (zu && !rechnet && !getippt) pruefe(code); }, 5000); return; }
        if (stand === 'falsch') sag('Dieser Code stimmt nicht · Kod yanlış', true); else sag('Code eingeben · Kodu girin');
      });
    }
    function tippe(z) {
      var voll = getippt.length === LANG;      // der letzte Code war falsch: Löschen verbessert ihn, eine Ziffer fängt neu an
      if (rechnet) return;
      getippt = z === 'weg' ? getippt.slice(0, -1) : (voll ? '' : getippt) + z;
      if (voll || getippt.length === 1) sag('Code eingeben · Kodu girin');
      zeige(); if (getippt.length === LANG) pruefe(getippt);
    }
    function baue() {
      var z = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'weg'], k, j;
      for (j = 0; j < z.length; j++) {
        k = dok.createElement('button'); k.zeichen = z[j]; k.nr = j; k.appendChild(dok.createTextNode(z[j] === 'weg' ? '\u2190' : z[j]));
        if (z[j]) k.onclick = function () { tippe(this.zeichen); }; else k.className = 'leer';
        $('ziffern').appendChild(k); knoepfe.push(k);
      }
      $('stellen').style.display = $('ziffern').style.display = 'block'; knoepfe[4].focus();
    }
    dok.addEventListener('keydown', function (e) {
      if (!zu) return;
      var c = e.keyCode, z = c >= 48 && c <= 57 ? c - 48 : c >= 96 && c <= 105 ? c - 96 : /^\d$/.test(e.key || '') ? +e.key : -1, wo = dok.activeElement, n;
      if (z >= 0) { e.preventDefault(); tippe(String(z)); return; }
      if (c === 8 || c === 46) { if (getippt) { e.preventDefault(); tippe('weg'); } return; }
      if (c < 37 || c > 40) return;      // OK drückt den Knopf, auf dem man steht
      e.preventDefault(); if (!knoepfe.length) return;
      n = wo && wo.zeichen !== undefined ? wo.nr : 4;
      if (c === 37 && n % 3) n--; else if (c === 39 && n % 3 < 2) n++; else if (c === 38) n -= 3; else if (c === 40) n += 3;
      if (n === 9) n = c === 37 ? 9 : 10;      // die leere Stelle links neben der Null
      if (knoepfe[n] && knoepfe[n].zeichen) knoepfe[n].focus();
    }, false);
    fenster.addEventListener('hashchange', function () { if (zu) fenster.location.reload(); });
    i = /[?#&](\d{16})(?!\d)/.exec(fenster.location.search + fenster.location.hash);
    $('tuer').style.display = 'block'; pruefe(i ? i[1] : '');
  };
})(window);
