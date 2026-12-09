// 0.38.2 SICHERHEIT: Herunterfahren/Neustarten/Papierkorb leeren nur nach einem ECHTEN Maus- oder Fingerklick.
// Vorfall 28.11.2026: Ein Tastenkürzel mit Leertaste hat den markierten „Bestätigen“-Knopf ausgelöst und der Laptop
// wurde heruntergefahren – die alte Prüfung (isTrusted, detail > 0) hat das nicht erkannt.
// Tastatur-Auslösung liefert pointerType '' – nur 'mouse', 'pen' oder 'touch' zählen.

export interface ClickLike {
  isTrusted: boolean;
  detail: number;
  pointerType?: string;
}

/** true nur für einen echten Zeiger-Klick (Maus, Stift, Finger) – nie für Tastatur, Programm oder Geste */
export function isRealPointerClick(e: ClickLike): boolean {
  if (!e.isTrusted || e.detail < 1) return false;
  return e.pointerType === 'mouse' || e.pointerType === 'pen' || e.pointerType === 'touch';
}

/** Tasten, die markierte Knöpfe auslösen – dürfen in keinem Jarvis-Tastenkürzel vorkommen */
export function shortcutPressesButtons(accel: string): boolean {
  return /(^|\+)(Space|Enter)$/.test(accel);
}
