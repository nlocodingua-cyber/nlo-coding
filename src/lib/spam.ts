/**
 * Чи схожа заявка на спам. Людина нічого не помічає: ні капчі, ні відмови.
 *
 * Підозрілу не викидаємо: помилимось — загубимо клієнта. Вона лягає в базу з причиною (spam_reason),
 * але сповіщення про неї не йде, а в NLO System вона стоїть в етапі «Спам», звідки її можна повернути.
 * Номер і пошту за тими ж ознаками перевіряє й збирач NLO System (nlosystem.crm_spam).
 */

/** Швидше людина форму не заповнить, навіть з автозаповненням. */
const MIN_FILL_MS = 3000;

/** Сканер форм шле сотні заявок поспіль: стільки не треба навіть у «Спамі». */
export const SPAM_PER_HOUR = 20;

const DISPOSABLE =
  /(^|\.)(mailinator|guerrillamail\w*|sharklasers|10minutemail|temp-?mail\w*|tempmailo|yopmail|trashmail|throwawaymail|getnada|maildrop|moakt|mohmal|fakeinbox|emailondeck|euploading)\.[a-z.]+$/;

type Contact = { name?: unknown; email?: unknown; phone?: unknown; text?: unknown };
type Behaviour = {
  /** Приховане поле: людина його не бачить і не заповнює. */
  trap?: unknown;
  /** Скільки мілісекунд сторінка була відкрита до надсилання. */
  elapsedMs?: unknown;
  /** navigator.webdriver: браузером керує програма. */
  robot?: unknown;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Що каже про заявку сам контакт. null — звичайна людина. */
export function contactSpam({ name, email, phone, text }: Contact): string | null {
  const digits = str(phone).replace(/\D/g, "");
  const host = str(email).toLowerCase().split("@")[1] ?? "";
  const words = `${str(name)}\n${str(text)}`;

  // +7 6xx і +7 7xx — Казахстан, там люди справжні.
  if (/^(7[3489]|89)\d{9}$/.test(digits)) return "російський номер";
  if (/\+7[\s(-]*[3489]\d{2}/.test(words)) return "у тексті російський номер";
  if (DISPOSABLE.test(host)) return `одноразова пошта ${host}`;
  // Російська пошта з українським чи будь-яким іншим номером — людина, а не розсилка.
  if (/(\.(ru|su|xn--p1ai|рф)|^vk\.com)$/.test(host) && digits.length < 9) return `пошта на ${host}`;
  if (/https?:\/\/|www\./i.test(str(name))) return "посилання замість імені";
  if (/<a\s|\[url/i.test(words) || (words.match(/https?:\/\//gi) ?? []).length > 3) return "саме посилання";
  return null;
}

/** Те саме для форми, яка міряє, як її заповнювали. */
export function formSpam({ trap, elapsedMs, robot, ...contact }: Contact & Behaviour): string | null {
  if (str(trap)) return "заповнене приховане поле";
  if (robot === true) return "форму заповнила програма";
  if (typeof elapsedMs !== "number" || !Number.isFinite(elapsedMs)) return "надіслано повз форму";
  if (elapsedMs < MIN_FILL_MS) return "заповнено швидше, ніж встигає людина";
  return contactSpam(contact);
}
