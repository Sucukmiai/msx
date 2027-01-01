/* Bizim TV: Welcher Anime läuft gerade, welche Staffel, welche Folge?
   Die Anime-Sender nennen in der Adresse jedes Videoabschnitts die gesendete Datei (Feld cid), zum Beispiel EineSerie_S05E231_DE. Das ist die sicherste Auskunft: Sie gehört zu genau dem Bild, das zu sehen ist.
   folgen.json übersetzt sie in Serie, Staffel, Folge und Titel. Kennt der Katalog eine Datei nicht, hilft das Programm des Senders weiter. Passt beides nicht, bleibt eine Angabe weg. Geraten wird nie.

   Geschrieben in ES5 und ohne alles, was nur ein Browser kann. So läuft dieselbe Datei in der Browser-Fassung, am PEAQ und am Apple TV.
   Eine Angabe: { serie, staffel, folge, titel, quelle: 'datei' oder 'programm' }, staffel, folge und titel können fehlen. */
(function (fenster) {
  'use strict';
  function kurz(t) { return t.toLowerCase().replace(/[^a-z0-9]/g, ''); }

  // ---------- Die Datei aus der Adresse eines Abschnitts ----------
  function datei(url) {
    var m = /[?&]cid=([^&#]*)/.exec(url || ''); if (!m) return '';
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return m[1]; }
  }

  // Zerlegt den Dateinamen. { reihe, staffel, folge } oder null, wenn keine Folge darin steht.
  // klar: Staffel und Folge sind beschriftet. Eine nackte Zahl kann dagegen alles Mögliche sein und zählt nur, wenn der Katalog die Reihe kennt.
  function zerlege(cid) {
    var m = /^(HE\d{7})(\d{4})\d{3}$/.exec(cid); if (m) return { reihe: m[1], folge: +m[2], nummer: true };
    cid = cid.replace(/_(U?HD|FHD|SD)(_.*)?$/i, '');      // dahinter stehen Bildzahl und Fassung
    m = /^(?:\d+_)?(.*?)[_ .-]*S(\d{1,2})(?:[_ .-]+(?:Ep?)?|Ep?)[_ .-]?(\d{1,4})(?!\d)/i.exec(cid); if (m && m[1]) return { reihe: kurz(m[1]), roh: m[1], staffel: +m[2], folge: +m[3], klar: true };
    m = /^(?:\d+_)?(.*?[A-Za-z].*?)[_ -]+(?:E|Ep|Folge)?[_ -]?(\d{1,3})(?=_|$)/i.exec(cid); if (m) return { reihe: kurz(m[1]), folge: +m[2] };
    return null;
  }

  // ---------- Die Abspielliste: [[cid, Dauer], ...] ----------
  function dateien(liste) {
    var z = liste.split('\n'), aus = [], dauer = 0, i, m;
    for (i = 0; i < z.length; i++) {
      if ((m = /^#EXTINF:([\d.]+)/.exec(z[i]))) dauer = +m[1];
      else if (z[i] && z[i].charAt(0) !== '#' && z[i].trim()) { aus.push([datei(z[i]), dauer]); dauer = 0; }
    }
    return aus;
  }
  // Was ist so viele Sekunden vor dem Ende der Liste zu sehen?
  function amEnde(liste, zurueck) {
    var l = dateien(liste), i = l.length - 1; if (i < 0) return '';
    for (; i > 0; i--) { zurueck -= l[i][1]; if (zurueck <= 0) break; }
    return l[i][0];
  }
  function ersteListe(text, basis, ganz) { var z = text.split('\n'), i; for (i = 0; i < z.length; i++) if (z[i].trim() && z[i].charAt(0) !== '#') return ganz(z[i].trim(), basis); return ''; }

  // ---------- Das Programm des Senders (XMLTV): [[Beginn, Ende, Titel], ...] ----------
  function zeitpunkt(t) { var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(?: *([+-])(\d\d)(\d\d))?/.exec(t); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - (m[7] ? (m[7] === '-' ? -1 : 1) * (m[8] * 60 + +m[9]) * 60000 : 0) : 0; }
  function klar(t) { return t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&'); }
  function programm(xml, kanal) {
    var aus = [], p = -1, e, k, a, b, t, suche = 'channel="' + kanal + '"';
    while ((p = xml.indexOf(suche, p + 1)) >= 0) {
      a = xml.lastIndexOf('<', p); if (xml.substr(a, 10) !== '<programme') continue;
      e = xml.indexOf('</programme>', p); k = xml.slice(a, e);
      a = /start="(\d{14}[^"]*)/.exec(k); b = /stop="(\d{14}[^"]*)/.exec(k); t = /<title[^>]*>([^<]*)</.exec(k);
      if (a && b && t) aus.push([zeitpunkt(a[1]), zeitpunkt(b[1]), klar(t[1]).replace(/\s+/g, ' ').trim()]);
    }
    return aus.sort(function (x, y) { return x[0] - y[0]; });
  }
  // "Serie – S01E07 – Titel" oder "Serie: Titel". Der Serienname kann selbst einen Doppelpunkt haben: Er ist der längste Anfang, den mehrere Sendungen teilen.
  // Steht die Serie im Katalog, entfällt das Suchen.
  function ausTitel(t, heft, serien) {
    var m = /^(.*?) [–-] S(\d+)E(\d+)(?: [–-] (.*))?$/.exec(t), n, i, p = -1, nimm = -1; if (m) return { serie: m[1], staffel: +m[2], folge: +m[3], titel: m[4] || '', quelle: 'programm' };
    for (n in serien || {}) if (t.indexOf(n + ': ') === 0 && n.length > nimm) nimm = n.length; if (nimm > 0) return { serie: t.slice(0, nimm), titel: t.slice(nimm + 2), quelle: 'programm' };
    while ((p = t.indexOf(': ', p + 1)) >= 0) { n = 0; for (i = 0; i < heft.length; i++) if (heft[i][2] !== t && heft[i][2].indexOf(t.slice(0, p + 2)) === 0) n++; if (nimm < 0 || n > 1) nimm = p; }
    return nimm < 0 ? { serie: t, titel: '', quelle: 'programm' } : { serie: t.slice(0, nimm), titel: t.slice(nimm + 2), quelle: 'programm' };
  }
  // Die Sendung zu einer Zeit. Nahe an einem Wechsel ist nicht sicher, welche der beiden schon zu sehen ist: dann null.
  function sendung(heft, zeit, rand) {
    for (var i = 0; i < heft.length; i++) if (heft[i][0] <= zeit && heft[i][1] > zeit) return zeit - heft[i][0] < rand || heft[i][1] - zeit < rand ? null : heft[i];
    return null;
  }

  // Kurz vor und nach einem Wechsel: Gehören beide Sendungen zur selben Serie, steht wenigstens die fest
  function umgeben(heft, zeit, serien) {
    for (var i = 1, a, b; i < heft.length; i++) if (Math.abs(heft[i][0] - zeit) < 130000) { if (heft[i][0] - heft[i - 1][1] > 60000) return null; a = ausTitel(heft[i - 1][2], heft, serien); b = ausTitel(heft[i][2], heft, serien); return a.serie === b.serie ? { serie: a.serie, staffel: a.staffel === b.staffel ? a.staffel : 0, titel: '', quelle: 'programm' } : null; }
    return null;
  }

  // ---------- Der Katalog ----------
  // k.reihen: { Reihe: { n: Name, st: Staffel, wenn die Datei keine nennt, t: { 'Folge' oder 'Staffel/Folge': Titel } } }
  // k.serien: { Name im Programm: { n: Name, st: Staffel, wenn es nur eine gibt, t: { Folgentitel: [Staffel, Folge] } } } für Sender, deren Dateien nur eine Nummer haben
  // k.sender: { Kennung: { p: Nummer im Programm, n: Name der Serie, wenn das Programm nur den Folgentitel nennt } }   k.programm: Adresse des Programms
  function hat(o, n) { return !!o && Object.prototype.hasOwnProperty.call(o, n); }
  function Folgen(k) { this.k = k || { reihen: {}, sender: {} }; this.heft = {}; }
  Folgen.prototype.kennt = function (id) { return hat(this.k.sender, id); };
  // null: Der Katalog kennt die Datei nicht
  Folgen.prototype.ausDatei = function (cid) {
    var z = cid ? zerlege(cid) : null, r = z && hat(this.k.reihen, z.reihe) ? this.k.reihen[z.reihe] : null, s, t; if (!r) return null;
    s = z.staffel || r.st || 0; t = r.t && (r.t[s + '/' + z.folge] || (!r.st || s === r.st) && r.t[z.folge]) || '';      // ein Titel ohne Staffel gilt nicht für eine andere Staffel
    return { serie: r.n, staffel: s, folge: z.folge, titel: t, quelle: 'datei' };
  };
  // Unbekannte Datei: Das Programm nennt die Serie, die Datei die Folge. Widersprechen sich die beiden, gilt die Datei.
  Folgen.prototype.angabe = function (id, cid, zeit) {
    var a = this.ausDatei(cid), z = cid ? zerlege(cid) : null, h = this.heft[id], name = this.k.sender[id] && this.k.sender[id].n, s, p = null, i, n = 0; if (a) return a;
    if (h) { s = sendung(h, zeit, 120000); if (name) p = { serie: name, titel: s ? s[2] : '', quelle: 'programm' }; else p = s ? ausTitel(s[2], h, this.k.serien) : umgeben(h, zeit, this.k.serien); }
    if (z && z.klar) {
      if (p && p.folge === z.folge && p.staffel === z.staffel && kurz(p.serie) === z.reihe) return p;
      return { serie: p && !name && kurz(p.serie) === z.reihe ? p.serie : lesbar(z.roh), staffel: z.staffel, folge: z.folge, titel: '', quelle: 'datei' };
    }
    if (!p) return null;
    // Zu dieser Serie steht im Katalog, welche Staffel es ist und welche Nummer ein Folgentitel hat
    if (hat(this.k.serien, p.serie)) { s = this.k.serien[p.serie]; p.serie = s.n; if (s.st) p.staffel = s.st; if (hat(s.t, p.titel)) { p.staffel = s.t[p.titel][0]; p.folge = s.t[p.titel][1]; } if (z && z.nummer) { if (p.folge && p.folge !== z.folge) { p.titel = ''; p.staffel = s.st || 0; } if (!hat(s.t, p.titel)) p.titel = ''; p.folge = z.folge; } return p; }
    // Die Nummer der Datei ist nur bei einer Serie eine Folge, nicht bei einem einzelnen Film
    if (z && z.nummer && !p.folge) { for (i = 0; i < h.length; i++) if (h[i][2].indexOf(p.serie + ': ') === 0) n++; if (n > 1) { p.folge = z.folge; p.titel = ''; } }      // ob Titel und Nummer zusammengehören, ist hier nicht belegt
    return !z && p.titel && !p.folge ? this.ausFolgentitel(p) : p;
  };
  // Ohne Datei bleibt nur der Folgentitel aus dem Programm. Kommt er in den Reihen dieses Senders genau einmal vor, stehen Staffel und Folge fest.
  Folgen.prototype.ausFolgentitel = function (p) {
    var k, r, n, m, gut = null, zahl = 0; for (k in this.k.reihen) if (hat(this.k.reihen, k)) { r = this.k.reihen[k]; if (kurz(r.n).indexOf(kurz(p.serie)) !== 0) continue; for (n in r.t || {}) if (r.t[n] === p.titel) { m = n.split('/'); if (gut && gut.serie === r.n && gut.folge === +m[m.length - 1]) { if (m.length > 1 && !gut.staffel) gut.staffel = +m[0]; else if (m.length > 1 && gut.staffel !== +m[0]) zahl++; continue; } zahl++; gut = { serie: r.n, staffel: m.length > 1 ? +m[0] : r.st || 0, folge: +m[m.length - 1], titel: p.titel, quelle: 'programm' }; } }
    return zahl === 1 ? gut : p;
  };
  // Öffnet den verschlüsselten Katalog (ChaCha20 wie in schloss.js): schluessel als 64 Hexzeichen, davor in der Datei zwölf Bytes Nummer. null, wenn er nicht passt
  function auf(hex, ein) {
    var s = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574], x, n = ein.length - 12, t = '', p, r, i, k = [];
    function wort(b, o) { return b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24; }
    function dreh(a, b, c, d) { var q; x[a] = x[a] + x[b] | 0; q = x[d] ^ x[a]; x[d] = q << 16 | q >>> 16; x[c] = x[c] + x[d] | 0; q = x[b] ^ x[c]; x[b] = q << 12 | q >>> 20; x[a] = x[a] + x[b] | 0; q = x[d] ^ x[a]; x[d] = q << 8 | q >>> 24; x[c] = x[c] + x[d] | 0; q = x[b] ^ x[c]; x[b] = q << 7 | q >>> 25; }
    for (i = 0; i < 32; i++) k.push(parseInt(hex.substr(2 * i, 2), 16));
    for (i = 0; i < 8; i++) s.push(wort(k, 4 * i)); s.push(0); for (i = 0; i < 3; i++) s.push(wort(ein, 4 * i));
    for (p = 0; p < n; p += 64) {
      x = s.slice();
      for (r = 0; r < 10; r++) { dreh(0, 4, 8, 12); dreh(1, 5, 9, 13); dreh(2, 6, 10, 14); dreh(3, 7, 11, 15); dreh(0, 5, 10, 15); dreh(1, 6, 11, 12); dreh(2, 7, 8, 13); dreh(3, 4, 9, 14); }
      for (i = 0; i < 64 && p + i < n; i++) t += String.fromCharCode(ein[12 + p + i] ^ (x[i >> 2] + s[i >> 2] | 0) >>> 8 * (i % 4) & 255);
      s[12]++;
    }
    try { r = JSON.parse(t); return r && r.reihen && r.sender ? r : null; } catch (e) { return null; }
  }
  // EineSerie wird zu Eine Serie
  function lesbar(t) { return t.replace(/[_.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim(); }

  Folgen.auf = auf; Folgen.lesbar = lesbar; Folgen.datei = datei; Folgen.zerlege = zerlege; Folgen.dateien = dateien; Folgen.amEnde = amEnde; Folgen.ersteListe = ersteListe; Folgen.programm = programm; Folgen.ausTitel = ausTitel; Folgen.sendung = sendung; Folgen.kurz = kurz;
  fenster.BizimFolgen = Folgen;
})(typeof window === 'undefined' ? typeof globalThis === 'undefined' ? this : globalThis : window);
