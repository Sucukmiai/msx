/* Die Tafel über dem Bild: Zeichen und Name des Senders, dazu ein Satz, was gerade passiert. Bei Anime-Sendern stehen Serie, Staffel und Folge die ganze Zeit oben links im Bild. Gemeinsam für Media Station X und die Browser-Seite. ES5. */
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

    // ---------- Was läuft? a kommt aus folgen.js, null heißt: nichts bekannt. Mit ersatz steht dann wenigstens dieser Satz unter dem Namen des Senders. ----------
    // Der Panasonic zeigt über dem laufenden Video feste Flächen an, reine Schrift verschluckte er. Darum gibt es mehrere Arten, sie zu zeichnen (siehe male). Vorgabe ist 5, die Schrift als Bild: Am Panasonic ausgesucht und dort zu sehen. Eine andere wählt man mit ?test in der Adresse (schriftprobe.js).
    var schrift = dok.createElement('div'), jetzt = null, takt = false; schrift.className = 'folge'; wo.insertBefore(schrift, kasten);      // die Tafel liegt darüber
    // Eine feste Fläche zeigt der Fernseher sicher an. Darum liegt neben der reinen Schrift immer eine hauchdünne schwarze Linie am unteren Rand.
    var linie = dok.createElement('div'); linie.className = 'linie'; wo.insertBefore(linie, kasten);
    function art() { try { var n = fenster.localStorage.getItem('bizim-schriftart'); return /^[0-8]$/.test(n || '') ? +n : 5; } catch (e) { return 5; } }
    function zeigeSchrift() { var v = wo.getElementsByTagName('video')[0]; if (jetzt && !fenster.BizimTafel.probe) { fenster.BizimTafel.male(schrift, art(), jetzt[0], jetzt[1]); fenster.BizimTafel.bild(v, art()); linie.style.display = art() ? 'block' : 'none'; } else { linie.style.display = 'none'; schrift.className = 'folge'; if (!fenster.BizimTafel.probe) fenster.BizimTafel.bild(v, -1); } }
    setInterval(function () { takt = !takt; if (schrift.className !== 'folge') { fenster.BizimTafel.rege(schrift, takt); linie.style.backgroundColor = takt ? '#000' : '#010101'; } }, 1000);
    this.folge = function (a, s, ersatz) {
      var n = a ? fenster.BizimTafel.nummer(a, s) : ''; if (a && a.titel) n += (n ? ': ' : '') + a.titel;
      jetzt = a ? [a.serie, n] : s && ersatz ? [s.n, ersatz] : null; zeigeSchrift();
    };
  };

  // ---------- Die Arten, Schrift über das Video zu zeichnen ----------
  // 0 fester dunkler Kasten, 1 nur Schrift, 2 eigene Ebene, 3 eigene Ebene mit einem Hauch von Fläche, 4 gemalt, 5 als Bild, 6 halb durchsichtiger Kasten, 7 und 8 nur Schrift, aber das Video läuft über einen anderen Weg (siehe bild)
  fenster.BizimTafel.male = function (k, art, oben, unten) {
    var was = art + '|' + oben + '|' + unten + '|' + fenster.innerWidth, b, s;
    if (art !== 4 && art !== 5) {
      if (k.was === was) return; k.was = was; k.innerHTML = ''; b = dok.createElement('b'); s = dok.createElement('span'); b.appendChild(dok.createTextNode(oben)); s.appendChild(dok.createTextNode(unten)); k.appendChild(b); k.appendChild(s);
    } else {
      // Solange die Anime-Schrift noch lädt, wird bei jedem Aufruf neu gemalt
      var da = !dok.fonts || dok.fonts.check('20px "Bizim Anime"'); if (k.was === was + da) return; k.was = was + da; if (!da && dok.fonts.load) dok.fonts.load('20px "Bizim Anime"');
      var c = dok.createElement('canvas'), x, e = fenster.innerWidth / 100, g, i, z; c.width = Math.round(58 * e); c.height = Math.round(3.8 * e); x = c.getContext('2d'); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 2; x.shadowOffsetY = 1; x.fillStyle = '#FFF';
      z = [[oben, 1.3, 1.6], [unten, .95, 3.05]]; for (i = 0; i < 2; i++) { g = z[i][1] * e; x.font = g + "px 'Bizim Anime', Impact, Arial"; x.fillText(z[i][0], .9 * e, z[i][2] * e, 56 * e); }
      if (art === 5) { b = dok.createElement('img'); b.alt = ''; b.src = c.toDataURL('image/png'); } else b = c; b.style.display = 'block'; k.innerHTML = ''; k.appendChild(b);
    }
    k.className = 'folge da art' + art; k.style.opacity = ''; k.style.backgroundColor = ''; k.art = art;
  };
  // Der Fernseher zeichnet über dem Video nur neu, was sich ändert. Darum ändert sich jede Sekunde etwas, das niemand sieht.
  fenster.BizimTafel.rege = function (k, an) {
    if (k.art === 0) k.style.backgroundColor = an ? '#0B1024' : '#0B1025'; else if (k.art === 3) k.style.backgroundColor = an ? 'rgba(11,16,36,.02)' : 'rgba(11,16,36,.03)'; else if (k.art > 1) k.style.opacity = an ? '1' : '.98';
  };
  // Das Video dazu. Bei -1 ganz normal, sonst bleibt unten ein Streifen von zwei Bildpunkten frei.
  fenster.BizimTafel.bild = function (v, art) {
    if (!v) return; var k = art < 0 ? 'bild' : 'bild knapp' + (art === 7 ? ' durch' : art === 8 ? ' gedreht' : ''); if (v.className !== k) v.className = k;
  };
  // "Staffel 1, Folge 5"
  fenster.BizimTafel.nummer = function (a, s) {
    var w = fenster.BIZIM_WORTE[s && s.s] || fenster.BIZIM_WORTE.de, l = []; if (a.staffel) l.push(w.staffel(a.staffel)); if (a.folge) l.push(w.folge(a.folge)); return l.join(', ');
  };
})(window);
