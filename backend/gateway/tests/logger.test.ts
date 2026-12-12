import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { EventEmitter } from "node:events";
import { _internals, emit } from "../src/core/logger";
import { runInTrace } from "../src/core/traceStore";
import { _reset, _setAmqpConnect, publishLog, _state } from "../src/core/logPublisher";

const originalStdoutWrite = process.stdout.write.bind(process.stdout);
const captureStdout = (fn: () => void): string => {
  let out = "";
  process.stdout.write = ((chunk: string | Uint8Array) => {
    out += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
    return true;
  }) as typeof process.stdout.write;
  try {
    fn();
  } finally {
    process.stdout.write = originalStdoutWrite;
  }
  return out;
};

describe("logger line format", () => {
  const prevNodeEnv = process.env.NODE_ENV;
  beforeEach(() => {
    process.env.NODE_ENV = "production";
    process.env.LOG_AMQP_ENABLED = "false";
  });
  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
  });

  it("writes a line matching the documented pattern with correlation id", () => {
    const out = captureStdout(() => {
      runInTrace({ traceId: "abc-123", method: "POST", url: "/api/v1/auth/login" }, () => {
        emit("INFO", "gateway.http", "login ok");
      });
    });
    expect(out).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2},\d{3} INFO \/api\/v1\/auth\/login Correlation: abc-123 \[gateway gateway\.http\] - login ok\n$/,
    );
  });

  it("falls back to '-' when url and correlationId are absent", () => {
    const out = captureStdout(() => emit("INFO", "gateway.boot", "start"));
    expect(out).toContain("- Correlation: - [gateway gateway.boot] - start");
  });

  it("truncates messages above 4000 chars and replaces control chars", () => {
    const long = "A".repeat(5000);
    expect(_internals.sanitizeMessage(long)).toHaveLength(4000);
    expect(_internals.sanitizeMessage("line1\nline2\rtab\t")).toBe("line1 line2 tab");
  });
});

describe("logPublisher resilience", () => {
  beforeEach(() => _reset());
  afterEach(() => _reset());

  it("drops records when buffer is full without throwing", () => {
    process.env.LOG_AMQP_ENABLED = "true";
    _reset();
    // connect pusti v nedogled, da ostanejo zapisi v bufferju.
    _setAmqpConnect(() => new Promise(() => {}) as never);
    for (let i = 0; i < 10_100; i++) {
      publishLog({
        timestamp: "2026-11-30T10:00:00.000Z",
        level: "INFO",
        service: "gateway",
        logger: "gateway.test",
        method: null,
        url: null,
        correlationId: null,
        message: "x",
        line: "x",
      });
    }
    expect(_state.buffer.length).toBe(10_000);
  });

  it("absorbs an 'error' event on the AMQP connection and reconnects (#213)", async () => {
    process.env.LOG_AMQP_ENABLED = "true";
    _reset();

    // Lažna povezava in kanal kot EventEmitter-ja.
    const makeChannel = () => {
      const ch = new EventEmitter() as EventEmitter & {
        assertExchange: (name: string, type: string, opts: object) => Promise<void>;
        publish: (...args: unknown[]) => boolean;
      };
      ch.assertExchange = async () => {};
      ch.publish = () => true;
      return ch;
    };
    let connectCalls = 0;
    const makeModel = () => {
      const m = new EventEmitter() as EventEmitter & { createChannel: () => Promise<unknown> };
      m.createChannel = async () => makeChannel();
      return m;
    };
    _setAmqpConnect(async () => {
      connectCalls++;
      return makeModel() as never;
    });

    // Sprožimo reconnect (prvi publishLog ga pokliče interno).
    publishLog({
      timestamp: "t",
      level: "INFO",
      service: "gateway",
      logger: "l",
      method: null,
      url: null,
      correlationId: null,
      message: "m",
      line: "m",
    });

    // Čakamo (ne na state.channel, ampak na connectCalls), ker po flush-u
    // publisher lahko sprozi nov reconnect iz close-eventa; to je OK.
    await new Promise((r) => setTimeout(r, 50));
    expect(connectCalls).toBeGreaterThanOrEqual(1);
    expect(_state.model).not.toBeNull();

    // Kritični del: emit('error') na povezavi NE sme vreci (preden smo dodali
    // model.on('error', ...), bi ta emit podrl Node proces pri EventEmitter-u).
    expect(() => {
      (_state.model as unknown as EventEmitter).emit("error", new Error("ECONNRESET"));
    }).not.toThrow();
    expect(_state.channel).toBeNull();

    // close dogodek na povezavi prav tako ne sme vreči in sproži nov reconnect.
    const before = connectCalls;
    expect(() => {
      (_state.model as unknown as EventEmitter).emit("close");
    }).not.toThrow();
    await new Promise((r) => setTimeout(r, 50));
    expect(connectCalls).toBeGreaterThan(before);
  });

  it("is a no-op when LOG_AMQP_ENABLED is false", () => {
    process.env.LOG_AMQP_ENABLED = "false";
    _reset();
    publishLog({
      timestamp: "t",
      level: "INFO",
      service: "gateway",
      logger: "l",
      method: null,
      url: null,
      correlationId: null,
      message: "m",
      line: "m",
    });
    expect(_state.buffer.length).toBe(0);
  });
});
