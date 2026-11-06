#!/usr/bin/env bash
# Testa a API MES com os 5 eventos do roteiro (Linux, Mac ou Codespaces).
# Uso: ./testar.sh https://SUA-API.onrender.com [TOKEN]
BASE=${1:-http://localhost:4321}
AUTH=()
[ -n "$2" ] && AUTH=(-H "Authorization: Bearer $2")
OP="OP-TESTE-$(date +%H%M%S)"
post() { printf '%-18s -> ' "$1"; curl -s -o /dev/null -w '%{http_code}\n' -X POST "$BASE/api/Events/$1" -H 'Content-Type: application/json' "${AUTH[@]}" -d "$2"; }
post order/movedin    "{\"componentId\":1,\"trackingCode\":\"$OP\",\"timeStamp\":\"2026-11-04T10:00:00Z\"}"
post process/started  "{\"componentId\":1,\"processCode\":\"1\",\"trackingCode\":\"$OP\",\"timeStamp\":\"2026-11-04T10:00:05Z\"}"
post process/finished "{\"componentId\":1,\"processCode\":\"1\",\"trackingCode\":\"$OP\",\"timeStamp\":\"2026-11-04T10:00:30Z\"}"
post order/movedout   "{\"componentId\":1,\"trackingCode\":\"$OP\",\"timeStamp\":\"2026-11-04T10:00:35Z\"}"
post order/completed  "{\"componentId\":4,\"trackingCode\":\"$OP\",\"timeStamp\":\"2026-11-04T10:05:00Z\"}"
echo; curl -s "$BASE/api/Events/order/$OP"; echo; echo; curl -s "$BASE/api/Events/metrics"; echo
