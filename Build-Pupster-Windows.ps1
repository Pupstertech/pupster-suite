# Run in Developer PowerShell for Visual Studio after installing prerequisites.
param([switch]$Check)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
if ($Check) { py -3 build.py --check } else { py -3 build.py }
if ($LASTEXITCODE -ne 0) { throw 'Pupster build stopped. Read the error above.' }
