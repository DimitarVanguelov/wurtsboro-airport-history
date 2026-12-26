import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium, devices, webkit } from "@playwright/test";

const PORT = 4322;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function parseOutDir() {
  const idx = process.argv.indexOf("--dir");
  if (idx !== -1 && process.argv[idx + 1]) {
    return path.resolve(process.argv[idx + 1]);
  }
  return path.resolve(process.env.SCREENSHOT_DIR ?? ".tmp/screenshots");
}

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

const profiles = [
  {
    name: "mobile-iphone-se-webkit",
    engine: "webkit",
    contextOptions: { ...devices["iPhone SE"] },
    collageShot: true,
    fullPage: false,
  },
  {
    name: "mobile-iphone-15-webkit",
    engine: "webkit",
    contextOptions: { ...devices["iPhone 15"] },
    collageShot: true,
    fullPage: false,
  },
  {
    name: "mobile-pixel-7-chromium",
    engine: "chromium",
    contextOptions: { ...devices["Pixel 7"] },
    collageShot: true,
    fullPage: false,
  },
  {
    name: "tablet-ipad-portrait-webkit",
    engine: "webkit",
    contextOptions: { ...devices["iPad (gen 7)"] },
    collageShot: true,
    fullPage: false,
  },
  {
    name: "tablet-ipad-landscape-chromium",
    engine: "chromium",
    contextOptions: { ...devices["iPad (gen 7) landscape"] },
    collageShot: false,
    fullPage: false,
  },
  {
    name: "desktop-1440-chromium",
    engine: "chromium",
    contextOptions: { viewport: { width: 1440, height: 900 } },
    collageShot: false,
    fullPage: true,
  },
  {
    name: "desktop-1440-webkit",
    engine: "webkit",
    contextOptions: { viewport: { width: 1440, height: 900 } },
    collageShot: false,
    fullPage: false,
  },
];

async function main() {
  const outDir = parseOutDir();
  await mkdir(outDir, { recursive: true });

  const astroBin = path.resolve("node_modules/.bin/astro");
  const server = spawn(
    astroBin,
    ["preview", "--port", String(PORT), "--host", "127.0.0.1", "--ignore-lock"],
    { stdio: "pipe" },
  );

  let browsers = {};
  try {
    await waitForServer(BASE_URL);

    browsers = {
      chromium: await chromium.launch(),
      webkit: await webkit.launch(),
    };

    for (const profile of profiles) {
      const browser = browsers[profile.engine];
      const context = await browser.newContext(profile.contextOptions);
      const page = await context.newPage();

      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          Array.from(document.querySelectorAll(".hero-collage img")).map(
            (img) =>
              img.complete
                ? Promise.resolve()
                : new Promise((resolve) => {
                    img.addEventListener("load", resolve, { once: true });
                    img.addEventListener("error", resolve, { once: true });
                  }),
          ),
        );
      });
      await page.waitForTimeout(150);

      // Hero viewport screenshot
      await page.screenshot({
        path: path.join(outDir, `${profile.name}-hero.png`),
        fullPage: false,
      });

      if (profile.collageShot) {
        await page.evaluate(() => {
          const collage = document.querySelector(".hero-collage");
          const header = document.querySelector(".site-header");
          if (collage) {
            const rect = collage.getBoundingClientRect();
            const headerHeight = header?.getBoundingClientRect().height ?? 0;
            window.scrollTo({
              top: Math.max(0, window.scrollY + rect.top - headerHeight - 16),
              behavior: "instant",
            });
          }
        });
        await page.waitForTimeout(150);
        await page.screenshot({
          path: path.join(outDir, `${profile.name}-collage.png`),
          fullPage: false,
        });
      }

      // Scrolled into first timeline era so its h2 is stuck beneath .site-header
      await page.evaluate(() => {
        const era = document.querySelector(".timeline-era");
        const header = document.querySelector(".site-header");
        if (era) {
          const rect = era.getBoundingClientRect();
          const headerHeight = header?.getBoundingClientRect().height ?? 0;
          const targetY = window.scrollY + rect.top - headerHeight + 120;
          window.scrollTo({ top: targetY, behavior: "instant" });
        }
      });
      await page.waitForTimeout(150);
      await page.screenshot({
        path: path.join(outDir, `${profile.name}-timeline.png`),
        fullPage: false,
      });

      if (profile.fullPage) {
        await page.evaluate(() => {
          window.scrollTo({ top: 0, behavior: "instant" });
        });
        await page.waitForTimeout(100);
        await page.screenshot({
          path: path.join(outDir, `${profile.name}-full.png`),
          fullPage: true,
        });
      }

      await context.close();
      console.log(`Captured screenshots for ${profile.name}`);
    }

    console.log(`Saved screenshots to ${outDir}`);
  } finally {
    for (const browser of Object.values(browsers)) {
      await browser?.close();
    }
    if (server.exitCode === null) {
      await new Promise((resolve) => {
        server.once("exit", resolve);
        server.kill("SIGTERM");
        setTimeout(resolve, 2_000).unref();
      });
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
