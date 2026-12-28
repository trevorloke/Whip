#!/bin/bash
# run.sh <from> <to> <bots> <patch>...   prints a small table for each patch
S=/tmp/claude-0/s/603226250041/scratchpad; a=$1; b=$2; bots=$3; shift 3
for P in "$@"; do echo "== $P"; nice -n 19 node --import ./register.mjs desk-deal.mjs $a $b 60 $S/x$$.jsonl $bots "$P" > $S/o$$.txt 2>&1 || tail -5 $S/o$$.txt; node --import ./register.mjs small.mjs $S/x$$.jsonl; grep -E '^(of those|plain|vote fort|a clash|vote asked)' $S/o$$.txt; done; rm -f $S/x$$.jsonl $S/o$$.txt
