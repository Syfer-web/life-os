import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser Supabase client.
 *
 * The cookie options are set explicitly because @supabase/ssr's defaults have
 * no `secure` flag, and iPhone Safari silently drops non-Secure cookies on
 * HTTPS when "Prevent Cross-Site Tracking" is on - which is the default. The
 * symptom is being logged out on every visit, and it only appears on a real
 * iPhone. Production is HTTPS; local development is not, so the flag follows
 * the environment.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: {
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
      },
    },
  );
}
