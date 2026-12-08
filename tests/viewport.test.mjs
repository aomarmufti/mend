import assert from "node:assert/strict";
import { fitView, toView, viewAspect, FULL_VIEW, MIN_VISIBLE } from "../src/components/coach/viewport.ts";

let n = 0;
const t = (name, fn) => { fn(); n++; };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

t("portrait stream on a tall phone crops the sides", () => {
  const { fit, view } = fitView(720, 1280, 390, 844);
  assert.equal(fit, "cover");
  const f = (390 / 844) / (720 / 1280);
  near(view.x1 - view.x0, f);
  near(view.x0, (1 - f) / 2);
  assert.equal(view.y0, 0);
  assert.equal(view.y1, 1);
});

t("landscape stream on a wide phone crops top and bottom", () => {
  const { fit, view } = fitView(1280, 720, 844, 390);
  assert.equal(fit, "cover");
  near(view.y1 - view.y0, (1280 / 720) / (844 / 390));
  assert.equal(view.x0, 0);
});

t("landscape webcam in a portrait window letterboxes", () => {
  const { fit, view } = fitView(1280, 720, 390, 844);
  assert.equal(fit, "contain");
  assert.deepEqual(view, FULL_VIEW);
});

t("just above the limit still covers", () => {
  const { fit } = fitView(1000, 1000, MIN_VISIBLE * 1000 + 1, 1000);
  assert.equal(fit, "cover");
});

t("same aspect is the full frame", () => {
  assert.deepEqual(fitView(1280, 720, 1280, 720).view, FULL_VIEW);
});

t("no size yet is the full frame", () => {
  assert.deepEqual(fitView(0, 0, 390, 844).view, FULL_VIEW);
});

t("toView maps the visible edges to 0 and 1, and off-screen points outside", () => {
  const v = { x0: 0.1, y0: 0, x1: 0.9, y1: 1 };
  const out = toView([{ x: 0.1, y: 0.5, visibility: 0.9 }, { x: 0.9, y: 0.2 }, { x: 0.05, y: 0.5 }], v);
  near(out[0].x, 0);
  near(out[1].x, 1);
  assert.ok(out[2].x < 0);
  assert.equal(out[0].visibility, 0.9);
  near(out[0].y, 0.5);
});

t("toView leaves the full view untouched", () => {
  const lm = [{ x: 0.3, y: 0.4 }];
  assert.equal(toView(lm, FULL_VIEW), lm);
  assert.equal(toView(null, { x0: 0.1, y0: 0, x1: 0.9, y1: 1 }), null);
});

t("viewAspect is the on-screen shape", () => {
  const { view } = fitView(720, 1280, 390, 844);
  near(viewAspect(720 / 1280, view), 390 / 844);
});

console.log(`viewport: ${n} passed`);
