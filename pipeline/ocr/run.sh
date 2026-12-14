#!/bin/sh
# OCR every page image in raw/<id>/jp2 into raw/<id>/hocr, then merge into one hOCR file.
#   sh ocr/run.sh sci-2   (then re-reads the Hindi lines eng+hin got wrong: ocr/relines.py)
# The page images come from the item's *_jp2.zip on archive.org (unzipped into raw/<id>/jp2, files pNNNN.jp2).
set -eu
id="$1"
cd "$(dirname "$0")/.."
docker build -q -t padkosh-ocr ocr >/dev/null
mkdir -p "raw/$id/hocr"
docker run --rm -v "$PWD/raw/$id":/w -w /w padkosh-ocr sh -c \
  'ls jp2/*.jp2 | OMP_THREAD_LIMIT=1 parallel -j"$(nproc)" "[ -s hocr/{/.}.hocr ] || tesseract {} hocr/{/.} -l eng+hin hocr >/dev/null 2>&1"'
python3 -I ocr/merge.py "$id"
# Hindi lines that came out partly Latin are read again, Hindi only (raw/$id/relines.json)
python3 -I ocr/relines.py "$id"
