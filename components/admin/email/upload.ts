import { apiFetch, jsonInit } from "@/lib/api";

export type UploadedImage = { id: string; url: string; originalUrl: string; width: number | null; height: number | null; name: string; alt: string | null };

type SignResponse = { target: { method: "PUT"; url: string; headers: Record<string, string>; local: boolean }; ticket: string };

/** Direct-to-storage upload: sign, PUT the bytes straight to the bucket, then finalize (server verifies size, type and SHA-256). */
async function putFile(file: File, kind: "image" | "resource", visibility: "public" | "private", onProgress?: (p: number) => void) {
  const sign = await apiFetch<SignResponse>("/api/admin/email/uploads/sign", jsonInit("POST", { kind, fileName: file.name, mime: file.type, size: file.size, visibility }));
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", sign.target.url);
    for (const [k, v] of Object.entries(sign.target.headers)) xhr.setRequestHeader(k, v);
    if (sign.target.local) xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 403 ? "Storage rejected the upload (check bucket CORS and credentials)." : `Upload failed (${xhr.status}).`)));
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection and the bucket CORS settings."));
    xhr.send(file);
  });
  return sign.ticket;
}

export async function uploadImage(file: File, alt?: string, onProgress?: (p: number) => void): Promise<UploadedImage> {
  const ticket = await putFile(file, "image", "public", onProgress);
  const res = await apiFetch<{ asset: UploadedImage }>("/api/admin/email/uploads/finalize", jsonInit("POST", { ticket, alt }));
  return res.asset;
}

export async function uploadResource(file: File, meta: { title: string; description?: string; category?: string; visibility: "public" | "private"; thumbnailUrl?: string }, onProgress?: (p: number) => void) {
  const ticket = await putFile(file, "resource", meta.visibility, onProgress);
  return apiFetch<{ resource: { id: string; slug: string; sha256: string; size: number } }>(
    "/api/admin/email/uploads/finalize",
    jsonInit("POST", { ticket, title: meta.title, description: meta.description, category: meta.category, thumbnailUrl: meta.thumbnailUrl })
  );
}
