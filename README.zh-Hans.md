<div align="center">

# 📖 枕书 · Pillowbook

**一个安静、离线优先的个人藏书之家。**

把你拥有的每一本书都登记下来，扫一下条码几秒入库，再以漂亮的分组、排序与主题随意浏览 —— 无需账号，无需云端。

[English](./README.md) · **简体中文**

![platform](https://img.shields.io/badge/平台-Android-3DDC84?logo=android&logoColor=white)
![Expo SDK](https://img.shields.io/badge/Expo-SDK%2056-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.85-61DAFB?logo=react&logoColor=white)
![license](https://img.shields.io/badge/许可-MIT-green)
![version](https://img.shields.io/badge/版本-1.0.0-2E5E4E)

<br />

<img src="./docs/screenshots/01-library.png" alt="书库主页" width="30%" />
&nbsp;
<img src="./docs/screenshots/02-detail.png" alt="书籍详情" width="30%" />
&nbsp;
<img src="./docs/screenshots/08-lookup.png" alt="新增书籍" width="30%" />

<sub>书库主页 · 书籍详情 · 新增书籍</sub>

</div>

---

## ✨ 亮点

<table>
  <tr>
    <td width="33%" valign="top">
      <b>🔒 离线 · 私密</b><br />
      一切都存在手机本地数据库里。无账号、无注册、无需联网。
    </td>
    <td width="33%" valign="top">
      <b>📷 秒速入库</b><br />
      扫条码（相机或图片）或输入 ISBN，自动从 Google Books 抓取书目信息，OpenLibrary 作为后备。
    </td>
    <td width="33%" valign="top">
      <b>🗂️ 随你整理</b><br />
      一书多书架、<b>8 种分组方式</b>、<b>4 种排序</b> —— 一键收合 / 展开，快速找到任何一本书。
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>🎚️ 卡片随心</b><br />
      选择密度 —— 详细、标准、极简，或<b>逐项自定义</b>你的卡片。
    </td>
    <td width="33%" valign="top">
      <b>🌍 10 种语言</b><br />
      English、简体中文、繁體中文、Español、Français、Русский、हिन्दी、ไทย、한국어、日本語，另可跟随系统。
    </td>
    <td width="33%" valign="top">
      <b>🌗 浅色 / 深色</b><br />
      温暖的纸感浅色主题与护眼的深色主题，可跟随系统或固定选择。
    </td>
  </tr>
</table>

此外还有：**JSON 备份与还原**、**导入原版 Book Catalogue 的 CSV 导出**、长按任意字段即可复制、内置可导出的崩溃日志。

---

## 📱 更多截图

| 编辑书籍 | 设置 | 语言 |
|:---:|:---:|:---:|
| ![编辑书籍](./docs/screenshots/04-edit.png) | ![设置](./docs/screenshots/03-settings.png) | ![语言](./docs/screenshots/05-languages.png) |
| **深色 · 书库** | **深色 · 设置** | |
| ![深色书库](./docs/screenshots/07-library-dark.png) | ![深色设置](./docs/screenshots/06-settings-dark.png) | |

---

## 📥 下载

到 [**Releases**](../../releases) 页面下载最新签名 APK，安装到任意 Android 手机（arm64-v8a）。

> 当系统语言为中文时，应用在桌面显示为 **枕书 / 枕書**；否则显示为 **Pillowbook**。

---

## 🛠️ 从源码构建

需要 Node.js、[pnpm](https://pnpm.io/) 与 Android SDK。

```bash
pnpm install              # 安装依赖
npx expo run:android      # 在设备 / 模拟器上构建并启动
pnpm test                 # 运行测试套件
```

构建 release APK：

```bash
npx expo prebuild -p android        # 生成 android/ 工程
cd android && ./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

> 网络受限？追加阿里云镜像 init 脚本：
> `./gradlew assembleRelease --init-script /路径/aliyun-init.gradle`

---

## 🧱 技术栈

- **React Native 0.85** + **Expo SDK 56** + **expo-router**（类型化路由）
- **NativeWind v4**（Tailwind）样式 · **Reanimated 4** 动效
- **expo-sqlite** 本地数据库 · **AsyncStorage** 存设置
- **expo-camera** + **ZXing** 条码扫描 · **i18next** 本地化
- **Jest** + **React Native Testing Library**（53 个测试套件）

---

## 🙏 致谢

枕书是一次现代化、彻底从零重写的项目，灵感来自原版开源的 Android 应用
[**Book Catalogue**](https://github.com/eleybourn/Book-Catalogue)。
它直接支持原版的 CSV 导出格式，老用户可以把整个书库迁移过来。

## 📄 许可

[MIT](./LICENSE)
