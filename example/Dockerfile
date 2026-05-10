FROM php:8.2-apache

RUN docker-php-ext-install pdo_mysql mysqli > /dev/null

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-pil \
    && rm -rf /var/lib/apt/lists/*

COPY scripts/normalize_art_upload.py /var/www/scripts/normalize_art_upload.py
