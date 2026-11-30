import { authApi, thresholdsApi, setUnauthorizedHandler, GatewayError } from "./client";

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
  setUnauthorizedHandler(() => {});
});
it("rejects an expired session before fetching and notifies its handler", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  sessionStorage.setItem("accessToken", "old");
  sessionStorage.setItem("expiresAt", "2000-01-01T00:00:00Z");
  const handler = vi.fn();
  setUnauthorizedHandler(handler);
  await expect(authApi.me()).rejects.toMatchObject({
    status: 401,
    body: { code: "TOKEN_EXPIRED" },
  });
  expect(fetch).not.toHaveBeenCalled();
  expect(handler).toHaveBeenCalledWith("TOKEN_EXPIRED");
  expect(sessionStorage.getItem("expiresAt")).toBeNull();
});
it("wraps network failures", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  await expect(authApi.login("a@b.c", "password")).rejects.toBeInstanceOf(GatewayError);
  await expect(authApi.login("a@b.c", "password")).rejects.toMatchObject({
    status: 0,
    body: { code: "NETWORK_ERROR" },
  });
});
it("sends exact threshold fields and encoded machine ids", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", fetch);
  const body = {
    maxTempC: "8.0",
    resetTempC: "7.0",
    consecutiveReadings: 2,
    doorOpenMaxSeconds: 120,
    noDataMaxSeconds: 300,
  };
  await thresholdsApi.put("a/b", body);
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining("/api/v1/thresholds/a%2Fb"),
    expect.objectContaining({ method: "PUT", body: JSON.stringify(body) }),
  );
});
