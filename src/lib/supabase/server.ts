import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Server-side Supabase client for Server Components, Server Actions and
 * Route Handlers.
 *
 * It reads the user's session from cookies, so every query it makes is
 * already scoped by the RLS policies on each table. There is no
 * service-role client anywhere in the app: if a query needs to bypass RLS,
 * that is a bug, not a feature.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(items) {
          try {
            for (const { name, value, options } of items) {
              // Same reason as the browser client: without Secure, iPhone
              // Safari drops the session cookie and the person is signed out.
              cookieStore.set(name, value, {
                ...options,
                secure: process.env.NODE_ENV === "production",
                sameSite: "lax",
                path: "/",
              });
            }
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // The middleware refreshes the session on the next request, so
            // nothing is lost.
          }
        },
      },
    },
  );
}
