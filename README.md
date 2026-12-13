# TerraSophia · 山海求知

[演化博物馆 / Museum](https://slenlan233.github.io/TerraSophia/)　·　[启动 / Launch V10](https://slenlan233.github.io/TerraSophia/v10.html)　·　[中文](README.md) / [English](README.en.md)

**An evolving world. An evolving understanding.**  
世界不断演化，认知不断生长。

如果不给一位研究员看日历，只让它观察气温、土壤和草木，它能自己发现季节吗？

TerraSophia 最早叫 Grid Scientist。起初，世界只有 81 个格子。你点亮中心格旁边的几个邻居，研究员就要猜下一刻中心格会亮还是灭。实验次数有限，它还得自己决定，下一次改动哪几个格子最有用。

![山海知微的河岸、森林与研究面板](museum/shots/v10.png)

## 一场雨，两种看法

在《山海知微》里，你可以沿着山坡往下看。雨落进土里，顺着坡流进河道，或在太阳下慢慢蒸发。一片草地今天还能不能保持湿润，和昨天的天气、脚下的土壤、附近的水流都有关系。

研究员能看到的比你少。它靠测站收集读数，还要决定把有限的测量机会用在哪里。假如一条河早晚水位一样，中午有没有涨过水？多测一次，可能就会改变它的判断。

我们想看看，当世界变得越来越丰富，研究员能不能提出更好的问题，发现自己猜错的地方，再把学到的东西带到另一片陌生的土地上。

## 第一次来，试着跟踪一条预测

打开[山海知微](https://slenlan233.github.io/TerraSophia/v10.html)，先开「演化」积累读数，再暂停时间，打开「自主科研」。选一条还在等待验证的预测，记下它说的事。让世界继续往前走，到「科学史」看看结果。

[详细介绍](https://slenlan233.github.io/TerraSophia/?about) · [从 81 格开始](https://slenlan233.github.io/TerraSophia/v1.html) · [开发与实验记录](https://slenlan233.github.io/TerraSophia/?records)

离线体验可在解压后打开 [lab/index.html](lab/index.html)。当前研究员用算法自主选题和验证，不需要大语言模型或密钥。长期运行请看[本地计算站指南](lab/README_V10.md)。


<details>
<summary>查看历代版本与研究方法</summary>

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

</details>

[CHANGELOG](CHANGELOG.md) · [History](docs/History.md) · [Methods](docs/Methods.md) · [SHA-256](history/SHA256SUMS) · [Release guide](docs/PUBLISH.md)
