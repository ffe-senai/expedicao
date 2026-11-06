# Testa a API MES com os 5 eventos do roteiro do professor (PowerShell do Windows).
# Uso:  .\testar.ps1 https://SUA-API.onrender.com        (ou sem nada para http://localhost:4321)
# Se a API tiver API_TOKEN:  .\testar.ps1 https://SUA-API.onrender.com SEU_TOKEN
param([string]$Base = "http://localhost:4321", [string]$Token = "")
$headers = @{ "Content-Type" = "application/json" }
if ($Token) { $headers["Authorization"] = "Bearer $Token" }
$op = "OP-TESTE-" + (Get-Date -Format "HHmmss")
$agora = [DateTime]::UtcNow
function T($s) { $agora.AddSeconds($s).ToString("yyyy-MM-ddTHH:mm:ssZ") }
$passos = @(
  @("order/movedin",     @{ componentId = 1; trackingCode = $op; timeStamp = (T 0) }),
  @("process/started",   @{ componentId = 1; processCode = "1"; trackingCode = $op; timeStamp = (T 5) }),
  @("process/finished",  @{ componentId = 1; processCode = "1"; trackingCode = $op; timeStamp = (T 30) }),
  @("order/movedout",    @{ componentId = 1; trackingCode = $op; timeStamp = (T 35) }),
  @("order/completed",   @{ componentId = 4; trackingCode = $op; timeStamp = (T 300) })
)
foreach ($p in $passos) {
  try {
    $r = Invoke-WebRequest -Method Post -Uri "$Base/api/Events/$($p[0])" -Headers $headers -Body ($p[1] | ConvertTo-Json) -UseBasicParsing
    Write-Host ("{0,-18} -> {1}" -f $p[0], $r.StatusCode) -ForegroundColor Green
  } catch {
    Write-Host ("{0,-18} -> ERRO {1}" -f $p[0], $_.Exception.Response.StatusCode.value__) -ForegroundColor Red
  }
}
Write-Host "`nRastreamento de $op :"
Invoke-RestMethod "$Base/api/Events/order/$op" | ConvertTo-Json -Depth 5
Write-Host "`nIndicadores (/metrics):"
Invoke-RestMethod "$Base/api/Events/metrics" | ConvertTo-Json -Depth 5
