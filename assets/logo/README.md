# Lumora Logo Kit — 方案 01

设计方向：L 字母 × 光影相框。根据用户选择的第一张品牌设计稿拆分制作，保留紫金渐变、相框、日落与光芒元素。

## 文件目录
- `01_Brand/`：横版主标、深色背景适配版、独立图形、文字标（透明 PNG）。
- `02_App_Icon/`：16–1024 px 九种尺寸透明 PNG，Windows 多尺寸 ICO（16/24/32/48/64/128/256 px）。
- `03_Monochrome/`：深紫单色、白色单色横版 PNG。
- `04_Favicon/`：16–512 px 八种尺寸 PNG，以及多尺寸 favicon.ico。
- `05_Source/`：第一组原始展示稿（1448 × 1086 PNG）。

## Electron / Windows 接入建议
复制 `02_App_Icon/icon.ico` 到项目 `build/icon.ico`，在 electron-builder 的配置里设置 `win.icon` 为 `build/icon.ico`。可将 `icon-256.png` 用作运行时窗口图标（按项目打包路径解析）。
浅色 UI 使用 `lumora-logo-horizontal.png`，深色 UI 使用 `lumora-logo-on-dark.png`；在较小的 UI 空间使用 `lumora-symbol.png` 或相应大小的 app icon。不要强制拉伸横版 Logo。

## 使用说明与限制
本包为原始位图展示稿拆分、去背景与尺寸适配所得，非矢量源文件。较大尺寸 PNG 由原始图形重采样得到，不意味着原始细节分辨率提高；16/24 px 细节可能较弱。深色横版为适配制作，文字改白并重新排列。透明边缘由背景分离得到，可能保留少量原图边缘色差。正式印刷或要求完全无损缩放时，建议手工重绘矢量版本。
