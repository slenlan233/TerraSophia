<img src="museum/mark.svg" width="60" alt="TerraSophia">

# TerraSophia · 山海求知

[演化博物馆 / Museum](https://slenlan233.github.io/TerraSophia/)　·　[启动 / Launch V10](https://slenlan233.github.io/TerraSophia/v10.html)　·　[中文](README.md) / [English](README.en.md)

**An evolving world. An evolving understanding.**  
世界不断演化，认知不断生长。

Could a researcher infer seasons from rain, temperature and soil moisture without a calendar? [Grid Scientist](research/ORIGIN.md) began with a small experimental world. As the environment changes, failed forecasts can change what the researcher measures next. The current scientist runs on algorithms alone, with no LLM or API key. Future architectures could compete under the same observation constraints.

![Mountains and seas](museum/shots/v10.png)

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


## Version history

```mermaid
flowchart TD
  E0["v1 · A miniature laboratory"] --> E1
  E1["v2 · Rival theories"] --> E2
  E2["v3 · Tidal fields"] --> E3
  E3["v4 · River to sea"] --> E4
  E4["v5 · Unknown seas"] --> E5
  E5["v6 · Hidden currents"] --> E6
  E6["v7 · Seasons without calendars"] --> E7
  E7["v8 · Following fluxes"] --> E8
  E8["v9 · Tracing paths"] --> E9
  E9["v10-stage1 · Mountains, seas & microcosms"] --> E10
  E10["v10-stage2 · Mountains, seas & microcosms"] --> E11
  E11["v10-stage3 · Mountains, seas & microcosms"]
```

|Edition|World and method|
|---|---|
|[v1 · A miniature laboratory](https://slenlan233.github.io/TerraSophia/v1.html)|A 9×9 binary grid. Posterior predictions rank interventions on the central cell and its neighbours by information gain.|
|[v2 · Rival theories](https://slenlan233.github.io/TerraSophia/v2.html)|Noisy grid experiments update competing models. Expansion replays earlier evidence.|
|[v3 · Tidal fields](https://slenlan233.github.io/TerraSophia/v3.html)|Terrain, wind and memory shape a changing field. Probes target cells before separate scoring.|
|[v4 · River to sea](https://slenlan233.github.io/TerraSophia/v4.html)|Rivers, salinity and temperature shape habitats. The researcher seeks disagreements between rules.|
|[v5 · Unknown seas](https://slenlan233.github.io/TerraSophia/v5.html)|Climate and monitoring stations meet a restricted tool interface. Least squares, trees and harmonics compete.|
|[v6 · Hidden currents](https://slenlan233.github.io/TerraSophia/v6.html)|Fit latent fields to spatial residuals, resample peaks and audit on reserved stations.|
|[v7 · Seasons without calendars](https://slenlan233.github.io/TerraSophia/v7.html)|Heat flux, soil columns and phenology. K-means and autocorrelation extract regimes from undated readings.|
|[v8 · Following fluxes](https://slenlan233.github.io/TerraSophia/v8.html)|Air and surface water transport. Nonnegative flux networks and tracers test balances between stores.|
|[v9 · Tracing paths](https://slenlan233.github.io/TerraSophia/v9.html)|Within-day recirculation. Dynamic programming allocates observation windows and workers run the model.|
|[v10-stage1 · Mountains, seas & microcosms](https://slenlan233.github.io/TerraSophia/v10-stage1.html)|Heat experiments and transition operators, tiered archives, rolling checkpoints and a watchdog.|
|[v10-stage2 · Mountains, seas & microcosms](https://slenlan233.github.io/TerraSophia/v10-stage2.html)|Optional adaptive hydrodynamics and a guarded local station with SQLite archives for multi-year studies.|
|[v10-stage3 · Mountains, seas & microcosms](https://slenlan233.github.io/TerraSophia/v10.html)|Diverse communities and coupled subsurface grids. Theory rollouts, method selection and prospective tests run alongside column parallelism.|


[CHANGELOG](CHANGELOG.md) · [History](docs/History.md) · [Methods](docs/Methods.md) · [SHA-256](history/SHA256SUMS) · [Release guide](PUBLISH.md)
