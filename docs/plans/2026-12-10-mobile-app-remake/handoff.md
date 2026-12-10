# Battlefront mobile app remake handoff

The redesign is implemented in the Battlefront Mobile working tree. Native device acceptance and developer review are pending. No connected Android or iOS test device was available in this environment.

## Pending acceptance

- [ ] P1. On a physical Android phone, iPhone and tablet, review the five labeled tabs, Light and Dark themes, landscape where supported, narrow screens and enlarged text. Expect controls to remain readable and reachable. Compare the launcher with the baseline in tab and stack routes, including with a keyboard open. Expect identical coordinates and unobstructed primary actions.
- [ ] P2. Open Shop from Home search and a category shortcut. Type continuously through several debounced requests, apply and remove filters, sort, compare products, and return from details. Expect search focus during typing, correct API result count, retained filter/sort/scroll state, and only stock status in the product presentation. Verify a saved product can be opened and removed from Wishlist.
- [ ] P3. Run the mobile integration checklist in the Battlefront Capstone docs. Include email verification, profile/address edits, shared and saved builds, grouped cart selection, delivery and pickup, checkout validation, return from provider payment, order recovery and returns, notification navigation, and branch links. Expect existing server-authoritative totals and eligibility and preserved form values. Test only with approved test accounts and test payments.
- [ ] P4. With VoiceOver and TalkBack, send a normal message, quick question and structured choice. Test fast replies, slow replies, timeout, 429, close/reopen, reset and account change while pending. Expect a single waiting announcement, no focus jump, static text under Reduce Motion, no forced scroll while reading older messages, and the status to disappear when its request settles.
- [ ] P5. Capture before-and-after device screenshots or recordings for Home, Shop, product detail, checkout and chat. Review them with the developer and record approval before marking device acceptance complete.

## Completed checks

- npm.cmd test passed 169 tests.
- node node_modules/typescript/bin/tsc --noEmit passed.
- node node_modules/expo/bin/cli export --platform android --platform ios --output-dir <temporary-directory> completed for both platforms.
- git diff --check passed. A targeted git diff confirmed no edits to the chatbot launcher source, app configuration, brand assets, theme configuration or package manifests.
- The checked theme pairs passed 4.5:1 for text and 3:1 for control boundaries. The new storefront and comparison Ionicons exist in the installed package.
- graphify update . completed for the final code.
