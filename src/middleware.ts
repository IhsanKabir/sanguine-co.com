import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Match everything except static files, API routes, _next, /auth (for Supabase callback)
  // and /go/ (order links for posts, src/app/go: they redirect straight to a page with its locale).
  matcher: ["/", "/(en|bn)/:path*", "/((?!api|auth|go/|_next|_vercel|.*\\..*).*)"],
};
