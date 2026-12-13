# TerraSophia · 山海求知

[演化博物馆 / Museum](https://slenlan233.github.io/TerraSophia/)　·　[启动 / Launch V10](https://slenlan233.github.io/TerraSophia/v10.html)　·　[中文](README.md) / [English](README.en.md)

**An evolving world. An evolving understanding.**  
世界不断演化，认知不断生长。

Could a scientist discover seasons from temperature, soil and leaves without ever seeing a calendar?

TerraSophia began as Grid Scientist, a world of just 81 cells. Light up a few neighbours and the scientist has to predict whether the centre will light up next. With only a few experiments to spend, it also has to decide which cells to change.

![Rivers, woodland and the research panel](museum/shots/v10.png)

## One rainstorm, two perspectives

Follow rain down a hillside. Some soaks into soil, some reaches a stream, and some evaporates in the sun. Whether a meadow stays damp today depends on yesterday’s weather, the soil underfoot and water arriving from nearby ground.

The scientist sees less than you do. It relies on station readings and has to choose where to spend a limited budget. If the river is at the same level at dawn and dusk, could it have risen at noon? One more reading might change the answer.

As the world grows richer, can the scientist ask better questions, notice its mistakes and carry what it learns to unfamiliar landscapes?

## Follow a forecast

[Open the latest world](https://slenlan233.github.io/TerraSophia/v10.html). Start evolution (演化) to gather readings. Pause time, enable research (自主科研) and pick a pending forecast. Resume evolution and check the result in the research history (科学史).

[About the project](https://slenlan233.github.io/TerraSophia/?about) · [Start with 81 cells](https://slenlan233.github.io/TerraSophia/v1.html) · [Development notes](https://slenlan233.github.io/TerraSophia/?records)

For offline use, extract the repository and open [lab/index.html](lab/index.html). The current scientist runs without a language model or API key. See the [local station guide](lab/README_V10.md) for longer studies.


<details>
<summary>Browse editions and research methods</summary>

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

</details>

[CHANGELOG](CHANGELOG.md) · [History](docs/History.md) · [Methods](docs/Methods.md) · [SHA-256](history/SHA256SUMS) · [Release guide](docs/PUBLISH.md)
