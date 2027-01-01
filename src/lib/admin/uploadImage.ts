import { adminRequest } from "./apiClient.ts";

const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
export const ALLOWED_IMAGE_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export type UploadImageType = "news" | "projects" | "people" | "publications";

export interface UploadedImage {
  publicUrl: string;
  path: string;
}

/**
 * PUTs straight to Supabase Storage using a signed URL from the backend --
 * fetch() has no upload-progress event, so this needs XHR to report a
 * percentage. Body shape (FormData with "cacheControl" + an unnamed file
 * field) matches what @supabase/storage-js sends for uploadToSignedUrl,
 * since a signed upload URL still expects that wire format.
 */
function putWithProgress(signedUrl: string, file: File, onProgress?: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl);
    if (SUPABASE_ANON_KEY) {
      xhr.setRequestHeader("apikey", SUPABASE_ANON_KEY);
      xhr.setRequestHeader("Authorization", `Bearer ${SUPABASE_ANON_KEY}`);
    }
    xhr.upload.onprogress = (e) => {
      if (onProgress && e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`圖片上傳失敗（${xhr.status}），請稍後再試`));
    };
    xhr.onerror = () => reject(new Error("圖片上傳失敗，請檢查網路後再試"));
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", file);
    xhr.send(body);
  });
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME.includes(file.type)) return "不支援的檔案格式，請使用 JPEG、PNG、WebP 或 GIF";
  if (file.size > MAX_IMAGE_SIZE) return "檔案太大，上限為 5MB";
  return null;
}

export async function uploadImageFile(
  token: string,
  type: UploadImageType,
  file: File,
  onProgress?: (pct: number) => void
): Promise<UploadedImage> {
  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);

  const { uploadUrl, publicUrl, path } = await adminRequest<UploadedImage & { uploadUrl: string }>(
    "/api/images/upload-url",
    { method: "POST", token, json: { filename: file.name, type, contentType: file.type } }
  );

  await putWithProgress(uploadUrl, file, onProgress);

  return { publicUrl, path };
}

export function deleteImageFile(token: string, path: string): Promise<void> {
  return adminRequest(`/api/images/${path}`, { method: "DELETE", token });
}
