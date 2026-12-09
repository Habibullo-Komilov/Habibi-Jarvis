// Einstellungen und Gesprächsverlauf – lokal als JSON im App-Datenordner
// (%APPDATA%\Habibi Jarvis). Ab Meilenstein 2 wandert das Gedächtnis in SQLite.
import fs from 'node:fs';
import path from 'node:path';
import { ALL_PROVIDERS, DEFAULT_SETTINGS, type ChatMessage, type Settings } from '../shared/types';
import { readJsonFile, writeJsonAtomic } from './safeWrite';
import { DEFAULT_TOGGLE_SHORTCUT, normalizeShortcut } from '../shared/shortcut';
import { isSafeWebUrl } from '../shared/desktopConfig';
import { cleanBrand } from '../shared/brand';

/**
 * JSON lesen. Fehlt die Datei → Standardwert. Ist sie beschädigt, wird sie vorher als „<Name>.defekt“ aufbewahrt,
 * damit beim nächsten Speichern nichts unwiederbringlich verloren geht (Wiederherstellen auch über die tägliche Sicherung).
 */
export function readJson<T>(file: string, fallback: T, onDamaged?: (file: string, err: unknown) => void): T {
  if (!fs.existsSync(file)) return fallback;
  try {
    return readJsonFile<T>(file);
  } catch (e) {
    try {
      const keep = `${file}.defekt`;
      if (!fs.existsSync(keep)) fs.copyFileSync(file, keep);
    } catch {
      /* Kopie nicht möglich – trotzdem weiter */
    }
    onDamaged?.(file, e);
    return fallback;
  }
}

function writeJson(file: string, data: unknown) {
  writeJsonAtomic(file, data);
}

export function mergeSettings(base: Settings, patch: Partial<Settings>): Settings {
  const merged: Settings = { ...base, ...patch, models: { ...base.models, ...(patch.models ?? {}) } };
  merged.contextMessages = Math.max(2, Math.min(200, Math.round(Number(merged.contextMessages) || 30)));
  merged.speechRate = Math.max(0.5, Math.min(2, Number(merged.speechRate) || 1));
  merged.followUpSeconds = Math.max(3, Math.min(30, Math.round(Number(merged.followUpSeconds) || 6)));
  if (!ALL_PROVIDERS.includes(merged.provider)) merged.provider = 'gemini';
  // Claude wurde entfernt: altes Modellfeld nicht weiterschleppen
  delete (merged.models as Record<string, string>).anthropic;
  merged.cloudFallback = merged.cloudFallback !== false;
  const wp = merged.weatherPlace as any;
  merged.weatherPlace =
    wp && typeof wp.name === 'string' && Number.isFinite(Number(wp.latitude)) && Number.isFinite(Number(wp.longitude))
      ? { name: wp.name, admin: wp.admin, country: wp.country, latitude: Number(wp.latitude), longitude: Number(wp.longitude) }
      : null;
  merged.homeAddress = typeof merged.homeAddress === 'string' ? merged.homeAddress.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : '';
  if (!['auto', 'online', 'offline'].includes(merged.aiMode)) merged.aiMode = 'auto';
  merged.ollamaUrl = String(merged.ollamaUrl || DEFAULT_SETTINGS.ollamaUrl).trim();
  merged.ollamaModel = String(merged.ollamaModel || DEFAULT_SETTINGS.ollamaModel).trim();
  // 2048–16384 Tokens: darüber wird es auf 16 GB RAM eng
  merged.ollamaNumCtx = Math.max(2048, Math.min(16384, Math.round(Number(merged.ollamaNumCtx) || 4096)));
  merged.ollamaKeepAliveMin = Math.max(0, Math.min(60, Math.round(Number(merged.ollamaKeepAliveMin) || 0)));
  if (!['low', 'medium', 'high'].includes(merged.geminiThinking)) merged.geminiThinking = 'low';
  merged.handSpeed = Math.max(0.6, Math.min(1.6, Number(merged.handSpeed) || 1));
  merged.handPreview = merged.handPreview === true;
  merged.handTwoHands = merged.handTwoHands !== false;
  merged.sttAutoLang = merged.sttAutoLang === true;
  merged.voiceFixed = merged.voiceFixed !== false;
  merged.speakShort = merged.speakShort !== false;
  merged.butlerStyle = merged.butlerStyle === true;
  if (!['normal', 'professionell', 'locker'].includes(merged.talkStyle)) merged.talkStyle = 'normal';
  if (!['gesicht', 'ruestung'].includes(merged.desktopAvatar)) merged.desktopAvatar = 'gesicht';
  merged.morePause = merged.morePause === true;
  merged.sttGroq = merged.sttGroq === true;
  merged.sttGroqMigrated = merged.sttGroqMigrated === true;
  merged.micDeviceId = typeof merged.micDeviceId === 'string' ? merged.micDeviceId.slice(0, 200) : '';
  merged.micNoiseSuppression = merged.micNoiseSuppression !== false;
  merged.micVoiceIsolation = merged.micVoiceIsolation !== false;
  merged.hearStrict = merged.hearStrict !== false;
  merged.talkShortcut = (typeof merged.talkShortcut === 'string' && normalizeShortcut(merged.talkShortcut)) || 'CommandOrControl+Alt+Shift+J';
  // 0.38.2: gespeicherte Kürzel mit Leertaste/Enter (lösten Knöpfe aus) → sicherer Standard
  if (/(^|\+)(Space|Enter)$/.test(merged.talkShortcut)) merged.talkShortcut = 'CommandOrControl+Alt+Shift+J';
  merged.micSetupResult = typeof merged.micSetupResult === 'string' ? merged.micSetupResult.slice(0, 80) : '';
  merged.handZoomOtherApps = merged.handZoomOtherApps === true;
  merged.toggleShortcut = normalizeShortcut(String(merged.toggleShortcut ?? '')) ?? DEFAULT_TOGGLE_SHORTCUT;
  merged.miniMode = merged.miniMode === true;
  merged.viewMode = merged.viewMode === 'desktop' ? 'desktop' : 'hud';
  if (!['hologram', 'minimal-dark', 'light'].includes(merged.designStyle)) merged.designStyle = 'hologram';
  merged.providerAuto = merged.providerAuto !== false;
  // Kacheln/Links: nur gültige Einträge, höchstens 16, Web nur https
  const tiles = Array.isArray(merged.desktopApps) ? merged.desktopApps : [];
  merged.desktopApps = tiles
    .filter((t) => t && typeof t.name === 'string' && t.name.trim())
    .slice(0, 16)
    .map((t) => ({ name: t.name.trim().slice(0, 40), icon: typeof t.icon === 'string' ? t.icon.slice(0, 4) : '▣' }));
  if (!merged.desktopApps.length) merged.desktopApps = DEFAULT_SETTINGS.desktopApps;
  const links = Array.isArray(merged.desktopWeb) ? merged.desktopWeb : [];
  merged.desktopWeb = links
    .filter((l) => l && typeof l.name === 'string' && typeof l.url === 'string' && isSafeWebUrl(l.url))
    .slice(0, 16)
    .map((l) => ({ name: l.name.trim().slice(0, 30), url: l.url }));
  if (!merged.desktopWeb.length) merged.desktopWeb = DEFAULT_SETTINGS.desktopWeb;
  merged.miniPinned = merged.miniPinned !== false;
  const mb = merged.miniBounds as Settings['miniBounds'];
  merged.miniBounds =
    mb && [mb.x, mb.y, mb.width, mb.height].every((n) => Number.isFinite(n)) && mb.width >= 280 && mb.height >= 300
      ? { x: Math.round(mb.x), y: Math.round(mb.y), width: Math.round(mb.width), height: Math.round(mb.height) }
      : null;
  merged.handCameraId = typeof merged.handCameraId === 'string' ? merged.handCameraId.slice(0, 200) : '';
  // 3D-Kern
  if (!['globe', 'core', 'cosmos'].includes(merged.coreView)) merged.coreView = 'core';
  merged.coreViewMigrated = merged.coreViewMigrated === true;
  if (!['auto', 'low', 'medium', 'high'].includes(merged.coreQuality)) merged.coreQuality = 'auto';
  merged.coreParticles = Math.max(25, Math.min(200, Math.round(Number(merged.coreParticles) || 100)));
  merged.coreSpeed = Math.max(0.5, Math.min(2, Number(merged.coreSpeed) || 1));
  merged.coreBrightness = Math.max(30, Math.min(150, Math.round(Number(merged.coreBrightness) || 100)));
  merged.coreRays = merged.coreRays !== false;
  if (!['piper', 'windows'].includes(merged.ttsEngine)) merged.ttsEngine = 'piper';
  if (!['whisper', 'gemini'].includes(merged.sttEngine)) merged.sttEngine = 'whisper';
  merged.offlineStt = merged.offlineStt !== false;
  merged.piperLengthScale = Math.max(0.8, Math.min(1.6, Number(merged.piperLengthScale) || 1.15));
  // V1 Stimmen: nur bekannte Sprachen, nur Piper-/Windows-IDs, Lautstärke 0…1
  const vp = (merged.voicePerLang && typeof merged.voicePerLang === 'object' ? merged.voicePerLang : {}) as Record<string, unknown>;
  merged.voicePerLang = {};
  for (const l of ['de', 'en', 'ru', 'fa', 'tg'] as const) {
    const id = vp[l];
    if (typeof id === 'string' && /^(piper|windows|gemini):.{1,200}$/.test(id)) merged.voicePerLang[l] = id;
  }
  // 0.55: Ersatzstimmen (nur Piper/Windows)
  const vb = (merged.voiceBackup && typeof merged.voiceBackup === 'object' ? merged.voiceBackup : {}) as Record<string, unknown>;
  merged.voiceBackup = {};
  for (const l of ['de', 'en', 'ru', 'fa', 'tg'] as const) {
    const id = vb[l];
    if (typeof id === 'string' && /^(piper|windows):.{1,200}$/.test(id)) merged.voiceBackup[l] = id;
  }
  merged.geminiVoicesMigrated = merged.geminiVoicesMigrated === true;
  merged.voiceDefault = typeof merged.voiceDefault === 'string' && /^(piper|windows|gemini):.{1,200}$/.test(merged.voiceDefault) ? merged.voiceDefault : '';
  if (!['piper-windows', 'windows-piper', 'off'].includes(merged.voiceFallback)) merged.voiceFallback = 'piper-windows';
  const vol = Number(merged.voiceVolume);
  merged.voiceVolume = Number.isFinite(vol) ? Math.max(0.05, Math.min(1, vol)) : 1;
  merged.voicesMigrated = merged.voicesMigrated === true;
  for (const k of ['autoStart', 'runInBackground', 'clapWake', 'wakeWord', 'autoMorning', 'autoEvening', 'conversationMode'] as const) merged[k] = merged[k] !== false;
  merged.cameraEnabled = merged.cameraEnabled === true; // Kamera nur, wenn ausdrücklich eingeschaltet
  merged.phoneBridge = merged.phoneBridge === true;
  merged.memoryToAi = merged.memoryToAi !== false; // 0.58: Gedächtnis standardmäßig an // 0.56: Handy-Brücke nur, wenn ausdrücklich eingeschaltet
  merged.autoMemory = merged.autoMemory !== false; // 0.93: Auto-Gedächtnis standardmäßig an (abschaltbar)
  merged.confirmTranscript = merged.confirmTranscript !== false; // 0.93: Gehörtes vor dem Senden zeigen (Standard an)
  // 0.95: Notfall-Daten + Bildschirm-Sehen
  merged.emergencyAddress = typeof merged.emergencyAddress === 'string' ? merged.emergencyAddress.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : '';
  merged.trustedName = typeof merged.trustedName === 'string' ? merged.trustedName.replace(/[\r\n]+/g, ' ').trim().slice(0, 60) : '';
  merged.trustedPhone = typeof merged.trustedPhone === 'string' ? merged.trustedPhone.replace(/[^+\d\s/-]/g, '').trim().slice(0, 30) : '';
  merged.screenSeeEnabled = merged.screenSeeEnabled !== false; // Standard an
  merged.kerstinVoiceMigrated = merged.kerstinVoiceMigrated === true;
  for (const k of ['clapSensitivity', 'wakeSensitivity'] as const) {
    const v = Number(merged[k]);
    merged[k] = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
  }
  // 0.83: Business-Design streng prüfen (Farben, Schrift aus fester Liste, Texte gekürzt)
  merged.brand = cleanBrand(merged.brand);
  return merged;
}

/** Bisheriger Standard bis 0.2.0 – wird einmalig auf den neuen Standard umgestellt. */
export const OLD_GEMINI_DEFAULT = 'gemini-3.6-flash';

/**
 * Einmalige Umstellung beim Update auf 0.3.0: Wer noch den alten Standard „gemini-3.6-flash“ hatte,
 * bekommt „gemini-3.8-flash“. Bewusst gewählte andere Modelle bleiben unverändert.
 * Gibt die neuen Rohdaten zurück, oder null, wenn nichts zu tun ist.
 */
export function migrateSettings(raw: Record<string, any>): Record<string, any> | null {
  if (raw.migratedGemini38) return null;
  const next: Record<string, any> = { ...raw, migratedGemini38: true };
  if (raw.models?.gemini === OLD_GEMINI_DEFAULT) next.models = { ...raw.models, gemini: DEFAULT_SETTINGS.models.gemini };
  return next;
}

export class AppStore {
  constructor(private dir: string) {
    const file = path.join(dir, 'settings.json');
    if (fs.existsSync(file)) {
      const next = migrateSettings(readJson<Record<string, any>>(file, {}));
      if (next) writeJson(file, next);
    }
  }

  getSettings(): Settings {
    return mergeSettings(DEFAULT_SETTINGS, readJson<Partial<Settings>>(path.join(this.dir, 'settings.json'), {}));
  }

  saveSettings(patch: Partial<Settings>): Settings {
    const s = mergeSettings(this.getSettings(), patch);
    writeJson(path.join(this.dir, 'settings.json'), s);
    return s;
  }

  loadHistory(): ChatMessage[] {
    const h = readJson<ChatMessage[]>(path.join(this.dir, 'history.json'), []);
    return Array.isArray(h) ? h : [];
  }

  saveHistory(msgs: ChatMessage[]) {
    writeJson(path.join(this.dir, 'history.json'), msgs.slice(-500));
  }

  clearHistory() {
    writeJson(path.join(this.dir, 'history.json'), []);
  }
}

/** Nimmt nur die letzten N Nachrichten als Kontext, ohne Fehlermeldungen. */
export function buildContext<T extends { role: string; content: string; error?: boolean }>(msgs: T[], max: number) {
  return msgs.filter((m) => !m.error && m.content.trim()).slice(-max);
}
