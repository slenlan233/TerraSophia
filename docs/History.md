# 档案说明 · Provenance

原目录中的 grid-scientist 仓库已经用快照按代重建。原十个提交及 v1 至 v10 标签在此保留，日期为整理日期。V1 原件 history/grid_scientist.html 与 lab/grid_scientist_v1.html 相同。原项目名 Grid Scientist。相同代号的细分版本以档案来源区分。

|档案|入口|研究记录|
|---|---|---|
|GridScientist_V10_20261213_050103.zip|history/stage1|V10_REPORT，早期 9119 为冻结实验|
|GridScientist_V10_20261213_142924.zip|history/stage2|V10_STAGE2，247159|
|Shanhai Clean 20261213_202708|lab/v10|V10_SHANHAI，31042|

阶段包保留网页、模块和相应构建工具。两个阶段在旧仓库整理后补录，单独标签指向补录提交，通过各自路径运行。不能从归档时间推断每一个冻结试验与打包引擎逐字节相同。history/ORIGINALS.sha256 是来源目录相对路径清单，涵盖原始网页、模块、报告、脚本和 ZIP。history/SHA256SUMS 是仓库内归档文件清单。早期交接记录的本地路径替换为 [workspace]。同内容构想只收一份。

## 事故与限制

V9-R66 在长期运行中出现资源问题。缺失完整现场数据，无法确定增长、泄漏、系统换页各占多少。V10_REQUIREMENTS 的 R01 至 R06 全部标为部分完成。V10 使用有界任务、心跳、浏览器自动档、冷块、SQLite、本地进程守护及余量检查。浏览器保护可触发停止，不能承诺整机安全。四次分段进程会释放缓存，不能替代 66 年连续压力试验。请勿在日常电脑上复现失控负载。

## 范围与权利

research 下为报告及选取的评测 JSON。旧文档中的相对路径指当时的实验目录，部分指向仅本地留存的资料。未上传数据库、进度、主机监控、完整冻结运行和大型压缩包。history/Shanhai.json 记录四个归档包及独立存档指纹。此处未指定开源许可证。网页不下载外部代码或字体。没有打包第三方依赖或浏览器；构建、验证与计算站工具请从各自发行渠道安装，沿用各自许可。

The inherited commits were reconstructed from snapshots. Their dates record archival work. The two earlier V10 editions are later archival additions. Source manifests refer to original filenames. Published archives omit machine-local data and replace workspace paths in handoff notes. No project license has been selected.

## 版本演化

```text
V1 微型科学实验室 → V2 竞争理论
  ↓ 从格子到地貌
V3 潮汐原野 → V4 河海之间
  ↓ 从手动观察到自主选题
V5 未知之海 → V6 隐流图谱 → V7 四时无历
  ↓ 追踪水和物质的去向
V8 循流寻律 → V9 溯源之径
  ↓ 跨年实验与长期记录
V10 山海知微（第一期 → 第二期 → 第三期）
```
