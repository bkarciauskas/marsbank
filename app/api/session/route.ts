import { NextResponse } from "next/server";
import { authenticateDemo } from "@/lib/fixtures";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter a valid Mars Bank ID and password." },
      { status: 400 },
    );
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Enter a valid Mars Bank ID and password." },
      { status: 400 },
    );
  }

  const email = "email" in body ? body.email : undefined;
  const password = "password" in body ? body.password : undefined;
  const resident = authenticateDemo(email, password);
  if (!resident) {
    return NextResponse.json(
      { error: "That ID and password do not match the demo access record." },
      { status: 401 },
    );
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set("marsbank-demo-session", resident.slug, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 8,
    path: "/",
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set("marsbank-demo-session", "", {
    httpOnly: true,
    maxAge: 0,
    path: "/",
  });
  return response;
}
