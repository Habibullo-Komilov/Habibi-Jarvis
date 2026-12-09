// Sichere Ablage der API-Schlüssel.
// Unter Windows verschlüsselt Electron's safeStorage mit DPAPI – an dein Windows-Benutzerkonto gebunden.
// In der Datei steht nur verschlüsselter Text; ohne dein Windows-Login ist er nicht lesbar.
import fs from 'node:fs';
import path from 'node:path';
import { ALL_PROVIDERS, type KeyStatus, type ProviderId } from '../shared/types';
import { readJsonFile, writeFileAtomic } from './safeWrite';

export interface Cipher {
  isAvailable(): Promise<boolean>;
  encrypt(plain: string): Promise<Buffer>;
  decrypt(enc: Buffer): Promise<string>;
}

/** Verbindet den Tresor mit Electron's safeStorage (Windows: DPAPI). */
export function electronCipher(ss: {
  isAsyncEncryptionAvailable(): Promise<boolean>;
  encryptStringAsync(s: string): Promise<Buffer>;
  decryptStringAsync(b: Buffer): Promise<{ result: string }>;
}): Cipher {
  return {
    isAvailable: () => ss.isAsyncEncryptionAvailable(),
    encrypt: (s) => ss.encryptStringAsync(s),
    decrypt: async (b) => (await ss.decryptStringAsync(b)).result
  };
}

const PROVIDERS: ProviderId[] = ALL_PROVIDERS;

/** Weitere Geheimnisse außer API-Schlüsseln (z. B. die private Kalender-Adresse) */
export type SecretName = ProviderId | 'calendar_ics' | 'google_client' | 'google_token' | `google_token:${string}` | 'outlook_client' | 'outlook_token';

export class SecretStore {
  private file: string;
  constructor(dir: string, private cipher: Cipher) {
    this.file = path.join(dir, 'secrets.json');
  }

  private readAll(): Partial<Record<SecretName, string>> {
    try {
      return readJsonFile(this.file);
    } catch {
      return {};
    }
  }

  private writeAll(data: Partial<Record<SecretName, string>>) {
    writeFileAtomic(this.file, JSON.stringify(data, null, 2), 0o600);
  }

  async set(provider: SecretName, key: string) {
    const clean = key.trim();
    if (!clean) throw new Error('Der Schlüssel ist leer.');
    // Leerzeichen sind bei eingefügten API-Schlüsseln ein Kopierfehler. Gespeicherte JSON-Daten (z. B. Google-Zugang mit
    // „scope“: Rechte durch Leerzeichen getrennt) dürfen sie enthalten. (0.76.1: verhinderte sonst jede Google-Anmeldung)
    const isJson = clean.startsWith('{') && (() => {
      try {
        return typeof JSON.parse(clean) === 'object';
      } catch {
        return false;
      }
    })();
    if (!isJson && /\s/.test(clean)) throw new Error('Der Schlüssel darf keine Leerzeichen enthalten.');
    if (!(await this.cipher.isAvailable())) {
      throw new Error('Sichere Verschlüsselung ist auf diesem System nicht verfügbar – Schlüssel wird nicht gespeichert.');
    }
    const all = this.readAll();
    all[provider] = (await this.cipher.encrypt(clean)).toString('base64');
    this.writeAll(all);
  }

  async get(provider: SecretName): Promise<string | null> {
    const enc = this.readAll()[provider];
    if (!enc) return null;
    try {
      return await this.cipher.decrypt(Buffer.from(enc, 'base64'));
    } catch {
      return null;
    }
  }

  /** Entfernt Schlüssel nicht mehr unterstützter Anbieter (Claude ab 0.11.0). Gibt die entfernten Namen zurück. */
  purgeLegacy(names: string[] = ['anthropic']): string[] {
    const all = this.readAll() as Record<string, string>;
    const gone = names.filter((n) => n in all);
    if (!gone.length) return [];
    for (const n of gone) delete all[n];
    this.writeAll(all);
    return gone;
  }

  delete(provider: SecretName) {
    const all = this.readAll();
    delete all[provider];
    this.writeAll(all);
  }

  async status(provider: ProviderId): Promise<KeyStatus> {
    const k = await this.get(provider);
    return { provider, configured: !!k, hint: k ? '…' + k.slice(-4) : undefined };
  }

  allStatus(): Promise<KeyStatus[]> {
    return Promise.all(PROVIDERS.map((p) => this.status(p)));
  }
}
