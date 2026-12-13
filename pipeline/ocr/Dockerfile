# Tesseract 5 with English and Hindi, for scans whose archive.org OCR is unusable.
FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-hin tesseract-ocr-eng parallel \
  && rm -rf /var/lib/apt/lists/*
