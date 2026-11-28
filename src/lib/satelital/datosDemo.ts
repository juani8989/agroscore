// Versiones cacheadas (Cache Components) de los datos de demo para las páginas.
// Los scripts usan lotesDemo.ts directo, que no depende de Next.
import { cacheLife } from "next/cache";
import { lotesDemo as leerLotes, resultado as leerResultado, resultados as leerResultados } from "./lotesDemo";

export async function lotesDemo() {
  "use cache";
  cacheLife("days"); // cambian solo con un deploy
  return leerLotes();
}

export async function resultados() {
  "use cache";
  cacheLife("days");
  return leerResultados();
}

export async function resultado(id: string) {
  "use cache";
  cacheLife("days");
  return leerResultado(id);
}
