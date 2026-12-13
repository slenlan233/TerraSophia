<img src="museum/mark.svg" width="60" alt="TerraSophia">

# TerraSophia · 山海求知

[演化博物馆 / Museum](https://slenlan233.github.io/TerraSophia/)　·　[启动 / Launch V10](https://slenlan233.github.io/TerraSophia/v10.html)　·　[中文](README.md) / [English](README.en.md)

**An evolving world. An evolving understanding.**  
世界不断演化，认知不断生长。

如果一位研究者只能看到雨量、温度和土壤湿度，它能从读数中辨认季节吗？[Grid Scientist 的原始构想](research/ORIGIN.md)把这个问题放进微型世界。世界可以演化，研究者也能根据失败改变取样与理论。这个开放的研究问题贯穿项目。当前研究者采用纯算法，无需 LLM 或密钥，未来可以在同一观测边界下比较新的智能架构。

![山海知微运行截图](museum/shots/v10.png)

## 世界如何被认识

```mermaid
flowchart LR
 A[太阳与大气] --> B[水热输运与土柱]
 B <--> C[群落与栖息地]
 B --> D[有限测站]
 C --> D
 D --> E[假说与实验选择]
 E --> F[登记未来预测]
 F --> G[到期评分与修订]
 G --> E
 E --> H[付费取样或受控分支]
 H --> D
```

[V10](v10/) 的自然状态、观测接口和候选理论分工不同。观测站限制可调用工具与预算，评价程序另用隐藏状态核对预测。接口隔离依赖代码约定，单机网页不能防止读源码或访问内存。留区可能经聚合量进入训练，短时间序列的周期峰也可能只是天气波动。不可直接外推到真实地球或通用科学智能。

V9 的 [64 柱留出实验](research/holdout_v9.json)发现，简单分窗在普通与高噪组均优于默认规划。V10 的 [分段十年实验](research/V10_SHANHAI.md)展示了长期记录与恢复能力。R66 事故未完全归因，最大地图仍有压力风险。接下来值得在等预算下做跨气候盲测、机制消融和受保护的长期恢复验证。

## 复现与浏览

1. 在线进入演化馆，或解压源码双击根目录 index.html。V1–V4 的代码都在单页内。V5 起模块和构建器按代配对，Node.js 24 执行 `node build_v10.js` 会重写当前目录成品，请在副本运行。
2. 首次推荐《山海知微》默认地图，先开演化，再暂停日期并开启自主科研。记下一条待检验预测，继续演化，在科学史核对到期结果。导出完整存档再换浏览器。网页关闭后不会继续计算。
3. Python 3.11+ 与 Node 24 下运行 `python tools/verify.py --science`，在临时目录核对快照并运行选定测试。复查 V9 请在副本执行 `node holdout_v9.js`，与 research 中的同名 JSON 对照。Windows 长跑请按[本地站指南](README_V10.md)安装 psutil 和 pywin32。
4. 历史仓库已按快照重建，保留原十次提交与标签。两个 V10 阶段另行补录。日期仅反映整理时间。早期版本只陈述源码能力，未给出无依据的成绩。


## 版本演化

```mermaid
flowchart TD
  E0["v1 · 微型科学实验室"] --> E1
  E1["v2 · 竞争理论"] --> E2
  E2["v3 · 潮汐原野"] --> E3
  E3["v4 · 河海之间"] --> E4
  E4["v5 · 未知之海"] --> E5
  E5["v6 · 隐流图谱"] --> E6
  E6["v7 · 四时无历"] --> E7
  E7["v8 · 循流寻律"] --> E8
  E8["v9 · 溯源之径"] --> E9
  E9["v10-stage1 · 山海知微"] --> E10
  E10["v10-stage2 · 山海知微"] --> E11
  E11["v10-stage3 · 山海知微"]
```

|版本|世界与研究方法|
|---|---|
|[v1 · 微型科学实验室](https://slenlan233.github.io/TerraSophia/v1.html)|9×9 二元格，改变中心及八邻域。后验预测与期望信息增益选择实验。|
|[v2 · 竞争理论](https://slenlan233.github.io/TerraSophia/v2.html)|在噪声读数下更新竞争模型，扩展假设集后重放历史。|
|[v3 · 潮汐原野](https://slenlan233.github.io/TerraSophia/v3.html)|把风、地形和记忆引入动态原野，用探针选点并在新样本评分。|
|[v4 · 河海之间](https://slenlan233.github.io/TerraSophia/v4.html)|河网、温度、盐度与动物栖息地。研究员寻找候选规则分歧最大的样本。|
|[v5 · 未知之海](https://slenlan233.github.io/TerraSophia/v5.html)|连续气候与测站。研究员调用受限工具，用最小二乘、条件树和谐波竞争预测。|
|[v6 · 隐流图谱](https://slenlan233.github.io/TerraSophia/v6.html)|对空间基线残差拟合隐场，在峰值附近补测，另留测点审计。|
|[v7 · 四时无历](https://slenlan233.github.io/TerraSophia/v7.html)|热通量、垂直土柱与物候。用 k-means 和自相关从无日期读数提取状态。|
|[v8 · 循流寻律](https://slenlan233.github.io/TerraSophia/v8.html)|空气与地表水输运。非负通量网络与示踪实验检验库之间的守恒关系。|
|[v9 · 溯源之径](https://slenlan233.github.io/TerraSophia/v9.html)|日内物质回流，动态规划分配分窗观测，Worker 承担计算。|
|[v10-stage1 · 山海知微](https://slenlan233.github.io/TerraSophia/v10-stage1.html)|热量实验与转移算子，分层冷档、多代检查点和独立看门狗。|
|[v10-stage2 · 山海知微](https://slenlan233.github.io/TerraSophia/v10-stage2.html)|自适应水动力可选，本地受保护站支持 SQLite 冷档，追踪跨年研究。|
|[v10-stage3 · 山海知微](https://slenlan233.github.io/TerraSophia/v10.html)|复合群落与双向嵌套地下格。理论世界、方法选择与未来核验并行，支持 CPU 分列。|


[CHANGELOG](CHANGELOG.md) · [History](docs/History.md) · [Methods](docs/Methods.md) · [SHA-256](history/SHA256SUMS) · [Release guide](PUBLISH.md)
