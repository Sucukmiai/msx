/* Bizim TV Panasonic: der Bildtakt.
   Serien und Filme haben meist 24 Bilder je Sekunde, ein Fernsehsender schickt aber 25 oder 30. Manche Sender füllen auf, indem sie regelmäßig ein Bild zweimal schicken.
   Bei einem Kameraschwenk bleibt das Bild dann jedes Mal kurz stehen, im schlimmsten Fall etwa einmal je Sekunde.
   Dieses Skript lässt die Wiederholungen weg und verteilt die übrigen Bilder gleichmäßig. Eigene Bilder erfindet es nicht, der Ton bleibt unberührt.

   Erkennen: Von zwei gleichen Nachbarn ist das später verschlüsselte Bild im Datenstrom fast leer. In ruhigen Szenen sind das alle, darum zählen nur bewegte Stellen.
   Außerdem müssen die Wiederholungen in einem der bekannten Abstände kommen (24 auf 25 Bilder: abwechselnd nach 24 und 25). Passt etwas nicht, bleibt der Abschnitt, wie er ist.
   Weggelassen wird nur ein Bild, auf das kein anderes aufbaut.

   Eingabe sind die Abschnitte, die hls.js dem Browser übergeben will (MP4, moof und mdat, 90000 Takte je Sekunde). Geschrieben in ES5 wie der Spieler. */
(function (fenster) {
  'use strict';
  var STUFEN = 192, UMKREIS = 12, BEGINNEN = 16, BLEIBEN = 3, HOECHSTENS = 40;
  // Abstand der Bilder beim Sender, dahinter die Abstände, die die Vorlage gehabt haben kann (23,976, 24 oder 25 Bilder je Sekunde)
  var FOLGEN = [[3600, 3753.75, 3750], [3003, 3753.75, 3600], [3000, 3753.75, 3750, 3600]];

  function zahl(d, p) { return d[p] * 16777216 + (d[p + 1] << 16) + (d[p + 2] << 8) + d[p + 3]; }
  function schreib(d, p, z) { z = z < 0 ? z + 4294967296 : z; d[p] = z / 16777216; d[p + 1] = z >> 16; d[p + 2] = z >> 8; d[p + 3] = z; }
  function kasten(d, von, bis, name) { var g; while (von + 8 <= bis) { g = zahl(d, von); if (g < 8) return -1; if (zahl(d, von + 4) === name) return von; von += g; } return -1; }
  var MOOF = 0x6d6f6f66, MDAT = 0x6d646174, TRAF = 0x74726166, TFHD = 0x74666864, TFDT = 0x74666474, TRUN = 0x7472756e, SDTP = 0x73647470, MFHD = 0x6d666864, AVC1 = 0x61766331;
  function mitte(l) { l.sort(function (a, b) { return a - b; }); return l[l.length >> 1]; }

  // Ein Abschnitt als Liste seiner Bilder in der Reihenfolge des Datenstroms. null, wenn er anders aufgebaut ist als erwartet.
  function zerlege(d) {
    var moof = kasten(d, 0, d.length, MOOF), mdat = kasten(d, 0, d.length, MDAT); if (moof < 0 || mdat < moof) return null;
    var ende = moof + zahl(d, moof), traf = kasten(d, moof + 8, ende, TRAF); if (traf < 0) return null;
    var te = traf + zahl(d, traf), tfhd = kasten(d, traf + 8, te, TFHD), tfdt = kasten(d, traf + 8, te, TFDT), trun = kasten(d, traf + 8, te, TRUN), sdtp = kasten(d, traf + 8, te, SDTP), mfhd = kasten(d, moof + 8, ende, MFHD);
    if (tfhd < 0 || tfdt < 0 || trun < 0 || mfhd < 0 || zahl(d, tfhd) !== 16 || te !== ende || kasten(d, trun + 8 + zahl(d, trun) - 8, te, TRUN) >= 0 || zahl(d, trun + 16) !== mdat + 8 - moof || (zahl(d, trun + 8) & 0xffffff) !== 0xf01 || d[tfdt + 8] !== 1) return null;
    var n = zahl(d, trun + 12), p = trun + 20, t = zahl(d, tfdt + 12) * 4294967296 + zahl(d, tfdt + 16), o = mdat + 8, hoechste = -1, bilder = [], i, b, e, q, g, c;
    if (trun + zahl(d, trun) !== p + 16 * n || n < 20) return null;
    for (i = 0; i < n; i++, p += 16) {
      c = zahl(d, p + 12); if (c > 2147483647) c -= 4294967296;
      b = { i: i, dauer: zahl(d, p), gr: zahl(d, p + 4), art: zahl(d, p + 8), dts: t, pts: t + c, ort: o, inhalt: 0, vorlage: false, fest: false };
      // In den Bilddaten steht, ob andere Bilder auf dieses aufbauen und wie viel es wirklich enthält
      for (q = o, e = o + b.gr; q + 5 <= e; q += 4 + g) { g = zahl(d, q); c = d[q + 4] & 31; if (c === 1 || c === 5) { b.inhalt += g; if (d[q + 4] & 96) b.vorlage = true; if (c === 5) b.fest = true; } }
      if (!b.inhalt || q !== e || e > d.length) return null;
      if (!(b.art & 65536)) b.fest = true;      // ein Bild, mit dem der Strom beginnen kann
      b.klasse = b.fest ? 4 : (b.pts < hoechste ? 0 : 2) + (b.vorlage ? 1 : 0); if (b.pts > hoechste) hoechste = b.pts;
      bilder.push(b); t += b.dauer; o += b.gr;
    }
    return { d: d, bilder: bilder, reihe: bilder.slice().sort(function (a, b) { return a.pts - b.pts; }), mfhd: mfhd, tfhd: tfhd, sdtp: sdtp, mdat: mdat };
  }

  // Wie viel spricht dafür, dass ein Bild die Wiederholung seines Nachbarn ist? s: seine Größe im Vergleich zu den übrigen
  function gewicht(s) { return s < 0.2 ? 3.5 : s > 0.85 ? -3 : 3.5 - (s - 0.2) * 10; }

  // felder: Bildgröße in Feldern zu 16 x 16 Punkten, an: wird gerade ausgeglichen, vorlage: Bilder je Sekunde der Vorlage, weg: wie viele Bilder schon weggelassen wurden
  function BizimTakt() { this.felder = 0; this.weg = 0; this.neu(); }

  // Ein anderer Sender oder ein Bruch im Strom: alles Gelernte vergessen
  BizimTakt.prototype.neu = function () { this.naht = null; this.abstand = 0; this.punkte = null; this.an = false; this.vorlage = 0; this.ende = null; };

  // Der Anfang des Stroms nennt Breite und Höhe. Daraus folgt, ab welcher Größe ein Bild Bewegung enthält.
  BizimTakt.prototype.anfang = function (d) {
    for (var p = 4; p + 36 < d.length; p++) if (d[p] === 0x61 && zahl(d, p) === AVC1 && zahl(d, p - 4) > 80 && zahl(d, p - 4) < 2000) { this.felder = ((d[p + 28] << 8) + d[p + 29]) * ((d[p + 30] << 8) + d[p + 31]) / 256; return; }
    this.felder = 0;
  };

  BizimTakt.prototype.stueck = function (d, naht) {
    var p = this.felder ? zerlege(d) : null, r, n, i, j, k, f = null, c;
    if (!p) { this.neu(); return d; }
    r = p.reihe; n = r.length; c = (r[n - 1].pts - r[0].pts) / (n - 1);
    for (i = 0; i < FOLGEN.length; i++) if (Math.abs(FOLGEN[i][0] - c) < 1) f = FOLGEN[i];
    for (i = 1; i < n && f; i++) if (Math.abs(r[i].pts - r[i - 1].pts - c) > 4) f = null;      // Lücken im Strom: nichts anfassen
    if (!f) return this.roh(p, d);
    if (naht !== this.naht || f[0] !== this.abstand) { this.neu(); this.naht = naht; this.abstand = f[0]; this.punkte = []; for (i = 1; i < f.length; i++) { this.punkte.push([]); for (j = 0; j < STUFEN; j++) this.punkte[i - 1].push(0); } }
    c = f[0];

    // ---------- Wie leer ist von je zwei Nachbarn das später verschlüsselte? paar[i] gehört zu Bild i-1 und i ----------
    var paar = [null], l, b, leer, zaehl, mit;
    for (i = 0; i < n; i++) {
      b = r[i]; l = []; for (j = Math.max(0, i - UMKREIS - 2); j <= Math.min(n - 1, i + UMKREIS + 2); j++) if (j !== i && r[j].klasse === b.klasse) l.push(r[j].inhalt);
      b.ueblich = l.length > 2 ? mitte(l) : 0; b.s = b.ueblich ? b.inhalt / b.ueblich : 1;
    }
    for (i = 1; i < n; i++) { b = r[i].i > r[i - 1].i ? r[i] : r[i - 1]; paar.push({ b: b, s: b.s, wert: 0, klar: false }); }
    // Nur bewegte Stellen zählen: Die Bilder ringsum haben Inhalt und nicht viele davon sind leer
    for (i = 1; i < n; i++) {
      b = paar[i].b; if (b.klasse > 3 || b.ueblich * 8 < this.felder * 0.5) continue;
      leer = 0; zaehl = 0; for (j = Math.max(1, i - UMKREIS); j <= Math.min(n - 1, i + UMKREIS); j++) { zaehl++; if (paar[j].s < 0.45) leer++; }
      mit = c === 3600 ? 0.25 : 0.55; if (leer > zaehl * mit) continue;
      paar[i].klar = true; paar[i].wert = gewicht(paar[i].s);
    }

    // ---------- Welche Folge passt am besten? Jede mögliche Lage sammelt Punkte, auch über Abschnitte hinweg ----------
    var best = 0, bq = 0, bj = 0, neu, q, lage, rest;
    for (k = 0; k < this.punkte.length; k++) for (q = f[k + 1], j = 0; j < STUFEN; j++) {
      lage = j * q / STUFEN; neu = this.punkte[k][j] * 0.95;
      for (i = 1; i < n; i++) if (paar[i].klar) { rest = (r[i].pts - lage) % q; if (rest < 0) rest += q; if (rest >= c) neu += paar[i].wert; }
      this.punkte[k][j] = neu = Math.max(0, neu);
      if (neu > best) { best = neu; bq = k; bj = j; }
    }
    // Der Vorsprung zählt, nicht die Höhe: So bleibt die Erkennung auch nach einer Stunde beweglich
    if (best > HOECHSTENS) { for (k = 0; k < this.punkte.length; k++) for (j = 0; j < STUFEN; j++) this.punkte[k][j] = Math.max(0, this.punkte[k][j] - best + HOECHSTENS); best = HOECHSTENS; }
    this.stand = best;
    // Zum Einschalten braucht es einen klaren Beleg. Danach darf eine Szene auch einmal nichts verraten.
    if (best < (this.an ? BLEIBEN : BEGINNEN)) return this.roh(p, d);
    // Meist sind mehrere Lagen nebeneinander gleich gut: die mittlere nehmen
    var a = bj, z = bj, pk = this.punkte[bq]; q = f[bq + 1];
    while (bj - a < STUFEN / 2 && pk[(a - 1 + STUFEN) % STUFEN] > best - 1) a--; while (z - bj < STUFEN / 2 && pk[(z + 1) % STUFEN] > best - 1) z++;
    lage = (a + z) / 2 * q / STUFEN;

    // ---------- Die Wiederholungen in diesem Abschnitt ----------
    var doppelt = [];
    for (i = 1; i < n; i++) {
      rest = (r[i].pts - lage) % q; if (rest < 0) rest += q; if (rest < c) continue;
      k = i;
      // Gerundet wird nicht überall gleich: Ist nicht dieses, aber ein Nachbar fast leer, ist er gemeint
      if (paar[i].s > 0.45) { if (i > 1 && paar[i - 1].klar && paar[i - 1].s < 0.35 && !doppelt[i - 1]) k = i - 1; else if (i + 1 < n && paar[i + 1].klar && paar[i + 1].s < 0.35) k = i + 1; }
      doppelt[k] = true;
    }

    // ---------- Neue Zeiten: Jedes Bild der Vorlage bekommt gleich viel Zeit. Im Mittel ändert sich dadurch nichts, höchstens sind es 21 Tausendstel. ----------
    var nr = Math.floor((r[0].pts - lage) / q), w;
    for (i = 0; i < n; i++) {
      // Das erste Bild kann die Wiederholung des letzten aus dem Abschnitt davor sein: Auch die beiden teilen sich die Zeit
      if (!i && r[0].pts - lage - nr * q >= c) { r[0].neu = lage + q * (nr + 1); continue; }
      if (i && doppelt[i]) {
        b = paar[i].b; w = b === r[i] ? r[i - 1] : r[i];
        if (b.vorlage || b.fest) { j = b; b = w; w = j; }                                    // auf das eine bauen andere auf: dann das zweite nehmen
        if (!b.vorlage && !b.fest && !b.weg && !(paar[i].klar && paar[i].s > 0.85)) {      // ein Bild mit vollem Inhalt ist keine Wiederholung
          b.weg = true; w.neu = lage + q * (nr + 0.5); continue; }
        r[i].neu = lage + q * (nr + 1); continue;                                              // beide werden gebraucht: Sie teilen sich die Zeit
      }
      if (i) nr++;
      r[i].neu = lage + q * (nr + 0.5);
    }
    // Beim Einschalten nie vor das letzte Bild des Abschnitts davor geraten
    if (this.ende !== null && r[0].pts - this.ende.alt === c && r[0].neu < this.ende.neu + 1000) r[0].neu = Math.min(this.ende.neu + 1000, r[1].weg ? r[0].neu : r[1].neu - 1000);
    this.ende = { alt: r[n - 1].pts, neu: r[n - 1].weg ? r[n - 2].neu : r[n - 1].neu };
    this.an = true; this.vorlage = Math.round(90000000 / q) / 1000;
    return baue(p, q, this);
  };

  // Ein Abschnitt, der bleibt, wie er ist
  BizimTakt.prototype.roh = function (p, d) { var l = p.reihe[p.reihe.length - 1].pts; this.an = false; this.ende = { alt: l, neu: l }; return d; };

  // Den Abschnitt ohne die weggelassenen Bilder neu zusammensetzen
  function baue(p, q, ich) {
    var d = p.d, alle = p.bilder, da = [], i, b, g = 0, zeiten = [], vor;
    for (i = 0; i < alle.length; i++) { b = alle[i]; if (b.weg) { ich.weg++; continue; } b.neu = Math.round(b.neu); da.push(b); g += b.gr; zeiten.push(b.neu); }
    zeiten.sort(function (a, b) { return a - b; });
    // Der Vorlauf zwischen Entschlüsseln und Zeigen: so viel wie nötig, mindestens so viel wie beim Sender
    vor = p.reihe[0].pts - alle[0].dts; for (i = 0; i < da.length; i++) vor = Math.max(vor, zeiten[i] - da[i].neu);
    if (zeiten[0] - vor < 0) return ich.roh(p, d);
    var n = da.length, kopf = 8 + 16 + 8 + 16 + 20 + (20 + 16 * n) + (p.sdtp < 0 ? 0 : 12 + n), aus = new Uint8Array(kopf + 8 + g), o = 0, von, nach, lauf, start = zeiten[0] - vor;
    function kiste(groesse, name) { schreib(aus, o, groesse); schreib(aus, o + 4, name); o += 8; }
    function kopie(ab) { var l = zahl(d, ab); aus.set(d.subarray(ab, ab + l), o); o += l; }
    kiste(kopf, MOOF); kopie(p.mfhd); kiste(kopf - 24, TRAF); kopie(p.tfhd);
    kiste(20, TFDT); aus[o] = 1; schreib(aus, o + 4, Math.floor(start / 4294967296)); schreib(aus, o + 8, start % 4294967296); o += 12;
    kiste(20 + 16 * n, TRUN); aus[o] = 1; aus[o + 2] = 15; aus[o + 3] = 1; schreib(aus, o + 4, n); schreib(aus, o + 8, kopf + 8); o += 12;
    for (i = 0; i < n; i++, o += 16) { b = da[i]; schreib(aus, o, i + 1 < n ? zeiten[i + 1] - zeiten[i] : Math.round(q)); schreib(aus, o + 4, b.gr); schreib(aus, o + 8, b.art); schreib(aus, o + 12, b.neu - (zeiten[i] - vor)); }
    if (p.sdtp >= 0) { kiste(12 + n, SDTP); o += 4; for (i = 0; i < n; i++) aus[o++] = d[p.sdtp + 12 + da[i].i]; }
    kiste(8 + g, MDAT);
    // Zusammenhängende Bilder in einem Zug übertragen
    for (i = 0; i < n; i = lauf) { von = da[i].ort; nach = von + da[i].gr; for (lauf = i + 1; lauf < n && da[lauf].ort === nach; lauf++) nach += da[lauf].gr; aus.set(d.subarray(von, nach), o); o += nach - von; }
    return aus;
  }

  fenster.BizimTakt = BizimTakt;
})(typeof window === 'undefined' ? this : window);
