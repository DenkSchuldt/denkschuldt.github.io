import assert from "node:assert/strict";
import test from "node:test";

import { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene, Texture } from "three";

import { createAnimeMaterialPass } from "../src/scene/reality/animeMaterials.ts";
import { createFractureMaterialPass } from "../src/scene/reality/fractureMaterials.ts";
import { PORTRAIT_FRAMES } from "../src/scene/reality/portraitRegistration.ts";
import {
  fadingOpaqueMaterials,
  REALITY_INVARIANT_MATERIAL,
} from "../src/scene/reality/realitySurface.ts";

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

test("Fracture changes only opaque surfaces and blends independently of repaint cadence", () => {
  const geometry = new BoxGeometry();
  const surface = new MeshStandardMaterial();
  const overlay = new MeshBasicMaterial({ transparent: true });
  const inactiveScreen = new MeshBasicMaterial({ name: REALITY_INVARIANT_MATERIAL, color: 0 });
  const screenCompile = inactiveScreen.onBeforeCompile;
  const original = surface.onBeforeCompile;
  const overlayCompile = overlay.onBeforeCompile;
  const root = new Scene();
  root.add(new Mesh(geometry, [surface, overlay]), new Mesh(geometry, inactiveScreen));
  const pass = createFractureMaterialPass(false);

  assert.equal(pass.sync(root), true);
  const compiled = surface.onBeforeCompile;
  assert.equal(pass.sync(root), false);
  assert.equal(surface.onBeforeCompile, compiled);
  assert.equal(overlay.onBeforeCompile, overlayCompile);
  assert.equal(inactiveScreen.onBeforeCompile, screenCompile);
  assert.match(surface.customProgramCacheKey(), /:fracture:0$/);

  const shader = {
    uniforms: {},
    vertexShader: "#include <project_vertex>",
    fragmentShader: "#include <tonemapping_fragment>",
  };
  surface.onBeforeCompile(shader, null);
  pass.tick(4);
  assert.equal(shader.uniforms.fractureTime.value, 4);
  assert.equal(shader.uniforms.fractureMotion.value, 1);
  assert.match(shader.fragmentShader, /float fractureNoise/);
  assert.match(shader.fragmentShader, /paintedWeight/);
  assert.match(shader.fragmentShader, /planWeight/);
  assert.match(shader.fragmentShader, /grayWeight/);

  pass.dispose();
  assert.equal(surface.onBeforeCompile, original);

  const stillPass = createFractureMaterialPass(true);
  stillPass.sync(root);
  surface.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.fractureMotion.value, 0);
  root.clear();
  assert.equal(stillPass.sync(root), true);
  assert.equal(stillPass.sync(root), false);
  stillPass.dispose();

  geometry.dispose();
  surface.dispose();
  overlay.dispose();
  inactiveScreen.dispose();
});

test("fracture registers portrait artwork without changing generic poster UVs", () => {
  const geometry = new BoxGeometry();
  const anime = new Texture();
  const blueprint = new Texture();
  const portrait = new MeshBasicMaterial();
  portrait.userData.fractureArtwork = { anime, blueprint, frames: PORTRAIT_FRAMES.about };
  const poster = new MeshBasicMaterial();
  poster.userData.fractureArtwork = { anime, blueprint };
  const root = new Scene();
  root.add(new Mesh(geometry, portrait), new Mesh(geometry, poster));

  const pass = createFractureMaterialPass(true);
  pass.sync(root);
  const makeShader = () => ({
    uniforms: {},
    vertexShader: "#include <project_vertex>",
    fragmentShader: "#include <tonemapping_fragment>",
  });
  const portraitShader = makeShader();
  const posterShader = makeShader();
  portrait.onBeforeCompile(portraitShader, null);
  poster.onBeforeCompile(posterShader, null);
  assert.deepEqual(portraitShader.uniforms.fractureAnimeFrame.value, PORTRAIT_FRAMES.about.anime);
  assert.deepEqual(
    portraitShader.uniforms.fractureBlueprintFrame.value,
    PORTRAIT_FRAMES.about.blueprint,
  );
  assert.match(portraitShader.fragmentShader, /#define FRACTURE_PORTRAIT/);
  assert.doesNotMatch(posterShader.fragmentShader, /#define FRACTURE_PORTRAIT/);
  assert.match(portraitShader.fragmentShader, /portrait - vec2\(\.93, \.42\) - paintedDrift/);
  assert.match(portraitShader.fragmentShader, /phase = age \* fractureMotion/);
  assert.match(portrait.customProgramCacheKey(), /fracture:portrait$/);
  assert.match(poster.customProgramCacheKey(), /fracture:1$/);
  pass.dispose();
  for (const resource of [geometry, anime, blueprint, portrait, poster]) resource.dispose();
});

test("Abyss caustics animate only eligible surfaces and restore original shaders", async () => {
  const { createAbyssMaterialPass } = await import("../src/scene/reality/abyssMaterials.ts");
  const root = new Scene();
  const geometry = new BoxGeometry();
  const surface = new MeshStandardMaterial();
  const screen = new MeshBasicMaterial({ name: REALITY_INVARIANT_MATERIAL, color: 0 });
  const original = surface.onBeforeCompile;
  const screenCompile = screen.onBeforeCompile;
  root.add(new Mesh(geometry, surface), new Mesh(geometry, screen));
  const pass = createAbyssMaterialPass(false);
  assert.equal(pass.sync(root), true);
  assert.equal(pass.sync(root), false);
  assert.equal(screen.onBeforeCompile, screenCompile);
  const shader = {
    uniforms: {},
    vertexShader: "#include <project_vertex>",
    fragmentShader: "#include <tonemapping_fragment>",
  };
  surface.onBeforeCompile(shader, null);
  pass.tick(8);
  assert.equal(shader.uniforms.abyssTime.value, 8);
  assert.match(shader.fragmentShader, /caustic/);
  pass.dispose();
  assert.equal(surface.onBeforeCompile, original);
  const staticPass = createAbyssMaterialPass(true);
  staticPass.sync(root);
  surface.onBeforeCompile(shader, null);
  staticPass.tick(8);
  assert.equal(shader.uniforms.abyssTime.value, 0);
  staticPass.dispose();
  for (const resource of [geometry, surface, screen]) resource.dispose();
});

test("Fracture incorporates the fifth reality and preserves portrait registration", () => {
  const geometry = new BoxGeometry();
  const basic = new MeshBasicMaterial();
  const anime = new Texture();
  const blueprint = new Texture();
  const abyss = new Texture();
  basic.userData.fractureArtwork = { anime, blueprint, abyss, frames: PORTRAIT_FRAMES.phone };
  const root = new Scene();
  root.add(new Mesh(geometry, basic));
  const pass = createFractureMaterialPass(false);
  pass.sync(root);
  const shader = {
    uniforms: {},
    vertexShader: "#include <project_vertex>",
    fragmentShader: "#include <tonemapping_fragment>",
  };
  basic.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.fractureAbyss.value, abyss);
  assert.deepEqual(shader.uniforms.fractureAbyssFrame.value, PORTRAIT_FRAMES.phone.abyss);
  assert.match(shader.fragmentShader, /#define FRACTURE_ABYSS/);
  pass.dispose();
  for (const resource of [geometry, basic, anime, blueprint, abyss]) resource.dispose();
});

test("Abyss shares the room clock with late artwork and paper, leaving transparent hints intact", async () => {
  const { createAbyssMaterialPass } = await import("../src/scene/reality/abyssMaterials.ts");
  const scene = new Scene();
  const geometry = new BoxGeometry();
  const paper = new MeshBasicMaterial({ toneMapped: false });
  const artwork = new MeshBasicMaterial({ map: new Texture(), toneMapped: false });
  const hint = new MeshBasicMaterial({ transparent: true });
  const original = artwork.onBeforeCompile;
  const pass = createAbyssMaterialPass(false);
  scene.add(new Mesh(geometry, paper), new Mesh(geometry, hint));
  pass.sync(scene);
  assert.equal(hint.onBeforeCompile, original);
  const poster = new Mesh(geometry, artwork);
  scene.add(poster);
  assert.equal(pass.sync(scene), true);
  const clocks = [paper, artwork].map((material) => {
    const shader = {
      uniforms: {},
      vertexShader: "#include <project_vertex>",
      fragmentShader: "#include <tonemapping_fragment>",
    };
    material.onBeforeCompile(shader, null);
    assert.match(shader.fragmentShader, /caustic/);
    return shader.uniforms.abyssTime;
  });
  pass.tick(4);
  assert.equal(clocks[0], clocks[1]);
  assert.equal(clocks[0].value, 4);
  scene.remove(poster);
  pass.sync(scene);
  assert.equal(artwork.onBeforeCompile, original);
  pass.dispose();
  assert.equal(paper.onBeforeCompile, original);
  for (const resource of [geometry, paper, artwork.map, artwork, hint]) resource.dispose();
});

test("Abyss keeps reflections on the Poems screen during fade-in and after remount", async () => {
  const { createAbyssMaterialPass } = await import("../src/scene/reality/abyssMaterials.ts");
  const scene = new Scene();
  const pass = createAbyssMaterialPass(false);
  const geometry = new BoxGeometry();
  for (let visit = 0; visit < 2; visit++) {
    const screen = new MeshStandardMaterial({ transparent: true, opacity: 0, color: 0x010203 });
    const original = screen.onBeforeCompile;
    const tablet = new Mesh(geometry, screen);
    fadingOpaqueMaterials.add(screen);
    scene.add(tablet);
    assert.equal(pass.sync(scene), true);
    assert.notEqual(screen.onBeforeCompile, original);
    screen.opacity = 1;
    screen.transparent = false;
    assert.equal(pass.sync(scene), false);
    fadingOpaqueMaterials.delete(screen);
    scene.remove(tablet);
    pass.sync(scene);
    assert.equal(screen.onBeforeCompile, original);
    screen.dispose();
  }
  pass.dispose();
  geometry.dispose();
});
