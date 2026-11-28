import { createClient } from "@/lib/supabase/server";
import { respuestaKml } from "@/lib/satelital/kml";

// GET /banco/lote/<id>/kml → contorno del lote en KML. RLS decide quién puede leerlo (banco o dueño).
export async function GET(_req: Request, { params }: RouteContext<"/banco/lote/[id]/kml">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: l } = await supabase.from("lotes").select("nombre, hectareas, provincia, poligono").eq("id", id).maybeSingle();
  if (!l?.poligono) return new Response("Lote no encontrado o sin polígono", { status: 404 });
  return respuestaKml(l.nombre, l.poligono.coordinates[0], `${l.hectareas} ha · ${l.provincia ?? ""}`);
}
