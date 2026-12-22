[CmdletBinding()]
param([ValidatePattern('^gemini-[a-z0-9.-]+$')][string]$Model='gemini-3.5-flash-lite')
$ErrorActionPreference='Stop'
$credential=Read-Host 'Gemini key for this two-proposal test only' -AsSecureString
if ($credential.Length -eq 0) { throw 'A key is required for live mode.' }
try {
    $info=[Diagnostics.ProcessStartInfo]::new()
    $info.FileName=(Get-Command -Name node.exe -CommandType Application).Source
    $info.WorkingDirectory=$PSScriptRoot
    $info.Arguments='run.mjs --gemini'
    $info.UseShellExecute=$false
    $info.CreateNoWindow=$true
    $info.EnvironmentVariables['GEMINI_API_KEY']=[Net.NetworkCredential]::new('test',$credential).Password
    $info.EnvironmentVariables['GEMINI_MODEL']=$Model
    $proc=[Diagnostics.Process]::Start($info)
    $info.EnvironmentVariables.Remove('GEMINI_API_KEY')
    $proc.WaitForExit()
    if ($proc.ExitCode -ne 0) { throw 'See testing/reports/gemini.json for failed checks.' }
} finally { $credential.Dispose() }
