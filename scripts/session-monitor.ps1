param([int]$DockPid)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class LumeForeground {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int Size; public RECT Monitor, Work; public uint Flags; }
  public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hwnd, StringBuilder name, int max);
  [DllImport("user32.dll", EntryPoint="GetWindowLongW")] public static extern int GetWindowLong(IntPtr hwnd, int index);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromPoint(POINT pt, uint flags);
  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFO info);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int value, int size);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out RECT value, int size);

  private static bool IsShellClass(string cls) {
    return cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" || cls == "Shell_InputSwitchTopLevelWindow" || cls == "NotifyIconOverflowWindow";
  }

  private static bool IsWindowCloaked(IntPtr hwnd) {
    int cloaked = 0;
    try { return DwmGetWindowAttribute(hwnd, 14, out cloaked, Marshal.SizeOf(typeof(int))) == 0 && cloaked != 0; }
    catch { return false; }
  }

  private static bool GetVisualRect(IntPtr hwnd, out RECT rect) {
    try {
      if (DwmGetWindowAttribute(hwnd, 9, out rect, Marshal.SizeOf(typeof(RECT))) == 0) return true;
    } catch {}
    return GetWindowRect(hwnd, out rect);
  }

  public static string Probe(int ownPid, bool hasTarget, int targetX, int targetY) {
    return ProbeInternal(ownPid, hasTarget, targetX, targetY, false, 0, 0, 0, 0);
  }

  public static string ProbeWithDodge(int ownPid, bool hasTarget, int targetX, int targetY, int dockLeft, int dockTop, int dockRight, int dockBottom) {
    return ProbeInternal(ownPid, hasTarget, targetX, targetY, dockRight > dockLeft && dockBottom > dockTop, dockLeft, dockTop, dockRight, dockBottom);
  }

  private static string ProbeInternal(int ownPid, bool hasTarget, int targetX, int targetY, bool checkDodge, int dockLeft, int dockTop, int dockRight, int dockBottom) {
    IntPtr previous = SetThreadDpiAwarenessContext(new IntPtr(-4));
    try {
      bool own = false;
      bool fullscreen = false;
      IntPtr fg = GetForegroundWindow();
      IntPtr targetMonitor = hasTarget ? MonitorFromPoint(new POINT { X = targetX, Y = targetY }, 2) : IntPtr.Zero;
      if (fg != IntPtr.Zero) {
        uint fgPid; GetWindowThreadProcessId(fg, out fgPid);
        if (fgPid == ownPid) {
          own = true;
        } else {
          var name = new StringBuilder(256); GetClassName(fg, name, name.Capacity);
          string cls = name.ToString();
          if (!IsShellClass(cls)) {
            RECT rect;
            var info = new MONITORINFO(); info.Size = Marshal.SizeOf(typeof(MONITORINFO));
            IntPtr fgMonitor = MonitorFromWindow(fg, 2);
            if (GetWindowRect(fg, out rect) && GetMonitorInfo(fgMonitor, ref info)) {
              bool noCaption = (GetWindowLong(fg, -16) & 0x00C00000) == 0;
              bool targetMatch = hasTarget
                ? (fgMonitor != IntPtr.Zero && targetMonitor == fgMonitor)
                : ((info.Flags & 1) != 0);
              bool maximized = IsZoomed(fg);
              bool covers = rect.Left <= info.Monitor.Left + 2 && rect.Top <= info.Monitor.Top + 2 && rect.Right >= info.Monitor.Right - 2 && rect.Bottom >= info.Monitor.Bottom - 2;
              fullscreen = targetMatch && noCaption && !maximized && covers;
            }
          }
        }
      } else if (!checkDodge) {
        throw new Exception("Foreground unavailable");
      }

      if (!checkDodge) {
        return "{\"own\":" + (own ? "true" : "false") + ",\"fullscreen\":" + (fullscreen ? "true" : "false") + "}";
      }

      bool occluded = false;
      var clsBuf = new StringBuilder(256);
      EnumWindows((hwnd, lParam) => {
        if (!IsWindowVisible(hwnd) || IsIconic(hwnd)) return true;
        uint pid; GetWindowThreadProcessId(hwnd, out pid);
        if (pid == ownPid || pid == 0) return true;
        int exStyle = GetWindowLong(hwnd, -20);
        if ((exStyle & 0x00000080) != 0 && (exStyle & 0x00040000) == 0) return true; // WS_EX_TOOLWINDOW without WS_EX_APPWINDOW
        if ((exStyle & 0x08000000) != 0) return true; // WS_EX_NOACTIVATE
        clsBuf.Clear(); GetClassName(hwnd, clsBuf, clsBuf.Capacity);
        string cls = clsBuf.ToString();
        if (IsShellClass(cls)) return true;
        if (IsWindowCloaked(hwnd)) return true;
        RECT wRect;
        if (!GetVisualRect(hwnd, out wRect)) return true;
        if ((wRect.Right - wRect.Left) < 40 || (wRect.Bottom - wRect.Top) < 40) return true;
        if (wRect.Left < dockRight && wRect.Right > dockLeft && wRect.Top < dockBottom && wRect.Bottom > dockTop) {
          occluded = true;
          return false;
        }
        return true;
      }, IntPtr.Zero);

      return "{\"own\":" + (own ? "true" : "false") + ",\"fullscreen\":" + (fullscreen ? "true" : "false") + ",\"occluded\":" + (occluded ? "true" : "false") + "}";
    } finally { if (previous != IntPtr.Zero) SetThreadDpiAwarenessContext(previous); }
  }
}
'@
while ($null -ne ($line = [Console]::ReadLine())) {
  if ($line -eq 'probe') {
    try { [Console]::WriteLine([LumeForeground]::Probe($DockPid, $false, 0, 0)); [Console]::Out.Flush() }
    catch { [Console]::Error.WriteLine('Foreground probe failed'); exit 1 }
  } elseif ($line -match '^probe (-?\d+) (-?\d+)$') {
    try { [Console]::WriteLine([LumeForeground]::Probe($DockPid, $true, [int]$Matches[1], [int]$Matches[2])); [Console]::Out.Flush() }
    catch { [Console]::Error.WriteLine('Foreground probe failed'); exit 1 }
  } elseif ($line -match '^probe (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+)$') {
    try { [Console]::WriteLine([LumeForeground]::ProbeWithDodge($DockPid, $true, [int]$Matches[1], [int]$Matches[2], [int]$Matches[3], [int]$Matches[4], [int]$Matches[5], [int]$Matches[6])); [Console]::Out.Flush() }
    catch { [Console]::Error.WriteLine('Foreground probe failed'); exit 1 }
  }
}
