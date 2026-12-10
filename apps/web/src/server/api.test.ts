import { expect, mock, test } from "bun:test";

mock.module("@tanstack/react-start/server", () => ({
  getRequestHeader: (name: string) => (name === "cookie" ? "session=abc" : undefined),
  getRequestIP: () => "203.0.113.7",
}));
const { getFromApi } = await import("./api");

test("the API saying no reads as nothing, the API not answering as an error", async () => {
  const real = globalThis.fetch;
  const sent: Headers[] = [];
  const answer = (reply: () => Promise<Response>) => {
    globalThis.fetch = Object.assign(
      (_url: URL | RequestInfo, init?: RequestInit) => {
        sent.push(new Headers(init?.headers));
        return reply();
      },
      { preconnect: real.preconnect },
    );
    return getFromApi<{ ok: boolean }>("/home");
  };
  try {
    expect(await answer(async () => Response.json({ ok: true }))).toEqual({ ok: true });
    expect(sent[0]?.get("cookie")).toBe("session=abc");
    expect(sent[0]?.get("x-forwarded-for")).toBe("203.0.113.7");
    for (const status of [401, 403, 404]) {
      expect(await answer(async () => new Response(null, { status }))).toBeNull();
    }
    // A restart or an overload is not "signed out", nor an empty library.
    for (const status of [429, 500, 502]) {
      await expect(answer(async () => new Response(null, { status }))).rejects.toThrow();
    }
    await expect(answer(() => Promise.reject(new TypeError("refused")))).rejects.toThrow();
  } finally {
    globalThis.fetch = real;
  }
});
