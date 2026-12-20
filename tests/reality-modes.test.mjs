import assert from "node:assert/strict";
import test from "node:test";

import { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene } from "three";

import { createAnimeMaterialPass } from "../src/scene/reality/animeMaterials.ts";

test("Anime styles shared surfaces once and leaves unlit screens untouched", () => {
  const geometry = new BoxGeometry();
  const surface = new MeshStandardMaterial();
  const screen = new MeshBasicMaterial();
  const originalCompile = surface.onBeforeCompile;
  const originalKey = surface.customProgramCacheKey;
  const screenCompile = screen.onBeforeCompile;
  const scene = new Scene();
  scene.add(new Mesh(geometry, surface), new Mesh(geometry, [surface, screen]));
  const pass = createAnimeMaterialPass();

  pass.sync(scene);
  const animeCompile = surface.onBeforeCompile;
  pass.sync(scene);
  assert.equal(surface.onBeforeCompile, animeCompile);
  assert.equal(screen.onBeforeCompile, screenCompile);
  assert.match(surface.customProgramCacheKey(), /:anime$/);

  const shader = {
    vertexShader: "#include <project_vertex>",
    fragmentShader: "#include <opaque_fragment>\n#include <tonemapping_fragment>",
  };
  surface.onBeforeCompile(shader, null);
  assert.equal(shader.vertexShader, "#include <project_vertex>");
  assert.match(shader.fragmentShader, /totalDiffuse \+ totalEmissiveRadiance/);
  assert.match(shader.fragmentShader, /vec3 pigment/);

  scene.clear();
  pass.sync(scene);
  assert.equal(surface.onBeforeCompile, originalCompile);
  scene.add(new Mesh(geometry, surface));
  pass.sync(scene);
  pass.dispose();
  assert.equal(surface.onBeforeCompile, originalCompile);
  assert.equal(surface.customProgramCacheKey, originalKey);

  geometry.dispose();
  surface.dispose();
  screen.dispose();
});
