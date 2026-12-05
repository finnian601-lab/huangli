# 维护与部署

## 日常运行

在根目录执行 `npm ci`，之后运行 `npm run dev`。项目没有服务器端业务进程，网页数据和计算均在浏览器中完成。保存的生肖只属于当前浏览器的当前网站来源；更换域名或浏览器时需要重新选择。

`npm run build` 只清理并重建 `tools/h5/dist/`。该目录是生成物，不应手工修改或提交。默认预览地址为 `http://127.0.0.1:4173/`，`http://127.0.0.1:4173/huangli/` 可检查 GitHub Pages 子目录路径。

## GitHub Pages

1. 将仓库推送到 GitHub。Fork 后先修改 `site.config.json` 的网站地址与源码地址，同时更新 README、package.json 中的项目链接。
2. 在仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **GitHub Actions**。
3. 推送 `main`，或在 Actions 中手动运行 **Deploy Pages**。
4. 流程安装锁定依赖并运行 `npm test`；通过后只上传 `tools/h5/dist/`，再部署网站。
5. 查看 Actions 结果及网站 `version.json`，确认源码提交、版本和实际加载资源一致。

`Check` 工作流在 Windows 与 Linux 上验证。`Deploy Pages` 自身也先运行完整测试，测试失败时不会部署新版本。

官方参考：[GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 换一个静态托管服务

修改 `site.config.json` 的正式网址，然后运行 `npm ci`、`npm test`。将 `tools/h5/dist/` **里面的内容**上传至静态托管服务即可。使用 HTTPS，保持文件相对路径和 `assets/` 目录结构。

不需要上传源码、node_modules、本机配置或文案编辑目录。构建产物含必要许可声明。域名验证文件由具体托管环境单独管理，不属于应用的固定依赖。

## 维护文案

源文件为 `editorial/copy-library.authored.json`；实际运行读取 `data/copy-v1-library.js`。

```bash
npm run copy:validate
node tools/preview-editorial.js 2026-12-05
node tools/preview-editorial.js --stats 60
```

修改文案源文件、人工审阅并更新其 `libraryVersion` 后，先校验，再安装：

```bash
node tools/install-editorial.js editorial/copy-library.authored.json
node tools/install-editorial.js editorial/copy-library.authored.json --install
npm test
```

第一个命令只校验；加 `--install` 才会更新运行库，并在本机 `editorial/install-backups/` 保存旧文件。当前已启用 v1，一般更新文案不需要更改 profile。安装后的源 JSON 与运行库必须一致，公开版本测试会检查这一点。

`node tools/export-editorial.js 2026-12-05 14` 可以导出事实和待写模板到 `editorial/handoff/`。这些是编辑材料，不是直接展示给用户的正文。

## 扩展完整黄历年份

```bash
node tools/build-data.js 2026 2031
npm test
```

示例表示重建 **2026—2031 整段窗口**，不是只追加后三年。修改后同时更新 README、规则说明中的覆盖范围，人工检查边界日期，再发布。历法依赖当前固定为 `1.7.7`，升级依赖需单独验证口径变化。

## 发布版本

项目版本在根目录 `package.json`；规则版本与文案版本独立维护，不应为发布网站而随意改动它们。

1. 更新项目版本、lockfile 与 CHANGELOG，运行 `npm test`。
2. 检查手机宽度下的生肖选择、翻卡、明日、黄历、总览，以及跨日和后台恢复。
3. 有界面变化时更新 README 的真实截图。仓库分享图为 `docs/images/social-preview.jpg`，网页使用相同内容的 `tools/h5/assets/social-preview.jpg`。
4. 推送后等待检查和部署完成，再验证正式地址。`version.json` 的 `commit` 对应部署时的 GitHub 提交。
5. 创建对应标签与 Release，说明变化和数据覆盖范围。

需要恢复时，回退到已验证的提交后重新部署；不要在托管后台直接修改生成文件。

## 本地与公开材料

不提交 `project.private.config.json`、本机 AI 工作记录、node_modules、构建输出、私有参考文章、安装备份和账号凭据。微信开发者工具如需修改 AppID，请使用自己的账号配置。

本次开源整理保留原产品引擎、文案、背景和交互。新增内容限于公开运行入口、授权与说明、项目展示、测试和部署，以及网页元信息与源码链接。
