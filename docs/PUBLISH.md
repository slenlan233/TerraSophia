# 发布手册 · Release manual

## 复现本次构建

使用独立的干净克隆、Python 3.13 和 Node 24。Windows 安装 Edge，其他平台运行 playwright install chromium。工作目录为仓库根目录。

```sh
python -m pip install Markdown==3.11.4 playwright==1.66.0
python tools/audit.py
python tools/verify.py --science
python tools/site.py
python tools/check.py --site
python -m http.server 8080 --directory _site --bind 127.0.0.1
```

浏览 http://127.0.0.1:8080/ 。_site 为构建产物，Pages 只部署在新检出中生成的目录。本地测试会写入预览文件，不要直接上传旧目录。项目不依赖第三方网页脚本。脚本检查不能代替人工隐私、版权、链接及科学证据审核。

## 添加下一代

1. 从 main 创建干净的独立工作分支 release/v11。把经审阅的发行文件放在仓库外的新目录，例如 ../V11。按已有约定提供 grid_scientist_v11.html、build_v11.js、v11/ 源模块和 research/V11_REPORT.md。导入后，网页、模块、构建器放入 lab/，报告放入 research/。导入器只取 js、mjs、html、css 模块。其他资源、测试或运行站须逐项检查后单独纳入。确认构建脚本可在仅有模块和构建器的临时目录运行。
2. 在输入目录写 edition.tsv，和 museum/versions.tsv 一样为 UTF-8 单行、竖线分隔。依次写版本号 v11、中文名、英文名、中文方法、英文方法、中文结果及限制、英文结果及限制、报告文件名去掉 .md、性能及单位。每个结论提供协议与证据，未测填 —。手工审查个人信息、外部代码授权、下载和网络请求。旧版存档只保留在独立归档。
3. 执行以下命令，每步成功再继续。检查 git diff --cached，阅读新源码后再运行任何新脚本。检查 tools/site.py 的存储命名和默认地图是否仍适用。若新版本用不同存储 API，新增适配和测试，避免影响旧版。请用全新浏览器配置检查保存与恢复。

```sh
python tools/import_version.py ../V11
git diff --cached --stat
python tools/verify.py --science
python tools/site.py
python tools/check.py --capture
python tools/site.py
python tools/check.py --site
```

4. 截图命令重新采集全部版本。只暂存新截图。在 museum/guide.tsv 添加一行版本号、中英文体验简介、中英文不足和中英文版本改进详述，竖线分隔。再次生成网站，并暂存 guide.tsv。检查真实画面、暗亮主题、手机宽度和英文文案。确认新增版本的测试单独运行过。模板 tools/intro.*.md 控制固定导语，元数据生成动态入口、发展史、CHANGELOG、Release 及博物馆。补充非标准阶段需显式定义其源码路径。不要改写旧标签。
5. 合并经审阅的改动到 main 后，再打标签并上传。GitHub CLI 仅在创建 Release 时需要，使用 gh auth login 通过浏览器授权。若推送冲突先核查远端，禁止强制更新。

```sh
git add museum/guide.tsv README.md README.en.md CHANGELOG.md docs/releases/v11.md museum/shots/v11.png
python tools/audit.py
git diff --cached --stat
git commit -m "Archive V11 and update the museum"
git switch main
git merge --ff-only release/v11
git fetch origin --tags
git tag -a v11 -m "TerraSophia V11"
git push --atomic origin main refs/tags/v11
gh release create v11 --verify-tag --title "TerraSophia V11" --notes-file docs/releases/v11.md
```

GitHub Actions 的 Museum 工作流在 main 更新后构建。检查部署日志，再用线上目录测试新页面、截图、报告和存档。若发布大附件，先在独立目录核实来源、授权、隐私及 SHA-256。禁止直接发布运行数据库和自动档。

部署后执行 `python tools/check.py --site --live`，从公开网址检查全部展项与文献。
