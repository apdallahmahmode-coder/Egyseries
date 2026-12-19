#!/bin/bash
# ينشر firestore.rules من الريبو على مشروع cinemazika عبر Firebaserules REST API.
set -e
cd /tmp
curl -sSL -o r.rules https://raw.githubusercontent.com/apdallahmahmode-coder/Egyseries/main/firestore.rules
echo "bytes=$(wc -c < r.rules)"
jq -Rs '{source:{files:[{name:"firestore.rules",content:.}]}}' r.rules > b.json
TOK=$(gcloud auth print-access-token)
REL=$(curl -s -H "Authorization: Bearer $TOK" https://firebaserules.googleapis.com/v1/projects/cinemazika/releases | jq -r '.releases[0].name')
echo "REL=$REL"
RS=$(curl -s -X POST -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" -d @b.json https://firebaserules.googleapis.com/v1/projects/cinemazika/rulesets | jq -r .name)
echo "RULESET=$RS"
curl -s -X PATCH -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" -d "{\"name\":\"$REL\",\"rulesetName\":\"$RS\"}" "https://firebaserules.googleapis.com/v1/$REL?updateMask=rulesetName" | head -c 600
echo
