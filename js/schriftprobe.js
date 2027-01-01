/* Nur mit ?test in der Adresse: zeigt die Arten, Schrift über das laufende Video zu zeichnen (tafel.js), nebeneinander mit Nummern. Ein Klick oder die Zifferntaste wählt eine aus, der Browser merkt sie sich. ES5.
   7 und 8 ändern das Video selbst. Darum stehen sie nacheinander allein im Bild. Was der Fernseher nicht anzeigen kann, fehlt einfach. */
(function (fenster) {
  'use strict';
  if (!/[?&]test/.test(fenster.location.search) || !fenster.BizimTafel) return;
  var dok = fenster.document, T = fenster.BizimTafel, felder = [], leiste = null, seit = 0, runde = -1, an = true, gewaehlt = -1, NAME = ['mit Kasten', 'nur Schrift', 'nur Schrift', 'nur Schrift', 'nur Schrift', 'nur Schrift', 'halb durchsichtig', 'nur Schrift', 'nur Schrift'];
  T.probe = true;
  function jetzt() { return new Date().getTime(); }
  function waehle(nr) {
    gewaehlt = nr; try { fenster.localStorage.setItem('bizim-schriftart', String(nr)); } catch (e) { /* ohne Speicher bleibt es bei der Vorgabe */ }
    sag('Nummer ' + nr + ' ist gewählt. Die Seite öffnet sich gleich neu.'); setTimeout(function () { fenster.location.replace(fenster.location.pathname + '?f=' + jetzt()); }, 2500);
  }
  function sag(t) { leiste.innerHTML = ''; leiste.appendChild(dok.createTextNode(t)); }
  function baue() {
    var wo = dok.getElementById('spieler'), i, k;
    for (i = 0; i < 9; i++) {
      k = dok.createElement('div'); k.nr = i; felder.push(k); wo.appendChild(k);
      k.style.cssText = i < 7 ? 'left:' + (i % 2 ? 52 : 4) + '%;top:' + (17 + Math.floor(i / 2) * 15) + '%;max-width:44%;z-index:8;cursor:pointer;' : 'left:4%;top:17%;z-index:8;cursor:pointer;';
      k.onclick = function (e) { e.stopPropagation(); if (gewaehlt < 0) waehle(this.nr); };
    }
    leiste = dok.createElement('div'); leiste.style.cssText = 'position:absolute;left:0;right:0;bottom:0;padding:.8vw 2vw;background:#0B1024;color:#FFF;font:1.5vw Arial,sans-serif;line-height:2.1vw;z-index:9;'; wo.appendChild(leiste);
  }
  // Die Zifferntasten wählen hier die Schrift und nicht den Sender
  fenster.addEventListener('keydown', function (e) {
    var c = e.keyCode, z = c >= 48 && c <= 57 ? c - 48 : c >= 96 && c <= 105 ? c - 96 : -1; if (!leiste || !seit || z < 0 || z > 8 || gewaehlt >= 0) return; e.preventDefault(); e.stopPropagation(); waehle(z);
  }, true);
  setInterval(function () {
    var S = fenster.BizimSeite, s = S && S.offen() ? S.spieler() : null, v = s && s.video, i, r; if (gewaehlt >= 0) return;
    if (!s || !v || !(v.currentTime > 0)) { seit = 0; runde = -1; for (i = 0; i < felder.length; i++) felder[i].className = 'folge'; if (leiste) leiste.style.display = 'none'; return; }
    if (!leiste) baue(); if (!seit) seit = jetzt(); leiste.style.display = 'block'; an = !an;
    r = Math.floor((jetzt() - seit) / 1000) % 60; r = r < 30 ? 0 : r < 45 ? 7 : 8;      // eine halbe Minute 0 bis 6, dann je eine Viertelminute 7 und 8
    if (r !== runde) { runde = r; T.bild(v, r); sag((r ? 'Jetzt kommt nur Nummer ' + r + '. Siehst du sie oben links?' : 'Klick die Nummer an, die dir am besten gefällt, oder drück die Zifferntaste. In einer halben Minute kommen noch 7 und 8.') + ' (' + s.weg() + ', ' + fenster.innerWidth + ' x ' + fenster.innerHeight + ', ' + (/(Chrome|Version)\/[\d.]+/.exec(fenster.navigator.userAgent) || ['?'])[0] + ')'); }
    for (i = 0; i < 9; i++) if (r ? i === r : i < 7) { T.male(felder[i], i, i + ' ' + NAME[i], 'Staffel 1, Folge 1: So sieht es aus'); T.rege(felder[i], an); } else { felder[i].className = 'folge'; felder[i].was = ''; }
  }, 1000);
})(window);
