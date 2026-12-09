# Implementation handoff

The Expo implementation is in the mobile working tree for human review. The root launcher component and native keyboard setting match their starting state. Existing edits to chat, cart, and checkout were retained. The checkout and chat changes in this task are limited to presentation and input handling. No package or API contract changed.

## Pending acceptance

- [ ] P1. On a physical iPhone and Android phone, test search, sign-in and registration, account and address editing, checkout, PC Builder, product reviews, and order returns. Open and dismiss email, numeric, and multiline keyboards. Expect the focused field to stay visible, actions and errors to be reachable, taps to fire once, and drafts and scroll context to survive dismissal.
- [ ] P2. On those phones and a tablet, compare the launcher position with the previous build, then open support and type a multiline draft. Expect only the open window to resize for the keyboard. Header, composer, Send, and shortcuts must remain reachable. In a long conversation, open and close the keyboard while reading an older message and verify scroll position and draft. Verify close, reopen, and Android Back.
- [ ] P3. With VoiceOver and TalkBack, check labels, roles, selected and disabled states, and focus order for the tabs, search and filter actions, wishlist, cart controls, and chat. Expect the five labeled tabs and 48-unit hit areas on the updated icon controls.
- [ ] P4. Compare the existing customer journeys at compact phone and tablet widths, in supported orientations, with Light and Dark, the largest text settings, and Reduce Motion. Expect readable prices and totals, wrapping labels, visible actions, and actionable empty and error states. Take before-and-after screenshots and keyboard recordings.
- [ ] P5. The automated checks below passed. Review the native evidence from P1–P4 and get human approval before closing the task. This workstation has no connected Android emulator or device and no iOS simulator.

## Completed checks

- `npm.cmd test` passed all 168 tests, including the three chat keyboard-layout regressions.
- `node node_modules/typescript/bin/tsc --noEmit` passed.
- `node node_modules/expo/bin/cli export --platform android --platform ios --output-dir <temp-directory>` bundled both platforms successfully.
- `git diff --check` passed. `git diff --exit-code -- app/_layout.tsx app.json` confirmed zero changes in the launcher source and native app configuration.
- The updated muted, primary, and error text tokens met 4.5:1 against the three tested theme surfaces. The input border token met 3:1 on those surfaces in both themes.
- `graphify update .` rebuilt the mobile code graph.
