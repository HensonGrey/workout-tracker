# Building an APK for personal use

**Draft, 29-12-2026.** Nothing here has been run yet. The goal is an installable Android app, downloadable from this repo's GitHub Releases, with no app store involved.

An APK is Android only. An iPhone can't install one.

## Short version

1. Export the workouts already logged in Expo Go (see the next section).
2. Add an app ID to `app.json` and create `eas.json`.
3. Build the APK on Expo's servers with a free Expo account.
4. Attach the APK to a GitHub Release, and install it from there on the phone.

The app doesn't need the PC or a dev server once it's installed. All data stays on the phone, as it does now.

## Before the first build

### Move the workouts over from Expo Go

The APK is a separate app with its own empty database. To keep what you logged in Expo Go:

1. In Expo Go, open the app, then the three-dot menu on Home, **Backup**, **Export data**. The file is saved to the phone's Downloads folder.
2. In the installed app, open **Backup**, **Import data**, and pick that file.

Build the APK from the same version of the code that made the backup: a backup only opens in an app with the same database version. Keep the file out of this repo, which is public.

### Choose the app ID, once

Android identifies an app by its ID. If the ID changes later, Android treats it as a different app with an empty database. Suggested: `com.hensongrey.workouttracker`.

### Things to tidy (optional)

- The icon and splash screen are still Expo's defaults (`assets/images`).
- The name under the icon will be `workout-tracker`. Change `expo.name` in `app.json` for something nicer, such as `Workout Tracker`. Leave `slug` as it is.
- `README.md` is still the Expo starter text, and it's the first thing people see on GitHub.
- `src/app/explore.tsx` and other starter files are still in the app (step 13 in the plan).
- `npx expo-doctor` lists 14 packages slightly behind the installed SDK. Run `npx expo install --fix`, then the tests, and try the app in Expo Go before building.

## Settings to add

In `app.json`, inside `expo.android`:

```json
"package": "com.hensongrey.workouttracker"
```

A new `eas.json` in the project root:

```json
{
  "cli": { "appVersionSource": "remote" },
  "build": {
    "production": {
      "autoIncrement": true,
      "android": { "buildType": "apk" }
    }
  }
}
```

- `buildType: apk` matters: the default is an `.aab` file, which only works through Google Play.
- `autoIncrement` raises Android's internal version number on every build, so each one installs over the last.

## Build

You need a free account from [expo.dev](https://expo.dev/signup). The free plan lists 15 Android builds a month, in a slower queue, and can't run up charges.

```powershell
npx eas-cli@latest login
```

```powershell
npx eas-cli@latest build --platform android --profile production
```

The first run asks to create the project on Expo, which adds a project ID to `app.json`. Commit that; it isn't a secret. It also offers to create a signing key: say yes. When the build is done, it prints a link to download the APK.

### Back up the signing key

Android only installs an update signed with the same key as the installed app. If the key is lost, the only way forward is to uninstall, which deletes the workouts unless you exported them.

Expo stores the key. Download a copy too:

```powershell
npx eas-cli@latest credentials --platform android
```

Choose **credentials.json**, then **Download credentials from EAS to credentials.json**. Move both `credentials.json` and the `.jks` file somewhere private, outside this folder. **This repo is public, and `.gitignore` covers the `.jks` file but not `credentials.json`, which holds the passwords.** Add `credentials.json` to `.gitignore` before downloading.

## Put it on GitHub

Attach the APK to a Release instead of committing it, so the repo stays small. Releases on a public repo can be downloaded by anyone. The APK holds the app only, none of your workouts.

Merge `core-tracker` into `master` and push first, so the release matches the code. Then:

```powershell
gh release create v1.0.0 "C:\path\to\workout-tracker.apk" --target master --title "v1.0.0" --notes "First installable version"
```

## Install on the phone

1. Open the repo's Releases page on the phone and download the APK.
2. Open the file. Android asks to allow installs from the browser; allow it.
3. Play Protect may warn that it doesn't know the app. That's expected for an app from outside the store.

### Google's new rules for apps from outside the store

Google is starting to require that apps come from a registered developer. It began on 30-09-2026 in Brazil, Indonesia, Singapore and Thailand, for participating stores. Google says it will expand to all apps worldwide in "2027 and beyond", so an install from GitHub may get harder. Any one of these is enough:

- **Install over USB with `adb`.** Google says this needs no registration. `adb` is already on this PC.
- **Turn on Android's "advanced flow"** on the phone. It's a one-time setup that allows unregistered apps and includes a one-day wait.
- **Register a free "limited distribution" account.** It's meant for hobbyists, covers a small number of devices you approve, and needs a legal name and address but no ID.

Nothing to do now. Check again if an install is blocked.

## Releasing an update

1. Raise `expo.version` in `app.json` (for example to `1.1.0`), commit and push.
2. Run the build command again.
3. Create a new GitHub Release with the new APK.
4. Install it over the old app. **Don't uninstall first: that deletes the workouts.**

The phone doesn't update by itself. Expo Go keeps working for development next to the installed app.

## Without an Expo account

The APK can also be built on this PC, which already has Android Studio and most of what's needed (the Android 37 platform is missing). You'd make and look after the signing key yourself, and set up signing again whenever the generated `android/` folder is recreated. It's more work for the same APK, so it's the fallback.

## Sources

- [Build APKs](https://docs.expo.dev/build-reference/apk/), [app versions](https://docs.expo.dev/build-reference/app-versions/), [credentials](https://docs.expo.dev/app-signing/app-credentials/), [local release builds](https://docs.expo.dev/guides/local-app-production/) and [pricing](https://expo.dev/pricing) (Expo)
- [Developer verification](https://developer.android.com/developer-verification), its [FAQ](https://developer.android.com/developer-verification/guides/faq), [limited distribution](https://developer.android.com/developer-verification/guides/limited-distribution) and the [advanced flow](https://android-developers.googleblog.com/2026/03/android-developer-verification.html) (Google)
