# 扩展商店提交清单

**未发布草稿。** 本轮只在本机打包验证。后续提交、账号与付款须另行授权。历史配图、版本和隐私链接需在发布前复核。

## 已准备好的文件

- `dist/dsh-reading-inbox-extension-<version>.zip`：`npm run package:extension` 生成，上传这个文件。
- `store/listing-zh.md`：名称、简短说明、详细说明、类别、权限说明和审核备注。
- `store/listing-en.md`：英文备用文案。
- `store/privacy-policy.md`：隐私政策；提交时需要公开 URL。
- `store/screenshot-article-1280x800.png`、`store/screenshot-inbox-1280x800.png`、`store/screenshot-stats-1280x800.png`：商店截图。
- `store/promo-440x280.png`：小型宣传图。
- `store/promo-1400x560.png`：大型宣传图。

## Chrome Web Store

1. 用 Chrome 开发者账号登录 <https://chrome.google.com/webstore/devconsole>。
2. 首次发布需要注册开发者账号并支付一次性费用；具体金额以页面为准。
3. 选择“新增项目”，上传 `dist/dsh-reading-inbox-extension-<version>.zip`。
4. 填写 `store/listing-zh.md` 中的名称、简短说明、详细说明、类别和语言。
5. 上传三张 1280×800 截图；宣传图按需上传。
6. 在“隐私权”页填写：
   - 单一用途：把用户主动选择的网页/链接/选中文字发送到本机阅读箱。
   - 权限理由：见 `store/listing-zh.md` 的“权限说明”。
   - 远程代码：不使用。
   - 按实际处理的数据填写。扩展把用户选择的内容送到本机阅读箱，独立版配对使用会话存储。网址预填可能留下历史记录，DSH 模型能力另有外发边界，详见隐私草稿。
7. 隐私政策 URL 使用公开可访问的 `store/privacy-policy.md` 页面地址。
8. 提交审核，并在审核备注中说明本地独立版和 DSH 插件两种测试方式，使用合成资料及临时凭据。

## Microsoft Edge Add-ons

1. 登录 <https://partner.microsoft.com/dashboard/microsoftedge/overview>。
2. 新建扩展，上传同一个 zip。
3. 复用 Chrome 的文案、截图、隐私政策和权限说明。
4. 提交审核。

## 发布前检查

- [ ] `npm run package:extension` 生成最新 zip
- [ ] zip 内的 `manifest.json` 版本号与 README/npm 版本一致
- [ ] 16/32/48/128 图标都存在且能显示
- [ ] 扩展设置页“测试连接”能连上本地阅读箱
- [ ] 点击工具栏图标或按 `Ctrl+Shift+Y` 能直接保存当前页，badge 显示 ✓
- [ ] 右键工具栏图标能打开设置。独立版右键选区保存，链接及 PDF 提示手动粘贴。DSH 模式预填链接和选区，确认后才写入
- [ ] 重启后旧码失效，断开配对清除扩展会话。确认截图、日志、录屏均不含任何有效码
- [ ] 隐私政策 URL 公开可访问
- [ ] 商店截图不包含真实个人数据
- [ ] 审核备注说明本地依赖

## 注意

Chrome Web Store 和 Edge Add-ons 的最终提交需要开发者账号、公开隐私政策 URL 和人工审核；仓库里的材料和 zip 准备好后，仍需要账号持有人点击提交。
