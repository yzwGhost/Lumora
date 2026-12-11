# Lumora 远程存储落地手册：Turso + 七牛云 Kodo

目标：**元数据和原图都不在本机**，两台电脑共享同一个图片库。本机只留可再生的缓存。

## 0. 数据放在哪

| 数据 | 位置 | 丢了会怎样 |
| --- | --- | --- |
| 图片/分类/标签等元数据 | Turso（云端 libSQL） | 不可再生，要备份 |
| 原图 | 七牛 Kodo 私有空间（S3 兼容） | 不可再生，要备份 |
| 缩略图 `data/thumbs` | 本机磁盘 | 从原图自动重建 |
| 上传暂存 `data/tmp` | 本机磁盘 | 临时文件，无所谓 |

调用链：

```
电脑 A ──┐                  ┌── Turso：图片 / 分类 / 标签
         ├── 同一份 .env ──┤
电脑 B ──┘                  └── 七牛 Kodo：原图（私有桶 + 预签名直链）
```

## 1. 前置条件

- 七牛云账号并完成**实名认证**（个人身份证或企业营业执照，未实名无法创建空间）
- Turso 账号（注册**不需要信用卡**）
- Node.js ≥ 22、pnpm
- 七牛账户建议留一点余额：超出免费额度会按量扣费，欠费会停服

## 2. Turso：建库拿 URL 和 Token

### 路线 A：网页控制台（Windows 推荐，不用装 CLI）

1. 打开 https://app.turso.tech 注册/登录
2. **Create Database** → 名称填 `lumora` → 区域选离你近的（日本/新加坡）
3. 进数据库详情页，复制 **Database URL**，形如 `libsql://lumora-xxxx.turso.io`
4. **Create Token** → 复制 token（只显示一次，丢了就重新建）
5. 关键：**必须建 libSQL 数据库**（默认即是）。Turso 现在还有另一个引擎 `tursodb`，它和 `@libsql/client` 不兼容，别选

### 路线 B：命令行

```bash
# PowerShell
irm https://get.tur.so/install.ps1 | iex

turso auth login
turso db create lumora                 # 不要加 --tursodb
turso db show lumora --url             # -> libsql://lumora-xxxx.turso.io
turso db tokens create lumora
```

## 3. 七牛 Kodo：建私有空间拿密钥

1. https://portal.qiniu.com 注册 → 实名认证
2. **对象存储 Kodo → 新建空间**
   - 空间名称：`lumora-<你的后缀>`（账号内唯一，全小写）
   - 区域：**华东-浙江 cn-east-1**（或就近，见下表）
   - 访问控制：**私有**（公开读会绕过预签名，图库不建议）
3. **个人中心 → 密钥管理**：记下 AccessKey / SecretKey
4. 不需要绑定自定义域名，S3 兼容域名可直接用

### 区域对照

| 区域 | Region ID | Endpoint |
| --- | --- | --- |
| 华东-浙江 | `cn-east-1` | `https://s3.cn-east-1.qiniucs.com` |
| 华东-浙江2 | `cn-east-2` | `https://s3.cn-east-2.qiniucs.com` |
| 华北-河北 | `cn-north-1` | `https://s3.cn-north-1.qiniucs.com` |
| 华南-广东 | `cn-south-1` | `https://s3.cn-south-1.qiniucs.com` |
| 北美-洛杉矶 | `us-north-1` | `https://s3.us-north-1.qiniucs.com` |

`S3_REGION` 必须与 Endpoint 的区域一致，否则签名校验会 403。

### 六个值分别从哪来

| .env 变量 | 从哪拿 |
| --- | --- |
| `S3_BUCKET` | 第 2 步新建的**空间名称**（创建后不可修改） |
| `S3_ENDPOINT` | 上表按区域查：`https://s3.<Region ID>.qiniucs.com` |
| `S3_REGION` | 上表的 Region ID，必须和 endpoint 同区域 |
| `S3_ACCESS_KEY_ID` | 登录后点「个人面板」→「密钥管理」→ AccessKey |
| `S3_SECRET_ACCESS_KEY` | 同一页面 → SecretKey（可在页面再次查看；泄露要先建新钥再停用旧钥） |
| `STORAGE_DRIVER` / `S3_FORCE_PATH_STYLE` | 固定填 `s3` / `1` |

**空间命名规则**：3–63 个字符，只能用小写字母、数字、短横线，首尾必须是字母或数字，例如 `lumora-gh0st666`。

创建空间后系统会送一个**测试域名，30 天过期**——Lumora 不用它：原图走 `s3.<region>.qiniucs.com` 加预签名，不需要绑定自定义域名。

## 4. 写 .env

仓库根目录新建 `.env`（已在 `.gitignore` 里，不会被提交）：

```ini
# ---- 元数据：Turso ----
TURSO_DATABASE_URL=libsql://lumora-xxxx.turso.io
TURSO_AUTH_TOKEN=eyJhbGciOi...

# ---- 原图：七牛 Kodo（S3 兼容）----
STORAGE_DRIVER=s3
S3_BUCKET=lumora-xxxx
S3_ENDPOINT=https://s3.cn-east-1.qiniucs.com
S3_REGION=cn-east-1
S3_ACCESS_KEY_ID=你的AK
S3_SECRET_ACCESS_KEY=你的SK

# 七牛等 S3 兼容实现必须走 path-style：https://endpoint/bucket/key
S3_FORCE_PATH_STYLE=1
# 预签名直链有效期（秒），默认 1 小时
S3_PRESIGN_EXPIRES=3600

# 侧栏容量条的总量（GB），默认 10（七牛实名用户的免费额度）；填 0 则只显示已用
S3_QUOTA_GB=10
# 可选：存储显示名，不填会按 endpoint 自动识别（七牛 / R2 / OSS / COS / B2）
# S3_PROVIDER_LABEL=七牛 Kodo

# 可选
# PORT=4312
# LUMORA_DATA=data        # 只放缩略图缓存和上传暂存
```

第二台电脑放**完全相同**的一份。

## 5. 初始化、自检、迁移、启动

```bash
pnpm install

# 1) 端到端自检：连库、建表、往七牛写一个探针文件、签名读回、删除
pnpm check:remote

# 2) 如果本机 data/originals 里已有原图，传到七牛并回写 storage_key
pnpm migrate:storage

# 3) 构建并启动
pnpm build
pnpm start
```

> 注意：`migrate:storage` 只处理**当前连接的数据库**里的记录。切到 Turso 后新库是空的，本机 `data/library.db` 里原有的照片不会自动跟过来——在界面里重新导入一次，或先把旧库的 `images` 记录导出再灌进 Turso。

确认生效：

```bash
curl http://127.0.0.1:4312/api/health
# {"ok":true,"database":"remote","storage":"s3","target":{...},"images":N}
```

`database` 必须是 `remote`、`storage` 必须是 `s3`，否则还是本机模式。

## 6. 第二台电脑

```bash
git clone <repo> lumora && cd lumora
pnpm install
# 放入与第一台相同的 .env
pnpm build && pnpm start
```

缩略图首次浏览时从七牛拉原图现生成，之后走本机缓存。

## 7. 备份（必做）

**元数据**（Turso）：

```bash
turso db shell lumora ".dump" > backups/lumora-$(date +%F).sql
```

**原图**（七牛）：控制台可开**跨区域同步**到另一个区域，或定期用 `ossutil`/`rclone` 拉一份到本地/NAS。

恢复：`turso db create lumora-restore` → 用 `.dump` 的 SQL 灌回去 → 改 `.env` 的 URL。

建议频率：元数据每周一份（很小），原图每月校验一次对象数量。

## 8. 成本与限额

| 项目 | 免费额度（七牛实名用户） | 超出后 |
| --- | --- | --- |
| 标准存储 | 10 GB | 按 GB/月计费 |
| 下载/回源流量 | 每月 10 GB | 按 GB 计费 |
| GET 请求 | 每月 100 万次 | 按万次计费 |

10GB 大约能放 3000 张手机照片。按 3MB/张估算，100GB 图库的月成本在**几十元**量级，具体以控制台账单为准。
Turso 的免费额度对个人图库（几万行元数据）绰绰有余。

## 9. 故障排查

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `/api/health` 显示 `database: local` | 变量名拼错或没重启 | 确认 `TURSO_DATABASE_URL` 以 `libsql://` 开头 |
| 启动报 401 / `UNAUTHORIZED` | token 过期或复制不全 | 重新 `turso db tokens create` |
| 上传 403 `SignatureDoesNotMatch` | `S3_REGION` 与 endpoint 区域不一致 | 按第 3 节表格对齐 |
| 上传 403 `AccessDenied` | AK/SK 错，或 bucket 名写错 | 重新复制密钥 |
| 原图 404 | 对象没传上去 | 跑 `pnpm check:remote` 看哪一步失败 |
| 缩略图能看、点开原图裂图 | 预签名失败 | 已内置回退：签名失败时由服务端代理原图（会慢一些） |
| 中文文件名没乱码但列表不显示 | 不影响：对象 key 用 sha256，文件名只存库里 | — |

## 10. 安全

- `.env` 已在 `.gitignore`；AK/SK 泄露要立刻在七牛控制台重置
- 服务默认只绑 `127.0.0.1`，没有登录。**要暴露到公网必须先加鉴权**（口令 + HTTPS，或挂 Tailscale）
- 私有空间 + 1 小时预签名，链接外泄影响有限
