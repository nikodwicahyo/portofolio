// Runnable check that the welcome splash animates on a deterministic CSS
// timeline instead of AOS + JS timers racing each other.
// Guards: no AOS/interval typing in the splash, JS exit timing matches the
// CSS exit duration, typing finishes before exit with a readable beat, the
// total overlay time stays at the agreed value, and the splash is NOT
// skipped under prefers-reduced-motion: on the owner's machine Chrome
// reports reduce (Windows animation effects off), which made the splash a
// sub-100ms flash. The splash plays by owner choice (docs/PERF.md) and is
// skippable on first pointer/key input instead.
// Run: npm test   (plain Node, no deps, no network)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const jsx = readFileSync("src/Pages/WelcomeScreen.jsx", "utf8");
const css = readFileSync("src/index.css", "utf8");

const num = (name) => {
  const m = jsx.match(new RegExp(`${name} = (\\d+)`));
  assert.ok(m, `${name} is missing from WelcomeScreen.jsx`);
  return Number(m[1]);
};

// Entrance must not depend on AOS init (which waits for DOMContentLoaded /
// its own scroll pass) or on a JS interval re-rendering per character.
assert.ok(!jsx.includes("data-aos"), "splash must not use data-aos (AOS-gated entrance)");
assert.ok(!jsx.includes("setInterval"), "typewriter must not run on setInterval");
assert.ok(!jsx.includes("<a "), "decorative pill inside the inert splash must not be a dead link");
assert.ok(css.includes("@keyframes splashIn"), "CSS splashIn entrance keyframes missing");
assert.ok(css.includes("@keyframes splashType"), "CSS splashType typing keyframes missing");

// Single source for exit timing: CSS duration and JS unmount delay must agree.
const HOLD = num("SPLASH_HOLD_MS");
const EXIT = num("SPLASH_EXIT_MS");
const exitCss = css.match(/\.splash-out\s*{[^}]*animation:\s*splashOut\s+([\d.]+)s/);
assert.ok(exitCss, ".splash-out animation duration not found in index.css");
assert.equal(Math.round(parseFloat(exitCss[1]) * 1000), EXIT, "JS SPLASH_EXIT_MS must match CSS splashOut duration");
assert.equal(HOLD + EXIT, 3000, "total splash time stays 3000ms (tuned timeline)");

const entranceCss = css.match(/\.splash-in\s*{[^}]*animation:\s*splashIn\s+([\d.]+)s/);
assert.ok(entranceCss, ".splash-in animation duration not found in index.css");
const ENTRANCE = Math.round(parseFloat(entranceCss[1]) * 1000);

// Timeline: every step finishes before the exit starts, with a real beat
// (>= 600ms) where the completed message is readable.
const WORD_BASE = num("WORD_BASE_MS");
const WORD_STEP = num("WORD_STEP_MS");
const PILL_DELAY = num("PILL_DELAY_MS");
const TYPE_DELAY = num("TYPE_DELAY_MS");
const TYPE_STEP = num("TYPE_STEP_MS");
const handle = jsx.match(/HANDLE = "([^"]+)"/)?.[1];
assert.ok(handle, "HANDLE is missing from WelcomeScreen.jsx");

const wordsLastEnd = WORD_BASE + WORD_STEP * 4 + ENTRANCE; // 5 words, last index 4
const pillEnd = PILL_DELAY + ENTRANCE;
const lastCharAt = TYPE_DELAY + TYPE_STEP * (handle.length - 1);
assert.ok(wordsLastEnd <= TYPE_DELAY, `words finish at ${wordsLastEnd}ms, typing starts at ${TYPE_DELAY}ms`);
assert.ok(pillEnd <= lastCharAt, `pill finishes at ${pillEnd}ms, typing ends at ${lastCharAt}ms`);
assert.ok(HOLD - lastCharAt >= 600, `readable beat after typing is ${HOLD - lastCharAt}ms, need >= 600ms`);

// Exit stays compositor-cheap: no filter pass, no aggressive full-screen zoom.
const splashOutBlock = css.slice(css.indexOf("@keyframes splashOut"), css.indexOf("@keyframes splashOut") + 300);
assert.ok(!splashOutBlock.includes("filter("), "splashOut must not animate filter (paint cost)");
assert.ok(!splashOutBlock.includes("scale(1.1)"), "splashOut exit scale must stay gentle");

// Reduced motion: the splash is exempt from the global collapse (owner
// choice, docs/PERF.md) and skippable on first input instead of skipped
// outright, which flashed past on machines reporting reduce.
assert.ok(!jsx.includes("prefers-reduced-motion"), "JS must not skip the splash based on the OS motion setting");
assert.ok(jsx.includes("pointerdown"), "splash must be skippable on first pointer/key input");
const reduceAt = css.indexOf("@media (prefers-reduced-motion: reduce)");
assert.ok(reduceAt > -1, "reduced-motion block missing from index.css");
assert.ok(css.slice(reduceAt).includes(":not(.splash-in)"), "reduced-motion collapse must exclude splash animations");
assert.ok(!css.slice(reduceAt).includes("animation-delay: 0ms"), "reduced-motion block must not zero splash delays");

console.log(`ok - welcome splash: CSS timeline, typing done at ${lastCharAt}ms, ${HOLD - lastCharAt}ms beat, exit ${EXIT}ms`);
