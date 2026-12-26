import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFixture,
  buildRepoSample,
  createTinyImageBuffer,
} from "./helpers/build-fixture.mjs";

function extractAstroImagePaths(html) {
  const paths = new Set();
  for (const match of html.matchAll(/\/_astro\/[^\s"',]+/g)) {
    paths.add(decodeURIComponent(match[0].slice(1)));
  }
  return [...paths];
}

test("main history page renders prose, optimized inline images, captions, and remote image URL", async (t) => {
  const airfieldJpg = await createTinyImageBuffer("jpeg", {
    r: 120,
    g: 140,
    b: 160,
  });

  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Wurtsboro Airport History"
---

Wurtsboro Airport opened along Route 209 in the late 1920s.

![Early airfield](/uploads/Wurtsboro%20Field%20(1935).JPG)
*Early view of the airfield.*

![Second view](</uploads/Wurtsboro Field (1935).JPG>)

![Remote photo](https://example.com/archival.jpg)
`,
    },
    uploads: {
      "Wurtsboro Field (1935).JPG": airfieldJpg,
    },
  });

  assert.equal(
    build.exitCode,
    0,
    `Expected build to succeed.\nstdout:\n${build.stdout}\nstderr:\n${build.stderr}`,
  );

  const html = await build.readHtml("index.html");
  assert.match(html, /Wurtsboro Airport History/);
  assert.match(html, /Wurtsboro Airport opened along Route 209/);
  assert.match(html, /<em>Early view of the airfield\.<\/em>/);
  assert.match(html, /src="https:\/\/example\.com\/archival\.jpg"/);

  const astroImages = extractAstroImagePaths(html).filter((p) =>
    /\.(webp|avif)$/i.test(p),
  );
  assert.ok(
    astroImages.length > 0,
    `Expected at least one optimized webp/avif image reference in index.html:\n${html}`,
  );
  for (const imgPath of astroImages) {
    assert.equal(
      await build.existsInDist(imgPath),
      true,
      `Expected emitted asset to exist in dist/: ${imgPath}`,
    );
  }
});

test("nested sections render hierarchical routes, breadcrumbs, child links, ordered captioned galleries, and depth-2 inline images", async (t) => {
  const hangarJpg = await createTinyImageBuffer("jpeg", {
    r: 150,
    g: 100,
    b: 70,
  });
  const gliderSpacesJpg = await createTinyImageBuffer("jpeg", {
    r: 90,
    g: 130,
    b: 180,
  });
  const gliderPng = await createTinyImageBuffer("png", {
    r: 80,
    g: 160,
    b: 110,
  });

  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Wurtsboro Airport History"
---

Main narrative.
`,
      "sections/aircraft/index.md": `---
title: "Aircraft"
draft: false
photos:
  - image: "/uploads/hangar-line.jpg"
    caption: "Hangar line"
---

Aircraft based at Wurtsboro.
`,
      "sections/aircraft/gliders/index.md": `---
title: "Gliders"
draft: false
photos:
  - image: "/uploads/Wurtsboro Field (1935).JPG"
    caption: "First caption: ridge launch"
  - image: "/uploads/schweizer-glider.png"
    caption: "Second caption: Schweizer trainer"
  - image: "https://example.com/remote-glider.jpg"
    caption: "Third caption: remote archival photo"
---

Soaring history at Wurtsboro.

![Inline glider](/uploads/schweizer-glider.png)
`,
      "sections/aircraft/gliders/schweizer-2-33/index.md": `---
title: "Schweizer 2-33"
draft: false
photos:
  - image: "/uploads/schweizer-glider.png"
    caption: "Classic two-seat trainer"
---

The workhorse trainer of the club.
`,
      "sections/people/index.md": `---
title: "People"
draft: false
---

Pilots, mechanics, and volunteers.
`,
    },
    uploads: {
      "hangar-line.jpg": hangarJpg,
      "Wurtsboro Field (1935).JPG": gliderSpacesJpg,
      "schweizer-glider.png": gliderPng,
    },
  });

  assert.equal(
    build.exitCode,
    0,
    `Expected build to succeed.\nstdout:\n${build.stdout}\nstderr:\n${build.stderr}`,
  );

  // Home page links to published top-level sections, not grandchildren.
  const homeHtml = await build.readHtml("index.html");
  assert.match(homeHtml, /href="\/aircraft\/"/);
  assert.match(homeHtml, /href="\/people\/"/);
  assert.doesNotMatch(homeHtml, /href="\/aircraft\/gliders\//);

  // Hierarchical routes exist.
  const aircraftHtml = await build.readHtml("aircraft/index.html");
  const glidersHtml = await build.readHtml("aircraft/gliders/index.html");
  const schweizerHtml = await build.readHtml(
    "aircraft/gliders/schweizer-2-33/index.html",
  );
  const peopleHtml = await build.readHtml("people/index.html");

  // Child links on parent pages.
  assert.match(aircraftHtml, /href="\/aircraft\/gliders\/"/);
  assert.match(glidersHtml, /href="\/aircraft\/gliders\/schweizer-2-33\/"/);
  assert.match(peopleHtml, /Pilots, mechanics, and volunteers\./);

  // Breadcrumbs on level-2 subsection.
  assert.match(schweizerHtml, /aria-label="Breadcrumb"/);
  assert.match(schweizerHtml, /href="\/"[^>]*>Home<\/a>/);
  assert.match(schweizerHtml, /href="\/aircraft\/"[^>]*>Aircraft<\/a>/);
  assert.match(schweizerHtml, /href="\/aircraft\/gliders\/"[^>]*>Gliders<\/a>/);
  assert.match(schweizerHtml, /aria-current="page"[^>]*>Schweizer 2-33</);

  // Ordered captions on gliders gallery.
  const cap1 = glidersHtml.indexOf(
    "<figcaption>First caption: ridge launch</figcaption>",
  );
  const cap2 = glidersHtml.indexOf(
    "<figcaption>Second caption: Schweizer trainer</figcaption>",
  );
  const cap3 = glidersHtml.indexOf(
    "<figcaption>Third caption: remote archival photo</figcaption>",
  );
  assert.ok(cap1 !== -1 && cap2 !== -1 && cap3 !== -1, "All captions rendered");
  assert.ok(cap1 < cap2 && cap2 < cap3, "Captions appear in declared order");

  // Remote https:// gallery image renders directly.
  assert.match(
    glidersHtml,
    /<img[^>]*src="https:\/\/example\.com\/remote-glider\.jpg"/,
  );

  // Local gallery and depth-2 inline images emit optimized webp/avif assets.
  const glidersAstroImages = extractAstroImagePaths(glidersHtml).filter((p) =>
    /\.(webp|avif)$/i.test(p),
  );
  assert.ok(
    glidersAstroImages.some((p) => p.endsWith(".avif")),
    "Expected AVIF optimized gallery assets",
  );
  assert.ok(
    glidersAstroImages.some((p) => p.endsWith(".webp")),
    "Expected WebP optimized gallery assets",
  );
  for (const imgPath of glidersAstroImages) {
    assert.equal(
      await build.existsInDist(imgPath),
      true,
      `Expected emitted asset in dist/: ${imgPath}`,
    );
  }
});

test("production build omits draft sections and cascades drafts to descendants", async (t) => {
  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Wurtsboro Airport History"
---

Main narrative.
`,
      "sections/draft-parent/index.md": `---
title: "Draft Parent"
draft: true
---

Hidden parent.
`,
      "sections/draft-parent/child/index.md": `---
title: "Published Child Of Draft"
draft: false
---

Should still be hidden.
`,
      "sections/draft-parent/child/grandchild/index.md": `---
title: "Published Grandchild Of Draft"
draft: false
---

Should also be hidden.
`,
      "sections/published-parent/index.md": `---
title: "Published Parent"
draft: false
---

Visible parent.
`,
      "sections/published-parent/draft-child/index.md": `---
title: "Draft Child"
draft: true
---

Hidden child.
`,
      "sections/published-parent/draft-child/published-grandchild/index.md": `---
title: "Published Grandchild Of Draft Child"
draft: false
---

Hidden grandchild.
`,
      "sections/published-parent/live-child/index.md": `---
title: "Live Child"
draft: false
---

Visible child.
`,
    },
  });

  assert.equal(
    build.exitCode,
    0,
    `Expected build to succeed.\nstdout:\n${build.stdout}\nstderr:\n${build.stderr}`,
  );

  // Drafted top-level parent and all descendants omitted.
  assert.equal(await build.existsInDist("draft-parent/index.html"), false);
  assert.equal(
    await build.existsInDist("draft-parent/child/index.html"),
    false,
  );
  assert.equal(
    await build.existsInDist("draft-parent/child/grandchild/index.html"),
    false,
  );

  // Home links only published top-level parent.
  const homeHtml = await build.readHtml("index.html");
  assert.match(homeHtml, /href="\/published-parent\/"/);
  assert.doesNotMatch(homeHtml, /draft-parent/);

  // Published parent keeps live child and hides drafted child + its descendant.
  const parentHtml = await build.readHtml("published-parent/index.html");
  assert.match(parentHtml, /href="\/published-parent\/live-child\/"/);
  assert.doesNotMatch(parentHtml, /draft-child/);
  assert.equal(
    await build.existsInDist("published-parent/draft-child/index.html"),
    false,
  );
  assert.equal(
    await build.existsInDist(
      "published-parent/draft-child/published-grandchild/index.html",
    ),
    false,
  );
  assert.equal(
    await build.existsInDist("published-parent/live-child/index.html"),
    true,
  );
});

test("intermediate folders without index.md synthesize navigable index pages only when published descendants exist", async (t) => {
  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Wurtsboro Airport History"
---

Main narrative.
`,
      "sections/archive/early-years/index.md": `---
title: "Early Years"
draft: false
---

Single missing intermediate level.
`,
      "sections/era/1940s/hangars/index.md": `---
title: "Hangars"
draft: false
---

Two missing intermediate levels.
`,
      "sections/secret/hidden/index.md": `---
title: "Hidden"
draft: true
---

Draft-only branch must not synthesize parent.
`,
    },
  });

  assert.equal(
    build.exitCode,
    0,
    `Expected build to succeed.\nstdout:\n${build.stdout}\nstderr:\n${build.stderr}`,
  );

  const homeHtml = await build.readHtml("index.html");
  assert.match(homeHtml, /href="\/archive\/"/);
  assert.match(homeHtml, /href="\/era\/"/);
  assert.doesNotMatch(homeHtml, /secret/);

  // Single gap.
  const archiveHtml = await build.readHtml("archive/index.html");
  assert.match(archiveHtml, /<h1>Archive<\/h1>/);
  assert.match(archiveHtml, /href="\/archive\/early-years\/"/);

  // Multi-level gap.
  const eraHtml = await build.readHtml("era/index.html");
  assert.match(eraHtml, /<h1>Era<\/h1>/);
  assert.match(eraHtml, /href="\/era\/1940s\/"/);

  const era1940sHtml = await build.readHtml("era/1940s/index.html");
  assert.match(era1940sHtml, /<h1>1940s<\/h1>/);
  assert.match(era1940sHtml, /href="\/era\/1940s\/hangars\/"/);

  // Every breadcrumb link on the leaf resolves to an existing file in dist/.
  const hangarsHtml = await build.readHtml("era/1940s/hangars/index.html");
  const breadcrumbNav = hangarsHtml.match(
    /<nav[^>]*aria-label="Breadcrumb"[^>]*>([\s\S]*?)<\/nav>/,
  );
  assert.ok(breadcrumbNav, "Expected breadcrumb nav on hangars page");
  const hrefs = [...breadcrumbNav[1].matchAll(/href="([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(hrefs, ["/", "/era/", "/era/1940s/"]);
  for (const href of hrefs) {
    const file = href === "/" ? "index.html" : `${href.slice(1)}index.html`;
    assert.equal(
      await build.existsInDist(file),
      true,
      `Expected breadcrumb target to exist: ${file}`,
    );
  }

  // Draft-only intermediate folder is NOT synthesized.
  assert.equal(await build.existsInDist("secret/index.html"), false);
  assert.equal(await build.existsInDist("secret/hidden/index.html"), false);
});

test("invalid frontmatter missing required title fails build", async (t) => {
  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Wurtsboro Airport History"
---

Main narrative.
`,
      "sections/broken/index.md": `---
draft: false
---

Missing title.
`,
    },
  });

  assert.notEqual(build.exitCode, 0, "Expected non-zero exit code");
});

test("invalid frontmatter with non-boolean draft fails build", async (t) => {
  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Wurtsboro Airport History"
---

Main narrative.
`,
      "sections/broken/index.md": `---
title: "Broken"
draft: "yes"
---

Non-boolean draft.
`,
    },
  });

  assert.notEqual(build.exitCode, 0, "Expected non-zero exit code");
});

test("missing local gallery image fails build with clear error", async (t) => {
  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Wurtsboro Airport History"
---

Main narrative.
`,
      "sections/aircraft/index.md": `---
title: "Aircraft"
draft: false
photos:
  - image: "/uploads/does-not-exist.jpg"
    caption: "Missing"
---

Gallery with missing image.
`,
    },
  });

  assert.notEqual(build.exitCode, 0, "Expected non-zero exit code");
  assert.match(
    `${build.stdout}\n${build.stderr}`,
    /does-not-exist\.jpg/,
    "Expected error output to mention missing gallery filename",
  );
});

test("missing local inline Markdown image fails build with clear error", async (t) => {
  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Wurtsboro Airport History"
---

![Missing](/uploads/missing-inline.jpg)
`,
    },
  });

  assert.notEqual(build.exitCode, 0, "Expected non-zero exit code");
  assert.match(
    `${build.stdout}\n${build.stderr}`,
    /missing-inline\.jpg/,
    "Expected error output to mention missing inline filename",
  );
});

test("repository draft site builds cleanly with imported timeline, year rail, hero collage, section tree, breadcrumbs, and optimized images", async (t) => {
  const build = await buildRepoSample(t);
  assert.equal(
    build.exitCode,
    0,
    `Expected repository build to succeed.\nstdout:\n${build.stdout}\nstderr:\n${build.stderr}`,
  );

  // All 14 top-level sections and representative level-2 subsections exist.
  const topLevelSlugs = [
    "places",
    "gliders",
    "airplanes",
    "people",
    "winch-and-auto-tow",
    "history",
    "publications",
    "infrastructure",
    "events-and-meets",
    "aerial-views-and-maps",
    "graphics-and-documents",
    "contemporary",
    "dh-canal-and-mine",
    "accidents",
  ];
  const expectedPages = [
    "index.html",
    "404.html",
    "links/index.html",
    "credits/index.html",
    "about/index.html",
    ...topLevelSlugs.map((slug) => `${slug}/index.html`),
    "places/wurtsboro/index.html",
    "places/ellenville/index.html",
    "gliders/1937-schweizer-sgu-1-7-the-cruller/index.html",
    "gliders/schweizer-sgs-1-23/index.html",
    "airplanes/l-19-bird-dog/index.html",
    "airplanes/stearman/index.html",
    "winch-and-auto-tow/winch-tow/index.html",
    "history/john-wolbarst-collection/index.html",
    "aerial-views-and-maps/aerial-pictures/index.html",
    "aerial-views-and-maps/maps-and-sectionals/index.html",
  ];
  for (const page of expectedPages) {
    assert.equal(
      await build.existsInDist(page),
      true,
      `Expected page to exist in dist/: ${page}`,
    );
  }

  // Omitted/skipped folders must not generate routes.
  for (const skipped of [
    "filmscanner/index.html",
    "aircraft/index.html",
    "gliders/leading-pictures/index.html",
    "gliders/1935-cadet-utility/index.html",
    "gliders/1935-kestrel/index.html",
    "airplanes/de-havilland-dh-82a-tiger-moth/index.html",
    "airplanes/aeronca/index.html",
    "winch-and-auto-tow/bungee-cords/index.html",
    "winch-and-auto-tow/airplane-tow/index.html",
    "people/unknown-person/index.html",
  ]) {
    assert.equal(
      await build.existsInDist(skipped),
      false,
      `Expected skipped folder not to emit route: ${skipped}`,
    );
  }

  const homeHtml = await build.readHtml("index.html");
  assert.match(homeHtml, /Wurtsboro Airport/);
  assert.match(homeHtml, /Place and the People/);
  assert.doesNotMatch(homeHtml, /willsboro/i);

  // Concept 3 hero collage rendered.
  assert.match(homeHtml, /class="hero-collage"/);
  assert.match(homeHtml, /collage-anchor/);

  // Compact top navbar with glider mark, and minimal footer with glider mark (no preservation/contact band).
  assert.match(homeHtml, /aria-label="Primary navigation"/);
  const primaryNavMatch = homeHtml.match(
    /<nav[^>]*aria-label="Primary navigation"[^>]*>([\s\S]*?)<\/nav>/,
  );
  assert.ok(primaryNavMatch, "Expected primary navigation on homepage");
  const primaryNavLabels = [
    ...primaryNavMatch[1].matchAll(/<a[^>]*>([^<]+)<\/a>/g),
  ].map((m) => m[1].trim());
  assert.deepEqual(primaryNavLabels, [
    "Home",
    "Timeline",
    "Archives",
    "Links",
    "Credits",
    "About",
  ]);
  assert.match(homeHtml, /class="glider-mark site-brand-mark"/);
  assert.match(homeHtml, /class="glider-mark footer-mark"/);
  assert.doesNotMatch(homeHtml, /Preserving the Record/i);
  assert.doesNotMatch(homeHtml, /Share a Memory/i);

  // Imported timeline content, normalized ordering (1757 before 1758), and fixed typo (2018 not 2108).
  assert.match(homeHtml, /Before Europeans/);
  assert.match(homeHtml, /Leni Lenape/);
  assert.match(homeHtml, /1757 Fort Devens/);
  assert.match(homeHtml, /1758/);
  assert.ok(
    homeHtml.indexOf("1757 Fort Devens") < homeHtml.indexOf('id="1758"'),
    "Expected 1757 Fort Devens to appear before 1758",
  );
  assert.match(homeHtml, /2018/);
  assert.doesNotMatch(homeHtml, /<h3[^>]*>\s*2108\s*<\/h3>/);

  // Every year-rail anchor resolves to a matching heading id on the page.
  const railNavMatch = homeHtml.match(
    /<nav[^>]*aria-label="Timeline navigation"[^>]*>([\s\S]*?)<\/nav>/,
  );
  assert.ok(railNavMatch, "Expected timeline navigation rail on homepage");
  const railAnchors = [...railNavMatch[1].matchAll(/href="#([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.ok(railAnchors.length >= 20, "Expected populated timeline rail links");
  for (const anchor of railAnchors) {
    assert.ok(
      homeHtml.includes(`id="${anchor}"`),
      `Expected heading anchor id="${anchor}" to exist in index.html`,
    );
  }

  // Homepage directory links to all 14 top-level sections.
  for (const slug of topLevelSlugs) {
    assert.match(homeHtml, new RegExp(`href="/${slug}/"`));
  }

  // Self-hosted fonts: no external Google Fonts links, and local font assets emitted.
  assert.doesNotMatch(homeHtml, /fonts\.googleapis\.com/i);
  assert.doesNotMatch(homeHtml, /fonts\.gstatic\.com/i);

  // Hero collage images load eagerly.
  const heroCollageMatch = homeHtml.match(
    /<div class="hero-collage">([\s\S]*?)<\/div>/,
  );
  assert.ok(heroCollageMatch, "Expected hero collage markup on homepage");
  const heroImgs = [...heroCollageMatch[1].matchAll(/<img\b[^>]*>/g)];
  assert.equal(heroImgs.length, 4, "Expected 4 hero collage <img> tags");
  for (const [imgTag] of heroImgs) {
    assert.match(
      imgTag,
      /loading="eager"/,
      `Expected eager loading on hero image: ${imgTag}`,
    );
  }

  // Breadcrumbs on a level-2 subsection.
  const leafHtml = await build.readHtml(
    "gliders/1937-schweizer-sgu-1-7-the-cruller/index.html",
  );
  assert.match(leafHtml, /href="\/"[^>]*>Home<\/a>/);
  assert.match(leafHtml, /href="\/gliders\/"[^>]*>Gliders<\/a>/);
  assert.match(
    leafHtml,
    /aria-current="page"[^>]*>1937 Schweizer SGU 1-7 &quot;The Cruller&quot;<\/span>|aria-current="page"[^>]*>1937 Schweizer SGU 1-7 "The Cruller"<\/span>/,
  );
  assert.doesNotMatch(leafHtml, /willsboro/i);
  assert.doesNotMatch(leafHtml, /fonts\.googleapis\.com/i);
  assert.doesNotMatch(leafHtml, /fonts\.gstatic\.com/i);

  const distFiles = await build.listDistFiles();
  const optimizedAssets = distFiles.filter(
    (f) => f.startsWith("_astro/") && /\.(webp|avif)$/i.test(f),
  );
  assert.ok(
    optimizedAssets.length > 0,
    "Expected optimized WebP/AVIF assets under dist/_astro/",
  );
  const fontAssets = distFiles.filter(
    (f) => f.startsWith("_astro/") && /\.(woff2?|ttf|otf)$/i.test(f),
  );
  assert.ok(
    fontAssets.some((f) => /oswald/i.test(f)),
    "Expected bundled Oswald font assets under dist/_astro/",
  );
  assert.ok(
    fontAssets.some((f) => /source-serif/i.test(f)),
    "Expected bundled Source Serif 4 font assets under dist/_astro/",
  );
});

test("case-mismatched upload extensions resolve cleanly in inline Markdown and galleries", async (t) => {
  const airfieldJpg = await createTinyImageBuffer("jpeg", {
    r: 100,
    g: 120,
    b: 140,
  });

  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Case Mismatch Test"
---

![Inline mismatch](/uploads/Field%20Photo.jpg)
`,
      "sections/photos/index.md": `---
title: "Photos"
draft: false
photos:
  - image: "/uploads/Field Photo.jpg"
    caption: "Gallery mismatch"
---

Section intro.
`,
    },
    uploads: {
      "Field Photo.JPG": airfieldJpg,
    },
  });

  assert.equal(
    build.exitCode,
    0,
    `Expected build to succeed.\nstdout:\n${build.stdout}\nstderr:\n${build.stderr}`,
  );

  for (const page of ["index.html", "photos/index.html"]) {
    const html = await build.readHtml(page);
    const astroImages = extractAstroImagePaths(html).filter((p) =>
      /\.(webp|avif)$/i.test(p),
    );
    assert.ok(
      astroImages.length > 0,
      `Expected optimized webp/avif image in ${page}`,
    );
    for (const imgPath of astroImages) {
      assert.equal(
        await build.existsInDist(imgPath),
        true,
        `Expected emitted asset in dist/: ${imgPath}`,
      );
    }
  }
});

test("homepage wraps each h2 era in a section for sticky headers while inner pages remain unwrapped", async (t) => {
  const build = await buildFixture(t, {
    contentFiles: {
      "history.md": `---
title: "Wurtsboro Airport History"
---

Intro paragraph before the first era.

## Early Aviation

### 1910 First Airplane

First aviation note.

## War Years

### 1942

Wartime note.
`,
      "sections/people/index.md": `---
title: "People"
draft: false
---

## Pilots

Pilot notes.
`,
    },
  });

  assert.equal(
    build.exitCode,
    0,
    `Expected build to succeed.\nstdout:\n${build.stdout}\nstderr:\n${build.stderr}`,
  );

  const homeHtml = await build.readHtml("index.html");
  const eraMatches = [
    ...homeHtml.matchAll(
      /<section class="timeline-era">([\s\S]*?)<\/section>/g,
    ),
  ];
  assert.equal(
    eraMatches.length,
    2,
    `Expected 2 .timeline-era sections on homepage, found ${eraMatches.length}`,
  );
  assert.match(eraMatches[0][1], /<h2[^>]*>Early Aviation<\/h2>/);
  assert.match(eraMatches[0][1], /1910 First Airplane/);
  assert.match(eraMatches[0][1], /First aviation note\./);
  assert.doesNotMatch(eraMatches[0][1], /War Years/);
  assert.match(eraMatches[1][1], /<h2[^>]*>War Years<\/h2>/);
  assert.match(eraMatches[1][1], /Wartime note\./);

  // Intro paragraph stays outside any .timeline-era wrapper.
  const introIdx = homeHtml.indexOf("Intro paragraph before the first era.");
  const firstEraIdx = homeHtml.indexOf('<section class="timeline-era">');
  assert.ok(introIdx !== -1 && introIdx < firstEraIdx);

  // Inner section pages do not get .timeline-era wrappers.
  const peopleHtml = await build.readHtml("people/index.html");
  assert.doesNotMatch(peopleHtml, /class="timeline-era"/);
});
