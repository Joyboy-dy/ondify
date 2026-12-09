import { expect, spyOn, test } from "bun:test";
import { audiusAudio } from "./stream";

const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

test("an Audius stream goes straight to its file, found once and kept", async () => {
  const asked: string[] = [];
  const fetchMock = spyOn(globalThis, "fetch").mockImplementation((async (input: string) => {
    asked.push(input);
    return input.includes("api.audius.co")
      ? redirect("https://node.example/tracks/cid?signature=s")
      : redirect("https://files.example/cid?X-Amz-Signature=x");
  }) as unknown as typeof fetch);
  try {
    expect(await audiusAudio("t1")).toBe("https://files.example/cid?X-Amz-Signature=x");
    expect(await audiusAudio("t1")).toBe("https://files.example/cid?X-Amz-Signature=x");
    // Two hops, then never the file itself, and nothing more the second time.
    expect(asked).toEqual([
      "https://api.audius.co/v1/tracks/t1/stream",
      "https://node.example/tracks/cid?signature=s",
    ]);

    fetchMock.mockImplementation(
      (async () => new Response("", { status: 503 })) as unknown as typeof fetch,
    );
    expect(await audiusAudio("t2")).toBe("https://api.audius.co/v1/tracks/t2/stream");
  } finally {
    fetchMock.mockRestore();
  }
});
