import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

test("catalog quantity shortcuts set one or the current stock limit and collapse the controls", () => {
  const path = new URL("../src/components/sections/ProductCard.tsx", import.meta.url);
  const source = ts.createSourceFile(path.pathname, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  assert.deepEqual(source.parseDiagnostics, []);

  let shortcuts;
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const { expression, name } = node.expression;
      if (name.text === "map" && ts.isArrayLiteralExpression(expression) &&
          expression.elements.some((option) => option.getText(source).includes('"Max"'))) {
        shortcuts = node;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(shortcuts, "the card renders a Max quantity shortcut");

  const selected = [];
  const expanded = [];
  const stock = { maxQuantity: 14 };
  const buttons = runInNewContext(ts.transpile(`globalThis.buttons = ${shortcuts.getText(source)}`, {
    jsx: ts.JsxEmit.React,
    target: ts.ScriptTarget.ESNext,
  }) + "\nbuttons", {
    React: { createElement: (_type, props) => props },
    Pressable: "Pressable",
    Text: "Text",
    product: { name: "Memory kit" },
    stock,
    selectedQuantity: 2,
    setQuantity: (quantity) => selected.push(quantity),
    setQuantityExpanded: (value) => expanded.push(value),
  });

  buttons[1].onPress();
  buttons[0].onPress();
  assert.deepEqual(selected, [14, 1]);
  assert.deepEqual(expanded, [false, false]);
});
