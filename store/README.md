# 扩展商店材料

这个目录是 `extension/` 的商店提交材料，不参与 npm 运行时包。

- `listing-zh.md` / `listing-en.md`：商店文案与权限说明
- `privacy-policy.md`：隐私政策
- `submission-checklist.md`：Chrome Web Store / Edge Add-ons 提交步骤
- `screenshot-*.png`：1280×800 商店截图
- `promo-*.png`：宣传图

生成资源：

```sh
npm run package:extension
npm run store:assets
```

`npm run package:extension` 输出 `dist/dsh-reading-inbox-extension-<version>.zip`。

商店提交需要开发者账号和公开隐私政策 URL；准备好 zip 后仍需账号持有人手动提交。
