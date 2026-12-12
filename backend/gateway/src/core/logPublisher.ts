import { randomUUID } from "node:crypto";
import amqp, { ChannelModel, Channel } from "amqplib";
import type { LogRecord } from "./logger";

// Pogodba (#193): exchange `vending.logs` (topic, durable) → queue `vending.logs.q`.
// Routing key: `logs.<service>.<level>` (male črke). Ne-dosegljiv broker nikoli ne upočasni zahteve.

const EXCHANGE = "vending.logs";
const BUFFER_LIMIT = 10_000;
const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000];
const WARN_INTERVAL_MS = 60_000;

interface Config {
  host: string;
  port: number;
  user: string;
  password: string;
  enabled: boolean;
}

const readConfig = (): Config => ({
  host: process.env.RABBITMQ_HOST ?? "rabbitmq",
  port: parseInt(process.env.RABBITMQ_PORT ?? "5672", 10),
  user: process.env.RABBITMQ_LOG_USER ?? "gateway",
  password: process.env.RABBITMQ_LOG_PASSWORD ?? "gateway",
  enabled: (process.env.LOG_AMQP_ENABLED ?? "true").toLowerCase() === "true",
});

interface State {
  config: Config;
  buffer: LogRecord[];
  channel: Channel | null;
  model: ChannelModel | null;
  connecting: Promise<void> | null;
  lastDropWarn: number;
  closed: boolean;
}

const state: State = {
  config: readConfig(),
  buffer: [],
  channel: null,
  model: null,
  connecting: null,
  lastDropWarn: 0,
  closed: false,
};

// amqp.connect je mogoče prebrisati v testih; default pokaže na pravi amqplib.
let connectFn: typeof amqp.connect = amqp.connect;

export const _setAmqpConnect = (fn: typeof amqp.connect) => {
  connectFn = fn;
};
export const _reset = () => {
  state.buffer.length = 0;
  state.channel = null;
  state.model = null;
  state.connecting = null;
  state.lastDropWarn = 0;
  state.closed = false;
  state.config = readConfig();
  connectFn = amqp.connect;
};

const warnDrop = () => {
  const now = Date.now();
  if (now - state.lastDropWarn >= WARN_INTERVAL_MS) {
    state.lastDropWarn = now;
    process.stderr.write(
      `[log-publisher] buffer full (${BUFFER_LIMIT}); dropping log records until broker reconnects\n`,
    );
  }
};

const url = () =>
  `amqp://${encodeURIComponent(state.config.user)}:${encodeURIComponent(state.config.password)}@${state.config.host}:${state.config.port}`;

const flush = () => {
  if (!state.channel) return;
  while (state.buffer.length > 0) {
    const rec = state.buffer.shift()!;
    try {
      state.channel.publish(
        EXCHANGE,
        `logs.${rec.service}.${rec.level.toLowerCase()}`,
        Buffer.from(JSON.stringify(rec), "utf8"),
        {
          contentType: "application/json",
          persistent: true,
          messageId: randomUUID(),
          correlationId: rec.correlationId ?? undefined,
          appId: rec.service,
        },
      );
    } catch {
      // izguba kanala sredi flusha: vrnemo zapis v buffer in čakamo na reconnect
      state.buffer.unshift(rec);
      state.channel = null;
      void reconnect();
      break;
    }
  }
};

const reconnect = async (attempt = 0): Promise<void> => {
  if (state.closed || !state.config.enabled) return;
  if (state.connecting) return state.connecting;
  state.connecting = (async () => {
    try {
      const model = await connectFn(url());
      // amqplib sproži `error` na povezavi (ne na kanalu) ob izpadu brokerja
      // (npr. ECONNRESET). Brez listenerja Node konča proces (EventEmitter
      // privzeto vrže na unhandled 'error'). `close` pokrije primer, ko se
      // kanal ne zapre sam. Oba sta pogoj za docs/03 §12.3: nedosegljiv
      // broker ne sme zavrniti ali upočasniti zahteve.
      model.on("error", () => {
        state.channel = null;
      });
      model.on("close", () => {
        state.channel = null;
        void reconnect();
      });
      const ch = await model.createChannel();
      await ch.assertExchange(EXCHANGE, "topic", { durable: true });
      ch.on("close", () => {
        state.channel = null;
        void reconnect();
      });
      ch.on("error", () => {
        state.channel = null;
      });
      state.model = model;
      state.channel = ch;
      flush();
    } catch {
      state.channel = null;
      const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
      setTimeout(() => void reconnect(attempt + 1), delay).unref();
    } finally {
      state.connecting = null;
    }
  })();
  return state.connecting;
};

/** Oddaja zapisa v broker; nikoli ne čaka in nikoli ne vrže. */
export const publishLog = (rec: LogRecord): void => {
  if (!state.config.enabled || state.closed) return;
  if (state.buffer.length >= BUFFER_LIMIT) {
    warnDrop();
    return;
  }
  state.buffer.push(rec);
  if (state.channel) flush();
  else void reconnect();
};

export const closePublisher = async (): Promise<void> => {
  state.closed = true;
  try {
    await state.channel?.close();
  } catch {
    /* ignore */
  }
  try {
    await state.model?.close();
  } catch {
    /* ignore */
  }
};

export const _state = state; // za teste
