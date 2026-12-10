@echo off
rem ical-tool: see apps\electron\resources\cli-tools\ical-tool.ts. The packaged app runs it on its
rem own Electron binary as Node; a dev checkout keeps using Bun.
setlocal
if "%CRAFT_CLI_TOOLS%"=="" set "CRAFT_CLI_TOOLS=%~dp0..\cli-tools\dist"
if not exist "%CRAFT_CLI_TOOLS%\ical-tool.mjs" (
  echo ical-tool: not built ^(run: bun run build:cli-tools^) 1>&2
  exit /b 2
)
if not "%CRAFT_JS_RUNTIME%"=="" (
  if "%CRAFT_JS_RUNTIME_ELECTRON%"=="1" set "ELECTRON_RUN_AS_NODE=1"
  "%CRAFT_JS_RUNTIME%" "%CRAFT_CLI_TOOLS%\ical-tool.mjs" %*
  exit /b
)
if "%CRAFT_BUN%"=="" set "CRAFT_BUN=bun"
"%CRAFT_BUN%" run "%CRAFT_CLI_TOOLS%\ical-tool.mjs" %*
