import { Readable } from "stream";
import { Response } from "express";

const rewriteLocation = (value: string): string | null => {
  try {
    const u = new URL(value, "http://upstream");
    return u.pathname.startsWith("/v1/") ? `/api${u.pathname}${u.search}` : null;
  } catch {
    return null;
  }
};

// Relays status, body, Retry-After and a rewritten Location. Internal host names never leave.
export const relayResponse = async (
  upstream: globalThis.Response,
  res: Response,
): Promise<void> => {
  const retryAfter = upstream.headers.get("retry-after");
  if (retryAfter) res.setHeader("Retry-After", retryAfter);
  const location = upstream.headers.get("location");
  const rewritten = location ? rewriteLocation(location) : null;
  if (rewritten) res.setHeader("Location", rewritten);

  if (upstream.status === 204 || upstream.headers.get("content-length") === "0") {
    res.status(upstream.status).end();
    return;
  }
  const contentType = upstream.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    res.status(upstream.status).json(await upstream.json());
  } else {
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) res.setHeader("Content-Disposition", disposition);
    res.status(upstream.status);
    res.setHeader("Content-Type", contentType || "text/plain");
    if (!upstream.body) {
      res.send(await upstream.text());
      return;
    }
    // Streamed so large exports are not buffered; errors or aborts end the response, never the process.
    const body = Readable.fromWeb(upstream.body as never);
    await new Promise<void>((resolve) => {
      body.on("error", () => {
        res.destroy();
        resolve();
      });
      res.on("close", () => {
        body.destroy();
        resolve();
      });
      body.pipe(res);
    });
  }
};
