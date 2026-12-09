/**
 * Foto-Organizer (Phase 8, v1.3.0) für Habibi Jarvis.
 * Sortiert nur lokal – nichts wird hochgeladen, nichts gelöscht.
 * Löschvorschläge sind immer nur Vorschläge mit Freigabe pro Datei.
 * Familienfotos bleiben privat: Sie werden nur lokal gruppiert.
 * Ehrlich: Ohne Hash gibt es keine Duplikat-Aussage.
 */

export interface PhotoInfo {
  path: string;
  /** Aufnahmedatum (ISO-Text oder Date), falls bekannt. */
  takenAt?: string | Date;
  sizeBytes: number;
  /** Inhalts-Hash (z. B. SHA-256), falls berechnet. */
  hash?: string;
}

export interface PhotoGroup {
  /** Schlüssel, z. B. „2026-12“ oder „ohne Datum“. */
  key: string;
  /** Anzeige-Name, z. B. „Dezember 2026“. */
  label: string;
  photos: PhotoInfo[];
  totalBytes: number;
}

const MONTHS_DE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

/** Schlüssel „YYYY-MM“ aus einem Datum – oder null, wenn kein gültiges Datum. */
export function monthKey(takenAt?: string | Date): string | null {
  if (takenAt === undefined || takenAt === null || takenAt === '') return null;
  const d = takenAt instanceof Date ? takenAt : new Date(takenAt);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** Deutscher Monatsname aus einem Schlüssel „YYYY-MM“. */
export function monthLabel(key: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (!m) return key;
  const name = MONTHS_DE[Number(m[2]) - 1] ?? m[2];
  return `${name} ${m[1]}`;
}

/**
 * Gruppiert Fotos nach Jahr-Monat des Aufnahmedatums.
 * Fotos ohne (gültiges) Datum kommen ehrlich in die Gruppe „ohne Datum“.
 * Gruppen sind absteigend nach Datum sortiert, „ohne Datum“ steht zuletzt.
 */
export function groupPhotos(photos: PhotoInfo[]): PhotoGroup[] {
  const map = new Map<string, PhotoInfo[]>();
  for (const p of photos ?? []) {
    const key = monthKey(p.takenAt) ?? 'ohne Datum';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(p);
  }
  const groups: PhotoGroup[] = [...map.entries()].map(([key, list]) => ({
    key,
    label: key === 'ohne Datum' ? 'Ohne Datum' : monthLabel(key),
    photos: list,
    totalBytes: list.reduce((sum, p) => sum + (p.sizeBytes || 0), 0),
  }));
  groups.sort((a, b) => {
    if (a.key === 'ohne Datum') return 1;
    if (b.key === 'ohne Datum') return -1;
    return b.key.localeCompare(a.key);
  });
  return groups;
}

export interface DuplicateGroup {
  hash: string;
  photos: PhotoInfo[];
  /** Bytes, die die Kopien über das erste Exemplar hinaus belegen. */
  extraBytes: number;
}

export interface DuplicateResult {
  groups: DuplicateGroup[];
  /** Fotos ohne Hash – für sie gibt es ehrlich keine Duplikat-Aussage. */
  withoutHash: number;
  honestNote: string;
}

/**
 * Findet Duplikate: Gruppen mit gleichem Hash (mindestens 2 Dateien).
 * Nur Dateien MIT Hash werden verglichen. Ohne Hash macht Jarvis
 * ehrlich keine Duplikat-Aussage – gleiche Größe allein reicht nicht.
 */
export function findDuplicates(photos: PhotoInfo[]): DuplicateResult {
  const byHash = new Map<string, PhotoInfo[]>();
  let withoutHash = 0;
  for (const p of photos ?? []) {
    const h = (p.hash ?? '').trim();
    if (!h) {
      withoutHash++;
      continue;
    }
    if (!byHash.has(h)) byHash.set(h, []);
    byHash.get(h)!.push(p);
  }
  const groups: DuplicateGroup[] = [...byHash.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([hash, list]) => ({
      hash,
      photos: list,
      extraBytes: list.slice(1).reduce((sum, p) => sum + (p.sizeBytes || 0), 0),
    }))
    .sort((a, b) => b.extraBytes - a.extraBytes);

  const honestNote = (photos ?? []).length === 0
    ? 'Keine Fotos vorhanden – nichts zu vergleichen.'
    : withoutHash === (photos ?? []).length
      ? 'Für kein Foto liegt ein Hash vor – ohne Hash kann Jarvis ehrlich keine Duplikate feststellen. Gleiche Dateigröße allein beweist nichts.'
      : withoutHash > 0
        ? `${withoutHash} Foto${withoutHash === 1 ? '' : 's'} ohne Hash wurde${withoutHash === 1 ? '' : 'n'} nicht verglichen – für sie gibt es keine Duplikat-Aussage.`
        : 'Alle Fotos hatten einen Hash und konnten verglichen werden.';

  return { groups, withoutHash, honestNote };
}

export interface AlbumSuggestion {
  name: string;
  groupKey: string;
  photoCount: number;
  reason: string;
}

/** Schlägt Alben aus den Monatsgruppen vor (Name + Grund), löscht/verschiebt nichts. */
export function suggestAlbums(groups: PhotoGroup[]): AlbumSuggestion[] {
  return (groups ?? [])
    .filter((g) => g.photos.length > 0)
    .map((g) => ({
      name: g.key === 'ohne Datum' ? 'Ohne Datum – bitte sortieren' : `${g.label} – Fotos`,
      groupKey: g.key,
      photoCount: g.photos.length,
      reason: g.key === 'ohne Datum'
        ? 'Diese Fotos haben kein Aufnahmedatum – ein eigenes Album hilft beim Durchsehen.'
        : `${g.photos.length} Fotos aus dem ${g.label} – als Monatsalbum gut wiederzufinden.`,
    }));
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/** Deutscher Zusammenfassungs-Text. Ehrlich, lokal, ohne Upload/Löschung. */
export function photoSummary(photos: PhotoInfo[]): string {
  const list = photos ?? [];
  if (list.length === 0) {
    return 'Noch keine Fotos gefunden. Wähle einen Ordner auf diesem PC – Jarvis sortiert nur lokal und lädt nichts hoch.';
  }
  const groups = groupPhotos(list);
  const totalBytes = list.reduce((sum, p) => sum + (p.sizeBytes || 0), 0);
  const dated = groups.filter((g) => g.key !== 'ohne Datum');
  const undated = groups.find((g) => g.key === 'ohne Datum');
  const dups = findDuplicates(list);
  const parts = [
    `${list.length} Fotos (${formatBytes(totalBytes)}) in ${groups.length} Gruppe${groups.length === 1 ? '' : 'n'} gefunden.`,
  ];
  if (dated.length > 0) {
    parts.push(`Mit Datum: ${dated.map((g) => `${g.label} (${g.photos.length})`).join(', ')}.`);
  }
  if (undated) {
    parts.push(`${undated.photos.length} Foto${undated.photos.length === 1 ? '' : 's'} ohne Aufnahmedatum.`);
  }
  if (dups.groups.length > 0) {
    parts.push(`${dups.groups.length} Duplikat-Gruppe${dups.groups.length === 1 ? '' : 'n'} mit gleichem Hash gefunden (${formatBytes(dups.groups.reduce((s, g) => s + g.extraBytes, 0))} Kopien). Gelöscht wird nichts ohne deine Freigabe pro Datei.`);
  } else {
    parts.push(dups.honestNote);
  }
  parts.push('Alles bleibt auf diesem PC – Familienfotos werden nicht hochgeladen.');
  return parts.join(' ');
}

export interface DeletionCandidate {
  path: string;
  hash: string;
  sizeBytes: number;
  /** Das Exemplar, das behalten würde (erstes der Gruppe). */
  keepPath: string;
  /** Immer true: Löschen nur nach Alexs Freigabe für genau diese Datei. */
  requiresApproval: true;
  reason: string;
}

/**
 * Erstellt Lösch-VORSCHLÄGE aus Duplikat-Gruppen: Pro Gruppe bleibt
 * das erste Exemplar, die weiteren sind Kandidaten. Jeder Vorschlag
 * trägt `requiresApproval: true` – Jarvis löscht nie selbst.
 */
export function deletionCandidates(duplicates: DuplicateGroup[] | DuplicateResult): DeletionCandidate[] {
  const groups = Array.isArray(duplicates) ? duplicates : duplicates.groups;
  const candidates: DeletionCandidate[] = [];
  for (const g of groups ?? []) {
    if (!g.photos || g.photos.length < 2) continue;
    const keep = g.photos[0];
    for (const extra of g.photos.slice(1)) {
      candidates.push({
        path: extra.path,
        hash: g.hash,
        sizeBytes: extra.sizeBytes,
        keepPath: keep.path,
        requiresApproval: true,
        reason: `Gleicher Hash wie „${keep.path}“ – vermutlich eine Kopie. Löschen nur, wenn du diese Datei einzeln freigibst.`,
      });
    }
  }
  return candidates;
}
