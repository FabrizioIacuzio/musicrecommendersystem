import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("home route owns a fixed mobile viewport shell", async () => {
  const page = await read("app/page.tsx");

  assert.match(page, /h-dvh/);
  assert.match(page, /overflow-hidden/);
});

test("tree experience stacks canvas and recommendations on phones", async () => {
  const source = await read("components/TreeExperience.tsx");

  assert.match(source, /flex-col/);
  assert.match(source, /md:flex-row/);
  assert.match(source, /h-\[62dvh\]/);
  assert.match(source, /md:h-full/);
});

test("recommendation sidebar becomes a bottom phone panel", async () => {
  const source = await read("components/Sidebar.tsx");

  assert.match(source, /w-full/);
  assert.match(source, /h-\[38dvh\]/);
  assert.match(source, /md:h-full/);
  assert.match(source, /md:w-\[340px\]/);
});

test("tree switcher moves away from the mobile header and controls", async () => {
  const source = await read("components/TreeSwitcher.tsx");

  assert.match(source, /bottom-3/);
  assert.match(source, /md:top-5/);
  assert.match(source, /md:max-w-\[60%\]/);
});
