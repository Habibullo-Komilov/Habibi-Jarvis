// Schritt a: Tastenkürzel, Mini-Fenster-Position und Sprachbefehl „Mini-Modus“
import { describe, expect, it } from 'vitest';
import { DEFAULT_TOGGLE_SHORTCUT, boundsVisible, miniBoundsFor, normalizeShortcut, parseMiniCommand, shortcutLabel } from '../src/shared/shortcut';
import { DEFAULT_SETTINGS } from '../src/shared/types';

describe('Tastenkürzel', () => {
  it('Standard ist Strg+Alt+J', () => {
    expect(DEFAULT_SETTINGS.toggleShortcut).toBe(DEFAULT_TOGGLE_SHORTCUT);
    expect(shortcutLabel(DEFAULT_TOGGLE_SHORTCUT)).toBe('Strg+Alt+J');
  });
  it('versteht deutsche und englische Schreibweisen', () => {
    expect(normalizeShortcut('Strg+Alt+J')).toBe('CommandOrControl+Alt+J');
    expect(normalizeShortcut('ctrl + alt + j')).toBe('CommandOrControl+Alt+J');
    expect(normalizeShortcut('Alt+Umschalt+K')).toBe('Alt+Shift+K');
    expect(normalizeShortcut('Strg+Leertaste')).toBe('CommandOrControl+Space');
    expect(normalizeShortcut('Strg+Alt+F12')).toBe('CommandOrControl+Alt+F12');
  });
  it('lehnt Unsinn und gefährliche Kürzel ab (ohne Strg/Alt würde ein Buchstabe beim Tippen fehlen)', () => {
    for (const bad of ['J', 'Umschalt+J', 'Strg', 'Strg+Alt', 'Strg+J+K', 'Strg+ä', '', 'Win+J']) expect(normalizeShortcut(bad), bad).toBeNull();
  });
  it('Anzeige auf Deutsch', () => {
    expect(shortcutLabel('CommandOrControl+Shift+Space')).toBe('Strg+Umschalt+Leertaste');
  });
});

describe('Mini-Fenster', () => {
  const work = { x: 0, y: 0, width: 1920, height: 1032 };
  it('sitzt unten rechts über der Taskleiste', () => {
    const b = miniBoundsFor(work);
    expect(b).toEqual({ x: 1920 - 380 - 12, y: 1032 - 560 - 12, width: 380, height: 560 });
  });
  it('passt sich kleinen Bildschirmen an', () => {
    const b = miniBoundsFor({ x: 0, y: 0, width: 360, height: 500 });
    expect(b.width).toBeLessThanOrEqual(336);
    expect(b.x).toBeGreaterThanOrEqual(0);
  });
  it('gemerkte Position nur, wenn sie noch auf einem Bildschirm liegt', () => {
    expect(boundsVisible({ x: 1500, y: 400, width: 380, height: 560 }, [work])).toBe(true);
    expect(boundsVisible({ x: 3000, y: 400, width: 380, height: 560 }, [work])).toBe(false);
  });
});

describe('Sprachbefehl', () => {
  it('Mini-Modus an', () => {
    for (const t of ['Mini-Modus', 'Jarvis, Mini-Modus', 'mini modus an', 'Mach dich klein', 'Minifenster bitte']) expect(parseMiniCommand(t), t).toBe(true);
  });
  it('zurück zum großen Fenster', () => {
    for (const t of ['Vollbild', 'Mini-Modus aus', 'mach dich wieder groß', 'HUD-Modus']) expect(parseMiniCommand(t), t).toBe(false);
  });
  it('normale Sätze sind kein Befehl', () => {
    for (const t of ['Wie groß ist Berlin?', 'Erklär mir den Mini-Modus von Windows', 'Mach mir einen kleinen Text']) expect(parseMiniCommand(t), t).toBeNull();
  });
});
