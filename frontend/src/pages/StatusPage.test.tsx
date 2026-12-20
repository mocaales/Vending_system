import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import StatusPage from "./StatusPage";

const URL_ALES = "https://ales.example/";
const URL_NEJC = "https://nejc.example/";
const URL_DARKO = "https://darko.example/";

const stubEnv = (urls: { ales?: string; nejc?: string; darko?: string }) => {
  vi.stubEnv("VITE_HEARTBEAT_URL_ALES", urls.ales ?? "");
  vi.stubEnv("VITE_HEARTBEAT_URL_NEJC", urls.nejc ?? "");
  vi.stubEnv("VITE_HEARTBEAT_URL_DARKO", urls.darko ?? "");
};

const makeList = (overrides: Partial<{ status: "UP" | "DOWN"; lastHb: string | null }>) => ({
  cas: "2026-12-20T10:00:00Z",
  pragSekund: 90,
  storitve: [
    {
      imeStoritve: "gateway",
      status: overrides.status ?? "UP",
      zadnjiHeartbeat: overrides.lastHb === undefined ? "2026-12-20T09:59:45Z" : overrides.lastHb,
      odzivniCasMs: overrides.lastHb === null ? null : 42,
    },
    {
      imeStoritve: "sales-service",
      status: "DOWN",
      zadnjiHeartbeat: null,
      odzivniCasMs: null,
    },
  ],
});

const stubFetch = (handler: (url: string, init?: RequestInit) => Promise<Response> | Response) => {
  const spy = vi.fn(handler);
  vi.stubGlobal("fetch", spy);
  return spy;
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <StatusPage />
    </MemoryRouter>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("StatusPage", () => {
  it("vse 3 sekcije prikaže; neustavljene URL-je označi kot »ni nastavljen«", async () => {
    stubEnv({ ales: URL_ALES });
    stubFetch(async () => new Response(JSON.stringify(makeList({})), { status: 200 }));

    renderPage();

    expect(await screen.findByText(/^1 od 2/)).toBeInTheDocument();
    const nejc = screen.getByLabelText("Monitor Nejc");
    const darko = screen.getByLabelText("Monitor Darko");
    expect(nejc).toHaveTextContent("Monitor ni nastavljen");
    expect(darko).toHaveTextContent("Monitor ni nastavljen");
  });

  it("v zahtevi za monitor NI glave Authorization", async () => {
    stubEnv({ ales: URL_ALES });
    const spy = stubFetch(async () => new Response(JSON.stringify(makeList({})), { status: 200 }));
    renderPage();
    await screen.findByText(/^1 od 2/);

    const call = spy.mock.calls[0];
    const init = call[1] as RequestInit | undefined;
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBeNull();
    // Brez dodatnih glav, da brskalnik ne potrebuje CORS preflight.
    expect(headers.get("content-type")).toBeNull();
    expect(headers.get("x-trace-id")).toBeNull();
    expect(init?.credentials).toBe("omit");
  });

  it("pokaže status »Še ni javila« in null zadnji heartbeat za DOWN brez zapisa", async () => {
    stubEnv({ ales: URL_ALES });
    stubFetch(async () => new Response(JSON.stringify(makeList({})), { status: 200 }));

    renderPage();

    const salesCell = await screen.findByText("sales-service");
    const row = salesCell.closest("tr");
    expect(row).not.toBeNull();
    expect(row).toHaveTextContent("Še ni javila");
  });

  it("en monitor ne odgovori: drugi dve sekciji vseeno delata", async () => {
    stubEnv({ ales: URL_ALES, nejc: URL_NEJC, darko: URL_DARKO });
    stubFetch(async (url) => {
      if (url.startsWith(URL_NEJC)) {
        return new Response("down", { status: 503 });
      }
      return new Response(JSON.stringify(makeList({})), { status: 200 });
    });

    renderPage();

    // Aleš in Darko sta nabrala podatke.
    const upCounts = await screen.findAllByText(/^1 od 2/);
    expect(upCounts.length).toBe(2);

    const nejc = screen.getByLabelText("Monitor Nejc");
    await waitFor(() => expect(nejc).toHaveTextContent("Monitor ni dosegljiv."));
    // Gumb za ponovni poskus je prisoten.
    expect(nejc).toHaveTextContent("Poskusi znova");
  });

  it("»Poskusi znova« sproži novo zahtevo", async () => {
    stubEnv({ ales: URL_ALES });
    let call = 0;
    const spy = stubFetch(async () => {
      call++;
      if (call === 1) return new Response("down", { status: 503 });
      return new Response(JSON.stringify(makeList({})), { status: 200 });
    });

    renderPage();
    const retry = await screen.findByRole("button", { name: /Poskusi znova/ });
    await userEvent.setup().click(retry);

    await waitFor(() => expect(screen.getByText(/^1 od 2/)).toBeInTheDocument());
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("počasen monitor: po 5 s pokaže namig »prebuja se«", async () => {
    vi.useFakeTimers();
    stubEnv({ ales: URL_ALES });
    stubFetch(
      () =>
        new Promise<Response>((resolve) => {
          // Odloži odgovor, da namig uspe.
          setTimeout(
            () => resolve(new Response(JSON.stringify(makeList({})), { status: 200 })),
            10_000,
          );
        }),
    );

    renderPage();

    // Takoj je stanje »Nalagam…«
    expect(screen.getByText(/Nalagam/)).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WAKEUP_MS);
    });
    expect(screen.getByText(/Monitor se prebuja/)).toBeInTheDocument();
  });

  it("stanje UP ima zeleno značko z besedilom »Deluje«", async () => {
    stubEnv({ ales: URL_ALES });
    stubFetch(async () => new Response(JSON.stringify(makeList({})), { status: 200 }));

    renderPage();

    const badge = await screen.findByText("Deluje");
    expect(badge).toHaveClass("badge");
    expect(badge).toHaveClass("badge-active");
  });
});

const WAKEUP_MS = 5_000;
