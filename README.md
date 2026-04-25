# mogrey_miniapp

墨规云端 · 移动指挥中心（微信小程序）

从 uni-app 项目（`HBuilderProjects/MoGrey Dashboard`）port 到原生小程序，与
mogrey_backend / mogrey_web / mogrey_desktop 同属一套 admin 工具链。

## 技术栈

- 原生微信小程序（无 uni-app / Taro 等中间层；直接 WXML + WXSS + JS）
- 通过 `wx.request` 调用 `https://mogrey.bingzhanghu.com/api/admin/*`
- 共享 `mogrey_web` 那一套 `/api/admin/login` token + Bearer 鉴权

## 结构

```
mogrey_miniapp/
├── app.js / app.json / app.wxss   全局
├── project.config.json            微信开发者工具的项目配置（appid 写在这里）
├── sitemap.json                   搜索索引规则（默认全部 disallow）
├── pages/
│   ├── login/                     管理员登录
│   ├── dashboard/                 4 tab 主面板（总览 / 授权 / 日志 / 版本）
│   ├── customer-form/             客户增改
│   ├── license-form/              授权增改
│   ├── version-form/              版本发布 / 修改
│   ├── password-form/             改密
│   ├── log-detail/                检测日志详情
│   └── abnormal-detail/           异常拦截详情
├── styles/form-common.wxss        表单页公共样式
├── utils/request.js               wx.request 包装 + 401/业务码统一处理
└── utils/api.js                   admin 后端各端点的薄包装（与 mogrey_web 一致）
```

## 本地开发

1. 装 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 导入 → 选 `mogrey_miniapp/` 目录 → AppID 自动从 `project.config.json` 读到 `wxaf8f7dba8b80da38`
3. 编译运行

## 自动上传到微信（GitHub Actions）

push 到 `main` 后自动通过 [miniprogram-ci](https://developers.weixin.qq.com/miniprogram/dev/devtools/ci.html)
上传为**开发版本**（手机上从微信开发版本入口看，不是体验版/正式版）。

### 必填 GitHub Secrets（仓库 Settings → Secrets and variables → Actions）

| Secret 名 | 值 |
|---|---|
| `MP_APPID` | `wxaf8f7dba8b80da38` |
| `MP_PRIVATE_KEY_B64` | **base64 编码后**的"小程序代码上传密钥" `.key` 文件内容 |

### 重要：上传密钥 ≠ AppSecret

- **AppSecret**（你给我的 `0edcd17eeb81c8ee82e6bb646ccd62bd`）：用于后端调微信开放接口
  （比如 `code2session`、获取 access_token），**不能用于上传代码**。
- **小程序代码上传密钥**：是一个 `.key` 文件，必须从
  [微信公众平台](https://mp.weixin.qq.com/) → 开发管理 → 开发设置 → 小程序代码上传
  → "生成上传密钥" → 下载得到的 `private.{appid}.key` 文件。
- 同时要在那一页点 "IP 白名单"，把 GitHub Actions 的出口 IP 加进去（或者为简单起见，
  把 `0.0.0.0/0` 加进去，但安全不严谨；GitHub 不公布固定 IP，只能用宽松白名单或
  自托管 runner）。

### Secret 转 base64

```bash
base64 -w0 ~/Downloads/private.wxaf8f7dba8b80da38.key
```

把输出整段（无换行）粘到 GitHub Secret `MP_PRIVATE_KEY_B64`。

### 版本号 / 描述模板

CI 自动生成：
- 版本号: `1.0.<commit_count>`（从 `git rev-list --count HEAD` 取，单调递增）
- 描述: `Bingzhang 在 YYYY-MM-DD HH:MM 提交上传 - <commit subject>`（用户约定模板）

如果以后想换"主版本"号，改 workflow 里的 `MINOR=0`。

## 与 mogrey_web 的差异

API 调用层 `utils/api.js` 与 mogrey_web 的 `src/api/admin.js` 一一对应：
后端任何 `/api/admin/*` 端点变更（字段、路径），两边要同步改，否则一头会断。
