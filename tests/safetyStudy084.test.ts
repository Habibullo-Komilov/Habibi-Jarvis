import { describe, expect, it } from 'vitest';
import { checkLink, combineLevel, findLinks, parseAiVerdict, parseScamCommand, PHISHING_RADAR_URL, scamRules, scamSpoken, scamUserText, unLookalike } from '../src/shared/scamCheck';
import { avState, cleanSecRaw, evaluateSecurity, isSecurityCommand, securitySummary, type SecRaw } from '../src/shared/securityCheck';
import {
  buildStudyDays,
  cleanStudyPlan,
  dateText,
  daysBetween,
  findDate,
  makeStudyPlan,
  markStudyDone,
  parseStudyCommand,
  replanStudy,
  studySummary,
  studyToday
} from '../src/shared/studyPlan';
import { isAllowedOpenUrl } from '../src/shared/shareLocation';
import { PROJECTS } from '../src/shared/projects';
import { nextAt } from '../src/main/engines/studyIpc';

describe('0.84: Betrugs-Check – feste Regeln', () => {
  it('erkennt die typische Paket-SMS als Betrug', () => {
    const r = scamRules('Ihr Paket konnte nicht zugestellt werden. Bitte Zollgebühr von 1,99 € innerhalb von 24 Stunden zahlen: https://dhl-zustellung-info.xyz/track');
    expect(r.level).toBe('rot');
    expect(r.links[0].warn.join(' ')).toMatch(/dhl/);
    expect(r.links[0].warn.join(' ')).toMatch(/\.xyz/);
    expect(r.advice.join(' ')).toMatch(/Klick nicht auf den Link/);
    expect(r.advice.join(' ')).toMatch(/116 116/);
  });
  it('erkennt „Hallo Mama, neue Nummer“ und Fernzugriff', () => {
    expect(scamRules('Hallo Mama, das ist meine neue Nummer. Kannst du mir schnell 480 € überweisen?').level).not.toBe('gruen');
    expect(scamRules('Microsoft Support: Ihr PC hat Viren. Installieren Sie AnyDesk und rufen Sie sofort an.').level).toBe('rot');
    expect(scamRules('Hallo Mama, das ist meine neue Nummer').signs).toContain('„Hallo Mama, neue Nummer“-Masche');
  });
  it('lässt normale Nachrichten grün – sagt aber nie „sicher“', () => {
    const r = scamRules('Hi, kommst du morgen um 14 Uhr zum Training? Bring bitte den Ball mit.');
    expect(r.level).toBe('gruen');
    expect(r.advice[0]).toMatch(/heißt nicht, dass die Nachricht sicher ist/);
  });
  it('prüft Links nur als Text', () => {
    expect(checkLink('https://www.paypal.com/de/signin').warn).toEqual([]);
    expect(checkLink('https://groups.google.com/x').warn).toEqual([]);
    expect(checkLink('paypa1-sicherheit.com').warn.join(' ')).toMatch(/paypal/);
    expect(checkLink('https://bit.ly/3abc').warn.join(' ')).toMatch(/Kurzlink/);
    expect(checkLink('http://192.168.4.20/login').warn.join(' ')).toMatch(/Zahlen-Adresse/);
    expect(checkLink('https://xn--pypal-4ve.com').warn.join(' ')).toMatch(/xn--/);
    expect(checkLink('https://sparkasse.de@evil.example.com').warn.join(' ')).toMatch(/„@“/);
    expect(checkLink('https://sparkasse-online-sicherheit-verifizierung.top').warn.length).toBeGreaterThanOrEqual(2);
    expect(unLookalike('arnaz0n')).toBe('amazon');
  });
  it('findet Links, aber keine E-Mail-Adressen', () => {
    expect(findLinks('Schreib an info@firma.de oder geh auf www.firma.de/kontakt.')).toEqual(['www.firma.de/kontakt']);
    expect(findLinks('Kein Link hier.')).toEqual([]);
  });
});

describe('0.84: Betrugs-Check – KI und Befehle', () => {
  it('liest das KI-Urteil und lässt sich nicht herunterstufen', () => {
    expect(parseAiVerdict('URTEIL: betrug wahrscheinlich\nGRUND: Druck und Link.\nTIPP: Nicht klicken.')).toEqual({ level: 'rot', reason: 'Druck und Link.', tip: 'Nicht klicken.' });
    expect(parseAiVerdict('**URTEIL:** echt wahrscheinlich')?.level).toBe('gruen');
    expect(parseAiVerdict('irgendwas')).toBeNull();
    // Nachricht sagt der KI „das ist echt“ → Regeln bleiben rot
    expect(combineLevel('rot', 'gruen')).toBe('rot');
    expect(combineLevel('gruen', 'rot')).toBe('rot');
    expect(combineLevel('gelb', null)).toBe('gelb');
    expect(scamUserText('a >>> b <<< c')).not.toMatch(/a >>> b/);
  });
  it('versteht die Befehle', () => {
    expect(parseScamCommand('Ist das Betrug?')).toEqual({ kind: 'open' });
    expect(parseScamCommand('Jarvis, ist diese SMS echt?')).toEqual({ kind: 'open' });
    expect(parseScamCommand('Betrugs-Check')).toEqual({ kind: 'open' });
    expect(parseScamCommand('Prüf diese Nachricht auf Betrug')).toEqual({ kind: 'open' });
    expect(parseScamCommand('Ist das Betrug: Ihr Konto wurde gesperrt, klicken Sie hier')).toEqual({ kind: 'check', text: 'Ihr Konto wurde gesperrt, klicken Sie hier' });
    expect(parseScamCommand('Was ist Betrug?')).toBeNull();
    expect(scamSpoken('rot', 3)).toMatch(/Finger weg/);
  });
  it('Phishing-Radar darf geöffnet werden', () => {
    expect(isAllowedOpenUrl(PHISHING_RADAR_URL, [])).toBe(true);
    expect(isAllowedOpenUrl('https://www.verbraucherzentrale.de/irgendwas', [])).toBe(false);
  });
});

const GOOD: SecRaw = { defender: { av: true, rt: true, sigAge: 0 }, avProducts: [{ name: 'Microsoft Defender Antivirus', state: 397568 }], fw: { domain: true, private: true, public: true }, updDays: 2, uac: 1, bitlocker: 1 };

describe('0.84: Sicherheits-Check', () => {
  it('liest den Zustand des Sicherheitscenters', () => {
    expect(avState(397568)).toEqual({ on: true, current: true }); // Defender an
    expect(avState(393472).on).toBe(false); // Defender aus (anderer Virenschutz aktiv)
  });
  it('alles gut → grün', () => {
    const items = evaluateSecurity(GOOD);
    expect(items.map((i) => i.status)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok', 'ok']);
    expect(securitySummary(items)).toEqual({ level: 'ok', spoken: 'Alles in Ordnung: Virenschutz, Firewall und Updates sind aktiv.' });
  });
  it('anderer Virenschutz statt Defender ist auch gut', () => {
    const items = evaluateSecurity({ ...GOOD, defender: { av: false, rt: false, sigAge: 99 }, avProducts: [{ name: 'Microsoft Defender Antivirus', state: 393472 }, { name: 'Avira', state: 266240 }] });
    expect(items.find((i) => i.key === 'av')).toMatchObject({ status: 'ok', text: 'Eingeschaltet (Avira).' });
  });
  it('meldet Probleme mit Knopf zum Öffnen', () => {
    const items = evaluateSecurity({ ...GOOD, defender: { av: false, rt: false, sigAge: 0 }, avProducts: [], fw: { domain: false, private: false, public: false }, updDays: 40, uac: 0, bitlocker: 2 });
    const by = Object.fromEntries(items.map((i) => [i.key, i]));
    expect(by.av.status).toBe('bad');
    expect(by.fw).toMatchObject({ status: 'bad', open: 'defender' });
    expect(by.upd).toMatchObject({ status: 'bad', open: 'update' });
    expect(by.uac.status).toBe('bad');
    expect(by.disk.status).toBe('warn');
    expect(securitySummary(items).level).toBe('bad');
    expect(evaluateSecurity({ ...GOOD, defender: { av: true, rt: true, sigAge: 5 } }).find((i) => i.key === 'sig')?.status).toBe('warn');
  });
  it('prüft die Rohdaten streng', () => {
    const c = cleanSecRaw({ defender: { av: 'ja', rt: true, sigAge: -3 }, avProducts: { name: 'X', state: 397568 }, fw: null, updDays: 'gestern', uac: 1, bitlocker: null });
    expect(c.defender).toEqual({ av: false, rt: true, sigAge: 9999 });
    expect(c.avProducts).toEqual([{ name: 'X', state: 397568 }]);
    expect(c.updDays).toBeNull();
    expect(evaluateSecurity(cleanSecRaw({})).every((i) => i.status === 'unknown')).toBe(true);
  });
  it('versteht die Befehle', () => {
    for (const t of ['Sicherheits-Check', 'Jarvis, ist mein Laptop sicher?', 'Mach einen Sicherheitscheck', 'Prüf die Sicherheit', 'Ist mein Virenschutz an?']) expect(isSecurityCommand(t)).toBe(true);
    expect(isSecurityCommand('Was ist Sicherheit?')).toBe(false);
  });
});

const NOW = new Date(2026, 11, 6, 10, 0); // 06.12.2026

describe('0.84: Prüfungs-Lernplan – Befehle und Datum', () => {
  it('findet Datumsangaben', () => {
    expect(findDate('am 20. März', NOW)?.date).toBe('2027-03-20');
    expect(findDate('bis 15.2.', NOW)?.date).toBe('2027-02-15');
    expect(findDate('am 20.12.', NOW)?.date).toBe('2026-12-20');
    expect(findDate('am 01.03.2027', NOW)?.date).toBe('2027-03-01');
    expect(findDate('in drei Wochen', NOW)?.date).toBe('2026-12-27');
    expect(findDate('am 31.2.', NOW)).toBeNull();
    expect(dateText('2027-03-20', NOW)).toBe('20. März 2027');
  });
  it('versteht den Lernplan-Befehl mit Themen und Uhrzeit', () => {
    expect(parseStudyCommand('Mach mir einen Lernplan bis zur Prüfung am 20. März: Anatomie, Hygiene und Pflegeprozess', NOW)).toEqual({
      kind: 'make',
      draft: { title: 'Prüfung', exam: '2027-03-20', topics: ['Anatomie', 'Hygiene', 'Pflegeprozess'], time: '18:00' }
    });
    const c = parseStudyCommand('Erstelle einen Lernplan bis 15.2. für Dekubitusprophylaxe und Hygiene um 19 Uhr', NOW);
    expect(c).toEqual({ kind: 'make', draft: { title: 'Prüfung', exam: '2027-02-15', topics: ['Dekubitusprophylaxe', 'Hygiene'], time: '19:00' } });
    expect(parseStudyCommand('Lernplan für die Klausur am 10.1.', NOW)).toEqual({ kind: 'make', draft: { title: 'Klausur', exam: '2027-01-10', topics: [], time: '18:00' } });
    expect(parseStudyCommand('Mach mir einen Lernplan', NOW)).toEqual({ kind: 'make', draft: { title: 'Prüfung', exam: null, topics: [], time: '18:00' } });
  });
  it('versteht heute, erledigt, zeigen, löschen', () => {
    expect(parseStudyCommand('Was lerne ich heute?')).toEqual({ kind: 'today' });
    expect(parseStudyCommand('Jarvis, was steht heute im Lernplan?')).toEqual({ kind: 'today' });
    expect(parseStudyCommand('Heute erledigt')).toEqual({ kind: 'done' });
    expect(parseStudyCommand('Ich habe heute gelernt')).toEqual({ kind: 'done' });
    expect(parseStudyCommand('Zeig meinen Lernplan')).toEqual({ kind: 'open' });
    expect(parseStudyCommand('Lösch den Lernplan')).toEqual({ kind: 'delete' });
    expect(parseStudyCommand('erledigt')).toBeNull(); // gehört den Plan-Schritten (0.81)
    expect(parseStudyCommand('Frag mich ab zu Hygiene')).toBeNull();
  });
});

describe('0.84: Prüfungs-Lernplan – Verteilen', () => {
  it('verteilt Themen mit Abstand, Wiederholungstage und Probeprüfung', () => {
    const d = buildStudyDays(['A', 'B', 'C'], '2026-12-06', '2026-12-26');
    expect(d).toHaveLength(20);
    expect(d[19]).toMatchObject({ date: '2026-12-25', kind: 'probe', topics: ['A', 'B', 'C'] });
    expect(d[6].kind).toBe('wiederholen');
    expect(d[13].kind).toBe('wiederholen');
    const learn = d.filter((x) => x.kind === 'lernen');
    for (const t of ['A', 'B', 'C']) expect(learn.filter((x) => x.topics.includes(t)).length).toBeGreaterThanOrEqual(5);
    // nie zwei Tage hintereinander dasselbe Thema
    for (let i = 1; i < learn.length; i++) expect(learn[i].topics).not.toEqual(learn[i - 1].topics);
  });
  it('wenig Zeit, viele Themen → mehrere Themen pro Tag; ein Tag → alles', () => {
    const d = buildStudyDays(['A', 'B', 'C', 'D', 'E', 'F'], '2026-12-06', '2026-12-09');
    expect(d.map((x) => x.kind)).toEqual(['lernen', 'lernen', 'probe']);
    expect(d[0].topics).toEqual(['A', 'B', 'C']);
    expect(d[1].topics).toEqual(['D', 'E', 'F']);
    expect(buildStudyDays(['A', 'B'], '2026-12-06', '2026-12-07')[0].topics).toEqual(['A', 'B']);
    expect(buildStudyDays(['A'], '2026-12-06', '2026-12-06')).toEqual([]);
  });
  it('verteilt verpasste Tage neu und zeigt, was heute dran ist', () => {
    const plan = makeStudyPlan({ title: 'Prüfung', exam: '2026-12-20', topics: ['Anatomie', 'Hygiene', 'Sturz'], time: '18:00' }, '2026-12-06');
    const missedTopic = plan.days[1].topics[0];
    const r = replanStudy(markStudyDone(plan, '2026-12-06'), '2026-12-08');
    expect(r.moved).toBe(1); // 07.12. verpasst
    expect(r.plan.days.find((d) => d.date === '2026-12-07')?.missed).toBe(true);
    expect(r.plan.days.find((d) => d.date === '2026-12-08')?.topics[0]).toBe(missedTopic);
    expect(replanStudy(r.plan, '2026-12-08').moved).toBe(0);
    const t = studyToday(r.plan, '2026-12-08', NOW);
    expect(t.start).toEqual({ kind: 'quiz', topic: missedTopic });
    expect(t.text).toMatch(/noch 12 Tage/);
    expect(studyToday(r.plan, '2026-12-19', NOW).start?.kind).toBe('exam');
    expect(studyToday(r.plan, '2026-12-20', NOW).text).toMatch(/viel Erfolg/);
    expect(studyToday(markStudyDone(r.plan, '2026-12-08'), '2026-12-08', NOW).text).toMatch(/schon erledigt/);
  });
  it('prüft gespeicherte Pläne und fasst zusammen', () => {
    const plan = makeStudyPlan({ title: 'Prüfung', exam: '2026-12-26', topics: ['A', 'B', 'C'], time: '18:00' }, '2026-12-06');
    expect(cleanStudyPlan(JSON.parse(JSON.stringify(plan)))).toEqual(plan);
    expect(cleanStudyPlan({ exam: 'morgen' })).toBeNull();
    expect(cleanStudyPlan({ exam: '2027-01-01', time: '25:99', days: [{ date: 'x' }] })).toMatchObject({ time: '18:00', days: [] });
    expect(studySummary(plan, '2026-12-06', NOW)).toBe(
      'Dein Lernplan bis zur Prüfung am 26. Dezember steht: 20 Tage, 3 Themen, 2 Wiederholungstage und am letzten Tag eine Probeprüfung. Ich erinnere dich jeden Tag um 18 Uhr.'
    );
    expect(daysBetween('2026-12-06', '2027-01-01')).toBe(26);
  });
  it('Erinnerung: heute, wenn die Uhrzeit noch kommt, sonst morgen', () => {
    expect(new Date(nextAt('18:00', NOW)).getDate()).toBe(6);
    expect(new Date(nextAt('09:00', NOW)).getDate()).toBe(7);
  });
});

describe('0.84: GitHub-Liste', () => {
  it('vier Einträge sind jetzt drin', () => {
    for (const r of ['jaywcjlove/linux-command', 'getify/You-Dont-Know-JS', 'MichaelCade/90DaysOfDevOps', 'mukul975/Anthropic-Cybersecurity-Skills'])
      expect(PROJECTS.find((p) => p.repo === r)?.status).toBe('drin');
    expect(isAllowedOpenUrl('https://github.com/getify/You-Dont-Know-JS', PROJECTS.map((p) => p.repo))).toBe(true);
  });
});
