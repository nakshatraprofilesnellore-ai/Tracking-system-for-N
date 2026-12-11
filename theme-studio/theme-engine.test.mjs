import test from "node:test";
import assert from "node:assert/strict";
import {
  BUILTIN_THEMES, validateTheme, parseThemeImport,
  createRelease, approveDriverRelease
} from "./theme-engine.js";

test("ships the required built-in theme families", () => {
  const names = BUILTIN_THEMES.map(x => x.name);
  for (const name of ["Professional", "Midnight", "Ocean Gradient", "Emerald", "Glass", "Minimal", "Sunset", "Vibrant"]) {
    assert.ok(names.includes(name));
  }
});

test("validates colour tokens and bounds unsafe values", () => {
  const t = validateTheme({name:"Test", mode:"dark", radius:999, font:"Comic Sans", colors:{accent:"#ABCDEF", background:"url(javascript:alert(1))"}});
  assert.equal(t.colors.accent, "#abcdef");
  assert.equal(t.colors.background, BUILTIN_THEMES[0].colors.background);
  assert.equal(t.radius, 28);
  assert.equal(t.font, "system");
  assert.equal(t.mode, "dark");
});

test("uses professional radius when imported radius is absent", () => {
  assert.equal(validateTheme({}).radius, BUILTIN_THEMES[0].radius);
});

test("reads JSON theme safely", () => {
  const parsed = parseThemeImport("theme.json", JSON.stringify({name:"Brand", colors:{accent:"#123456"}}));
  assert.equal(parsed.theme.colors.accent, "#123456");
});

test("extracts literal CSS colour tokens without executing CSS", () => {
  const parsed = parseThemeImport("theme.css", ":root{--primary:#123456;--background:#abcdef;}");
  assert.equal(parsed.theme.colors.accent, "#123456");
  assert.equal(parsed.theme.colors.background, "#abcdef");
  assert.ok(parsed.warnings.length > 0);
});

test("does not execute or preserve uploaded script markup", () => {
  const parsed = parseThemeImport("theme.html", '<script>alert("x")</script><style>:root{--accent:#123456}</style>');
  assert.equal(parsed.theme.colors.accent, "#123456");
  assert.equal(Object.hasOwn(parsed.theme, "script"), false);
});

test("driver releases require Owner approval and target both driver builds", () => {
  const release = createRelease(BUILTIN_THEMES[0], "driver");
  assert.deepEqual(release.targets, ["driver_android", "driver_windows"]);
  assert.equal(release.status, "awaiting_owner_approval");
  assert.throws(() => approveDriverRelease(release, ""), /Owner approval/);
  const approved = approveDriverRelease(release, "owner-uid-from-server-session");
  assert.equal(approved.status, "approved_ready");
  assert.ok(approved.approvedAt);
});

test("all-app release includes four platform targets and approval gate", () => {
  const release = createRelease(BUILTIN_THEMES[0], "both");
  assert.equal(release.targets.length, 4);
  assert.equal(release.requiresOwnerApproval, true);
});
