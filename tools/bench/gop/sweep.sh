#!/bin/bash
# sweep.sh TH NB MODE -> one line per set: clean/restart false flags, omit and sub detection, extra flags
cd /workspace/bench-data/rb
for s in cur:cur cafe:cafe street:street h:cur_h hc:cafe_h; do b=${s%%:*}; g=${s##*:}
  /workspace/venv/bin/python $(dirname $0)/addgop.py G_$b ${GOPDIR:-/workspace/bench-data/gop}/$g.jsonl Q_$b $1 $2 $3 >/dev/null
  node /workspace/repos/tecvidtest/tools/recitation-bench/score.mjs Q_$b | grep -E "^(clean|restart|omit|sub|rep|trunc|skip|order)" | sed -E 's/n=[0-9]+ //; s/clipsWithFalseFlag=[^ ]+ \([^)]*\) //; s/notes=[0-9]+//; s/rightPlace=[^ ]+ //; s/extraFlagsElsewhere=/x/; s/falseFlags=/fp/; s/detected=/d/' | tr '\n' ' ' | sed "s/^/$b: /"; echo
done
