# Lumora · 本机图片库

浏览、导入、分类管理本机图片的本地 Web 应用。单用户、只在本机跑、数据全部留在本地。

**技术栈**：React 19 + Vite 8 + Tailwind v4 + shadcn/ui（Radix 原语）｜ Express 5 + SQLite（better-sqlite3）+ sharp

界面截图见 [design/screens](design/screens)，视觉规范见 [design/README.md](design/README.md)。

## 快速开始

```bash
pnpm install

# 开发（API 4312 + Vite 5173，带热更新）
pnpm dev
# 打开 http://127.0.0.1:5173

# 生产（构建前端，由 API 服务直接托管）
pnpm build
pnpm start
# 打开 http://127.0.0.1:4312
```

`pnpm dev` 会同时起两个进程：`node server/index.mjs`（4312）和 `vite web`（5173，`/api` 代理到 4312）。

## 功能

| 能力 | 说明 |
|---|---|
| 导入 | 拖拽文件/文件夹、系统文件选择、或直接粘贴本机路径（服务端直读，最快） |
| 去重 | 按文件 SHA-256 判重，重复导入自动跳过并提示 |
| 缩略图 | 入库时生成 320 / 1280 两档 WebP，原图不转码 |
| 浏览 | 自适应网格、滚动自动加载（cursor 分页）、按导入时间倒序（最新在前） |
| 分类 | 多对多；一张图可属于多个分类；侧栏计数；分类页可新建/改名/删除 |
| 收藏 / 回收站 | 软删除，可恢复；「清空回收站」才真正删文件 |
| 详情 | 深色观看器、键盘 ← → 翻页、ESC 关闭、EXIF、分类与标签增删 |
| 搜索 | 文件名模糊搜索 + 年份筛选，`Ctrl+K` 聚焦 |

## 目录

```
server/
  index.mjs        REST 接口 + 静态托管（web/dist）
  db.mjs           SQLite 结构与查询
  library.mjs      入库：SHA-256、EXIF、缩略图
web/
  index.html       Vite 入口
  vite.config.ts   Vite + Tailwind 插件 + /api 代理
  src/
    main.tsx       React 挂载 + Toaster + SVG sprite
    App.tsx        路由（hash）、数据加载、选择/详情/导入状态
    styles.css     设计 tokens + 组件样式（与设计稿一致）
    lib/           api 客户端、类型、工具函数
    components/    Sidebar / Topbar / Grid / SelectionBar / Viewer / ImportDialog / CategoriesPage / Modal
    components/ui/ shadcn 风格原语：dialog / alert-dialog / popover / select / progress
data/              运行后生成：库本体，整个目录可直接拷走备份
  library.db
  originals/ab/cd/<sha256>.jpg
  thumbs/ab/cd/<sha256>.w320.webp
design/            设计稿（静态 HTML 原型 + 截图 + 说明）
scripts/
  make-samples.mjs 生成演示图片
```

## 组件库说明

前端用的是 **shadcn/ui 的组织方式**：Radix 原语 + `cn()`（clsx + tailwind-merge），组件源码就在
`web/src/components/ui/`，想改直接改，不存在"升级覆盖"的问题。

样式没有采用 shadcn 的默认主题，而是继续使用设计稿的 CSS 变量（`--bg / --surface / --line / --ink / --accent`）——
这也是迁移"视觉不变"的保证：`styles.css` 里保留了原设计稿的全部样式，组件只是把弹窗、下拉、提示换成 Radix 实现。

替换掉的自研实现：`prompt()` / `confirm()` → AlertDialog 与 Dialog；手写 toast → sonner；手写 popover → Radix Popover；原生 select → Radix Select。

应用内所有确认/输入弹窗都是 Radix：新建分类、重命名分类、添加标签（Dialog）、删除分类/删除图片/清空回收站（AlertDialog，危险按钮为红色）。
仍然使用系统对话框的只有两处，且无法避免：**选择文件 / 选择文件夹**（浏览器文件选择器）。打开原图是 `window.open` 新标签页，不是弹窗。

## 数据与备份

所有内容都在 `data/` 下：数据库 + 原图 + 缩略图。备份＝复制这个文件夹；换机器＝把它拷过去再启动。
原图按内容哈希存放，文件名存在数据库里，所以重复文件不会占两份空间。

## 常用操作

- **导入**：左侧「导入图片」→ 拖文件进来，或把 `D:\Photos\2026-11` 这类路径粘到输入框点「从路径导入」。
- **归类**：勾选图片 → 底部「移动到分类」（下拉里选分类）。
- **收藏**：详情页「收藏」，或勾选后点「收藏」。
- **删除**：进回收站；在回收站里勾选后按钮变成「恢复」。
- **搜索**：`Ctrl+K` 聚焦搜索框。

## 已知边界

- 单进程、单用户、无鉴权，只监听 `127.0.0.1`，不要暴露到公网。
- 分类不支持层级与拖动排序；标签只有详情页入口（按设计确认：不做独立入口）。
- 导入按并发 3 处理，几千张没问题；十万张需要改成后台任务队列。
- 拍摄时间取 EXIF；没有 EXIF 的图（截图/生成图）显示「未知」。
- 每次改完前端要 `pnpm build`（或开发时用 `pnpm dev`），否则 4312 上跑的还是旧构建。

## 脚本

```bash
node scripts/make-samples.mjs ./tmp/samples 20   # 生成演示图片
pnpm typecheck                                   # tsc 检查（不阻塞构建）
```