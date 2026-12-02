/**
 * Minimal structured (JSON-lines) logger with secret redaction. Searchable in Vercel / any log drain.
 * Never pass raw request bodies; redaction is a safety net, not a licence to log secrets.
 */
type Level = "debug" | "info" | "warn" | "error";
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const SENSITIVE_KEY = /pass(word)?|secret|token|authorization|cookie|otp|code|api[-_]?key|credential|session|hash|bearer/i;
const SENSITIVE_VALUE = [
  /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\b[a-f0-9]{64}\b/gi, // session tokens / sha256 digests
  /(postgres(?:ql)?|mysql|mongodb):\/\/[^\s"']+/gi, // connection strings
  /\b\d{6}\b(?=[^\d]*$)/g, // trailing 6-digit OTP-like values in messages
];

export function redactString(input: string): string {
  let out = input;
  for (const re of SENSITIVE_VALUE) out = out.replace(re, "[redacted]");
  return out.length > 2000 ? `${out.slice(0, 2000)}…` : out;
}

export function redact(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (typeof value === "string") return redactString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth > 4) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
      out[k] = SENSITIVE_KEY.test(k) ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

function serializeError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return {
      name: err.name,
      message: redactString(err.message),
      ...(typeof code === "string" ? { code } : {}),
      // Stack traces stay in server logs only; they are never returned to clients.
      stack: err.stack ? redactString(err.stack.split("\n").slice(0, 6).join("\n")) : undefined,
    };
  }
  return { message: redactString(String(err)) };
}

function minLevel(): Level {
  const configured = process.env.LOG_LEVEL as Level | undefined;
  if (configured && configured in ORDER) return configured;
  return process.env.NODE_ENV === "production" ? "info" : "debug";
}

function emit(level: Level, event: string, fields?: Record<string, unknown>, err?: unknown) {
  if (ORDER[level] < ORDER[minLevel()]) return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...(fields ? (redact(fields) as Record<string, unknown>) : {}),
    ...(err !== undefined ? { error: serializeError(err) } : {}),
  });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}

export const logger = {
  debug: (event: string, fields?: Record<string, unknown>) => emit("debug", event, fields),
  info: (event: string, fields?: Record<string, unknown>) => emit("info", event, fields),
  warn: (event: string, fields?: Record<string, unknown>, err?: unknown) => emit("warn", event, fields, err),
  error: (event: string, err?: unknown, fields?: Record<string, unknown>) => emit("error", event, fields, err),
};

/** Short opaque correlation id: callers surface it to users so support can find the log line. */
export function newRequestId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
