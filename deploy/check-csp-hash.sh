#!/usr/bin/env bash
# Échoue si le script de thème de front/index.html ne correspond plus au hash de la CSP (deploy/csp.txt).
# Sans ce contrôle, le navigateur bloque le script et le thème clignote sans message clair.
set -euo pipefail
cd "$(dirname "$0")/.."
body=$(python3 - <<'PY'
import re,sys
html=open('front/index.html',encoding='utf-8').read()
m=re.findall(r'<script>(.*?)</script>',html,re.S)
if len(m)!=1: sys.exit('attendu : un seul script inline dans front/index.html, trouvé %d'%len(m))
sys.stdout.write(m[0])
PY
)
actual="sha256-$(printf '%s' "$body" | openssl dgst -sha256 -binary | openssl base64 -A)"
if grep -q "'$actual'" deploy/csp.txt; then
  echo "OK : le hash du script de thème ($actual) est dans la CSP."
else
  echo "ÉCHEC : le script de thème a changé. Nouveau hash : $actual" >&2
  echo "Mets à jour deploy/csp.txt ET deploy/nginx/security-headers.conf (valeur script-src), puis relis la CSP." >&2
  exit 1
fi

# La CSP de l'en-tête Nginx doit être identique à deploy/csp.txt.
if ! grep -qF "$(tr -d '\n' < deploy/csp.txt)" deploy/nginx/security-headers.conf; then
  echo "ÉCHEC : la CSP de deploy/nginx/security-headers.conf diffère de deploy/csp.txt." >&2
  exit 1
fi
echo "OK : deploy/nginx/security-headers.conf reprend deploy/csp.txt."
