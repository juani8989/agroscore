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
