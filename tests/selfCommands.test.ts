import { describe, expect, it } from 'vitest';
import { nextVoice, parseSelfCommand, safePatch } from '../src/shared/selfCommands';
import type { VoiceInfo } from '../src/shared/voices';

const S = { speechRate: 1, piperLengthScale: 1.1, voiceVolume: 0.8 };
const p = (t: string) => parseSelfCommand(t, S);

describe('Selbst-Befehle (Teil 3)', () => {
  it('Stimme wechseln', () => {
    expect(p('Andere Stimme')).toEqual({ kind: 'voiceNext', gender: undefined });
    expect(p('Jarvis, nimm eine Frauenstimme')).toEqual({ kind: 'voiceNext', gender: 'w' });
    expect(p('sprich tiefer')).toEqual({ kind: 'voiceNext', gender: 'm' });
  });
  it('Tempo und Lautstärke', () => {
    const f = p('Sprich bitte schneller.');
    expect(f?.kind === 'patch' && f.patch).toEqual({ speechRate: 1.15, piperLengthScale: 1 });
    const l = p('Rede langsamer');
    expect(l?.kind === 'patch' && l.patch.piperLengthScale).toBe(1.2);
    const v = p('lauter');
    expect(v?.kind === 'patch' && v.patch.voiceVolume).toBe(0.95);
    const v2 = parseSelfCommand('lauter', { ...S, voiceVolume: 1 });
    expect(v2?.kind === 'patch' && v2.patch.voiceVolume).toBe(1);
  });
  it('Aussehen', () => {
    const g = p('Mach die Farbe grün');
    expect(g?.kind === 'patch' && g.patch.theme).toBe('green');
    const k = p('Zeig den Globus');
    expect(k?.kind === 'patch' && k.patch.coreView).toBe('globe');
    const c = p('Zeig das Hologramm');
    expect(c?.kind === 'patch' && c.patch.coreView).toBe('core');
  });
  it('Name, Wohnort, Anbieter, Kürzel', () => {
    const n = p('Nenn mich Habib');
    expect(n?.kind === 'patch' && n.patch.userName).toBe('Habib');
    expect(p('Ich wohne in Duisburg')).toEqual({ kind: 'place', name: 'Duisburg' });
    const g = p('Nimm Groq');
    expect(g?.kind === 'patch' && g.patch).toEqual({ provider: 'groq', providerAuto: false });
    const a = p('Anbieter automatisch');
    expect(a?.kind === 'patch' && a.patch.providerAuto).toBe(true);
    expect(p('Tastenkürzel Strg+Alt+K')).toEqual({ kind: 'shortcut', text: 'Strg+Alt+K' });
  });
  it('Kamera nur erlauben, nie heimlich einschalten', () => {
    const c = p('Kamera erlauben');
    expect(c?.kind === 'patch' && c.reply).toMatch(/klickst/);
    const off = p('Kamera aus');
    expect(off?.kind === 'patch' && off.patch.cameraEnabled).toBe(false);
  });
  it('lässt Fragen und lange Sätze an die KI', () => {
    expect(p('Wie stelle ich eine andere Stimme ein?')).toBeNull();
    expect(p('Erzähl mir etwas über die Geschichte von Duisburg und warum dort so viele Brücken stehen')).toBeNull();
    expect(p('Was ist das Wetter morgen')).toBeNull();
    expect(p('Schreib mir einen Brief')).toBeNull();
  });
  it('safePatch lässt nur erlaubte Felder durch', () => {
    expect(safePatch({ theme: 'gold', ollamaUrl: 'http://x' } as never)).toEqual({ theme: 'gold' });
  });
  it('nextVoice geht reihum, Piper zuerst', () => {
    const v = (id: string, engine: 'piper' | 'windows', name: string, gender: 'm' | 'w'): VoiceInfo => ({ id, engine, name, lang: 'de', gender });
    const list = [v('w:k', 'windows', 'Katja', 'w'), v('p:t', 'piper', 'Thorsten', 'm'), v('p:r', 'piper', 'Ramona', 'w')];
    expect(nextVoice('de', 'p:r', list)?.id).toBe('p:t');
    expect(nextVoice('de', 'w:k', list)?.id).toBe('p:r');
    expect(nextVoice('de', 'p:r', list, 'w')?.id).toBe('w:k');
    expect(nextVoice('de', 'p:t', list, 'm')).toBeNull();
  });
});
