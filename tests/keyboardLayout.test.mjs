import assert from "node:assert/strict";
import test from "node:test";
import { getChatPanelLayout, keyboardOverlap } from "../src/lib/keyboardLayout.ts";

const phone = { width: 390, windowHeight: 844, top: 47, right: 0, bottom: 34, left: 0 };

test("the closed keyboard preserves the chat width, normal height, and bottom safe area", () => {
  assert.deepEqual(getChatPanelLayout({ ...phone, viewportHeight: 844, overlap: keyboardOverlap(844, null), keyboardOpen: false }), {
    width: 358, height: 633, marginBottom: 8, paddingBottom: 34, compactHeight: false,
  });
});

test("Android window resize and an overlapping keyboard result in the same available chat height", () => {
  const resized = getChatPanelLayout({ ...phone, viewportHeight: 495, overlap: keyboardOverlap(515, 515), keyboardOpen: true });
  const overlaid = getChatPanelLayout({ ...phone, viewportHeight: 824, overlap: keyboardOverlap(844, 515), keyboardOpen: true });
  assert.equal(resized.height, 432);
  assert.equal(overlaid.height, resized.height);
  assert.equal(resized.marginBottom, 8);
  assert.equal(overlaid.marginBottom, 337);
  assert.equal(overlaid.paddingBottom, 8);
});

test("short landscape windows compact the chat and tablets retain the panel caps", () => {
  const landscape = getChatPanelLayout({ ...phone, width: 844, windowHeight: 390, viewportHeight: 390, overlap: 190, keyboardOpen: true, top: 0, left: 47, right: 47 });
  assert.equal(landscape.compactHeight, true);
  assert.equal(landscape.height, 184);
  const tablet = getChatPanelLayout({ ...phone, width: 1024, windowHeight: 1200, viewportHeight: 1200, overlap: 300, keyboardOpen: true });
  assert.equal(tablet.width, 520);
  assert.equal(tablet.height, 640);
});
