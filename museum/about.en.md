# About TerraSophia

**If a scientist had never seen spring, what would it take to recognise its return without a calendar?**

A few sunny days can make the valley warmer. A single rainstorm can turn a hillside green. To say that spring is back, the scientist needs to remember what happened last time, find a pattern and predict what should happen next.

TerraSophia brings these two stories together. A miniature world changes on its own, and a researcher tries to work out its rules from limited observations.

## A first laboratory of 81 cells

Grid Scientist began on a nine-by-nine board. Each cell was either on or off. You could arrange the neighbours any way you liked, but the rule that decided the centre’s next state was hidden.

Imagine two explanations have survived five tests. One says three lit neighbours are enough. The other says the centre must also be lit. What should the sixth experiment look like?

Keep the same three neighbours lit and flip just the centre. The explanations now disagree. **A carefully chosen experiment can tell you more for the same cost.**

[![The first laboratory](shots/v1.png)](v1.html)

## How far does a rainstorm reach?

The default map in the latest edition has 64 columns and 48 rows. Each of its 3,072 cells tracks water, heat and living things. Water and heat also move between cells. Follow a hillside through one day to see how different sciences meet.

[![Rivers and woodland in the latest edition](shots/v10.png)](v10.html)

### Morning light

**Astronomy and physics** help determine how long the day lasts and how much sunshine reaches the land. The model uses latitude, the day of the year and the time of day. The same patch receives different amounts of sunlight as the seasons change.

Wet ground needs more energy to warm by one degree. Evaporation carries heat away. Two places can spend the same time in the sun and still end up at different temperatures.

### Afternoon rain

**Meteorology and geography** connect weather elsewhere to the shape of the hillside. Wind carries moisture between cells. Once rain reaches the ground, the elevation of neighbouring land and the water already standing there help determine where it goes.

**Hydrology and soil science** follow the water onward. Surface flow depends on depth, slope and resistance along the way. Underground, some layers let water through much more easily than others. A selected underground patch can be split into finer cells. Changes in the large map affect the patch, and changes in the patch feed back into the map.

### After the rain

**Botany and ecology** extend the story beyond a single day. Plants have different rooting depths and preferences for light, warmth and salt. Water may still be available deep below a dry surface. A meadow and a forest can start to feel the drought on different days.

Green growth changes where animals find food. In controlled trials, the starting distance between wolves and deer can be changed, or hunting switched off, to see how the groups fare.

This walk through the model touches **eight natural science fields**, grouped by the questions above. Their boundaries overlap. Mathematics, statistics and computer science help calculate these changes, keep records and check the answers.

## How do we check the world?

Start with a water account. Add rainfall and incoming water to what a cell held at dawn. Subtract evaporation and outgoing water. Include both surface and underground stores. Does the calculation agree with what is left at dusk? Water leaving a meadow for the river should show up in the river.

Even a balanced account leaves questions about speed and route. A default cell is about 20 kilometres across and summarises a whole area. Use the world to explore how water travels after rain. It cannot forecast tomorrow’s level in your local stream.

## The scientist sees less than you do

You can switch layers and survey the map. The scientist receives station readings and permitted summaries. It has no handbook of the hidden rules. Measurements and experiments have a cost. Spending the budget at the river mouth may leave nothing for the hillside.

Suppose a river holds the same amount of water at dawn and dusk. Was it quiet all day, or did water arrive in the morning and leave in the afternoon?

1. **Keep competing ideas.** Work out which records each story explains.
2. **Choose another reading.** Both stories agree about dusk. They might disagree at noon, making midday a useful time to measure.
3. **Write down a forecast.** The scientist can run its own model ahead without changing the river outside it.
4. **Wait for the answer.** Advance the world, collect the next reading and compare. If both guesses fail, keep the failure on record.

In one V9 experiment, the scientist carefully chose when to measure. A simpler approach recovered flow paths more accurately by taking rough measurements in 20 nearly equal intervals. Even a very precise reading can miss a reversal between visits.

[See the original experiment in Chinese →](?read=V9实测与性能)

## Follow a forecast yourself

Start evolution (演化) and let the stations gather readings. Pause time and enable research (自主科研). The scientist can still work through existing records while the world stands still.

Choose a pending forecast and make your own guess. Resume evolution and check the research history (科学史). If the scientist is waiting, see whether the day it needs has arrived.

## What happens as the world grows richer?

We want to follow two changes together. What surprises emerge as sunlight, water, soil and life interact? As the scientist gains experience, can it learn to ask questions it missed before?

Imagine moving a scientist from a wet valley to a dry mountain. Will it reuse the old rule for plant growth or check for deep soil water first? How many failed predictions will it take to change its mind?

Today the scientist uses algorithms and needs no language model. Future researchers could use different approaches while facing the same river, the same readings and the same budget. Which would spot a missing piece first? Which would recognise when the evidence is too thin to decide?

[Start with 81 cells](v1.html) · [Visit the museum](./#museum) · [Browse the development notes](?records)
