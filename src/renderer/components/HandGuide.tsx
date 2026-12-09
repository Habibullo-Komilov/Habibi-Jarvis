// 0.99 (Phase 4, Punkt 5): Bebilderte Hand-Anleitung (SVG-Diagramme) für die Einstellungen.
// Wird ohne Props gemountet. Erklärt Handgesten, Zwei-Hand-Steuerung, Dauer-Kamera, Live-Sehen
// und die experimentelle Augensteuerung – ehrlich und ohne Versprechen.

function HandSvg({ kind }: { kind: 'open' | 'thumb' | 'point' | 'pinch' | 'zoom' | 'rotate' }) {
  const stroke = 'currentColor';
  const finger = (x: number, y1: number, y2: number, w = 7) => <rect x={x} y={y2} width={w} height={y1 - y2} rx={3.5} fill="none" stroke={stroke} strokeWidth={2} />;
  if (kind === 'zoom')
    return (
      <svg viewBox="0 0 120 80" width="120" height="80" role="img" aria-label="Zwei Hände auseinander ziehen">
        <circle cx="28" cy="40" r="12" fill="none" stroke={stroke} strokeWidth={2} />
        <circle cx="92" cy="40" r="12" fill="none" stroke={stroke} strokeWidth={2} />
        <path d="M42 40 H78 M42 40 L50 34 M42 40 L50 46 M78 40 L70 34 M78 40 L70 46" stroke={stroke} strokeWidth={2} fill="none" />
        <path d="M14 40 H4 M14 40 L20 34 M14 40 L20 46 M106 40 H116 M106 40 L100 34 M106 40 L100 46" stroke={stroke} strokeWidth={2} fill="none" />
      </svg>
    );
  if (kind === 'rotate')
    return (
      <svg viewBox="0 0 120 80" width="120" height="80" role="img" aria-label="Zwei Hände drehen">
        <circle cx="35" cy="28" r="10" fill="none" stroke={stroke} strokeWidth={2} />
        <circle cx="85" cy="52" r="10" fill="none" stroke={stroke} strokeWidth={2} />
        <path d="M45 30 A28 28 0 0 1 78 46 M78 46 L70 44 M78 46 L76 38 M75 50 A28 28 0 0 1 42 34 M42 34 L50 36 M42 34 L44 42" stroke={stroke} strokeWidth={2} fill="none" />
      </svg>
    );
  return (
    <svg viewBox="0 0 80 90" width="80" height="90" role="img" aria-label="Handgeste">
      {/* Handfläche */}
      <rect x="22" y="42" width="36" height="38" rx="10" fill="none" stroke={stroke} strokeWidth={2} />
      {kind === 'open' && (
        <>
          {finger(24, 42, 14)}
          {finger(34, 42, 8)}
          {finger(44, 42, 12)}
          {finger(54, 42, 20)}
          <path d="M22 55 L8 42" stroke={stroke} strokeWidth={6} strokeLinecap="round" />
        </>
      )}
      {kind === 'thumb' && (
        <>
          {finger(24, 42, 30)}
          {finger(34, 42, 28)}
          {finger(44, 42, 30)}
          {finger(54, 42, 34)}
          <path d="M24 58 L14 30" stroke={stroke} strokeWidth={6} strokeLinecap="round" />
          <circle cx="14" cy="26" r="4" fill={stroke} />
        </>
      )}
      {kind === 'point' && (
        <>
          {finger(34, 42, 8)}
          {finger(44, 42, 32)}
          {finger(54, 42, 34)}
          <path d="M22 58 L10 50" stroke={stroke} strokeWidth={6} strokeLinecap="round" />
          <circle cx="37" cy="6" r="3" fill={stroke} />
        </>
      )}
      {kind === 'pinch' && (
        <>
          {finger(44, 42, 14)}
          {finger(54, 42, 20)}
          <path d="M34 42 L28 24 M22 56 L26 26" stroke={stroke} strokeWidth={6} strokeLinecap="round" />
          <circle cx="27" cy="22" r="5" fill="none" stroke={stroke} strokeWidth={2} />
        </>
      )}
    </svg>
  );
}

const GESTURES: { kind: 'open' | 'thumb' | 'point' | 'pinch' | 'zoom' | 'rotate'; title: string; text: string }[] = [
  { kind: 'open', title: 'Offene Hand = Stopp', text: 'Offene Handfläche zeigen und kurz still halten: Die Steuerung pausiert (Not-Aus). Auch Esc oder die echte Maus stoppen sofort.' },
  { kind: 'thumb', title: 'Daumen hoch = Ja', text: 'Daumen hoch halten: Bestätigen (wie Enter). Daumen runter halten: Zurück.' },
  { kind: 'point', title: 'Zeigefinger = Zeiger', text: 'Zeigefinger ausgestreckt bewegen: Der Zeiger folgt deinem Finger.' },
  { kind: 'pinch', title: 'Daumen + Zeigefinger = Klick', text: 'Daumen- und Zeigefingerspitze kurz zusammenführen (Pinch): Klick. Halten und bewegen: Ziehen/Auswählen.' },
  { kind: 'zoom', title: 'Zwei Hände auseinander = Zoom', text: 'Beide Hände pinchen (kurz halten), dann auseinander ziehen: größer zoomen. Zusammenführen: kleiner.' },
  { kind: 'rotate', title: 'Hände drehen = Drehen', text: 'Beide Hände pinchen und um die Mitte drehen: Die Ansicht dreht sich (z. B. im Kosmos).' }
];

export function HandGuide() {
  return (
    <div className="hand-guide">
      <h3>Handsteuerung – Anleitung</h3>
      <p className="hint">
        Die Kamera läuft nur, wenn die Handsteuerung an ist – mit sichtbarem Vorschaufenster. Es werden keine Bilder gespeichert. Not-Aus geht immer: offene Hand, Esc-Taste oder echte Maus.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {GESTURES.map((g) => (
          <div key={g.kind} style={{ border: '1px solid var(--border, #8884)', borderRadius: 10, padding: 10, textAlign: 'center' }}>
            <HandSvg kind={g.kind} />
            <div>
              <b>{g.title}</b>
            </div>
            <p className="hint" style={{ textAlign: 'left' }}>{g.text}</p>
          </div>
        ))}
      </div>

      <h3>Kamera immer an (Dauer-Modus)</h3>
      <p className="hint">
        Mit dem Schalter „Kamera immer an“ startet die Kamera beim App-Start (nur wenn die Kamera in Jarvis erlaubt ist). Der Hinweis „● Kamera an“ ist immer sichtbar, und mit „Kamera aus“ geht sie jederzeit aus. Keine Bildspeicherung.
      </p>

      <h3>Live-Sehen</h3>
      <p className="hint">
        Mit „Live-Sehen“ schaut Jarvis alle paar Sekunden kurz hin und beschreibt Gegenstände, Texte und Daten (z. B. Ablaufdaten). Wichtige Funde sagt er sofort an, sonst bleibt er ruhig. Frag jederzeit: „Was siehst du?“ – dann beschreibt er sofort. Keine Bilder werden gespeichert. In Pflege-Umgebung: keine Patientendaten zeigen. Live-Sehen braucht ein Online-Gehirn mit Kamera-Funktion.
      </p>

      <h3>Augensteuerung (experimentell)</h3>
      <p className="hint">
        Mit „Augensteuerung“ schätzt Jarvis aus deinen Augen, wohin du schaust, und zeigt einen Blickpunkt. Bleibt der Blick 1,2 Sekunden auf einer Stelle, wird geklickt. Das ist eine grobe Schätzung und ersetzt keine Maus. Sie braucht das Gesichts-Modell der Kamera-Erkennung; fehlt es, bleibt die Augensteuerung „in Vorbereitung“ und die Handsteuerung funktioniert wie gewohnt.
      </p>
    </div>
  );
}
