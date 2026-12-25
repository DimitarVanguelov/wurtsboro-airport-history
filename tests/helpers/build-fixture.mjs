import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../..");
const ASTRO_BIN = path.join(REPO_ROOT, "node_modules/astro/bin/astro.mjs");

/**
 * Generates a small valid raster image buffer using sharp so tests
 * do not need checked-in binary fixtures.
 *
 * @param {"png" | "jpeg"} format
 * @param {{ r: number; g: number; b: number }} [color]
 * @returns {Promise<Buffer>}
 */
export async function createTinyImageBuffer(
  format,
  color = { r: 64, g: 112, b: 168 },
) {
  const image = sharp({
    create: {
      width: 64,
      height: 48,
      channels: 3,
      background: color,
    },
  });
  return format === "png"
    ? image.png().toBuffer()
    : image.jpeg({ quality: 80 }).toBuffer();
}

/**
 * Runs `astro build` in a child Node process.
 *
 * @param {{ cwd: string; outDir?: string }} options
 * @returns {Promise<{ exitCode: number; stdout: string; stderr: string }>}
 */
export function runAstroBuild({ cwd, outDir }) {
  const args = [ASTRO_BIN, "build"];
  if (outDir) {
    args.push("--outDir", outDir);
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd,
      env: {
        ...process.env,
        ASTRO_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({
        exitCode: code ?? 1,
        stdout,
        stderr,
      });
    });
  });
}

async function copyFileIfExists(src, dest) {
  try {
    await fs.copyFile(src, dest);
  } catch (err) {
    if (err?.code !== "ENOENT") {
      throw err;
    }
  }
}

async function listFilesRecursive(dir, baseDir = dir) {
  const results = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err?.code === "ENOENT") {
      return results;
    }
    throw err;
  }
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await listFilesRecursive(fullPath, baseDir)));
    } else {
      results.push(path.relative(baseDir, fullPath).replaceAll(path.sep, "/"));
    }
  }
  return results.sort();
}

function createDistHelpers(distDir) {
  return {
    async readHtml(relPath) {
      return fs.readFile(path.join(distDir, relPath), "utf8");
    },
    async existsInDist(relPath) {
      try {
        await fs.access(path.join(distDir, relPath));
        return true;
      } catch {
        return false;
      }
    },
    async listDistFiles() {
      return listFilesRecursive(distDir);
    },
  };
}

/**
 * Copies the repo's code (excluding `src/content` and `src/assets/uploads`)
 * into an isolated `/tmp` workspace, writes fixture content/uploads, and
 * runs a real `astro build`.
 *
 * @param {import("node:test").TestContext} t
 * @param {{ contentFiles?: Record<string, string>; uploads?: Record<string, Buffer> }} fixture
 */
export async function buildFixture(t, { contentFiles = {}, uploads = {} }) {
  const rawTmpDir = await fs.mkdtemp(path.join("/tmp", "wurtsboro-test-"));
  const tmpDir = await fs.realpath(rawTmpDir);
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));

  await fs.symlink(
    path.join(REPO_ROOT, "node_modules"),
    path.join(tmpDir, "node_modules"),
  );

  for (const file of ["package.json", "tsconfig.json", "astro.config.ts"]) {
    await copyFileIfExists(path.join(REPO_ROOT, file), path.join(tmpDir, file));
  }

  const srcDir = path.join(REPO_ROOT, "src");
  const excludedDirs = new Set([
    path.join(srcDir, "content"),
    path.join(srcDir, "assets", "uploads"),
  ]);

  try {
    await fs.cp(srcDir, path.join(tmpDir, "src"), {
      recursive: true,
      filter(srcPath) {
        return !excludedDirs.has(srcPath);
      },
    });
  } catch (err) {
    if (err?.code !== "ENOENT") {
      throw err;
    }
  }

  for (const [relPath, contents] of Object.entries(contentFiles)) {
    const dest = path.join(tmpDir, "src/content", relPath);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, contents, "utf8");
  }

  for (const [relPath, buffer] of Object.entries(uploads)) {
    const dest = path.join(tmpDir, "src/assets/uploads", relPath);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, buffer);
  }

  const distDir = path.join(tmpDir, "dist");
  const result = await runAstroBuild({ cwd: tmpDir });
  return {
    ...result,
    tmpDir,
    distDir,
    ...createDistHelpers(distDir),
  };
}

/**
 * Builds the real repository sample content into a temp `--outDir` so
 * workspace `dist/` is untouched.
 *
 * @param {import("node:test").TestContext} t
 */
export async function buildRepoSample(t) {
  const rawTmpDir = await fs.mkdtemp(path.join("/tmp", "wurtsboro-sample-"));
  const tmpDir = await fs.realpath(rawTmpDir);
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));

  const distDir = path.join(tmpDir, "dist");
  const result = await runAstroBuild({ cwd: REPO_ROOT, outDir: distDir });
  return {
    ...result,
    tmpDir,
    distDir,
    ...createDistHelpers(distDir),
  };
}
