using System.Net.NetworkInformation;
using System.Runtime.InteropServices;

namespace GlassNotch.Host.Services;

/// <summary>Network throughput, CPU and memory use, sampled on each telemetry tick (about once a second).</summary>
public sealed class SystemStatsService
{
    public readonly record struct Stats(long DownBps, long UpBps, int CpuPercent, int MemoryPercent);

    /// <summary>The PC has its hands full, so effects should hold back. It takes a clear drop to count as free again.</summary>
    public static bool IsBusy(int cpuPercent, bool wasBusy) => cpuPercent >= (wasBusy ? 60 : 80);

    private long _lastRx = -1;
    private long _lastTx = -1;
    private long _lastTick;
    private double _downSmoothed;
    private double _upSmoothed;
    private ulong _lastIdle;
    private ulong _lastKernel;
    private ulong _lastUser;
    private int _cpu;

    public Stats Sample()
    {
        var now = Environment.TickCount64;
        var (rx, tx) = ReadNetworkTotals();
        long down = 0, up = 0;
        if (_lastRx >= 0 && now > _lastTick)
        {
            var secs = (now - _lastTick) / 1000.0;
            var dRx = Math.Max(0, rx - _lastRx);
            var dTx = Math.Max(0, tx - _lastTx);
            _downSmoothed = _downSmoothed * 0.35 + dRx / secs * 0.65;
            _upSmoothed = _upSmoothed * 0.35 + dTx / secs * 0.65;
            down = (long)_downSmoothed;
            up = (long)_upSmoothed;
        }
        _lastRx = rx;
        _lastTx = tx;
        _lastTick = now;

        return new Stats(down, up, SampleCpu(), ReadMemoryPercent());
    }

    private static (long Rx, long Tx) ReadNetworkTotals()
    {
        long rx = 0, tx = 0;
        try
        {
            foreach (var nic in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (nic.OperationalStatus != OperationalStatus.Up) continue;
                if (nic.NetworkInterfaceType is NetworkInterfaceType.Loopback or NetworkInterfaceType.Tunnel) continue;
                var s = nic.GetIPStatistics();
                rx += s.BytesReceived;
                tx += s.BytesSent;
            }
        }
        catch
        {
            // Adapter list can change mid-enumeration
        }
        return (rx, tx);
    }

    private int SampleCpu()
    {
        if (!GetSystemTimes(out var idleFt, out var kernelFt, out var userFt)) return _cpu;
        var idle = ToUlong(idleFt);
        var kernel = ToUlong(kernelFt);
        var user = ToUlong(userFt);
        if (_lastKernel != 0)
        {
            var dIdle = idle - _lastIdle;
            var total = (kernel - _lastKernel) + (user - _lastUser); // kernel time includes idle
            if (total > 0) _cpu = (int)Math.Clamp(Math.Round(100.0 * (total - dIdle) / total), 0, 100);
        }
        _lastIdle = idle;
        _lastKernel = kernel;
        _lastUser = user;
        return _cpu;
    }

    private static int ReadMemoryPercent()
    {
        var status = new MEMORYSTATUSEX { dwLength = (uint)Marshal.SizeOf<MEMORYSTATUSEX>() };
        return GlobalMemoryStatusEx(ref status) ? (int)status.dwMemoryLoad : 0;
    }

    private static ulong ToUlong(FILETIME ft) => ((ulong)ft.dwHighDateTime << 32) | ft.dwLowDateTime;

    [StructLayout(LayoutKind.Sequential)]
    private struct FILETIME { public uint dwLowDateTime; public uint dwHighDateTime; }

    [StructLayout(LayoutKind.Sequential)]
    private struct MEMORYSTATUSEX
    {
        public uint dwLength;
        public uint dwMemoryLoad;
        public ulong ullTotalPhys;
        public ulong ullAvailPhys;
        public ulong ullTotalPageFile;
        public ulong ullAvailPageFile;
        public ulong ullTotalVirtual;
        public ulong ullAvailVirtual;
        public ulong ullAvailExtendedVirtual;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetSystemTimes(out FILETIME idle, out FILETIME kernel, out FILETIME user);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GlobalMemoryStatusEx(ref MEMORYSTATUSEX buffer);
}
