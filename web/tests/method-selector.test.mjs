import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("data layer exposes selectable recommender methods", async () => {
  const source = await read("lib/data.ts");

  assert.match(source, /loadMethods/);
  assert.match(source, /RecommenderMethod/);
  assert.match(source, /collaborativeRelated\.json/);
  assert.match(source, /matrixRelated\.json/);
  assert.match(source, /method: RecommenderMethod = "content"/);
});

test("sidebar lets the user compare recommender methods", async () => {
  const source = await read("components/Sidebar.tsx");

  assert.match(source, /method selector/i);
  assert.match(source, /collaborative/i);
  assert.match(source, /matrix/i);
});
