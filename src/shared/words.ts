// Wort des Tages – eigene, kostenlose Liste (offline, keine Internetverbindung nötig).
// Mischung aus Alltag, Amt & Briefen (passt zur Briefe-Hilfe) und schönen deutschen Wörtern.
// Jeden Tag ein anderes Wort; nach dem Ende der Liste beginnt sie von vorn.

export interface Word {
  /** mit Artikel bei Nomen */
  wort: string;
  art: 'Nomen' | 'Verb' | 'Adjektiv' | 'Adverb' | 'Redewendung';
  bedeutung: string;
  beispiel: string;
}

export const WORDS: Word[] = [
  { wort: 'die Frist', art: 'Nomen', bedeutung: 'ein Zeitraum, bis zu dem etwas erledigt sein muss', beispiel: 'Die Frist für den Widerspruch endet in vier Wochen.' },
  { wort: 'der Bescheid', art: 'Nomen', bedeutung: 'eine schriftliche Entscheidung einer Behörde', beispiel: 'Ich habe heute den Bescheid vom Jobcenter bekommen.' },
  { wort: 'der Widerspruch', art: 'Nomen', bedeutung: 'wenn man einer Entscheidung offiziell nicht zustimmt und sie prüfen lässt', beispiel: 'Gegen den Bescheid kann ich Widerspruch einlegen.' },
  { wort: 'die Geborgenheit', art: 'Nomen', bedeutung: 'das Gefühl, sicher, beschützt und zu Hause zu sein', beispiel: 'Bei meiner Familie spüre ich Geborgenheit.' },
  { wort: 'gemütlich', art: 'Adjektiv', bedeutung: 'angenehm, warm und entspannt', beispiel: 'Am Abend ist es mit einer Tasse Tee besonders gemütlich.' },
  { wort: 'die Vorfreude', art: 'Nomen', bedeutung: 'die Freude auf etwas, das bald passiert', beispiel: 'Die Vorfreude auf den Urlaub ist groß.' },
  { wort: 'erledigen', art: 'Verb', bedeutung: 'eine Aufgabe fertig machen', beispiel: 'Ich muss heute noch drei Dinge erledigen.' },
  { wort: 'der Termin', art: 'Nomen', bedeutung: 'ein fester Zeitpunkt für ein Treffen oder eine Aufgabe', beispiel: 'Ich habe morgen um zehn einen Termin beim Arzt.' },
  { wort: 'die Mahnung', art: 'Nomen', bedeutung: 'ein Brief, der an eine nicht bezahlte Rechnung erinnert', beispiel: 'Wenn ich nicht zahle, bekomme ich eine Mahnung.' },
  { wort: 'die Kündigung', art: 'Nomen', bedeutung: 'das Beenden eines Vertrags, zum Beispiel für eine Wohnung oder Arbeit', beispiel: 'Die Kündigung muss schriftlich erfolgen.' },
  { wort: 'das Aktenzeichen', art: 'Nomen', bedeutung: 'eine Nummer, mit der eine Behörde deinen Fall findet', beispiel: 'Bitte geben Sie bei Rückfragen immer das Aktenzeichen an.' },
  { wort: 'beantragen', art: 'Verb', bedeutung: 'offiziell um etwas bitten, meistens mit einem Formular', beispiel: 'Ich möchte Wohngeld beantragen.' },
  { wort: 'die Bescheinigung', art: 'Nomen', bedeutung: 'ein Papier, das etwas offiziell bestätigt', beispiel: 'Der Arbeitgeber braucht eine Bescheinigung vom Arzt.' },
  { wort: 'die Gelassenheit', art: 'Nomen', bedeutung: 'Ruhe, auch wenn etwas schwierig ist', beispiel: 'Mit Gelassenheit geht vieles leichter.' },
  { wort: 'zuverlässig', art: 'Adjektiv', bedeutung: 'man kann sich darauf verlassen', beispiel: 'Mein Kollege ist sehr zuverlässig.' },
  { wort: 'das Fernweh', art: 'Nomen', bedeutung: 'die Sehnsucht, in ferne Länder zu reisen', beispiel: 'Im Winter bekomme ich oft Fernweh.' },
  { wort: 'das Heimweh', art: 'Nomen', bedeutung: 'die Sehnsucht nach dem Zuhause oder der Heimat', beispiel: 'Manchmal habe ich Heimweh nach meiner Familie.' },
  { wort: 'der Feierabend', art: 'Nomen', bedeutung: 'das Ende des Arbeitstages und die freie Zeit danach', beispiel: 'Nach dem Feierabend gehe ich spazieren.' },
  { wort: 'die Schadenfreude', art: 'Nomen', bedeutung: 'Freude darüber, dass jemand anderem ein kleines Missgeschick passiert', beispiel: 'Als er ausrutschte, war ein bisschen Schadenfreude dabei.' },
  { wort: 'verschieben', art: 'Verb', bedeutung: 'einen Termin auf eine spätere Zeit legen', beispiel: 'Können wir das Treffen auf Freitag verschieben?' },
  { wort: 'die Überweisung', art: 'Nomen', bedeutung: 'Geld von einem Konto auf ein anderes schicken; beim Arzt auch ein Schein für einen Facharzt', beispiel: 'Die Überweisung ist morgen auf dem Konto.' },
  { wort: 'der Eigenanteil', art: 'Nomen', bedeutung: 'der Teil der Kosten, den man selbst bezahlen muss', beispiel: 'Der Eigenanteil für die Brille beträgt 50 Euro.' },
  { wort: 'unverzüglich', art: 'Adverb', bedeutung: 'sofort, ohne zu warten', beispiel: 'Bitte melden Sie Änderungen unverzüglich.' },
  { wort: 'fristgerecht', art: 'Adjektiv', bedeutung: 'rechtzeitig, innerhalb der Frist', beispiel: 'Die Unterlagen wurden fristgerecht eingereicht.' },
  { wort: 'einreichen', art: 'Verb', bedeutung: 'Unterlagen offiziell abgeben', beispiel: 'Ich reiche die Rechnung bei der Krankenkasse ein.' },
  { wort: 'die Nachfrage', art: 'Nomen', bedeutung: 'eine Frage, um etwas genauer zu erfahren', beispiel: 'Ich habe noch eine kurze Nachfrage zu Ihrem Brief.' },
  { wort: 'der Zuschuss', art: 'Nomen', bedeutung: 'Geld, das man als Hilfe dazubekommt', beispiel: 'Für die Fahrkarte gibt es einen Zuschuss.' },
  { wort: 'die Pflegekraft', art: 'Nomen', bedeutung: 'ein Mensch, der beruflich kranke oder alte Menschen pflegt', beispiel: 'Die Pflegekraft kommt jeden Morgen um acht.' },
  { wort: 'die Schicht', art: 'Nomen', bedeutung: 'ein fester Arbeitszeitraum, z. B. Früh-, Spät- oder Nachtschicht', beispiel: 'Morgen habe ich Frühschicht.' },
  { wort: 'sich auskennen', art: 'Verb', bedeutung: 'etwas gut wissen oder einen Ort gut kennen', beispiel: 'In dieser Stadt kenne ich mich gut aus.' },
  { wort: 'die Ausrede', art: 'Nomen', bedeutung: 'ein Grund, den man nennt, um sich zu entschuldigen – oft nicht ganz wahr', beispiel: 'Das ist doch nur eine Ausrede!' },
  { wort: 'der Ohrwurm', art: 'Nomen', bedeutung: 'ein Lied, das einem nicht mehr aus dem Kopf geht', beispiel: 'Dieses Lied ist ein richtiger Ohrwurm.' },
  { wort: 'der Kummerspeck', art: 'Nomen', bedeutung: 'Gewicht, das man zunimmt, weil man aus Kummer viel isst', beispiel: 'Nach der Trennung hatte er etwas Kummerspeck.' },
  { wort: 'die Torschlusspanik', art: 'Nomen', bedeutung: 'die Angst, eine Chance zu verpassen, weil die Zeit abläuft', beispiel: 'Kurz vor dem Ende der Frist bekam ich Torschlusspanik.' },
  { wort: 'das Fingerspitzengefühl', art: 'Nomen', bedeutung: 'das Gespür, in einer heiklen Lage richtig zu handeln', beispiel: 'Für dieses Gespräch braucht man Fingerspitzengefühl.' },
  { wort: 'die Eselsbrücke', art: 'Nomen', bedeutung: 'ein kleiner Trick, um sich etwas besser zu merken', beispiel: 'Für die Planeten habe ich eine Eselsbrücke.' },
  { wort: 'der Zugzwang', art: 'Nomen', bedeutung: 'wenn man jetzt handeln muss, ob man will oder nicht', beispiel: 'Nach der Absage sind wir im Zugzwang.' },
  { wort: 'die Augenhöhe', art: 'Nomen', bedeutung: 'gleichberechtigt, mit gleichem Respekt', beispiel: 'Wir reden auf Augenhöhe miteinander.' },
  { wort: 'gönnen', art: 'Verb', bedeutung: 'sich freuen, dass jemand (oder man selbst) etwas Schönes bekommt', beispiel: 'Heute gönne ich mir ein Stück Kuchen.' },
  { wort: 'das Ehrenamt', art: 'Nomen', bedeutung: 'eine freiwillige Arbeit ohne Bezahlung', beispiel: 'Sie arbeitet im Ehrenamt bei der Tafel.' },
  { wort: 'der Zusammenhalt', art: 'Nomen', bedeutung: 'wenn Menschen zusammenstehen und sich helfen', beispiel: 'In unserer Nachbarschaft gibt es viel Zusammenhalt.' },
  { wort: 'die Rücksicht', art: 'Nomen', bedeutung: 'an andere denken und sie nicht stören', beispiel: 'Bitte nehmen Sie Rücksicht auf die Nachbarn.' },
  { wort: 'die Pünktlichkeit', art: 'Nomen', bedeutung: 'zur vereinbarten Zeit da sein', beispiel: 'In Deutschland ist Pünktlichkeit wichtig.' },
  { wort: 'vereinbaren', art: 'Verb', bedeutung: 'gemeinsam etwas festlegen', beispiel: 'Wir haben einen neuen Termin vereinbart.' },
  { wort: 'die Vollmacht', art: 'Nomen', bedeutung: 'die schriftliche Erlaubnis, für jemand anderen zu handeln', beispiel: 'Mit der Vollmacht kann meine Schwester das Paket abholen.' },
  { wort: 'der Nachweis', art: 'Nomen', bedeutung: 'ein Beleg, der zeigt, dass etwas stimmt', beispiel: 'Bitte schicken Sie einen Nachweis über Ihr Einkommen.' },
  { wort: 'die Nebenkosten', art: 'Nomen', bedeutung: 'Kosten zusätzlich zur Miete, z. B. Wasser, Heizung, Müll', beispiel: 'Die Nebenkosten sind dieses Jahr gestiegen.' },
  { wort: 'die Kaution', art: 'Nomen', bedeutung: 'Geld als Sicherheit, das man später zurückbekommt', beispiel: 'Für die Wohnung zahle ich drei Monatsmieten Kaution.' },
  { wort: 'der Mietvertrag', art: 'Nomen', bedeutung: 'der Vertrag zwischen Mieter und Vermieter', beispiel: 'Im Mietvertrag steht die Kündigungsfrist.' },
  { wort: 'die Haftpflichtversicherung', art: 'Nomen', bedeutung: 'eine Versicherung, die zahlt, wenn man anderen aus Versehen einen Schaden macht', beispiel: 'Die Haftpflichtversicherung bezahlt das kaputte Handy.' },
  { wort: 'die Steuererklärung', art: 'Nomen', bedeutung: 'ein Formular, mit dem man dem Finanzamt sein Einkommen meldet', beispiel: 'Mit der Steuererklärung bekomme ich vielleicht Geld zurück.' },
  { wort: 'die Rückerstattung', art: 'Nomen', bedeutung: 'Geld, das man zurückbekommt', beispiel: 'Die Rückerstattung kommt in zwei Wochen.' },
  { wort: 'sparsam', art: 'Adjektiv', bedeutung: 'wenig Geld oder Energie verbrauchen', beispiel: 'Der neue Kühlschrank ist sehr sparsam.' },
  { wort: 'das Schnäppchen', art: 'Nomen', bedeutung: 'etwas, das man besonders günstig kauft', beispiel: 'Die Jacke war ein echtes Schnäppchen.' },
  { wort: 'der Wochenmarkt', art: 'Nomen', bedeutung: 'ein Markt draußen, der jede Woche stattfindet', beispiel: 'Samstags kaufe ich Gemüse auf dem Wochenmarkt.' },
  { wort: 'das Pfand', art: 'Nomen', bedeutung: 'Geld, das man für leere Flaschen zurückbekommt', beispiel: 'Ich bringe die Flaschen zurück und bekomme das Pfand.' },
  { wort: 'die Mülltrennung', art: 'Nomen', bedeutung: 'Abfall nach Sorten getrennt wegwerfen', beispiel: 'Mülltrennung: Papier in die blaue Tonne, Plastik in die gelbe.' },
  { wort: 'lüften', art: 'Verb', bedeutung: 'das Fenster öffnen, damit frische Luft hereinkommt', beispiel: 'Im Winter sollte man kurz und kräftig lüften.' },
  { wort: 'die Hausordnung', art: 'Nomen', bedeutung: 'Regeln für alle, die in einem Haus wohnen', beispiel: 'Laut Hausordnung ist ab 22 Uhr Ruhe.' },
  { wort: 'die Mittagsruhe', art: 'Nomen', bedeutung: 'eine ruhige Zeit am Mittag, in der man keinen Lärm macht', beispiel: 'Bitte nicht bohren, es ist Mittagsruhe.' },
  { wort: 'das Ehrenwort', art: 'Nomen', bedeutung: 'ein festes Versprechen', beispiel: 'Ich gebe dir mein Ehrenwort.' },
  { wort: 'zuversichtlich', art: 'Adjektiv', bedeutung: 'hoffnungsvoll, dass alles gut wird', beispiel: 'Ich bin zuversichtlich, dass ich die Prüfung schaffe.' },
  { wort: 'die Ausdauer', art: 'Nomen', bedeutung: 'die Kraft, lange durchzuhalten', beispiel: 'Beim Sprachenlernen braucht man Ausdauer.' },
  { wort: 'sich bewerben', art: 'Verb', bedeutung: 'sich um eine Stelle oder einen Platz bemühen', beispiel: 'Ich bewerbe mich als Pflegefachkraft.' },
  { wort: 'das Vorstellungsgespräch', art: 'Nomen', bedeutung: 'ein Gespräch, in dem sich Bewerber beim Arbeitgeber vorstellen', beispiel: 'Am Montag habe ich ein Vorstellungsgespräch.' },
  { wort: 'die Probezeit', art: 'Nomen', bedeutung: 'die erste Zeit in einem neuen Job, in der man sich gegenseitig testet', beispiel: 'Die Probezeit dauert sechs Monate.' },
  { wort: 'die Krankmeldung', art: 'Nomen', bedeutung: 'die Mitteilung an den Arbeitgeber, dass man krank ist', beispiel: 'Ich schicke die Krankmeldung heute noch.' },
  { wort: 'der Urlaubsantrag', art: 'Nomen', bedeutung: 'die schriftliche Bitte um Urlaub', beispiel: 'Mein Urlaubsantrag wurde genehmigt.' },
  { wort: 'die Überstunde', art: 'Nomen', bedeutung: 'eine Stunde, die man mehr arbeitet als vereinbart', beispiel: 'Diese Woche habe ich fünf Überstunden gemacht.' },
  { wort: 'kollegial', art: 'Adjektiv', bedeutung: 'freundlich und hilfsbereit unter Kollegen', beispiel: 'Das Team ist sehr kollegial.' },
  { wort: 'die Rückmeldung', art: 'Nomen', bedeutung: 'eine Antwort oder Meinung zu etwas', beispiel: 'Danke für die schnelle Rückmeldung!' },
  { wort: 'Bescheid geben', art: 'Redewendung', bedeutung: 'jemandem etwas mitteilen', beispiel: 'Gib mir bitte Bescheid, wenn du da bist.' },
  { wort: 'Daumen drücken', art: 'Redewendung', bedeutung: 'jemandem Glück wünschen', beispiel: 'Ich drücke dir für morgen die Daumen!' },
  { wort: 'Tomaten auf den Augen haben', art: 'Redewendung', bedeutung: 'etwas Offensichtliches nicht sehen', beispiel: 'Hast du Tomaten auf den Augen? Der Schlüssel liegt doch hier!' },
  { wort: 'ins Fettnäpfchen treten', art: 'Redewendung', bedeutung: 'aus Versehen etwas Peinliches sagen oder tun', beispiel: 'Mit der Frage nach dem Alter bin ich ins Fettnäpfchen getreten.' },
  { wort: 'auf dem Schlauch stehen', art: 'Redewendung', bedeutung: 'etwas gerade nicht verstehen', beispiel: 'Entschuldigung, ich stehe gerade auf dem Schlauch.' },
  { wort: 'die Daumenregel', art: 'Nomen', bedeutung: 'eine einfache Regel, die meistens passt', beispiel: 'Als Daumenregel: zwei Liter Wasser am Tag.' },
  { wort: 'Ich verstehe nur Bahnhof', art: 'Redewendung', bedeutung: 'ich verstehe gar nichts', beispiel: 'Bei dem Fachchinesisch verstehe ich nur Bahnhof.' },
  { wort: 'Das ist nicht mein Bier', art: 'Redewendung', bedeutung: 'das ist nicht meine Angelegenheit', beispiel: 'Was die Nachbarn machen, ist nicht mein Bier.' },
  { wort: 'die Leidenschaft', art: 'Nomen', bedeutung: 'eine sehr starke Begeisterung für etwas', beispiel: 'Kochen ist meine Leidenschaft.' },
  { wort: 'die Sehnsucht', art: 'Nomen', bedeutung: 'ein starker Wunsch nach etwas oder jemandem, der fehlt', beispiel: 'Ich habe Sehnsucht nach dem Meer.' },
  { wort: 'herzlich', art: 'Adjektiv', bedeutung: 'warm, freundlich und ehrlich gemeint', beispiel: 'Herzlichen Glückwunsch zum Geburtstag!' },
  { wort: 'die Dankbarkeit', art: 'Nomen', bedeutung: 'das Gefühl, dankbar zu sein', beispiel: 'Ich spüre große Dankbarkeit für eure Hilfe.' },
  { wort: 'aufmerksam', art: 'Adjektiv', bedeutung: 'gut zuhören und auf Dinge achten', beispiel: 'Sie hat mir aufmerksam zugehört.' },
  { wort: 'die Geduld', art: 'Nomen', bedeutung: 'ruhig warten oder etwas in Ruhe ertragen können', beispiel: 'Beim Lernen braucht man Geduld.' },
  { wort: 'ermutigen', art: 'Verb', bedeutung: 'jemandem Mut machen', beispiel: 'Meine Lehrerin hat mich ermutigt weiterzumachen.' },
  { wort: 'die Gewohnheit', art: 'Nomen', bedeutung: 'etwas, das man regelmäßig und fast automatisch tut', beispiel: 'Morgens Tee zu trinken ist meine Gewohnheit.' },
  { wort: 'der Vorsatz', art: 'Nomen', bedeutung: 'etwas, das man sich fest vornimmt', beispiel: 'Mein Vorsatz: mehr Wasser trinken.' },
  { wort: 'vorbeugen', art: 'Verb', bedeutung: 'etwas tun, damit etwas Schlechtes nicht passiert', beispiel: 'Mit Bewegung kann man Rückenschmerzen vorbeugen.' },
  { wort: 'die Vorsorge', art: 'Nomen', bedeutung: 'Untersuchungen und Maßnahmen, um gesund zu bleiben', beispiel: 'Die Vorsorge beim Zahnarzt ist zweimal im Jahr.' },
  { wort: 'das Rezept', art: 'Nomen', bedeutung: 'ein Schein vom Arzt für Medikamente – oder eine Kochanleitung', beispiel: 'Mit dem Rezept hole ich die Tabletten in der Apotheke.' },
  { wort: 'die Nebenwirkung', art: 'Nomen', bedeutung: 'eine ungewollte Wirkung eines Medikaments', beispiel: 'Müdigkeit kann eine Nebenwirkung sein.' },
  { wort: 'nüchtern', art: 'Adjektiv', bedeutung: 'ohne vorher gegessen zu haben (auch: ohne Alkohol, sachlich)', beispiel: 'Zur Blutabnahme bitte nüchtern kommen.' },
  { wort: 'der Hausarzt', art: 'Nomen', bedeutung: 'der Arzt, zu dem man normalerweise zuerst geht', beispiel: 'Mein Hausarzt hat mich zum Facharzt überwiesen.' },
  { wort: 'die Notaufnahme', art: 'Nomen', bedeutung: 'die Abteilung im Krankenhaus für Notfälle', beispiel: 'Nachts musste er in die Notaufnahme.' },
  { wort: 'umsteigen', art: 'Verb', bedeutung: 'von einem Bus oder Zug in einen anderen wechseln', beispiel: 'In Köln muss ich umsteigen.' },
  { wort: 'die Verspätung', art: 'Nomen', bedeutung: 'wenn etwas später kommt als geplant', beispiel: 'Der Zug hat zehn Minuten Verspätung.' },
  { wort: 'der Feiertag', art: 'Nomen', bedeutung: 'ein freier Tag wegen eines Festes, die Geschäfte sind meist zu', beispiel: 'Am Feiertag haben die Supermärkte geschlossen.' },
  { wort: 'die Gastfreundschaft', art: 'Nomen', bedeutung: 'Gäste freundlich und großzügig aufnehmen', beispiel: 'Danke für eure Gastfreundschaft!' },
  { wort: 'das Fernsehprogramm', art: 'Nomen', bedeutung: 'die Sendungen, die im Fernsehen laufen', beispiel: 'Was kommt heute im Fernsehprogramm?' },
  { wort: 'stolz', art: 'Adjektiv', bedeutung: 'zufrieden und froh über eine Leistung', beispiel: 'Ich bin stolz auf mein Deutsch.' },
  { wort: 'die Weltanschauung', art: 'Nomen', bedeutung: 'die Art, wie man die Welt und das Leben sieht', beispiel: 'Jeder Mensch hat seine eigene Weltanschauung.' },
  { wort: 'das Gedankenspiel', art: 'Nomen', bedeutung: 'eine Überlegung „Was wäre, wenn …?“', beispiel: 'Nur ein Gedankenspiel: Was wäre, wenn wir umziehen?' },
  { wort: 'der Augenblick', art: 'Nomen', bedeutung: 'ein sehr kurzer Moment', beispiel: 'Einen Augenblick bitte, ich komme gleich.' },
  { wort: 'Morgenstund hat Gold im Mund', art: 'Redewendung', bedeutung: 'wer früh anfängt, schafft viel', beispiel: 'Morgenstund hat Gold im Mund – also früh aufstehen!' }
];

/** Laufende Tagesnummer (Ortszeit) – damit sich das Wort genau um Mitternacht ändert */
export function dayNumber(d = new Date()) {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

export function wordOfDay(d = new Date(), list: Word[] = WORDS): Word {
  return list[((dayNumber(d) % list.length) + list.length) % list.length];
}

const WORD_Q = /\b(wort des tages|wort vom tag|tageswort|heutige[sn]? wort|neues deutsches wort|bring mir (ein|ein neues) wort bei|wort von heute)\b/i;
export const isWordQuestion = (t: string) => WORD_Q.test(t);

/** Gesprochene Antwort (sofort, offline) */
export function wordSpoken(w: Word) {
  return `Das Wort des Tages ist „${w.wort}“ (${w.art}). Bedeutung: ${w.bedeutung}. Beispiel: „${w.beispiel}“`;
}

/** Für die KI (Briefing, Nachfragen wie „Was heißt das auf Persisch?“) */
export function wordForPrompt(w: Word) {
  return `Wort des Tages: „${w.wort}“ (${w.art}) – ${w.bedeutung}. Beispiel: ${w.beispiel}`;
}
