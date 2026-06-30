import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("home route owns a fixed mobile viewport shell", async () => {
  const page = await read("app/page.tsx");

  assert.match(page, /h-dvh/);
  assert.match(page, /overflow-hidden/);
});

test("tree experience keeps the canvas full height on phones", async () => {
  const source = await read("components/TreeExperience.tsx");

  assert.match(source, /relative h-full w-full overflow-hidden/);
  assert.match(source, /relative h-full min-h-0 w-full/);
  assert.match(source, /md:h-full/);
  assert.doesNotMatch(source, /h-\[62dvh\]/);
});

test("tree canvas uses direct mouse and touch handlers for map interaction", async () => {
  const source = await read("components/TreeExperience.tsx");

  assert.match(source, /onMouseDown/);
  assert.match(source, /onTouchStart/);
  assert.match(source, /onTouchMove/);
  assert.match(source, /window\.addEventListener\("mousemove"/);
  assert.match(source, /data-tree-control/);
  assert.doesNotMatch(source, /setPointerCapture/);
  assert.doesNotMatch(source, /releasePointerCapture/);
  assert.doesNotMatch(source, /onPointerDown/);
});

test("taste profile is a hideable full-width off-canvas sidebar on phones", async () => {
  const source = await read("components/Sidebar.tsx");
  const experience = await read("components/TreeExperience.tsx");

  assert.match(source, /fixed inset-y-0 right-0 z-40/);
  assert.match(source, /w-full/);
  assert.match(source, /max-w-\[430px\]/);
  assert.match(source, /translate-x-full/);
  assert.match(source, /md:static/);
  assert.match(source, /md:h-full/);
  assert.match(source, /md:w-\[340px\]/);
  assert.match(source, /md:max-w-none/);
  assert.doesNotMatch(source, /w-\[min\(88vw,360px\)\]/);
  assert.match(experience, /profileOpen/);
  assert.match(experience, /aria-expanded/);
  assert.match(experience, /setProfileOpen/);
});

test("mobile header copy stays off phone app chrome", async () => {
  const source = await read("components/TreeExperience.tsx");

  assert.match(source, /md:block/);
  assert.doesNotMatch(source, /sm:block/);
});

test("tree switcher moves away from the mobile header and controls", async () => {
  const source = await read("components/TreeSwitcher.tsx");

  assert.match(source, /bottom-3/);
  assert.match(source, /md:top-5/);
  assert.match(source, /md:max-w-\[60%\]/);
});

test("liked-artist chips are height-capped so Recommended keeps its space", async () => {
  const source = await read("components/Sidebar.tsx");

  // The chips block scrolls within a bounded box instead of growing.
  assert.match(source, /max-h-28 flex-wrap[^"]*overflow-y-auto/);
  // The Recommended panel can shrink-and-scroll inside the flex column.
  assert.match(source, /min-h-0 flex-1 overflow-y-auto/);
});
