[CmdletBinding()]
param(
    [switch]$Build,
    [switch]$Temporary,
    [ValidateRange(1,65535)][int]$Port = 8092,
    [string]$JdkHome
)
$ErrorActionPreference = 'Stop'
$originalHome = $env:JAVA_HOME
$originalPath = $env:Path
function Find-SupportOpsJdk {
    $candidates = @($JdkHome)
    if (-not $JdkHome) {
        $candidates += $env:JAVA_HOME
        $javac = Get-Command -Name javac.exe -ErrorAction SilentlyContinue
        if ($javac) { $candidates += Split-Path -Parent (Split-Path -Parent $javac.Source) }
        foreach ($folder in @("$env:ProgramFiles\Java\*","$env:ProgramFiles\Eclipse Adoptium\*","$env:ProgramFiles\JetBrains\*\jbr","$HOME\.jdks\*")) {
            $candidates += Get-ChildItem -Path $folder -Directory -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
        }
    }
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath "$candidate\bin\javac.exe") -and
            (Test-Path -LiteralPath "$candidate\release") -and
            (Select-String -LiteralPath "$candidate\release" -Pattern '^JAVA_VERSION="21(\.|")' -Quiet)) {
            return $candidate
        }
    }
    throw 'Set JAVA_HOME to a JDK 21 installation or pass -JdkHome.'
}
Push-Location -LiteralPath $PSScriptRoot
try {
    $env:JAVA_HOME = Find-SupportOpsJdk
    $env:Path = "$env:JAVA_HOME\bin;$originalPath"
    Write-Host "Using JDK from $env:JAVA_HOME"
    $jar = Join-Path $PSScriptRoot 'backend\target\supportops-0.1.0.jar'
    if ($Build -or -not (Test-Path -LiteralPath $jar)) {
        Set-Location -LiteralPath (Join-Path $PSScriptRoot 'frontend')
        & npm.cmd ci --no-fund --no-audit
        if ($LASTEXITCODE -ne 0) { throw 'The front-end dependencies could not be installed.' }
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'The React build failed.' }
        Set-Location -LiteralPath (Join-Path $PSScriptRoot 'backend')
        & mvn.cmd -B -ntp package
        if ($LASTEXITCODE -ne 0) { throw 'The backend build or its tests failed.' }
    }
    Set-Location -LiteralPath (Join-Path $PSScriptRoot 'backend')
    $options = @("--server.port=$Port")
    if ($Temporary) {
        if ($env:SUPPORT_DEMO -and $env:SUPPORT_DEMO -ne 'true') {
            throw 'Only the local demo supports -Temporary.'
        }
        $options += '--spring.datasource.url=jdbc:h2:mem:tryout'
    }
    $localJar = Join-Path $PSScriptRoot "backend\target\supportops-local-$Port.jar"
    Copy-Item -LiteralPath $jar -Destination $localJar -Force
    & "$env:JAVA_HOME\bin\java.exe" -jar $localJar @options
    if ($LASTEXITCODE -ne 0) { throw "SupportOps exited with code $LASTEXITCODE." }
}
finally {
    Pop-Location
    $env:JAVA_HOME = $originalHome
    $env:Path = $originalPath
}
