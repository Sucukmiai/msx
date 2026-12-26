/* Die Tafel über dem Bild: Zeichen und Name des Senders, dazu ein Satz, was gerade passiert. Gemeinsam für Media Station X und die Browser-Seite. ES5. */
(function (fenster) {
  'use strict';
  var dok = fenster.document;
  fenster.BizimTafel = function (wo) {
    var kasten = dok.createElement('div'), zeichen = dok.createElement('img'), name = dok.createElement('b'), text = dok.createElement('span'), wegUhr = null;
    kasten.className = 'tafel'; zeichen.alt = '';
    zeichen.onerror = function () { zeichen.style.display = 'none'; };
    kasten.appendChild(zeichen); kasten.appendChild(name); kasten.appendChild(text); wo.appendChild(kasten);
    function zeige(art, s, oben, unten) {
      clearTimeout(wegUhr);
      var z = s && s.b || '';
      if (z && zeichen.getAttribute('src') !== z) { zeichen.style.display = ''; zeichen.src = z; } else if (!z) zeichen.style.display = 'none';
      name.innerHTML = ''; name.appendChild(dok.createTextNode(oben)); text.innerHTML = ''; text.appendChild(dok.createTextNode(unten || ''));
      kasten.className = 'tafel an ' + art;
    }
    function weg() { kasten.className = 'tafel'; }
    // stand kommt vom Spieler (siehe spieler.js)
    this.sag = function (stand, s) {
      if (!s) { weg(); return; }
      var w = fenster.BIZIM_WORTE[s.s] || fenster.BIZIM_WORTE.de;
      if (stand === 'startet') zeige('gross', s, w.startet(s.n));
      else if (stand === 'andere') zeige('gross', s, s.n, w.andere(s.n));
      else if (stand === 'wartet') zeige('klein', s, w.wartet(s.n));
      else if (stand === 'aus') zeige('gross', s, w.aus(s.n), w.ausHilfe);
      else if (stand === 'netz') zeige('gross', s, w.netz, w.netzHilfe);
      else weg();
    };
    this.hinweis = function (t) { zeige('klein', null, t); wegUhr = setTimeout(weg, 6000); };
    this.weg = weg;
  };
})(window);
