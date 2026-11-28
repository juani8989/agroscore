// fetch con reintentos ante límites de uso (429) o errores temporales (5xx) de las APIs abiertas.
export async function fetchConReintento(url: string, init?: RequestInit, intentos = 5): Promise<Response> {
  for (let i = 0; ; i++) {
    let res: Response;
    try {
      // Tiempo máximo por consulta: si una API no responde, se reintenta en vez de quedar colgado
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(45_000) });
    } catch (e) {
      if (i >= intentos - 1) throw e;
      await new Promise((r) => setTimeout(r, 2000 * 2 ** i));
      continue;
    }
    if (res.ok || i >= intentos - 1 || (res.status !== 429 && res.status < 500)) return res;
    const espera = Number(res.headers.get("retry-after")) * 1000 || 2000 * 2 ** i;
    await new Promise((r) => setTimeout(r, espera));
  }
}

/** Caché en memoria simple con vencimiento. */
export function cache<T>(ttlMs: number) {
  const m = new Map<string, { v: Promise<T>; vence: number }>();
  return (clave: string, cargar: () => Promise<T>): Promise<T> => {
    const e = m.get(clave);
    if (e && e.vence > Date.now()) return e.v;
    const v = cargar().catch((err) => { m.delete(clave); throw err; });
    m.set(clave, { v, vence: Date.now() + ttlMs });
    return v;
  };
}

/**
 * Caché en disco para datos que no cambian (elevación, clima histórico): evita
 * repetir las consultas más pesadas entre corridas y no gastar la cuota gratuita.
 * Se guarda en la carpeta temporal del sistema.
 */
export async function cacheDisco<T>(clave: string, ttlMs: number, cargar: () => Promise<T>): Promise<T> {
  const [{ createHash }, fs, os, path] = await Promise.all([import("node:crypto"), import("node:fs/promises"), import("node:os"), import("node:path")]);
  const dir = path.join(os.tmpdir(), "agroscore-cache");
  const archivo = path.join(dir, createHash("sha1").update(clave).digest("hex") + ".json");
  try {
    const st = await fs.stat(archivo);
    if (Date.now() - st.mtimeMs < ttlMs) return JSON.parse(await fs.readFile(archivo, "utf8")) as T;
  } catch {}
  const valor = await cargar();
  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(archivo, JSON.stringify(valor));
  } catch {}
  return valor;
}
