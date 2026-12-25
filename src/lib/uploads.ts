export function isRemoteHttpsUrl(src: string): boolean {
  return src.startsWith("https://");
}

export function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function normalizeUploadKey(rawPath: string): string {
  const decoded = safeDecodeURIComponent(rawPath)
    .replaceAll("\\", "/")
    .replace(/^\/+/, "");

  let stripped = decoded;
  if (stripped.startsWith("src/assets/uploads/")) {
    stripped = stripped.slice("src/assets/uploads/".length);
  } else if (stripped.startsWith("uploads/")) {
    stripped = stripped.slice("uploads/".length);
  }

  const lastSlash = stripped.lastIndexOf("/");
  const dir = lastSlash === -1 ? "" : stripped.slice(0, lastSlash + 1);
  const filename = lastSlash === -1 ? stripped : stripped.slice(lastSlash + 1);

  const lastDot = filename.lastIndexOf(".");
  if (lastDot <= 0) {
    return `${dir}${filename}`;
  }

  const stem = filename.slice(0, lastDot);
  const ext = filename.slice(lastDot).toLowerCase();
  return `${dir}${stem}${ext}`;
}
