# Native Buy now and Clear cart handoff

## Pending acceptance

- [ ] P2. On Android and iOS against the updated Laravel API, tap Buy now while signed out. Expect the same account sheet as Add to cart. Dismiss the sheet to cancel, then try again and sign in. Expect checkout with the selected product and quantity. Repeat while signed in with a different quantity of the same product already in the cart. Expect the direct order to leave that cart line unchanged.
- [ ] P2. In a populated cart on Android and iOS, tap Clear cart. Expect the system alert. Tap Cancel and verify every item remains, then confirm and verify the cart and badge are empty.
- [ ] P3. Capture the device results and complete human review.

## Completed verification

- P1. The authenticated Laravel checkout API accepts expiring, customer-bound Buy now selections for preview, quoting, and placement. Tested existing cart retention and duplicate submission protection.
- php vendor/pestphp/pest/bin/pest --parallel --processes=4 tests/Feature/Api/V1/MobileCheckoutTest.php passed 28 tests.
- php vendor/pestphp/pest/bin/pest --parallel --processes=4 tests/Feature/DirectPurchaseTest.php passed 11 tests.
- vendor/bin/pint --dirty --format agent passed.
- npm.cmd test passed 170 tests and node node_modules/typescript/bin/tsc --noEmit passed.
- node node_modules/expo/bin/cli export --platform android --platform ios --output-dir <temporary-directory> passed for both platforms. Both graph indexes were refreshed.
