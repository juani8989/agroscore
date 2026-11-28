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

Para recrearlas en otra base: correr `supabase/demo_users.sql` en el SQL Editor reemplazando `:PASSWORD`.

## Estructura

- `src/app/` → páginas (App Router)
- `src/lib/supabase/client.ts` → cliente Supabase para el navegador
- `src/lib/supabase/server.ts` → cliente Supabase para el servidor
- `supabase/migrations/` → SQL del esquema de la base

## Cómo trabajamos

- Cada uno en su rama (`feat/ranking-banco`, `feat/ficha-emprendedor`, …) y PR a `main`.
- No commitear `.env.local`.
