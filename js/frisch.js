/* Hält die Seite im Fernseher aktuell. Manche Fernseher behalten eine Seite tagelang und zeigen dann eine alte Fassung.
   Beim Start und danach jede Stunde wird nachgesehen, ob eine neuere online steht. Wenn ja, lädt die Seite sich neu, aber nie, während ein Sender läuft. ES5.
   Nebenbei vergleicht das Skript die Uhr des Fernsehers mit der des Servers (BIZIM_UHR, Unterschied in Millisekunden), weil das Programm sonst die falsche Sendung nennt. */
(function (fenster) {
  'use strict';
  var dok = fenster.document, ort = fenster.location, MARKE = /(?:src|href)="((?:js|css)\/[^"]+\?[0-9a-f]+)"/g;
  function zwei(n) { return (n < 10 ? '0' : '') + n; }
  function hier() { var l = dok.querySelectorAll('script[src], link[rel=stylesheet]'), a = [], i, t; for (i = 0; i < l.length; i++) { t = l[i].getAttribute('src') || l[i].getAttribute('href'); if (/^(js|css)\/[^?]+\?[0-9a-f]+$/.test(t)) a.push(t); } return a.sort().join(' '); }
  function stand(t) { var a = [], m; MARKE.lastIndex = 0; while ((m = MARKE.exec(t))) a.push(m[1]); return a.sort().join(' '); }
  function sieh() {
    var x = new XMLHttpRequest(); x.open('GET', ort.pathname + '?t=' + new Date().getTime(), true); x.timeout = 15000;
    x.onload = function () {
      if (x.status !== 200) return;
      var d = Date.parse(x.getResponseHeader('Date') || '') - new Date().getTime(), neu = stand(x.responseText), schon = ''; fenster.BIZIM_UHR = Math.abs(d) > 120000 ? d : 0;
      if (!neu || neu === hier() || fenster.BizimSeite && fenster.BizimSeite.offen()) return;
      // Hilft das Neuladen nicht, bleibt es bei diesem einen Versuch
      try { schon = fenster.sessionStorage.getItem('bizim-neu') || ''; if (schon === neu) return; fenster.sessionStorage.setItem('bizim-neu', neu); if (fenster.sessionStorage.getItem('bizim-neu') !== neu) return; } catch (e) { return; }
      ort.replace(ort.pathname + '?f=' + new Date().getTime() + (/[?&]test/.test(ort.search) ? '&test' : '') + ort.hash);
    };
    x.send();
  }
  // Von wann ist die Seite, die gerade zu sehen ist?
  var d = new Date(dok.lastModified), k = dok.getElementById('stand');
  if (k && d.getTime()) k.appendChild(dok.createTextNode('Stand ' + d.getDate() + '.' + (d.getMonth() + 1) + '., ' + zwei(d.getHours()) + ':' + zwei(d.getMinutes())));
  sieh(); setInterval(sieh, 3600000);
})(window);
