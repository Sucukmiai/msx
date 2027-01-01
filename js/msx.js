/* Verbindet den Spieler mit Media Station X. Aufruf aus der Senderliste: spieler.html?s=KENNUNG. Die Quellen des Senders nennt msx-menue.js auf Anfrage. ES5.
   Tasten kommen hier nie an: Vor, Zurück und die Kanaltasten gehören Media Station X und schalten dort zum Nachbarsender. */
(function (fenster) {
  'use strict';
  var kennung = decodeURIComponent((/[?&]s=([^&]*)/.exec(fenster.location.search) || ['', ''])[1]);
  var flaeche = fenster.document.getElementById('flaeche'), tafel = new fenster.BizimTafel(flaeche), spieler = null, beendet = false;

  function hole(versuch) {
    TVXVideoPlugin.requestInteractionResponse('sender-' + kennung, function (a) {
      if (beendet) return;
      var s = a && a.response || a; if (s && s.data && !s.w) s = s.data;
      if (s && s.w) { if (s.folgen && fenster.BizimLaeuft) new fenster.BizimLaeuft(s.folgen).beobachte(spieler, function (a, x) { tafel.folge(a, x); }); spieler.starte(s); return; }
      if (versuch < 3) { setTimeout(function () { hole(versuch + 1); }, 700); return; }
      TVXVideoPlugin.error('Sender unbekannt: ' + kennung);
    });
  }
  function MsxSpieler() {
    this.init = function () { spieler = new fenster.BizimSpieler(flaeche, function (stand, s) { tafel.sag(stand, s); }); };
    this.ready = function () { hole(1); TVXVideoPlugin.startPlayback(); };
    this.play = function () { spieler.weiter(); };
    this.pause = function () { spieler.halt(); };
    this.stop = function () { beendet = true; spieler.ende(); };
    // Livefernsehen hat keine Länge
    this.getDuration = function () { return 0; };
    this.getPosition = function () { return 0; };
    this.setPosition = function () {};
    this.setVolume = function (n) { spieler.lautstaerke(n); };
    this.getVolume = function () { return spieler.lautstaerke(); };
    this.setMuted = function (b) { spieler.stumm(b); };
    this.isMuted = function () { return spieler.stumm(); };
    this.getSpeed = function () { return 1; };
    this.setSpeed = function () {};
    this.setSize = function () {};
    this.getUpdateData = function () { return { position: 0, duration: 0, speed: 1 }; };
    // Nach dem Aufwachen des Fernsehers ist die alte Verbindung meist tot
    this.handleEvent = function (d) { if (d && (d.event === 'app:resume' || d.event === 'app:awake') && spieler.sender()) spieler.neu(); };
  }
  // Zieht der Rahmen von YouTube die Tasten an sich, gehören sie gleich wieder Media Station X
  setInterval(function () { var a = fenster.document.activeElement; if (a && a.tagName === 'IFRAME') { try { a.blur(); fenster.parent.focus(); } catch (e) { /* egal */ } } }, 700);
  TVXPluginTools.onReady(function () { TVXVideoPlugin.setupPlayer(new MsxSpieler()); TVXVideoPlugin.init(); });
})(window);
