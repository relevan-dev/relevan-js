// The request checks and responses of the route handler.

/** An error that the route answers with its status and message. */
export class RouteError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** A JSON response that no cache keeps, with the given cookies. */
export function json(body: unknown, status: number, setCookies: string[] = []): Response {
  const headers = new Headers({ "content-type": "application/json", "cache-control": "no-store" });
  for (const cookie of setCookies) {
    headers.append("set-cookie", cookie);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** An optional integer field of the body, in a range. */
export function optionalInteger(value: unknown, name: string, min: number, max: number) {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new RouteError(400, `${name} must be an integer from ${String(min)} to ${String(max)}.`);
  }
  return value;
}

/** Refuses a request from another site, which a browser marks with its Origin header. */
export function checkOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (origin === null) {
    return;
  }
  const host =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    new URL(request.url).host;
  let originHost: string | undefined;
  try {
    originHost = new URL(origin).host;
  } catch {
    originHost = undefined;
  }
  if (originHost !== host) {
    throw new RouteError(403, "The Relevan route takes requests from its own site only.");
  }
}

/** The JSON object body of a request. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    throw new RouteError(415, "Send a JSON body.");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new RouteError(400, "The body is not JSON.");
  }
  if (!isRecord(body)) {
    throw new RouteError(400, "The body must be a JSON object.");
  }
  return body;
}
