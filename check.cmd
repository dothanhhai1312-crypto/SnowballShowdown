@echo off
setlocal
cd /d "%~dp0"
call pylon.cmd --version || exit /b 1
call pylon.cmd status || exit /b 1
call pylon.cmd config --repo get default_agent || exit /b 1
call pylon.cmd config --repo get recording.enabled || exit /b 1
powershell.exe -NoProfile -Command "$rows = & .\pylon.cmd session diff; if ($LASTEXITCODE) { exit 1 }; $ids = @($rows | ForEach-Object { if ($_ -match '^\s*codex:([^/\s]+)') { $Matches[1] } } | Sort-Object -Unique); Write-Output ('Codex sessions in this checkout: ' + $ids.Count); if ($env:CODEX_THREAD_ID) { Write-Output ('Current chat listed: ' + ($ids -contains $env:CODEX_THREAD_ID)) }; if (!$ids.Count) { Write-Output 'No linked session shown. Verify project and completed turn before commit.' }"
