import { expect, test } from "@playwright/test";

const REPRESENTATIVE_PAGES = [
  { name: "homepage", path: "/" },
  {
    name: "inner section",
    path: "/gliders/1937-schweizer-sgu-1-7-the-cruller/",
  },
  { name: "standalone info page", path: "/about/" },
];

test.describe("Homepage sticky headers", () => {
  test("sticky era heading sits flush beneath top navigation bar across scroll and resize", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);

    // Scroll into the first timeline era so its heading sticks under .site-header
    const measureStickyGap = async () =>
      page.evaluate(() => {
        const header = document.querySelector(".site-header");
        const eras = Array.from(document.querySelectorAll(".timeline-era"));
        if (!header || eras.length === 0) return null;

        const headerRect = header.getBoundingClientRect();
        // Scroll halfway into the first era that is taller than 250px
        const targetEra =
          eras.find((el) => el.getBoundingClientRect().height > 250) ?? eras[0];
        if (!targetEra) return null;

        const eraRect = targetEra.getBoundingClientRect();
        const heading = targetEra.querySelector("h2");
        if (!heading) return null;

        const desiredScrollY =
          window.scrollY + eraRect.top - headerRect.height + 120;
        window.scrollTo({ top: desiredScrollY, behavior: "instant" });

        const updatedHeaderRect = header.getBoundingClientRect();
        const headingRect = heading.getBoundingClientRect();

        return {
          headerBottom: updatedHeaderRect.bottom,
          headingTop: headingRect.top,
          headingBottom: headingRect.bottom,
          gap: headingRect.top - updatedHeaderRect.bottom,
          position: getComputedStyle(heading).position,
        };
      });

    const initial = await measureStickyGap();
    expect(initial).not.toBeNull();
    expect(initial?.position).toBe("sticky");
    // Flush means no visible gap (<= 0.5px) and no excessive tuck (>= -4px)
    expect(initial?.gap).toBeLessThanOrEqual(0.5);
    expect(initial?.gap).toBeGreaterThanOrEqual(-4);

    // Verify dynamic adaptation when viewport width changes (e.g. orientation change)
    const originalViewport = page.viewportSize();
    if (originalViewport) {
      const altWidth = originalViewport.width >= 900 ? 390 : 1024;
      await page.setViewportSize({
        width: altWidth,
        height: originalViewport.height,
      });
      // Give ResizeObserver + layout one frame to settle
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      const afterResize = await measureStickyGap();
      expect(afterResize).not.toBeNull();
      expect(afterResize?.gap).toBeLessThanOrEqual(0.5);
      expect(afterResize?.gap).toBeGreaterThanOrEqual(-4);
    }
  });

  test("timeline era and year anchor links land target headings cleanly below sticky chrome", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);

    const waitForScrollSettle = async () => {
      let lastY = await page.evaluate(() => window.scrollY);
      await expect
        .poll(
          async () => {
            await page.waitForTimeout(100);
            const currentY = await page.evaluate(() => window.scrollY);
            const settled = currentY === lastY;
            lastY = currentY;
            return settled;
          },
          { timeout: 5_000 },
        )
        .toBe(true);
    };

    // Era anchor link from timeline rail
    const eraLink = page.locator(".rail-era-link").nth(1);
    const eraHref = await eraLink.getAttribute("href");
    expect(eraHref).toBeTruthy();
    const eraId = (eraHref ?? "").replace(/^#/, "");

    await eraLink.click();
    await waitForScrollSettle();

    const eraCheck = await page.evaluate((id) => {
      const header = document.querySelector(".site-header");
      const target = document.getElementById(id);
      if (!header || !target) return null;
      return {
        clearance:
          target.getBoundingClientRect().top -
          header.getBoundingClientRect().bottom,
      };
    }, eraId);

    expect(eraCheck).not.toBeNull();
    expect(eraCheck?.clearance).toBeGreaterThanOrEqual(-2);

    // Year anchor link (visible on desktop >= 960px) must clear both header and sticky era h2
    const viewportWidth = page.viewportSize()?.width ?? 0;
    if (viewportWidth >= 960) {
      const yearLink = page
        .locator(".timeline-era")
        .first()
        .locator("h3")
        .nth(1);
      const yearId = await yearLink.getAttribute("id");
      if (yearId) {
        const railYear = page.locator(`.rail-years a[href="#${yearId}"]`);
        if ((await railYear.count()) > 0) {
          await railYear.click();
          await waitForScrollSettle();

          const yearCheck = await page.evaluate((id) => {
            const header = document.querySelector(".site-header");
            const target = document.getElementById(id);
            const eraHeading = target
              ?.closest(".timeline-era")
              ?.querySelector("h2");
            if (!header || !target || !eraHeading) return null;
            const stickyBottom = Math.max(
              header.getBoundingClientRect().bottom,
              eraHeading.getBoundingClientRect().bottom,
            );
            return {
              clearance: target.getBoundingClientRect().top - stickyBottom,
            };
          }, yearId);

          expect(yearCheck).not.toBeNull();
          expect(yearCheck?.clearance).toBeGreaterThanOrEqual(-2);
        }
      }
    }
  });
});

test.describe("Homepage hero collage", () => {
  test("renders balanced 2x2 grid below 960px and bounded cluster at 960px+", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(
          document.querySelectorAll<HTMLImageElement>(".hero-collage img"),
        ).map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((resolve) => {
                img.addEventListener("load", resolve, { once: true });
                img.addEventListener("error", resolve, { once: true });
              }),
        ),
      );
    });

    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    const width = viewport?.width ?? 0;

    const geometry = await page.evaluate(() => {
      const collage = document.querySelector(".hero-collage");
      const hero = document.querySelector(".hero");
      const cards = Array.from(document.querySelectorAll(".collage-card"));
      if (!collage || !hero) return null;

      const collageRect = collage.getBoundingClientRect();
      const heroRect = hero.getBoundingClientRect();

      return {
        heroTop: heroRect.top,
        heroBottom: heroRect.bottom,
        heroRight: heroRect.right,
        heroLeft: heroRect.left,
        collageRect: {
          left: collageRect.left,
          right: collageRect.right,
          width: collageRect.width,
          height: collageRect.height,
        },
        cards: cards.map((card) => {
          const rect = card.getBoundingClientRect();
          const img = card.querySelector("img");
          const picture = card.querySelector("picture");
          const caption = card.querySelector("figcaption");
          const imgRect = img?.getBoundingClientRect();
          const captionRect = caption?.getBoundingClientRect();
          return {
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
            right: rect.right,
            width: rect.width,
            height: rect.height,
            imgRatio:
              imgRect && imgRect.height > 0
                ? imgRect.width / imgRect.height
                : 0,
            imgDecoded: !!img && img.complete && img.naturalWidth > 0,
            imgFilter: img ? getComputedStyle(img).filter : "none",
            pictureFilter: picture ? getComputedStyle(picture).filter : "none",
            captionVisible:
              !!captionRect && captionRect.height > 0 && captionRect.width > 0,
          };
        }),
      };
    });

    expect(geometry).not.toBeNull();
    expect(geometry?.cards.length).toBe(4);

    for (const card of geometry?.cards ?? []) {
      expect(card.width).toBeGreaterThan(0);
      expect(card.height).toBeGreaterThan(0);
      expect(card.imgDecoded).toBe(true);
      expect(card.captionVisible).toBe(true);
      // Filter should apply once on img, not duplicated on picture wrapper
      expect(card.pictureFilter).toBe("none");
      expect(card.imgFilter).not.toBe("none");
    }

    const cards = geometry?.cards ?? [];
    if (width < 960) {
      // Balanced 2x2 grid: row 1 (cards 0, 1) aligned, row 2 (cards 2, 3) aligned
      expect(
        Math.abs((cards[0]?.top ?? 0) - (cards[1]?.top ?? 0)),
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs((cards[0]?.bottom ?? 0) - (cards[1]?.bottom ?? 0)),
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs((cards[2]?.top ?? 0) - (cards[3]?.top ?? 0)),
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs((cards[2]?.bottom ?? 0) - (cards[3]?.bottom ?? 0)),
      ).toBeLessThanOrEqual(2);
      // Row 2 is below Row 1 (no overlap, no orphan third row)
      expect(cards[2]?.top ?? 0).toBeGreaterThan(cards[0]?.bottom ?? 0);
      // Two columns with roughly equal card widths
      expect(
        Math.abs((cards[0]?.width ?? 0) - (cards[1]?.width ?? 0)),
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs((cards[2]?.width ?? 0) - (cards[3]?.width ?? 0)),
      ).toBeLessThanOrEqual(2);
      // Uniform ~4:3 image aspect ratios across all four cards
      for (const card of cards) {
        expect(card.imgRatio).toBeGreaterThan(1.2);
        expect(card.imgRatio).toBeLessThan(1.5);
      }
    } else {
      // Desktop clustered collage: bounded within the hero container, no clipping
      for (const card of cards) {
        expect(card.left).toBeGreaterThanOrEqual((geometry?.heroLeft ?? 0) - 2);
        expect(card.right).toBeLessThanOrEqual((geometry?.heroRight ?? 0) + 2);
        expect(card.top).toBeGreaterThanOrEqual((geometry?.heroTop ?? 0) - 2);
        expect(card.bottom).toBeLessThanOrEqual(
          (geometry?.heroBottom ?? 0) + 2,
        );
        expect(card.imgRatio).toBeGreaterThan(1.1);
      }
    }
  });
});

test.describe("Fonts and page health", () => {
  for (const route of REPRESENTATIVE_PAGES) {
    test(`${route.name} (${route.path}) loads self-hosted fonts cleanly with no overflow or broken images`, async ({
      page,
    }) => {
      const externalFontRequests: string[] = [];
      page.on("request", (req) => {
        const url = req.url();
        if (
          url.includes("fonts.googleapis.com") ||
          url.includes("fonts.gstatic.com")
        ) {
          externalFontRequests.push(url);
        }
      });

      const response = await page.goto(route.path, { waitUntil: "load" });
      expect(response?.status()).toBe(200);

      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      expect(externalFontRequests).toEqual([]);

      const health = await page.evaluate(async () => {
        const loadedFamilies = new Set(
          Array.from(document.fonts)
            .filter((f) => f.status === "loaded")
            .map((f) => f.family.replace(/['"]/g, "")),
        );

        const header = document.querySelector(".site-header");
        const headerRect = header?.getBoundingClientRect();

        const visibleImages = Array.from(
          document.querySelectorAll<HTMLImageElement>("img"),
        ).filter((img) => {
          const rect = img.getBoundingClientRect();
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.top < window.innerHeight &&
            rect.bottom > 0
          );
        });

        await Promise.all(
          visibleImages.map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise((resolve) => {
                  img.addEventListener("load", resolve, { once: true });
                  img.addEventListener("error", resolve, { once: true });
                }),
          ),
        );

        return {
          loadedFamilies: Array.from(loadedFamilies),
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          headerOk:
            !!headerRect && headerRect.height > 0 && headerRect.width > 0,
          brokenVisibleImages: visibleImages
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => img.getAttribute("src") ?? ""),
        };
      });

      expect(health.loadedFamilies).toContain("Oswald");
      expect(health.loadedFamilies).toContain("Source Serif 4");
      expect(health.scrollWidth).toBeLessThanOrEqual(health.clientWidth);
      expect(health.headerOk).toBe(true);
      expect(health.brokenVisibleImages).toEqual([]);
    });
  }
});
