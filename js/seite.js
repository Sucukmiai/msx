/* Die einfache Seite für den Internet-Browser des Fernsehers: oben die Bereiche, links ihre Gruppen, rechts die Sender. ES5.
   Manche Fernseher geben der Seite die Pfeiltasten, andere bewegen damit einen Mauszeiger. Darum geht alles mit beidem und am Handy mit dem Finger. */
(function (fenster) {
  'use strict';
  var dok = fenster.document, S = fenster.Schloss, B = null, W = fenster.BIZIM_WORTE;
  function $(id) { return dok.getElementById(id); }
  function zeit() { return new Date().getTime(); }
  var bereichKasten = $('bereiche'), gruppenKasten = $('gruppen'), wand = $('wand'), kachelKasten = $('kacheln'), spielerKasten = $('spieler'), leiste = $('leiste');
  var bereiche = [], bereichKnoepfe = [], gruppenKnoepfe = [], kacheln = [], bereich = -1, gruppe = -1, offen = '', schmal = false, maus = 0, finger = false, beruehrt = 0, leisteUhr = null, startUhr = null, malUhr = null, bilderUhr = null, spieler = null, tafel = null, laeuft = null;
  var merk = {}; try { merk = JSON.parse(fenster.localStorage.getItem('bizim-seite') || '{}') || {}; } catch (e) { merk = {}; }
  function behalte() { try { fenster.localStorage.setItem('bizim-seite', JSON.stringify(merk)); } catch (e) { /* ohne Speicher geht es auch */ } }

  // ---------- Größe: passt sich an jeden Bildschirm an ----------
  function miss() {
    var b = fenster.innerWidth || 1280, h = fenster.innerHeight || 720; schmal = b < h && b < 900;
    dok.documentElement.style.fontSize = (schmal ? Math.max(13, b / 26) : Math.max(10, Math.min(b / 80, h / 45))) + 'px';
    dok.body.className = (schmal ? 'schmal ' : '') + (maus > 3 ? 'maus zeigt' : finger ? 'finger zeigt' : ''); zeigeBlaettern();
  }
  fenster.onresize = miss; miss();

  // ---------- Finger, Mauszeiger oder Pfeiltasten ----------
  dok.addEventListener('touchstart', function () { beruehrt = zeit(); if (!finger) { finger = true; maus = 0; miss(); } }, false);
  dok.addEventListener('mousemove', function (e) { if (zeit() - beruehrt > 1500) zeigerLauf(e.clientX, e.clientY, zeit()); }, false);      // ein Tippen meldet sich auch als Maus
  dok.addEventListener('mouseover', function (e) { if (e.relatedTarget && e.relatedTarget.tagName === 'IFRAME') { ort = null; zug = null; } }, false);      // wo der Zeiger über dem Rahmen war, weiß die Seite nicht
  dok.addEventListener('keydown', function (e) { if (e.keyCode < 37 || e.keyCode > 40) return; zug = null; merk.pfeile = 0; if (maus || finger) { maus = 0; finger = false; miss(); } }, false);
  // Der Browser im Fernseher behält die Pfeiltasten oft für sich und schiebt damit den Zeiger. Von Hand läuft ein Zeiger auch schräg, mit Pfeiltasten nur genau waagerecht oder senkrecht.
  // Zweimal lang, gerade und ohne Stocken heißt: Es sind Pfeiltasten. Ab da schaltet ein kurzer Druck nach links oder rechts um. Ein langer schiebt den Zeiger wie gewohnt.
  var ort = null, zug = null, zugUhr = null, zielt = 0;
  function zeigerLauf(x, y, t) {
    var a = ort, dx = a ? x - a.x : 0, dy = a ? y - a.y : 0; ort = { x: x, y: y };
    if (a && !dx && !dy) return;      // beim Rollen der Liste meldet sich auch ein ruhender Zeiger
    if (maus < 4 && ++maus > 3) { finger = false; miss(); }
    if (!a) { if (offen) zeigeLeiste(8000); return; }
    if (!zug) zug = { ab: t, n: 0, quer: 0, hoch: 0, weit: 0, schraeg: 0, kurz: !!offen && merk.pfeile > 1 && t - zielt > 4000 };
    zug.bis = t; zug.n++; zug.quer += dx; zug.hoch += Math.abs(dy); zug.weit += Math.abs(dx) + Math.abs(dy); if (dx && dy) zug.schraeg++;
    if (dy || t - zug.ab > 500) zug.kurz = false;
    if (offen && !zug.kurz) { zielt = t; zeigeLeiste(8000); }
    clearTimeout(zugUhr); zugUhr = setTimeout(zugEnde, 260);
  }
  function zugEnde() {
    var z = zug, lang = z ? z.bis - z.ab : 0; zug = null; if (!z) return;
    if (z.schraeg > 1) merk.pfeile = 0;
    else if (!z.schraeg && !(z.quer && z.hoch) && lang > 350 && z.n > lang / 90 && z.weit > 60) merk.pfeile = Math.min(3, (merk.pfeile || 0) + 1);
    if (offen && z.kurz && z.quer) schalte(z.quer > 0 ? 1 : -1);
  }

  function uhr() { var d = new Date(), m = d.getMinutes(); $('uhr').innerHTML = d.getHours() + ':' + (m < 10 ? '0' : '') + m; }
  uhr(); setInterval(uhr, 10000);

  // ---------- Bereiche, Gruppen und Kacheln ----------
  function knopf(text) { var k = dok.createElement('button'); k.appendChild(dok.createTextNode(text)); return k; }
  function baueBereiche() {
    var i, b = null, k;
    for (i = 0; i < B.gruppen.length; i++) {
      if (!b || b.n !== B.gruppen[i].t) { b = { n: B.gruppen[i].t, g: [], zuletzt: i }; bereiche.push(b); }
      b.g.push(i);
    }
    for (i = 0; i < bereiche.length; i++) {
      k = knopf(bereiche[i].n); k.nr = i; bereichKasten.appendChild(k); bereichKnoepfe.push(k);
      k.onclick = function () { zeigeBereich(this.nr); if (!schmal) hinein(); };
    }
  }
  function zeigeBereich(nr) {
    if (nr === bereich) return;
    if (bereichKnoepfe[bereich]) bereichKnoepfe[bereich].className = '';
    bereich = nr; bereichKnoepfe[nr].className = 'gewaehlt'; if (schmal) zeigeHer(bereichKasten, bereichKnoepfe[nr]);
    var g = bereiche[nr].g, i, k; gruppenKasten.innerHTML = ''; gruppenKasten.scrollTop = gruppenKasten.scrollLeft = 0; gruppenKnoepfe = [];
    for (i = 0; i < g.length; i++) {
      k = knopf(B.gruppen[g[i]].n); k.nr = g[i]; gruppenKasten.appendChild(k); gruppenKnoepfe.push(k);
      k.onclick = function () { zeigeGruppe(this.nr); if (!schmal && kacheln[0]) kacheln[0].focus(); };
    }
    $('seite').className = g.length < 2 ? 'eine' : '';
    gruppe = -1; zeigeGruppe(bereiche[nr].zuletzt);
  }
  function gruppenKnopf() { for (var i = 0; i < gruppenKnoepfe.length; i++) if (gruppenKnoepfe[i].nr === gruppe) return gruppenKnoepfe[i]; return null; }
  function zeigeGruppe(nr) {
    if (nr === gruppe) return;
    var k = gruppenKnopf(); if (k) k.className = '';
    gruppe = nr; bereiche[bereich].zuletzt = nr; k = gruppenKnopf(); if (k) { k.className = 'gewaehlt'; if (schmal) zeigeHer(gruppenKasten, k); }
    var g = B.gruppen[nr], i, s, z, b, n, stueck = dok.createDocumentFragment();
    $('titel').innerHTML = ''; $('titel').appendChild(dok.createTextNode(g.n));
    kachelKasten.innerHTML = ''; kacheln = []; wand.scrollTop = 0;
    for (i = 0; i < g.s.length; i++) {
      s = B.sender[g.s[i]]; k = dok.createElement('button'); k.className = 'kachel'; k.kennung = g.s[i]; k.nr = i;
      z = dok.createElement('span'); b = dok.createElement('img'); b.alt = ''; z.appendChild(b);
      n = dok.createElement('b'); n.appendChild(dok.createTextNode(s.n));
      k.appendChild(z); k.appendChild(n); if (laeuft && laeuft.folgen.kennt(g.s[i])) { k.className += ' mitfolge'; k.appendChild(dok.createElement('i')); k.appendChild(dok.createElement('em')); } k.onclick = function () { oeffne(this.kennung); };
      stueck.appendChild(k); kacheln.push(k);
    }
    kachelKasten.appendChild(stueck); zeigeBlaettern(); clearTimeout(bilderUhr);
    S.zeichen(g, function () { if (gruppe === nr) ladeBilder(0); }); zeigeFolgen();
  }
  // Auf den Kacheln der Anime-Sender steht, was dort gerade läuft
  function zeigeFolgen() {
    if (!laeuft) return; if (offen) { laeuft.ruhe(); return; }
    laeuft.kacheln(reihe(), B.sender, function (id, a) {
      for (var i = 0, k; i < kacheln.length; i++) if (kacheln[i].kennung === id) { k = kacheln[i]; k.getElementsByTagName('i')[0].textContent = a ? a.serie : ''; k.getElementsByTagName('em')[0].textContent = a ? fenster.BizimTafel.nummer(a, B.sender[id]) || a.titel : ''; }
    });
  }
  // Zeichen nach und nach zeigen, damit die Pfeiltasten auch auf einem langsamen Fernseher sofort reagieren
  function ladeBilder(ab) {
    clearTimeout(bilderUhr); var i, s;
    for (i = ab; i < Math.min(ab + 24, kacheln.length); i++) { s = B.sender[kacheln[i].kennung]; if (s.b) kacheln[i].getElementsByTagName('img')[0].src = s.b; }
    if (i < kacheln.length) bilderUhr = setTimeout(function () { ladeBilder(i); }, 150);
  }
  function zeigeHer(kasten, k) {
    if (kasten !== wand && (schmal || kasten === bereichKasten)) { kasten.scrollLeft = Math.max(0, k.offsetLeft - 40); return; }      // hier stehen die Knöpfe nebeneinander
    var oben = k.offsetTop, unten = oben + k.offsetHeight, h = kasten.clientHeight, rand = Math.round(k.offsetHeight * 0.35);
    if (oben - rand < kasten.scrollTop) kasten.scrollTop = k === kacheln[0] || k === gruppenKnoepfe[0] ? 0 : Math.max(0, oben - rand); else if (unten + rand > kasten.scrollTop + h) kasten.scrollTop = unten + rand - h;
  }
  // Die Pfeile neben der Überschrift blättern mit dem Mauszeiger durch eine lange Liste
  function zeigeBlaettern() {
    var mehr = wand.scrollHeight - wand.clientHeight;
    $('blaettern').style.display = mehr > 8 && !schmal ? 'block' : 'none';
    $('rauf').className = wand.scrollTop > 4 ? '' : 'aus'; $('runter').className = wand.scrollTop < mehr - 4 ? '' : 'aus';
  }
  function blaettere(r) { wand.scrollTop += r * (wand.clientHeight - (kacheln[0] ? Math.round(kacheln[0].offsetHeight / 2) : 0)); zeigeBlaettern(); }
  $('rauf').onclick = function () { blaettere(-1); }; $('runter').onclick = function () { blaettere(1); }; wand.onscroll = zeigeBlaettern;
  function spalten() { var i = 1; while (i < kacheln.length && kacheln[i].offsetTop === kacheln[0].offsetTop) i++; return i; }
  function geh(kasten, k) { if (k) { k.focus(); zeigeHer(kasten, k); } }
  // Vom Bereich nach unten: in die Gruppen oder gleich zu den Sendern, wenn es nur eine Gruppe gibt
  function hinein() { if (gruppenKnoepfe.length > 1) geh(gruppenKasten, gruppenKnopf()); else geh(wand, kacheln[0]); }

  // ---------- Spieler ----------
  function reihe() { return B.gruppen[gruppe].s; }
  function neben(schritt) { var l = reihe(); return l[(l.indexOf(offen) + schritt + l.length) % l.length]; }
  function feld(id, name, was) { var k = $(id); k.firstChild.textContent = name; k.lastChild.textContent = was; }
  function nenne(id) {
    var s = B.sender[id], w = W[s.s] || W.de; s.i = id; offen = id; merk.sender = id; merk.gruppe = B.gruppen[gruppe].i; behalte();
    feld('voriger', B.sender[neben(-1)].n, w.voriger); feld('zurueck', s.n, w.liste); feld('naechster', B.sender[neben(1)].n, w.naechster);
  }
  function starte() { clearTimeout(startUhr); if (spieler.tonAus) spieler.stumm(false); spieler.starte(B.sender[offen]); zeigeLeiste(5000); }
  // Die Namen wechseln sofort, der Sender startet erst nach dem letzten Druck. So bleibt ein langsamer Fernseher auch beim schnellen Durchschalten flott.
  function schalte(schritt) { nenne(neben(schritt)); zeigeLeiste(5000); clearTimeout(startUhr); startUhr = setTimeout(starte, 250); }
  // Viele klicken doppelt. Nach dem Öffnen und nach dem Schließen zählt ein weiterer Klick darum eine halbe Sekunde lang nicht.
  var eben = 0; function doppelt() { return zeit() - eben < 500; }
  function oeffne(id) {
    if (doppelt()) return; eben = zeit();
    if (!spieler) { tafel = new fenster.BizimTafel($('flaeche')); spieler = new fenster.BizimSpieler($('flaeche'), meldung); if (laeuft) { laeuft.beobachte(spieler, zeigeFolge); setInterval(function () { if (offen && folgeSeit && zeit() - folgeSeit > 2000) zeigeFolge(null, B.sender[offen]); }, 3000); } }
    spielerKasten.style.display = 'block'; $('seite').style.display = 'none';
    // Die Zurück-Taste mancher Fernseher geht im Verlauf zurück. So führt auch sie zur Liste.
    try { if (!offen) fenster.history.pushState({ spieler: 1 }, ''); } catch (e) { /* dann eben ohne */ }
    vollbild(); nenne(id); starte(); zeigeFolgen();
  }
  // Bei Anime-Sendern steht immer etwas oben links: die Folge oder warum sie fehlt. In Klammern steht für die Fehlersuche, womit das Bild läuft und ob die Abspielliste zu lesen war.
  var folgeSeit = 0, folgeVon = '';
  function zeigeFolge(a, s) {
    if (!s || s.i !== offen || !laeuft.folgen.kennt(s.i)) { tafel.folge(a, s); return; }
    if (a) { folgeSeit = 0; folgeVon = s.i; tafel.folge(a, s); return; }
    folgeVon = ''; if (!folgeSeit) folgeSeit = zeit(); var w = W[s.s] || W.de;
    tafel.folge(null, s, zeit() - folgeSeit < 20000 ? w.sucht : w.unbekannt + ' (' + (spieler.weg() || '-') + (laeuft.blind ? ', zu' : '') + ')');
  }
  function meldung(stand, s) {
    tafel.sag(stand, s); if (stand === 'startet' && (!s || folgeVon !== s.i)) { folgeSeit = 0; folgeVon = ''; if (laeuft && s && laeuft.folgen.kennt(s.i)) zeigeFolge(null, s); else tafel.folge(null); }
    // YouTube darf nicht verdeckt werden: Dort rückt das Bild nach oben, solange die Leiste zu sehen ist
    if (stand === 'startet' || stand === 'andere') spielerKasten.className = ''; else if (stand === 'rahmen') { spielerKasten.className = 'youtube'; }
    if (stand === 'laeuft' && spieler.tonAus) tafel.hinweis((W[s.s] || W.de).tonAus);
  }
  function schliesse(schonZurueck) {
    if (!offen) return; var id = offen; offen = ''; eben = zeit(); clearTimeout(startUhr);
    spieler.ende(); tafel.weg(); folgeSeit = 0; folgeVon = ''; tafel.folge(null); leisteWeg(); zeigeFolgen();
    spielerKasten.style.display = 'none'; $('seite').style.display = 'block';
    geh(wand, kacheln[reihe().indexOf(id)]);
    if (!schonZurueck) try { selbst = zeit(); fenster.history.back(); } catch (e) { /* egal */ }
  }
  function zeigeLeiste(dauer) { leiste.className = 'an'; $('flaeche').className = 'mitleiste'; clearTimeout(leisteUhr); leisteUhr = setTimeout(leisteWeg, dauer); }
  function leisteWeg() { clearTimeout(leisteUhr); leiste.className = ''; $('flaeche').className = ''; }
  // Der Browser im Fernseher zeigt oben oft eine Adresszeile. Im Vollbild ist sie weg.
  var AMRECHNER = /^(localhost|127\.0\.0\.1)$/.test(fenster.location.hostname);
  function vollbild() {
    var d = dok.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen || d.webkitRequestFullScreen || d.mozRequestFullScreen;
    if (AMRECHNER || !f || dok.fullscreenElement || dok.webkitFullscreenElement) return;
    try { var p = f.call(d); if (p && p['catch']) p['catch'](function () {}); } catch (e) { /* dann ohne Vollbild */ }
  }
  // Holt die Zurück-Taste den Fernseher aus dem Vollbild, führt sie damit auch zur Liste. Ältere Browser melden das unter dem Namen mit webkit.
  // Endet das Vollbild gleich nach dem Start, war es keine Taste. Dann läuft der Sender ohne Vollbild weiter.
  var vollSeit = 0;
  function vollbildWechsel() {
    if (dok.fullscreenElement || dok.webkitFullscreenElement) { vollSeit = vollSeit || zeit(); return; }
    var lang = vollSeit ? zeit() - vollSeit : 0; vollSeit = 0; if (offen && lang > 2000) schliesse();
  }
  dok.addEventListener('fullscreenchange', vollbildWechsel, false); dok.addEventListener('webkitfullscreenchange', vollbildWechsel, false);
  // Der Schritt zurück, den die Seite selbst macht, meldet sich mit Verspätung. Er darf keinen Sender schließen, der inzwischen offen ist.
  var selbst = 0; fenster.addEventListener('popstate', function () { var eigener = zeit() - selbst < 1500; selbst = 0; if (offen && !eigener) schliesse(true); });
  $('zurueck').onclick = function () { schliesse(); }; $('voriger').onclick = function () { schalte(-1); }; $('naechster').onclick = function () { schalte(1); };
  function hier() { if (spieler.tonAus) { spieler.stumm(false); tafel.weg(); } zeigeLeiste(5000); }
  // Mit dem Zeiger schaltet auch ein Klick ins Bild um: im rechten Drittel weiter, im linken zurück. Darum darf er unten rechts stehen bleiben, ob die Leiste gerade zu sehen ist oder nicht.
  // Über dem Rahmen von YouTube kommt kein Klick bei der Seite an. Dort bleibt die Leiste als schmaler Streifen stehen (seite.css).
  $('flaeche').onclick = function (e) { if (doppelt()) return; var wo = maus > 3 ? e.clientX / fenster.innerWidth : 0.5; if (wo > 2 / 3) schalte(1); else if (wo < 1 / 3) schalte(-1); else hier(); };
  // Das Rad einer Funkmaus: ein Dreh, ein Sender
  var rad = 0; dok.addEventListener('wheel', function (e) { var t = zeit(), neu = t - rad > 400; rad = t; if (offen && neu && e.deltaY) schalte(e.deltaY > 0 ? 1 : -1); }, false);
  // Der Rahmen von YouTube kann die Tasten an sich ziehen. Dann holt die Seite sie zurück.
  setInterval(function () { if (offen && dok.activeElement && dok.activeElement.tagName === 'IFRAME') { try { dok.activeElement.blur(); fenster.focus(); } catch (e) { /* egal */ } } }, 700);

  // ---------- Fernbedienung ----------
  var TASTE = { 37: 'links', 38: 'hoch', 39: 'rechts', 40: 'runter', 13: 'ok', 8: 'zurueck', 27: 'zurueck', 461: 'zurueck', 10009: 'zurueck', 166: 'zurueck', 33: 'plus', 34: 'minus', 427: 'plus', 428: 'minus', 425: 'plus', 424: 'minus', 176: 'plus', 177: 'minus', 417: 'plus', 412: 'minus', 404: 'plus', 403: 'minus', 406: 'zurueck', 413: 'zurueck' };
  var NAME = { ArrowLeft: 'links', ArrowUp: 'hoch', ArrowRight: 'rechts', ArrowDown: 'runter', Enter: 'ok', GoBack: 'zurueck', BrowserBack: 'zurueck', Escape: 'zurueck', Backspace: 'zurueck', ChannelUp: 'plus', ChannelDown: 'minus', MediaTrackNext: 'plus', MediaTrackPrevious: 'minus', MediaFastForward: 'plus', MediaRewind: 'minus', ColorF1Green: 'plus', ColorF0Red: 'minus', ColorF3Blue: 'zurueck', MediaStop: 'zurueck' };
  // Reicht der Fernseher statt der Pfeiltasten nur die Ziffern weiter, liegen sie wie auf dem Ziffernblock: 4 zurück, 6 weiter, 5 zeigt die Leiste, 0 führt zur Liste
  var ZIFFER = { 4: 'minus', 6: 'plus', 5: 'ok', 0: 'zurueck' };
  function spaeter(was) { clearTimeout(malUhr); malUhr = setTimeout(was, 180); }      // erst malen, wenn der Daumen ruht
  dok.addEventListener('keydown', function (e) {
    var c = e.keyCode, t = NAME[e.key] || TASTE[c] || (offen && ZIFFER[c >= 96 && c <= 105 ? c - 96 : c - 48]); if (!t || !B) return;
    if (offen) {
      e.preventDefault();
      if (t === 'zurueck') schliesse();
      else if (t === 'rechts' || t === 'plus') schalte(1);
      else if (t === 'links' || t === 'minus') schalte(-1);
      else hier();
      return;
    }
    if (t === 'ok' || t === 'zurueck') return;      // OK drückt den Knopf, auf dem man steht. Zurück gehört in der Liste dem Fernseher.
    e.preventDefault();
    var wo = dok.activeElement, i, n;
    if (wo && wo.className.indexOf('kachel') >= 0) {
      i = wo.nr; n = spalten();
      if (t === 'links' && i % n === 0) { if (gruppenKnoepfe.length > 1) geh(gruppenKasten, gruppenKnopf()); return; }
      if (t === 'hoch' && i < n) { geh(bereichKasten, bereichKnoepfe[bereich]); return; }
      if (t === 'links') i--;
      else if (t === 'rechts') i++;
      else if (t === 'hoch') i -= n;
      else if (t === 'runter') i = i + n >= kacheln.length && Math.floor(i / n) < Math.floor((kacheln.length - 1) / n) ? kacheln.length - 1 : i + n;
      else i = t === 'plus' ? Math.max(0, i - 3 * n) : Math.min(kacheln.length - 1, i + 3 * n);
      geh(wand, kacheln[i]); return;
    }
    i = bereichKnoepfe.indexOf(wo);
    if (i >= 0) {
      if (t === 'runter') { clearTimeout(malUhr); zeigeBereich(i); hinein(); return; }
      n = t === 'rechts' ? i + 1 : t === 'links' ? i - 1 : i;
      if (n !== i && bereichKnoepfe[n]) { geh(bereichKasten, bereichKnoepfe[n]); spaeter(function () { zeigeBereich(n); }); }
      return;
    }
    i = gruppenKnoepfe.indexOf(wo); if (i < 0) { hinein(); return; }
    if (t === 'rechts') { clearTimeout(malUhr); zeigeGruppe(wo.nr); geh(wand, kacheln[0]); return; }
    if (t === 'hoch' && i === 0) { geh(bereichKasten, bereichKnoepfe[bereich]); return; }
    n = t === 'runter' || t === 'minus' ? i + 1 : t === 'hoch' || t === 'plus' ? i - 1 : i;
    if (n !== i && gruppenKnoepfe[n]) { geh(gruppenKasten, gruppenKnoepfe[n]); spaeter(function () { if (gruppenKnoepfe[n]) zeigeGruppe(gruppenKnoepfe[n].nr); }); }
  }, false);

  // ---------- Hinter der Tür geht es dort los, wo man zuletzt war ----------
  fenster.BizimTuer(function () {
    B = S.daten; if (B.folgen && fenster.BizimLaeuft) laeuft = new fenster.BizimLaeuft(B.folgen); $('seite').style.display = 'block'; baueBereiche();
    var b0 = 0, i, j; for (i = 0; i < bereiche.length; i++) for (j = 0; j < bereiche[i].g.length; j++) if (B.gruppen[bereiche[i].g[j]].i === merk.gruppe) { b0 = i; bereiche[i].zuletzt = bereiche[i].g[j]; }
    zeigeBereich(b0); geh(wand, kacheln[Math.max(0, reihe().indexOf(merk.sender))]);
  });
  fenster.BizimSeite = { spieler: function () { return spieler; }, offen: function () { return offen; }, gruppe: function () { return gruppe; } };
})(window);
