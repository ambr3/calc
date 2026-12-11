/* Tests for Seclusa Calc pure logic.
   Run with `node --test test/` or `bash test.sh`. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const jsDir = join(here, "..", "static", "js");

function load(file, extra = {}) {
  const source = readFileSync(join(jsDir, file), "utf8");
  const win = { ...extra };
  new Function("window", source)(win);
  return win;
}

/* ------------------------------------------------------------------ theme */

const { Theme } = load("theme.js", {
  Store: { getTheme: () => "system", setTheme: () => {} },
  matchMedia: () => ({ matches: true, addEventListener() {} }),
  document: {
    documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {} },
    querySelectorAll: () => [],
    getElementById: () => null,
    adoptedStyleSheets: [],
  },
});

test("an explicit mode resolves to itself", () => {
  assert.equal(Theme.resolve("light"), "light");
  assert.equal(Theme.resolve("dark"), "dark");
});

test("system mode follows the operating system", () => {
  assert.equal(Theme.resolve("system"), "dark");
});

test("unspecified theme preference defaults to dark", () => {
  const { Store } = load("store.js", { localStorage: null });
  assert.equal(Store.getTheme(), "dark");
});

function runThemeBoot({ storage = {}, prefersDark = false } = {}) {
  const attrs = Object.create(null);
  const ls = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
    setItem(k, v) { storage[k] = String(v); },
    removeItem(k) { delete storage[k]; },
  };
  const document = {
    documentElement: {
      setAttribute(k, v) { attrs[k] = v; },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
      removeAttribute(k) { delete attrs[k]; },
    },
    adoptedStyleSheets: [],
  };
  const window = {
    matchMedia: () => ({ matches: !!prefersDark }),
    CSSStyleSheet: class { insertRule() {} },
  };
  const source = readFileSync(join(jsDir, "theme-boot.js"), "utf8");
  new Function("localStorage", "document", "window", source)(ls, document, window);
  return attrs;
}

test("theme-boot defaults to dark with no saved preference", () => {
  const attrs = runThemeBoot();
  assert.equal(attrs["data-theme"], "dark");
});

test("theme-boot system mode follows the operating system", () => {
  const light = runThemeBoot({
    storage: { "seclusa.calc.settings": JSON.stringify({ theme: "system" }) },
    prefersDark: false,
  });
  assert.equal(light["data-theme"], "light");
  const dark = runThemeBoot({
    storage: { "seclusa.calc.settings": JSON.stringify({ theme: "system" }) },
    prefersDark: true,
  });
  assert.equal(dark["data-theme"], "dark");
});

test("theme-boot honors an explicit light night-mode key", () => {
  const attrs = runThemeBoot({
    storage: { "ssc.pref_key_night_mode": "light" },
    prefersDark: true,
  });
  assert.equal(attrs["data-theme"], "light");
});

/* ------------------------------------------------------------------ store */

test("the store reads back what it wrote", () => {
  const { Store } = load("store.js", { localStorage: null });
  Store.setData({ hello: "world" });
  assert.deepEqual(Store.getData(), { hello: "world" });
});

test("corrupt data is dropped rather than thrown", () => {
  const storage = {
    _v: {},
    getItem(k) { return k in this._v ? this._v[k] : null; },
    setItem(k, v) { this._v[k] = String(v); },
    removeItem(k) { delete this._v[k]; },
  };
  const { Store } = load("store.js", { localStorage: storage });
  storage.setItem("seclusa.calc.data", "{not json");
  assert.deepEqual(Store.getData(), {});
});

test("clearing removes the app's own keys and nothing else", () => {
  const storage = {
    _v: {
      "seclusa.calc.data": "{}",
      "seclusa.calc.convert": JSON.stringify({ category: "mass", from: "kg", to: "lb", value: "5" }),
      "somebody.elses.key": "keep me"
    },
    getItem(k) { return k in this._v ? this._v[k] : null; },
    setItem(k, v) { this._v[k] = String(v); },
    removeItem(k) { delete this._v[k]; },
  };
  const { Store } = load("store.js", { localStorage: storage });
  assert.deepEqual(Store.getConvert(), { category: "mass", from: "kg", to: "lb", value: "5" });
  Store.clearAll();
  assert.equal(storage.getItem("seclusa.calc.data"), null);
  assert.equal(storage.getItem("seclusa.calc.convert"), null);
  assert.equal(storage.getItem("somebody.elses.key"), "keep me");
});

test("oversized stored JSON is dropped", () => {
  const storage = {
    _v: { "seclusa.calc.convert": JSON.stringify({ value: "1".repeat(9000) }) },
    getItem(k) { return k in this._v ? this._v[k] : null; },
    setItem(k, v) { this._v[k] = String(v); },
    removeItem(k) { delete this._v[k]; },
  };
  const { Store } = load("store.js", { localStorage: storage });
  assert.deepEqual(Store.getConvert(), {});
  assert.equal(storage.getItem("seclusa.calc.convert"), null);
});

test("convert store works in memory fallback mode", () => {
  const { Store } = load("store.js", { localStorage: null });
  assert.equal(Store.isPersistent(), false);
  Store.setConvert({ category: "temperature", from: "C", to: "F", value: "-40" });
  assert.deepEqual(Store.getConvert(), { category: "temperature", from: "C", to: "F", value: "-40" });
  Store.clearAll();
  assert.deepEqual(Store.getConvert(), {});
});

test("calc mode preference defaults to simple and persists sci/convert", () => {
  const { Store } = load("store.js", { localStorage: null });
  assert.equal(Store.getCalcMode(), "simple");
  assert.equal(Store.setCalcMode("sci"), "sci");
  assert.equal(Store.getCalcMode(), "sci");
  assert.equal(Store.setCalcMode("convert"), "convert");
  assert.equal(Store.getCalcMode(), "convert");
  assert.equal(Store.setCalcMode("nope"), "simple");
  assert.equal(Store.getCalcMode(), "simple");
});

/* ------------------------------------------------------------------- calc */

const { Calc } = load("calc.js");

test("basic arithmetic", () => {
  assert.equal(Calc.evaluate("1+2*3").value, 7);
  assert.equal(Calc.evaluate("(1+2)*3").value, 9);
  assert.equal(Calc.evaluate("10/4").value, 2.5);
  assert.equal(Calc.evaluate("2^10").value, 1024);
});

test("unary minus and factorial", () => {
  assert.equal(Calc.evaluate("-3+5").value, 2);
  assert.equal(Calc.evaluate("5!").value, 120);
  assert.equal(Calc.evaluate("(3+2)!").value, 120);
});

test("constants and implicit multiplication", () => {
  const pi = Calc.evaluate("π").value;
  assert.ok(Math.abs(pi - Math.PI) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("2π").value - 2 * Math.PI) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("2(3+4)").value - 14) < 1e-12);
});

test("trig respects angle mode", () => {
  const sin90deg = Calc.evaluate("sin(90)", { angleMode: "deg" });
  assert.ok(sin90deg.ok);
  assert.ok(Math.abs(sin90deg.value - 1) < 1e-12);

  const sinPiRad = Calc.evaluate("sin(π)", { angleMode: "rad" });
  assert.ok(sinPiRad.ok);
  assert.ok(Math.abs(sinPiRad.value) < 1e-12);

  const sin100grad = Calc.evaluate("sin(100)", { angleMode: "grad" });
  assert.ok(sin100grad.ok);
  assert.ok(Math.abs(sin100grad.value - 1) < 1e-12);
});

test("reciprocal trig and hyperbolic", () => {
  assert.ok(Math.abs(Calc.evaluate("cot(45)", { angleMode: "deg" }).value - 1) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("sec(0)", { angleMode: "deg" }).value - 1) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("csc(90)", { angleMode: "deg" }).value - 1) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("sinh(0)").value) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("cosh(0)").value - 1) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("asinh(0)").value) < 1e-12);
});

test("logs roots powers and sci notation", () => {
  assert.ok(Math.abs(Calc.evaluate("log(100)").value - 2) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("ln(e)").value - 1) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("log2(8)").value - 3) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("logb(2,8)").value - 3) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("sqrt(9)").value - 3) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("cbrt(8)").value - 2) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("root(3,8)").value - 2) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("exp10(2)").value - 100) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("exp2(10)").value - 1024) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("1.5e2").value - 150) < 1e-12);
});

test("combinatorics rounding and helpers", () => {
  assert.equal(Calc.evaluate("npr(5,2)").value, 20);
  assert.equal(Calc.evaluate("ncr(5,2)").value, 10);
  assert.equal(Calc.evaluate("floor(3.9)").value, 3);
  assert.equal(Calc.evaluate("ceil(3.1)").value, 4);
  assert.equal(Calc.evaluate("round(3.5)").value, 4);
  assert.equal(Calc.evaluate("trunc(-3.9)").value, -3);
  assert.ok(Math.abs(Calc.evaluate("frac(3.25)").value - 0.25) < 1e-12);
  assert.equal(Calc.evaluate("sign(-4)").value, -1);
  assert.equal(Calc.evaluate("gcd(24,18)").value, 6);
  assert.equal(Calc.evaluate("lcm(4,6)").value, 12);
  assert.equal(Calc.evaluate("min(3,9)").value, 3);
  assert.equal(Calc.evaluate("max(3,9)").value, 9);
  assert.ok(Math.abs(Calc.evaluate("hypot(3,4)").value - 5) < 1e-12);
});

test("constants and rand", () => {
  assert.ok(Math.abs(Calc.evaluate("φ").value - Calc.PHI) < 1e-12);
  const r = Calc.evaluate("rand()");
  assert.ok(r.ok);
  assert.ok(r.value >= 0 && r.value < 1);
});

test("divide by zero and empty are errors", () => {
  assert.equal(Calc.evaluate("1/0").ok, false);
  assert.equal(Calc.evaluate("").ok, false);
  assert.equal(Calc.evaluate("sin(").ok, false);
  assert.equal(Calc.evaluate("ncr(5)").ok, false);
});

test("ans is substituted", () => {
  const r = Calc.evaluate("ans*2", { ans: 21 });
  assert.equal(r.ok, true);
  assert.equal(r.value, 42);
});

test("session key presses build and evaluate", () => {
  let s = Calc.createSession();
  s = Calc.applyKey(s, "1");
  s = Calc.applyKey(s, "+");
  s = Calc.applyKey(s, "2");
  s = Calc.applyKey(s, "=");
  assert.equal(s.ans, 3);
  assert.equal(s.display, "3");
  assert.equal(s.expression, "1+2=");
  s = Calc.applyKey(s, "+");
  assert.equal(s.expression, "3+");
  s = Calc.applyKey(s, "4");
  s = Calc.applyKey(s, "=");
  assert.equal(s.ans, 7);
  assert.equal(s.expression, "3+4=");
});

test("2nd layer remaps keys and DRG cycles three modes", () => {
  let s = Calc.createSession();
  s = Calc.applyKey(s, "2nd");
  assert.equal(s.second, true);
  s = Calc.applyKey(s, "sin");
  assert.equal(s.second, false);
  assert.equal(s.expression, "asin(");

  s = Calc.createSession();
  s = Calc.applyKey(s, "DRG");
  assert.equal(s.angleMode, "rad");
  s = Calc.applyKey(s, "DRG");
  assert.equal(s.angleMode, "grad");
  s = Calc.applyKey(s, "DRG");
  assert.equal(s.angleMode, "deg");
});

test("AC and backspace keep Ans for memory, sign, and reciprocal", () => {
  let s = Calc.createSession();
  s = Calc.applyKey(s, "5");
  s = Calc.applyKey(s, "=");
  s = Calc.applyKey(s, "AC");
  s = Calc.applyKey(s, "M+");
  s = Calc.applyKey(s, "MR");
  assert.equal(s.memory, 5);
  assert.equal(s.display, "5");

  s = Calc.createSession();
  s = Calc.applyKey(s, "5");
  s = Calc.applyKey(s, "=");
  s = Calc.applyKey(s, "C");
  s = Calc.applyKey(s, "M-");
  assert.equal(s.memory, -5);

  s = Calc.createSession();
  s = Calc.applyKey(s, "5");
  s = Calc.applyKey(s, "=");
  s = Calc.applyKey(s, "AC");
  s = Calc.applyKey(s, "±");
  s = Calc.applyKey(s, "=");
  assert.equal(s.ans, -5);

  s = Calc.createSession();
  s = Calc.applyKey(s, "5");
  s = Calc.applyKey(s, "=");
  s = Calc.applyKey(s, "AC");
  s = Calc.applyKey(s, "1/x");
  s = Calc.applyKey(s, "=");
  assert.equal(s.ans, 0.2);

  s = Calc.createSession();
  s = Calc.applyKey(s, "5");
  s = Calc.applyKey(s, "=");
  s = Calc.applyKey(s, "AC");
  s = Calc.applyKey(s, "3");
  s = Calc.applyKey(s, "M+");
  assert.equal(s.memory, 3);
});

test("exact literals round-trip and large combinations are not rounded guesses", () => {
  const drift = 0.1 + 0.2;
  assert.equal(Number(Calc.exactLiteral(drift)), drift);
  assert.equal(Calc.combinations(20, 10), 184756);
  assert.equal(Calc.evaluate("ncr(60,30)").ok, false);
});

test("memory keys update memory", () => {
  let s = Calc.createSession();
  s = Calc.applyKey(s, "5");
  s = Calc.applyKey(s, "=");
  s = Calc.applyKey(s, "M+");
  assert.equal(s.memory, 5);
  s = Calc.applyKey(s, "MR");
  assert.equal(s.expression, "5");
  s = Calc.applyKey(s, "MC");
  assert.equal(s.memory, 0);
});

test("format avoids noisy trailing zeros", () => {
  assert.equal(Calc.format(2), "2");
  assert.equal(Calc.format(2.5), "2.5");
});

test("expression length is capped from storage and input", () => {
  const huge = "1+".repeat(400);
  const s = Calc.normalizeSession({ expression: huge, display: huge });
  assert.ok(s.expression.length <= 512);
  let t = Calc.createSession();
  for (let i = 0; i < 600; i++) t = Calc.applyKey(t, "1");
  assert.ok(t.expression.length <= 512);
});

test("error flag survives session restore", () => {
  const s = Calc.normalizeSession({ expression: "1/0", display: "Error", error: true });
  assert.equal(s.error, true);
});

test("comma after equals starts fresh instead of continuing Ans", () => {
  let s = Calc.createSession();
  s = Calc.applyKey(s, "4");
  s = Calc.applyKey(s, "2");
  s = Calc.applyKey(s, "=");
  s = Calc.applyKey(s, "2nd");
  s = Calc.applyKey(s, "(");
  assert.equal(s.expression, ",");
  assert.equal(s.justEvaluated, false);
});

test("n! stays factorial on page 2; nPr is its own key; nCr ignores 2nd", () => {
  let s = Calc.createSession();
  s = Calc.applyKey(s, "5");
  s = Calc.applyKey(s, "2nd");
  s = Calc.applyKey(s, "!");
  assert.equal(s.expression, "5!");
  assert.equal(s.second, false);
  s = Calc.createSession();
  s = Calc.applyKey(s, "2nd");
  s = Calc.applyKey(s, "npr");
  assert.equal(s.expression, "npr(");
  s = Calc.createSession();
  s = Calc.applyKey(s, "2nd");
  s = Calc.applyKey(s, "ncr");
  assert.equal(s.expression, "ncr(");
  assert.equal(s.second, false);
});

test("huge permutation and combination counts are rejected", () => {
  assert.equal(Calc.evaluate("npr(200,180)").ok, false);
  assert.equal(Calc.evaluate("ncr(400,200)").ok, false);
});

test("percent is a share of a value, not remainder", () => {
  assert.ok(Math.abs(Calc.evaluate("50%").value - 0.5) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("200*15%").value - 30) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("200×15%").value - 30) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("200+10%").value - 220) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("200-10%").value - 180) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("50/200%").value - 25) < 1e-12);
  assert.ok(Math.abs(Calc.evaluate("2*3+10%").value - 6.6) < 1e-12);
});

test("multiply and divide keys keep ×÷ on the expression", () => {
  let s = Calc.createSession();
  s = Calc.applyKey(s, "4");
  s = Calc.applyKey(s, "×");
  s = Calc.applyKey(s, "5");
  s = Calc.applyKey(s, "=");
  assert.equal(s.ans, 20);
  assert.equal(s.expression, "4×5=");
  s = Calc.applyKey(s, "÷");
  s = Calc.applyKey(s, "2");
  s = Calc.applyKey(s, "=");
  assert.equal(s.ans, 10);
  assert.equal(s.expression, "20÷2=");
});

/* ---------------------------------------------------------------- manual */

const { Manual } = load("manual.js");

test("every runnable manual example matches Calc output", () => {
  let checked = 0;
  for (const sec of Manual.SECTIONS) {
    for (const item of sec.items) {
      for (const ex of item.examples || []) {
        if (!ex.tryKeys) continue;
        let s = Calc.createSession({ angleMode: ex.angleMode || "deg" });
        for (const k of ex.tryKeys) s = Calc.applyKey(s, k);
        assert.equal(s.error, false, `manual example errored: ${item.id} -> ${ex.input}`);
        if (ex.dynamicResult) {
          assert.ok(Number.isFinite(s.ans), `dynamic example not finite: ${ex.input}`);
        } else {
          assert.equal(
            s.display,
            ex.result,
            `manual example mismatch (${item.id}): ${ex.input}`
          );
        }
        checked++;
      }
    }
  }
  assert.ok(checked >= 40, `expected >= 40 verified examples, got ${checked}`);
});

test("service worker caches only this build's version query", () => {
  const source = readFileSync(join(here, "..", "sw.js"), "utf8");
  const version = source.match(/const VERSION = "([^"]+)"/)[1];
  const self = {
    addEventListener() {},
    location: { origin: "https://calc.test" },
  };
  const sandbox = { self, URL, Response, caches: {}, fetch() {} };
  vm.runInNewContext(source + "\nself.cacheable = cacheable;", sandbox, { filename: "sw.js" });
  const cacheable = sandbox.self.cacheable;
  assert.equal(cacheable(new URL("https://calc.test/")), true);
  assert.equal(cacheable(new URL("https://calc.test/app.css?v=" + version)), true);
  assert.equal(cacheable(new URL("https://calc.test/?v=1")), false);
  assert.equal(cacheable(new URL("https://calc.test/?v=0.0.1")), false);
  assert.equal(cacheable(new URL("https://calc.test/?x=1")), false);
});

test("manual covers every 2nd-layer mapping and tab section", () => {
  const secondKeys = Object.keys(Calc.SECOND_MAP);
  assert.equal(Manual.SECOND_REFERENCE.length, secondKeys.length);
  const sectionCats = new Set(Manual.SECTIONS.map((s) => s.cat));
  for (const tab of Manual.TABS) {
    if (tab.id === "all") continue;
    assert.ok(sectionCats.has(tab.id), `manual tab missing section: ${tab.id}`);
  }
});

/* --------------------------------------------------------------- convert */

const { Convert } = load("convert.js");

test("convert covers all 11 categories accurately", () => {
  assert.equal(Convert.CATEGORIES.length, 11);
  assert.ok(Math.abs(Convert.convert("length", 1, "m", "ft") - 3.280839895) < 1e-9);
  assert.ok(Math.abs(Convert.convert("length", 1, "mi", "km") - 1.609344) < 1e-9);
  assert.ok(Math.abs(Convert.convert("mass", 1, "kg", "lb") - (1 / 0.45359237)) < 1e-9);
  assert.equal(Convert.convert("temperature", 0, "C", "F"), 32);
  assert.equal(Convert.convert("temperature", 100, "C", "F"), 212);
  assert.equal(Convert.convert("temperature", -40, "C", "F"), -40);
  assert.ok(Math.abs(Convert.convert("temperature", 32, "F", "K") - 273.15) < 1e-9);
  assert.equal(Convert.convert("temperature", 0, "K", "C"), -273.15);
  assert.ok(Math.abs(Convert.convert("volume", 3.785411784, "L", "gal_us") - 1) < 1e-9);
  assert.ok(Math.abs(Convert.convert("area", 1, "ha", "m2") - 10000) < 1e-9);
  assert.ok(Math.abs(Convert.convert("speed", 1, "kn", "mps") - 1852 / 3600) < 1e-12);
  assert.ok(Math.abs(Convert.convert("speed", 1, "kmh", "mps") - 1000 / 3600) < 1e-12);
  assert.equal(Convert.convert("time", 1, "h", "s"), 3600);
  assert.equal(Convert.convert("pressure", 1, "bar", "Pa"), 1e5);
  assert.equal(Convert.convert("energy", 1, "kWh", "J"), 3.6e6);
  assert.equal(Convert.convert("data", 8, "bit", "B"), 1);
  assert.equal(Convert.convert("data", 1, "GB", "MB"), 1024);
  assert.ok(Math.abs(Convert.convert("angle", 180, "deg", "rad") - Math.PI) < 1e-9);
  assert.equal(Convert.convert("mass", 42, "kg", "kg"), 42);
  assert.equal(Convert.convert("length", 0, "m", "ft"), 0);
});

test("convert rejects invalid category, unit, or value", () => {
  assert.ok(Number.isNaN(Convert.convert("length", NaN, "m", "ft")));
  assert.ok(Number.isNaN(Convert.convert("nope", 1, "m", "ft")));
  assert.ok(Number.isNaN(Convert.convert("length", 1, "m", "nope")));
});

test("convert parseInput and format handle grouping, decimals, and exponents", () => {
  assert.equal(Convert.parseInput("1,5"), 1.5);
  assert.equal(Convert.parseInput("1,234.56"), 1234.56);
  assert.equal(Convert.parseInput("1.234,56"), 1234.56);
  assert.equal(Convert.parseInput("1.234"), 1.234);
  assert.equal(Convert.parseInput("1,234e2"), 123400);
  assert.ok(Number.isNaN(Convert.parseInput("")));
  assert.ok(Number.isNaN(Convert.parseInput("abc")));
  assert.equal(Convert.format(0), "0");
  assert.equal(Convert.format(2.5), "2.5");
  assert.equal(Convert.format(1e-7), "1e-7");
  assert.equal(Convert.format(1.25e9), "1.25e9");
  assert.equal(Convert.format(NaN), "—");
});

test("convert normalizeState validates units, caps huge values, and keeps zero", () => {
  const bad = Convert.normalizeState(
    { category: "nope", from: "x", to: "y", value: "9" },
    { category: "length", from: "m", to: "ft", value: "1" }
  );
  assert.deepEqual(bad, { category: "length", from: "m", to: "ft", value: "9" });

  const huge = "9".repeat(200);
  const capped = Convert.normalizeState({ category: "length", from: "m", to: "ft", value: huge });
  assert.equal(capped.value.length, Convert.MAX_VALUE_CHARS);

  const zero = Convert.normalizeState({ category: "temperature", from: "C", to: "F", value: 0 });
  assert.equal(zero.value, "0");
  assert.equal(zero.category, "temperature");
});

test("convert shortUnit formats compact LCD symbols", () => {
  assert.equal(Convert.shortUnit({ id: "C" }), "°C");
  assert.equal(Convert.shortUnit({ id: "gal_us" }), "gal US");
  assert.equal(Convert.shortUnit({ id: "kmh" }), "km/h");
  assert.equal(Convert.shortUnit({ id: "kg" }), "kg");
  assert.equal(Convert.shortUnit(null), "");
});

test("convert applyConvKey handles digits, fresh seed, sign, EE, backspace, AC, and swap", () => {
  let s = { category: "length", from: "m", to: "ft", value: "100", fresh: true };
  s = Convert.applyConvKey(s, "5");
  assert.equal(s.value, "5");
  assert.equal(s.fresh, false);
  s = Convert.applyConvKey(s, ".");
  s = Convert.applyConvKey(s, ".");
  s = Convert.applyConvKey(s, "2");
  assert.equal(s.value, "5.2");
  s = Convert.applyConvKey(s, "±");
  assert.equal(s.value, "-5.2");
  s = Convert.applyConvKey(s, "±");
  assert.equal(s.value, "5.2");
  s = Convert.applyConvKey(s, "EE");
  s = Convert.applyConvKey(s, "±");
  s = Convert.applyConvKey(s, "3");
  assert.equal(s.value, "5.2e-3");
  s = Convert.applyConvKey(s, ".");
  assert.equal(s.value, "5.2e-3");
  s = Convert.applyConvKey(s, "C");
  assert.equal(s.value, "5.2e-");
  s = Convert.applyConvKey(s, "AC");
  assert.equal(s.value, "0");
  assert.equal(s.fresh, true);
  s = Convert.applyConvKey(s, "±");
  s = Convert.applyConvKey(s, "4");
  s = Convert.applyConvKey(s, "0");
  assert.equal(s.value, "-40");

  let sw = { category: "length", from: "m", to: "ft", value: "1", fresh: true };
  sw = Convert.applyConvKey(sw, "swap");
  assert.equal(sw.from, "ft");
  assert.equal(sw.to, "m");
  assert.equal(sw.fresh, true);
  sw = Convert.applyConvKey(sw, "swap");
  assert.equal(sw.from, "m");
  assert.equal(sw.to, "ft");
  assert.ok(Math.abs(Convert.parseInput(sw.value) - 1) < 1e-5);
});

test("convert same-unit conversion is exact with no float drift or overflow", () => {
  assert.equal(Convert.convert("temperature", 0.0001, "C", "C"), 0.0001);
  assert.equal(Convert.convert("temperature", -40, "F", "F"), -40);
  assert.equal(Convert.convert("length", 1e307, "km", "km"), 1e307);
  assert.ok(Number.isNaN(Convert.convert("temperature", 1, "nope", "nope")));
  assert.ok(Number.isNaN(Convert.convert("length", 1, "nope", "nope")));
});

test("convert applyConvKey handles fresh minus, fresh backspace, fresh EE, char limit, and bad swap", () => {
  /* Keyboard '-' on fresh value starts a negative number instead of negating default '1'. */
  let k = { category: "temperature", from: "C", to: "F", value: "1", fresh: true };
  k = Convert.applyConvKey(k, "-");
  assert.equal(k.value, "-");
  assert.equal(k.fresh, false);
  k = Convert.applyConvKey(k, "4");
  k = Convert.applyConvKey(k, "0");
  assert.equal(k.value, "-40");

  /* Keypad '±' on fresh seeded value negates that value. */
  let seeded = { category: "temperature", from: "C", to: "F", value: "100", fresh: true };
  seeded = Convert.applyConvKey(seeded, "±");
  assert.equal(seeded.value, "-100");
  assert.equal(seeded.fresh, false);

  /* Backspace 'C' deletes one character even when fresh is true. */
  let bs = { category: "length", from: "m", to: "ft", value: "12345", fresh: true };
  bs = Convert.applyConvKey(bs, "C");
  assert.equal(bs.value, "1234");
  assert.equal(bs.fresh, false);
  let bsOne = { category: "length", from: "m", to: "ft", value: "5", fresh: true };
  bsOne = Convert.applyConvKey(bsOne, "C");
  assert.equal(bsOne.value, "0");
  assert.equal(bsOne.fresh, true);

  /* EE on a fresh scientific-notation value starts a new 1e entry. */
  let ee = { category: "length", from: "m", to: "nm", value: "1e-6", fresh: true };
  ee = Convert.applyConvKey(ee, "EE");
  assert.equal(ee.value, "1e");
  assert.equal(ee.fresh, false);

  /* 64-char limit is enforced across digits, dot, sign, and EE. */
  let full = { category: "length", from: "m", to: "ft", value: "9".repeat(Convert.MAX_VALUE_CHARS), fresh: false };
  assert.equal(Convert.applyConvKey(full, "1").value.length, Convert.MAX_VALUE_CHARS);
  assert.equal(Convert.applyConvKey(full, ".").value.length, Convert.MAX_VALUE_CHARS);
  assert.equal(Convert.applyConvKey(full, "±").value.length, Convert.MAX_VALUE_CHARS);
  assert.equal(Convert.applyConvKey(full, "EE").value.length, Convert.MAX_VALUE_CHARS);

  /* Swap keeps value safely when input is incomplete or conversion overflows. */
  const inc = Convert.applyConvKey({ category: "length", from: "m", to: "ft", value: "1e", fresh: false }, "swap");
  assert.equal(inc.value, "1e");
  assert.equal(inc.from, "ft");
  assert.equal(inc.to, "m");
  const ovf = Convert.applyConvKey({ category: "length", from: "km", to: "nm", value: "1e308", fresh: false }, "swap");
  assert.equal(ovf.value, "1e308");
  assert.equal(ovf.from, "nm");
  assert.equal(ovf.to, "km");
});

test("manual converter examples match Convert output", () => {
  const convSec = Manual.SECTIONS.find((s) => s.id === "convert");
  assert.ok(convSec);
  const results = convSec.items.flatMap((it) => (it.examples || []).map((ex) => ex.result));
  assert.ok(results.includes(`${Convert.format(Convert.convert("length", 100, "km", "mi"))} ${Convert.shortUnit("mi")}`));
  assert.ok(results.includes(`${Convert.format(Convert.convert("temperature", 100, "C", "F"))} ${Convert.shortUnit("F")}`));
  assert.ok(results.includes(`${Convert.format(Convert.convert("data", 1, "GB", "MB"))} ${Convert.shortUnit("MB")}`));
  assert.ok(results.includes(Calc.format(Convert.convert("length", 60, "mi", "km"))));
});
