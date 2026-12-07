[CmdletBinding()]
param(
    [ValidateSet('Fixture', 'Local')][string]$Mode = 'Fixture',
    [string]$FixturePath = (Join-Path $PSScriptRoot 'fixtures/valid.json'),
    [string]$ManifestPath = (Join-Path $PSScriptRoot 'fixtures/manifest.json'),
    [string]$LogicalHostId = 'LAB-WIN-01',
    [ValidateSet('WIN-01')][string]$AuthorizedEnvironment,
    [switch]$ConfirmAuthorizedScope
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$checks = 1..12 | ForEach-Object { 'PF-{0:D2}' -f $_ }
$hostIds = @('LAB-WIN-01', 'LAB-WIN-02', 'LAB-WIN-03', 'LAB-SRV-01')
$anchor = '2026-12-03T00:00:00Z'

function Read-JsonObject([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $null }
    try { return Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json -AsHashtable }
    catch { return $null }
}

function Test-Keys($Object, [string[]]$Allowed, [string[]]$Required) {
    if ($null -eq $Object -or $Object -isnot [System.Collections.IDictionary]) { return $false }
    foreach ($key in $Object.Keys) { if ($key -cnotin $Allowed) { return $false } }
    foreach ($key in $Required) { if (-not $Object.Contains($key)) { return $false } }
    return $true
}

function Test-NonnegativeNumber($Value) {
    if ($Value -is [int] -or $Value -is [long] -or $Value -is [decimal] -or $Value -is [bigint]) {
        return $Value -ge 0
    }
    return $Value -is [double] -and [double]::IsFinite($Value) -and $Value -ge 0
}

function Test-Version([string]$Value) { return $Value -match '^\d+\.\d+\.\d+$' }
function New-Record([string]$Id, [string]$Status, [string]$Reason, $Expected, $Actual) {
    return [ordered]@{
        schema_version = 1; check_id = $Id; run_id = $runId
        environment = $environment; logical_host_id = $LogicalHostId
        observed_at_utc = $observedAt; artifact_sha = $null
        expected = $Expected; actual = $Actual; status = $Status
        reason_code = $Reason; evidence_ref = $evidenceRef
        reviewer_status = 'pending'
    }
}

if ($LogicalHostId -cnotin $hostIds) { throw 'INVALID_LOGICAL_HOST_ID' }
$environment = 'fixture'; $runId = 'fixture-20261203-000000'; $observedAt = $anchor; $evidenceRef = 'fixtures/synthetic'
$manifest = Read-JsonObject $ManifestPath
if ($Mode -eq 'Local') {
    if (-not $ConfirmAuthorizedScope -or $AuthorizedEnvironment -cne 'WIN-01' -or
        $LogicalHostId -cne 'LAB-WIN-01' -or -not $IsWindows) { throw 'LOCAL_SCOPE_NOT_AUTHORIZED' }
    if ($null -eq $manifest -or [IO.Path]::GetFullPath($ManifestPath) -ceq [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'fixtures/manifest.json'))) {
        throw 'REVIEWED_MANIFEST_REQUIRED'
    }
    $environment = 'local'; $observedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    $runId = 'local-' + (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss')
    $evidenceRef = $null
    try {
        $os = Get-CimInstance Win32_OperatingSystem
        $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$($os.SystemDrive)'"
        $caption = if ($os.Caption -match 'Windows 11 Enterprise') { 'Windows 11 Enterprise' } elseif ($os.Caption -match 'Windows 11 Pro') { 'Windows 11 Pro' } else { 'unsupported' }
        $arch = if ($os.OSArchitecture -match 'ARM64') { 'arm64' } elseif ($os.OSArchitecture -match '64') { 'x64' } else { 'unsupported' }
        $sdks = @(); $runtimes = @(); $py = $null
        if (Get-Command dotnet -ErrorAction SilentlyContinue) {
            $sdks = @(& dotnet --list-sdks 2>$null | ForEach-Object { if ($_ -match '^(\d+\.\d+\.\d+)\s') { $Matches[1] } })
            $runtimes = @(& dotnet --list-runtimes 2>$null | ForEach-Object { if ($_ -match '^Microsoft\.WindowsDesktop\.App\s+(\d+\.\d+\.\d+)\s') { $Matches[1] } })
        }
        if (Get-Command python -ErrorAction SilentlyContinue) {
            $v = (& python --version 2>$null) -join ''
            if ($v -match '^Python\s+(\d+\.\d+\.\d+)$') { $py = $Matches[1] }
        }
        $fixture = @{ schema_version = 1; logical_host_id = $LogicalHostId; os_edition = $caption
            os_build = [int]$os.BuildNumber; architecture = $arch
            ram_gib = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)
            free_disk_gib = [math]::Round($disk.FreeSpace / 1GB, 2)
            dotnet_sdks = $sdks; desktop_runtimes = $runtimes; python_version = $py; artifact_sha = $null }
    } catch {
        # Never expose raw OS, command, path, or exception details.
        $fixture = $null
    }
} else {
    $fixture = Read-JsonObject $FixturePath
}
$fixtureKeys = @('schema_version', 'logical_host_id', 'os_edition', 'os_build', 'architecture', 'ram_gib', 'free_disk_gib', 'dotnet_sdks', 'desktop_runtimes', 'python_version', 'artifact_sha')
$manifestKeys = @('schema_version', 'wpf_mode', 'rid', 'os_edition', 'min_os_build', 'architecture', 'min_ram_gib', 'min_free_disk_gib', 'dotnet_sdk', 'desktop_runtime', 'python_version', 'artifact_sha')
$validFixture = Test-Keys $fixture $fixtureKeys @('schema_version', 'logical_host_id', 'os_edition', 'os_build', 'architecture', 'ram_gib', 'free_disk_gib', 'dotnet_sdks', 'desktop_runtimes', 'python_version', 'artifact_sha')
$validManifest = Test-Keys $manifest $manifestKeys @('schema_version', 'wpf_mode', 'rid', 'os_edition', 'min_os_build', 'architecture', 'min_ram_gib', 'min_free_disk_gib', 'dotnet_sdk', 'desktop_runtime', 'python_version', 'artifact_sha')
if ($validFixture) {
    $validFixture = (Test-NonnegativeNumber $fixture.schema_version) -and $fixture.schema_version -eq 1 -and $fixture.logical_host_id -ceq $LogicalHostId -and
        $fixture.os_edition -cin @('Windows 11 Pro', 'Windows 11 Enterprise') -and
        $fixture.architecture -cin @('x64', 'arm64') -and
        (Test-NonnegativeNumber $fixture.os_build) -and $fixture.os_build % 1 -eq 0 -and
        (Test-NonnegativeNumber $fixture.ram_gib) -and
        (Test-NonnegativeNumber $fixture.free_disk_gib) -and
        $fixture.dotnet_sdks -is [array] -and $fixture.desktop_runtimes -is [array] -and
        @($fixture.dotnet_sdks | Where-Object { -not (Test-Version $_) }).Count -eq 0 -and
        @($fixture.desktop_runtimes | Where-Object { -not (Test-Version $_) }).Count -eq 0 -and
        ($null -eq $fixture.python_version -or (Test-Version $fixture.python_version)) -and
        ($null -eq $fixture.artifact_sha -or $fixture.artifact_sha -match '^[a-f0-9]{64}$')
}
if ($validManifest) {
    $validManifest = (Test-NonnegativeNumber $manifest.schema_version) -and $manifest.schema_version -eq 1 -and $manifest.wpf_mode -cin @('framework-dependent', 'self-contained') -and
        $manifest.rid -cin @('win-x64', 'win-arm64') -and $manifest.os_edition -cin @('Windows 11 Pro', 'Windows 11 Enterprise') -and
        $manifest.architecture -cin @('x64', 'arm64') -and (Test-NonnegativeNumber $manifest.min_os_build) -and $manifest.min_os_build % 1 -eq 0 -and
        (Test-NonnegativeNumber $manifest.min_ram_gib) -and
        (Test-NonnegativeNumber $manifest.min_free_disk_gib) -and
        (Test-Version $manifest.dotnet_sdk) -and (Test-Version $manifest.desktop_runtime) -and
        (Test-Version $manifest.python_version) -and $manifest.artifact_sha -match '^[a-f0-9]{64}$' -and
        (($manifest.rid -ceq 'win-x64' -and $manifest.architecture -ceq 'x64') -or
         ($manifest.rid -ceq 'win-arm64' -and $manifest.architecture -ceq 'arm64'))
}

$records = foreach ($id in $checks) {
    $status = 'NOT_RUN'; $reason = 'MANUAL_CHECK'; $expected = @{}; $actual = @{}
    if ($id -cin @('PF-01', 'PF-08', 'PF-09', 'PF-10', 'PF-11', 'PF-12')) {
        $reason = 'REQUIRES_INDEPENDENT_EVIDENCE'
    } elseif (-not $validFixture) {
        $status = 'BLOCKED'; $reason = if ($Mode -eq 'Local') { 'LOCAL_COLLECTION_UNAVAILABLE' } else { 'INVALID_FIXTURE' }
    } elseif (-not $validManifest) {
        $status = 'BLOCKED'; $reason = 'MISSING_OR_INVALID_MANIFEST'
    } else {
        switch ($id) {
            'PF-02' {
                $expected = @{ os_edition = $manifest.os_edition; min_os_build = $manifest.min_os_build; architecture = $manifest.architecture; min_ram_gib = $manifest.min_ram_gib; min_free_disk_gib = $manifest.min_free_disk_gib }
                $actual = @{ os_edition = $fixture.os_edition; os_build = $fixture.os_build; architecture = $fixture.architecture; ram_gib = $fixture.ram_gib; free_disk_gib = $fixture.free_disk_gib }
                $status = if ($fixture.os_edition -ceq $manifest.os_edition -and $fixture.os_build -ge $manifest.min_os_build -and $fixture.architecture -ceq $manifest.architecture -and $fixture.ram_gib -ge $manifest.min_ram_gib -and $fixture.free_disk_gib -ge $manifest.min_free_disk_gib) { 'PASS' } else { 'FAIL' }
                $reason = if ($status -eq 'FAIL') { 'HOST_REQUIREMENT_MISMATCH' } else { $null }
            }
            'PF-03' {
                $expected = @{ wpf_mode = $manifest.wpf_mode; rid = $manifest.rid; dotnet_sdk = $manifest.dotnet_sdk; desktop_runtime = $manifest.desktop_runtime }
                $actual = @{ architecture = $fixture.architecture; dotnet_sdks = $fixture.dotnet_sdks; desktop_runtimes = $fixture.desktop_runtimes }
                $ok = $fixture.architecture -ceq $manifest.architecture -and $manifest.dotnet_sdk -cin $fixture.dotnet_sdks
                if ($manifest.wpf_mode -eq 'framework-dependent') { $ok = $ok -and $manifest.desktop_runtime -cin $fixture.desktop_runtimes }
                $status = if ($ok) { 'PASS' } else { 'FAIL' }
                $reason = if ($status -eq 'FAIL') { 'RUNTIME_OR_ARCH_MISMATCH' } else { $null }
            }
            'PF-04' {
                $expected = @{ python_version = $manifest.python_version }
                $actual = @{ python_version = $fixture.python_version }
                $status = if ($fixture.python_version -ceq $manifest.python_version) { 'PASS' } else { 'FAIL' }
                $reason = if ($status -eq 'FAIL') { 'PYTHON_VERSION_MISMATCH' } else { $null }
            }
            'PF-05' { $status = 'BLOCKED'; $reason = 'PLATFORM_MANIFEST_REQUIRED' }
            'PF-06' { $status = 'NOT_RUN'; $reason = 'NETWORK_SCOPE_NOT_AUTHORIZED' }
            'PF-07' {
                $expected = @{ artifact_sha = $manifest.artifact_sha }
                $actual = @{ artifact_sha = $fixture.artifact_sha }
                $status = if ($Mode -eq 'Local') { 'NOT_RUN' } elseif ($fixture.artifact_sha -ceq $manifest.artifact_sha) { 'PASS' } else { 'FAIL' }
                $reason = if ($Mode -eq 'Local') { 'ARTIFACT_NOT_MEASURED' } elseif ($status -eq 'FAIL') { 'ARTIFACT_SHA_MISMATCH' } else { $null }
            }
        }
    }
    New-Record $id $status $reason $expected $actual
}

# Local records are preliminary and require custodian/QA review; fixture PASS is synthetic only.
$records | ConvertTo-Json -Depth 8
