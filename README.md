# 家庭智能账本（Family Ledger）

一款专为夫妻二人打造的 **零服务器、全免费云托管、AI 识图极速记账** 工具。  
基于 **Vue 3 PWA + Cloudflare Pages Functions + Cloudflare D1 + Google Gemini API** 构建，无需购买云服务器，无需支付苹果开发者年费。

---

## 核心特性

- **3 秒无感记账（iOS 快捷指令）**：付款后轻点 iPhone 背面两下，自动截屏压缩上传 -> Gemini 多模态识别金额、商户、商品与分类 -> 顶部弹系统通知确认入库。
- **支持手动选图 & 批量上传 & 手动补录**：PWA 网页端支持相册多选截图（前端自动压缩并串行排队防限流）、上传微信/支付宝流水长图，也支持现金等场景手动填表记账。
- **夫妻专属协作设计**：
  - 首次打开选择「👨 我是老公 / 👩 我是媳妇」并输入家庭口令，后续永久免登（也支持发专属直达链接给另一半一键免密绑定）。
  - 自动区分 **共同支出 / 个人支出 / 夫妻内部转账（自动过滤不计入支出）**。
  - 月度看板直观展示家庭总支出、分类占比，以及 **「老公垫付 vs 媳妇垫付」** 与共同支出平摊参考。
- **越用越准 & 3 层防重**：
  - 复核修改分类/归属时可一键记住商户习惯（`merchant_rules`），下次同商户自动归类。
  - 单号精确硬去重 + 5 分钟同商户防连拍 + 同天同金额软预警（手录还会前置弹窗提醒）。
- **阅后即焚隐私保护**：图片仅在 Cloudflare 边缘函数内存中转给 Gemini 识别，**不落盘、不存图床、不存数据库**，D1 中仅保存纯文本账单明细。

---

## 技术栈（纯 0 成本 Serverless）

| 层级 | 技术选型 | 说明 |
| :--- | :--- | :--- |
| 前端（`src/`） | Vue 3 + Vite + TypeScript + Tailwind CSS (PWA) | iPhone Safari「添加到主屏幕」即可类原生全屏运行 |
| 后端（`functions/`） | Cloudflare Pages Functions (TypeScript) | 前后端同仓托管，基于 V8 Isolate 零冷启动、永不休眠 |
| 数据库（`migrations/`） | Cloudflare D1 (SQLite) | 免费 5GB、永不休眠、标准 SQL |
| AI 引擎 | Google AI Studio 免费层 Gemini REST API | 默认 `gemini-2.5-flash`，强制 JSON Schema 结构化输出 |
| 移动端入口 | iOS 快捷指令 + 轻点背面两下 | 免上架 App Store |

---

## 目录结构

```text
.
├── docs/
│   ├── 家庭智能记账本开发流程与架构设计.md   # 总体架构与业务设计
│   └── 开发与部署指南.md                   # 本地调试、Cloudflare 部署与 iPhone 快捷指令手册
├── migrations/
│   └── 0001_init.sql                      # Cloudflare D1 建表脚本（transactions + merchant_rules）
├── shared/
│   └── types.ts                           # 前后端共享 TypeScript 类型定义
├── functions/                             # Cloudflare Pages Functions 后端接口（/api/*）
│   ├── _middleware.ts                     # Bearer Token 鉴权、CORS 与全局错误处理
│   ├── lib/
│   │   ├── env.ts                         # 环境变量类型、北京时间与响应工具
│   │   ├── gemini.ts                      # 纯 Gemini REST API 识图与结构化解析
│   │   └── ledger.ts                      # 商户规则学习、3 层防重与快捷指令通知文案
│   └── api/
│       ├── health.ts                      # GET /api/health
│       ├── login.ts                       # POST /api/login（角色+口令 或 Token 登录）
│       ├── me.ts                          # GET /api/me
│       ├── upload.ts                      # POST /api/upload（识图记账，兼容快捷指令文本与网页 JSON）
│       ├── transactions.ts                # GET 列表 / POST 手动记账
│       ├── transactions/[id].ts           # PATCH 编辑确认 / DELETE 删除
│       └── summary.ts                     # GET /api/summary（月度统计与夫妻垫付对比）
├── src/                                   # Vue 3 + Tailwind CSS 移动端 PWA 前端
│   ├── api/client.ts                      # API 请求封装
│   ├── stores/auth.ts                     # 本地身份与免密链接管理
│   ├── utils/                             # 日期格式化、浏览器端图片压缩
│   ├── components/                        # 首次选身份登录页、底部复核抽屉
│   └── views/                             # 记账上传页、账单明细页、月度看板页
├── public/                                # PWA manifest.json 与 180x180 / 512x512 桌面图标
├── index.html                             # iOS PWA meta 与安全区适配
├── wrangler.toml                          # Cloudflare Pages & D1 配置
└── .dev.vars.example                      # 本地开发环境变量模板
```

---

## 快速开始（本地开发）

详细部署与 iPhone 快捷指令配置请阅读 [docs/开发与部署指南.md](docs/开发与部署指南.md)。

```bash
# 1. 安装依赖
npm install

# 2. 复制本地环境变量模板并填入 GEMINI_API_KEY / Token / 家庭口令
cp .dev.vars.example .dev.vars

# 3. 初始化本地模拟 D1 数据库
npm run db:migrate:local

# 4. 构建并启动本地全栈调试（同时提供前端页面、/api/* 接口与本地 D1）
npm run cf:preview
```

启动后访问终端提示的本地地址（默认 `http://localhost:8788`），选择身份并输入 `.dev.vars` 中配置的 `FAMILY_PASSCODE` 即可体验完整功能。

---

## 文档导航

- [架构设计文档](docs/家庭智能记账本开发流程与架构设计.md)
- [开发、Cloudflare 免费部署与 iPhone 快捷指令配置指南](docs/开发与部署指南.md)
