import path from "node:path";
import type { RehypePlugin } from "@astrojs/markdown-remark";

const HISTORY_SUFFIX = `${path.sep}src${path.sep}content${path.sep}history.md`;

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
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

function isHistoryFile(filePath: string): boolean {
  return path.normalize(filePath).endsWith(HISTORY_SUFFIX);
}

/**
 * Groups each top-level `<h2>` in `src/content/history.md` and its following
 * siblings (up to the next `<h2>`) inside `<section class="timeline-era">` so
 * CSS `position: sticky` era headings push each other off screen naturally.
 */
export const rehypeWrapTimelineEras: RehypePlugin = () => {
  return (tree, file) => {
    if (!isHistoryFile(getFilePath(file))) {
      return;
    }

    const root = tree as HastNode;
    if (!Array.isArray(root.children)) {
      return;
    }

    const nextChildren: HastNode[] = [];
    let currentEra: HastNode | null = null;

    for (const child of root.children) {
      if (child.type === "element" && child.tagName === "h2") {
        currentEra = {
          type: "element",
          tagName: "section",
          properties: { className: ["timeline-era"] },
          children: [child],
        };
        nextChildren.push(currentEra);
      } else if (currentEra) {
        currentEra.children?.push(child);
      } else {
        nextChildren.push(child);
      }
    }

    root.children = nextChildren;
  };
};
