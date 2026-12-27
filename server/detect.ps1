$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$processes = @(Get-Process -Name 'AfterFX')
$candidates = @()
foreach ($process in $processes) { if ($process.Path) { $candidates += $process.Path } }
$current = Get-Item -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\AfterFX.exe'
if ($current) { $candidates += $current.GetValue('') }
foreach ($v in (Get-ChildItem -LiteralPath 'HKLM:\SOFTWARE\Adobe\After Effects' | Sort-Object PSChildName -Descending)) {
    $base = $v.GetValue('InstallPath')
    if ($base) { $candidates += (Join-Path $base 'AfterFX.exe') }
}
foreach ($base in @('E:\AE', 'D:\AE', (Join-Path $env:ProgramFiles 'Adobe'))) {
    foreach ($v in (Get-ChildItem -LiteralPath $base -Directory -Filter 'Adobe After Effects *' | Sort-Object Name -Descending)) {
        $candidates += (Join-Path $v.FullName 'Support Files\AfterFX.exe')
    }
}
$result = [ordered]@{ running = $processes.Count -gt 0; exe = $null; version = $null; aerender = $false }
foreach ($p in $candidates) {
    if ($p -and (Test-Path -LiteralPath $p -PathType Leaf)) {
        $item = Get-Item -LiteralPath $p
        if ($item.Name -ne 'AfterFX.exe') { continue }
        $result.exe = $item.FullName
        $result.version = $item.VersionInfo.ProductVersion
        $result.aerender = Test-Path -LiteralPath (Join-Path $item.DirectoryName 'aerender.exe') -PathType Leaf
        break
    }
}
[Console]::Out.Write(($result | ConvertTo-Json -Compress))
