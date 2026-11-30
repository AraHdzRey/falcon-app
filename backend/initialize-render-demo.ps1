$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
function Read-Private([string]$Prompt) {
  $value = Read-Host $Prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
try {
  $env:FALCON_RENDER_EXPECTED_HOST = Read-Host 'Host externo de Render copiado de su panel (sin credenciales)'
  $env:FALCON_RENDER_EXTERNAL_URL = Read-Private 'URL externa completa de PostgreSQL Render (entrada oculta)'
  $env:DEMO_PASSWORD = Read-Private 'Contraseña sintética TI001 de 12 a 128 caracteres'
  if ((Read-Host 'Escriba AUTORIZAR_DEMO para inicializar exclusivamente falcon_render_demo vacía') -cne 'AUTORIZAR_DEMO') { throw 'Cancelado' }
  $env:FALCON_RENDER_INIT = 'AUTORIZAR_DEMO'
  & node dist/scripts/render-init.js
  if ($LASTEXITCODE -ne 0) { throw 'Inicialización no completada' }
} finally {
  Remove-Item Env:FALCON_RENDER_EXPECTED_HOST,Env:FALCON_RENDER_EXTERNAL_URL,Env:DEMO_PASSWORD,Env:FALCON_RENDER_INIT -ErrorAction SilentlyContinue
}
