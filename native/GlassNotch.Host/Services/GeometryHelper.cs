using System.Drawing;
using GlassNotch.Host.Models;

namespace GlassNotch.Host.Services;

public static class GeometryHelper
{
    public static Rectangle ComputeNotchBounds(
        Rectangle monitorBounds,
        double dpiScale,
        int logicalWidth,
        int logicalHeight,
        int logicalTopOffset)
    {
        var scale = Math.Clamp(dpiScale, 1.0, 3.0);
        var physicalWidth = Math.Max(48, (int)Math.Ceiling(logicalWidth * scale));
        var physicalHeight = Math.Max(20, (int)Math.Ceiling(logicalHeight * scale));
        var physicalOffset = (int)Math.Round(logicalTopOffset * scale);

        var x = monitorBounds.Left + (monitorBounds.Width - physicalWidth) / 2;
        var y = monitorBounds.Top + physicalOffset;

        return new Rectangle(x, y, physicalWidth, physicalHeight);
    }

    public static int ScaleRadius(double dpiScale, int logicalRadius)
    {
        var scale = Math.Clamp(dpiScale, 1.0, 3.0);
        return Math.Max(4, (int)Math.Round(logicalRadius * scale));
    }

    public static MonitorDescriptor SelectMonitor(
        IReadOnlyList<MonitorDescriptor> monitors,
        int requestedIndex)
    {
        if (monitors.Count == 0)
        {
            return new MonitorDescriptor
            {
                Index = 0,
                Name = "Primary Display",
                Width = 1920,
                Height = 1080,
                DpiScale = 1.0,
                IsPrimary = true,
            };
        }

        if (requestedIndex >= 0 && requestedIndex < monitors.Count)
        {
            return monitors[requestedIndex];
        }

        return monitors.FirstOrDefault(m => m.IsPrimary) ?? monitors[0];
    }
}
