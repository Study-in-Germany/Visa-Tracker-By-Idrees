import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { run, ok, fail } from "@/lib/broadcast/http";
import { localPath } from "@/lib/storage";
import { usingLocalStorage } from "@/lib/broadcast/objects";

export const dynamic = "force-dynamic";

/** Development-only stand-in for a signed object-storage URL. Disabled whenever S3 is configured or NODE_ENV is production. */
export async function PUT(req: Request) {
  return run(async () => {
    if (!usingLocalStorage()) return fail("Local uploads are disabled.", 404);
    const key = new URL(req.url).searchParams.get("key") || "";
    if (!/^broadcast\/(images|resources)\/[\w.-]+\/[\w.-]+$/.test(key)) return fail("Invalid key.");
    const p = localPath(key);
    if (!p) return fail("Invalid key.");
    const buf = Buffer.from(await req.arrayBuffer());
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, buf);
    return ok({ ok: true });
  });
}
