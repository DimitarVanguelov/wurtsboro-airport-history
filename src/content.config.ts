import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const history = defineCollection({
  loader: glob({ pattern: "history.md", base: "./src/content" }),
  schema: z.object({
    title: z.string().trim().min(1),
  }),
});

const sections = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/sections" }),
  schema: z.object({
    title: z.string().trim().min(1),
    draft: z.boolean().default(false),
    photos: z
      .array(
        z.object({
          image: z.string().trim().min(1),
          caption: z
            .string()
            .nullish()
            .transform((value) => value ?? ""),
        }),
      )
      .nullish()
      .transform((value) => value ?? []),
  }),
});

const pages = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/pages" }),
  schema: z.object({
    title: z.string().trim().min(1),
  }),
});

export const collections = { history, pages, sections };
