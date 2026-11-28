import { linksGoogle } from "@/lib/satelital/kml";

/** Botones para ver el lote en Google + instrucciones para verlo delimitado. */
export function VerEnGoogle({ anillo, kmlHref }: { anillo: [number, number][]; kmlHref: string }) {
  const g = linksGoogle(anillo);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <a href={kmlHref} className="rounded-lg bg-stone-900 px-3 py-2 text-sm font-medium text-white hover:bg-stone-700">
          ⬇️ Descargar contorno (KML)
        </a>
        <a href={g.earth} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white px-3 py-2 text-sm font-medium text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50">
          🌍 Abrir en Google Earth ↗
        </a>
        <a href={g.maps} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white px-3 py-2 text-sm font-medium text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50">
          🗺️ Abrir en Google Maps ↗
        </a>
      </div>
      <details className="text-xs text-stone-600">
        <summary className="cursor-pointer font-medium text-stone-700">¿Cómo lo veo delimitado en Google?</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>
            <strong>Google Earth:</strong> descargá el KML, abrí Google Earth (el botón de arriba), y en el menú <em>Proyectos → Abrir → Importar archivo KML</em>. El campo aparece con el contorno naranja.
          </li>
          <li>
            <strong>Google Maps (My Maps):</strong> entrá a <a className="underline" href="https://www.google.com/maps/d/" target="_blank" rel="noopener noreferrer">google.com/maps/d</a>, <em>Crear mapa → Importar</em> y elegí el KML. Queda guardado y se puede compartir.
          </li>
          <li>El botón “Abrir en Google Maps” centra la vista satelital en el lote, pero Google Maps no permite dibujar el contorno desde un link.</li>
        </ol>
      </details>
    </div>
  );
}
