import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";

/** Internal URL of the API (never exposed to the browser). */
export function getApiUrl(): string {
  return process.env.API_INTERNAL_URL ?? "http://localhost:3191";
}

/**
 * Address of the visitor. Behind a TLS reverse proxy, only the last `X-Forwarded-For` entry
 * (added by the proxy) is trustworthy: anything before it was sent by the client.
 */
function clientIp(): string | undefined {
  const forwarded = getRequestHeader("x-forwarded-for");
  const last = forwarded?.split(",").at(-1)?.trim();
  return last || getRequestIP() || undefined;
}

const HOP_BY_HOP_HEADERS = ["host", "connection", "keep-alive", "transfer-encoding", "upgrade"];

/**
 * Forwards a browser request to the API so that the app and `/api/*` share one origin
 * (first-party cookies, no CORS).
 */
export async function proxyToApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, getApiUrl());

  const headers = new Headers(request.headers);
  for (const header of HOP_BY_HOP_HEADERS) headers.delete(header);
  // Behind a TLS reverse proxy the request reaches this server in plain HTTP: keep the scheme
  // and host the proxy saw (secure cookies, redirects and origin checks depend on them).
  headers.set("x-forwarded-host", request.headers.get("x-forwarded-host") ?? url.host);
  headers.set(
    "x-forwarded-proto",
    request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", ""),
  );
  const ip = clientIp();
  if (ip) headers.set("x-forwarded-for", ip);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  // The body is passed on as a stream: an imported file never sits whole in memory here.
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    duplex: hasBody ? "half" : undefined,
    redirect: "manual",
  };
  const upstream = await fetch(target, init);

  // fetch() decodes a compressed body: then the headers describing the encoding are wrong.
  // Every other header passes as it is (Content-Range above all, which audio needs to seek).
  const responseHeaders = new Headers(upstream.headers);
  if (responseHeaders.has("content-encoding")) {
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("content-length");
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

/** GET on the API from server code, with the visitor's cookies. Null when it fails. */
export async function getFromApi<T>(path: string): Promise<T | null> {
  const cookie = getRequestHeader("cookie");
  const response = await fetch(new URL(`/api${path}`, getApiUrl()), {
    headers: cookie ? { cookie } : undefined,
  }).catch(() => null);
  if (!response?.ok) return null;
  return (await response.json()) as T;
}
