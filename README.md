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
| Emprendedor | `emprendedor.demo@agroscore.app` | Su propia solicitud (Ramiro Acosta, score 187 · D) |
| Superadmin | `admin@agroscore.app` | Entra por el botón 🛡️ Superadmin (`/superadmin`): resumen, usuarios, emprendedores, permisos + todo lo del banco |

Para recrear la base desde cero, en el SQL Editor y en este orden:
1. `supabase/migrations/20261128120000_schema_inicial.sql`
2. `supabase/seed.sql`
3. `supabase/migrations/20261128130000_admin_historial.sql`
4. `supabase/demo_users.sql` (reemplazando `:PASSWORD`)
5. `supabase/seed_historial.sql`

La cuenta superadmin se crea aparte: desde el panel de un superadmin (Usuarios → Nuevo usuario) o con `admin_crear_usuario`.

## Estructura

- `src/app/` → páginas (App Router)
- `src/lib/supabase/client.ts` → cliente Supabase para el navegador
- `src/lib/supabase/server.ts` → cliente Supabase para el servidor
- `supabase/migrations/` → SQL del esquema de la base

## Cómo trabajamos

- Cada uno en su rama (`feat/ranking-banco`, `feat/ficha-emprendedor`, …) y PR a `main`.
- No commitear `.env.local`.
