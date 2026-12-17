#!/bin/bash
# Build every unit model at full bake quality, then pack them into the game's js/models/units.js
set -e; cd /home/user/blend; S=${1:-64}; PY=/home/user/bpyenv/bin/python
$PY trooper2.py -- rifle white out/tr_rifle.glb $S anims 0.3 2>&1 | grep WROTE
for k in medic heavy spotter engineer command; do $PY trooper2.py -- $k white out/tr_$k.glb $S none 0.3 2>&1 | grep WROTE; done
$PY trooper2.py -- colonist white out/tr_colonist.glb $S none 0.35 2>&1 | grep WROTE
$PY trooper2.py -- rifle rival out/tr_rival.glb $S none 0.35 2>&1 | grep WROTE
for s in dart fighter heavy gunboat frigate destroyer carrier; do $PY ships.py -- $s dna out/ship_dna_$s.glb $S 2>&1 | grep WROTE; $PY ships.py -- $s enemy out/ship_en_$s.glb $S 2>&1 | grep WROTE; done
for w in rock1 rock2 rock3 tree pine grass hut pod bunker turret palisade nturret post fire; do $PY env.py -- $w out/env_$w.glb $S 2>&1 | grep WROTE; done
python3 tob64.py /home/user/gal/js/models/units.js out/tr_*.glb out/ship_*.glb out/env_*.glb
ls -la /home/user/gal/js/models/units.js
