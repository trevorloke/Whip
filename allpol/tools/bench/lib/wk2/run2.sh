#!/bin/bash
# run2.sh <from> <to> <bots> then pairs: <D patch> <R patch>
S=/tmp/claude-0/s/603226250041/scratchpad; a=$1; b=$2; bots=$3; shift 3
while [ $# -gt 1 ]; do echo "== $1  $2"; nice -n 19 node --import ./register.mjs desk-deal.mjs $a $b 60 $S/x$$.jsonl $bots "$1" '{}' "$2" > $S/o$$.txt 2>&1 || tail -5 $S/o$$.txt; node --import ./register.mjs small.mjs $S/x$$.jsonl; shift 2; done; rm -f $S/x$$.jsonl $S/o$$.txt
