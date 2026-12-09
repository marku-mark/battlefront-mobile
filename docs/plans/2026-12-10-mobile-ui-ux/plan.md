# Battlefront mobile UI and UX

Refine the existing Expo customer app using Battlefront's identity and five navigation tabs. The existing Laravel API and business rules supply the data. The approved plan is scoped to Battlefront Mobile. The Battlefront Capstone repository provides project scope and API context.

- P1. Make search, authentication, account and address forms, checkout, PC Builder, product reviews, and order returns adjust to the keyboard. Keep the focused field, validation, and relevant actions reachable. Preserve drafts and scroll context. Use purpose-specific keyboards, autofill, and platform dismissal behavior. Apply keyboard insets once per surface.
- P2. Preserve the launcher icon, placement, and route offsets. Resize the open chat window above the keyboard using the measured modal bounds. Keep the composer and Send visible, put quick questions in scrollable content when space is limited, and preserve transcript position, draft, and chat behavior.
- P3. Standardize existing Ionicons for navigation and common actions. Add accessible labels and states, keep tab labels, and use 48-unit targets for icon controls.
- P4. Refine hierarchy and feedback across the existing customer routes using shared theme tokens and components. Verify both themes, accessible contrast, and reflow for narrow screens and enlarged text. Keep prices and totals server-authoritative.
- P5. Run the existing mobile tests, typecheck, and regression coverage for chat sizing. Verify the device matrix for keyboard, chat, tabs, accessibility, and commerce journeys. Capture before-and-after evidence and hand the result over for human review.
