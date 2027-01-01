/* Texte der Oberfläche. Bei türkischen Sendern spricht der Spieler Türkisch, bei deutschen Deutsch. ES5. */
window.BIZIM_WORTE = {
  de: {
    startet: function (s) { return s + ' startet'; },
    wartet: function (s) { return s + ' hängt. Das Bild wird neu geladen.'; },
    andere: function () { return 'Die App versucht eine andere Quelle.'; },
    aus: function (s) { return s + ' lässt sich gerade nicht abspielen'; },
    ausHilfe: 'Die App versucht es jede halbe Minute noch einmal. Du kannst auch zum nächsten Sender schalten.',
    netz: 'Keine Internetverbindung',
    netzHilfe: 'Sobald die Verbindung zurück ist, geht es von selbst weiter.',
    tonAus: 'Der Ton ist aus. Mit OK schaltest du ihn ein.',
    sucht: 'Folge wird gesucht', unbekannt: 'Folge gerade nicht bekannt',
    staffel: function (n) { return 'Staffel ' + n; }, folge: function (n) { return 'Folge ' + n; },
    liste: 'Zur Liste', voriger: 'Voriger Sender', naechster: 'Nächster Sender'
  },
  tr: {
    startet: function (s) { return s + ' açılıyor'; },
    wartet: function (s) { return s + ' takıldı. Görüntü yeniden yükleniyor.'; },
    andere: function () { return 'Başka bir kaynak deneniyor.'; },
    aus: function (s) { return s + ' şu anda oynatılamıyor'; },
    ausHilfe: 'Uygulama yarım dakikada bir yeniden dener. İsterseniz sonraki kanala geçebilirsiniz.',
    netz: 'İnternet bağlantısı yok',
    netzHilfe: 'Bağlantı gelince yayın kendiliğinden devam eder.',
    tonAus: 'Ses kapalı. OK tuşuyla açabilirsiniz.',
    sucht: 'Bölüm aranıyor', unbekannt: 'Bölüm şu an bilinmiyor',
    staffel: function (n) { return n + '. sezon'; }, folge: function (n) { return n + '. bölüm'; },
    liste: 'Listeye dön', voriger: 'Önceki kanal', naechster: 'Sonraki kanal'
  }
};
