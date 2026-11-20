import { createClient } from "@supabase/supabase-js";

/**
 * Клієнт для ПУБЛІЧНИХ сторінок (блог): без cookies, з anon-ключем, тож права ті самі, що в гостя (RLS діє).
 * Головне: він не читає cookies(), тому Next може кешувати сторінку (ISR) і не запускати функцію
 * на кожен візит бота. Серверний клієнт з @/lib/supabase/server читає cookies і робить сторінку динамічною.
 * Схема за замовчуванням та сама, що в серверному клієнті цього проєкту.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createPublicClient(): ReturnType<typeof createClient<any, any, any>> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createClient<any, any, any>(url, key, {
    db: { schema: "nlocoding" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
