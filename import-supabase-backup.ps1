$ErrorActionPreference = 'Stop'

$backupPath = Join-Path $PSScriptRoot 'backup.sql.backup'
if (-not (Test-Path -LiteralPath $backupPath -PathType Leaf)) {
    throw "Backup file not found: $backupPath"
}

$restoreCommand = Get-Command pg_restore -CommandType Application -ErrorAction SilentlyContinue
if ($restoreCommand) {
    $restorePath = $restoreCommand.Source
} else {
    $restorePath = Join-Path $env:USERPROFILE 'scoop\apps\postgresql\current\bin\pg_restore.exe'
    if (-not (Test-Path -LiteralPath $restorePath -PathType Leaf)) {
        throw 'pg_restore was not found on PATH or in the Scoop PostgreSQL installation.'
    }
}

$confirmation = Read-Host "This will replace objects from the backup in the public schema only. Type REPLACE PUBLIC to continue"
if ($confirmation -cne 'REPLACE PUBLIC') {
    Write-Output 'Restore cancelled; no database changes were made.'
    return
}

$previousSslMode = $env:PGSSLMODE
$env:PGSSLMODE = 'require'
$restoreExitCode = 1
try {
    & $restorePath `
        --format=custom `
        --host='db.ofxmyiyepfnkohmmvsng.supabase.co' `
        --port=5432 `
        --username=postgres `
        --dbname=postgres `
        --password `
        --schema=public `
        --clean `
        --if-exists `
        --no-owner `
        --no-privileges `
        --verbose `
        $backupPath
    $restoreExitCode = $LASTEXITCODE
} finally {
    if ($null -eq $previousSslMode) {
        Remove-Item Env:PGSSLMODE -ErrorAction SilentlyContinue
    } else {
        $env:PGSSLMODE = $previousSslMode
    }
}

if ($restoreExitCode -ne 0) {
    throw "pg_restore exited with code $restoreExitCode. It continued past errors; review the output for public objects or rows that were not restored."
}

Write-Output 'pg_restore finished with exit code 0 for the public schema.'
