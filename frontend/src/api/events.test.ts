import { runEventStream, OperatorEvent } from "./events";

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

const streamOf = (chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });

it("parses alert, sale and heartbeat frames; ignores malformed JSON", async () => {
  sessionStorage.setItem("accessToken", "t");
  const events: OperatorEvent[] = [];
  const opens: number[] = [];
  const fetch = vi
    .fn()
    .mockResolvedValue(
      new Response(
        streamOf([
          'event: alert\ndata: {"alertId":"a1","machineId":"m1","type":"DOOR_OPEN","status":"ACTIVE","acknowledged":false}\n\n',
          'event: sale\ndata: {"saleId":"s1","machineId":"m1","occurredAt":"2026-11-30T10:00:00Z"}\n\n',
          "event: alert\ndata: not-json\n\n",
          'event: heartbeat\ndata: {"ts":"2026-11-30T10:00:25Z"}\n\n',
        ]),
        { headers: { "content-type": "text/event-stream" } },
      ),
    );
  vi.stubGlobal("fetch", fetch);
  const ctrl = new AbortController();
  // po koncu toka bo stream probal reconnect, zato prekinemo takoj po prvi iteraciji
  const closeReasons: string[] = [];
  const p = runEventStream(ctrl.signal, () => sessionStorage.getItem("accessToken"), {
    onEvent: (ev) => events.push(ev),
    onOpen: () => opens.push(Date.now()),
    onClose: (reason) => {
      closeReasons.push(reason);
      ctrl.abort();
    },
  });
  await p;
  expect(opens).toHaveLength(1);
  expect(events.map((e) => e.kind)).toEqual(["alert", "sale", "heartbeat"]);
  expect(closeReasons).toContain("retry");
});

it("close('unauthorized') on 401 without a reconnect", async () => {
  sessionStorage.setItem("accessToken", "t");
  const fetch = vi
    .fn()
    .mockResolvedValue(
      new Response("", { status: 401, headers: { "content-type": "text/plain" } }),
    );
  vi.stubGlobal("fetch", fetch);
  const reasons: string[] = [];
  await runEventStream(new AbortController().signal, () => "t", {
    onEvent: () => {},
    onOpen: () => {},
    onClose: (reason) => reasons.push(reason),
  });
  expect(reasons).toEqual(["unauthorized"]);
  expect(fetch).toHaveBeenCalledTimes(1);
});
