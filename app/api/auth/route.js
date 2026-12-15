import { NextResponse } from "next/server";

export async function POST(req) {
  try {
    const { password } = await req.json();
    const expected =
      process.env.AUTH_SECRET || process.env.NEXT_PUBLIC_AUTH_SECRET;

    if (expected && password !== expected) {
      return NextResponse.json(
        { error: "Incorrect password." },
        { status: 401 }
      );
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set("auth_token", expected || "dev-session", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
