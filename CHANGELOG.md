# TerraSophia · CHANGELOG

Snapshots in research order · 原有快照按研究顺序排列，时间戳为整理时间。性能测试的工作负载各异。

## v1 · 微型科学实验室 / A miniature laboratory

9×9 二元格，改变中心及八邻域。后验预测与期望信息增益选择实验。

build 与 ig 可比较不同邻域。结论受候选规则限制。

A 9×9 binary grid. Posterior predictions rank interventions on the central cell and its neighbours by information gain.

Inspect build and ig to compare neighbourhoods. Inference is bounded by the rule set.

**历史计时 / Historical timing**　未见统一性能基准 / No comparable benchmark archived.

[运行 / Run](https://slenlan233.github.io/TerraSophia/v1.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v1.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/ORIGIN.md)

早期条目以源码和浏览器启动检查为据，构想文件提供历史背景。Early entries describe implementation and launch checks only.


## v2 · 竞争理论 / Rival theories

在噪声读数下更新竞争模型，扩展假设集后重放历史。

expand 会重新计权，不能生成任意新机制。

Noisy grid experiments update competing models. Expansion replays earlier evidence.

Expansion revises weights within a programmed family.

**历史计时 / Historical timing**　未见统一性能基准 / No comparable benchmark archived.

[运行 / Run](https://slenlan233.github.io/TerraSophia/v2.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v2.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/ORIGIN.md)

早期条目以源码和浏览器启动检查为据，构想文件提供历史背景。Early entries describe implementation and launch checks only.


## v3 · 潮汐原野 / Tidal fields

把风、地形和记忆引入动态原野，用探针选点并在新样本评分。

grade 区分取样和评分，短期拟合不足以识别隐藏驱动。

Terrain, wind and memory shape a changing field. Probes target cells before separate scoring.

Separate scoring in grade cannot establish the cause of hidden forcing.

**历史计时 / Historical timing**　未见统一性能基准 / No comparable benchmark archived.

[运行 / Run](https://slenlan233.github.io/TerraSophia/v3.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v3.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/ORIGIN.md)

早期条目以源码和浏览器启动检查为据，构想文件提供历史背景。Early entries describe implementation and launch checks only.


## v4 · 河海之间 / River to sea

河网、温度、盐度与动物栖息地。研究员寻找候选规则分歧最大的样本。

study 记录候选损失。相关地块不能当独立重复。

Rivers, salinity and temperature shape habitats. The researcher seeks disagreements between rules.

study tracks rule losses. Spatially linked cells are dependent.

**历史计时 / Historical timing**　未见统一性能基准 / No comparable benchmark archived.

[运行 / Run](https://slenlan233.github.io/TerraSophia/v4.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v4.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/ORIGIN.md)

早期条目以源码和浏览器启动检查为据，构想文件提供历史背景。Early entries describe implementation and launch checks only.


## v5 · 未知之海 / Unknown seas

连续气候与测站。研究员调用受限工具，用最小二乘、条件树和谐波竞争预测。

12 种子响应台上，隐藏随机相位下主动策略基本没有优势。留区可能经汇总泄漏信息。

Climate and monitoring stations meet a restricted tool interface. Least squares, trees and harmonics compete.

Across 12 response-bench seeds, active sampling showed little advantage under hidden random phase. Aggregates can include held-out regions.

**历史计时 / Historical timing**　2.46–16.24 ms/step · simulation only

[运行 / Run](https://slenlan233.github.io/TerraSophia/v5.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v5.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/V5说明与实验记录.md)


## v6 · 隐流图谱 / Hidden currents

对空间基线残差拟合隐场，在峰值附近补测，另留测点审计。

新增四个困难种子的六个源中五个定位到一格内。核形与成本同时变化。

Fit latent fields to spatial residuals, resample peaks and audit on reserved stations.

Five of six sources fell within one cell on four added hard seeds. Kernel and sampling cost changed together.

**历史计时 / Historical timing**　2.53 ms/day · 64×48

[运行 / Run](https://slenlan233.github.io/TerraSophia/v6.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v6.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/V6说明与实验记录.md)


## v7 · 四时无历 / Seasons without calendars

热通量、垂直土柱与物候。用 k-means 和自相关从无日期读数提取状态。

种子 9 第八轮温度技能分，引用旧知识 −0.511，去掉引用 0.143。短周期未必是季节。

Heat flux, soil columns and phenology. K-means and autocorrelation extract regimes from undated readings.

Seed 9, round 8 temperature skill fell from 0.143 to −0.511 with prior knowledge. Short cycles need not be seasons.

**历史计时 / Historical timing**　11.67 ms/day · 64×48

[运行 / Run](https://slenlan233.github.io/TerraSophia/v7.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v7.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/V7科学方法与实测记录.md)


## v8 · 循流寻律 / Following fluxes

空气与地表水输运。非负通量网络与示踪实验检验库之间的守恒关系。

六组热源开关对照中，两组均在相同四个世界出现温度残差，无法可靠归因。

Air and surface water transport. Nonnegative flux networks and tracers test balances between stores.

Across six paired tests the same four worlds showed residuals with heat on and off. Attribution failed.

**历史计时 / Historical timing**　48.75 ms/day · 64×48

[运行 / Run](https://slenlan233.github.io/TerraSophia/v8.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v8.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/V8科学方法与实测记录.md)


## v9 · 溯源之径 / Tracing paths

日内物质回流，动态规划分配分窗观测，Worker 承担计算。

普通仪器 32 柱路径误差，默认 7.09%，等时近似粗测 6.23%。R66 长跑事故根因未定，避免长期无人值守。

Within-day recirculation. Dynamic programming allocates observation windows and workers run the model.

Mean path error on 32 ordinary columns was 7.09% by default versus 6.23% for coarse near-uniform sampling. R66 failure remains unresolved. Avoid unattended runs.

**历史计时 / Historical timing**　19.20 ms/day · 64×48

[运行 / Run](https://slenlan233.github.io/TerraSophia/v9.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v9.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/V9实测与性能.md)


## v10-stage1 · 十年之约 · 一期 / Decadal study I

热量实验与转移算子，分层冷档、多代检查点和独立看门狗。

早期冻结引擎 9119 完成 3650 日，固定测量仍占优。新机制未参与旧实验。

Heat experiments and transition operators, tiered archives, rolling checkpoints and a watchdog.

Frozen seed 9119 reached day 3650. Fixed sampling still won on paths. Later mechanisms were absent.

**历史计时 / Historical timing**　871 s · 9119

[运行 / Run](https://slenlan233.github.io/TerraSophia/v10-stage1.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/history/stage1/grid_scientist_v10.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/V10_REPORT.md)

补录版本，请使用标签内 history/stage1/grid_scientist_v10.html。Use this path inside the supplemental tag.


## v10-stage2 · 十年之约 · 万象求真 / Decadal study II

自适应水动力可选，本地受保护站支持 SQLite 冷档，追踪跨年研究。

247159 完成 728 项前瞻检验，未开自适应。第十年最慢分段 P99 达 4.32 秒。

Optional adaptive hydrodynamics and a guarded local station with SQLite archives for multi-year studies.

Seed 247159 completed 728 prospective checks with adaptation off. Year ten’s slowest segment reached 4.32 s at P99.

**历史计时 / Historical timing**　972.56 s · 389 MiB

[运行 / Run](https://slenlan233.github.io/TerraSophia/v10-stage2.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/history/stage2/grid_scientist_v10.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/V10_STAGE2.md)

补录版本，请使用标签内 history/stage2/grid_scientist_v10.html。Use this path inside the supplemental tag.


## v10 · 山海知微 / Mountains, seas & microcosms

复合群落与双向嵌套地下格。理论世界、方法选择与未来核验并行，支持 CPU 分列。

31042 分四段运行 3650 日，728 项完成检验，不代表全部获支持。最大地图仍有内存风险。

Diverse communities and coupled subsurface grids. Theory rollouts, method selection and prospective tests run alongside column parallelism.

Seed 31042 ran 3,650 days in four segments. 728 completed tests do not imply 728 confirmations. Large maps still risk memory pressure.

**历史计时 / Historical timing**　495.81 s · 565 MiB

[运行 / Run](https://slenlan233.github.io/TerraSophia/v10.html) · [源码 / Source](https://github.com/slenlan233/TerraSophia/blob/main/lab/grid_scientist_v10.html) · [记录 / Record](https://github.com/slenlan233/TerraSophia/blob/main/research/V10_SHANHAI.md)
