// 0.49: Wie lange Jarvis nach dem letzten gesprochenen Wort wartet, bevor er die Aufnahme beendet.
// Gemessen 04.12. (Protokoll, 500 Äußerungen): Spracherkennung ~0,4 s, erstes Wort der Antwort ~0,5 s –
// die größte Wartezeit war die feste Stille am Ende (1,5 s im Gespräch, 1,8 s per Knopf).
export interface EndSilence {
  conversation: number;
  button: number;
}

export function endSilence(morePause: boolean): EndSilence {
  // 0.54: wieder länger – 1,0 s zerschnitt Sätze an Denkpausen (gemessen 04.12. abends). Unfertige Sätze wartet listenFlow zusätzlich ab.
  return morePause ? { conversation: 2500, button: 2600 } : { conversation: 1600, button: 1800 };
}
