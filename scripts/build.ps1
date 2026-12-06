$root = Split-Path -Parent $PSScriptRoot
$parts = Get-ChildItem (Join-Path $root "src\parts") -Filter "*.js" | Sort-Object Name
$text = ($parts | ForEach-Object { (Get-Content $_.FullName -Raw).TrimEnd() }) -join "`n`n"
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force -Path $dist | Out-Null
$out = Join-Path $dist "ai-mod-maker-plus.js"
[System.IO.File]::WriteAllText($out, $text + "`n", (New-Object System.Text.UTF8Encoding $false))
Write-Host "Built $out ($($parts.Count) parts)"
