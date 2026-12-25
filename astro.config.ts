import { unified } from "@astrojs/markdown-remark";
import { defineConfig } from "astro/config";
import { remarkRewriteUploads } from "./src/lib/remark-uploads.ts";

export default defineConfig({
  output: "static",
  markdown: {
    processor: unified({
      remarkPlugins: [remarkRewriteUploads],
    }),
  },
});
