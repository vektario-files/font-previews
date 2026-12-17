/**
 * Support bot plumbing shared by the Telegram webhook and the admin inbox.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), module _ssr/router-CuewyMdY.mjs, where these helpers sit next to
 * the /api/support and /api/telegram-webhook handlers.
 *
 * The support inbox is a table behind the `SUPPORT_ADMIN_KEY`: the bot writes
 * through PostgREST RPCs that take the key as `p_key`, and the admin screens
 * read through the same RPCs. Every credential is read from the environment at
 * call time and never logged.
 */

/** Telegram bot replies, in the dialect the account uses. */
export const ACK_TEXT =
  'استلمنا رسالتك ✅ هنرد عليك قريبًا.\n\n' +
  'We have received your message ✅ and will reply as soon as possible.';
export const WELCOME_TEXT =
  'أهلاً بك في دعم فيكتاريو 👋\n' +
  'اكتب سؤالك أو مشكلتك وهنرد عليك قريبًا.\n\n' +
  'Welcome to Vektario support 👋\n' +
  'Write your question or problem and we will reply as soon as possible.';
export const REMOVAL_TEXT =
  'أهلاً بك في فيكتاريو.\n' +
  'تم استلام طلبك بشأن إزالة محتوى أو تقديم شكوى، وسيتولاه فريق الدعم. 📩\n\n' +
  'لإتمام الطلب، أرسل لنا في رسالة واحدة:\n' +
  '1. رابط المحتوى\n' +
  '2. سبب الطلب\n' +
  '3. ما يثبت ملكية المحتوى\n\n' +
  'Welcome to Vektario.\n' +
  'We have received your request regarding content removal or a complaint, and our support team will handle it. 📩\n\n' +
  'To complete the request, please send the following in a single message:\n' +
  '1. The content link\n' +
  '2. The reason for the request\n' +
  '3. Proof of ownership';
export const ESCALATE_TEXT =
  'تم تحويل رسالتك للوكيل المسؤول وسيتم الرد عليك قريبًا.\n\n' +
  'Your message has been passed to the responsible agent and you will be answered soon.';

/** Constant-time compare, so a wrong key cannot be guessed one byte at a time. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** The admin key must be at least 32 characters before it is accepted at all. */
export function isAdmin(request: Request): boolean {
  const key = process.env['SUPPORT_ADMIN_KEY'];
  const got = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  return !!key && key.length >= 32 && timingSafeEqual(got, key);
}

/** Telegram proves itself with the secret token it was given at setWebhook. */
export function webhookSecretOk(request: Request): boolean {
  const secret = process.env['TG_WEBHOOK_SECRET'];
  const got = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
  return !!secret && timingSafeEqual(got, secret);
}

/**
 * Call one of the support RPCs. They all take the admin key as `p_key`, so the
 * anon key is enough on the wire and the table itself stays closed.
 */
export async function supportRpc(name: string, args: Record<string, unknown>): Promise<any> {
  const url = process.env['SUPABASE_URL'];
  const anon = process.env['SUPABASE_PUBLISHABLE_KEY'];
  const key = process.env['SUPPORT_ADMIN_KEY'];
  if (!url || !anon || !key) throw new Error('support not configured');

  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: anon,
      authorization: `Bearer ${anon}`,
    },
    body: JSON.stringify({ p_key: key, ...args }),
  });
  if (!res.ok) throw new Error(`rpc ${name} failed: ${res.status}`);
  return await res.json();
}

/** Send one message to a Telegram chat. Telegram caps a message at 4096 chars. */
export async function telegramSend(chatId: number | string, text: string): Promise<void> {
  const token = process.env['TELEGRAM_BOT_TOKEN'];
  if (!token) throw new Error('bot token missing');
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000) }),
  });
  if (!res.ok) throw new Error(`telegram send failed: ${res.status}`);
}

/**
 * Turn a Telegram message into the one line the inbox shows. Media carries no
 * text of its own, so it is labelled by kind, with any caption kept.
 */
export function describeMessage(m: any): string {
  if (m.text) return m.text;
  const kind = ['photo', 'voice', 'video', 'document', 'audio', 'sticker', 'location', 'contact'].find(
    (k) => k in m,
  );
  const label = kind ? `[${kind}]` : '[رسالة بدون نص]';
  return m.caption ? `${label} ${m.caption}` : label;
}

/** Support replies are always JSON with a charset: the inbox is Arabic. */
export const supportJson = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
