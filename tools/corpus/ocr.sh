#!/bin/bash
# usage: ocr.sh start end
for ((p=$1; p<=$2; p++)); do
  n=$(printf "%03d" $p)
  [ -f q-$n.txt ] && continue
  pdftoppm -r 130 -f $p -l $p -gray -png /mnt/user-data/uploads/algebra-serge-lang.pdf q-tmp >/dev/null 2>&1
  f=$(ls q-tmp*.png | head -1); tesseract $f q-$n -l eng >/dev/null 2>&1; rm -f q-tmp*.png
done
