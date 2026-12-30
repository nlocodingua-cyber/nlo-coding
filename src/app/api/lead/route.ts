import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { escapeHtml } from "@/lib/telegram";
import { formSpam, SPAM_PER_HOUR } from "@/lib/spam";

// Таблиця leads живе у схемі nlocoding, а без явної схеми клієнт пише в
// public.leads — якої не існує. Тому кожна заявка з форми закінчувалась
// «DB error» і губилась: у таблиці нуль рядків за весь час не тому, що ніхто
// не писав, а тому, що жодна не долетіла. Маршрути бронювання схему задають —
// цей був єдиним без неї.
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { db: { schema: "nlocoding" }, auth: { persistSession: false, autoRefreshToken: false } }
);

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN!;
const OWNER_ID = process.env.TELEGRAM_OWNER_ID!;

const MAX_LEN = { name: 200, email: 320, telegram: 100, description: 5000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function sendTelegram(text: string) {
  if (!BOT_TOKEN || !OWNER_ID) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: OWNER_ID, text, parse_mode: "HTML" }),
    });
    // Раніше відповідь не читалась: відхилене повідомлення зникало без сліду.
    if (!res.ok) console.error("[lead] telegram", res.status, await res.text());
  } catch (e) {
    console.error("[lead] telegram", e instanceof Error ? e.message : e);
  }
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string).trim() : "");

  const name = str("name");
  const email = str("email");
  const telegram = str("telegram");
  const service_type = str("service_type");
  const description = str("description");
  const budget_range = str("budget_range");
  const source_page = str("source_page");
  const utm_source = str("utm_source");
  const utm_medium = str("utm_medium");
  const utm_campaign = str("utm_campaign");
  const ref_code = str("ref_code");

  if (!name || !email || !description) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }
  if (
    !EMAIL_RE.test(email) ||
    name.length > MAX_LEN.name ||
    email.length > MAX_LEN.email ||
    telegram.length > MAX_LEN.telegram ||
    description.length > MAX_LEN.description
  ) {
    return NextResponse.json({ error: "Invalid fields" }, { status: 400 });
  }

  // Спаму відповідаємо «успіх», щоб бот не шукав обхід. Раніше таку заявку викидали, і помилку
  // було б не видно нікому: тепер вона лежить у базі з причиною, лише не йде в Telegram.
  const spam = formSpam({
    name, email, text: description,
    phone: /^[+\d\s()-]+$/.test(telegram) ? telegram : null,
    trap: body.website, elapsedMs: body.elapsed_ms, robot: body.robot,
  });
  if (spam) {
    const { count } = await supabase.from("leads")
      .select("id", { count: "exact", head: true })
      .not("spam_reason", "is", null)
      .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    console.warn("[lead] спам:", spam);
    if ((count ?? 0) >= SPAM_PER_HOUR) return NextResponse.json({ success: true });
  }

  const payload = {
    name,
    email,
    telegram: telegram || null,
    service_type: service_type || null,
    description,
    budget_range: budget_range || null,
    source_page: source_page || null,
    utm_source: utm_source || null,
    utm_medium: utm_medium || null,
    utm_campaign: utm_campaign || null,
    ref_code: ref_code || null,
    spam_reason: spam,
  };

  const { error } = await supabase.from("leads").insert(payload);
  if (error) {
    console.error("[lead]", error);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
  if (spam) return NextResponse.json({ success: true });

  const tg = telegram ? ` · TG: @${escapeHtml(telegram.replace("@", ""))}` : "";
  const budget = budget_range ? ` · Бюджет: ${escapeHtml(budget_range)}` : "";
  const service = service_type ? ` · Послуга: ${escapeHtml(service_type)}` : "";
  const ref = ref_code ? ` · 🤝 Реф: ${escapeHtml(ref_code)}` : "";
  const msg = [
    `📩 <b>Нова заявка — NLO Coding</b>`,
    ``,
    `<b>${escapeHtml(name)}</b> (${escapeHtml(email)}${tg})`,
    `${service}${budget}${ref}`,
    ``,
    `<i>${escapeHtml(description)}</i>`,
    ``,
    `📍 ${escapeHtml(source_page || "—")}`,
  ].join("\n");

  await sendTelegram(msg);

  return NextResponse.json({ success: true });
}
