#!/bin/sh
# À lancer avant chaque push qui modifie la page : met à jour la version affichée et version.json
V=$(date +%Y%m%d%H%M)
sed -i "s/const APP_VERSION = '[0-9]*'/const APP_VERSION = '$V'/" index.html
printf '{"v":"%s"}' "$V" > version.json
echo "$V"
