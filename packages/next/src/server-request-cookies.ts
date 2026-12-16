import { readCookie } from "./server-cookies.js";

/** Where the server helpers read cookies from. */
export interface CookieSource {
  /**
   * The `Cookie` header of the request, for code that runs outside the App
   * Router, such as an API route of the Pages Router (`req.headers.cookie`).
   * Without it, the helpers read the cookies of `next/headers`.
   */
  cookieHeader?: string | null;
}

/** The value of a cookie of the current request. */
export async function requestCookie(
  name: string,
  source: CookieSource,
): Promise<string | undefined> {
  if (source.cookieHeader !== undefined) {
    return readCookie(source.cookieHeader, name);
  }
  try {
    const { cookies } = await import("next/headers");
    return (await cookies()).get(name)?.value;
  } catch {
    // Outside a request of the App Router, there are no request cookies.
    return undefined;
  }
}

/** Sets a cookie where Next.js allows it: in a server action or a route handler. A server component cannot, and then nothing is set. */
export async function trySetCookie(name: string, value: string, maxAge: number): Promise<void> {
  try {
    const { cookies } = await import("next/headers");
    (await cookies()).set(name, value, {
      path: "/",
      maxAge,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env["NODE_ENV"] === "production",
    });
  } catch {
    // A server component renders after the headers are sent.
  }
}
