/* Was läuft auf den Anime-Sendern? Holt die Auskünfte für folgen.js: vom Spieler, aus den Abspiellisten der Sender und, wenn beides nicht reicht, aus dem Programm. ES5.
   katalog: aus der verschlüsselten Liste. Ohne ihn tut dieses Skript nichts. */
(function (fenster) {
  'use strict';
  var F = fenster.BizimFolgen;
  function jetzt() { return new Date().getTime(); }
  function hole(u, fertig) {
    var x = new XMLHttpRequest(); x.open('GET', u, true); x.timeout = 20000;
    x.onload = function () { fertig(x.status === 200 ? x.responseText : '', x.responseURL || u); };
    x.onerror = x.ontimeout = function () { fertig('', u); };
    x.send();
  }
  // Die Abspielliste. Hat eben noch der eingebaute Spieler dieselbe Adresse geholt, gibt mancher Browser seine gemerkte Antwort nicht her. Mit einem Anhängsel fragt er frisch beim Sender.
  function holeListe(u, fertig) {
    hole(u, function (t, wo) { if (t) fertig(t, wo); else hole(u + (u.indexOf('?') < 0 ? '?' : '&') + 'frisch=' + jetzt(), fertig); });
  }
  // Die Uhr mancher Fernseher geht falsch (frisch.js misst den Unterschied)
  function echt() { return jetzt() + (fenster.BIZIM_UHR || 0); }
  function ganz(a, basis) { try { return new fenster.URL(a, basis).href; } catch (e) { return /^https?:/.test(a) ? a : basis.replace(/[^\/]*([?#].*)?$/, '') + a; } }

  fenster.BizimLaeuft = function (katalog) {
    var f = new F(katalog), listen = {}, wartet = null, naechstes = 0, kachelUhr = null, runde = 0;

    // ---------- Der frische Katalog: Eine Kontrolle bei GitHub prüft ihn mehrmals am Tag und trägt Neues nach. Kommt er nicht, gilt der mitgelieferte. ----------
    function frisch() {
      var x = new XMLHttpRequest(); x.open('GET', katalog.frisch + '?t=' + Math.floor(jetzt() / 1800000), true); x.responseType = 'arraybuffer'; x.timeout = 20000;
      x.onload = function () { var k = x.status === 200 && x.response ? F.auf(katalog.schluessel, new Uint8Array(x.response)) : null; if (k) { for (var n in k) if (n !== 'sender') katalog[n] = k[n]; f.k = katalog; } };
      x.send();
    }
    if (katalog.frisch) { frisch(); setInterval(frisch, 3 * 3600000); }

    // ---------- Das Programm: nur wenn der Katalog eine Datei nicht kennt. Es ist groß, darum höchstens einmal am Tag. ----------
    try { var alt = JSON.parse(fenster.localStorage.getItem('bizim-programm') || 'null'); if (alt && alt.h) f.heft = alt.h; } catch (e) { /* ohne Speicher geht es auch */ }
    function reicht(id) { var h = f.heft[id]; return !!(h && h.length && h[h.length - 1][1] > echt()); }
    function mitProgramm(id, fertig) {
      if (reicht(id) || !katalog.programm) { fertig(); return; }
      if (wartet) { wartet.push(fertig); return; }
      if (jetzt() < naechstes) { fertig(); return; }
      wartet = [fertig]; naechstes = jetzt() + 900000;
      hole(katalog.programm, function (xml) {
        var l = wartet, k, i, h; wartet = null;
        if (xml) { for (k in katalog.sender) { h = F.programm(xml, katalog.sender[k].p); if (h.length) f.heft[k] = h; } try { fenster.localStorage.setItem('bizim-programm', JSON.stringify({ h: f.heft })); } catch (e) { /* dann beim nächsten Mal neu */ } }
        for (i = 0; i < l.length; i++) l[i]();
      });
    }
    function gib(id, cid, fertig) {
      if (f.ausDatei(cid)) { fertig(f.ausDatei(cid)); return; }
      if (reicht(id)) { fertig(f.angabe(id, cid, echt() - 30000)); return; }
      var a = f.angabe(id, cid, echt() - 30000); if (a) fertig(a);
      mitProgramm(id, function () { fertig(f.angabe(id, cid, echt() - 30000)); });
    }

    // Die Abspielliste ist nicht zu lesen: Dann nennt das Programm, was laut Plan läuft
    function nachPlan(id, fertig) { mitProgramm(id, function () { fertig(f.angabe(id, '', echt() - 30000)); }); }

    // ---------- Aus der Abspielliste: die Datei, die jemand sieht, der so viele Sekunden hinter dem Ende liegt ----------
    // Der eingebaute Spieler kann auch weiter zurückliegen. Darum zwei Blicke: Steht an beiden Stellen etwas anderes, ist gerade ein Wechsel und die Antwort '?'.
    function amBild(t) { var a = F.amEnde(t, 18), b = F.amEnde(t, 45); return !a || !b || a === b ? a || b : '?'; }
    // fertig(Datei, true wenn die Liste nicht zu lesen war)
    function sieh(s, id, fertig) {
      var u = s.w[0] && s.w[0].u; if (!u) { fertig('', true); return; }
      function lies(liste, nochmal) {
        holeListe(liste, function (t) {
          var c = t ? amBild(t) : ''; if (c || !nochmal) { if (!c) delete listen[id]; fertig(c, !t); return; }
          delete listen[id]; suche();
        });
      }
      function suche() {
        holeListe(u, function (t, wo) {
          if (!t) { fertig('', true); return; }
          if (t.indexOf('#EXTINF') >= 0) { listen[id] = u; fertig(amBild(t)); return; }
          listen[id] = F.ersteListe(t, wo, ganz); lies(listen[id], false);
        });
      }
      if (listen[id]) lies(listen[id], true); else suche();
    }

    // ---------- Beim Zuschauen ----------
    // zeige(angabe oder null, sender)
    var ich = this; this.blind = false;      // blind: Die Abspielliste war zuletzt nicht zu lesen
    this.beobachte = function (spieler, zeige) {
      var cid = '', wer = '', seit = 0, gesehen = 0, frage = 0, nr = 0, letzte = null;
      // Läuft dieselbe Datei weiter, wird trotzdem alle paar Sekunden neu gezeigt: Der Spieler kann neu gestartet sein oder der Katalog eine Angabe berichtigt haben
      function neu(c, s) {
        if (c === cid && s.i === wer) { if (!c) return; gesehen = jetzt(); }
        else if (!c && s.i === wer && jetzt() - gesehen < 90000) return;      // ein Abschnitt ohne Kennung mittendrin ändert nichts
        else { cid = c; wer = s.i; seit = jetzt(); }
        if (c) gesehen = jetzt(); var meins = c; if (!c) { zeige(null, s); return; }
        // Eine kurze Werbung zwischen zwei Folgen ist keine Sendung: Nur was länger läuft, ist eine Nachfrage im Programm wert
        if (!F.zerlege(c) && !f.ausDatei(c) && jetzt() - seit < 60000) { zeige(null, s); return; }
        gib(s.i, c, function (a) { if (cid === meins && wer === s.i) { letzte = a; zeige(a, s); } });
      }
      spieler.beiAbschnitt = function (adresse, s) { if (s && f.kennt(s.i)) neu(F.datei(adresse), s); };
      setInterval(function () {
        var s = spieler.sender(); if (!s) { cid = wer = ''; return; } if (!f.kennt(s.i)) return;
        if (s.i !== wer && cid) { cid = ''; }
        if (spieler.abschnitt) { neu(F.datei(spieler.abschnitt), s); return; }
        // Spielt der eingebaute Spieler, sagt er nicht, wo er gerade ist. Üblich sind drei Abschnitte hinter dem Ende der Liste.
        if (spieler.weg() !== 'nativ' || jetzt() - frage < (wer === s.i ? 15000 : 3000)) return; frage = jetzt(); var meine = ++nr;
        sieh(s, s.i, function (c, blind) {
          ich.blind = !!blind;
          if (blind && meine === nr && spieler.sender() === s && !spieler.abschnitt) {
            if (cid && wer === s.i && jetzt() - gesehen < 90000) { zeige(letzte, s); return; }
            cid = ''; wer = s.i; nachPlan(s.i, function (a) { if (!cid && wer === s.i && spieler.sender() === s) zeige(a, s); }); return;
          }
          if (meine === nr && spieler.sender() === s && !spieler.abschnitt && c !== '?') neu(c, s); else if (c === '?' && cid && wer === s.i) neu(cid, s);
        });
      }, 3000);
    };

    // ---------- In der Senderliste ----------
    // sender: { Kennung: Sender }, zeige(Kennung, angabe oder null)
    this.kacheln = function (ids, sender, zeige) {
      var meine = ++runde, l = [], i; clearTimeout(kachelUhr); for (i = 0; i < ids.length; i++) if (f.kennt(ids[i])) l.push(ids[i]); if (!l.length) return;
      (function geh(n) {
        if (meine !== runde) return;
        if (n >= l.length) { kachelUhr = setTimeout(function () { geh(0); }, 45000); return; }
        sieh(sender[l[n]], l[n], function (c, blind) { if (meine !== runde) return; if (blind) nachPlan(l[n], function (a) { if (meine === runde) zeige(l[n], a); }); else if (!c) zeige(l[n], null); else if (c !== '?') gib(l[n], c, function (a) { if (meine === runde) zeige(l[n], a); }); geh(n + 1); });
      })(0);
    };
    this.ruhe = function () { runde++; clearTimeout(kachelUhr); };
    this.folgen = f;
  };
})(window);
