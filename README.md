# AgroScore

Plataforma de scoring y trazabilidad para emprendedores del agro. El emprendedor muestra
de dónde viene (trayectoria, origen de fondos con comprobantes), dónde está y qué propone
(plan de uso de fondos). Bancos e inversores ven un ranking por score y pueden constatar
cada dato antes de financiar.

Aleph Hackathon · Track B: Finanzas · Entrega 18:00

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Supabase (Postgres, Auth, Storage)
- Deploy en Vercel

## Arrancar

```bash
git clone https://github.com/juani8989/agroscore.git
cd agroscore
npm install
cp .env.example .env.local   # completar URL y anon key de Supabase
npm run dev
```

Abrí http://localhost:3000.

## Demo

- App online: https://agroscore-six.vercel.app
- Cuentas demo (la contraseña está en el grupo del equipo, no se commitea):

| Rol | Email | Qué ve |
|---|---|---|
| Banco | `banco.demo@agroscore.app` | Ranking de las 12 solicitudes, fichas, verificación y decisión |
| Emprendedor / productor | `emprendedor.demo@agroscore.app` | Su propia solicitud (Ramiro Acosta, score 245 · D con lotes cargados) |
| Superadmin | `admin@agroscore.app` | Entra por el botón 🛡️ Superadmin (`/superadmin`): resumen, usuarios, emprendedores, permisos + todo lo del banco |

Para recrear la base desde cero, en el SQL Editor y en este orden:
1. `supabase/migrations/20261128120000_schema_inicial.sql`
2. `supabase/seed.sql`
3. `supabase/migrations/20261128130000_admin_historial.sql`
4. `supabase/migrations/20261128140000_guardas_emprendedor.sql`
5. `supabase/migrations/20261128150000_lotes.sql`
6. `supabase/migrations/20261128160000_lotes_guardas.sql`
7. `supabase/seed_lotes.sql`
8. `supabase/demo_users.sql` (reemplazando `:PASSWORD`)
9. `supabase/seed_historial.sql`

La cuenta superadmin se crea aparte: desde el panel de un superadmin (Usuarios → Nuevo usuario) o con `admin_crear_usuario`.

## Estructura

- `src/app/` → páginas (App Router)
- `src/lib/supabase/client.ts` → cliente Supabase para el navegador
- `src/lib/supabase/server.ts` → cliente Supabase para el servidor
- `supabase/migrations/` → SQL del esquema de la base
- `supabase/seed.sql` y `supabase/seed_lotes.sql` → datos de demo (correr en ese orden)

## Score y lotes

Cada proyecto carga sus **lotes** (parcelas): superficie, tenencia (propio / arrendado con fecha de
vencimiento), ubicación (polígono GeoJSON), índice productivo del suelo y riesgo hídrico. Suman un
pilar de 150 puntos al score (tenencia 50 + aptitud 50 + respaldo 50) y el riesgo hídrico entra en
"Riesgo clima / zona". Un arriendo que vence antes que el crédito resta puntos y dispara una alerta.
Los proyectos sin tierra (sala de extracción, agtech) no llevan este pilar y se reescalan a 1000.
El detalle de los pesos está en `supabase/migrations/20261128150000_lotes.sql`. El polígono es la
base para la etapa siguiente: análisis de imágenes satelitales por lote.

## Cómo trabajamos

- Cada uno en su rama (`feat/ranking-banco`, `feat/ficha-emprendedor`, …) y PR a `main`.
- No commitear `.env.local`.
