# Análisis satelital de lotes

Objetivo: que el banco no dependa sólo de lo que el emprendedor declara sobre su tierra.
Por cada lote (polígono) se mide **qué se cultiva, cómo crece, qué tan húmedo está y qué tan
expuesto está a inundarse**, con foco en la temporada de lluvias de El Niño 2026/27
(ONI +2.46 en ASO 2026, El Niño muy fuerte).

Código en [`src/lib/satelital/`](../src/lib/satelital). Para probarlo sobre los lotes de demo:

```bash
npm run analizar                # todos los lotes
npm run analizar -- Esperanza   # uno
npm run analizar -- --json      # salida completa
```

## Fuentes

| Dato | Fuente | Resolución | Clave |
|---|---|---|---|
| Índices de vegetación y agua | Sentinel-2 L2A (Copernicus Data Space, Statistical/Process API, estándares OGC) | 10–20 m, cada 5 días | `COPERNICUS_CLIENT_ID` / `COPERNICUS_CLIENT_SECRET` |
| Agua bajo nubes | Sentinel-1 GRD (radar, VV < −18 dB) | 20 m, cada 6–12 días | ídem |
| Relieve | Copernicus DEM GLO-90 vía Open-Meteo Elevation | 90 m | no |
| Lluvia histórica y normal 2016-2025 | ERA5 vía Open-Meteo Archive | ~10 km | no |
| Humedad de suelo (9-27 y 27-81 cm) y lluvia 16 días | Open-Meteo Forecast | ~10 km | no |
| Pronóstico estacional 90 días | ECMWF SEAS5 (51 miembros) vía Open-Meteo Seasonal | ~35 km | no |
| El Niño / La Niña | NOAA CPC, índice ONI | global | no |

Sin credenciales de Copernicus corre terreno + clima (riesgo de inundación). Con credenciales se
suman cultivo, crecimiento e historial de anegamiento.

La cuenta de Copernicus es gratuita: https://dataspace.copernicus.eu → User settings → OAuth clients.
Las variables van en `.env.local` (sin `NEXT_PUBLIC_`, son sólo de servidor).

## Índices espectrales (`indices.ts`)

| Índice | Fórmula (Sentinel-2) | Para qué |
|---|---|---|
| NDVI | (B08−B04)/(B08+B04) | vigor, curva de crecimiento, tipo de cultivo |
| EVI | 2.5(B08−B04)/(B08+6B04−7.5B02+1) | canopeos densos (maíz, forestal) sin saturar |
| SAVI | 1.5(B08−B04)/(B08+B04+0.5) | emergencia y zonas semiáridas |
| NDRE | (B8A−B05)/(B8A+B05) | clorofila / nitrógeno, estrés temprano |
| NDMI | (B08−B11)/(B08+B11) | agua en la planta (estrés hídrico o exceso) |
| NDWI | (B03−B08)/(B03+B08) | agua en superficie |
| MNDWI | (B03−B11)/(B03+B11) | % del lote anegado |
| BSI | ((B11+B04)−(B08+B02))/((B11+B04)+(B08+B02)) | suelo desnudo, barbecho, erosión |

Las nubes se descartan con la banda SCL (sombras, nubes, cirros, nieve) y sólo se usan fechas
con ≥ 60% del lote despejado.

**Filtros RGB** para mostrar al banco (PNG por lote): color real, falso color infrarrojo,
agricultura (B11-B08-B02), SWIR humedad (B12-B8A-B04), NDVI, NDRE, NDMI y máscara de agua.

## Tipo de cultivo y crecimiento (`fenologia.ts`)

Con ~13 meses de NDVI se detectan picos y se compara con el calendario agrícola:

| Firma | Clase |
|---|---|
| pico ago–oct, cae en verano | fina (trigo/cebada) |
| pico dic–ene, NDVI > 0.75 | maíz temprano / girasol |
| pico feb–abr | soja 1ra / maíz tardío |
| dos picos (invierno + verano) | doble cultivo trigo-soja 2da |
| siempre verde, poca amplitud | pastura / pastizal |
| NDVI > 0.65 estable | forestal / monte denso |
| agua > 40% del tiempo | agua / anegado |

Se contrasta con el `uso_actual` declarado → alerta si no coincide. Crecimiento: NDVI actual vs
misma fecha del año anterior y tendencia de 30 días.

Siguiente paso: reemplazar las reglas por un clasificador entrenado con el Mapa Nacional de
Cultivos (INTA) usando las mismas variables.

## Terreno, escorrentía y cuenca (`terreno.ts`)

Grilla de 18×18 puntos del DEM sobre el lote más un buffer (≥ 1.5 km) para ver de dónde llega el agua:

- **Pendiente** media y máxima → escorrentía baja (< 0.5%, el agua se queda), media o alta (> 3%, erosión).
- **Dirección de flujo D8** y **acumulación** → **cuenca de aporte**: hectáreas vecinas que escurren hacia el lote.
- **HAND** (altura sobre el drenaje más cercano): < 2 m es zona inundable.
- **TWI** = ln(a / tan β): tendencia a saturarse.
- **Bajo sin salida**: celda interior más baja que todos sus vecinos (lagunas temporarias de la pampa).
- Las zonas llanas (muy comunes con 1 m de resolución vertical) se resuelven dirigiendo el flujo hacia el punto más bajo del recorte.

## Riesgo de inundación (`riesgo.ts`)

```
Riesgo (0-100) = 45% terreno + 25% historial satelital + 30% clima
                 (sin satélite: 60% terreno + 40% clima)

terreno   = HAND 35% · posición relativa 20% · bajo sin salida 15% · escorrentía 15% · cuenca de aporte 15%
historial = % de pasadas Sentinel-1 con > 5% del lote con agua · máximo % anegado
clima     = saturación del suelo 40% · lluvia 90 d vs normal 20% · prob. estacional sobre lo normal 20%
            · El Niño × sensibilidad de la provincia 20%
```

Categorías: < 25 bajo · < 50 medio · < 70 alto · ≥ 70 muy alto. Se traduce al campo
`riesgo_hidrico` del lote (bajo / medio / alto), que ya pesa en el score.

Sensibilidad a El Niño por provincia: Entre Ríos y Corrientes 1 · Santa Fe 0.9 · Chaco, Formosa,
Misiones 0.8 · Buenos Aires 0.7 · Córdoba 0.6 · … · Mendoza y San Juan 0.1.

## Resultados en la base

Migración [`20261128170000_analisis_lotes.sql`](../supabase/migrations/20261128170000_analisis_lotes.sql):
tabla `lote_analisis` (un registro por corrida, para ver la evolución en la temporada) y vista
`lote_analisis_ultimo`.

## Pendiente

1. Credenciales de Copernicus y validar índices sobre los lotes de demo.
2. Guardar corridas en `lote_analisis` (acción del banco "Analizar lote" + corrida semanal).
3. Usar `riesgo_hidrico` calculado en lugar del declarado en `calcular_score`.
4. Ficha del banco: imágenes RGB, curva NDVI y factores de riesgo.
5. DEM de 30 m (Copernicus GLO-30) y capas de anegamiento del INTA para calibrar umbrales.
