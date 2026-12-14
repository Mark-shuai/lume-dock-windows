param([int]$DockPid)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class LumeWindowManager {
  public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);

  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr parent, EnumWindowsProc callback, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hwnd, uint cmd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll", EntryPoint="GetWindowLongW")] public static extern int GetWindowLong(IntPtr hwnd, int index);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextLengthW(IntPtr hwnd);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr hwnd, StringBuilder text, int max);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassNameW(IntPtr hwnd, StringBuilder name, int max);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hwnd, int cmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int processId);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool attach);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern bool PostMessageW(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("kernel32.dll", SetLastError=true)] public static extern IntPtr OpenProcess(uint desiredAccess, bool inheritHandle, uint processId);
  [DllImport("kernel32.dll", SetLastError=true)] public static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] public static extern bool QueryFullProcessImageNameW(IntPtr process, uint flags, StringBuilder exeName, ref uint size);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int value, int size);

  private static readonly Dictionary<string, string> AppNameCache = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

  private static bool IsCloaked(IntPtr hwnd) {
    int cloaked = 0;
    try { return DwmGetWindowAttribute(hwnd, 14, out cloaked, Marshal.SizeOf(typeof(int))) == 0 && cloaked != 0; }
    catch { return false; }
  }

  private static string QueryProcessPath(uint pid) {
    if (pid == 0) return "";
    IntPtr handle = OpenProcess(0x1000, false, pid);
    if (handle == IntPtr.Zero) return "";
    try {
      var sb = new StringBuilder(1024);
      uint len = (uint)sb.Capacity;
      if (QueryFullProcessImageNameW(handle, 0, sb, ref len) && len > 0) return sb.ToString();
      return "";
    } catch {
      return "";
    } finally {
      CloseHandle(handle);
    }
  }

  private static uint ResolveEffectivePid(IntPtr hwnd, uint pid, string exePath) {
    string file = string.IsNullOrEmpty(exePath) ? "" : Path.GetFileName(exePath);
    if (!string.Equals(file, "ApplicationFrameHost.exe", StringComparison.OrdinalIgnoreCase)) return pid;
    uint childPid = 0;
    EnumChildWindows(hwnd, (child, lParam) => {
      uint cPid; GetWindowThreadProcessId(child, out cPid);
      if (cPid != 0 && cPid != pid) {
        childPid = cPid;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return childPid != 0 ? childPid : pid;
  }

  private static string ResolveAppName(string exePath, string className) {
    if (string.IsNullOrEmpty(exePath)) return "";
    string fileName = Path.GetFileName(exePath);
    if (string.Equals(fileName, "explorer.exe", StringComparison.OrdinalIgnoreCase) &&
        (className == "CabinetWClass" || className == "ExploreWClass")) {
      return "\u6587\u4ef6\u8d44\u6e90\u7ba1\u7406\u5668";
    }
    string cached;
    if (AppNameCache.TryGetValue(exePath, out cached)) return cached;
    string label = "";
    try {
      var info = FileVersionInfo.GetVersionInfo(exePath);
      if (!string.IsNullOrWhiteSpace(info.FileDescription)) label = info.FileDescription.Trim();
      else if (!string.IsNullOrWhiteSpace(info.ProductName)) label = info.ProductName.Trim();
    } catch {}
    if (string.IsNullOrWhiteSpace(label)) label = Path.GetFileNameWithoutExtension(exePath);
    if (AppNameCache.Count > 512) AppNameCache.Clear();
    AppNameCache[exePath] = label;
    return label;
  }

  private static void AppendJsonString(StringBuilder sb, string value) {
    sb.Append('"');
    if (value != null) {
      for (int i = 0; i < value.Length; i++) {
        char ch = value[i];
        if (ch == '"') sb.Append("\\\"");
        else if (ch == '\\') sb.Append("\\\\");
        else if (ch == '\b') sb.Append("\\b");
        else if (ch == '\f') sb.Append("\\f");
        else if (ch == '\n') sb.Append("\\n");
        else if (ch == '\r') sb.Append("\\r");
        else if (ch == '\t') sb.Append("\\t");
        else if (ch < 0x20) sb.AppendFormat("\\u{0:x4}", (int)ch);
        else sb.Append(ch);
      }
    }
    sb.Append('"');
  }

  public static string ListWindows(int ownPid) {
    IntPtr fg = GetForegroundWindow();
    var sb = new StringBuilder(4096);
    sb.Append('[');
    int count = 0;
    var titleBuf = new StringBuilder(512);
    var classBuf = new StringBuilder(256);

    EnumWindows((hwnd, lParam) => {
      if (count >= 120) return false;
      if (!IsWindowVisible(hwnd)) return true;
      uint pid; GetWindowThreadProcessId(hwnd, out pid);
      if (pid == 0 || pid == ownPid) return true;
      int exStyle = GetWindowLong(hwnd, -20);
      bool isAppWindow = (exStyle & 0x00040000) != 0;
      if ((exStyle & 0x00000080) != 0 && !isAppWindow) return true; // WS_EX_TOOLWINDOW
      if ((exStyle & 0x08000000) != 0 && !isAppWindow) return true; // WS_EX_NOACTIVATE
      if (!isAppWindow && GetWindow(hwnd, 4) != IntPtr.Zero) return true; // GW_OWNER
      int titleLen = GetWindowTextLengthW(hwnd);
      if (titleLen <= 0) return true;
      if (IsCloaked(hwnd)) return true;

      classBuf.Clear(); GetClassNameW(hwnd, classBuf, classBuf.Capacity);
      string cls = classBuf.ToString();
      if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" || cls == "Windows.UI.Core.CoreWindow") return true;

      titleBuf.Clear();
      GetWindowTextW(hwnd, titleBuf, titleBuf.Capacity);
      string title = titleBuf.ToString().Trim();
      if (string.IsNullOrEmpty(title)) return true;

      string rawExe = QueryProcessPath(pid);
      uint effPid = ResolveEffectivePid(hwnd, pid, rawExe);
      string exe = effPid == pid ? rawExe : QueryProcessPath(effPid);
      if (string.IsNullOrEmpty(exe)) exe = rawExe;
      if (string.IsNullOrEmpty(exe)) return true;

      string appName = ResolveAppName(exe, cls);
      bool minimized = IsIconic(hwnd);
      bool active = hwnd == fg;

      if (count > 0) sb.Append(',');
      sb.Append("{\"hwnd\":"); AppendJsonString(sb, hwnd.ToInt64().ToString());
      sb.Append(",\"pid\":"); sb.Append(effPid);
      sb.Append(",\"title\":"); AppendJsonString(sb, title);
      sb.Append(",\"exe\":"); AppendJsonString(sb, exe);
      sb.Append(",\"appName\":"); AppendJsonString(sb, appName);
      sb.Append(",\"className\":"); AppendJsonString(sb, cls);
      sb.Append(",\"minimized\":"); sb.Append(minimized ? "true" : "false");
      sb.Append(",\"active\":"); sb.Append(active ? "true" : "false");
      sb.Append('}');
      count++;
      return true;
    }, IntPtr.Zero);

    sb.Append(']');
    return sb.ToString();
  }

  public static string ActivateWindow(long hwndValue) {
    IntPtr hwnd = new IntPtr(hwndValue);
    if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return "{\"ok\":false,\"message\":\"\u7a97\u53e3\u5df2\u5173\u95ed\"}";
    try { AllowSetForegroundWindow(-1); } catch {}
    if (IsIconic(hwnd)) ShowWindowAsync(hwnd, 9); // SW_RESTORE
    IntPtr fg = GetForegroundWindow();
    uint curThread = GetCurrentThreadId();
    uint dummy;
    uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out dummy) : 0;
    uint targetThread = GetWindowThreadProcessId(hwnd, out dummy);
    bool attachedFg = false;
    bool attachedTarget = false;
    try {
      if (fgThread != 0 && fgThread != curThread) attachedFg = AttachThreadInput(curThread, fgThread, true);
      if (targetThread != 0 && targetThread != curThread) attachedTarget = AttachThreadInput(curThread, targetThread, true);
      BringWindowToTop(hwnd);
      SetForegroundWindow(hwnd);
    } finally {
      if (attachedTarget) AttachThreadInput(curThread, targetThread, false);
      if (attachedFg) AttachThreadInput(curThread, fgThread, false);
    }
    return "{\"ok\":true,\"action\":\"activated\"}";
  }

  public static string MinimizeWindow(long hwndValue) {
    IntPtr hwnd = new IntPtr(hwndValue);
    if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return "{\"ok\":false,\"message\":\"\u7a97\u53e3\u5df2\u5173\u95ed\"}";
    ShowWindowAsync(hwnd, 6); // SW_MINIMIZE
    return "{\"ok\":true,\"action\":\"minimized\"}";
  }

  public static string CloseWindow(long hwndValue) {
    IntPtr hwnd = new IntPtr(hwndValue);
    if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return "{\"ok\":false,\"message\":\"\u7a97\u53e3\u5df2\u5173\u95ed\"}";
    PostMessageW(hwnd, 0x0010, IntPtr.Zero, IntPtr.Zero); // WM_CLOSE
    return "{\"ok\":true,\"action\":\"closed\"}";
  }
}
'@
while ($null -ne ($line = [Console]::ReadLine())) {
  $trimmed = $line.Trim()
  if (-not $trimmed) { continue }
  try {
    if ($trimmed -eq 'list') {
      [Console]::WriteLine([LumeWindowManager]::ListWindows($DockPid))
    } elseif ($trimmed -match '^activate (\d{1,20})$') {
      [Console]::WriteLine([LumeWindowManager]::ActivateWindow([Int64]$Matches[1]))
    } elseif ($trimmed -match '^minimize (\d{1,20})$') {
      [Console]::WriteLine([LumeWindowManager]::MinimizeWindow([Int64]$Matches[1]))
    } elseif ($trimmed -match '^close (\d{1,20})$') {
      [Console]::WriteLine([LumeWindowManager]::CloseWindow([Int64]$Matches[1]))
    } else {
      [Console]::WriteLine('{"ok":false,"message":"unknown command"}')
    }
    [Console]::Out.Flush()
  } catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    [Console]::WriteLine('{"ok":false,"message":"window command failed"}')
    [Console]::Out.Flush()
  }
}
