// 0.83: „Mein Business-Design“ – Logo wählen (Kopie im Jarvis-Datenordner), anzeigen, entfernen; Design für die Datei-Bauer laden.
// Das Original des Inhabers wird nur gelesen, nie verändert oder gelöscht. Entfernt wird nur Jarvis' eigene Kopie.
import fs from 'node:fs';
import path from 'node:path';
import { BrowserWindow, dialog, ipcMain } from 'electron';
import type { MainCtx } from './context';
import { cleanBrand, imageInfo, LOGO_MAX_BYTES, logoDataUrl, type Brand, type BrandKit } from '../../shared/brand';

const LOGO_BASE = 'brand-logo';

/** Pfad der Logo-Kopie */
export const brandLogoPath = (dir: string, ext: 'png' | 'jpg') => path.join(dir, `${LOGO_BASE}.${ext}`);

/** Design + Logo lesen; null, wenn das Design aus ist */
export function loadBrandKit(dir: string, raw: unknown): BrandKit | null {
  const brand = cleanBrand(raw);
  if (!brand.on) return null;
  let logo: BrandKit['logo'] = null;
  if (brand.logo) {
    try {
      const file = brandLogoPath(dir, brand.logo);
      if (fs.existsSync(file) && fs.statSync(file).size <= LOGO_MAX_BYTES) {
        const data = fs.readFileSync(file);
        const info = imageInfo(data);
        if (info) logo = { ...info, data };
      }
    } catch {
      logo = null;
    }
  }
  return { brand, logo };
}

interface BrandDeps {
  dir: () => string;
  getBrand: () => unknown;
  /** speichert und meldet der Oberfläche die neuen Einstellungen */
  saveBrand: (b: Brand) => void;
  window: () => BrowserWindow | null;
}

export function registerBrandIpc(ctx: MainCtx, deps: BrandDeps) {
  const { wrap, log } = ctx;
  const currentLogo = () => {
    const b = cleanBrand(deps.getBrand());
    if (!b.logo) return null;
    try {
      const file = brandLogoPath(deps.dir(), b.logo);
      if (!fs.existsSync(file) || fs.statSync(file).size > LOGO_MAX_BYTES) return null;
      const data = fs.readFileSync(file);
      const info = imageInfo(data);
      return info ? { ...info, data } : null;
    } catch {
      return null;
    }
  };

  ipcMain.handle('brand:logo', () => logoDataUrl(currentLogo()));

  ipcMain.handle('brand:pickLogo', () =>
    wrap(async () => {
      let src = '';
      // Testmodus: feste Testdatei statt Dateidialog
      if (process.env.JARVIS_SMOKE === '1' && process.env.JARVIS_SMOKE_LOGO) src = process.env.JARVIS_SMOKE_LOGO;
      else {
        const w = deps.window();
        const opts = { title: 'Logo wählen (PNG oder JPG, höchstens 2 MB)', filters: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg'] }], properties: ['openFile' as const] };
        const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts);
        if (r.canceled || !r.filePaths[0]) return null;
        src = r.filePaths[0];
      }
      const st = fs.statSync(src);
      if (!st.isFile()) throw new Error('Das ist keine Datei.');
      if (st.size > LOGO_MAX_BYTES) throw new Error('Das Logo ist größer als 2 MB. Bitte eine kleinere Version nehmen.');
      const data = fs.readFileSync(src);
      const info = imageInfo(data);
      if (!info) throw new Error('Das Bild konnte ich nicht lesen. Bitte ein PNG oder JPG nehmen (mindestens 16 × 16 Pixel).');
      const dir = deps.dir();
      fs.mkdirSync(dir, { recursive: true });
      const target = brandLogoPath(dir, info.type);
      const tmp = target + '.tmp';
      fs.writeFileSync(tmp, data);
      fs.renameSync(tmp, target);
      // alte Kopie im anderen Format (nur Jarvis' eigene Datei) entfernen
      const other = brandLogoPath(dir, info.type === 'png' ? 'jpg' : 'png');
      if (fs.existsSync(other)) fs.unlinkSync(other);
      const next = { ...cleanBrand(deps.getBrand()), logo: info.type };
      deps.saveBrand(next);
      log(`Business-Design: Logo übernommen (${info.type}, ${info.width}x${info.height})`);
      return { brand: next, dataUrl: logoDataUrl({ ...info, data }), width: info.width, height: info.height };
    })
  );

  ipcMain.handle('brand:removeLogo', () =>
    wrap(async () => {
      for (const ext of ['png', 'jpg'] as const) {
        const f = brandLogoPath(deps.dir(), ext);
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
      const next = { ...cleanBrand(deps.getBrand()), logo: '' as const };
      deps.saveBrand(next);
      log('Business-Design: Logo-Kopie entfernt');
      return next;
    })
  );

  ipcMain.handle('brand:set', (_e, on: unknown) =>
    wrap(async () => {
      const next = { ...cleanBrand(deps.getBrand()), on: on === true };
      deps.saveBrand(next);
      return next;
    })
  );
}
