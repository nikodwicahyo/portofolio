// Runnable check that focused login fields do not draw the generic
// :focus-visible outline across their leading icon.
// Regression it guards: the login icon is a flex sibling before the input,
// so the input box starts right where the icon ends and the global outline
// (offset 2px left of the input box) landed on the icon. The wrapper's
// focus-within ring is the intended focus indicator for these composite
// fields; standalone fields keep the global outline.
// Run: npm test   (plain Node, no deps, no network)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const jsx = readFileSync("src/Pages/Login.jsx", "utf8");
const css = readFileSync("src/index.css", "utf8");

// Both composite fields (email + password) carry the marker class.
assert.equal((jsx.match(/login-field flex/g) || []).length, 2, "both login field wrappers need the login-field marker");

// The wrapper ring stays: keyboard focus must remain clearly visible.
assert.equal((jsx.match(/focus-within:ring-2/g) || []).length, 2, "login wrappers must keep their focus-within ring");

// The stray outline is disabled only inside those composite fields.
assert.ok(
  /\.login-field\s*>\s*input:focus-visible\s*{[^}]*outline:\s*none/.test(css),
  "index.css must suppress the generic outline for inputs inside .login-field"
);

// Standalone fields keep the global outline.
assert.ok(/:focus-visible\s*{[^}]*outline:\s*2px solid/.test(css), "global :focus-visible outline must remain for standalone fields");

console.log("ok - login focus: composite fields use the wrapper ring, no outline across the icon");
