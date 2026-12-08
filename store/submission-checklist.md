# 扩展商店提交清单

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
   - 数据使用：不收集、不出售、不向第三方传输；只发送到用户配置的本机回环地址。
7. 隐私政策 URL 使用公开可访问的 `store/privacy-policy.md` 页面地址。
8. 提交审核，并在审核备注中说明需要配合本地 `dsh-reading-inbox` 插件测试。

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
- [ ] 右键工具栏图标能打开设置；右键链接/选中文字能打开阅读箱
- [ ] 隐私政策 URL 公开可访问
- [ ] 商店截图不包含真实个人数据
- [ ] 审核备注说明本地依赖

## 注意

Chrome Web Store 和 Edge Add-ons 的最终提交需要开发者账号、公开隐私政策 URL 和人工审核；仓库里的材料和 zip 准备好后，仍需要账号持有人点击提交。
