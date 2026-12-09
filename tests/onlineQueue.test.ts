import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { addToQueue, isQueueClearCommand, pruneQueue, QUEUE_MAX, QUEUE_MAX_AGE_MS, queueLabel, replayAnnouncement, type QueueItem } from '../src/shared/onlineQueue';
import { OnlineQueue } from '../src/main/onlineQueue';

const item = (text: string, kind: QueueItem['kind'], at = 0, id = text): QueueItem => ({ id, text, kind, at });

describe('0.73 Warteschlange – Logik', () => {
  it('gleiche Frage nur einmal, höchstens QUEUE_MAX', () => {
    let q: QueueItem[] = [];
    q = addToQueue(q, 'Wie wird das Wetter morgen?', 'wetter', 1, 'a');
    q = addToQueue(q, 'Jarvis, wie wird das Wetter morgen', 'wetter', 2, 'b');
    expect(q).toHaveLength(1);
    expect(q[0].id).toBe('b');
    for (let i = 0; i < 20; i++) q = addToQueue(q, `Frage ${i}`, 'mail', 10 + i, `m${i}`);
    expect(q).toHaveLength(QUEUE_MAX);
    expect(q[q.length - 1].id).toBe('m19');
  });
  it('alte Fragen verfallen', () => {
    const now = QUEUE_MAX_AGE_MS + 10;
    const r = pruneQueue([item('alt', 'wetter', 0), item('neu', 'mail', now - 5)], now);
    expect(r.keep.map((x) => x.text)).toEqual(['neu']);
    expect(r.expired.map((x) => x.text)).toEqual(['alt']);
  });
  it('Ansagen', () => {
    expect(replayAnnouncement([item('a', 'wetter')])).toBe('Das Internet ist wieder da. Ich hole deine Wetterfrage nach.');
    expect(queueLabel([item('a', 'wetter'), item('b', 'mail')])).toBe('deine Wetterfrage und deine Frage zu deinen Mails');
    expect(queueLabel([item('a', 'wetter'), item('b', 'wetter'), item('c', 'mail')])).toBe('3 gemerkte Fragen');
  });
  it('Befehl zum Leeren', () => {
    expect(isQueueClearCommand('Vergiss die gemerkten Fragen')).toBe(true);
    expect(isQueueClearCommand('Jarvis, lösch die Warteschlange!')).toBe(true);
    expect(isQueueClearCommand('Vergiss es')).toBe(false);
    expect(isQueueClearCommand('Lösch die Mail')).toBe(false);
  });
});

describe('0.73 Warteschlange – Speicher', () => {
  it('merken, nicht doppelt ausgeben, nachgeholt löschen, nach Neustart noch da', () => {
    const file = path.join(os.tmpdir(), `queue-${Date.now()}.json`);
    const q = new OnlineQueue(file, () => {});
    q.add('Wie wird das Wetter?', 'wetter', 1000);
    q.add('Habe ich neue Mails?', 'mail', 1000);
    expect(q.size(2000)).toBe(2);
    const due = q.take(2000);
    expect(due).toHaveLength(2);
    expect(q.take(3000)).toHaveLength(0); // läuft gerade
    expect(new OnlineQueue(file, () => {}).size(2000)).toBe(2);
    q.done([due[0].id]);
    expect(q.list().map((x) => x.kind)).toEqual(['mail']);
    expect(q.take(2000 + 11 * 60_000)).toHaveLength(1); // hängt → nach 10 min erneut
    expect(q.clear()).toBe(1);
    expect(fs.existsSync(file)).toBe(false);
  });
  it('kaputte Datei → leer, keine Abstürze', () => {
    const file = path.join(os.tmpdir(), `queue-bad-${Date.now()}.json`);
    fs.writeFileSync(file, '{kaputt');
    expect(new OnlineQueue(file, () => {}).size()).toBe(0);
    fs.writeFileSync(file, JSON.stringify([{ id: 1 }, { id: 'x', text: 'a', kind: 'boese', at: 1 }]));
    expect(new OnlineQueue(file, () => {}).size()).toBe(0);
    fs.rmSync(file, { force: true });
  });
});
