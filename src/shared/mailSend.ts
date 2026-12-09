// 0.93: E-Mail-Versand-Regeln (Gmail + Outlook gemeinsam) – gesendet wird nur nach sichtbarer Bestätigung
// des genauen Entwurfs. Reine Logik (testbar).

export interface MailDraftInput {
  to: string;
  subject: string;
  body: string;
  /** true nur, wenn der Inhaber den sichtbaren Entwurf ausdrücklich bestätigt hat (Klick auf „Senden“) */
  confirmed: boolean;
}

export function isEmailAddress(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((s ?? '').trim());
}

export function validateDraft(d: MailDraftInput): string | null {
  if (!d || typeof d !== 'object') return 'Der Entwurf fehlt.';
  if (!isEmailAddress(d.to)) return 'Die Empfänger-Adresse sieht nicht richtig aus.';
  if (!d.subject || !d.subject.trim()) return 'Der Betreff fehlt.';
  if (d.subject.length > 300) return 'Der Betreff ist zu lang.';
  if (!d.body || !d.body.trim()) return 'Der Text der E-Mail fehlt.';
  if (d.body.length > 20_000) return 'Der Text ist zu lang.';
  if (d.confirmed !== true) return 'Bitte den Entwurf erst ansehen und mit „Senden“ bestätigen.';
  return null;
}

/** Microsoft Graph: Nachricht zum Senden (POST /me/sendMail) */
export function graphSendBody(d: MailDraftInput) {
  return {
    message: {
      subject: d.subject.trim(),
      body: { contentType: 'Text', content: d.body },
      toRecipients: [{ emailAddress: { address: d.to.trim() } }]
    },
    saveToSentItems: true
  };
}

export interface OutlookMail {
  id: string;
  subject: string;
  from: string;
  date: string;
  preview: string;
  unread: boolean;
}

/** Graph-Antwort in eine einfache Liste übersetzen (defensiv, ohne erfundene Werte) */
export function parseGraphMessages(json: unknown): OutlookMail[] {
  const arr = (json as { value?: unknown })?.value;
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, 25).map((m: any) => ({
    id: String(m?.id ?? ''),
    subject: String(m?.subject ?? '(kein Betreff)'),
    from: String(m?.from?.emailAddress?.address ?? m?.from?.emailAddress?.name ?? ''),
    date: String(m?.receivedDateTime ?? ''),
    preview: String(m?.bodyPreview ?? '').slice(0, 200),
    unread: m?.isRead === false
  }));
}

export const MICROSOFT_SCOPES = ['openid', 'profile', 'offline_access', 'User.Read', 'Mail.Read', 'Mail.Send'];
