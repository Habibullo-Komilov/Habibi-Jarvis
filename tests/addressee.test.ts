// Ansprache-Prüfung (nur lokale Regeln). Nicht perfekt – diese Tests halten fest, was sicher klappen muss.
import { describe, expect, it } from 'vitest';
import { isAddressed } from '../src/shared/addressee';

const yes = (t: string, o = {}) => expect(isAddressed(t, o).addressed, t).toBe(true);
const no = (t: string, o = {}) => expect(isAddressed(t, o).addressed, t).toBe(false);

describe('erster Satz nach „Hey Jarvis“ gilt immer', () => {
  it('auch ohne Frageform', () => yes('Mir ist langweilig', { firstAfterWake: true }));
});

describe('echte Folgefragen und kurze Antworten (DE/EN/RU)', () => {
  it('Fragen und Bitten', () => {
    for (const t of ['Wie wird das Wetter morgen?', 'was steht heute im Kalender', 'Öffne bitte Word', 'Erinnere mich um acht', 'Kannst du das wiederholen',
      'What time is it', 'Open the calculator please', 'Can you explain that',
      'Какая погода завтра', 'Открой калькулятор', 'Расскажи мне анекдот', 'Сколько сейчас времени']) yes(t);
  });
  it('Anschlussfragen', () => {
    for (const t of ['Und morgen?', 'und in Berlin', 'And tomorrow?', 'А завтра?', 'И в Москве']) yes(t);
  });
  it('kurze Antworten, wenn Jarvis gerade gefragt hat', () => {
    const lastAnswer = 'Soll ich die Erinnerung speichern?';
    for (const t of ['Ja', 'Nein danke', 'Morgen um acht', 'Yes', 'Да']) yes(t, { lastAnswer });
  });
  it('Name im Satz – auch falsch erkannt oder kyrillisch', () => {
    for (const t of ['Jarvis, mir ist kalt', 'Jaarvis das stimmt nicht', 'Джарвис, послушай']) yes(t);
  });
  it('lange Sätze werden NICHT wegen der Länge verworfen', () => {
    yes('Kannst du mir bitte ausführlich erklären, wie ich meine Steuererklärung für das letzte Jahr am besten vorbereite, welche Unterlagen ich brauche und bis wann ich sie abgeben muss, damit ich keine Verspätungszuschläge zahlen muss');
  });
});

describe('nicht angesprochen → ignoriert', () => {
  it('„Danke“ allein löst keine Ansprache aus', () => {
    no('Danke');
    no('Vielen Dank');
  });
  it('typische Fernseh-, Lied- und Erzählsätze', () => {
    for (const t of ['Heute zeigen wir Ihnen die neuesten Nachrichten aus aller Welt', 'Das Spiel endete zwei zu eins', 'Сука ведь меня даже своему брату представила',
      'Братик пойдем домой вместе', 'And now the weather for the weekend', 'Ich liebe dich so sehr baby']) no(t);
  });
  it('kurze Antworten zählen NICHT, wenn Jarvis gar nichts gefragt hat', () => {
    no('Ja genau so war das gestern', { lastAnswer: 'Morgen wird es sonnig.' });
  });
});

describe('Jarvis hört sich nicht selbst', () => {
  it('Echo seiner letzten Antwort wird verworfen – auch mit Namen, auch auf Russisch, auch als erster Satz', () => {
    no('Morgen wird es sonnig bei zwölf Grad Jarvis', { lastAnswer: 'Morgen wird es sonnig bei zwölf Grad.' });
    no('Конечно пойдем вместе куда хочешь', { lastAnswer: 'Конечно, Хабибулло, пойдем вместе. Куда ты хочешь направиться?' });
    no('sonnig bei zwölf Grad morgen', { firstAfterWake: true, lastAnswer: 'Morgen wird es sonnig bei zwölf Grad.' });
  });
});

describe('Grenzen der Regeln (ehrlich festgehalten)', () => {
  it('ein Fernsehsatz, der wie eine Frage klingt, kommt durch – dafür bräuchte es eine KI-Prüfung', () => {
    expect(isAddressed('Какая сегодня погода в Москве?').addressed).toBe(true);
  });
});

describe('0.37: bekannte Befehle gelten als angesprochen', () => {
  it('kurzer Befehl ohne Namen wird angenommen', () => {
    expect(isAddressed('Lauter', { isCommand: true })).toEqual({ addressed: true, reason: 'befehl' });
    expect(isAddressed('Lauter', {}).addressed).toBe(false);
  });
});

describe('0.38: strenger Hör-Modus – echte Hintergrund-Sätze aus dem Protokoll', () => {
  const bg = [
    'Warum kommen fast alle Afghanen eigentlich immer nur nach Deutschland?',
    'Bundeskanzler, wie sieht es eigentlich aus mit Geld?',
    'Das ist das. Der Name des Autos. Der ist schon weg.',
    'Ich bin der Typ, der Olaf als Maniak genannt hat.',
    'Und dann lief der vorbei.'
  ];
  it('Hintergrund wird ignoriert', () => {
    for (const s of bg) expect(isAddressed(s, { strict: true }).addressed).toBe(false);
  });
  it('Name, Befehl und Antwort auf Frage kommen durch', () => {
    expect(isAddressed('Jarvis, wie wird das Wetter?', { strict: true }).addressed).toBe(true);
    expect(isAddressed('Öffne Word', { strict: true, isCommand: true }).addressed).toBe(true);
    expect(isAddressed('Ja, gerne', { strict: true, lastAnswer: 'Soll ich das speichern?' }).addressed).toBe(true);
  });
});
