/* Das Schloss vor der Senderliste. Im Internet liegt sie nur verschlüsselt, lesbar wird sie erst mit dem Code. ES5.
   Gerechnet wird hier selbst: Das eingebaute crypto.subtle fehlt in Media Station X, weil dessen Seite über http läuft. In alten Fernsehern fehlt es ganz.
   PBKDF2 mit SHA-256 macht aus dem Code einen Schlüssel, ChaCha20 (RFC 8439) öffnet damit die Dateien. Zugeschlossen werden sie beim Bauen. */
(function (fenster) {
  'use strict';
  var RUND = new Int32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  var ANFANG = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Int32Array(64);

  // Ein Block SHA-256: verrechnet die 16 Worte m in den Zustand h
  function block(h, m) {
    var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7], i, x, y, t, u;
    for (i = 0; i < 16; i++) w[i] = m[i];
    for (; i < 64; i++) {
      x = w[i - 15]; y = w[i - 2];
      w[i] = w[i - 16] + w[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) | 0;
    }
    for (i = 0; i < 64; i++) {
      t = k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + RUND[i] + w[i] | 0;
      u = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
      k = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + u | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }

  // PBKDF2 in kleinen Portionen, damit ein langsamer Fernseher dabei nicht einfriert. salz: 16 Bytes, code: höchstens 64 Zeichen
  function ableiten(code, salz, runden, fertig) {
    var innen = new Int32Array(ANFANG), aussen = new Int32Array(ANFANG), p = new Int32Array(16), q = new Int32Array(16), m = new Int32Array(16), h = new Int32Array(8), aus = new Int32Array(8), n = 1, i, z;
    for (i = 0; i < 16; i++) { p[i] = 0x36363636; q[i] = 0x5c5c5c5c; }
    for (i = 0; i < code.length; i++) { z = code.charCodeAt(i) << 24 - 8 * (i % 4); p[i >> 2] ^= z; q[i >> 2] ^= z; }
    block(innen, p); block(aussen, q);
    function eine(laenge) {
      var j; m[15] = laenge; h.set(innen); block(h, m);
      for (j = 0; j < 8; j++) m[j] = h[j]; m[8] = 0x80000000; for (j = 9; j < 15; j++) m[j] = 0; m[15] = 768;
      h.set(aussen); block(h, m);
      for (j = 0; j < 8; j++) { m[j] = h[j]; aus[j] ^= h[j]; }
    }
    for (i = 0; i < 16; i++) m[i >> 2] |= salz[i] << 24 - 8 * (i % 4);
    m[4] = 1; m[5] = 0x80000000; eine(672);
    (function weiter() {
      var ende = new Date().getTime() + 60, j;
      while (n < runden && new Date().getTime() < ende) for (j = 0; j < 200 && n < runden; j++, n++) eine(768);
      if (n < runden) { setTimeout(weiter, 0); return; }
      var b = new Uint8Array(32); for (j = 0; j < 32; j++) b[j] = aus[j >> 2] >>> 24 - 8 * (j % 4);
      fertig(b);
    })();
  }

  // Die ersten zwölf Bytes einer Datei sind ihre Nummer, danach kommt der Inhalt
  function auf(schluessel, ein) {
    var s = new Int32Array(16), x = new Int32Array(16), n = ein.length - 12, aus = new Uint8Array(Math.max(0, n)), p, r, i;
    function wort(b, o) { return b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24; }
    function viertel(a, b, c, d) {
      var t;
      x[a] += x[b]; t = x[d] ^ x[a]; x[d] = t << 16 | t >>> 16; x[c] += x[d]; t = x[b] ^ x[c]; x[b] = t << 12 | t >>> 20;
      x[a] += x[b]; t = x[d] ^ x[a]; x[d] = t << 8 | t >>> 24; x[c] += x[d]; t = x[b] ^ x[c]; x[b] = t << 7 | t >>> 25;
    }
    s[0] = 0x61707865; s[1] = 0x3320646e; s[2] = 0x79622d32; s[3] = 0x6b206574;
    for (i = 0; i < 8; i++) s[4 + i] = wort(schluessel, i * 4);
    for (i = 0; i < 3; i++) s[13 + i] = wort(ein, i * 4);
    for (p = 0; p < n; p += 64) {
      x.set(s);
      for (r = 0; r < 10; r++) {
        viertel(0, 4, 8, 12); viertel(1, 5, 9, 13); viertel(2, 6, 10, 14); viertel(3, 7, 11, 15);
        viertel(0, 5, 10, 15); viertel(1, 6, 11, 12); viertel(2, 7, 8, 13); viertel(3, 4, 9, 14);
      }
      for (i = 0; i < 16; i++) x[i] += s[i];
      for (i = 0; i < 64 && p + i < n; i++) aus[p + i] = ein[12 + p + i] ^ x[i >> 2] >>> 8 * (i % 4);
      s[12]++;
    }
    return aus;
  }

  function text(b) { var t = '', s, i, j; for (i = 0; i < b.length; i = j) { s = ''; for (j = i; j < b.length && j < i + 2048; j++) s += String.fromCharCode(b[j]); t += s; } return t; }
  function ausHex(t) { var b = new Uint8Array(t.length / 2), i; for (i = 0; i < b.length; i++) b[i] = parseInt(t.substr(i * 2, 2), 16); return b; }
  function alsHex(b) { var t = '', i; for (i = 0; i < b.length; i++) t += (b[i] < 16 ? '0' : '') + b[i].toString(16); return t; }

  // Alle Dateien liegen neben den Seiten im Ordner daten
  var ORT = (function () { var s = fenster.document ? fenster.document.getElementsByTagName('script') : [], i, m; for (i = s.length - 1; i >= 0; i--) { m = /^(.*\/)js\/schloss\.js/.exec(s[i].src || ''); if (m) return m[1]; } return ''; })() + 'daten/';
  function hole(datei, bytes, fertig) {
    var x = new XMLHttpRequest(); x.open('GET', ORT + datei, true); if (bytes) x.responseType = 'arraybuffer'; x.timeout = 25000;
    x.onload = function () { fertig(x.status === 200 && (bytes ? x.response : x.responseText) ? bytes ? new Uint8Array(x.response) : x.responseText : null); };
    x.onerror = x.ontimeout = function () { fertig(null); };
    x.send();
  }
  function merke(wert) { try { if (wert) fenster.localStorage.setItem('bizim-schluessel', wert); else fenster.localStorage.removeItem('bizim-schluessel'); } catch (e) { /* ohne Speicher fragt die App beim nächsten Mal wieder */ } }
  function gemerkt() { try { return fenster.localStorage.getItem('bizim-schluessel') || ''; } catch (e) { return ''; } }

  var kopf = null, dateien = null, S = { daten: null };
  // kopf.z enthält für jeden Code einmal den Schlüssel der Dateien, zugeschlossen mit diesem Code. Dahinter steht zur Kontrolle ein festes Wort.
  function passt(d) { for (var i = 0, b; i < kopf.z.length; i++) { b = auf(d, ausHex(kopf.z[i])); if (text(b.subarray(32)) === 'BIZIM-TV') return b.subarray(0, 32); } return null; }

  /* Öffnet die Senderliste mit dem gemerkten Schlüssel oder mit dem Code.
     fertig(stand): 'offen', 'zu' (es braucht einen Code), 'falsch' (diesen Code gibt es nicht), 'netz' (Liste nicht erreichbar) */
  S.oeffne = function (code, fertig) {
    if (S.daten) { fertig('offen'); return; }
    code = String(code || '').replace(/\D/g, '');
    hole('schloss.json?' + Math.floor(new Date().getTime() / 60000), false, function (t) {      // höchstens eine Minute alt
      try { kopf = JSON.parse(t); } catch (e) { kopf = null; }
      if (!kopf) { fertig('netz'); return; }
      var alt = gemerkt(); dateien = alt.length === 64 ? passt(ausHex(alt)) : null;
      if (dateien) { liste(fertig); return; }
      if (!code) { fertig('zu'); return; }
      ableiten(code, ausHex(kopf.s), kopf.r, function (d) {
        dateien = passt(d); if (!dateien) { fertig('falsch'); return; }
        merke(alsHex(d)); liste(fertig);
      });
    });
  };
  function lies(datei, fertig) { hole(datei + '?' + kopf.v, true, function (b) { var j = null; try { j = b && JSON.parse(text(auf(dateien, b))); } catch (e) { j = null; } fertig(j); }); }
  function liste(fertig) { lies('liste.bin', function (j) { S.daten = j; fertig(j ? 'offen' : 'netz'); }); }

  // Die Zeichen einer Gruppe. Danach steht bei jedem Sender in b die Bildadresse.
  S.zeichen = function (gruppe, fertig) {
    if (gruppe.da) { fertig(); return; }
    lies(gruppe.z + '.bin', function (j) { if (j) { gruppe.da = true; for (var k in j) S.daten.sender[k].b = 'data:image/webp;base64,' + j[k]; } fertig(); });
  };
  S.vergiss = function () { merke(''); S.daten = null; };
  S.intern = { ableiten: ableiten, auf: auf, text: text, ausHex: ausHex, alsHex: alsHex };      // für die Prüfung beim Bauen
  fenster.Schloss = S;
})(window);
