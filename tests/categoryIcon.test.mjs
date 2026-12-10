import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getCategoryIcon } from "../src/lib/categoryIcon.ts";

const categories = [
  "Audio Equipment", "Bundles & Packages", "Cables & Adapters", "CCTV & Security",
  "Cleaning & Maintenance Supplies", "Consumer Electronics", "Cooling Components",
  "DIY Electronics & Microcontrollers", "Furniture & Hardware Fixtures", "Graphics Card",
  "Laptop Bags & Stands", "Laptops & Desktops", "Monitor", "Motherboard", "Networking",
  "Office & Packaging Supplies", "PC Case", "Peripherals", "Power Accessories", "Power Supply",
  "Printer", "Processor", "RAM", "Service", "Solar & Lighting Products", "Storage",
  "Vending & Coin-Op Machine Parts",
];

test("the current catalog has one distinct, supported glyph per category", () => {
  const glyphMap = JSON.parse(readFileSync(new URL(
    "../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json",
    import.meta.url,
  ), "utf8"));
  const icons = categories.map((category) => {
    const icon = getCategoryIcon(category);
    assert.ok(icon && Object.hasOwn(glyphMap, icon), category);
    return glyphMap[icon];
  });
  assert.equal(new Set(icons).size, categories.length);
  assert.equal(getCategoryIcon("Graphics Card"), "expansion-card");
  assert.equal(getCategoryIcon("Processor"), "cpu-64-bit");
  assert.equal(getCategoryIcon("RAM"), "memory");
});

test("category lookups normalize punctuation and new categories have no borrowed icon", () => {
  assert.equal(getCategoryIcon("  Vending and Coin Op Machine Parts  "), "cash-register");
  assert.equal(getCategoryIcon("Unmapped category"), undefined);
});
