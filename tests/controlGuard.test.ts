import { describe, expect, it } from 'vitest';
import {
  armControl,
  canExecute,
  controlStatusText,
  disarmControl,
  newControlState,
  noteCommanded,
  parseControlCommand,
  physicalMouseMoved
} from '../src/shared/controlGuard';

describe('controlGuard', () => {
  it('Mausaktionen nur im Steuer-Modus, Pause/Statistik immer', () => {
    const off = newControlState();
    expect(canExecute(off, 'move')).toBe(false);
    expect(canExecute(off, 'click')).toBe(false);
    expect(canExecute(off, 'key')).toBe(false);
    expect(canExecute(off, 'pause')).toBe(true);
    expect(canExecute(off, 'stats')).toBe(true);
    const on = armControl(off, 1000);
    expect(canExecute(on, 'move')).toBe(true);
    expect(canExecute(on, 'scroll')).toBe(true);
  });

  it('Not-Aus: disarm sperrt Mausaktionen und merkt den Grund', () => {
    const s = disarmControl(armControl(newControlState(), 0), 'offene Hand');
    expect(canExecute(s, 'click')).toBe(false);
    expect(controlStatusText(s)).toContain('offene Hand');
  });

  it('echte Mausbewegung wird erkannt, eigene Befehle nicht', () => {
    let s = armControl(newControlState(), 0);
    s = noteCommanded(s, 500, 400, 1000);
    // Zeiger steht beim befohlenen Punkt → keine fremde Bewegung
    expect(physicalMouseMoved(s, { x: 505, y: 402 }, 2000)).toBe(false);
    // Karenzzeit: direkt nach dem Befehl zählt Mess-Versatz nicht
    expect(physicalMouseMoved(s, { x: 900, y: 400 }, 1100)).toBe(false);
    // Später weit weg → Alex hat die echte Maus bewegt
    expect(physicalMouseMoved(s, { x: 900, y: 400 }, 2000)).toBe(true);
    // Ohne Steuer-Modus nie
    expect(physicalMouseMoved(newControlState(), { x: 900, y: 400 }, 2000)).toBe(false);
  });

  it('Sprachbefehle für Steuer-Modus und Not-Aus', () => {
    expect(parseControlCommand('Steuer-Modus an')).toEqual({ kind: 'arm' });
    expect(parseControlCommand('Jarvis, Steuerung starten')).toEqual({ kind: 'arm' });
    expect(parseControlCommand('Not-Aus')).toEqual({ kind: 'disarm' });
    expect(parseControlCommand('Steuer-Modus aus')).toEqual({ kind: 'disarm' });
    expect(parseControlCommand('Wie ist das Wetter?')).toBeNull();
  });
});
