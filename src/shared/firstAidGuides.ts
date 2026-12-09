// 0.99 (Phase 4, Punkte 4+11): Erste-Hilfe-Anleitungen als Schritt-Karten – reine Daten + Logik (testbar).
// Aufbau je Anleitung: Anzeichen erkennen → Sofortmaßnahmen Schritt für Schritt → wen anrufen → was beobachten.
// Medizinisch knapp und korrekt nach Standard-Erste-Hilfe; KEINE Dosierungen als Anweisung.
// Jarvis ersetzt NIE den Notruf: Bei Lebensgefahr immer zuerst die 112. Die Anleitungen ersetzen keine Ausbildung.

export type FirstAidGroup = 'Herz/Kreislauf' | 'Atmung' | 'Diabetes' | 'Verletzung' | 'Sonstiges';

export interface FirstAidStep {
  title: string;
  text: string;
  /** Kurzer Satz zum Vorlesen (Sprachführung) */
  voice: string;
}

export interface FirstAidGuide {
  id: string;
  title: string;
  icon: string;
  group: FirstAidGroup;
  /** Immer zuerst sichtbar: „112 anrufen“ bzw. bei leichteren Fällen der richtige Anruf */
  warnFirst: string;
  /** Anzeichen erkennen */
  signs: string[];
  steps: FirstAidStep[];
  /** Wen anrufen (112 / Arzt / Notdienst 116117 / Giftnotruf) */
  call: string;
  /** Was danach beobachten */
  observe: string[];
  /** Wichtige Warnung (was NICHT tun) */
  danger?: string;
  /** Suchwörter für die Textsuche „Was ist passiert?“ */
  keywords: string[];
}

export const FIRST_AID_GUIDE_HINT =
  'Diese Anleitung ersetzt keine Ausbildung und keine ärztliche Hilfe. Bei Lebensgefahr immer zuerst die 112 anrufen und den Anweisungen der Leitstelle folgen.';

const S112: FirstAidStep = {
  title: '112 anrufen',
  text: 'Rufe die 112 an oder lass jemanden anrufen. Sag: Wo ist es passiert? Was ist passiert? Wie viele Betroffene? Lege nicht auf – die Leitstelle stellt Rückfragen und leitet dich an.',
  voice: 'Ruf jetzt die 112 an, oder lass jemanden anrufen. Lege nicht auf. Die Leitstelle leitet dich an.'
};

export const FIRST_AID_GUIDES: FirstAidGuide[] = [
  {
    id: 'herzinfarkt',
    title: 'Herzinfarkt',
    icon: '❤',
    group: 'Herz/Kreislauf',
    warnFirst: '112 anrufen',
    signs: ['Starker Druck oder Schmerz in der Brust, oft ausstrahlend in Arm, Hals, Kiefer oder Oberbauch', 'Atemnot, kalter Schweiß, Blässe, Übelkeit', 'Bei Frauen oft auch nur Übelkeit, Atemnot oder Oberbauchschmerz'],
    steps: [
      S112,
      { title: 'Hinsetzen, Oberkörper hoch', text: 'Person hinsetzen oder mit erhöhtem Oberkörper lagern. Enge Kleidung öffnen. Nicht laufen lassen, keine Anstrengung.', voice: 'Setz die Person hin, Oberkörper hoch. Enge Kleidung öffnen. Keine Anstrengung.' },
      { title: 'Nicht allein lassen', text: 'Bei der Person bleiben, ruhig sprechen, beruhigen. Medikamente nur, wenn die Person sie selbst hat und die Leitstelle oder ein Arzt es sagt – keine Dosierungsanweisung von Jarvis.', voice: 'Bleib bei der Person und sprich ruhig mit ihr.' },
      { title: 'Bereit sein für Wiederbelebung', text: 'Wird die Person bewusstlos und atmet nicht normal: sofort Herzdruckmassage (Anleitung „Reanimation“). AED holen lassen, falls vorhanden.', voice: 'Wird sie bewusstlos und atmet nicht normal: sofort Herzdruckmassage. Lass einen AED holen.' }
    ],
    call: '112 sofort – bei jedem Verdacht. Nicht erst abwarten, ob es besser wird.',
    observe: ['Atmung und Bewusstsein laufend prüfen', 'Schmerz verändert sich? Der Leitstelle sagen', 'Bis der Rettungsdienst da ist bei der Person bleiben'],
    danger: 'Nicht selbst ins Krankenhaus fahren. Keine Anstrengung, kein Essen, kein Trinken als „Beruhigung“.',
    keywords: ['herz', 'brustschmerz', 'brust', 'druck', 'infarkt', 'arm schmerz']
  },
  {
    id: 'schlaganfall',
    title: 'Schlaganfall (FAST-Test)',
    icon: '🧠',
    group: 'Herz/Kreislauf',
    warnFirst: '112 anrufen',
    signs: ['Ein Mundwinkel hängt, eine Gesichtshälfte wirkt schief', 'Ein Arm kann nicht gehoben werden oder sinkt ab', 'Sprache verwaschen oder unverständlich', 'Plötzlicher Schwindel, Sehstörung oder stärkster Kopfschmerz'],
    steps: [
      S112,
      { title: 'FAST-Test: Gesicht (Face)', text: 'Bitte die Person zu lächeln. Hängt ein Mundwinkel oder wirkt eine Seite schief?', voice: 'FAST-Test. Erstens Gesicht: Bitte die Person zu lächeln. Hängt ein Mundwinkel?' },
      { title: 'FAST-Test: Arme (Arms)', text: 'Beide Arme nach vorn heben und halten. Sinkt ein Arm ab oder kann nicht gehoben werden?', voice: 'Zweitens Arme: Beide Arme heben. Sinkt ein Arm ab?' },
      { title: 'FAST-Test: Sprache (Speech)', text: 'Einen einfachen Satz nachsprechen lassen, z. B. „Heute ist ein schöner Tag“. Klingt die Sprache verwaschen oder falsch?', voice: 'Drittens Sprache: Einen einfachen Satz nachsprechen lassen. Klingt es verwaschen?' },
      { title: 'FAST-Test: Zeit (Time)', text: 'Sofort die Uhrzeit merken, wann die Zeichen begonnen haben – das hilft im Krankenhaus. Nicht abwarten: Jede Minute zählt.', voice: 'Viertens Zeit: Merk dir die Uhrzeit, wann es begonnen hat. Jede Minute zählt.' },
      { title: 'Ruhig lagern', text: 'Person ruhig lagern, Oberkörper leicht erhöht. Nichts zu essen oder trinken geben. Bei Bewusstlosigkeit: stabile Seitenlage (Anleitung „Bewusstlosigkeit“).', voice: 'Lager die Person ruhig, Oberkörper leicht hoch. Nichts zu essen oder trinken geben.' }
    ],
    call: '112 sofort bei einem FAST-Zeichen – auch wenn es wieder besser wird.',
    observe: ['Beginn-Zeit der Zeichen notieren und dem Rettungsdienst sagen', 'Bewusstsein und Atmung prüfen', 'Veränderungen der Leitstelle melden'],
    danger: 'Kein Essen, kein Trinken, keine Medikamente ohne ärztliche Anweisung. Nicht abwarten.',
    keywords: ['schlaganfall', 'fast', 'mundwinkel', 'sprache', 'lähmung', 'gesicht schief']
  },
  {
    id: 'bewusstlosigkeit',
    title: 'Bewusstlosigkeit + stabile Seitenlage',
    icon: '🛌',
    group: 'Herz/Kreislauf',
    warnFirst: '112 anrufen',
    signs: ['Person reagiert nicht auf Ansprechen und sanftes Rütteln an den Schultern', 'Atmet aber normal (Brust hebt und senkt sich regelmäßig)'],
    steps: [
      S112,
      { title: 'Prüfen: Reaktion und Atmung', text: 'Laut ansprechen, sanft an den Schultern rütteln. Atmung prüfen: Brust beobachten, höchstens 10 Sekunden. Atmet die Person nicht normal → Anleitung „Reanimation“.', voice: 'Sprich die Person laut an und rüttle sanft. Prüfe die Atmung. Atmet sie nicht normal, beginne die Wiederbelebung.' },
      { title: 'Stabile Seitenlage: Arm anwinkeln', text: 'Den nahen Arm der Person angewinkelt nach oben legen, Handfläche nach oben. Den fernen Arm über die Brust legen, Hand an die nahe Wange.', voice: 'Stabile Seitenlage: Nahen Arm angewinkelt nach oben. Fernen Arm über die Brust, Hand an die Wange.' },
      { title: 'Stabile Seitenlage: Drehen', text: 'Das ferne Bein anwinkeln und die Person zu dir herüber auf die Seite drehen. Oberes Bein im rechten Winkel ablegen. Kopf leicht nach hinten neigen, Mund nach unten öffnen, damit Erbrochenes abfließen kann.', voice: 'Drehe die Person zu dir auf die Seite. Kopf leicht nach hinten, Mund nach unten.' },
      { title: 'Warm halten und prüfen', text: 'Person zudecken (Decke/Jacke). Atmung immer wieder prüfen, bis der Rettungsdienst da ist.', voice: 'Decke die Person zu. Prüfe die Atmung immer wieder.' }
    ],
    call: '112 sofort. Bei nicht normaler Atmung: Wiederbelebung beginnen.',
    observe: ['Atmung laufend kontrollieren', 'Hört die normale Atmung auf: sofort Herzdruckmassage', 'Veränderungen der Leitstelle sagen'],
    danger: 'Nichts in den Mund geben. Nicht aufrichten oder aufsetzen.',
    keywords: ['bewusstlos', 'seitenlage', 'ohnmacht', 'reagiert nicht', 'kollaps']
  },
  {
    id: 'reanimation',
    title: 'Reanimation (Wiederbelebung)',
    icon: '💓',
    group: 'Herz/Kreislauf',
    warnFirst: '112 anrufen',
    signs: ['Person bewusstlos und atmet nicht oder nicht normal (nur Schnappatmung)', 'Kein normaler Puls tastbar / keine Lebenszeichen'],
    steps: [
      S112,
      { title: 'AED holen lassen', text: 'Jemanden schicken: Defibrillator (AED) holen und einschalten – das Gerät spricht und leitet an. Die Herzdruckmassage nur unterbrechen, wenn das Gerät es sagt.', voice: 'Lass einen AED holen und einschalten. Das Gerät leitet dich an.' },
      { title: 'Drücken: Mitte der Brust', text: 'Person auf harter Unterlage auf dem Rücken. Handballen in die Mitte der Brust, Arme gestreckt. Etwa 5 bis 6 Zentimeter tief drücken, 100 bis 120 Mal pro Minute. Nach jedem Drücken ganz entlasten. Jarvis gibt dir den Takt.', voice: 'Drücke fest in die Mitte der Brust, hundert bis hundertzwanzig Mal pro Minute. Ich gebe dir den Takt.' },
      { title: '30 zu 2 (wenn gelernt)', text: 'Wer es gelernt hat und sich traut: 30 Mal drücken, 2 Mal beatmen. Wer nicht beatmen kann oder will: nur drücken – das ist besser als nichts.', voice: 'Wer es gelernt hat: dreißig Mal drücken, zwei Mal beatmen. Sonst nur drücken.' },
      { title: 'Nicht aufhören', text: 'Weiter drücken, bis der Rettungsdienst übernimmt, die Person normal atmet oder du nicht mehr kannst. Alle 2 Minuten die drückende Person wechseln, wenn möglich.', voice: 'Hör nicht auf, bis Hilfe da ist oder die Person normal atmet.' }
    ],
    call: '112 sofort – am besten auf Lautsprecher, die Leitstelle leitet die Wiederbelebung an.',
    observe: ['Atmet die Person wieder normal? Dann stabile Seitenlage', 'AED-Anweisungen befolgen', 'Nicht aufhören, bis der Rettungsdienst übernimmt'],
    danger: 'Keine Pause für „kurz prüfen“, ob es besser ist. Drücken rettet Leben.',
    keywords: ['reanimation', 'wiederbelebung', 'herzdruckmassage', 'atmet nicht', 'herzstillstand', 'cpr', 'aed']
  },
  {
    id: 'blutung',
    title: 'Starke Blutung',
    icon: '🩸',
    group: 'Herz/Kreislauf',
    warnFirst: '112 anrufen',
    signs: ['Blut fließt stark oder spritzt aus einer Wunde', 'Verband wird schnell durchtränkt', 'Person wird blass, unruhig, kalter Schweiß (Schockzeichen)'],
    steps: [
      S112,
      { title: 'Direkt auf die Wunde drücken', text: 'Einmalhandschuhe, wenn vorhanden. Mit sauberem Tuch oder Verband fest direkt auf die Wunde drücken. Nicht loslassen, um zu schauen.', voice: 'Drücke fest direkt auf die Wunde. Nicht loslassen.' },
      { title: 'Druckverband anlegen', text: 'Ein Druckpolster (z. B. ungeöffnete Verbandpackung) auf die Wunde legen und fest mit einer Binde umwickeln. Wird es durchtränkt: weitere Lagen darüber, nicht abnehmen.', voice: 'Lege ein Druckpolster auf die Wunde und wickle fest eine Binde darum.' },
      { title: 'Hochlagern und hinlegen', text: 'Verletzten Körperteil hochhalten, wenn es geht. Person hinlegen, warm zudecken, beruhigen.', voice: 'Halte den verletzten Teil hoch. Lege die Person hin und decke sie zu.' },
      { title: 'Fremdkörper nicht entfernen', text: 'Steckt etwas in der Wunde (z. B. Messer, Splitter): nicht herausziehen. Um den Fremdkörper herum polstern und drücken.', voice: 'Steckt etwas in der Wunde: nicht herausziehen. Darum herum polstern.' }
    ],
    call: '112 bei starker Blutung, Schockzeichen oder wenn die Blutung nicht stoppt.',
    observe: ['Blutung gestoppt? Verband durchtränkt?', 'Bewusstsein, Blässe, Pulsgefühl beobachten', 'Person nicht allein lassen'],
    danger: 'Kein Abbinden mit Gürtel o. Ä. ohne Ausbildung – Druckverband und 112 sind der Weg.',
    keywords: ['blutung', 'blutet', 'wunde', 'schnitt', 'druckverband']
  },
  {
    id: 'anaphylaxie',
    title: 'Allergische Reaktion / Anaphylaxie',
    icon: '🐝',
    group: 'Herz/Kreislauf',
    warnFirst: '112 anrufen',
    signs: ['Atemnot, pfeifende Atmung, Engegefühl im Hals', 'Schwellung von Lippen, Zunge oder Gesicht', 'Hautausschlag, Juckreiz am ganzen Körper', 'Kreislaufschwäche: Schwindel, Blässe, drohende Bewusstlosigkeit', 'Oft nach Insektenstich, Essen oder Medikament'],
    steps: [
      S112,
      { title: 'Adrenalin-Autoinjektor (falls vorhanden)', text: 'Hat die Person einen Adrenalin-Autoinjektor (z. B. EpiPen) und du bist geschult oder die Person kann es selbst: sofort in den äußeren Oberschenkel geben – auch durch Kleidung. Danach trotzdem 112.', voice: 'Hat die Person einen Adrenalin-Pen und du bist geschult: sofort in den Oberschenkel geben. Danach trotzdem die 112.' },
      { title: 'Richtig lagern', text: 'Bei Atemnot: aufrecht hinsetzen. Bei Kreislaufschwäche: hinlegen, Beine hoch. Bei Bewusstlosigkeit mit Atmung: stabile Seitenlage.', voice: 'Bei Atemnot aufrecht hinsetzen. Bei Kreislaufschwäche hinlegen, Beine hoch.' },
      { title: 'Auslöser entfernen', text: 'Insektenstachel vorsichtig entfernen, ohne die Giftblase zu drücken. Keine weiteren Medikamente ohne ärztliche Anweisung.', voice: 'Entferne den Stachel vorsichtig, ohne die Giftblase zu drücken.' }
    ],
    call: '112 sofort bei Atemnot, Schwellung im Mund/Hals oder Kreislaufzeichen.',
    observe: ['Atmung und Bewusstsein laufend prüfen', 'Kann sich nach Besserung erneut verschlechtern – Rettungsdienst abwarten', 'Bei Bewusstlosigkeit ohne normale Atmung: Wiederbelebung'],
    danger: 'Nicht abwarten, ob es von selbst besser wird. Keine Dosierungen von Jarvis.',
    keywords: ['allergie', 'anaphylaxie', 'bienenstich', 'wespenstich', 'schwellung', 'epipen', 'adrenalin']
  },
  {
    id: 'asthma',
    title: 'Asthmaanfall',
    icon: '🫁',
    group: 'Atmung',
    warnFirst: '112 anrufen bei Verschlechterung',
    signs: ['Atemnot, pfeifende oder rasselnde Atmung', 'Husten, Engegefühl in der Brust', 'Sprechen fällt schwer, Lippen können bläulich werden'],
    steps: [
      { title: '112 anrufen (oder rufen lassen)', text: 'Rufe die 112 an, wenn die Atemnot stark ist, das Notfallspray nicht hilft oder es schlechter wird. Bei milder Atemnot und bekanntem Asthma: erst die nächsten Schritte, bei keiner Besserung 112.', voice: 'Ruf die 112 an, wenn die Atemnot stark ist oder das Spray nicht hilft.' },
      { title: 'Aufrecht sitzen', text: 'Person aufrecht hinsetzen, Arme abstützen (Kutschersitz: Arme auf Oberschenkel oder Tisch). Enge Kleidung öffnen. Ruhig bleiben.', voice: 'Setz die Person aufrecht hin, Arme abgestützt. Enge Kleidung öffnen.' },
      { title: 'Notfallspray (falls vorhanden)', text: 'Das eigene Notfallspray der Person verwenden – sie weiß selbst, wie. Keine Dosierung von Jarvis. Nach wenigen Minuten ohne Besserung: 112.', voice: 'Nutze das eigene Notfallspray der Person. Keine Besserung nach wenigen Minuten: 112.' },
      { title: 'Lippenbremse', text: 'Langsam durch die Nase einatmen, durch fast geschlossene Lippen langsam ausatmen (Lippenbremse). Ruhig mitatmen und beruhigen.', voice: 'Langsam einatmen, durch fast geschlossene Lippen langsam ausatmen.' }
    ],
    call: '112 bei starker Atemnot, bläulichen Lippen, Erschöpfung oder wenn das Spray nicht hilft.',
    observe: ['Atmung wird ruhiger oder schlechter?', 'Kann die Person wieder ganze Sätze sprechen?', 'Bei Bewusstlosigkeit ohne normale Atmung: Wiederbelebung'],
    danger: 'Nicht flach hinlegen. Keine fremden Medikamente geben.',
    keywords: ['asthma', 'atemnot', 'pfeifen', 'spray', 'luftnot']
  },
  {
    id: 'ersticken',
    title: 'Verschlucken / Ersticken',
    icon: '😮',
    group: 'Atmung',
    warnFirst: '112 anrufen',
    signs: ['Person kann kaum husten, sprechen oder atmen', 'Greift sich an den Hals, wird bläulich oder panisch', 'Husten ist schwach oder bleibt aus'],
    steps: [
      S112,
      { title: 'Zum Husten auffordern', text: 'Kann die Person noch kräftig husten: zum Weiterhusten auffordern und beobachten. Nicht auf den Rücken schlagen, solange sie gut hustet.', voice: 'Kann sie noch kräftig husten: fordere sie zum Weiterhusten auf.' },
      { title: '5 Rückenschläge', text: 'Oberkörper der Person nach vorn beugen, mit einer Hand stützen. Bis zu 5 kräftige Schläge zwischen die Schulterblätter geben.', voice: 'Beuge die Person nach vorn. Bis zu fünf kräftige Schläge zwischen die Schulterblätter.' },
      { title: '5 Bauchstöße', text: 'Hilft das nicht: Hinter die Person stellen, Faust in die Magengrube (über dem Bauchnabel), andere Hand darüber, kräftig nach innen und oben ziehen. Bis zu 5 Mal. Dann wieder Rückenschläge – abwechseln.', voice: 'Hilft das nicht: fünf Bauchstöße. Faust über den Bauchnabel, kräftig nach innen und oben ziehen.' },
      { title: 'Bei Bewusstlosigkeit: Wiederbelebung', text: 'Wird die Person bewusstlos: auf den Boden legen und sofort Herzdruckmassage beginnen (Anleitung „Reanimation“).', voice: 'Wird sie bewusstlos: sofort Herzdruckmassage beginnen.' }
    ],
    call: '112 sofort, wenn Husten nicht hilft oder die Person schlechter Luft bekommt.',
    observe: ['Kommt der Fremdkörper heraus? Atmung normal?', 'Auch nach Erfolg ärztlich abklären lassen (Verletzungen möglich)', 'Bei Bewusstlosigkeit: Wiederbelebung'],
    danger: 'Nichts blind in den Mund greifen. Kein Wasser zum „Runterspülen“ geben.',
    keywords: ['verschluckt', 'ersticken', 'fremdkörper', 'husten', 'heimlich', 'keine luft']
  },
  {
    id: 'hypoglykaemie',
    title: 'Unterzuckerung (Hypoglykämie)',
    icon: '🍬',
    group: 'Diabetes',
    warnFirst: '112 anrufen bei Bewusstlosigkeit',
    signs: ['Zittern, Schweißausbruch, Herzklopfen', 'Verwirrtheit, Reizbarkeit, Konzentrationsstörung', 'Heißhunger, Schwächegefühl', 'Bei Diabetes: zu viel Insulin, zu wenig gegessen oder starke Belastung'],
    steps: [
      { title: '112 anrufen (oder rufen lassen)', text: 'Rufe die 112 an, wenn die Person bewusstlos ist, krampft oder sich nicht bessert. Ist sie ansprechbar: erst die nächsten Schritte, dann Arzt oder Notdienst informieren.', voice: 'Ruf die 112 an, wenn die Person bewusstlos ist oder sich nicht bessert.' },
      { title: 'Blutzucker messen (falls möglich)', text: 'Falls ein Messgerät da ist und du es kannst: Blutzucker messen. Niedriger Wert bestätigt die Unterzuckerung. Ohne Messung: bei den Anzeichen wie Unterzuckerung handeln.', voice: 'Miss den Blutzucker, falls ein Gerät da ist und du es kannst.' },
      { title: 'Traubenzucker geben (nur wenn ansprechbar)', text: 'Nur wenn die Person ansprechbar ist und sicher schlucken kann: Traubenzucker oder schnelle Kohlenhydrate geben (z. B. Traubenzucker-Plättchen, Fruchtsaft, Cola). Jarvis nennt keine Dosierung – die Packungsangabe und ärztliche Anweisung zählen.', voice: 'Nur wenn sie ansprechbar ist und schlucken kann: Traubenzucker oder Fruchtsaft geben.' },
      { title: 'Danach langsame Kohlenhydrate', text: 'Geht es besser: langsame Kohlenhydrate nachgeben (z. B. Brot), damit der Zucker nicht erneut fällt. Ursache klären: Arzt informieren.', voice: 'Geht es besser: Brot oder Ähnliches nachgeben. Informiere den Arzt.' },
      { title: 'Bei Bewusstlosigkeit: nichts in den Mund', text: 'Bewusstlos oder nicht schluckfähig: NICHTS in den Mund geben (Erstickungsgefahr). Stabile Seitenlage, 112.', voice: 'Bewusstlos: nichts in den Mund. Stabile Seitenlage und 112.' }
    ],
    call: '112 bei Bewusstlosigkeit, Krampf oder keiner Besserung. Sonst Arzt / Notdienst 116117 informieren.',
    observe: ['Besserung nach 10–15 Minuten? Sonst erneut schnelle Kohlenhydrate und Arzt/112', 'Blutzucker erneut messen, falls möglich', 'Ursache notieren (Insulin, Essen, Bewegung) für den Arzt'],
    danger: 'Traubenzucker NUR bei Unterzuckerung und nur bei ansprechbarer, schluckfähiger Person. Bei Überzuckerung kein Traubenzucker!',
    keywords: ['unterzuckerung', 'hypoglykämie', 'hypo', 'traubenzucker', 'zittern', 'diabetes niedrig']
  },
  {
    id: 'hyperglykaemie',
    title: 'Überzuckerung (Hyperglykämie)',
    icon: '💧',
    group: 'Diabetes',
    warnFirst: 'Arzt / Notdienst anrufen',
    signs: ['Starker Durst, häufiges Wasserlassen', 'Übelkeit, Bauchschmerzen, Erbrechen', 'Azetongeruch (süßlich, wie Nagellackentferner) im Atem', 'Müdigkeit, trockene Haut, später Bewusstseinsstörung'],
    steps: [
      { title: '112 anrufen bei Erbrechen oder Bewusstseinsstörung', text: 'Rufe die 112 an, wenn die Person erbricht, Bauchschmerzen stark sind, die Atmung auffällig tief/schnell ist oder das Bewusstsein gestört ist. Sonst: Arzt oder Notdienst 116117 anrufen.', voice: 'Ruf die 112 an bei Erbrechen oder Bewusstseinsstörung. Sonst Arzt oder Notdienst.' },
      { title: 'Blutzucker messen (falls möglich)', text: 'Falls ein Messgerät da ist und du es kannst: Blutzucker messen und den Wert dem Arzt/Notdienst sagen.', voice: 'Miss den Blutzucker, falls möglich, und sag den Wert dem Arzt.' },
      { title: 'Kein Traubenzucker, kein Insulin auf eigene Faust', text: 'KEIN Traubenzucker (das ist für Unterzuckerung). Insulin nur nach ärztlicher Anordnung – Jarvis gibt keine Dosierungsanweisung.', voice: 'Kein Traubenzucker. Insulin nur nach ärztlicher Anweisung.' },
      { title: 'Flüssigkeit nur wenn ansprechbar', text: 'Ist die Person ansprechbar und schluckfähig: kleine Schlucke Wasser sind in Ordnung. Bei Bewusstlosigkeit: nichts in den Mund, stabile Seitenlage, 112.', voice: 'Ansprechbar: kleine Schlucke Wasser. Bewusstlos: nichts in den Mund, Seitenlage, 112.' }
    ],
    call: 'Arzt / Notdienst 116117; 112 bei Erbrechen, starker Bauchschmerz, auffälliger Atmung oder Bewusstseinsstörung.',
    observe: ['Bewusstsein und Atmung beobachten', 'Blutzuckerwerte und Zeiten notieren', 'Verschlechterung sofort der Leitstelle/Arzt melden'],
    danger: 'Nicht mit Unterzuckerung verwechseln: Bei Überzuckerung hilft kein Zucker. Insulin-Dosierungen nur ärztlich.',
    keywords: ['überzuckerung', 'hyperglykämie', 'hyper', 'durst', 'azeton', 'diabetes hoch']
  },
  {
    id: 'verbrennung',
    title: 'Verbrennung',
    icon: '🔥',
    group: 'Verletzung',
    warnFirst: '112 anrufen bei großen Flächen',
    signs: ['Rötung, Schmerz, Blasenbildung', 'Bei schweren Verbrennungen: weiße oder verkohlte Haut, wenig Schmerz'],
    steps: [
      { title: '112 anrufen bei großen oder schweren Verbrennungen', text: 'Rufe die 112 an bei großen Flächen, Verbrennungen im Gesicht, an Händen/Gelenken, bei Kindern oder wenn die Person benommen ist. Kleine Verbrennung: erst kühlen (nächster Schritt).', voice: 'Ruf die 112 an bei großen Verbrennungen oder im Gesicht. Kleine Verbrennung: erst kühlen.' },
      { title: 'Kühlen: 10 Minuten handwarmes Wasser', text: 'Kleine Flächen etwa 10 Minuten mit handwarmem (nicht eiskaltem) Wasser kühlen. Bei großen Flächen nicht lange kühlen (Unterkühlung) – locker abdecken und 112.', voice: 'Kühle kleine Flächen zehn Minuten mit handwarmem Wasser. Nicht eiskalt.' },
      { title: 'Nichts auf die Wunde', text: 'Kein Mehl, keine Salben, keine Hausmittel. Blasen nicht öffnen. Kleidung nur entfernen, wenn sie nicht an der Haut klebt – sonst darum herum schneiden.', voice: 'Nichts auf die Wunde. Blasen nicht öffnen. Klebende Kleidung nicht abreißen.' },
      { title: 'Locker abdecken', text: 'Mit sterilem, nicht fusselndem Verband locker abdecken. Schmuck an der betroffenen Stelle früh entfernen (Schwellung).', voice: 'Decke die Wunde locker und keimfrei ab. Entferne Schmuck an der Stelle.' }
    ],
    call: '112 bei großen Flächen, Gesicht/Hände/Gelenke, Kindern, Benommenheit. Sonst Arzt.',
    observe: ['Schmerz und Schwellung beobachten', 'Zeichen von Schock (blass, kalter Schweiß)? 112', 'Bei Blasen oder Rötung ärztlich abklären lassen'],
    danger: 'Kein Eis direkt auf die Haut. Keine Salben oder Hausmittel auf die Wunde.',
    keywords: ['verbrennung', 'verbrannt', 'blasen', 'feuer', 'heiß']
  },
  {
    id: 'sturz',
    title: 'Sturz',
    icon: '🤕',
    group: 'Verletzung',
    warnFirst: '112 anrufen bei Warnzeichen',
    signs: ['Person ist gefallen, klagt über Schmerz', 'Mögliche Kopfverletzung, Schwindel, Übelkeit', 'Beweglichkeit eingeschränkt, Fehlstellung möglich'],
    steps: [
      { title: '112 anrufen bei Warnzeichen', text: 'Rufe die 112 an bei Bewusstlosigkeit, starkem Schmerz, starker Blutung, Fehlstellung, Kopfverletzung mit Erbrechen/Schläfrigkeit oder wenn die Person nicht aufstehen kann.', voice: 'Ruf die 112 an bei Bewusstlosigkeit, starkem Schmerz oder Kopfverletzung.' },
      { title: 'Nicht sofort aufheben', text: 'Person nicht sofort aufheben. Erst ansprechen: Wo tut es weh? Kannst du Arme und Beine bewegen? Bei Verdacht auf Wirbelsäulenverletzung: nicht bewegen, 112.', voice: 'Heb die Person nicht sofort auf. Frag: Wo tut es weh? Kannst du dich bewegen?' },
      { title: 'Schmerz und Beweglichkeit prüfen', text: 'Vorsichtig prüfen, wo Schmerz ist und ob Bewegungen möglich sind. Blutungen versorgen (Anleitung „Starke Blutung“). Person warm zudecken.', voice: 'Prüfe vorsichtig Schmerz und Beweglichkeit. Versorge Blutungen. Decke die Person zu.' },
      { title: 'Kopfverletzung beobachten', text: 'Nach Kopfstoß: auf Übelkeit, Erbrechen, Schläfrigkeit, ungleiche Pupillen oder Verwirrtheit achten – dann sofort 112/Arzt.', voice: 'Nach einem Kopfstoß: Achte auf Übelkeit, Erbrechen und Schläfrigkeit. Dann sofort 112.' },
      { title: 'Pflege-Hinweis: Ursache + Dokumentation', text: 'Pflegerisch wichtig: Sturzursache klären (Schwindel, Stolpern, Medikamente?) und den Sturz dokumentieren (Zeit, Ort, Verletzungen, Zeugen). In der Einrichtung: Sturzprotokoll und Leitung/Arzt informieren.', voice: 'Klär die Sturzursache und dokumentiere Zeit, Ort und Verletzungen.' }
    ],
    call: '112 bei Bewusstlosigkeit, starkem Schmerz, Blutung, Kopfverletzung mit Warnzeichen. Sonst Arzt.',
    observe: ['Bewusstsein und Schmerzverlauf beobachten', 'Kopfverletzung: Erbrechen, Schläfrigkeit, Pupillen', 'Spätere Beschwerden ernst nehmen und Arzt informieren'],
    danger: 'Bei Verdacht auf Wirbelsäulen- oder schwere Verletzung: nicht bewegen und nicht aufheben.',
    keywords: ['sturz', 'gefallen', 'kopfverletzung', 'knochenbruch', 'schmerz nach sturz']
  },
  {
    id: 'nasenbluten',
    title: 'Nasenbluten',
    icon: '👃',
    group: 'Verletzung',
    warnFirst: 'Arzt / 112 bei starker Blutung',
    signs: ['Blut läuft aus einem oder beiden Nasenlöchern', 'Meist nach Stoß, trockener Luft oder Blutdruckanstieg'],
    steps: [
      { title: '112 anrufen nur bei starker oder langer Blutung', text: 'Rufe die 112 an oder gehe zum Arzt, wenn die Blutung nach 20 Minuten nicht stoppt, sehr stark ist oder die Person blass/benommen wird. Sonst: die nächsten Schritte.', voice: 'Ruf die 112 an, wenn es nach zwanzig Minuten nicht stoppt oder sehr stark blutet.' },
      { title: 'Aufrecht sitzen, Kopf leicht nach vorn', text: 'Aufrecht hinsetzen, Kopf leicht nach vorn neigen – nicht nach hinten (Blut soll nicht in den Rachen laufen). Blut ausspucken, nicht schlucken.', voice: 'Setz dich aufrecht hin, Kopf leicht nach vorn. Blut ausspucken, nicht schlucken.' },
      { title: 'Nasenflügel 10 Minuten zusammendrücken', text: 'Beide Nasenflügel mit Daumen und Zeigefinger 10 Minuten fest zusammendrücken. Dabei durch den Mund atmen. Nicht zwischendurch loslassen, um zu prüfen.', voice: 'Drücke die Nasenflügel zehn Minuten fest zusammen. Atme durch den Mund.' },
      { title: 'Kalter Lappen in den Nacken', text: 'Ein kalter Lappen im Nacken oder auf der Stirn kann helfen. Danach die Nase einige Stunden nicht schnäuzen.', voice: 'Lege einen kalten Lappen in den Nacken. Danach nicht schnäuzen.' }
    ],
    call: 'Arzt / 112, wenn die Blutung nach 20 Minuten nicht stoppt, sehr stark ist oder die Person benommen wird.',
    observe: ['Stoppt die Blutung nach 10 Minuten Druck?', 'Blässe, Schwindel, Benommenheit beobachten', 'Wiederholtes Nasenbluten ärztlich abklären'],
    danger: 'Kopf nicht nach hinten legen. Keine Tampons oder Tücher tief in die Nase stopfen.',
    keywords: ['nasenbluten', 'nase blutet', 'blut aus nase']
  },
  {
    id: 'anfall',
    title: 'Epileptischer Anfall',
    icon: '⚡',
    group: 'Sonstiges',
    warnFirst: '112 anrufen bei Warnzeichen',
    signs: ['Plötzliches Verkrampfen, Zucken des ganzen Körpers', 'Bewusstlosigkeit während des Anfalls', 'Schaum vor dem Mund, Einnässen möglich', 'Danach oft verwirrt und müde'],
    steps: [
      { title: '112 anrufen bei Warnzeichen', text: 'Rufe die 112 an, wenn der Anfall länger als 5 Minuten dauert, sich wiederholt, die Person verletzt ist oder danach nicht aufwacht. Kennst du die Person und ihren Anfallsplan: danach handeln, bei Unsicherheit 112.', voice: 'Ruf die 112 an, wenn der Anfall über fünf Minuten dauert, sich wiederholt oder die Person nicht aufwacht.' },
      { title: 'Zeit stoppen', text: 'Auf die Uhr schauen: Wann hat der Anfall begonnen? Die Dauer ist für den Arzt wichtig.', voice: 'Schau auf die Uhr. Die Dauer ist für den Arzt wichtig.' },
      { title: 'Kopf schützen, Platz schaffen', text: 'Kopf mit etwas Weichem schützen (Jacke, Kissen). Gefährliche Gegenstände wegräumen. Brille abnehmen, enge Kleidung lockern.', voice: 'Schütze den Kopf mit etwas Weichem. Räume gefährliche Gegenstände weg.' },
      { title: 'Nichts in den Mund, nicht festhalten', text: 'NICHTS in den Mund stecken (Verletzungsgefahr). Die Person nicht festhalten oder die Zuckungen unterdrücken.', voice: 'Nichts in den Mund stecken. Halte die Person nicht fest.' },
      { title: 'Nach dem Anfall: stabile Seitenlage', text: 'Nach dem Anfall: stabile Seitenlage (Anleitung „Bewusstlosigkeit“), Atmung prüfen, warm zudecken. Bei der Person bleiben, bis sie wieder klar ist.', voice: 'Nach dem Anfall: stabile Seitenlage. Prüfe die Atmung und bleib bei der Person.' }
    ],
    call: '112 bei Anfall über 5 Minuten, Wiederholung, Verletzung, Atemproblemen oder wenn die Person nicht aufwacht.',
    observe: ['Dauer des Anfalls notieren', 'Atmung nach dem Anfall prüfen', 'Verwirrtheit danach ist normal – bei der Person bleiben'],
    danger: 'Nichts in den Mund. Nicht festhalten. Keine Flüssigkeit geben, bis die Person wieder klar ist.',
    keywords: ['epilepsie', 'anfall', 'krampf', 'zucken', 'krampfanfall']
  },
  {
    id: 'fieber',
    title: 'Hohes Fieber',
    icon: '🌡',
    group: 'Sonstiges',
    warnFirst: 'Arzt / 112 bei Warnzeichen',
    signs: ['Körpertemperatur erhöht (ab 38,5 °C Fieber, ab 39,5 °C hoch)', 'Schüttelfrost, Schwitzen, Schwäche', 'Bei Älteren: Verwirrtheit kann erstes Zeichen sein'],
    steps: [
      { title: '112 anrufen bei Warnzeichen', text: 'Rufe die 112 an oder den Arzt, wenn das Fieber über 39,5 °C liegt und der Allgemeinzustand schlecht ist, oder bei Nackensteife, Bewusstseinsstörung, Atemnot oder Hautausschlag mit Einblutungen.', voice: 'Ruf die 112 an bei Fieber über neununddreißig Komma fünf mit schlechtem Zustand, Nackensteife oder Bewusstseinsstörung.' },
      { title: 'Temperatur messen', text: 'Temperatur messen und Wert + Uhrzeit notieren. Das hilft dem Arzt.', voice: 'Miss die Temperatur und notiere Wert und Uhrzeit.' },
      { title: 'Flüssigkeit geben', text: 'Kleine Schlucke Wasser oder Tee geben, wenn die Person ansprechbar ist und schlucken kann. Leichte Kleidung, Raum nicht überheizen.', voice: 'Gib kleine Schlucke Wasser, wenn die Person schlucken kann.' },
      { title: 'Wadenwickel nur wenn angenehm', text: 'Wadenwickel nur, wenn sie der Person angenehm sind und Hände/Füße warm sind. Bei Schüttelfrost keine Wickel. Fiebermittel nur nach ärztlicher Anweisung oder Packungsangabe – keine Dosierung von Jarvis.', voice: 'Wadenwickel nur, wenn sie angenehm sind. Bei Schüttelfrost keine Wickel.' }
    ],
    call: 'Arzt / Notdienst 116117; 112 bei über 39,5 °C mit schlechtem Allgemeinzustand, Nackensteife oder Bewusstseinsstörung.',
    observe: ['Temperaturverlauf notieren', 'Flüssigkeitsaufnahme und Urin beobachten', 'Verschlechterung (Benommenheit, Atemnot) sofort melden'],
    danger: 'Fieber nicht mit kaltem Wasser „herunterschocken“. Keine Dosierungen von Jarvis.',
    keywords: ['fieber', 'temperatur', 'schüttelfrost', 'heiß', 'grippe']
  },
  {
    id: 'dehydration',
    title: 'Austrocknung (Dehydration)',
    icon: '🥤',
    group: 'Sonstiges',
    warnFirst: 'Arzt / 112 bei Warnzeichen',
    signs: ['Trockener Mund, starker Durst', 'Wenig oder dunkler Urin', 'Bei Älteren: Verwirrtheit, Schwäche, Schwindel', 'Trockene Haut, eingesunkene Augen'],
    steps: [
      { title: '112 anrufen bei Warnzeichen', text: 'Rufe die 112 an bei Erbrechen, Bewusstseinsstörung, starker Schwäche oder wenn die Person nicht trinken kann. Sonst: Arzt informieren und die nächsten Schritte.', voice: 'Ruf die 112 an bei Erbrechen oder Bewusstseinsstörung.' },
      { title: 'Kleine Schlucke Wasser', text: 'Kleine Schlucke Wasser geben, langsam und regelmäßig – nur wenn die Person ansprechbar ist und sicher schlucken kann. Kein Alkohol.', voice: 'Gib kleine Schlucke Wasser, langsam und regelmäßig.' },
      { title: 'Ursache beachten', text: 'Ursache klären: Durchfall, Erbrechen, Fieber, zu wenig getrunken, Medikamente? Dem Arzt sagen. Bei Durchfall/Erbrechen helfen Elektrolytlösungen aus der Apotheke nach Packungsangabe.', voice: 'Klär die Ursache: Durchfall, Erbrechen oder zu wenig getrunken? Sag es dem Arzt.' },
      { title: 'Ruhe und beobachten', text: 'Person hinlegen lassen, wenn schwindelig. Langsam aufstehen. Trinkmenge und Urin beobachten.', voice: 'Lass die Person ruhen. Beobachte Trinken und Urin.' }
    ],
    call: 'Arzt / Notdienst 116117; 112 bei Erbrechen, Bewusstseinsstörung oder starker Schwäche.',
    observe: ['Trinkt die Person genug? Urinmenge und Farbe', 'Verwirrtheit bei Älteren ernst nehmen', 'Keine Besserung: Arzt/112'],
    danger: 'Bei Bewusstlosigkeit oder Schluckstörung nichts in den Mund geben.',
    keywords: ['austrocknung', 'dehydration', 'durst', 'trockener mund', 'wenig urin', 'flüssigkeit']
  },
  {
    id: 'vergiftung',
    title: 'Vergiftung',
    icon: '☠',
    group: 'Sonstiges',
    warnFirst: 'Giftnotruf / 112 anrufen',
    signs: ['Übelkeit, Erbrechen, Bauchschmerzen nach Essen, Medikament oder Chemikalie', 'Schwindel, Benommenheit, Verwirrtheit', 'Atemnot, Krämpfe, Bewusstlosigkeit möglich', 'Verätzungen im Mund (Säure/Lauge)'],
    steps: [
      { title: '112 anrufen bei Lebensgefahr, sonst Giftnotruf', text: 'Bei Bewusstlosigkeit, Atemnot, Krämpfen oder Verätzung: sofort 112. Sonst: die regionale Giftnotrufzentrale anrufen (Nummer steht im Telefonbuch/Internet; im Zweifel immer 112).', voice: 'Bei Lebensgefahr sofort 112. Sonst den Giftnotruf anrufen. Im Zweifel immer 112.' },
      { title: 'Verpackung aufheben', text: 'Verpackung, Etikett oder Reste aufheben und dem Rettungsdienst/Giftnotruf zeigen: Was wurde genommen? Wie viel? Wann?', voice: 'Heb die Verpackung auf. Was wurde genommen, wie viel, wann?' },
      { title: 'Kein Erbrechen auslösen', text: 'KEIN Erbrechen auslösen – das kann bei Säuren/Laugen und Lösungsmitteln alles schlimmer machen. Nur machen, was Giftnotruf oder Leitstelle sagen.', voice: 'Löse kein Erbrechen aus. Mach nur, was Giftnotruf oder Leitstelle sagen.' },
      { title: 'Bei Bewusstlosigkeit: Seitenlage + 112', text: 'Bewusstlos mit Atmung: stabile Seitenlage. Ohne normale Atmung: Wiederbelebung. Nichts in den Mund geben.', voice: 'Bewusstlos: stabile Seitenlage und 112. Nichts in den Mund.' }
    ],
    call: '112 bei Lebensgefahr; sonst regionale Giftnotrufzentrale (im Zweifel 112).',
    observe: ['Was, wie viel, wann genommen? Notieren', 'Bewusstsein und Atmung beobachten', 'Verpackung für den Rettungsdienst bereithalten'],
    danger: 'Kein Erbrechen auslösen. Keine Milch oder Hausmittel ohne Anweisung des Giftnotrufs.',
    keywords: ['vergiftung', 'gift', 'tabletten', 'chemikalie', 'giftnotruf', 'erbrechen']
  }
];

export const FIRST_AID_GROUPS: FirstAidGroup[] = ['Herz/Kreislauf', 'Atmung', 'Diabetes', 'Verletzung', 'Sonstiges'];

export function guideById(id: string): FirstAidGuide | null {
  return FIRST_AID_GUIDES.find((g) => g.id === id) ?? null;
}

export function guidesByGroup(): { group: FirstAidGroup; guides: FirstAidGuide[] }[] {
  return FIRST_AID_GROUPS.map((group) => ({ group, guides: FIRST_AID_GUIDES.filter((g) => g.group === group) })).filter((x) => x.guides.length > 0);
}

/** Textsuche „Was ist passiert?“ – sucht in Titel, Anzeichen und Suchwörtern (Umlaute tolerant) */
export function searchGuides(query: string): FirstAidGuide[] {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const q = norm(query);
  if (!q) return FIRST_AID_GUIDES;
  const words = q.split(' ').filter((w) => w.length >= 2);
  if (!words.length) return FIRST_AID_GUIDES;
  return FIRST_AID_GUIDES.filter((g) => {
    const hay = norm([g.title, g.group, ...g.signs, ...g.keywords].join(' '));
    return words.some((w) => hay.includes(w));
  });
}

/** Gesprochener Text einer Anleitung (für Sprachführung): Titel + Anruf-Ziel */
export function guideIntroVoice(g: FirstAidGuide): string {
  return `${g.title}. ${g.warnFirst}. Ich führe dich Schritt für Schritt. Folge den Anweisungen der Leitstelle.`;
}
