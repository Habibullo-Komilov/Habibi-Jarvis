// 0.41: „Jarvis, wo bin ich?“ / „Was siehst du?“ – Kamera nur sichtbar und auf Befehl,
// das Foto geht erst nach Klick oder „Ja“ an die KI. Personen werden nie erkannt oder beschrieben.

export type LookMode = 'where' | 'describe' | 'letter' | 'med';

export function parseLookCommand(text: string): LookMode | null {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/^(hey\s+|hallo\s+)?(jarvis|jarwis|javis)[,!.:]?\s*/, '')
    .replace(/[?!.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > 80) return null;
  if (/^(wo bin ich( gerade| hier| jetzt)?|wo befinde ich mich( gerade)?|in welcher stadt bin ich( gerade)?|welche stadt ist das|wo sind wir( hier)?|erkenne (den ort|die stadt|wo ich bin)|guck( mal)?,? wo ich bin|schau( mal)?,? wo ich bin)$/.test(t)) return 'where';
  // 0.51: Brief/Dokument mit der Kamera lesen
  if (/^((lies|scann?e?|fotografier\w*|erklär\w*)( mir)? (diesen|den|das|dieses|meinen) (brief|dokument|zettel|bescheid|schreiben|rechnung|vertrag)( vor)?|was steht (in|auf) (diesem|dem) (brief|zettel|dokument|bescheid))$/.test(t)) return 'letter';
  // 0.79: Medikamenten-Packung erkennen (Lernmodus C)
  if (/^((scann?e?|erkenne?|lies|fotografier\w*)( mir)? (die|diese|meine|eine) (medikamenten|tabletten|arzneimittel)?-?(packung|schachtel)|welches medikament ist das|was (ist das )?für ein medikament( ist das)?|was ist das für eine (tablette|packung)|packung scannen|medikament scannen)$/.test(t)) return 'med';
  if (/^(was siehst du( hier| gerade)?|was ist (hier|um mich herum|in der nähe)|beschreib(e)?( mir)? (die umgebung|was du siehst|was hier ist|das hier)|schau dich um|guck dich um|was ist das( hier)?)$/.test(t)) return 'describe';
  return null;
}

/** Sichtbare Frage im Kamera-Fenster */
export const LOOK_QUESTION: Record<LookMode, string> = {
  where: 'Wo bin ich?',
  describe: 'Was siehst du?',
  letter: 'Was steht in diesem Brief?',
  med: 'Welches Medikament ist das?'
};

const COMMON =
  'Beschreibe in zwei bis vier kurzen, gesprochenen Sätzen, was du siehst – wie ein Mensch, der neben mir steht: Gebäude, Straße, Schilder und ihre Schrift, ' +
  'Farben und Materialien (zum Beispiel Metall, Glas, Holz, Stein). Personen beschreibst oder erkennst du NICHT – sag höchstens „dort sind Menschen“. ' +
  'Erfinde nichts; wenn du dir unsicher bist, sag es.';

/** Unsichtbare Anleitung, die an die Frage angehängt wird */
export function lookInstruction(mode: LookMode): string {
  if (mode === 'describe') return `\n\n${COMMON}`;
  if (mode === 'med')
    return (
      '\n\nDas Foto zeigt eine Arzneimittel-Packung. Lies NUR ab, was auf der Packung steht: Handelsname, Wirkstoff und die PZN (Pharmazentralnummer, 8 Ziffern).' +
      ' Nenne KEINE Dosierung, keine Einnahmehinweise und keine Empfehlung. Erfinde nichts. Personen beschreibst du nicht.' +
      ' Antworte mit genau diesen drei Zeilen: „NAME: <Handelsname>“, „WIRKSTOFF: <Wirkstoff>“, „PZN: <8 Ziffern>“ – jeweils „unbekannt“, wenn du es nicht sicher lesen kannst.'
    );
  if (mode === 'letter')
    return (
      '\n\nDas Foto zeigt einen Brief oder ein Dokument. Lies den Text so genau wie möglich (unklare Stellen kennzeichnen, nichts erfinden). Antworte einfach, kurze Sätze:' +
      ' 1. Worum geht es? 2. Einfach erklärt (3–5 Sätze) 3. Wichtig: Absender, Fristen mit Datum, Beträge, Aktenzeichen 4. Was du tun solltest 5. Biete eine Antwort an.' +
      ' Bei Rechtsfragen: keine Rechtsberatung im Einzelfall, nenne eine passende Beratungsstelle. Personen auf dem Foto beschreibst du nicht.'
    );
  return (
    `\n\n${COMMON} Lies Straßenschilder, Ortsschilder, Haltestellen- und Bahnhofsnamen, Geschäfte mit Ortsnamen. ` +
    'Schätze daraus, in welcher Stadt und wo genau ich bin, und sag, woran du das erkennst und wie sicher du bist. ' +
    'Schreibe als ALLERLETZTE Zeile genau „ORT: <Straße oder Platz, Stadt>“ – oder „ORT: unbekannt“, wenn du es nicht sicher genug erkennst.'
  );
}

/** Antwort trennen: gesprochener Teil + erkannter Ort (oder null) */
export function splitPlace(answer: string): { text: string; place: string | null } {
  const lines = answer.replace(/\r/g, '').split('\n');
  let place: string | null = null;
  const keep: string[] = [];
  for (const l of lines) {
    const m = l.match(/^\s*\**\s*ORT\s*:\s*\**\s*(.*?)\s*\**\s*$/i);
    if (m) {
      const p = m[1].replace(/[„“"<>]/g, '').trim();
      place = p && !/^(unbekannt|unklar|nicht erkennbar|-)$/i.test(p) && p.length <= 120 ? p : null;
    } else keep.push(l);
  }
  return { text: keep.join('\n').trim(), place };
}

/** PZN-8 prüfen (Prüfziffer: Ziffern 1–7 mal 1–7, Summe modulo 11; 10 ist ungültig) */
export function isValidPzn(pzn: string): boolean {
  if (!/^\d{8}$/.test(pzn)) return false;
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += Number(pzn[i]) * (i + 1);
  const check = sum % 11;
  return check !== 10 && check === Number(pzn[7]);
}

/** Antwort der Bild-KI zur Packung auswerten – nur Name, Wirkstoff, PZN; alles andere (z. B. Dosierungen) wird verworfen */
export function splitMed(answer: string): { name: string | null; agent: string | null; pzn: string | null } {
  const get = (key: string) => {
    const m = answer.match(new RegExp(`^[\\s*]*${key}[\\s*]*:[\\s*]*(.*?)[\\s*]*$`, 'im'));
    const v = m ? m[1].replace(/[„“"<>*]/g, '').trim() : '';
    return v && !/^(unbekannt|unklar|nicht (sicher )?(lesbar|erkennbar)|-)$/i.test(v) && v.length <= 60 ? v : null;
  };
  const digits = (get('PZN') ?? '').replace(/^PZN\s*-?\s*/i, '').replace(/[\s-]/g, '');
  // Stärke („400 mg“) gehört nicht zum Namen
  const strip = (v: string | null) => (v ? v.replace(/\s*\d+(?:[.,]\d+)?\s*(?:mg|g|µg|mcg|ml|i\.?e\.?|%)(?![a-zäöü]).*$/i, '').trim() || null : null);
  return { name: strip(get('NAME')), agent: strip(get('WIRKSTOFF')), pzn: isValidPzn(digits) ? digits : null };
}
