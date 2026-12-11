<#
.SYNOPSIS
  读取 Electron 窗口的 DPI，并与它所在显示器的有效 DPI 对比。

.DESCRIPTION
  用来回答一个问题：窗口从主屏拖到不同缩放的副屏后，Windows 认为这个窗口的 DPI 有没有跟上。

  - GetDpiForWindow(hwnd) 是 DWM 画窗口非客户区（原生边框、圆角）时用的值；
  - GetDpiForMonitor(monitor, MDT_EFFECTIVE_DPI) 是该显示器当前的有效 DPI。

  两者一致 = 窗口的 DPI 上下文已跟随显示器，外框应由 DWM 按当前屏绘制；
  两者不一致（窗口仍是别的屏的值）= 窗口 DPI 没更新，DWM 只能按旧值画，这就是“外框像按主屏 DPI”。

.PARAMETER NamePattern
  进程名的正则，默认匹配 electron 与 craft。

.PARAMETER IncludeHidden
  连不可见窗口一起列（例如停在屏幕外的停车窗）。

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\dpi-probe.ps1

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\dpi-probe.ps1 -IncludeHidden -NamePattern '(?i)code'
#>
[CmdletBinding()]
param(
  [string]$NamePattern = '(?i)electron|craft',
  [switch]$IncludeHidden
)

Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public class DpiProbe
{
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    public delegate bool MonitorEnumProc(IntPtr hMonitor, IntPtr hdc, IntPtr clip, IntPtr data);

    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr clip, MonitorEnumProc callback, IntPtr data);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextLength(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr hWnd, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "GetMonitorInfoW")]
    public static extern bool GetMonitorInfoEx(IntPtr monitor, ref MONITORINFOEX info);
    [DllImport("user32.dll")] public static extern IntPtr GetWindowDpiAwarenessContext(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr GetThreadDpiAwarenessContext();
    [DllImport("user32.dll")] public static extern int GetAwarenessFromDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("shcore.dll")] public static extern int GetDpiForMonitor(IntPtr monitor, int dpiType, out uint dpiX, out uint dpiY);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left, Top, Right, Bottom; }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct MONITORINFOEX
    {
        public int cbSize;
        public RECT rcMonitor;
        public RECT rcWork;
        public uint dwFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string szDevice;
    }
}
'@

# 让本进程自己变成 per-monitor v2。否则 PowerShell 会被 DPI 虚拟化，GetDpiForMonitor 会把所有
# 显示器都报成系统 DPI（96），对比就没有意义。若宿主清单已经钉死了 awareness，这一步会失败，
# 下面会把实际情况打印出来，读结果时据此判断可信度。
$awarenessSet = [DpiProbe]::SetProcessDpiAwarenessContext([IntPtr](-4))
$processAwareness = [DpiProbe]::GetAwarenessFromDpiAwarenessContext(
  [DpiProbe]::GetThreadDpiAwarenessContext()
)

$awarenessNames = @{
  0 = 'unaware'
  1 = 'system (会被虚拟化)'
  2 = 'per-monitor'
}

Write-Host ''
Write-Host ('probe awareness: {0}  (SetProcessDpiAwarenessContext -> {1})' -f `
  $awarenessNames[$processAwareness], $awarenessSet) -ForegroundColor DarkGray
if ($processAwareness -ne 2) {
  Write-Host '  该进程不是 per-monitor aware：显示器 DPI 可能被报成系统值，只能看窗口 DPI。' -ForegroundColor Yellow
}
Write-Host ''

function Get-MonitorRow {
  param([IntPtr]$MonitorHandle)

  $info = New-Object 'DpiProbe+MONITORINFOEX'
  $info.cbSize = [System.Runtime.InteropServices.Marshal]::SizeOf([type][DpiProbe+MONITORINFOEX])
  [void][DpiProbe]::GetMonitorInfoEx($MonitorHandle, [ref]$info)

  [uint32]$dpiX = 0
  [uint32]$dpiY = 0
  [void][DpiProbe]::GetDpiForMonitor($MonitorHandle, 0, [ref]$dpiX, [ref]$dpiY)

  $bounds = '{0},{1} {2}x{3}' -f $info.rcMonitor.Left, $info.rcMonitor.Top, ($info.rcMonitor.Right - $info.rcMonitor.Left), ($info.rcMonitor.Bottom - $info.rcMonitor.Top)

  [pscustomobject]@{
    Handle  = [int64]$MonitorHandle
    Device  = $info.szDevice
    Primary = (($info.dwFlags -band 1) -eq 1)
    Bounds  = $bounds
    Dpi     = [int]$dpiX
    Scale   = '{0}%' -f [math]::Round($dpiX / 96 * 100)
  }
}

# 先列出每一块显示器（不管窗口在哪），这样“副屏是多少”有独立的一行可对照。
$monitorHandles = New-Object System.Collections.Generic.List[IntPtr]
$monitorCollector = [DpiProbe+MonitorEnumProc] {
  param([IntPtr]$hMonitor, [IntPtr]$hdc, [IntPtr]$clip, [IntPtr]$data)
  $monitorHandles.Add($hMonitor)
  return $true
}
[void][DpiProbe]::EnumDisplayMonitors([IntPtr]::Zero, [IntPtr]::Zero, $monitorCollector, [IntPtr]::Zero)

$monitorRows = $monitorHandles | ForEach-Object { Get-MonitorRow -MonitorHandle $_ }
$monitorByHandle = @{}
foreach ($row in $monitorRows) { $monitorByHandle[$row.Handle] = $row }

$windows = New-Object System.Collections.Generic.List[object]

$collector = [DpiProbe+EnumWindowsProc] {
  param([IntPtr]$hWnd, [IntPtr]$lParam)

  $visible = [DpiProbe]::IsWindowVisible($hWnd)
  if (-not $visible -and -not $IncludeHidden) { return $true }
  $titleLength = [DpiProbe]::GetWindowTextLength($hWnd)
  if ($titleLength -le 0) { return $true }

  [uint32]$processId = 0
  [void][DpiProbe]::GetWindowThreadProcessId($hWnd, [ref]$processId)
  $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
  if (-not $process -or $process.ProcessName -notmatch $NamePattern) { return $true }

  $title = New-Object System.Text.StringBuilder ($titleLength + 1)
  [void][DpiProbe]::GetWindowText($hWnd, $title, $title.Capacity)

  $rect = New-Object 'DpiProbe+RECT'
  [void][DpiProbe]::GetWindowRect($hWnd, [ref]$rect)

  $windowDpi = [DpiProbe]::GetDpiForWindow($hWnd)
  $windowAwareness = [DpiProbe]::GetAwarenessFromDpiAwarenessContext(
    [DpiProbe]::GetWindowDpiAwarenessContext($hWnd)
  )

  # MONITOR_DEFAULTTONEAREST：窗口大部分在哪块屏上，就取哪块。
  $monitorHandle = [DpiProbe]::MonitorFromWindow($hWnd, 2)
  $monitor = $monitorByHandle[[int64]$monitorHandle]
  if (-not $monitor) { $monitor = Get-MonitorRow -MonitorHandle $monitorHandle }

  $shortTitle = $title.ToString()
  if ($shortTitle.Length -gt 32) { $shortTitle = $shortTitle.Substring(0, 32) + '…' }

  $windowBounds = '{0},{1} {2}x{3}' -f $rect.Left, $rect.Top, ($rect.Right - $rect.Left), ($rect.Bottom - $rect.Top)

  if ($windowDpi -eq 0) { $verdict = '无法读数' }
  elseif ($windowDpi -eq $monitor.Dpi) { $verdict = '一致' }
  else { $verdict = '不一致：窗口 {0}，显示器 {1}' -f $windowDpi, $monitor.Dpi }

  $windows.Add([pscustomobject]@{
    PID         = [int]$processId
    Process     = $process.ProcessName
    Title       = $shortTitle
    Visible     = $visible
    Rect        = $windowBounds
    WindowDpi   = [int]$windowDpi
    WindowScale = '{0}%' -f [math]::Round($windowDpi / 96 * 100)
    WindowAware = $awarenessNames[$windowAwareness]
    Monitor     = $monitor.Device
    MonitorDpi  = $monitor.Dpi
    Verdict     = $verdict
  })

  return $true
}

[void][DpiProbe]::EnumWindows($collector, [IntPtr]::Zero)

Write-Host '显示器：' -ForegroundColor Cyan
$monitorRows | Format-Table Device, Primary, Bounds, Dpi, Scale -AutoSize

if ($windows.Count -eq 0) {
  Write-Host ('没有找到进程名匹配 /{0}/ 的窗口。' -f $NamePattern) -ForegroundColor Yellow
  Write-Host '把应用开着、窗口拖到副屏，再运行一次；或传 -NamePattern 指定进程名。'
  return
}

Write-Host '窗口：' -ForegroundColor Cyan
$windows | Format-Table PID, Process, Visible, WindowDpi, WindowScale, WindowAware, Monitor, MonitorDpi, Verdict, Rect, Title -AutoSize

Write-Host '读法：' -ForegroundColor Cyan
Write-Host '  WindowDpi  = GetDpiForWindow（DWM 画原生边框/圆角用的值）'
Write-Host '  MonitorDpi = GetDpiForMonitor 的有效 DPI（窗口所在显示器应有的值）'
Write-Host '  两者一致 → 窗口 DPI 已跟随显示器；不一致且窗口仍是别的屏的值 → 窗口 DPI 没更新。'
