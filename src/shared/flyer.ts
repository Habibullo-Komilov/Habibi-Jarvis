// 0.52: Profi-Flyer – KI liefert Inhalt in festem Format, Jarvis setzt ihn in ein A4-Layout (HTML → PDF/PNG im Hauptprozess).
// Kein Internet im Layout (keine fremden Schriften/Bilder), damit der Flyer überall gleich aussieht.
import { brandFont, contrast, mix, readableOn, type Brand } from './brand';

export interface Flyer {
  title: string;
  subtitle: string;
  points: string[];
  date: string;
  place: string;
  contact: string;
  call: string;
  style: 'pflege' | 'business' | 'fest';
}

export const FLYER_PROMPT =
  'Du schreibst den Text für einen professionellen Flyer (Deutsch). Antworte NUR in diesen Zeilen, jede höchstens einmal außer PUNKT:\n' +
  'TITEL: kurz und stark (höchstens 6 Wörter)\nUNTERTITEL: ein Satz\nPUNKT: Stichpunkt (3 bis 5 Zeilen PUNKT, je höchstens 9 Wörter)\n' +
  'DATUM: falls passend, sonst leer\nORT: falls passend, sonst leer\nKONTAKT: Platzhalter wie [Telefon] / [E-Mail], wenn unbekannt\nAUFRUF: kurzer Aufruf zum Handeln\n' +
  'Erfinde keine echten Namen, Telefonnummern oder Adressen – nutze [Platzhalter]. Bei Gesundheitsthemen keine Heilversprechen und keine Dosierungen.';

export function chooseFlyerStyle(topic: string): Flyer['style'] {
  if (/fest|feier|party|geburtstag|hochzeit|grill|sommer|weihnacht|einladung/i.test(topic)) return 'fest';
  if (/pflege|gesund|patient|senior|hygiene|praxis|kranken|ausbildung|schule|lernen/i.test(topic)) return 'pflege';
  return 'business';
}

export function parseFlyer(ai: string, topic: string): Flyer | null {
  // nur Leerzeichen/Tabs – sonst „frisst“ ein leeres „DATUM:“ die nächste Zeile (gemessen 04.12.)
  const get = (k: string) => (ai.match(new RegExp(`^[ \\t]*\\**${k}\\**[ \\t]*:[ \\t]*(.*)$`, 'im'))?.[1] ?? '').replace(/\*\*/g, '').trim();
  const points = [...ai.matchAll(/^[ \t]*\**PUNKT\**[ \t]*:[ \t]*(.+)$/gim)]
    .map((m) => m[1].replace(/\*\*/g, '').replace(/^[•\-–*·]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 6);
  const title = get('TITEL');
  if (!title || points.length < 2) return null;
  const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  return {
    title: clip(title, 60),
    subtitle: clip(get('UNTERTITEL'), 140),
    points: points.map((p) => clip(p, 90)),
    date: clip(get('DATUM'), 60),
    place: clip(get('ORT'), 80),
    contact: clip(get('KONTAKT'), 100),
    call: clip(get('AUFRUF'), 80),
    style: chooseFlyerStyle(topic)
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

type FlyerTheme = { bg: string; band: string; accent: string; text: string; soft: string; onAccent?: string; accText?: string };
const THEMES: Record<Flyer['style'], FlyerTheme> = {
  pflege: { bg: '#0B2A44', band: '#0E3B5E', accent: '#29D3FF', text: '#FFFFFF', soft: '#CFEFFF' },
  business: { bg: '#1D1F24', band: '#2A2D34', accent: '#E8B54A', text: '#FFFFFF', soft: '#F2E3C0' },
  fest: { bg: '#3A0D4F', band: '#56166F', accent: '#FFB020', text: '#FFFFFF', soft: '#FFE3B0' }
};

/** 0.83: Farben aus „Mein Business-Design“ – Schrift und Flächen immer gut lesbar */
export function brandFlyerTheme(b: Brand): FlyerTheme {
  const text = readableOn(b.primary);
  return {
    bg: b.primary,
    band: mix(b.primary, text, 0.08),
    accent: b.accent,
    text,
    soft: mix(text, b.primary, 0.22),
    onAccent: readableOn(b.accent),
    // kleine Schrift in der Akzentfarbe nur, wenn sie sich genug vom Hintergrund abhebt
    accText: contrast(b.accent, b.primary) >= 3 ? b.accent : text
  };
}

/** A4-Seite (210 × 297 mm) als eigenständiges HTML – ohne Skripte, ohne externe Inhalte. 0.83: optional im Business-Design (Logo als data:-Bild). */
export function flyerHtml(f: Flyer, kit: { brand: Brand; logo: string } | null = null): string {
  const c = kit ? brandFlyerTheme(kit.brand) : THEMES[f.style];
  const font = kit ? brandFont(kit.brand).css : '"Segoe UI", Arial, sans-serif';
  const accText = c.accText ?? c.accent;
  const logo = kit && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(kit.logo) ? kit.logo : '';
  const tag = kit?.brand.name ? kit.brand.name : f.style === 'fest' ? 'Einladung' : f.style === 'pflege' ? 'Information' : 'Angebot';
  const foot = kit ? [kit.brand.name, kit.brand.slogan].filter(Boolean).join(' · ') : 'Erstellt mit HABIBI J.A.R.V.I.S.';
  const info = [f.date && `<div class="i"><b>Wann</b>${esc(f.date)}</div>`, f.place && `<div class="i"><b>Wo</b>${esc(f.place)}</div>`, f.contact && `<div class="i"><b>Kontakt</b>${esc(f.contact)}</div>`]
    .filter(Boolean)
    .join('');
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<style>
@page { size: A4; margin: 0 }
* { box-sizing: border-box; margin: 0; padding: 0 }
html, body { width: 210mm; height: 297mm }
body { font-family: ${font}; background: ${c.bg}; color: ${c.text}; position: relative; overflow: hidden }
.ring { position: absolute; border: 2px solid ${c.accent}; border-radius: 50%; opacity: .18 }
.r1 { width: 160mm; height: 160mm; right: -60mm; top: -50mm } .r2 { width: 110mm; height: 110mm; right: -35mm; top: -25mm; opacity: .28 }
.r3 { width: 90mm; height: 90mm; left: -40mm; bottom: 30mm; opacity: .12 }
.top { padding: 26mm 18mm 0 18mm; position: relative }
.tag { display: inline-block; font-size: 9pt; letter-spacing: 3px; color: ${accText}; border: 1px solid ${c.accent}; padding: 2mm 4mm; border-radius: 2mm; text-transform: uppercase }
h1 { font-size: 40pt; line-height: 1.05; margin-top: 9mm; font-weight: 800; letter-spacing: -.5px }
.bar { width: 28mm; height: 2mm; background: ${c.accent}; margin: 7mm 0 6mm; border-radius: 1mm }
.sub { font-size: 15pt; color: ${c.soft}; line-height: 1.35; max-width: 160mm }
.pts { margin: 14mm 18mm 0; background: ${c.band}; border-left: 2mm solid ${c.accent}; border-radius: 3mm; padding: 9mm 10mm }
.p { font-size: 14pt; line-height: 1.35; padding: 2.6mm 0 2.6mm 9mm; position: relative }
.p:before { content: ""; position: absolute; left: 0; top: 5.2mm; width: 3.2mm; height: 3.2mm; border-radius: 50%; background: ${c.accent} }
.info { display: flex; gap: 6mm; margin: 12mm 18mm 0 }
.i { flex: 1; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.14); border-radius: 3mm; padding: 5mm; font-size: 12pt; line-height: 1.3 }
.i b { display: block; font-size: 8.5pt; letter-spacing: 2px; text-transform: uppercase; color: ${accText}; margin-bottom: 1.5mm }
.call { position: absolute; left: 18mm; right: 18mm; bottom: 20mm; background: ${c.accent}; color: ${c.onAccent ?? c.bg}; font-size: 18pt; font-weight: 800; text-align: center; padding: 6mm; border-radius: 3mm }
.foot { position: absolute; left: 18mm; right: 18mm; bottom: 8mm; font-size: 7.5pt; opacity: .55; text-align: right }
.logo { position: absolute; top: 20mm; right: 18mm; background: #fff; border-radius: 3mm; padding: 3mm 4mm; display: flex; align-items: center }
.logo img { display: block; max-width: 50mm; max-height: 15mm }
</style></head><body>
<div class="ring r1"></div><div class="ring r2"></div><div class="ring r3"></div>
${logo ? `<div class="logo"><img src="${logo}" alt="Logo"></div>` : ''}
<div class="top"><span class="tag">${esc(tag)}</span>
<h1>${esc(f.title)}</h1><div class="bar"></div>${f.subtitle ? `<p class="sub">${esc(f.subtitle)}</p>` : ''}</div>
<div class="pts">${f.points.map((p) => `<div class="p">${esc(p)}</div>`).join('')}</div>
${info ? `<div class="info">${info}</div>` : ''}
${f.call ? `<div class="call">${esc(f.call)}</div>` : ''}
<div class="foot">${esc(foot)}</div>
</body></html>`;
}
