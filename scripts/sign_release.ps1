<#
.SYNOPSIS
  Enterprise Windows Authenticode Signing & Verification Helper for NetSketch Arena.
.DESCRIPTION
  Signs NetSketch Arena.exe (or NSIS/MSI installers) with SHA-256 + RFC 3161 timestamping
  using either a PFX certificate file ($env:CSC_LINK / $env:CSC_KEY_PASSWORD) or a Windows
  Certificate Store thumbprint (-CertThumbprint), then verifies trust via Get-AuthenticodeSignature.
.EXAMPLE
  $env:CSC_LINK = "C:\certs\corp-codesign.pfx"
  $env:CSC_KEY_PASSWORD = "<secret>"
  .\sign_release.ps1 -TargetPath "..\release\NetSketch Arena\NetSketch Arena.exe"
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$TargetPath,

  [string]$CertThumbprint = $env:NETSKETCH_CERT_THUMBPRINT,
  [string]$PfxPath = $env:CSC_LINK,
  [string]$PfxPassword = $env:CSC_KEY_PASSWORD,
  [string]$TimestampServer = "https://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $TargetPath)) {
  Write-Error "Target binary not found: $TargetPath"
  exit 1
}

$signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue
if (-not $signtool) {
  $kitPath = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
  if ($kitPath) { $signtool = $kitPath.FullName }
}
if (-not $signtool) {
  Write-Error "signtool.exe not found. Install Windows 10/11 SDK Signing Tools."
  exit 2
}

$args = @("sign", "/fd", "SHA256", "/tr", $TimestampServer, "/td", "SHA256")
if ($CertThumbprint) {
  $args += @("/sha1", $CertThumbprint)
} elseif ($PfxPath) {
  if (-not (Test-Path $PfxPath)) { Write-Error "PFX not found: $PfxPath"; exit 3 }
  $args += @("/f", $PfxPath)
  if ($PfxPassword) { $args += @("/p", $PfxPassword) }
} else {
  Write-Error "Provide either -CertThumbprint or CSC_LINK (+ CSC_KEY_PASSWORD) environment variables."
  exit 4
}
$args += $TargetPath

Write-Host "[Sign] Signing $TargetPath with SHA-256 + RFC3161 timestamp..."
& $signtool @args
if ($LASTEXITCODE -ne 0) {
  Write-Error "signtool failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

$sig = Get-AuthenticodeSignature -FilePath $TargetPath
Write-Host "[Verify] Status: $($sig.Status) | Subject: $($sig.SignerCertificate.Subject)"
if ($sig.Status -ne "Valid") {
  Write-Error "Authenticode verification did not return Valid: $($sig.StatusMessage)"
  exit 5
}
Write-Host "[OK] Authenticode signature verified cleanly."
