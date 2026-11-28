import "server-only";
import { createClient } from "@/lib/supabase/server";

// Links temporales (1 h) para ver comprobantes del bucket privado. RLS de Storage decide quién puede.
export async function linksComprobantes(paths: (string | null | undefined)[]) {
  const validos = [...new Set(paths.filter((p): p is string => !!p))];
  if (validos.length === 0) return new Map<string, string>();
  const supabase = await createClient();
  const { data } = await supabase.storage.from("comprobantes").createSignedUrls(validos, 3600);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl]));
}
