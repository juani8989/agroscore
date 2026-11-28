import { respuestaKml } from "@/lib/satelital/kml";
import { resultado } from "@/lib/satelital/lotesDemo";

// GET /analisis/<lote>/kml → archivo KML con el contorno del lote (para Google Earth / My Maps)
export async function GET(_req: Request, { params }: RouteContext<"/analisis/[id]/kml">) {
  const { id } = await params;
  const r = await resultado(id);
  if (!r) return new Response("Lote no encontrado", { status: 404 });
  return respuestaKml(r.lote.nombre, r.poligono.coordinates[0] as [number, number][], `${r.proyecto} · ${r.lote.hectareas} ha · ${r.lote.provincia ?? ""}`);
}
