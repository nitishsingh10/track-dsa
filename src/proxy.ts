import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";

export function proxy(request: NextRequest) {
  const session = verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  const isUser = session?.role === "user";
  const { pathname } = request.nextUrl;

  if (pathname === "/" && !isUser) {
    return NextResponse.redirect(new URL("/home", request.url));
  }

  if (pathname === "/home" && isUser) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/home"],
};
