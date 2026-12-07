BeforeAll {
    $preflightScript = Join-Path $PSScriptRoot '../Invoke-Preflight.ps1'
    $fixtures = Join-Path $PSScriptRoot '../fixtures'

    function Invoke-Fixture([string]$Name, [string]$Manifest = 'manifest.json') {
        $raw = & $preflightScript -FixturePath (Join-Path $fixtures "$Name.json") -ManifestPath (Join-Path $fixtures $Manifest)
        $raw | ConvertFrom-Json -AsHashtable
    }
}

Describe 'Offline preflight evidence' {
    It 'emits 12 fixture records with the required schema and safe statuses' {
        $records = Invoke-Fixture 'valid'
        $records.Count | Should -Be 12
        $required = @('schema_version','check_id','run_id','environment','logical_host_id','observed_at_utc','artifact_sha','expected','actual','status','reason_code','evidence_ref','reviewer_status')
        foreach ($record in $records) {
            @($record.Keys | Where-Object { $_ -cnotin $required }).Count | Should -Be 0
            @($required | Where-Object { -not $record.Contains($_) }).Count | Should -Be 0
            $record.environment | Should -Be 'fixture'
            $record.reviewer_status | Should -Be 'pending'
            $record.status | Should -BeIn @('PASS','FAIL','BLOCKED','NOT_RUN')
        }
        @($records | Where-Object { $_.status -eq 'PASS' }).Count | Should -Be 4
        @($records | Where-Object { $_.check_id -in @('PF-01','PF-08','PF-09','PF-10','PF-11','PF-12') -and $_.status -eq 'PASS' }).Count | Should -Be 0
    }

    It 'fails a pinned missing runtime' {
        (Invoke-Fixture 'missing-runtime' | Where-Object check_id -eq 'PF-03').status | Should -Be 'FAIL'
    }
    It 'fails the wrong architecture' {
        (Invoke-Fixture 'wrong-arch' | Where-Object check_id -eq 'PF-02').status | Should -Be 'FAIL'
    }
    It 'blocks missing manifests' {
        (Invoke-Fixture 'valid' 'absent.json' | Where-Object check_id -eq 'PF-03').status | Should -Be 'BLOCKED'
    }
    It 'blocks invalid input and never echoes it' {
        $records = Invoke-Fixture 'invalid-input'
        ($records | Where-Object check_id -eq 'PF-02').status | Should -Be 'BLOCKED'
        ($records | ConvertTo-Json -Depth 8) | Should -Not -Match 'real-host'
    }
    It 'rejects extra sensitive keys without echoing their values' {
        $records = Invoke-Fixture 'redaction'
        ($records | Where-Object check_id -eq 'PF-02').status | Should -Be 'BLOCKED'
        ($records | ConvertTo-Json -Depth 8) | Should -Not -Match 'PRIVATE_NAME'
    }
    It 'accepts a self-contained WPF bundle without Desktop Runtime' {
        (Invoke-Fixture 'self-contained' 'self-contained-manifest.json' | Where-Object check_id -eq 'PF-03').status | Should -Be 'PASS'
    }
    It 'blocks a boolean resource value in the <name>' -ForEach @(
        @{ name = 'fixture'; file = 'valid.json'; field = 'ram_gib' }
        @{ name = 'manifest'; file = 'manifest.json'; field = 'min_free_disk_gib' }
    ) {
        $inputData = Get-Content -Raw (Join-Path $fixtures $file) | ConvertFrom-Json -AsHashtable
        $inputData[$field] = $true
        $invalid = Join-Path $TestDrive $file
        $inputData | ConvertTo-Json | Set-Content $invalid
        $params = if ($name -eq 'fixture') { @{ FixturePath = $invalid } } else { @{ ManifestPath = $invalid } }
        $records = & $preflightScript @params | ConvertFrom-Json
        ($records | Where-Object check_id -eq 'PF-02').status | Should -Be 'BLOCKED'
    }
    It 'does not enter local mode without explicit scope confirmation' {
        { & $preflightScript -Mode Local } | Should -Throw '*LOCAL_SCOPE_NOT_AUTHORIZED*'
    }
}
