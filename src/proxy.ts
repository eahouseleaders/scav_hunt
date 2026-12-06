import { clerkMiddleware } from "@clerk/nextjs/server";

// Clerk runs on every page so auth() works in server components.
// Route protection (e.g. /host) is added in Phase 4.
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    "/((?!_next|[^?]*\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|mp4|webm)).*)",
    "/(api|trpc)(.*)",
  ],
};
