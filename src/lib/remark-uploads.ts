import fs from "node:fs";
import path from "node:path";
import type { RemarkPlugin } from "@astrojs/markdown-remark";

const UPLOADS_PREFIX = "/uploads/";
const CONTENT_SEGMENT = `${path.sep}src${path.sep}content${path.sep}`;

interface MdastNode {
  type: string;
  url?: string;
  children?: MdastNode[];
}

function getFilePath(file: { path?: string; history?: string[] }): string {
  if (typeof file.path === "string" && file.path.length > 0) {
    return path.resolve(file.path);
  }
  const firstHistory = file.history?.[0];
  if (typeof firstHistory === "string" && firstHistory.length > 0) {
    return path.resolve(firstHistory);
  }
  return "";
}

function resolveUploadsDir(filePath: string, cwd?: string): string {
  const normalized = path.normalize(filePath);
  const idx = normalized.indexOf(CONTENT_SEGMENT);
  if (idx !== -1) {
    const projectRoot = normalized.slice(0, idx);
    return path.join(projectRoot, "src", "assets", "uploads");
  }
  return path.resolve(cwd ?? process.cwd(), "src", "assets", "uploads");
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function resolveUploadFileOnDisk(
  uploadsDir: string,
  relativeUploadPath: string,
): string | null {
  const candidate = path.resolve(uploadsDir, relativeUploadPath);
  const resolvedRoot = path.resolve(uploadsDir);
  if (
    candidate !== resolvedRoot &&
    !candidate.startsWith(`${resolvedRoot}${path.sep}`)
  ) {
    return null;
  }

  const parentDir = path.dirname(candidate);
  let entries: string[];
  try {
    entries = fs.readdirSync(parentDir);
  } catch {
    return null;
  }

  const requestedBase = path.basename(candidate);
  if (entries.includes(requestedBase)) {
    return path.join(parentDir, requestedBase);
  }

  const requestedParsed = path.parse(requestedBase);
  const requestedExtLower = requestedParsed.ext.toLowerCase();
  const matched = entries.find((entry) => {
    const parsed = path.parse(entry);
    return (
      parsed.name === requestedParsed.name &&
      parsed.ext.toLowerCase() === requestedExtLower
    );
  });

  return matched ? path.join(parentDir, matched) : null;
}

function toPosixRelative(fromDir: string, toFile: string): string {
  const rel = path.relative(fromDir, toFile).split(path.sep).join("/");
  if (rel.startsWith(".")) {
    return rel;
  }
  return `./${rel}`;
}

function walkImages(
  node: MdastNode,
  visit: (imageNode: MdastNode) => void,
): void {
  if (node.type === "image") {
    visit(node);
  }
  if (!Array.isArray(node.children)) {
    return;
  }
  for (const child of node.children) {
    walkImages(child, visit);
  }
}

export const remarkRewriteUploads: RemarkPlugin = () => {
  return (tree, file) => {
    const filePath = getFilePath(file);
    if (!filePath) {
      return;
    }

    const uploadsDir = resolveUploadsDir(
      filePath,
      typeof file.cwd === "string" ? file.cwd : undefined,
    );
    const fileDir = path.dirname(filePath);

    walkImages(tree as MdastNode, (node) => {
      const rawUrl = node.url;
      if (typeof rawUrl !== "string" || !rawUrl.startsWith(UPLOADS_PREFIX)) {
        return;
      }

      const decodedRel = safeDecodeURIComponent(
        rawUrl.slice(UPLOADS_PREFIX.length),
      ).replace(/^\/+/, "");

      const resolvedFile = resolveUploadFileOnDisk(uploadsDir, decodedRel);
      if (!resolvedFile) {
        throw new Error(
          `Missing local upload image "${rawUrl}" referenced in ${filePath}. Ensure the file exists under src/assets/uploads/.`,
        );
      }

      node.url = toPosixRelative(fileDir, resolvedFile);
    });
  };
};
