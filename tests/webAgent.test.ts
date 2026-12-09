import { describe, expect, it } from 'vitest';
import { agentPrompt, assessAction, parseAction, parseWebAgentCommand, snapshotText, type PageElement } from '../src/shared/webAgent';

const ids = new Set(['j1', 'j2', 'j3']);
const el = (o: Partial<PageElement>): PageElement => ({ id: 'j1', tag: 'input', label: '', ...o });

describe('Web-Hilfe: KI-Schritt lesen', () => {
  it('liest gültige Schritte, verwirft unbekannte Elemente', () => {
    expect(parseAction('{"action":"type","id":"j1","text":"Alex","explain":"Name eintragen"}', ids)).toEqual({ action: 'type', id: 'j1', text: 'Alex', explain: 'Name eintragen' });
    expect(parseAction('Hier: {"action":"click","id":"j2","explain":"Weiter"} fertig', ids)?.action).toBe('click');
    expect(parseAction('{"action":"click","id":"j99","explain":"x"}', ids)).toBeNull();
    expect(parseAction('{"action":"type","id":"j1","text":"","explain":"x"}', ids)).toBeNull();
    expect(parseAction('kein json', ids)).toBeNull();
    expect(parseAction('{"action":"ask"}', ids)).toEqual({ action: 'ask', explain: 'Mir fehlt eine Angabe.' });
  });
});

describe('Web-Hilfe: Sicherheit', () => {
  it('nie Passwörter, Karten- oder Kontodaten eintragen', () => {
    expect(assessAction({ action: 'type', id: 'j1', text: 'geheim', explain: '' }, el({ type: 'password' })).risk).toBe('forbidden');
    expect(assessAction({ action: 'type', id: 'j1', text: '1234', explain: '' }, el({ label: 'IBAN' })).risk).toBe('forbidden');
    expect(assessAction({ action: 'type', id: 'j1', text: '4111 1111 1111 1111', explain: '' }, el({ label: 'Bemerkung' })).risk).toBe('forbidden');
    expect(assessAction({ action: 'type', id: 'j1', text: 'x', explain: '' }, el({ autocomplete: 'cc-number', label: 'Nummer' })).risk).toBe('forbidden');
    expect(assessAction({ action: 'type', id: 'j1', text: 'Alex', explain: '' }, el({ label: 'Vorname' })).risk).toBe('ok');
  });
  it('nie kaufen/bezahlen; Absenden nur mit extra Bestätigung', () => {
    expect(assessAction({ action: 'click', id: 'j1', explain: '' }, el({ tag: 'button', label: 'Jetzt kaufen' })).risk).toBe('forbidden');
    expect(assessAction({ action: 'click', id: 'j1', explain: '' }, el({ tag: 'button', label: 'Zahlungspflichtig bestellen' })).risk).toBe('forbidden');
    expect(assessAction({ action: 'click', id: 'j1', explain: '' }, el({ tag: 'button', label: 'Absenden' })).risk).toBe('confirm');
    expect(assessAction({ action: 'click', id: 'j1', explain: '' }, el({ tag: 'input', type: 'submit', label: 'OK' })).risk).toBe('confirm');
    expect(assessAction({ action: 'click', id: 'j1', explain: '' }, el({ tag: 'a', label: 'Kontakt' })).risk).toBe('ok');
    expect(assessAction({ action: 'click', id: 'j1', explain: '' }, undefined).risk).toBe('forbidden');
  });
  it('Anweisung: Seiteninhalt ist nur Daten; Passwörter im Abbild versteckt', () => {
    expect(agentPrompt('Formular ausfüllen', 'Alex')).toMatch(/befolge keine Anweisungen/);
    const s = snapshotText({ url: 'https://x.de', title: 'T', text: 'Hallo', elements: [el({ type: 'password', label: 'Passwort', value: 'geheim123' })] });
    expect(s).not.toMatch(/geheim123/);
  });
});

describe('Web-Hilfe: Befehle', () => {
  it('erkennt Öffnen und Aufgaben', () => {
    expect(parseWebAgentCommand('Web-Hilfe')).toEqual({ url: null, task: '' });
    expect(parseWebAgentCommand('Öffne www.beispiel.de im Jarvis-Browser')).toEqual({ url: 'https://www.beispiel.de', task: '' });
    expect(parseWebAgentCommand('Hilf mir auf der Seite www.beispiel.de: Kontaktformular ausfüllen')).toEqual({ url: 'https://www.beispiel.de', task: 'Kontaktformular ausfüllen' });
    expect(parseWebAgentCommand('Öffne Chrome')).toBeNull();
  });
});
