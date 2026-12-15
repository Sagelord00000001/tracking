import { NextResponse } from "next/server";

const PROTECTED_PATHS = ["/", "/admin"];

export function middleware(req) {
  const { pathname } = req.nextUrl;

  // Allow static files, API routes, public track links, and auth page
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/track") ||
    pathname.startsWith("/auth")
  ) {
    return NextResponse.next();
  }

  // Protect Home and Admin when a secret is configured
  if (PROTECTED_PATHS.includes(pathname)) {
    const expected =
      process.env.AUTH_SECRET || process.env.NEXT_PUBLIC_AUTH_SECRET;
    const token = req.cookies.get("auth_token")?.value;

    if (expected && token !== expected) {
      const url = req.nextUrl.clone();
      url.pathname = "/auth";
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}
