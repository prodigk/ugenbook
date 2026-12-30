import { ToolContext } from "@lovable.dev/mcp-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import searchBooks from "./tools/search-books";
import updateBook from "./tools/update-book";

const id = "00000000-0000-4000-8000-000000000001";
const ctx = new ToolContext({
  type: "oauth",
  principal: { claims: {}, issuer: "test", resource: "test", acceptedAudiences: [], scopes: [] },
  bearer: { token: "test-token" },
});
const request = vi.fn<typeof fetch>();
const updateSchema = z.object(updateBook.inputSchema);
type UpdateArgs = Parameters<typeof updateBook.handler>[0];

function update(fields: Partial<UpdateArgs>, context = ctx) {
  const args = updateSchema.parse({ id, ...fields });
  return updateBook.handler(args as UpdateArgs, context);
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://example.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-key");
  vi.stubGlobal("fetch", request);
  request.mockReset().mockResolvedValue(Response.json([]));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("MCP publication dates", () => {
  it("accepts leap days and rejects impossible dates, partial dates and timestamps", () => {
    expect(updateSchema.safeParse({ id, publication_date: "2024-02-29" }).success).toBe(true);
    for (const date of ["2023-02-29", "2024-02", "2024-01-01T00:00:00Z", ""]) {
      expect(updateSchema.safeParse({ id, publication_date: date }).success).toBe(false);
    }
  });

  it("pages through missing dates by id even as books are updated", async () => {
    const args = z.object(searchBooks.inputSchema).parse({
      missing_publication_date: true, after_id: id, limit: 5,
    });
    await searchBooks.handler(args as Parameters<typeof searchBooks.handler>[0], ctx);
    const params = new URL(String(request.mock.calls[0][0])).searchParams;
    expect(params.get("select")?.split(",")).toContain("publication_date");
    expect(params.get("publication_date")).toBe("is.null");
    expect(params.get("order")).toBe("id.asc");
    expect(params.get("id")).toBe(`gt.${id}`);
    expect(params.get("limit")).toBe("5");
  });

  it("guards the write itself and reports a skipped update", async () => {
    const result = await update({ publication_date: "2024-02-29", only_if_missing: true });
    const [url, options] = request.mock.calls[0];
    const params = new URL(String(url)).searchParams;
    expect(params.get("id")).toBe(`eq.${id}`);
    expect(params.get("publication_date")).toBe("is.null");
    expect(params.get("select")?.split(",")).toContain("publication_date");
    expect(options.method).toBe("PATCH");
    expect(JSON.parse(String(options.body))).toEqual({ publication_date: "2024-02-29" });
    expect(result.isError).toBe(true);
  });

  it("supports correcting, clearing and omitting the date", async () => {
    for (const fields of [{ publication_date: "1990-01-01" }, { publication_date: null }, { author: "저자" }]) {
      request.mockResolvedValueOnce(Response.json([{ id, ...fields }]));
      const result = await update(fields);
      const [url, options] = request.mock.lastCall;
      expect(new URL(String(url)).searchParams.has("publication_date")).toBe(false);
      expect(JSON.parse(String(options.body))).toEqual(fields);
      expect(result.structuredContent).toMatchObject({ book: { id, ...fields } });
    }
  });

  it("rejects mixed backfills and unauthenticated edits before issuing a request", async () => {
    const args = { publication_date: "2024-02-29", only_if_missing: true };
    expect((await update({ ...args, author: "저자" })).isError).toBe(true);
    expect((await update(args, new ToolContext(undefined))).isError).toBe(true);
    expect(request).not.toHaveBeenCalled();
  });
});
