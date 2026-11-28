# AnÃ¡lisis satelital de lotes

Objetivo: que el banco no dependa sÃ³lo de lo que el emprendedor declara sobre su tierra.
Por cada lote (polÃ­gono) se mide **quÃ© se cultiva, cÃ³mo crece, quÃ© tan hÃºmedo estÃ¡ y quÃ© tan
expuesto estÃ¡ a inundarse**, con foco en la temporada de lluvias de El NiÃ±o 2026/27
(ONI +2.46 en ASO 2026, El NiÃ±o muy fuerte).

CÃ³digo en [`src/lib/satelital/`](../src/lib/satelital). Para probarlo sobre los lotes de demo:

```bash
npm run analizar                # todos los lotes
npm run analizar -- Esperanza   # uno
npm run analizar -- --json      # salida completa
```

## Fuentes

| Dato | Fuente | ResoluciÃ³n | Clave |
|---|---|---|---|
| Ãndices de vegetaciÃ³n y agua | Sentinel-2 L2A (Copernicus Data Space, Statistical/Process API, estÃ¡ndares OGC) | 10â€“20 m, cada 5 dÃ­as | `COPERNICUS_CLIENT_ID` / `COPERNICUS_CLIENT_SECRET` |
| Agua bajo nubes | Sentinel-1 GRD (radar, VV < âˆ’18 dB) | 20 m, cada 6â€“12 dÃ­as | Ã­dem |
| Relieve | Copernicus DEM GLO-90 vÃ­a Open-Meteo Elevation | 90 m | no |
| Lluvia histÃ³rica y normal 2016-2025 | ERA5 vÃ­a Open-Meteo Archive | ~10 km | no |
| Humedad de suelo (9-27 y 27-81 cm) y lluvia 16 dÃ­as | Open-Meteo Forecast | ~10 km | no |
| PronÃ³stico estacional 90 dÃ­as | ECMWF SEAS5 (51 miembros) vÃ­a Open-Meteo Seasonal | ~35 km | no |
| El NiÃ±o / La NiÃ±a | NOAA CPC, Ã­ndice ONI | global | no |

Sin credenciales de Copernicus corre terreno + clima (riesgo de inundaciÃ³n). Con credenciales se
suman cultivo, crecimiento e historial de anegamiento.

La cuenta de Copernicus es gratuita: https://dataspace.copernicus.eu â†’ User settings â†’ OAuth clients.
Las variables van en `.env.local` (sin `NEXT_PUBLIC_`, son sÃ³lo de servidor).

## Ãndices espectrales (`indices.ts`)

| Ãndice | FÃ³rmula (Sentinel-2) | Para quÃ© |
|---|---|---|
| NDVI | (B08âˆ’B04)/(B08+B04) | vigor, curva de crecimiento, tipo de cultivo |
| EVI | 2.5(B08âˆ’B04)/(B08+6B04âˆ’7.5B02+1) | canopeos densos (maÃ­z, forestal) sin saturar |
| SAVI | 1.5(B08âˆ’B04)/(B08+B04+0.5) | emergencia y zonas semiÃ¡ridas |
| NDRE | (B8Aâˆ’B05)/(B8A+B05) | clorofila / nitrÃ³geno, estrÃ©s temprano |
| NDMI | (B08âˆ’B11)/(B08+B11) | agua en la planta (estrÃ©s hÃ­drico o exceso) |
| NDWI | (B03âˆ’B08)/(B03+B08) | agua en superficie |
| MNDWI | (B03âˆ’B11)/(B03+B11) | % del lote anegado |
| BSI | ((B11+B04)âˆ’(B08+B02))/((B11+B04)+(B08+B02)) | suelo desnudo, barbecho, erosiÃ³n |

Las nubes se descartan con la banda SCL (sombras, nubes, cirros, nieve) y sÃ³lo se usan fechas
con â‰¥ 60% del lote despejado.

**Filtros RGB** para mostrar al banco (PNG por lote): color real, falso color infrarrojo,
agricultura (B11-B08-B02), SWIR humedad (B12-B8A-B04), NDVI, NDRE, NDMI y mÃ¡scara de agua.

## Tipo de cultivo y crecimiento (`fenologia.ts`)

Con ~13 meses de NDVI se detectan picos y se compara con el calendario agrÃ­cola:

| Firma | Clase |
|---|---|
| pico agoâ€“oct, cae en verano | fina (trigo/cebada) |
| pico dicâ€“ene, NDVI > 0.75 | maÃ­z temprano / girasol |
| pico febâ€“abr | soja 1ra / maÃ­z tardÃ­o |
| dos picos (invierno + verano) | doble cultivo trigo-soja 2da |
| siempre verde, poca amplitud | pastura / pastizal |
| NDVI > 0.65 estable | forestal / monte denso |
| agua > 40% del tiempo | agua / anegado |

Se contrasta con el `uso_actual` declarado â†’ alerta si no coincide. Crecimiento: NDVI actual vs
misma fecha del aÃ±o anterior y tendencia de 30 dÃ­as.

Siguiente paso: reemplazar las reglas por un clasificador entrenado con el Mapa Nacional de
Cultivos (INTA) usando las mismas variables.

## Terreno, escorrentÃ­a y cuenca (`terreno.ts`)

Grilla de 18Ã—18 puntos del DEM sobre el lote mÃ¡s un buffer (â‰¥ 1.5 km) para ver de dÃ³nde llega el agua:

- **Pendiente** media y mÃ¡xima â†’ escorrentÃ­a baja (< 0.5%, el agua se queda), media o alta (> 3%, erosiÃ³n).
- **DirecciÃ³n de flujo D8** y **acumulaciÃ³n** â†’ **cuenca de aporte**: hectÃ¡reas vecinas que escurren hacia el lote.
- **HAND** (altura sobre el drenaje mÃ¡s cercano): < 2 m es zona inundable.
- **TWI** = ln(a / tan Î²): tendencia a saturarse.
- **Bajo sin salida**: celda interior mÃ¡s baja que todos sus vecinos (lagunas temporarias de la pampa).
- Las zonas llanas (muy comunes con 1 m de resoluciÃ³n vertical) se resuelven dirigiendo el flujo hacia el punto mÃ¡s bajo del recorte.

## Riesgo de inundaciÃ³n (`riesgo.ts`)

```
Riesgo (0-100) = 45% terreno + 25% historial satelital + 30% clima
                 (sin satÃ©lite: 60% terreno + 40% clima)

terreno   = HAND 35% Â· posiciÃ³n relativa 20% Â· bajo sin salida 15% Â· escorrentÃ­a 15% Â· cuenca de aporte 15%
historial = % de pasadas Sentinel-1 con > 5% del lote con agua Â· mÃ¡ximo % anegado
clima     = saturaciÃ³n del suelo 40% Â· lluvia 90 d vs normal 20% Â· prob. estacional sobre lo normal 20%
            Â· El NiÃ±o Ã— sensibilidad de la provincia 20%
```

CategorÃ­as: < 25 bajo Â· < 50 medio Â· < 70 alto Â· â‰¥ 70 muy alto. Se traduce al campo
`riesgo_hidrico` del lote (bajo / medio / alto), que ya pesa en el score.

Sensibilidad a El NiÃ±o por provincia: Entre RÃ­os y Corrientes 1 Â· Santa Fe 0.9 Â· Chaco, Formosa,
Misiones 0.8 Â· Buenos Aires 0.7 Â· CÃ³rdoba 0.6 Â· â€¦ Â· Mendoza y San Juan 0.1.

## Cómo impacta en el score de financiación (score v3)

Migración [`20261128180000_score_satelital.sql`](../supabase/migrations/20261128180000_score_satelital.sql).
`calcular_score` cruza cada lote con su último análisis (`lote_analisis_ultimo`); los lotes sin análisis
siguen usando lo declarado, así que sin análisis el score es idéntico a v2.

| Señal satelital | Pilar | Efecto |
|---|---|---|
| Riesgo de inundación calculado | Riesgo clima/zona | reemplaza al declarado (bajo 1 · medio 0.5 · alto 0.15 · muy alto 0) |
| Cultivo detectado = declarado | Lotes (respaldo) | el uso queda constatado: vale al menos como "con comprobante" |
| Cultivo detectado ≠ declarado (confianza media o alta) | Lotes + Transparencia | respaldo del lote a 0 y hasta −25 en Transparencia. Con confianza baja no se penaliza |
| NDVI de la campaña > 0.15 por debajo del año anterior | Proyecto | −10 a −30 (riesgo sobre el repago) |

Cada ajuste se guarda en `scores.ajustes_satelitales` y la ficha del banco muestra
"score sin satélite → con satélite" con el detalle. El botón "Analizar lotes" recalcula el score.

Prueba local con los 3 análisis reales: Sofía Quiroga 750 → 695 (declara Malbec, el satélite ve pastura),
Martina Ferreyra 941 → 906 (riesgo de inundación mayor al declarado), Pedro Maidana 335 → 372
(riesgo menor al declarado y cultivo constatado).

## Verificación catastral (`catastro.ts`)

El polígono declarado se contrasta con el **parcelario oficial**:

- **Córdoba:** IDECOR publica la capa `idecor:parcelas` por WFS abierto
  (`https://idecor-ws.mapascordoba.gob.ar/geoserver/idecor/wfs`): nomenclatura catastral, designación,
  superficie y valuación fiscal (sin datos del titular). Se muestrea el lote con una grilla y se calcula
  qué % cae en cada parcela, el % sobre parcelas rurales y la **valuación fiscal de la tierra usada**
  (referencia de garantía).
- **Mendoza:** IDEMendoza (ATM) comparte WMS/WFS sólo con organismos adheridos → no disponible.
- **Corrientes:** sin geoservicio público de parcelas → no disponible.

Resultado: `coincide` (≥ 85% en una parcela), `varias_parcelas`, `parcial` o `fuera_de_catastro`
(alerta alta). En el mapa del tablero las parcelas oficiales se dibujan en blanco punteado.
Script: `npx tsx scripts/catastro-lotes.ts`.

## Huella de carbono estimada (`carbono.ts`)

Estimación IPCC 2019 Nivel 1 (± 40%), GWP100 del AR6 (CH4 = 27, N2O = 273), por lote y por año:

| Sistema | Qué se cuenta |
|---|---|
| Granos (soja, maíz, trigo, girasol, algodón, doble cultivo) | fertilizante N (N2O + fabricación + urea), gasoil, N2O de rastrojos, semilla/agroquímicos |
| Ganadería / tambo / búfalos | CH4 entérico por cabeza, estiércol (CH4 y N2O), manejo. Cabezas declaradas (ej. "120 vacas") repartidas por superficie, o carga típica por zona |
| Forestal | **captura** por crecimiento (pino ~29 t CO2/ha/año) menos manejo |
| Frutales / viñedo / hidroponía | fertilizante, gasoil, riego, energía; menos carbono en madera perenne |

Si el lote tiene análisis satelital, el sistema sale del cultivo **detectado**; si no, del declarado.
Se muestra en la pestaña "Huella de carbono" de cada lote (total, por ha, por unidad producida,
desglose y equivalencias) y como resumen por proyecto en la ficha del banco.
Script: `npx tsx scripts/huella-lotes.ts`.

## Resultados en la base

MigraciÃ³n [`20261128170000_analisis_lotes.sql`](../supabase/migrations/20261128170000_analisis_lotes.sql):
tabla `lote_analisis` (un registro por corrida, para ver la evoluciÃ³n en la temporada) y vista
`lote_analisis_ultimo`.

## Pendiente

1. Credenciales de Copernicus y validar Ã­ndices sobre los lotes de demo.
2. Guardar corridas en `lote_analisis` (acciÃ³n del banco "Analizar lote" + corrida semanal).
3. Usar `riesgo_hidrico` calculado en lugar del declarado en `calcular_score`.
4. Ficha del banco: imÃ¡genes RGB, curva NDVI y factores de riesgo.
5. DEM de 30 m (Copernicus GLO-30) y capas de anegamiento del INTA para calibrar umbrales.
