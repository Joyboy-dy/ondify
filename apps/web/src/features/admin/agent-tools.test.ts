import { afterEach, expect, mock, test } from "bun:test";
import { ADMIN_TOOLS, registerAdminTools } from "./agent-tools";

type Registered = {
  name: string;
  inputSchema: { type?: string };
  annotations: { readOnlyHint: boolean };
  execute: (input: unknown) => Promise<unknown>;
};

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete (globalThis as { document?: unknown }).document;
});

function browserWithWebMcp() {
  const tools = new Map<string, Registered>();
  (globalThis as { document?: unknown }).document = {
    modelContext: { registerTool: (tool: Registered) => tools.set(tool.name, tool) },
  };
  return tools;
}

test("a browser without WebMCP gets nothing, and nothing breaks", () => {
  expect(() => registerAdminTools(() => undefined)()).not.toThrow();
});

test("each tool is offered once, with a JSON Schema for its input", () => {
  const tools = browserWithWebMcp();
  registerAdminTools(() => undefined);
  expect(tools.size).toBe(ADMIN_TOOLS.length);
  for (const tool of tools.values()) expect(tool.inputSchema.type).toBe("object");
  expect(tools.get("list_tracks")?.annotations.readOnlyHint).toBe(true);
  expect(tools.get("create_category")?.annotations.readOnlyHint).toBe(false);
});

test("a tool calls the admin's own route, and the page refreshes after a change", async () => {
  const tools = browserWithWebMcp();
  const changed = mock(() => undefined);
  registerAdminTools(changed);
  const fetched = mock((_url: string, _init?: RequestInit) =>
    Promise.resolve(Response.json({ id: "c1", name: "Nuit", isAi: false, trackCount: 0 })),
  );
  globalThis.fetch = fetched as unknown as typeof fetch;

  const answer = await tools.get("create_category")?.execute({ name: "Nuit" });
  expect(answer).toEqual({ id: "c1", name: "Nuit", isAi: false, trackCount: 0 });
  expect(fetched.mock.calls[0]?.[0]).toBe("/api/admin/categories");
  expect(fetched.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ name: "Nuit" }));
  expect(changed).toHaveBeenCalledTimes(1);

  await tools.get("list_tracks")?.execute({ state: "a-remplir" });
  expect(fetched.mock.calls[1]?.[0]).toBe("/api/admin/library?etat=a-remplir");
  expect(changed).toHaveBeenCalledTimes(1);
});

test("a wrong input or a refusal comes back as an error, without a change", async () => {
  const tools = browserWithWebMcp();
  const changed = mock(() => undefined);
  registerAdminTools(changed);
  const fetched = mock(() =>
    Promise.resolve(Response.json({ message: "La catégorie IA garde son nom." }, { status: 409 })),
  );
  globalThis.fetch = fetched as unknown as typeof fetch;

  expect(await tools.get("create_category")?.execute({ name: "" })).toHaveProperty("error");
  expect(fetched).not.toHaveBeenCalled();
  expect(
    await tools.get("rename_category")?.execute({ categoryId: "category-ai", name: "Robots" }),
  ).toEqual({ error: "La catégorie IA garde son nom." });
  expect(changed).not.toHaveBeenCalled();
});
