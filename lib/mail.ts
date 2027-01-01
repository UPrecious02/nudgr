import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import type { SupabaseClient } from '@supabase/supabase-js';

// Server only. Never import this file from a component marked 'use client'.

export type MailSettings = { host: string; port: number; user: string; from_name: string; signature: string; bcc: boolean };

const PORTS = [465, 587, 2525];
const EMAIL = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/;
const HOST = /^(?=.{4,200}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

export const isEmail = (v: string) => EMAIL.test(v);
export const isMailHost = (v: string) => HOST.test(v);
export const isMailPort = (n: number) => PORTS.includes(n);

/** The mailbox saved in settings, or null when it is not connected yet. */
export function readMail(raw: unknown): MailSettings | null {
  const m = raw as Partial<MailSettings> | null;
  if (!m || typeof m.host !== 'string' || typeof m.user !== 'string' || !isMailHost(m.host) || !isEmail(m.user)) return null;
  const port = Number(m.port);
  return {
    host: m.host,
    port: isMailPort(port) ? port : 465,
    user: m.user,
    from_name: typeof m.from_name === 'string' ? m.from_name : '',
    signature: typeof m.signature === 'string' ? m.signature : '',
    bcc: m.bcc === true,
  };
}

// The mailbox password is encrypted with a key that only lives in the server's environment (MAIL_SECRET).
function key(): Buffer | null {
  const secret = process.env.MAIL_SECRET;
  if (!secret || secret.length < 24) return null;
  return crypto.createHash('sha256').update(secret).digest();
}
export const hasMailKey = () => key() !== null;

export function seal(plain: string): string {
  const k = key();
  if (!k) throw new MailError('MAIL_SECRET is not set on the server.');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', k, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}

export function unseal(sealed: string): string {
  const k = key();
  if (!k) throw new MailError('MAIL_SECRET is not set on the server.');
  const [v, iv, tag, data] = sealed.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new MailError('The saved mailbox password cannot be read. Enter it again in Settings.');
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
  } catch {
    throw new MailError('The saved mailbox password cannot be read. Enter it again in Settings.');
  }
}

/** An error whose message is safe to show to the person. */
export class MailError extends Error {}

function explain(err: unknown): MailError {
  if (err instanceof MailError) return err;
  const e = err as { code?: string; responseCode?: number; message?: string };
  if (e.code === 'EAUTH' || e.responseCode === 535) return new MailError('The mailbox refused the email address or password.');
  if (e.code === 'EENVELOPE' || (e.responseCode && e.responseCode >= 550 && e.responseCode < 560)) return new MailError('The mail server rejected that address.');
  if (e.code === 'ETIMEDOUT' || e.code === 'ECONNECTION' || e.code === 'ESOCKET' || e.code === 'EDNS' || e.code === 'ECONNREFUSED' || e.code === 'ENOTFOUND')
    return new MailError('Could not reach the mail server. Check the server name and port.');
  console.error('mail failed', e.code, e.responseCode);
  return new MailError('The mail server did not accept the email. Try again in a minute.');
}

async function transport(supabase: SupabaseClient, mail: MailSettings) {
  const { data: cipher, error } = await supabase.rpc('get_mail_secret');
  if (error) throw new MailError('The mailbox is not set up in the database yet. Run supabase/step2.sql.');
  if (!cipher) throw new MailError('The mailbox password is not saved, or you are not allowed to send. Open Settings > Mailbox.');
  return nodemailer.createTransport({
    host: mail.host,
    port: mail.port,
    secure: mail.port === 465,
    requireTLS: mail.port !== 465,
    auth: { user: mail.user, pass: unseal(cipher as string) },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

/** Logs in to the mailbox without sending anything. */
export async function verifyMailbox(supabase: SupabaseClient, mail: MailSettings): Promise<void> {
  try {
    const t = await transport(supabase, mail);
    await t.verify();
    t.close();
  } catch (err) {
    throw explain(err);
  }
}

const oneLine = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();

/** Sends one plain-text email from the connected mailbox. */
export async function sendMail(supabase: SupabaseClient, mail: MailSettings, msg: { to: string; subject: string; text: string }): Promise<void> {
  const to = oneLine(msg.to);
  if (!isEmail(to)) throw new MailError('That email address does not look right.');
  try {
    const t = await transport(supabase, mail);
    await t.sendMail({
      from: mail.from_name ? { name: oneLine(mail.from_name), address: mail.user } : mail.user,
      to,
      bcc: mail.bcc ? mail.user : undefined,
      subject: oneLine(msg.subject).slice(0, 200),
      text: msg.text,
    });
    t.close();
  } catch (err) {
    throw explain(err);
  }
}

/**
 * Nudgr's own mailbox (hello@nudgr…), for emails the product sends, such as team invites.
 * Its details live only in the host's environment variables, never in the database, code or chat.
 */
export function hasSystemMail(): boolean {
  return Boolean(process.env.NUDGR_MAIL_HOST && process.env.NUDGR_MAIL_USER && process.env.NUDGR_MAIL_PASSWORD);
}

export async function sendSystemMail(msg: { to: string; subject: string; text: string; replyTo?: string }): Promise<void> {
  if (!hasSystemMail()) throw new MailError('The Nudgr mailbox is not set up.');
  const to = oneLine(msg.to);
  if (!isEmail(to)) throw new MailError('That email address does not look right.');
  const port = Number(process.env.NUDGR_MAIL_PORT) || 465;
  const user = String(process.env.NUDGR_MAIL_USER);
  try {
    const t = nodemailer.createTransport({
      host: process.env.NUDGR_MAIL_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user, pass: String(process.env.NUDGR_MAIL_PASSWORD) },
      connectionTimeout: 8_000,
      greetingTimeout: 8_000,
      socketTimeout: 12_000,
    });
    const replyTo = msg.replyTo && isEmail(oneLine(msg.replyTo)) ? oneLine(msg.replyTo) : undefined;
    await t.sendMail({ from: { name: oneLine(process.env.NUDGR_MAIL_NAME || 'Nudgr'), address: user }, to, replyTo, subject: oneLine(msg.subject).slice(0, 200), text: msg.text });
    t.close();
  } catch (err) {
    throw explain(err);
  }
}
