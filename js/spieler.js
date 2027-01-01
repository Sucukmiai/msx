/* Bizim TV Panasonic: der Spieler.
   Geschrieben in der alten JavaScript-Fassung ES5, weil der Browser im Fernseher älter sein kann.
   Benutzt von spieler.html (Media Station X) und index.html (Internet-Browser des Fernsehers).

   Ein Sender hat einen oder mehrere Wege zum Bild:
     { u: Adresse, l: 1, h: 1, m: 480, g: 1 }  Senderliste (HLS). l: sehr lange Liste, h: nur mit dem eingebauten Spieler lesbar, m: höchstens so viele Bildzeilen,
                                         g: der Sender schickt regelmäßig ein Bild doppelt, bildtakt.js gleicht das aus
     { y: Kanal }                        Livesendung eines YouTube-Kanals im offiziellen Rahmen von YouTube
     { v: Video }                        eine bestimmte Livesendung auf YouTube, ebenfalls im offiziellen Rahmen
     { p: Kanal }                        die Liste der Livesendungen eines YouTube-Kanals, gespielt wird die neueste, wenn sie live ist
     { a: Adresse, f: [Felder] }         der Sender nennt seine Adresse auf Anfrage selbst. Sie gilt nur einige Stunden, darum fragt der Spieler bei jedem Start neu.
   Reihenfolge: eingebautes HLS des Fernsehers, dann hls.js, dann der nächste Weg. Bei sehr langen Listen zuerst hls.js, weil es sie kürzen kann, und bei g, weil nur dort der Bildtakt auszugleichen ist. */
(function (fenster) {
  'use strict';
  var dok = fenster.document, SICHER = fenster.location.protocol === 'https:';
  var HIER = (function () { var s = dok.getElementsByTagName('script'), i, m; for (i = s.length - 1; i >= 0; i--) { m = /^(.*\/)spieler\.js/.exec(s[i].src || ''); if (m) return m[1]; } return 'js/'; })();
  // Am eigenen Rechner (Testserver) immer ohne Ton, auf dem Fernseher immer mit Ton
  var STUMM = /^(localhost|127\.0\.0\.1)$/.test(fenster.location.hostname) && !/[?&]ton=1/.test(fenster.location.search);

  // ---------- Merkzettel: Womit lief ein Sender beim letzten Mal? Spart beim nächsten Mal den vergeblichen Versuch. ----------
  var merke = { ok: 0, nein: 0, h: {}, n: {}, y: {} }, TAG = 86400000;
  try { var alt = JSON.parse(fenster.localStorage.getItem('bizim-spieler') || 'null'); if (alt && alt.h && alt.n && alt.y) merke = alt; } catch (e) { /* ohne Speicher geht es auch */ }
  function behalte() { try { fenster.localStorage.setItem('bizim-spieler', JSON.stringify(merke)); } catch (e) { /* ohne Speicher geht es auch */ } }

  // ---------- Kürzen: Manche Sender führen in ihrer Liste zwei bis 24 Stunden. Ein Fernseher rechnet daran sekundenlang, gebraucht wird nur das Ende. ----------
  function kuerze(t, behalten) {
    if (t.indexOf('#EXTM3U') < 0 || t.indexOf('#EXT-X-STREAM-INF') >= 0 || t.indexOf('#EXT-X-ENDLIST') >= 0) return t;
    var erster = t.indexOf('#EXTINF'), p = t.length, n, v;
    if (erster < 0) return t;
    for (n = 0; n < behalten; n++) { p = t.lastIndexOf('#EXTINF', p - 1); if (p <= erster) return t; }
    // Zeilen, die direkt vor dem Bildstück stehen und dazugehören (Uhrzeit, Bruch, Schlüssel), bleiben dabei
    while (p > 0) { v = t.lastIndexOf('\n', p - 2) + 1; if (v === p || t.charAt(v) !== '#' || t.substr(v, 7) === '#EXTINF') break; p = v; }
    function zaehle(was, ab) { var z = 0, i = t.indexOf(was, ab); while (i >= 0 && i < p) { z++; i = t.indexOf(was, i + was.length); } return z; }
    function letzteZeile(was) { var i = t.lastIndexOf(was, p - 1); return i < 0 ? '' : t.slice(i, t.indexOf('\n', i) + 1); }
    var weg = zaehle('#EXTINF', erster), brueche = zaehle('#EXT-X-DISCONTINUITY\n', 0) + zaehle('#EXT-X-DISCONTINUITY\r', 0), folge = 0, bruchfolge = 0, kopf = [], zeilen = t.slice(0, erster).split(/\r?\n/), i, z;
    for (i = 0; i < zeilen.length; i++) {
      z = zeilen[i];
      if (z.indexOf('#EXT-X-MEDIA-SEQUENCE:') === 0) folge = parseInt(z.slice(22), 10) || 0;
      else if (z.indexOf('#EXT-X-DISCONTINUITY-SEQUENCE:') === 0) bruchfolge = parseInt(z.slice(30), 10) || 0;
      else if (z.charAt(0) === '#' && !/^#EXT-X-(DISCONTINUITY|KEY|MAP|PROGRAM-DATE-TIME|PLAYLIST-TYPE|START|DATERANGE)/.test(z)) kopf.push(z);
    }
    kopf.push('#EXT-X-MEDIA-SEQUENCE:' + (folge + weg), '#EXT-X-DISCONTINUITY-SEQUENCE:' + (bruchfolge + brueche));
    return kopf.join('\n') + '\n' + letzteZeile('#EXT-X-KEY:') + letzteZeile('#EXT-X-MAP:') + t.slice(p);
  }

  // ---------- Was hls.js benutzt und sehr alten Browsern fehlt ----------
  (function () {
    function da(o, n, f) { if (!o[n]) o[n] = f; }
    da(Object, 'assign', function (z) { for (var i = 1; i < arguments.length; i++) for (var k in arguments[i]) if (Object.prototype.hasOwnProperty.call(arguments[i], k)) z[k] = arguments[i][k]; return z; });
    da(Object, 'entries', function (o) { return Object.keys(o).map(function (k) { return [k, o[k]]; }); });
    da(Object, 'values', function (o) { return Object.keys(o).map(function (k) { return o[k]; }); });
    da(Array, 'from', function (l, f) { var a = [], i; if (l.forEach && l.length === undefined) l.forEach(function (x) { a.push(x); }); else for (i = 0; i < l.length; i++) a.push(l[i]); return f ? a.map(f) : a; });
    da(Array.prototype, 'includes', function (x) { return this.indexOf(x) >= 0; });
    da(Array.prototype, 'find', function (f) { for (var i = 0; i < this.length; i++) if (f(this[i], i, this)) return this[i]; });
    da(String.prototype, 'includes', function (x) { return this.indexOf(x) >= 0; });
    da(String.prototype, 'startsWith', function (x, i) { return this.substr(i || 0, x.length) === x; });
    da(Number, 'isFinite', function (x) { return typeof x === 'number' && isFinite(x); });
    da(Number, 'isInteger', function (x) { return Number.isFinite(x) && Math.floor(x) === x; });
    da(Number, 'isSafeInteger', function (x) { return Number.isInteger(x) && Math.abs(x) <= 9007199254740991; });
    da(Number, 'MAX_SAFE_INTEGER', 9007199254740991);
  })();

  // ---------- hls.js erst laden, wenn es gebraucht wird ----------
  var hlsWarten = null;
  function mitHls(fertig) {
    if (fenster.Hls) { fertig(fenster.Hls); return; }
    if (hlsWarten) { hlsWarten.push(fertig); return; }
    hlsWarten = [fertig];
    var s = dok.createElement('script');
    function sag() { var l = hlsWarten; hlsWarten = null; for (var i = 0; i < l.length; i++) l[i](fenster.Hls || null); }
    s.src = HIER + 'hls.min.js'; s.onload = s.onerror = sag;
    dok.getElementsByTagName('head')[0].appendChild(s);
  }
  function hatMse() { var M = fenster.MediaSource || fenster.WebKitMediaSource; try { return !!(M && M.isTypeSupported && M.isTypeSupported('video/mp4; codecs="avc1.42E01E,mp4a.40.2"')); } catch (e) { return false; } }

  function eigenerLader(Hls) {
    var Basis = Hls.DefaultConfig.loader;
    function Lader(einstellung) { Basis.call(this, einstellung); this.einstellung = einstellung; this.zweiter = null; }
    Lader.prototype = Object.create(Basis.prototype); Lader.prototype.constructor = Lader;
    Lader.prototype.load = function (was, wie, rueck) {
      var ich = this, neu = {}, k;
      for (k in rueck) neu[k] = rueck[k];
      neu.onSuccess = function (antwort, stand, wovon, netz) {
        if (typeof antwort.data === 'string') antwort.data = kuerze(antwort.data, 24);
        // Kam die Antwort erst beim zweiten Mal, zählt deren Messung. Sonst hielte hls.js die Leitung für zu langsam und wählte das kleinste Bild.
        if (ich.zweiter && ich.stats && stand !== ich.stats) for (var s in stand) ich.stats[s] = stand[s];
        rueck.onSuccess(antwort, stand, wovon, netz);
      };
      // Hat eben noch der eingebaute Spieler dieselbe Adresse geholt, reicht der Browser seine gemerkte Antwort weiter. Ihr fehlt der Freigabe-Vermerk
      // und hls.js darf sie nicht lesen (Fehler ohne Nummer). Mit einem Anhängsel an der Adresse fragt er noch einmal frisch beim Sender.
      neu.onError = function (fehler, wovon, netz, stand) {
        if (fehler.code || ich.zweiter || fenster.navigator.onLine === false) { rueck.onError(fehler, wovon, netz, stand); return; }
        var frisch = {}, j; for (j in was) frisch[j] = was[j];
        frisch.url = was.url + (was.url.indexOf('?') < 0 ? '?' : '&') + 'frisch=' + new Date().getTime();
        ich.zweiter = new Basis(ich.einstellung); ich.zweiter.load(frisch, wie, neu);
      };
      Basis.prototype.load.call(this, was, wie, neu);
    };
    Lader.prototype.abort = function () { if (this.zweiter) this.zweiter.abort(); Basis.prototype.abort.call(this); };
    Lader.prototype.destroy = function () { if (this.zweiter) this.zweiter.destroy(); this.zweiter = null; Basis.prototype.destroy.call(this); };
    return Lader;
  }

  // ---------- Sender, die ihre Adresse auf Anfrage nennen: w.f sagt, aus welchen Feldern der Antwort sie besteht ----------
  function frage(w, gut, schlecht) {
    var x = new XMLHttpRequest();
    x.open('GET', w.a, true); x.timeout = 8000;
    x.onload = function () {
      var u = '', i, j, k;
      try { for (i = 0; i < w.f.length; i++) { j = JSON.parse(x.responseText); k = w.f[i].split('.'); while (k.length) j = j[k.shift()]; u += j; } } catch (e) { u = ''; }
      if (/^https?:/.test(u)) gut(u); else schlecht();
    };
    x.onerror = x.ontimeout = schlecht;
    x.send();
    return x;
  }

  /* wo:    Kasten, in dem das Bild erscheint
     melde: function (stand, sender) mit stand = 'startet', 'laeuft', 'wartet', 'andere', 'rahmen' (YouTube zeigt sich selbst), 'aus', 'netz' */
  function BizimSpieler(wo, melde) {
    var ich = this, video = dok.createElement('video'), rahmenPlatz = dok.createElement('div');
    video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', ''); video.setAttribute('preload', 'auto');
    video.className = 'bild'; rahmenPlatz.className = 'rahmen'; rahmenPlatz.style.display = 'none';
    wo.appendChild(video); wo.appendChild(rahmenPlatz);
    if (STUMM) video.muted = true;

    var sender = null, plan = [], stelle = -1, lauf = 0, hls = null, anfrage = null, rahmen = null, rahmenHoert = null;
    var uhr = null, seit = 0, zuletzt = 0, stillSeit = 0, spielt = false, angehalten = false, pausenBeginn = 0, neustarts = [], geholfen = 0, spaeter = null, direktTot = false, laut = 100, stumm = STUMM;
    this.video = video; this.verlauf = []; this.takt = null;
    // abschnitt: Adresse des Videoabschnitts, der gerade zu sehen ist, so wie sie in der Liste steht (nach dem Laden trägt hls.js in url das Ziel der Weiterleitung ein). Sie verrät bei manchen Sendern die Folge (folgen.js). Leer, solange hls.js nicht spielt.
    this.abschnitt = ''; this.beiAbschnitt = null;

    function jetzt() { return new Date().getTime(); }
    function notiere(t) { ich.verlauf.push(t); if (ich.verlauf.length > 40) ich.verlauf.shift(); }
    function sag(stand) { if (melde) melde(stand, sender); }

    // Alle Versuche der Reihe nach, aus den Wegen des Senders
    function planeVersuche(s) {
      var nativ = video.canPlayType && video.canPlayType('application/vnd.apple.mpegurl') !== '', mse = hatMse(), aus = [], i, w, reihe, kannHls;
      for (i = 0; i < s.w.length; i++) {
        w = s.w[i];
        if (w.y || w.v || w.p) { aus.push({ art: 'yt', w: w }); continue; }
        if (w.a) { aus.push({ art: 'frage', w: w }); continue; }
        kannHls = mse && !w.h && !(SICHER && w.u.indexOf('http:') === 0);
        reihe = [];
        if (nativ) reihe.push({ art: 'nativ', w: w });
        if (kannHls) reihe.push({ art: 'hls', w: w });
        // Der eingebaute Spieler konnte hier noch nie etwas oder scheiterte bei diesem Sender: gleich mit hls.js anfangen
        if (reihe.length === 2 && !merke.n[s.i] && (w.l || w.m || w.g || merke.h[s.i] || (merke.nein > 1 && !merke.ok))) reihe.reverse();
        aus = aus.concat(reihe);
      }
      // Manche Fernseher verschweigen, dass sie HLS können. Darum am Ende doch noch den eingebauten Spieler probieren.
      if (!nativ) for (i = 0; i < s.w.length; i++) if (s.w[i].u) aus.push({ art: 'nativ', w: s.w[i] });
      // Zweimal hintereinander half hier nur YouTube: damit anfangen. Nach drei Tagen bekommt das direkte Signal wieder eine Chance.
      var y = merke.y[s.i];
      if (y && y.n > 1 && jetzt() - y.t < 3 * TAG) aus = aus.filter(function (v) { return v.art === 'yt'; }).concat(aus.filter(function (v) { return v.art !== 'yt'; }));
      if (BizimSpieler.nur) aus = aus.filter(function (v) { return v.art === BizimSpieler.nur; });      // nur für die Prüfseiten
      return aus;
    }

    function raeumeAuf() {
      lauf++; ich.abschnitt = ''; ich.takt = null; clearInterval(uhr); uhr = null; clearTimeout(spaeter); spaeter = null;
      if (anfrage) { try { anfrage.abort(); } catch (e) { /* egal */ } anfrage = null; }
      if (hls) { try { hls.destroy(); } catch (e) { /* egal */ } hls = null; }
      if (rahmenHoert) { fenster.removeEventListener('message', rahmenHoert); rahmenHoert = null; }
      if (rahmen) { rahmenPlatz.innerHTML = ''; rahmenPlatz.style.display = 'none'; rahmen = null; }
      video.onerror = video.onended = video.onloadedmetadata = null;
      if (video.getAttribute('src') || video.src) { try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* egal */ } }
      video.style.visibility = '';
    }

    function spieleAb() {
      var p; try { p = video.play(); } catch (e) { return; }
      if (p && p['catch']) p['catch'](function (f) {
        // Ohne Tastendruck verbieten manche Browser den Ton. Dann erst einmal ohne Ton, statt gar nichts zu zeigen.
        if (f && f.name === 'NotAllowedError' && !video.muted) { video.muted = true; ich.tonAus = true; try { var q = video.play(); if (q && q['catch']) q['catch'](function () {}); } catch (e) { /* egal */ } }
      });
    }

    function weiter(grund) {
      var v = plan[stelle];
      if (v && v.art !== 'yt') direktTot = true;
      notiere((v ? v.art : '-') + ': ' + grund);
      if (stelle + 1 < plan.length) { if (stelle >= 0) sag('andere'); versuche(stelle + 1); return; }
      raeumeAuf(); spielt = false;
      sag(fenster.navigator.onLine === false ? 'netz' : 'aus');
      // Vielleicht ist das Bild gleich wieder da: alle 30 Sekunden noch einmal von vorn
      spaeter = setTimeout(function () { if (sender) { stelle = -1; versuche(0); } }, 30000);
    }

    // Lief das Bild schon, liegt es meist an der Leitung: erst denselben Weg neu öffnen, nach dem dritten Mal den nächsten nehmen
    function nochmal(grund) {
      var t = jetzt(), i, frisch = [];
      for (i = 0; i < neustarts.length; i++) if (t - neustarts[i] < 300000) frisch.push(neustarts[i]);
      neustarts = frisch;
      if (spielt && neustarts.length < 3) { neustarts.push(t); notiere('neu geöffnet: ' + grund); sag('wartet'); versuche(stelle); return; }
      weiter(grund);
    }

    function gelungen() {
      if (spielt) return;
      spielt = true; var v = plan[stelle];
      notiere(v.art + ': spielt nach ' + ((jetzt() - seit) / 1000).toFixed(1) + ' s');
      var davor = stelle && plan[stelle - 1].w === v.w ? plan[stelle - 1].art : '';
      // Mitzählen, wie oft hintereinander das direkte Signal ausfiel und YouTube einsprang. Jeder Fehlschlag zählt nur einmal, auch wenn YouTube später neu geöffnet wird.
      if (v.art !== 'yt') { if (merke.y[sender.i]) { delete merke.y[sender.i]; behalte(); } }
      else if (direktTot) { direktTot = false; merke.y[sender.i] = { n: (merke.y[sender.i] && merke.y[sender.i].n || 0) + 1, t: jetzt() }; behalte(); }
      if (v.art === 'nativ') { merke.ok++; if (davor === 'hls') { merke.n[sender.i] = 1; delete merke.h[sender.i]; } behalte(); }
      if (v.art === 'hls' && davor === 'nativ') { merke.nein++; merke.h[sender.i] = 1; delete merke.n[sender.i]; behalte(); }
      sag('laeuft');
    }

    // Wächter: Kommt nach dem Start ein Bild? Bleibt es später stehen?
    function wache(frist) {
      var meiner = lauf, schritte = 0; zuletzt = 0; stillSeit = jetzt(); geholfen = 0;
      uhr = setInterval(function () {
        if (meiner !== lauf || angehalten) return;
        var t = jetzt(), z = video.currentTime || 0, d = z - zuletzt;
        if (d > 0.05 || d < -0.05) {
          zuletzt = z; stillSeit = t;
          // Ein großer Sprung ist nur das Springen ans Live-Ende. Erst wenn die Zeit in kleinen Schritten läuft, ist ein Bild da.
          if (d > 0 && d < 3 && ++schritte > 1) { if (!spielt) gelungen(); else if (geholfen) sag('laeuft'); geholfen = 0; }
          return;
        }
        if (!spielt) { if (t - seit > frist) weiter('kein Bild nach ' + Math.round(frist / 1000) + ' s'); return; }
        if (hls && !geholfen && t - stillSeit > 7000) { geholfen = 1; sag('wartet'); try { hls.startLoad(); } catch (e) { /* egal */ } }
        if (t - stillSeit > (hls ? 16000 : 12000)) nochmal('Bild steht');
      }, 400);
    }

    function nativ(u) {
      var meiner = lauf;
      video.onerror = function () { if (meiner === lauf) nochmal('Fehler ' + (video.error ? video.error.code : '')); };
      video.onended = function () { if (meiner === lauf) nochmal('Ende der Liste'); };
      video.onloadedmetadata = function () {
        // Manche Fernseher fangen bei einer langen Liste vorn an. Live ist hinten.
        try { var s = video.seekable; if (s && s.length) { var e = s.end(s.length - 1); if (isFinite(e) && e - video.currentTime > 90) video.currentTime = e - 20; } } catch (x) { /* dann eben von dort */ }
        schalteSpurenAus();
      };
      video.src = u; spieleAb(); wache(12000);
    }

    function schalteSpurenAus() { try { var l = video.textTracks, i; for (i = 0; l && i < l.length; i++) l[i].mode = 'disabled'; } catch (e) { /* keine Untertitel */ } }

    function ueberHls(w) {
      var meiner = lauf;
      wache(20000);      // hls.js muss auf einem Fernseher erst geladen werden
      mitHls(function (Hls) {
        if (meiner !== lauf) return;
        if (!Hls || !Hls.isSupported()) { weiter('hls.js geht hier nicht'); return; }
        var rettung = 0, hoechstens = w.m || 1120;
        hls = new Hls({
          startPosition: -1, maxBufferLength: 20, maxMaxBufferLength: 36, maxBufferSize: 28000000, backBufferLength: 6, liveSyncDurationCount: 3, liveMaxLatencyDurationCount: 12,
          maxBufferHole: 0.6, nudgeMaxRetry: 8, abrEwmaDefaultEstimate: 3000000, loader: eigenerLader(Hls),
          enableWebVTT: false, enableIMSC1: false, enableCEA708Captions: false, renderTextTracksNatively: false
        });
        if (BizimSpieler.sparsam) { hls.config.maxBufferLength = 5; hls.config.startLevel = 0; hls.autoLevelCapping = 0; }      // nur für die Prüfseiten
        var E = Hls.Events;
        hls.on(E.MANIFEST_PARSED, function () {
          // Mehr als Full HD schafft der eingebaute Bildteil alter Fernseher über diesen Weg oft nicht
          var l = hls.levels, i, grenze = -1; for (i = 0; i < l.length; i++) if (!l[i].height || l[i].height <= hoechstens) grenze = i;
          if (grenze >= 0 && grenze < l.length - 1 && !BizimSpieler.sparsam) hls.autoLevelCapping = grenze;
          spieleAb();
        });
        hls.on(E.SUBTITLE_TRACKS_UPDATED, function () { hls.subtitleDisplay = false; hls.subtitleTrack = -1; });
        hls.on(E.ERROR, function (_, f) {
          if (meiner !== lauf || !f.fatal) return;
          if (f.type === Hls.ErrorTypes.MEDIA_ERROR && rettung < 3) { rettung++; if (rettung === 2) hls.swapAudioCodec(); hls.recoverMediaError(); spieleAb(); return; }
          nochmal(f.details || 'Fehler');
        });
        hls.on(E.FRAG_CHANGED, function (_, d) { if (meiner !== lauf || !d.frag) return; ich.abschnitt = d.frag.relurl || d.frag.url || ''; if (ich.beiAbschnitt) ich.beiAbschnitt(ich.abschnitt, sender); });
        if (w.g && fenster.BizimTakt && !BizimSpieler.ohneTakt) gleicheAus(hls, E);
        hls.attachMedia(video); hls.loadSource(w.u);
      });
    }

    // Bevor hls.js einen Videoabschnitt an den Browser gibt, nimmt der Bildtakt die doppelten Bilder heraus
    function gleicheAus(h, E) {
      var takt = ich.takt = new fenster.BizimTakt(), weiterSagen = h.trigger, kaputt = false;
      h.trigger = function (was, d) {
        if (was === E.BUFFER_APPENDING && !kaputt && d.type === 'video' && !d.part && d.data) {
          try { if (d.frag.sn === 'initSegment' || !istAbschnitt(d.data)) takt.anfang(d.data); else d.data = takt.stueck(d.data, d.frag.cc); }
          catch (e) { kaputt = true; notiere('Bildtakt: ' + e); }      // dann eben wie gesendet
        }
        return weiterSagen.apply(h, arguments);
      };
    }
    function istAbschnitt(d) { return d[4] === 0x6d && d[5] === 0x6f && d[6] === 0x6f && d[7] === 0x66; }      // "moof"

    // Der offizielle Rahmen von YouTube. Er steht von Anfang an sichtbar da und wird von nichts verdeckt.
    function ueberYoutube(w) {
      var meiner = lauf, f = dok.createElement('iframe'), stand = null, z0 = null, zeit = 0, gehoert = false, gestupst = false, spruenge = 0, sendung = '', alteSendung = '', altLaeuft = false, angekuendigt = 0, ortung = fenster.location.protocol + '//' + fenster.location.host;
      function befehl(o) { try { f.contentWindow.postMessage(JSON.stringify(o), '*'); } catch (e) { /* noch nicht da */ } }
      rahmen = { live: false, sag: function (func, args) { befehl({ event: 'command', func: func, args: args || [] }); } };
      function andereSendung(grund) { alteSendung = sendung; z0 = null; angekuendigt = 0; stillSeit = jetzt(); if (w.p && spruenge < 5) { spruenge++; altLaeuft = true; rahmen.sag('nextVideo'); } else weiter(grund); }
      rahmenHoert = function (e) {
        if (e.source !== f.contentWindow || typeof e.data !== 'string') return;
        var j; try { j = JSON.parse(e.data); } catch (x) { return; }
        gehoert = true;
        if (j.event === 'onError') { weiter('YouTube ' + (typeof j.info === 'object' ? '' : j.info)); return; }
        var i = j.info; if (!i || typeof i !== 'object') return;
        if (i.videoData && i.videoData.errorCode) { weiter('YouTube ' + i.videoData.errorCode); return; }
        // Eine alte Aufzeichnung ist kein Fernsehen. In der Liste der Livesendungen steht die laufende Sendung manchmal etwas weiter hinten.
        // Die allererste Meldung nennt jede Sendung "nicht live". Verlässlich ist die Angabe erst, wenn ein Bild läuft.
        var d = i.videoData || {};
        if (d.video_id) sendung = d.video_id;
        if (d.video_id && d.video_id !== alteSendung) altLaeuft = false;
        // Auch eine erst angekündigte Sendung heißt bei YouTube "live". Ihr fehlt aber noch der Datenstrom.
        if (d.video_id) angekuendigt = d.isLive === true && d.isManifestless === false ? angekuendigt || jetzt() : 0;
        if (j.event === 'infoDelivery' && (typeof i.playerState === 'number' ? i.playerState : stand) === 1 && d.isLive === false && d.title && d.video_id !== alteSendung) {
          if (spielt) { alteSendung = sendung; nochmal('YouTube: Sendung zu Ende'); return; }
          if (typeof i.playerState === 'number') stand = i.playerState;
          andereSendung('YouTube zeigt nur eine Aufzeichnung'); return;
        }
        if (altLaeuft) return;
        if (typeof i.playerState === 'number' && i.playerState !== stand) { stand = i.playerState; if (stand === 1) rahmen.sag('unloadModule', ['captions']); if (stand === 0 && spielt) nochmal('YouTube zu Ende'); }
        if (typeof i.currentTime === 'number') {
          // Solange die Zeit läuft, ist etwas zu sehen. Vor der Sendung ist das Werbung, manchmal minutenlang: YouTube nennt den Stand dabei weiter "nicht gestartet".
          // Wer den Rahmen dann neu lädt, bekommt die Werbung von vorn und kommt nie bei der Sendung an.
          if (i.currentTime !== zeit) { zeit = i.currentTime; stillSeit = jetzt(); }
          if (z0 === null || i.currentTime < z0) z0 = i.currentTime;
          if (stand === 1 && i.currentTime > z0 + 0.4) gelungen();
        }
        // Nach Werbung oder einer Pause macht YouTube dort weiter, wo die Sendung vorher war. Einmal ans Live-Ende springen, wenn der Kanal das Spulen erlaubt.
        var p = i.progressState;
        if (p && stand === 1 && !rahmen.live && p.allowSeeking && p.ingestionTime && p.seekableEnd - p.current > 30) { rahmen.live = true; rahmen.sag('seekTo', [p.seekableEnd, true]); }
      };
      fenster.addEventListener('message', rahmenHoert);
      f.setAttribute('allow', 'autoplay; encrypted-media; fullscreen'); f.setAttribute('frameborder', '0'); f.setAttribute('allowfullscreen', ''); f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');      // YouTube will wissen, welche Seite den Rahmen zeigt
      // Bewusst nicht youtube-nocookie.com: Dort erinnert sich YouTube an nichts und zeigt bei jedem Umschalten neue Werbung. Hier kommt sie nur ab und zu.
      f.src = 'https://www.youtube.com/embed/' + (w.v ? w.v + '?' : w.p ? 'videoseries?list=UULV' + w.p.slice(2) + '&' : 'live_stream?channel=' + w.y + '&') + 'autoplay=1&playsinline=1&rel=0&controls=0&disablekb=1&fs=0&iv_load_policy=3&enablejsapi=1' + (stumm ? '&mute=1' : '') + '&origin=' + encodeURIComponent(ortung);
      f.onload = function () { befehl({ event: 'listening', id: 1, channel: 'widget' }); };
      video.style.visibility = 'hidden'; rahmenPlatz.innerHTML = ''; rahmenPlatz.appendChild(f); rahmenPlatz.style.display = 'block';
      stillSeit = jetzt(); sag('rahmen');
      uhr = setInterval(function () {
        if (meiner !== lauf || angehalten) return;
        var still = jetzt() - stillSeit;
        if (!gehoert) befehl({ event: 'listening', id: 1, channel: 'widget' });
        if (!spielt && !gestupst && still > 6000 && (stand === 2 || stand === 5 || stand === -1)) { gestupst = true; rahmen.sag('playVideo'); }
        if (!spielt && angekuendigt && stand !== 1 && stand !== 3 && still > 6000 && jetzt() - angekuendigt > 15000) { andereSendung('YouTube: Sendung erst angekündigt'); return; }
        if (!spielt && still > 30000 && (stand !== 1 || altLaeuft)) { weiter('YouTube startet nicht'); return; }
        if (spielt && still > (stand === 3 ? 40000 : 20000)) nochmal('YouTube steht');
      }, 500);
    }

    function versuche(nr) {
      raeumeAuf(); stelle = nr; seit = jetzt(); spielt = false; angehalten = false; if (!nr) direktTot = false;
      var v = plan[nr], meiner = lauf;
      notiere(v.art + ': Versuch');
      if (v.art === 'nativ') nativ(v.w.u);
      else if (v.art === 'hls') ueberHls(v.w);
      else if (v.art === 'yt') ueberYoutube(v.w);
      else anfrage = frage(v.w, function (u) { if (meiner === lauf) { anfrage = null; nativ(u); } }, function () { if (meiner === lauf) { anfrage = null; weiter('keine Auskunft'); } });
    }

    this.starte = function (s) { sender = s; neustarts = []; ich.verlauf = []; ich.tonAus = false; stelle = -1; spielt = false; plan = planeVersuche(s); sag('startet'); versuche(0); };
    this.neu = function () { if (sender) ich.starte(sender); };
    this.ende = function () { sender = null; raeumeAuf(); };
    this.halt = function () { if (angehalten) return; angehalten = true; pausenBeginn = jetzt(); if (rahmen) rahmen.sag('pauseVideo'); else video.pause(); };
    // Nach einer längeren Pause geht es live weiter und nicht dort, wo angehalten wurde
    this.weiter = function () { if (!angehalten) return; angehalten = false; stillSeit = seit = jetzt(); if (rahmen) { rahmen.live = false; rahmen.sag('playVideo'); } else if (jetzt() - pausenBeginn > 25000) versuche(stelle); else spieleAb(); };
    this.angehalten = function () { return angehalten; };
    this.laeuft = function () { return spielt; };
    this.sender = function () { return sender; };
    this.weg = function () { return plan[stelle] ? plan[stelle].art : ''; };
    this.lautstaerke = function (n) { if (n === undefined) return laut; laut = n; video.volume = Math.max(0, Math.min(1, n / 100)); if (rahmen) rahmen.sag('setVolume', [n]); return laut; };
    this.stumm = function (b) { if (b === undefined) return stumm; stumm = STUMM || !!b; video.muted = stumm; if (!stumm) ich.tonAus = false; if (rahmen) rahmen.sag(stumm ? 'mute' : 'unMute'); return stumm; };
  }

  BizimSpieler.kuerze = kuerze;
  fenster.BizimSpieler = BizimSpieler;
})(window);
