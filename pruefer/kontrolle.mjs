// Die Kontrolle der Folgenanzeige. Läuft von selbst bei GitHub (.github/workflows/kontrolle.yml), ohne Rechner und ohne Zutun. Bei jedem Lauf:
//   1. nachsehen, welche Datei jeder Sender gerade wirklich sendet
//   2. mit dem Programm des Senders vergleichen: dieselbe Serie, Staffel, Folge, derselbe Titel?
//   3. bei TVmaze nachschlagen, ob es diese Folge überhaupt gibt
//   4. Neues aufnehmen, wenn es belegt ist, und herausnehmen, was sich widerspricht. Lieber eine Angabe weniger als eine falsche.
// Aufruf: KATALOG_SCHLUESSEL=... node kontrolle.mjs <Ordner mit stand.bin>        Schreibt dort stand.bin, folgen.bin (das liest die App) und stand.txt.
// Das Protokoll eines Laufs kann jeder lesen. Darum stehen dort nur Zahlen, Namen nur mit OFFEN=1.
import { createCipheriv, createHmac } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const w = createContext({}); runInContext(readFileSync(new URL('../js/folgen.js', import.meta.url), 'utf8'), w); const F = w.BizimFolgen;
const STUNDE = 3600000, hat = (o, n) => !!o && Object.prototype.hasOwnProperty.call(o, n);
const hmac = (k, b) => createHmac('sha256', k).update(b).digest();
export const zu = (hex, o) => {
  const k = Buffer.from(hex, 'hex'), b = Buffer.from(JSON.stringify(o).replace(/[\u007f-\uffff]/g, z => '\\u' + z.charCodeAt(0).toString(16).padStart(4, '0'))), n = hmac(hmac(k, 'nummer'), b).subarray(0, 12);
  const c = createCipheriv('chacha20', k, Buffer.concat([Buffer.alloc(4), n])); return Buffer.concat([n, c.update(b), c.final()]);
};
export const auf = (hex, b) => { const c = createCipheriv('chacha20', Buffer.from(hex, 'hex'), Buffer.concat([Buffer.alloc(4), b.subarray(0, 12)])); return JSON.parse(Buffer.concat([c.update(b.subarray(12)), c.final()]).toString()); };
export const neuerStand = () => ({ programm: {}, gesehen: [], reihen: {}, titel: {}, abweichung: {}, sperre: {}, maze: {}, stumm: {}, laeufe: 0 });

// ---------- Der Katalog für die App: die Grundlage, dazu was die Kontrolle gelernt hat, ohne was sie gesperrt hat ----------
export function katalog(g, s) {
  const k = { stand: s.zeit || 0, programm: g.programm, sender: {}, reihen: {}, serien: {} };
  for (const [id, x] of Object.entries(g.sender)) k.sender[id] = { p: x.p, ...(x.n ? { n: x.n } : {}) };
  for (const [r, x] of Object.entries({ ...s.reihen, ...g.reihen })) {
    if (hat(s.sperre, r)) continue; const t = { ...(s.titel[r] || {}), ...(x.t || {}) }; for (const f of Object.keys(t)) if (hat(s.sperre, r + '|' + f)) delete t[f];
    k.reihen[r] = { n: x.n, ...(x.st ? { st: x.st } : {}), t };
  }
  for (const [n, x] of Object.entries(g.serien)) k.serien[n] = { n: x.n, ...(x.st ? { st: x.st } : {}), t: x.t };
  return k;
}

// ---------- Eine Beobachtung bewerten: { id, cid, zeit } ----------
// Gibt { art: 'stimmt' | 'neu' | 'abweichung' | 'widerspruch' | 'offen', text } zurück und trägt Belegtes in den Stand ein
export function bewerte(g, s, b) {
  const k = katalog(g, s), f = new F(k); f.heft = s.programm; const z = F.zerlege(b.cid), a = f.ausDatei(b.cid), heft = s.programm[b.id] || [], x = F.sendung(heft, b.zeit, 180000), name = g.sender[b.id].n, sagt = (art, text) => ({ art, text: `${b.id} ${b.cid}: ${text}` });
  if (!z) return sagt('offen', 'im Dateinamen steht keine Folge');
  const p = !x ? null : name ? { serie: name, titel: x[2] } : F.ausTitel(x[2], heft, g.serien), bek = p && hat(g.serien, p.serie) ? g.serien[p.serie] : null, nr = bek && hat(bek.t, p.titel) ? bek.t[p.titel] : null;
  const m = k.reihen[z.reihe] && (g.reihen[z.reihe]?.m || bek?.m), liste = m && s.maze[m[0]], st = z.staffel || a?.staffel || 0;
  if (liste && !(m[1] === 'alle' ? z.folge <= liste.reduce((n, l) => n + l, 0) : st ? z.folge <= (liste[st - 1] || 0) : z.folge <= Math.max(...liste))) { s.sperre[z.reihe] = b.zeit; return sagt('widerspruch', `Staffel ${st} Folge ${z.folge} gibt es bei TVmaze nicht`); }
  if (!p) return sagt('offen', 'gerade kein eindeutiger Programmpunkt');
  // Der Dateiname nennt die Serie selbst. Steht im Programm eine andere, wird aus diesem Vergleich nichts gelernt.
  if (z.klar && !name && ![a?.serie, F.lesbar(z.roh), z.roh].some(n => n && [p.serie, bek?.n].some(q => q && (F.kurz(q).startsWith(F.kurz(n)) || F.kurz(n).startsWith(F.kurz(q)))))) return sagt('abweichung', `im Programm "${p.serie}"`);
  if (p.folge && z.klar && (p.folge !== z.folge || p.staffel !== z.staffel)) return sagt('abweichung', `im Programm ${p.staffel}/${p.folge}`);
  if (nr && (nr[1] !== z.folge || z.staffel && m?.[1] !== 'alle' && nr[0] !== z.staffel)) return sagt('abweichung', `"${p.titel}" ist Staffel ${nr[0]}, Folge ${nr[1]}`);
  const lang = (z.staffel ? z.staffel + '/' : '') + z.folge, schon = k.reihen[z.reihe]?.t, wo = [st + '/' + z.folge, String(z.folge)].find(f => hat(schon, f)) || lang, stelle = z.reihe + '|' + wo, glatt = t => g.richtig?.[t.trim()] || (t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t).trim();
  if (a) {
    if (!name && !z.klar && F.kurz(a.serie) !== F.kurz(bek ? bek.n : p.serie)) { const n = s.abweichung[z.reihe] = (s.abweichung[z.reihe] || 0) + 1; if (n > 1) s.sperre[z.reihe] = b.zeit; return sagt(n > 1 ? 'widerspruch' : 'abweichung', `angezeigt "${a.serie}", im Programm "${p.serie}"`); }
    if (!p.titel || (name && g.fremd?.includes(p.titel))) return sagt('stimmt', 'Serie passt');
    // Auf manchen Sendern steht die Serie vor dem Titel, auf anderen nicht: beides gilt
    const t = glatt(p.titel), voll = glatt(x[2]); if (a.titel === t || a.titel === voll) { delete s.abweichung[stelle]; return sagt('stimmt', 'Serie, Folge und Titel passen'); }
    if (a.titel) { const n = s.abweichung[stelle]; if (n && n.t === t && b.zeit - n.zeit > 3 * STUNDE) { s.sperre[stelle] = b.zeit; return sagt('widerspruch', `Titel "${a.titel}", im Programm zweimal "${t}"`); } s.abweichung[stelle] = n && n.t === t ? n : { t, zeit: b.zeit }; return sagt('abweichung', `Titel "${a.titel}", im Programm "${t}"`); }
    if (hat(s.sperre, stelle) || Object.values(k.reihen[z.reihe].t).includes(t)) return sagt('abweichung', `"${t}" gehört schon zu einer anderen Folge`);
    (s.titel[z.reihe] ||= {})[wo] = t; return sagt('neu', `Titel "${t}"`);
  }
  // Eine unbekannte Nummerndatei bekommt ihren Namen aus dem Programm: sofort, wenn Titel und Nummer zusammenpassen, sonst nach der zweiten Folge derselben Serie
  if (z.nummer && !hat(s.sperre, z.reihe)) {
    const davor = s.gesehen.find(y => y.id === b.id && y.serie === p.serie && F.zerlege(y.cid)?.reihe === z.reihe && F.zerlege(y.cid).folge !== z.folge), andere = s.gesehen.find(y => y.serie && y.serie !== p.serie && F.zerlege(y.cid)?.reihe === z.reihe);
    b.serie = p.serie; if (andere) { s.sperre[z.reihe] = b.zeit; return sagt('widerspruch', `einmal "${andere.serie}", einmal "${p.serie}"`); }
    if (nr || davor) { s.reihen[z.reihe] = { n: bek ? bek.n : p.serie, ...(nr ? { st: nr[0] } : bek?.st ? { st: bek.st } : {}) }; if (p.titel) (s.titel[z.reihe] ||= {})[wo] = glatt(p.titel); return sagt('neu', `Reihe "${p.serie}"`); }
  }
  return sagt('offen', `noch nicht im Katalog, im Programm "${x[2]}"`);
}

// ---------- Ein Lauf ----------
async function hole(u, art = 'text') { for (let i = 0; ; i++) try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return [await r[art](), r.url]; } catch (e) { if (i > 1) return [null, u]; await new Promise(z => setTimeout(z, 1500)); } }
async function laufe(ordner) {
  const S = process.env.KATALOG_SCHLUESSEL || '', offen = process.env.OFFEN === '1'; if (!/^[0-9a-f]{64}$/.test(S)) throw new Error('KATALOG_SCHLUESSEL fehlt');
  const g = auf(S, readFileSync(new URL('grundlage.bin', import.meta.url))), datei = ordner + '/stand.bin', s = existsSync(datei) ? { ...neuerStand(), ...auf(S, readFileSync(datei)) } : neuerStand(), jetzt = Date.now(), funde = [], alarm = [];
  const stumm = (was, ja, ab = 6, text = 'antwortet seit Stunden nicht') => { s.stumm[was] = ja ? (s.stumm[was] || 0) + 1 : 0; if (s.stumm[was] && s.stumm[was] % 24 === ab) alarm.push(was + ' ' + text); };      // nach so vielen Läufen eine Meldung, danach einmal am Tag
  const [[xml], ...stellen] = await Promise.all([hole(g.programm), ...Object.entries(g.sender).map(async ([id, x]) => {
    const [haupt, wo] = await hole(x.u); if (!haupt) return [id, '']; if (haupt.includes('#EXTINF')) return [id, F.amEnde(haupt, 18)];
    const u = F.ersteListe(haupt, wo, (a, b) => new URL(a, b).href), t = u && (await hole(u))[0]; return [id, t ? F.amEnde(t, 18) : ''];
  })]);
  for (const [id, x] of Object.entries(g.sender)) {
    const neu = xml ? F.programm(xml, x.p) : [], m = new Map((s.programm[id] || []).filter(p => p[1] > jetzt - 21 * 24 * STUNDE && (!neu.length || p[1] <= neu[0][0])).map(p => [p[0], p])); for (const p of neu) m.set(p[0], [...p]);
    s.programm[id] = [...m.values()].sort((a, b) => a[0] - b[0]); stumm('Programm ' + id, !neu.length || neu.at(-1)[1] < jetzt);
  }
  // Wie viele Folgen hat jede Staffel? Einmal in der Woche nachsehen, für neue Serien sofort
  const nummern = [...new Set([...Object.values(g.reihen), ...Object.values(g.serien)].map(x => x.m?.[0]).filter(Boolean))], alt = jetzt - (s.mazeZeit || 0) > 7 * 24 * STUNDE;
  let ganz = true; for (const nr of nummern) if (alt || !s.maze[nr]) { if (Date.now() - jetzt > 120000) { ganz = false; break; }      // der Rest kommt beim nächsten Lauf
    const [l] = await hole(`https://api.tvmaze.com/shows/${nr}/episodes`, 'json'); if (l) { const n = []; for (const e of l) if (e.number) n[e.season - 1] = Math.max(n[e.season - 1] || 0, e.number); s.maze[nr] = Array.from(n, x => x || 0); } else ganz = false; await new Promise(z => setTimeout(z, 300)); }
  if (alt && ganz) s.mazeZeit = jetzt; stumm('TVmaze', !ganz, 12);

  for (const [id, cid] of stellen) { stumm('Sender ' + id, !cid); if (!cid) { funde.push({ art: 'offen', text: id + ': keine Kennung' }); continue; } const b = { id, cid, zeit: jetzt - 30000 }; const f = bewerte(g, s, b); funde.push(f); s.gesehen.push(b); stumm('Abgleich ' + id, !['stimmt', 'neu'].includes(f.art), 12, 'passt seit Stunden nicht zum Programm: ' + f.text); }
  s.gesehen = s.gesehen.slice(-3000); s.zeit = jetzt; s.laeufe++; for (const f of funde) if (f.art === 'widerspruch') alarm.push(f.text);
  const k = katalog(g, s), zahl = a => funde.filter(f => f.art === a).length, aus = zu(S, k); if (!F.auf(S, new Uint8Array(aus))) throw new Error('Die App könnte den Katalog nicht öffnen');
  writeFileSync(datei, zu(S, s)); writeFileSync(ordner + '/folgen.bin', aus);
  const text = `Letzte Kontrolle: ${new Date(jetzt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}\n${stellen.length} Sender geprüft: ${zahl('stimmt')} stimmen, ${zahl('neu')} neu aufgenommen, ${zahl('abweichung')} weichen vom Programm ab, ${zahl('widerspruch')} gesperrt, ${zahl('offen')} offen\nKatalog: ${Object.keys(k.reihen).length} Reihen, ${Object.values(k.reihen).reduce((n, r) => n + Object.keys(r.t).length, 0)} Folgentitel, ${Object.keys(s.sperre).length} gesperrt\n${s.laeufe} Läufe bisher\n`;
  writeFileSync(ordner + '/stand.txt', text); console.log(text); if (offen) console.log(funde.map(f => f.art + ' ' + f.text).join('\n'), '\n', alarm);
  // Schlägt der Lauf fehl, schickt GitHub dem Besitzer eine Mail. Der Stand ist da schon geschrieben.
  if (alarm.length) { console.log(alarm.length + ' Meldung(en), Näheres in stand.bin'); s.alarm = alarm; writeFileSync(datei, zu(S, s)); writeFileSync(ordner + '/alarm', '1'); }
}
if (process.argv[2] && import.meta.url.endsWith('kontrolle.mjs') && /kontrolle\.mjs$/.test(process.argv[1])) await laufe(process.argv[2]);
