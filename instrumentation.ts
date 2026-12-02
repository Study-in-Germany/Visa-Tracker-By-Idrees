export async function register() {
  // Skip during `next build` (env for runtime is not necessarily present) and on the edge runtime.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.NODE_ENV !== "production") return;
  const { assertProductionEnv } = await import("./lib/env");
  assertProductionEnv();
}
