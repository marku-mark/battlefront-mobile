# Upgrade Battlefront Mobile to Expo SDK 58

- P1. Install stable Expo SDK 58 and align managed dependencies and the lockfile with the SDK's versions. Preserve the existing Expo Router and NativeWind stack.
- P2. Migrate application code for React Native 0.88 compatibility and give SDK 58 its own OTA runtime under the existing app-version policy. Preserve the launcher and existing mobile behavior.
- P3. Run dependency validation, Expo Doctor, TypeScript, mobile tests, and Android and iOS bundle exports. Rebuild and check the native app on both platforms before release.
