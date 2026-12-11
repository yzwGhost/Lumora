# Lumora Logo Kit v1.0

基于已选定的第二批第一排第一个概念稿。L 字母与叠放照片、日落渐变、圆形太阳和山峰构成统一标识。采用人工 SVG 重绘，不是原始生成图的逐像素复刻；为缩放与工程使用，边缘、渐变、山峰和字标进行了轻微规范化。原始参考裁切见 06_Reference。

## 文件目录
- 01_Vector：SVG 母版，独立图标、横版、竖版和纯字标，各含标准色、深色背景适配、单色黑、单色白。字标已转路径，无需安装字体。
- 02_PNG：对应透明背景 PNG，多尺寸；文件名末尾为宽度（像素）。
- 03_App_Icons：Windows 多分辨率 ICO、macOS ICNS、PNG、可选浅/深色圆角底板应用图标。
- 04_Web：favicon SVG/ICO、PNG、Apple Touch Icon 和 manifest 示例。
- 05_Brand：色彩变量、使用规范、品牌预览。
- 06_Reference：用户选定的原始概念图裁切，仅作参考。
- 07_Electron：可复制进工程的常用资源和 electron-builder 配置片段。

## 使用规范
- 浅色背景使用 color，深色背景使用 dark；单色印刷或极简场景使用 black / white。
- 优先使用 SVG；任务栏、桌面快捷方式和安装包使用 ICO。
- 建议图标显示尺寸至少 24 px，横版至少 140 px 宽；16 px favicon 已导出，但细节自然会减少。
- 标识外至少保留图标宽度的 10% 空白。保持比例，不拉伸、不旋转、不添加描边或阴影。
- 字标采用 Inter Display Medium 的轮廓重建，未附带字体文件。

## Electron 集成
1. 将 07_Electron 中的 icon.ico、icon.png、icon.icns 复制到项目 build/。
2. 将 logo.svg、logo-dark.svg 放入渲染端资源目录，例如 src/assets/。
3. 将 electron-builder.example.json 中的 build 字段按现有配置合并，不直接覆盖项目文件。
4. Windows 应用打包使用 build/icon.ico，运行时 BrowserWindow 可按平台指向实际打包后的图标路径；需根据现有项目的资源打包规则配置。

已检查 SVG 可解析、PNG 可渲染、ICO 和 ICNS 可读取、ZIP 可解压。未在真实 Lumora 项目中执行 Electron 打包，配置片段仅作集成参考。未进行商标近似检索。
