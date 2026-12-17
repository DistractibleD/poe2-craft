# PoE2 Craft Helper

A small static page for Path of Exile 2 crafting: pick an item base and see every mod it can roll,
with all tiers, item level needed and prefix/suffix, including desecrated (Abyss lord) mods.
Search with a number (`life 150`) to find which tier a value belongs to, or paste an item
(Ctrl+C in game) to get the tier of each mod.

Live page: https://distractibled.github.io/poe2-craft/

## Data
`data/mods.json` is exported from [Path of Building Community (PoE2)](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2)'s
data files (`ModItem`, `ModVeiled` = desecrated, `ModCorrupted`, `ModJewel`, item bases) by a
script kept outside this repo. Regenerate when PoB updates. PoB keeps no real spawn weights
(only 0/1), so the page shows what *can* roll, not how likely it is.

Fan-made, not affiliated with Grinding Gear Games. Item data © Grinding Gear Games.
