export type AccountMailPurpose = 'verify_email' | 'reset_password';

export interface AccountMailPayload {
  email: string;
  name: string;
  token: string;
}

export interface DispatchedAccountMail {
  purpose: AccountMailPurpose;
  email: string;
  name: string;
  token: string;
  createdAt: number;
}

export interface MailDispatchResult {
  delivered: boolean;
  mode: 'smtp' | 'noop' | 'test';
}

const MAX_COLLECTED_TEST_MAILS = 100;
const collectedTestMails: DispatchedAccountMail[] = [];
let testCollectorEnabled = false;

function isTestCollectorActive(): boolean {
  return testCollectorEnabled || process.env.NODE_ENV === 'test';
}

/**
 * Aktiviert oder deaktiviert den In-Memory-Mail-Collector explizit für automatisierte Tests.
 */
export function setTestMailCollectorEnabled(enabled: boolean): void {
  testCollectorEnabled = enabled;
  if (!enabled) {
    collectedTestMails.length = 0;
  }
}

export function getCollectedTestMails(): DispatchedAccountMail[] {
  return isTestCollectorActive() ? [...collectedTestMails] : [];
}

export function clearCollectedTestMails(): void {
  collectedTestMails.length = 0;
}

function maskEmailAddress(email: string): string {
  const atIdx = email.indexOf('@');
  if (atIdx <= 1) return '***';
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  return `${local[0]}***@${domain}`;
}

function recordTestMail(purpose: AccountMailPurpose, payload: AccountMailPayload): void {
  if (!isTestCollectorActive()) return;
  collectedTestMails.push({
    purpose,
    email: payload.email,
    name: payload.name,
    token: payload.token,
    createdAt: Date.now(),
  });
  if (collectedTestMails.length > MAX_COLLECTED_TEST_MAILS) {
    collectedTestMails.splice(0, collectedTestMails.length - MAX_COLLECTED_TEST_MAILS);
  }
}

function isSmtpConfigured(): boolean {
  return Boolean(
    (process.env.SMTP_URL && process.env.SMTP_URL.trim()) ||
      (process.env.SMTP_HOST && process.env.SMTP_HOST.trim())
  );
}

interface MinimalMailTransport {
  sendMail(options: {
    from: string;
    to: string;
    subject: string;
    text: string;
  }): Promise<unknown>;
}

async function trySendViaOptionalSmtp(options: {
  to: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  if (!isSmtpConfigured()) return false;

  try {
    const modName = 'nodemailer';
    const nodemailer = (await import(modName)) as {
      createTransport?: (config: unknown) => MinimalMailTransport;
    };
    if (typeof nodemailer.createTransport !== 'function') {
      return false;
    }

    const transportConfig = process.env.SMTP_URL
      ? process.env.SMTP_URL
      : {
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT) || 587,
          secure: process.env.SMTP_SECURE === 'true',
          auth:
            process.env.SMTP_USER && process.env.SMTP_PASS
              ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
              : undefined,
        };

    const transporter = nodemailer.createTransport(transportConfig);
    const from = process.env.SMTP_FROM || 'no-reply@projektbox.local';
    await transporter.sendMail({
      from,
      to: options.to,
      subject: options.subject,
      text: options.text,
    });
    return true;
  } catch (err) {
    console.warn(
      '[AuthMailer] SMTP-Versand nicht ausgeführt:',
      err instanceof Error ? err.message : 'Unbekannter Fehler'
    );
    return false;
  }
}

async function dispatchAccountMail(
  purpose: AccountMailPurpose,
  payload: AccountMailPayload
): Promise<MailDispatchResult> {
  if (isTestCollectorActive()) {
    recordTestMail(purpose, payload);
    return { delivered: true, mode: 'test' };
  }

  const isVerification = purpose === 'verify_email';
  const subject = isVerification
    ? 'ProjektBox: E-Mail-Adresse bestätigen'
    : 'ProjektBox: Passwort zurücksetzen';
  const text = isVerification
    ? `Hallo ${payload.name},\n\ndu kannst deine E-Mail-Adresse mit folgendem Bestätigungscode (15 Minuten gültig) verifizieren:\n\n${payload.token}\n`
    : `Hallo ${payload.name},\n\nfür dein Konto wurde ein Passwort-Reset angefordert. Dein Einmal-Code (15 Minuten gültig):\n\n${payload.token}\n`;

  if (isSmtpConfigured()) {
    const sent = await trySendViaOptionalSmtp({
      to: payload.email,
      subject,
      text,
    });
    if (sent) {
      return { delivered: true, mode: 'smtp' };
    }
  }

  const label = isVerification ? 'Verifizierungscode' : 'Passwort-Reset-Code';
  console.info(`[AuthMailer] ${label} vorbereitet für Konto ${maskEmailAddress(payload.email)}`);
  return { delivered: false, mode: 'noop' };
}

/**
 * Bereitet die E-Mail-Verifizierung vor oder versendet sie über konfiguriertes SMTP.
 */
export async function dispatchVerificationEmail(
  payload: AccountMailPayload
): Promise<MailDispatchResult> {
  return dispatchAccountMail('verify_email', payload);
}

/**
 * Bereitet die Passwort-Reset-E-Mail vor oder versendet sie über konfiguriertes SMTP.
 */
export async function dispatchPasswordResetEmail(
  payload: AccountMailPayload
): Promise<MailDispatchResult> {
  return dispatchAccountMail('reset_password', payload);
}
