import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

test("cart Save for later toggles wishlist membership without changing the cart line", () => {
  const path = new URL("../app/(tabs)/cart.tsx", import.meta.url);
  const source = ts.createSourceFile(path.pathname, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  assert.deepEqual(source.parseDiagnostics, []);
  let pressHandler;
  function visit(node) {
    if (ts.isJsxOpeningElement(node) && node.tagName.getText(source) === "Pressable") {
      const attributes = node.attributes.properties.filter(ts.isJsxAttribute);
      const label = attributes.find((attribute) => attribute.name.getText(source) === "accessibilityLabel");
      if (label?.initializer?.getText(source).includes("for later")) {
        pressHandler = attributes.find((attribute) => attribute.name.getText(source) === "onPress")?.initializer?.expression;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(pressHandler, "Save for later has a press handler");

  const saved = new Set();
  const cart = [{ product: { id: "42" }, quantity: 2 }];
  const { product } = cart[0];
  const press = runInNewContext("(" + pressHandler.getText(source) + ")", {
    product, buildGroup: null,
    toggleWishlist: (id) => saved.has(id) ? saved.delete(id) : saved.add(id),
    runAction: (action, succeeded) => { action(); succeeded(); },
    removeItem: () => { cart.pop(); },
    rowKey: "cart:5",
    variant: null,
    showToast: () => {},
  });
  press();
  assert.deepEqual([...saved], ["42"]);
  press();
  assert.deepEqual([...saved], []);
  assert.deepEqual(cart, [{ product: { id: "42" }, quantity: 2 }]);
});
