Could a researcher infer seasons from rain, temperature and soil moisture without a calendar? [Grid Scientist](research/ORIGIN.md) began with a small experimental world. As the environment changes, failed forecasts can change what the researcher measures next. The current scientist runs on algorithms alone, with no LLM or API key. Future architectures could compete under the same observation constraints.

![Mountains and seas](museum/shots/v10.jpg)

## The observation boundary

```mermaid
flowchart LR
 A[Sun and atmosphere] --> B[Water and soil heat]
 B <--> C[Habitats and communities]
 B --> D[Limited stations]
 C --> D
 D --> E[Hypotheses and design]
 E --> F[Register forecast]
 F --> G[Score on arrival]
 G --> E
 E --> H[Budgeted probes and branches]
 H --> D
```

The [engine](v10/) owns hidden state. The observatory exposes limited calls and the evaluator can consult truth separately. This is a software convention. A local user can inspect source and memory. Regional aggregates may mix in held-out cells. Weather can resemble a short seasonal cycle. Results concern these simulators only.

In the [64-column holdout](research/holdout_v9.json), simple sampling beat the default planner in both noise groups. [Decadal runs](research/V10_SHANHAI.md) document recovery across segments. The V9 R66 incident remains unresolved. Large maps can exhaust memory. Next tests should vary climate, ablate mechanisms at equal cost and evaluate long-run recovery under resource limits.

## Run and reproduce

1. Visit the museum or extract the source and open index.html. V1–V4 embed their source. Later editions pair a version directory with a Node.js 24 builder. Run `node build_v10.js` in a copy because it replaces the built page.
2. In V10 start evolution (演化), pause time and start research (自主科研). Record a pending forecast, resume time and inspect the scientific history (科学史). Export a complete save before switching browsers. Closing the tab stops the simulation.
3. With Python 3.11+ and Node 24, run `python tools/verify.py --science` for selected checks in temporary directories. Run `node holdout_v9.js` in a copy to compare with research/holdout_v9.json. For guarded Windows runs install psutil and pywin32 and use the [station commands](README_V10.md) with a fresh label.
4. The inherited ten commits and tags reconstruct snapshots using archival dates. Two V10 packages were catalogued later. Early entries describe implemented capabilities. Original reports and laboratory interfaces are in Chinese.
