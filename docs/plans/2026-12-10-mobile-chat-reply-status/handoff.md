# Mobile chatbot reply status handoff

## Pending acceptance

- [ ] P1. On Android and iOS, open chat and send a message while the keyboard is visible. With a reply taking longer than eight seconds, expect pulsing dots and "Support is replying" above the composer to change to "Still waiting for a reply". Close and reopen during the same request and expect the extended status immediately. Enable Reduce Motion and expect static dots in the same layout.
- [ ] P2. With VoiceOver and TalkBack, check a fast reply, slow reply, retry, timeout and reset. Expect no waiting announcement for replies under 450 ms, one waiting announcement for longer requests, no focus shift, and no status left after settlement. Scroll up during a slow reply and verify the reading position is preserved.
- [ ] P3. Record Android and iOS device results and complete human review.

## Completed verification

- npm.cmd test passed all 170 tests, including request timestamp clearing on success and timeout.
- node node_modules/typescript/bin/tsc --noEmit passed.
- Expo exported Android and iOS bundles successfully.
- git diff --check passed and git diff --exit-code -- app/_layout.tsx confirmed the launcher source matched the baseline.
- graphify update . completed.
