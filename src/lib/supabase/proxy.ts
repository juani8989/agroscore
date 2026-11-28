import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Refresca la sesión de Supabase en cada request y protege /banco y /emprendedor.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Refresca el token si venció y valida el JWT (localmente con claves asimétricas)
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims?.sub ?? null;

  const path = request.nextUrl.pathname;
  const protegida = path.startsWith("/banco") || path.startsWith("/emprendedor") || path.startsWith("/admin");
  if (!user && protegida) {
    const url = request.nextUrl.clone();
    url.pathname = path.startsWith("/admin") ? "/superadmin" : path.startsWith("/banco") ? "/login/inversor" : "/login/emprendedor";
    return NextResponse.redirect(url);
  }

  return response;
}
