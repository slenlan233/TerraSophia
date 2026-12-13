# Grid Scientist · 网格科学家

**如果不告诉研究者世界的规则，它能靠实验发现多少？**

Grid Scientist is an offline browser lab for studying how an autonomous agent discovers the rules of a simulated world.

## 开始实验

下载并解压仓库，双击 [index.html](index.html) 选择一代，或直接打开 [grid_scientist_v10.html](grid_scientist_v10.html) 运行 V10。GitHub 文件页展示源码，请在本地浏览器打开下载的文件。

第一次体验建议先开「演化」，观察测站如何积累数据。暂停演化，只开「自主科研」，看看哪些预测还在等待证据。再推进日期，回到「科学史」核对结果。详见 [山海知微运行指南](README_V10.md)。

## 演化史

| 标签 | 实验室 | 值得一试的问题 |
| --- | --- | --- |
| `v1` | [微型科学实验室](grid_scientist_v1.html) | 实验次数有限，怎样挑出最有信息量的一次干预？ |
| `v2` | [竞争理论](grid_scientist_v2.html) | 什么观测能推翻当前最看好的理论？ |
| `v3` | [潮汐原野](grid_scientist_v3.html) | 风、雨季和过去的状态怎样影响原野生长？ |
| `v4` | [河海之间](grid_scientist_v4.html) | 沿河走向海口，地势、水分和盐分如何变化？ |
| `v5` | [未知之海](grid_scientist_v5.html) | 让世界自行演化，观测站会主动研究什么？ |
| `v6` | [隐流图谱](grid_scientist_v6.html) | 从有限的观测中，能否推断看不见的流动？ |
| `v7` | [四时无历](grid_scientist_v7.html) | 没有日历，怎样从观测中辨认季节？ |
| `v8` | [循流寻律](grid_scientist_v8.html) | 追踪物质的去向，能否找出守恒关系？ |
| `v9` | [溯源之径](grid_scientist_v9.html) | 只在一天结束时采样，会漏掉哪些中途的回流？ |
| `v10` | [山海知微](grid_scientist_v10.html) | 在多尺度生态系统里，哪些理论经得住未来观测的检验？ |

本仓库按留存的版本快照逐代重建。每个标签包含当代和此前的网页，提交日期是整理日期。大型实验存档、运行数据库与缓存另存。

## 从源码构建

V1 至 V4 的源码就在 HTML 内。V5 起，每代的模块位于对应的版本目录。在仓库根目录运行 `node build_v10.js` 可重新生成 V10 的独立网页。
