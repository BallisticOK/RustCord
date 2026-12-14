#!/bin/sh
set -e

if [ -z "$DOMAIN" ]; then
    echo "Set DOMAIN to your website's address, for example DOMAIN=rustcord.example.com" >&2
    exit 1
fi

# DOMAIN may start with http:// to serve plain HTTP behind another reverse proxy.
host="${DOMAIN#http://}"
host="${host#https://}"
host="${host%%/*}"
url="${SITE_URL:-https://$host}"
url="${url%/}"

# Copy a fresh set of files each start so a changed DOMAIN takes effect on restart.
rm -rf /srv/*
cp -a /site-template/. /srv/
find /srv -type f \( -name '*.html' -o -name '*.xml' -o -name '*.txt' -o -name '*.sh' -o -name '*.json' \) \
    -exec sed -i "s#https://rustcord-site-url.invalid#$url#g" {} +

echo "Serving the RustCord website at $url"
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
