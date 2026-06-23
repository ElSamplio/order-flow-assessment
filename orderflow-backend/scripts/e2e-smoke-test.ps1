# OrderFlow E2E smoke test (PowerShell)
# Usage: ./scripts/e2e-smoke-test.ps1 [-ApiUrl <url>]

param(
  [string]$ApiUrl = 'https://9s9m47swj2.execute-api.us-east-2.amazonaws.com',
  [string]$CustomerEmail = 'test@orderflow.local',
  [string]$CustomerPassword = 'OrderFlow!Test1',
  [string]$AdminEmail = 'admin@orderflow.local',
  [string]$AdminPassword = 'OrderFlow!Admin1'
)

$ErrorActionPreference = 'Stop'
$passed = 0
$failed = 0

function Assert($name, $scriptBlock) {
  try {
    & $scriptBlock
    Write-Host "[PASS] $name" -ForegroundColor Green
    $script:passed++
  } catch {
    Write-Host "[FAIL] $name - $($_.Exception.Message)" -ForegroundColor Red
    $script:failed++
  }
}

Write-Host "`nOrderFlow E2E smoke test - $ApiUrl`n"

Assert 'POST /auth/login (customer)' {
  $script:customerAuth = Invoke-RestMethod -Uri "$ApiUrl/auth/login" -Method POST `
    -Body (@{ email = $CustomerEmail; password = $CustomerPassword } | ConvertTo-Json) `
    -ContentType 'application/json'
  if (-not $script:customerAuth.apiAuthorizationToken) { throw 'Missing apiAuthorizationToken' }
}

Assert 'POST /orders' {
  $body = @{ items = @(@{ name = 'E2E-Widget'; quantity = 1; unitPrice = 1.00 }) } | ConvertTo-Json -Depth 5
  $script:createResult = Invoke-RestMethod -Uri "$ApiUrl/orders" -Method POST -Body $body `
    -ContentType 'application/json' `
    -Headers @{ Authorization = "Bearer $($script:customerAuth.apiAuthorizationToken)" }
  if ($createResult.status -ne 'PENDING') { throw "Expected PENDING, got $($createResult.status)" }
}

Write-Host 'Waiting 10s for SQS processor...'
Start-Sleep -Seconds 10

Assert 'GET /orders (customer sees completed order)' {
  $list = Invoke-RestMethod -Uri "$ApiUrl/orders" `
    -Headers @{ Authorization = "Bearer $($script:customerAuth.apiAuthorizationToken)" }
  $match = $list.orders | Where-Object { $_.id -eq $script:createResult.orderId -and $_.status -eq 'COMPLETED' }
  if (-not $match) { throw 'Order not found or not COMPLETED' }
}

Assert 'GET /admin/orders forbidden for customer' {
  try {
    Invoke-RestMethod -Uri "$ApiUrl/admin/orders" `
      -Headers @{ Authorization = "Bearer $($script:customerAuth.apiAuthorizationToken)" }
    throw 'Expected 403'
  } catch {
    if ($_.ErrorDetails.Message -notmatch '403|Admin') { throw $_ }
  }
}

Assert 'POST /auth/login (admin)' {
  $script:adminAuth = Invoke-RestMethod -Uri "$ApiUrl/auth/login" -Method POST `
    -Body (@{ email = $AdminEmail; password = $AdminPassword } | ConvertTo-Json) `
    -ContentType 'application/json'
}

Assert 'GET /admin/orders (admin)' {
  $adminList = Invoke-RestMethod -Uri "$ApiUrl/admin/orders" `
    -Headers @{ Authorization = "Bearer $($script:adminAuth.apiAuthorizationToken)" }
  if ($adminList.orders.Count -lt 1) { throw 'Admin list empty' }
}

Write-Host "`nResults: $passed passed, $failed failed`n"
if ($failed -gt 0) { exit 1 }
