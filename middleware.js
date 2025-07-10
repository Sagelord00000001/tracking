import { NextResponse } from "next/server";

const PROTECTED_PATHS = ["/", "/admin"];

export function middleware(req) {
  const { pathname } = req.nextUrl;

  // Allow static files, track links, and auth page
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/track") ||
    pathname.startsWith("/auth")
  ) {
    return NextResponse.next();
  }

  // Protect Home and Admin
  if (PROTECTED_PATHS.includes(pathname)) {
    const token = req.cookies.get("auth_token")?.value;
    const expected = process.env.AUTH_SECRET;

    if (token !== expected) {
      const url = req.nextUrl.clone();
      url.pathname = "/auth";
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}
