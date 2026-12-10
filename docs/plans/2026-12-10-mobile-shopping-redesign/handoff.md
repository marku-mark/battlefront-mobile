# Implementation handoff

P1–P4 are implemented. The app has labeled tabs, stable category icons, a bounded Home preview, a focused Shop layout, and reflowed Cart rows. The existing route structure, theme, chat launcher and Laravel API contracts are preserved. Explicit Browse all products actions clear Shop filters. Returning from product details restores Shop state.

## Pending acceptance

- [ ] P1. On Android and iPhone, use TalkBack and VoiceOver to read all five tabs, both tab states, the cart badge, and icon controls. Expect labels to describe the action and changed states to be announced. Tap adjacent targets and check enlarged text.
- [ ] P2. Open Home with deals, without deals and with an unavailable catalog. Expect at most six preview products, an actionable Browse all products link and visible retry when loading fails. Verify category shortcuts, recommendations, recent products and Builder links.
- [ ] P3. From Home, open search and a category shortcut. Apply filters and sort, open details, then go back. Expect query, filters, sort and scroll to persist. Use Browse all products and expect the unfiltered catalog. Open both Shopping tools destinations and test keyboard dismissal.
- [ ] P4. Test Cart with guests, signed-in customers, long product and option names, a grouped build and a selected stock conflict. Expect one primary action in the empty state, wrapping item text, reachable quantity and item actions, selected subtotal, and existing checkout eligibility.
- [ ] P5. Capture before-and-after Home, Shop and Cart screenshots at 320, 360 and 390 logical units and a tablet. Verify light and dark themes, enlarged text, keyboard and screen-reader use on native devices. Expect no overlap or clipped actions. Obtain developer review. This workstation has no available Android or iOS test device.

## Automated checks

- `npm.cmd test` passed all 173 tests.
- `node node_modules/typescript/bin/tsc --noEmit` passed.
- `git diff --check` passed. All selected Ionicons names exist in the installed glyph map.
- `graphify update .` completed after the final navigation fix.
- `node node_modules/expo/bin/cli export --platform android --platform ios --output-dir <temporary-directory>` passed for both platforms after the final navigation fix.

- [ ] P6. On Android and iPhone, select multiple units on a Shop card and check that the plus control stops at the displayed stock. Check that unknown stock disables both purchase actions. Verify Add to cart updates the cart and Buy now opens checkout with only the selected product and quantity, including after guest sign-in. Tap Save for later and Remove from wishlist on the same cart row and verify the item stays in the cart. The full 173-test suite and TypeScript passed. The final targeted run covered stock, order submission, and the cart wishlist toggle with 25 passing tests.

P6 final verification passed with 173 tests, TypeScript, and Android and iOS Expo exports. Native acceptance remains open.

- [ ] P7. On Android and iPhone, open Home and Shop in both themes, scroll the category controls and open the Shop filter sheet. Expect each of the 27 catalog categories to display its own recognizable glyph consistently, with a visible label. On Home preview, recommendations, recently viewed and Shop cards, expect a separate wishlist heart, outlined Add to cart and filled Buy now. Verify tap targets, stock-limited quantity, guest sign-in and checkout on a compact device and with enlarged text. Automated verification passed with 173 tests, TypeScript, distinct rendered glyph codes for all 27 categories, and Android and iOS Expo exports.

- [ ] P8. On Android and iPhone at compact widths and with enlarged text, scroll Home and Shop category controls. Expect consistent icon and label alignment as long names wrap. On a product card on each tab, expect a labeled Wishlist toggle, compact side-by-side Add to cart and Buy now with 48-unit tap areas, and a count without a separate stock status. Verify the count for positive, zero, and unknown inventory. TypeScript, all 173 tests, git diff checks, and Android and iOS Expo exports passed. Native visual acceptance remains open.

- [ ] P9. On Android and iPhone, open a Home and a Shop card with at least two units in stock. Tap Qty, use the stepper and the 1 and Max shortcuts, and confirm the chosen quantity is visible after collapse and is sent through both purchase actions. Verify Wishlist switches to Saved and back, zero and unknown inventory disable purchases, and quantity controls do not leak between recycled cards. Automated verification passed with 174 tests, TypeScript, git diff checks, and Android and iOS Expo exports. Native visual and accessibility acceptance remains open.

- [ ] P10. Verify the redesigned footer and quantity editor on Android and iOS, in light and dark appearance and with enlarged text. Expect the stock count and Wishlist on one row, Qty and Add to cart in a shared bar, and a separate full-width Buy now. Chrome fixture previews were visually checked for Home and Shop at 320 and 390 CSS pixels. All four controls measured at least 48 pixels in both dimensions, and Max selected the fixture stock count on both screens at both widths. Fixed Shop web preview initialization when Keyboard.metrics is unavailable. TypeScript, all 174 tests, git diff checks, and Android and iOS Expo exports passed.

- [ ] P11. On an Android phone and an iPhone, compare neighboring cards with short and long names, check wishlist and Add feedback, and change the quantity before checkout. Expect aligned action rows, clear states and the correct product subtotal. Chrome fixture checks passed for both tabs at 320 and 390 pixels, including aligned purchase rows at 390 pixels, 48-pixel targets, Max, subtotal, and wishlist toggling. All 174 tests, TypeScript, git diff checks, and Android and iOS Expo exports passed. Native phone review remains open.

- [ ] P12. On Android and iPhone, verify the inline cart glyph and Add label, the inline arrow and Buy now label, and both purchase actions in light and dark modes. Chrome fixture checks passed on Home and Shop at 320 and 390 pixels for inline icons, 48-pixel hit areas, quantity, subtotal and wishlist. Add and Buy now both opened the correct guest sign-in prompt. TypeScript, 174 tests, git diff checks, and Android and iOS Expo exports passed. Native phone verification remains open.
