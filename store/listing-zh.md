# Chrome Web Store 文案（简体中文）

## 基本信息

- 名称：阅读箱剪藏
- 简短说明：把当前网页、链接或选中文字保存到本机 DSH 阅读箱，保留正文和原文，不上传云端。
- 类别：生产力工具（Productivity）
- 语言：简体中文
- 官网：https://github.com/bit0620/dsh-reading-inbox
- 隐私政策：https://github.com/bit0620/dsh-reading-inbox/blob/main/store/privacy-policy.md
- 支持：https://github.com/bit0620/dsh-reading-inbox/issues

## 详细说明

阅读箱剪藏是 DeepSeek Harness 阅读箱插件的浏览器入口。

点击工具栏图标（或按 `Ctrl+Shift+Y`，macOS 为 `Command+Shift+Y`）会读取浏览器当前渲染后的页面 DOM，直接保存到本机阅读箱；SPA、懒加载和登录后页面比服务端重新抓取更容易成功。右键网页可走同一保存流程；右键链接会打开阅读箱并自动填入链接，右键选中文字会把文字带入保存面板；右键工具栏图标可回到设置。

所有内容只发送到你填写的 `127.0.0.1` / `localhost` 阅读箱地址；扩展不连接云端、不收集分析数据、不投放广告。阅读箱的数据目录、搜索索引和备份都在本机。

### 使用前提

1. 已安装并启动 DeepSeek Harness 阅读箱插件（`dsh-reading-inbox`）。
2. 在扩展设置里填写阅读箱地址，例如 `http://127.0.0.1:4191/dsh-reading-inbox/`。
3. 点击工具栏图标、按快捷键，或右键网页/链接/选中文字。

### 主要能力

- 单击工具栏图标或按 `Ctrl+Shift+Y` 立即保存当前页
- 保存浏览器渲染后的网页正文，适合 SPA 和登录后页面
- 右键链接直接送入阅读箱
- 右键选中文字，打开阅读箱保存面板
- 右键工具栏图标进入设置
- 地址只接受本机回环地址
- 不读取与当前操作无关的页面

## 权限说明

- `activeTab`：只在你主动右键或点击扩展时访问当前标签页。
- `scripting`：读取当前页面渲染后的 DOM，用于保存正文。
- `contextMenus`：提供右键菜单。
- `storage`：在浏览器本地保存阅读箱地址。
- `host_permissions`（`127.0.0.1` / `localhost`）：把内容发送到本机阅读箱。

## 截图顺序

1. `screenshot-article-1280x800.png`：阅读与笔记
2. `screenshot-inbox-1280x800.png`：阅读箱列表
3. `screenshot-stats-1280x800.png`：统计面板

## 宣传图

- 小型宣传图：`promo-440x280.png`
- 大型宣传图：`promo-1400x560.png`

## 审核备注

本扩展是本机应用的浏览器入口，必须配合 `dsh-reading-inbox` 使用。审核时可安装该 DSH 插件并启动本地阅读箱，再把 `http://127.0.0.1:4191/dsh-reading-inbox/` 填入扩展设置。扩展不会向公网发送页面内容。
