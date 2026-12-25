import type { CollectionEntry } from "astro:content";

export type SectionEntry = CollectionEntry<"sections">;

export interface SectionLink {
  slug: string;
  href: string;
  title: string;
}

export interface BreadcrumbItem {
  label: string;
  href: string;
}

interface BaseSectionNode {
  slug: string;
  href: string;
  title: string;
  breadcrumbs: BreadcrumbItem[];
  children: SectionLink[];
}

export interface ExplicitSectionNode extends BaseSectionNode {
  isSynthesized: false;
  entry: SectionEntry;
}

export interface SynthesizedSectionNode extends BaseSectionNode {
  isSynthesized: true;
  entry: null;
}

export type SectionNode = ExplicitSectionNode | SynthesizedSectionNode;

export interface SectionTree {
  nodes: SectionNode[];
  topLevel: SectionLink[];
}

function normalizeSlug(id: string): string {
  return id.replace(/^\/+|\/+$/g, "");
}

function toHref(slug: string): string {
  return slug ? `/${slug}/` : "/";
}

function getAncestorSlugs(slug: string): string[] {
  const parts = slug.split("/").filter(Boolean);
  const ancestors: string[] = [];
  for (let i = 1; i < parts.length; i += 1) {
    ancestors.push(parts.slice(0, i).join("/"));
  }
  return ancestors;
}

function getParentSlug(slug: string): string | null {
  const lastSlash = slug.lastIndexOf("/");
  if (lastSlash === -1) {
    return null;
  }
  return slug.slice(0, lastSlash);
}

function formatSlugTitle(segment: string): string {
  return segment
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function compareLinks(a: SectionLink, b: SectionLink): number {
  return a.title.localeCompare(b.title, "en", {
    numeric: true,
    sensitivity: "base",
  });
}

export function buildSectionTree(
  entries: readonly SectionEntry[],
  options: { includeDrafts?: boolean } = {},
): SectionTree {
  const includeDrafts = options.includeDrafts ?? false;
  const normalizedEntries = entries
    .map((entry) => ({
      slug: normalizeSlug(entry.id),
      entry,
    }))
    .filter((item) => item.slug.length > 0);

  const draftedSlugs = new Set<string>();
  if (!includeDrafts) {
    for (const item of normalizedEntries) {
      if (item.entry.data.draft) {
        draftedSlugs.add(item.slug);
      }
    }
  }

  const visibleEntries = normalizedEntries.filter((item) => {
    if (includeDrafts) {
      return true;
    }
    if (draftedSlugs.has(item.slug)) {
      return false;
    }
    return !getAncestorSlugs(item.slug).some((ancestor) =>
      draftedSlugs.has(ancestor),
    );
  });

  const nodeMap = new Map<string, SectionNode>();

  for (const item of visibleEntries) {
    nodeMap.set(item.slug, {
      slug: item.slug,
      href: toHref(item.slug),
      title: item.entry.data.title,
      isSynthesized: false,
      entry: item.entry,
      breadcrumbs: [],
      children: [],
    });
  }

  // Synthesize missing intermediate folders that have at least one visible descendant.
  for (const item of visibleEntries) {
    for (const ancestorSlug of getAncestorSlugs(item.slug)) {
      if (nodeMap.has(ancestorSlug)) {
        continue;
      }
      const segment = ancestorSlug.split("/").at(-1) ?? ancestorSlug;
      nodeMap.set(ancestorSlug, {
        slug: ancestorSlug,
        href: toHref(ancestorSlug),
        title: formatSlugTitle(segment),
        isSynthesized: true,
        entry: null,
        breadcrumbs: [],
        children: [],
      });
    }
  }

  const topLevel: SectionLink[] = [];
  for (const node of nodeMap.values()) {
    const link: SectionLink = {
      slug: node.slug,
      href: node.href,
      title: node.title,
    };
    const parentSlug = getParentSlug(node.slug);
    if (parentSlug === null) {
      topLevel.push(link);
    } else {
      const parent = nodeMap.get(parentSlug);
      if (parent) {
        parent.children.push(link);
      }
    }
  }

  topLevel.sort(compareLinks);
  for (const node of nodeMap.values()) {
    node.children.sort(compareLinks);
    const crumbs: BreadcrumbItem[] = [{ label: "Home", href: "/" }];
    for (const ancestorSlug of getAncestorSlugs(node.slug)) {
      const ancestor = nodeMap.get(ancestorSlug);
      if (ancestor) {
        crumbs.push({ label: ancestor.title, href: ancestor.href });
      }
    }
    crumbs.push({ label: node.title, href: node.href });
    node.breadcrumbs = crumbs;
  }

  const nodes = [...nodeMap.values()].sort((a, b) =>
    a.slug.localeCompare(b.slug, "en", { numeric: true, sensitivity: "base" }),
  );

  return { nodes, topLevel };
}
