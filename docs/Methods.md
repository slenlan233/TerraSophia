# 从读数到理论 · From readings to theories

## 一次可以亲手检查的实验

打开 V1，固定噪声与预算。先让中心格为空，改变周围活格数，再保持邻居不变，只翻转中心格。9×9 的画面在此只服务于一个局部问题。中心原状态有两种，八邻域计数有九种，共有 18 种组合。观察哪种实验让剩余假说的预测分歧最大。比较策略时记录种子、噪声、预算和揭晓前的预测。

V1 的 posterior、predictive 和 ig 把候选 h 的权重按观测似然更新。给定实验 x 和结果 y，后验与 p(y | x,h) p(h) 成正比。期望信息增益是当前熵减去按预测概率加权的后验熵。若真实规则不在假设族内，低熵也可能意味着自信地犯错。V2 的 expand 扩展模型后会重放已有数据。

## 在会变化的世界中取证

以 V10 为例，world.js 维护状态，transport.js 和 physics.js 处理相邻单元搬运和垂直柱变化，生态与地表反馈改变后续条件。对库存 S 的核算可写成 ΔS = 输入 − 输出 + 内部源汇。核算要声明空间边界、步长、单位和被截断的流量。数值守恒不足以验证真实地球的参数。

测站决定能看见什么，研究预算决定何时再看。比较含历史与不含历史的预测时，先按时间分开拟合、选择和未来验证。技能分 1 − MSE(模型) / MSE(基线) 可以为负，基线误差接近零时应另行报告。不要将同一个世界的相邻格当成独立种子。

## 终点相同，路径可能不同

A 向 B 运出 3 单位，当天 B 又返还 3 单位。两个库存的日变化都为零，但实际总搬运量为 6。V9 因此用所有有向边上的 Σ|估计 − 真值| / Σ真值衡量路径恢复。分母为零时没有相对误差可解释。真值只用于评分。普通仪器和高噪组各 32 柱，默认方法为 7.09% 和 10.20%，等时近似 20 段粗测为 6.23% 和 7.18%。两组世界不同，组内按相同样本比较。详见 [路径协议](V9实测与性能.md)。

## Reproducibility notes

In V1 compare interventions with the centre held fixed, then flip only the centre. Two centre states and nine neighbour counts give 18 possible designs. Expected information gain subtracts expected posterior entropy from current entropy. A concentrated posterior can still miss an out-of-family rule.

In later worlds track storage changes across a specified boundary. Equal daily endpoints can hide opposing transfers. V9 scores absolute edge errors summed over directed edges, divided by total true transported mass. Reserve truth for scoring. Split fitting, selection and prospective testing in time, compare equal budgets, and report dependent samples as such. The software interface separates observations from state by convention. Running arbitrary code in the same browser offers no security boundary.

## 运行架构

```text
  日照、风雨 → 水和热的流动 ↔ 土壤、植物与动物
                       ↓
                    测站读数 ←── 选择补测地点
                       ↓             ↑
                   比较不同解释 ──────┘
                       ↓
              写下预测 → 等待新读数 → 修正解释
```
