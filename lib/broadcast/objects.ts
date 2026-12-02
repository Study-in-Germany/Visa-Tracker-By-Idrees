import { createHash, createHmac } from "node:crypto";
import { mkdir, readFile, stat, writeFile, rm } from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import { LOCAL_ROOT, localPath } from "@/lib/storage";
import { hashPayload, signS3Request } from "@/lib/storage/sigv4";

/**
 * S3-compatible object storage for broadcast assets (Cloudflare R2, AWS S3, B2, MinIO).
 *  - PUBLIC bucket  (S3_BUCKET + S3_PUBLIC_URL): email images, thumbnails. Stable HTTPS URLs, never signed, served by the CDN.
 *  - PRIVATE bucket (S3_PRIVATE_BUCKET, falls back to S3_BUCKET under private/ only in development): downloadable resource originals.
 * Binaries never touch Postgres and never pass through the app server on download (clients get a short-lived presigned URL).
 */
export type Visibility = "public" | "private";

type Cfg = { bucket: string; privateBucket: string | null; accessKeyId: string; secretAccessKey: string; publicUrl: string; region: string; endpoint: string | null };

function cfg(): Cfg | null {
  const { S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_PUBLIC_URL } = process.env;
  if (!S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY || !S3_PUBLIC_URL) return null;
  return {
    bucket: S3_BUCKET, privateBucket: process.env.S3_PRIVATE_BUCKET || null, accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY,
    publicUrl: S3_PUBLIC_URL.replace(/\/+$/, ""), region: process.env.S3_REGION || "auto", endpoint: process.env.S3_ENDPOINT?.replace(/\/+$/, "") || null,
  };
}

export const objectStorageConfigured = () => cfg() !== null;
export const privateBucketConfigured = () => !!cfg()?.privateBucket;
export const usingLocalStorage = () => cfg() === null && process.env.NODE_ENV !== "production";

const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const encKey = (k: string) => k.split("/").map(enc).join("/");

function bucketFor(c: Cfg, vis: Visibility) {
  return vis === "private" ? c.privateBucket || c.bucket : c.bucket;
}
function objectUrl(c: Cfg, bucket: string, key: string): URL {
  return c.endpoint ? new URL(`${c.endpoint}/${bucket}/${encKey(key)}`) : new URL(`https://${bucket}.s3.${c.region}.amazonaws.com/${encKey(key)}`);
}
function storedKey(c: Cfg, vis: Visibility, key: string) {
  return vis === "private" && !c.privateBucket ? `private/${key}` : key;
}

export function requireStorage(): Cfg | "local" {
  const c = cfg();
  if (c) return c;
  if (process.env.NODE_ENV === "production") throw new Error("Object storage is not configured: set S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and S3_PUBLIC_URL.");
  return "local";
}

/** Public, permanent HTTPS URL for a public object. */
export function publicUrl(key: string): string {
  const c = cfg();
  return c ? `${c.publicUrl}/${encKey(key)}` : `/media/${encKey(key)}`;
}

/** AWS SigV4 query-string presign (used for direct browser uploads and for temporary downloads). */
function presign(method: "GET" | "PUT", c: Cfg, bucket: string, key: string, expires: number, extraQuery: Record<string, string> = {}, signHeaders: Record<string, string> = {}): string {
  const url = objectUrl(c, bucket, key);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${c.region}/s3/aws4_request`;
  const headers: Record<string, string> = { host: url.host };
  for (const [k, v] of Object.entries(signHeaders)) headers[k.toLowerCase()] = v;
  const names = Object.keys(headers).sort();
  const q: Record<string, string> = {
    ...extraQuery, "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": `${c.accessKeyId}/${scope}`, "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expires), "X-Amz-SignedHeaders": names.join(";"),
  };
  const canonicalQuery = Object.entries(q).map(([k, v]) => [enc(k), enc(v)] as const).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("&");
  const canonicalUri = url.pathname.split("/").map((s) => enc(decodeURIComponent(s))).join("/");
  const canonicalRequest = [method, canonicalUri, canonicalQuery, names.map((n) => `${n}:${headers[n]}\n`).join(""), names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
  const sts = ["AWS4-HMAC-SHA256", amzDate, scope, createHash("sha256").update(canonicalRequest).digest("hex")].join("\n");
  const hm = (k: string | Buffer, d: string) => createHmac("sha256", k).update(d).digest();
  const sig = createHmac("sha256", hm(hm(hm(hm("AWS4" + c.secretAccessKey, day), c.region), "s3"), "aws4_request")).update(sts).digest("hex");
  return `${url.origin}${url.pathname}?${canonicalQuery}&X-Amz-Signature=${sig}`;
}

export type UploadTarget = { method: "PUT"; url: string; headers: Record<string, string>; key: string; visibility: Visibility; local: boolean };

/** A short-lived signed URL the browser uses to upload straight to object storage (bypasses serverless body limits). */
export function createUploadTarget(key: string, contentType: string, vis: Visibility, localUploadUrl: string): UploadTarget {
  const c = requireStorage();
  if (c === "local") return { method: "PUT", url: localUploadUrl, headers: { "content-type": contentType }, key, visibility: vis, local: true };
  if (vis === "private" && process.env.NODE_ENV === "production" && !c.privateBucket) throw new Error("Restricted files need a private bucket. Set S3_PRIVATE_BUCKET.");
  const sk = storedKey(c, vis, key);
  const url = presign("PUT", c, bucketFor(c, vis), sk, 600, {}, { "content-type": contentType });
  return { method: "PUT", url, headers: { "content-type": contentType }, key, visibility: vis, local: false };
}

export function createDownloadUrl(key: string, vis: Visibility, filename: string, contentType: string, expires = 300): string {
  const c = requireStorage();
  if (c === "local") return "";
  const safeName = filename.replace(/[\r\n"\\]/g, "_");
  return presign("GET", c, bucketFor(c, vis), storedKey(c, vis, key), expires, {
    "response-content-disposition": `attachment; filename="${safeName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${enc(filename)}`,
    "response-content-type": contentType,
  });
}

async function signed(method: "GET" | "HEAD" | "PUT" | "DELETE", c: Cfg, bucket: string, key: string, body?: Buffer, contentType?: string): Promise<Response> {
  const url = objectUrl(c, bucket, key);
  const headers: Record<string, string> = {};
  if (body && contentType) headers["content-type"] = contentType;
  const h = signS3Request({ method, url, headers, payloadHash: hashPayload(body ?? ""), region: c.region, accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey });
  return fetch(url, { method, headers: h, body: body ? new Uint8Array(body) : undefined });
}

export type StoredInfo = { size: number; sha256: string; head: Buffer };

/** Streams the stored object, computing its SHA-256 and size without holding the file in memory. `head` keeps the first bytes for type sniffing. */
export async function inspectObject(key: string, vis: Visibility, maxBytes: number): Promise<StoredInfo> {
  const c = requireStorage();
  const hash = createHash("sha256");
  let size = 0;
  let head = Buffer.alloc(0);
  const feed = (chunk: Buffer) => {
    size += chunk.length;
    if (size > maxBytes) throw new Error("File is larger than the allowed size.");
    if (head.length < 4096) head = Buffer.concat([head, chunk.subarray(0, 4096 - head.length)]);
    hash.update(chunk);
  };
  if (c === "local") {
    const p = localPath(key);
    if (!p) throw new Error("Invalid key");
    for await (const chunk of createReadStream(p)) feed(chunk as Buffer);
  } else {
    const res = await signed("GET", c, bucketFor(c, vis), storedKey(c, vis, key));
    if (!res.ok || !res.body) throw new Error("The uploaded file could not be found in storage.");
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      feed(Buffer.from(value));
    }
  }
  return { size, sha256: hash.digest("hex"), head };
}

export async function readObject(key: string, vis: Visibility, maxBytes: number): Promise<Buffer> {
  const c = requireStorage();
  if (c === "local") {
    const p = localPath(key);
    if (!p) throw new Error("Invalid key");
    if ((await stat(p)).size > maxBytes) throw new Error("File too large");
    return readFile(p);
  }
  const res = await signed("GET", c, bucketFor(c, vis), storedKey(c, vis, key));
  if (!res.ok) throw new Error("Object not found");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error("File too large");
  return buf;
}

export async function putObject(key: string, body: Buffer, contentType: string, vis: Visibility): Promise<void> {
  const c = requireStorage();
  if (c === "local") {
    const p = localPath(key);
    if (!p) throw new Error("Invalid key");
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
    return;
  }
  const res = await signed("PUT", c, bucketFor(c, vis), storedKey(c, vis, key), body, contentType);
  if (!res.ok) throw new Error(`Object storage PUT failed (${res.status})`);
}

export async function deleteObject(key: string, vis: Visibility): Promise<void> {
  const c = requireStorage();
  if (c === "local") {
    const p = localPath(key);
    if (p) await rm(p, { force: true });
    return;
  }
  await signed("DELETE", c, bucketFor(c, vis), storedKey(c, vis, key));
}

export function localReadStream(key: string) {
  const p = localPath(key);
  if (!p) return null;
  return createReadStream(p);
}

export { LOCAL_ROOT };

// ───────────── Content validation ─────────────

export const IMAGE_TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/gif": { ext: "gif", magic: (b) => b.subarray(0, 4).toString("latin1") === "GIF8" },
  "image/webp": { ext: "webp", magic: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
};

export const RESOURCE_TYPES: Record<string, { ext: string[]; magic?: (b: Buffer) => boolean }> = {
  "application/pdf": { ext: ["pdf"], magic: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  "application/msword": { ext: ["doc"], magic: (b) => b.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])) },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { ext: ["docx"], magic: (b) => b.subarray(0, 2).toString("latin1") === "PK" },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { ext: ["xlsx"], magic: (b) => b.subarray(0, 2).toString("latin1") === "PK" },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": { ext: ["pptx"], magic: (b) => b.subarray(0, 2).toString("latin1") === "PK" },
  "application/zip": { ext: ["zip"], magic: (b) => b.subarray(0, 2).toString("latin1") === "PK" },
  "text/plain": { ext: ["txt"] },
  "text/markdown": { ext: ["md"] },
  "text/csv": { ext: ["csv"] },
};

/** Text types must not contain NUL bytes; binary types must start with the right signature. */
export function contentMatchesType(mime: string, head: Buffer): boolean {
  const img = IMAGE_TYPES[mime];
  if (img) return img.magic(head);
  const r = RESOURCE_TYPES[mime];
  if (!r) return false;
  if (r.magic) return r.magic(head);
  return !head.includes(0);
}

export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() || "file";
  return base.replace(/[\u0000-\u001f\u007f"<>:|?*]/g, "").replace(/\s+/g, " ").trim().slice(0, 120) || "file";
}
