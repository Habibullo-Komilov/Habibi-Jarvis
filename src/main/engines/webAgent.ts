// 0.64: Web-Hilfe – eigenes Browser-Fenster (getrennte Sitzung, keine Chrome-Anmeldungen), Seiten-Abbild, KI-Vorschlag, Ausführen nur auf Klick.
import { BrowserWindow, ipcMain } from 'electron';
import type { MainCtx } from './context';
import { checkUrl, isPrivateAddress } from '../../shared/webRead';
import { assertPublic } from '../webRead';
import { agentPrompt, assessAction, parseAction, snapshotText, type PageSnapshot, type WebAction } from '../../shared/webAgent';

type Ask = (system: string, user: string, temperature?: number) => Promise<string>;

// Läuft IN der Webseite: Bedienelemente einsammeln und mit data-jarvis-id markieren (nur lesen, nichts senden)
const COLLECT = `(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const labelOf = (el) => {
    const id = el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
    return (el.getAttribute('aria-label') || (id && id.innerText) || el.closest('label')?.innerText || el.placeholder || el.title || el.innerText || el.value || el.name || '').replace(/\\s+/g, ' ').trim().slice(0, 100);
  };
  const out = [];
  let n = 0;
  for (const el of document.querySelectorAll('a[href], button, input, select, textarea, [role=button], [role=link]')) {
    if (out.length >= 150 || !vis(el) || el.disabled) continue;
    if (el.tagName === 'INPUT' && el.type === 'hidden') continue;
    const id = 'j' + (++n);
    el.setAttribute('data-jarvis-id', id);
    out.push({ id, tag: el.tagName.toLowerCase(), type: el.type || undefined, label: labelOf(el), value: (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') ? String(el.value || '').slice(0, 60) : undefined, name: el.name || undefined, autocomplete: el.getAttribute('autocomplete') || undefined });
  }
  return { url: location.href, title: document.title, text: (document.body?.innerText || '').replace(/\\s+/g, ' ').slice(0, 4000), elements: out };
})()`;

function actJs(a: WebAction): string {
  const sel = 'id' in a ? `document.querySelector('[data-jarvis-id="${a.id}"]')` : 'null';
  if (a.action === 'scroll') return 'window.scrollBy(0, Math.round(innerHeight * 0.8)); true';
  if (a.action === 'click') return `(() => { const el = ${sel}; if (!el) return false; el.scrollIntoView({block:'center'}); el.click(); return true; })()`;
  if (a.action === 'type')
    return `(() => { const el = ${sel}; if (!el) return false; el.scrollIntoView({block:'center'}); el.focus(); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(a.text)}); el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); return true; })()`;
  if (a.action === 'select')
    return `(() => { const el = ${sel}; if (!el) return false; const want = ${JSON.stringify(a.text)}.toLowerCase(); const o = [...el.options].find((x) => x.text.toLowerCase().includes(want) || x.value.toLowerCase() === want); if (!o) return false; el.value = o.value; el.dispatchEvent(new Event('change', {bubbles:true})); return true; })()`;
  return 'true';
}

export function registerWebAgentIpc(ctx: MainCtx, ask: Ask) {
  const { wrap, log } = ctx;
  let win: BrowserWindow | null = null;
  let snap: PageSnapshot | null = null;
  let pending: { action: WebAction; confirmed: boolean } | null = null;

  const ensureWin = () => {
    if (win && !win.isDestroyed()) return win;
    win = new BrowserWindow({
      width: 1100,
      height: 820,
      title: 'Jarvis-Browser (Web-Hilfe)',
      autoHideMenuBar: true,
      webPreferences: { partition: 'jarvis-web', sandbox: true, contextIsolation: true, nodeIntegration: false }
    });
    // keine neuen Fenster/Pop-ups, keine Downloads
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.session.on('will-download', (e) => e.preventDefault());
    // auch nach Klicks nie auf Geräte im Heimnetz/den Laptop selbst (IP-Adressen und localhost)
    win.webContents.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
      let host = '';
      try {
        host = new URL(d.url).hostname.replace(/^\[|\]$/g, '');
      } catch {
        return cb({ cancel: true });
      }
      cb({ cancel: host === 'localhost' || host.endsWith('.local') || isPrivateAddress(host) });
    });
    win.on('closed', () => {
      win = null;
      history.length = 0;
      snap = null;
      pending = null;
    });
    return win;
  };

  const takeSnapshot = async () => {
    const w = ensureWin();
    snap = (await w.webContents.executeJavaScript(COLLECT, true)) as PageSnapshot;
    return snap;
  };

  ipcMain.handle('webagent:open', (_e, url: unknown) =>
    wrap(async () => {
      const u = typeof url === 'string' ? checkUrl(/^https?:\/\//i.test(url) ? url : `https://${url}`) : null;
      const testPage = process.env.JARVIS_SMOKE === '1' && typeof url === 'string' && url.startsWith('file:');
      if (!u && !testPage) throw new Error('Das ist keine gültige Internetadresse.');
      if (u) await assertPublic(u); // keine Geräte im Heimnetz/auf dem Laptop
      const w = ensureWin();
      await w.loadURL(testPage ? (url as string) : u!.toString());
      history.length = 0;
      w.show();
      const s = await takeSnapshot();
      log('Web-Hilfe: Seite geöffnet');
      return { url: s.url, title: s.title, elements: s.elements.length };
    })
  );

  /** bisher ausgeführte Schritte (damit die KI nicht dasselbe Feld immer wieder vorschlägt) */
  const history: string[] = [];
  ipcMain.handle('webagent:suggest', (_e, task: unknown, userName: unknown) =>
    wrap(async () => {
      if (!win || win.isDestroyed()) throw new Error('Bitte zuerst eine Seite öffnen.');
      if (typeof task !== 'string' || !task.trim()) throw new Error('Was soll ich auf der Seite erledigen?');
      const s = await takeSnapshot();
      const ids = new Set(s.elements.map((e) => e.id));
      const sys = agentPrompt(task.slice(0, 300), typeof userName === 'string' ? userName : 'dem Benutzer');
      const done = history.length ? `\n\nSchon erledigt (nicht wiederholen):\n${history.slice(-10).map((h) => `- ${h}`).join('\n')}` : '';
      let a = parseAction(await ask(sys, snapshotText(s) + done, 0.1), ids);
      // Feld hat schon genau diesen Wert → einmal nach einem ANDEREN Schritt fragen
      const already = (x: typeof a) => !!x && x.action === 'type' && s.elements.find((e) => e.id === x.id)?.value === x.text.slice(0, 60);
      if (already(a)) a = parseAction(await ask(sys, snapshotText(s) + done + `\n\nHinweis: Feld ${a && 'id' in a ? a.id : ''} ist schon richtig ausgefüllt – schlage den NÄCHSTEN Schritt vor.`, 0.1), ids);
      if (already(a)) a = { action: 'done', explain: 'Die Felder sind ausgefüllt. Prüf sie bitte – absenden kannst du selbst oder mit „Nächster Schritt“.' };
      if (!a) throw new Error('Ich habe keinen sicheren nächsten Schritt gefunden. Beschreib die Aufgabe bitte genauer.');
      const el = 'id' in a ? s.elements.find((e) => e.id === a.id) : undefined;
      const r = assessAction(a, el);
      pending = r.risk === 'forbidden' ? null : { action: a, confirmed: r.risk === 'ok' };
      log(`Web-Hilfe: Vorschlag ${a.action} (${r.risk})`);
      return { action: a.action, explain: a.explain, target: el?.label ?? '', text: 'text' in a ? a.text : '', risk: r.risk, why: r.why };
    })
  );

  /** Nur auf Klick: vorgeschlagenen Schritt ausführen. Bei „confirm“ braucht es den zweiten Klick (sure=true). */
  ipcMain.handle('webagent:run', (_e, sure: unknown) =>
    wrap(async () => {
      if (!pending || !win || win.isDestroyed()) throw new Error('Kein Schritt zum Ausführen.');
      if (!pending.confirmed && sure !== true) throw new Error('Dieser Schritt braucht deine extra Bestätigung.');
      const a = pending.action;
      pending = null;
      if (a.action === 'done' || a.action === 'ask') return { ok: true };
      const ok = (await win.webContents.executeJavaScript(actJs(a), true)) === true;
      if (ok) history.push(a.explain || a.action);
      await new Promise((r) => setTimeout(r, 800));
      log(`Web-Hilfe: Schritt ${a.action} ${ok ? 'ausgeführt' : 'nicht möglich'}`);
      return { ok };
    })
  );

  ipcMain.handle('webagent:close', () => {
    if (win && !win.isDestroyed()) win.close();
  });
  /** nur für Tests: aktuellen Wert eines Feldes lesen */
  ipcMain.handle('webagent:peek', (_e, sel: unknown) =>
    process.env.JARVIS_SMOKE === '1' && win && typeof sel === 'string' ? win.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(sel)})?.value ?? document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`) : null
  );
}
