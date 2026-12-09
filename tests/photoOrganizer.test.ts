import { describe, expect, it } from 'vitest';
import {
  deletionCandidates,
  findDuplicates,
  groupPhotos,
  photoSummary,
  suggestAlbums,
  type PhotoInfo,
} from '../src/shared/photoOrganizer';

const PHOTOS: PhotoInfo[] = [
  { path: 'C:\\Fotos\\a.jpg', takenAt: '2026-12-01T10:00:00', sizeBytes: 2_000_000, hash: 'aaa' },
  { path: 'C:\\Fotos\\b.jpg', takenAt: '2026-12-15T12:00:00', sizeBytes: 3_000_000, hash: 'bbb' },
  { path: 'C:\\Fotos\\c.jpg', takenAt: '2026-11-20T09:00:00', sizeBytes: 1_500_000, hash: 'aaa' },
  { path: 'C:\\Fotos\\d.jpg', sizeBytes: 1_000_000 }, // kein Datum, kein Hash
  { path: 'C:\\Fotos\\e.jpg', takenAt: 'kein-datum', sizeBytes: 500_000, hash: 'ccc' },
];

describe('groupPhotos', () => {
  it('gruppiert nach Jahr-Monat, „ohne Datum“ zuletzt', () => {
    const groups = groupPhotos(PHOTOS);
    expect(groups.map((g) => g.key)).toEqual(['2026-12', '2026-11', 'ohne Datum']);
    expect(groups[0].label).toBe('Dezember 2026');
    expect(groups[0].photos).toHaveLength(2);
    expect(groups[2].photos).toHaveLength(2); // d (kein Datum) + e (ungültig)
    expect(groups[0].totalBytes).toBe(5_000_000);
  });

  it('leere Liste → keine Gruppen', () => {
    expect(groupPhotos([])).toEqual([]);
  });
});

describe('findDuplicates – nur mit Hash', () => {
  it('findet Gruppen mit gleichem Hash', () => {
    const r = findDuplicates(PHOTOS);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].hash).toBe('aaa');
    expect(r.groups[0].photos.map((p) => p.path)).toEqual(['C:\\Fotos\\a.jpg', 'C:\\Fotos\\c.jpg']);
    expect(r.groups[0].extraBytes).toBe(1_500_000);
  });

  it('ohne Hash ehrlich keine Duplikat-Aussage', () => {
    const noHash: PhotoInfo[] = [
      { path: 'x.jpg', sizeBytes: 1000 },
      { path: 'y.jpg', sizeBytes: 1000 }, // gleiche Größe, aber kein Hash
    ];
    const r = findDuplicates(noHash);
    expect(r.groups).toEqual([]);
    expect(r.withoutHash).toBe(2);
    expect(r.honestNote).toContain('keine Duplikate feststellen');
  });

  it('gemischt: Fotos ohne Hash werden nicht verglichen', () => {
    const r = findDuplicates(PHOTOS);
    expect(r.withoutHash).toBe(1);
    expect(r.honestNote).toContain('nicht verglichen');
  });
});

describe('suggestAlbums', () => {
  it('schlägt Monatsalben + „Ohne Datum“ vor', () => {
    const albums = suggestAlbums(groupPhotos(PHOTOS));
    expect(albums[0].name).toContain('Dezember 2026');
    expect(albums[0].photoCount).toBe(2);
    expect(albums.some((a) => a.name.includes('Ohne Datum'))).toBe(true);
  });
});

describe('photoSummary', () => {
  it('beschreibt Gruppen, Duplikate und Datenschutz ehrlich', () => {
    const s = photoSummary(PHOTOS);
    expect(s).toContain('5 Fotos');
    expect(s).toContain('Dezember 2026');
    expect(s).toContain('Duplikat-Gruppe');
    expect(s).toContain('ohne deine Freigabe');
    expect(s).toContain('nicht hochgeladen');
  });

  it('leer: lädt zum Ordner-Wählen ein', () => {
    expect(photoSummary([])).toContain('Noch keine Fotos gefunden');
  });
});

describe('deletionCandidates', () => {
  it('nur Vorschläge mit requiresApproval:true, erstes Exemplar bleibt', () => {
    const candidates = deletionCandidates(findDuplicates(PHOTOS));
    expect(candidates).toHaveLength(1);
    expect(candidates[0].path).toBe('C:\\Fotos\\c.jpg');
    expect(candidates[0].keepPath).toBe('C:\\Fotos\\a.jpg');
    expect(candidates[0].requiresApproval).toBe(true);
    expect(candidates[0].reason).toContain('einzeln freigibst');
  });

  it('keine Duplikate → keine Kandidaten', () => {
    expect(deletionCandidates(findDuplicates([{ path: 'a.jpg', sizeBytes: 1, hash: 'x' }]))).toEqual([]);
  });
});
