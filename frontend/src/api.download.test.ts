import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, setAuthToken } from "./api";

function stubDownload() {
  const clicks: { href: string; download: string }[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicks.push({ href: this.href, download: this.download });
  });
  vi.stubGlobal("URL", {
    ...URL,
    createObjectURL: vi.fn(() => "blob:mock"),
    revokeObjectURL: vi.fn(),
  });
  return clicks;
}

describe("authenticated downloads", () => {
  beforeEach(() => setAuthToken("token-abc"));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setAuthToken(null);
  });

  it("sends the session token and uses the server filename", async () => {
    const clicks = stubDownload();
    const fetchMock = vi.fn(async () => new Response("t_ms,mv\n0,1\n", {
      status: 200,
      headers: { "content-type": "text/csv",
                 "content-disposition": 'attachment; filename="response_test_7.csv"' },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await api.downloadResponseCsv(7);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/response-tests/7/csv");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer token-abc");
    expect(clicks).toEqual([{ href: "blob:mock", download: "response_test_7.csv" }]);
  });

  it("falls back to a deterministic name when the header is missing", async () => {
    const clicks = stubDownload();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("a,b\n", { status: 200 })));
    await api.downloadDatasetCsv(3);
    expect(clicks[0].download).toBe("dataset_session_3.csv");
  });

  it("explains an expired or missing session instead of saving a 401 body", async () => {
    stubDownload();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ detail: "authentication required" }),
      { status: 401, headers: { "content-type": "application/json" } })));
    await expect(api.downloadProfile()).rejects.toThrow(/session expired/i);
  });

  it("surfaces a server error detail", async () => {
    stubDownload();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ detail: "unknown session" }), { status: 404 })));
    await expect(api.downloadDatasetCsv(99)).rejects.toThrow("unknown session");
  });
});
