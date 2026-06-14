<div align="center">

# 📖 Pillowbook · 枕書

**A calm, offline-first home for your personal library.**

Catalogue every book you own, scan a barcode to add one in seconds, and browse it all — beautifully grouped, sorted, and themed — with zero accounts and zero cloud.

**English** · [简体中文](./README.zh-Hans.md)

![platform](https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white)
![Expo SDK](https://img.shields.io/badge/Expo-SDK%2056-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.85-61DAFB?logo=react&logoColor=white)
![license](https://img.shields.io/badge/license-MIT-green)
![version](https://img.shields.io/badge/version-1.0.0-2E5E4E)

<br />

<img src="./docs/screenshots/01-library.png" alt="Library home" width="30%" />
&nbsp;
<img src="./docs/screenshots/02-detail.png" alt="Book detail" width="30%" />
&nbsp;
<img src="./docs/screenshots/08-lookup.png" alt="Add a book" width="30%" />

<sub>Home library · Book detail · Add a book</sub>

</div>

---

## ✨ Highlights

<table>
  <tr>
    <td width="33%" valign="top">
      <b>🔒 Offline &amp; private</b><br />
      Everything lives in a local database on your phone. No account, no sign-up, no network required.
    </td>
    <td width="33%" valign="top">
      <b>📷 Add in seconds</b><br />
      Scan a barcode (camera or photo) or type an ISBN. Details are fetched from Google Books, with OpenLibrary as a fallback.
    </td>
    <td width="33%" valign="top">
      <b>🗂️ Organise your way</b><br />
      Multi-shelf membership, <b>8 grouping modes</b>, and <b>4 sort orders</b> — collapse, expand, and find any book fast.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>🎚️ Cards your size</b><br />
      Pick a density — Detailed, Standard, Minimal — or <b>build your own</b> card field-by-field.
    </td>
    <td width="33%" valign="top">
      <b>🌍 10 languages</b><br />
      English, 简体中文, 繁體中文, Español, Français, Русский, हिन्दी, ไทย, 한국어, 日本語 — plus follow-system.
    </td>
    <td width="33%" valign="top">
      <b>🌗 Light &amp; dark</b><br />
      A warm paper light theme and a restful dark theme, following the system or fixed to your choice.
    </td>
  </tr>
</table>

Plus: **JSON backup & restore**, **import from the original Book Catalogue CSV export**, long-press any field to copy, and a built-in crash log you can export.

---

## 📱 More screenshots

| Edit a book | Settings | Languages |
|:---:|:---:|:---:|
| ![Edit book](./docs/screenshots/04-edit.png) | ![Settings](./docs/screenshots/03-settings.png) | ![Languages](./docs/screenshots/05-languages.png) |
| **Dark · Library** | **Dark · Settings** | |
| ![Dark library](./docs/screenshots/07-library-dark.png) | ![Dark settings](./docs/screenshots/06-settings-dark.png) | |

---

## 📥 Download

Grab the latest signed APK from the [**Releases**](../../releases) page and install it on any Android phone (arm64-v8a).

> When your system language is Chinese, the app appears on your home screen as **枕书 / 枕書**; otherwise as **Pillowbook**.

---

## 🛠️ Build from source

Requires Node.js, [pnpm](https://pnpm.io/), and the Android SDK.

```bash
pnpm install              # install dependencies
npx expo run:android      # build & launch on a device/emulator
pnpm test                 # run the test suite
```

Build a release APK:

```bash
npx expo prebuild -p android        # generate the android/ project
cd android && ./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

> Behind a restricted network? Pass an Aliyun mirror init script:
> `./gradlew assembleRelease --init-script /path/to/aliyun-init.gradle`

---

## 🧱 Tech stack

- **React Native 0.85** on **Expo SDK 56** with **expo-router** (typed routes)
- **NativeWind v4** (Tailwind) for styling · **Reanimated 4** for motion
- **expo-sqlite** local database · **AsyncStorage** for settings
- **expo-camera** + **ZXing** barcode scanning · **i18next** for localisation
- **Jest** + **React Native Testing Library** (53 test suites)

---

## 🙏 Credits

Pillowbook is a modern, ground-up rewrite inspired by the original open-source
[**Book Catalogue**](https://github.com/eleybourn/Book-Catalogue) for Android.
Its CSV export format is supported directly, so longtime users can bring their
whole library across.

## 📄 License

[MIT](./LICENSE)
