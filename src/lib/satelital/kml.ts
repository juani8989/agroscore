// KML del lote: el formato que abren Google Earth y Google My Maps con el contorno exacto del campo.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function kmlLote(nombre: string, anillo: [number, number][], descripcion = ""): string {
  const coords = anillo.map(([lng, lat]) => `${lng},${lat},0`).join(" ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(nombre)} · AgroScore</name>
    <Style id="lote">
      <LineStyle><color>ff0b9ef5</color><width>3</width></LineStyle>
      <PolyStyle><color>400b9ef5</color></PolyStyle>
    </Style>
    <Placemark>
      <name>${esc(nombre)}</name>
      <description>${esc(descripcion)}</description>
      <styleUrl>#lote</styleUrl>
      <Polygon>
        <outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs>
      </Polygon>
    </Placemark>
  </Document>
</kml>
`;
}

export function respuestaKml(nombre: string, anillo: [number, number][], descripcion?: string) {
  const archivo = nombre.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();
  return new Response(kmlLote(nombre, anillo, descripcion), {
    headers: {
      "Content-Type": "application/vnd.google-earth.kml+xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="lote-${archivo}.kml"`,
    },
  });
}

/** Links para abrir la zona del lote en Google (centrados y en vista satelital). */
export function linksGoogle(anillo: [number, number][]) {
  const lats = anillo.map((p) => p[1]), lngs = anillo.map((p) => p[0]);
  const lat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const lng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  const ladoM = Math.max((Math.max(...lats) - Math.min(...lats)) * 111_320, 300);
  const alto = Math.round(ladoM * 3); // metros de "cámara" para que entre el lote con margen
  return {
    maps: `https://www.google.com/maps/@${lat.toFixed(6)},${lng.toFixed(6)},${alto}m/data=!3m1!1e3`,
    earth: `https://earth.google.com/web/@${lat.toFixed(6)},${lng.toFixed(6)},0a,${alto}d,35y,0h,0t,0r`,
  };
}
