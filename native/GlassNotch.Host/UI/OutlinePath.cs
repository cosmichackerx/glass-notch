using System.Drawing;

namespace GlassNotch.Host.UI;

/// <summary>Points along the island's outline, for effects that run around it.</summary>
public static class OutlinePath
{
    /// <summary>A point on the outline and the direction straight out from it (a unit vector).</summary>
    public readonly record struct Spot(PointF Feet, PointF Up);

    public static float Length(RectangleF r, float radius)
    {
        var c = Corner(r, radius);
        return 2 * (r.Width - 2 * c) + 2 * (r.Height - 2 * c) + 2 * MathF.PI * c;
    }

    /// <summary>The spot at a distance along the island's outline, clockwise from the left end of its top edge.</summary>
    public static Spot At(RectangleF r, float radius, float distance)
    {
        var c = Corner(r, radius);
        var total = Length(r, radius);
        var s = ((distance % total) + total) % total;
        float w = r.Width - 2 * c, h = r.Height - 2 * c, arc = MathF.PI * c / 2;

        if (s < w) return new Spot(new PointF(r.Left + c + s, r.Top), new PointF(0, -1));
        s -= w;
        if (s < arc) return OnCorner(r.Right - c, r.Top + c, c, -90, s);
        s -= arc;
        if (s < h) return new Spot(new PointF(r.Right, r.Top + c + s), new PointF(1, 0));
        s -= h;
        if (s < arc) return OnCorner(r.Right - c, r.Bottom - c, c, 0, s);
        s -= arc;
        if (s < w) return new Spot(new PointF(r.Right - c - s, r.Bottom), new PointF(0, 1));
        s -= w;
        if (s < arc) return OnCorner(r.Left + c, r.Bottom - c, c, 90, s);
        s -= arc;
        if (s < h) return new Spot(new PointF(r.Left, r.Bottom - c - s), new PointF(-1, 0));
        s -= h;
        return OnCorner(r.Left + c, r.Top + c, c, 180, s);
    }

    private static float Corner(RectangleF r, float radius) => Math.Clamp(radius, 0.5f, Math.Max(0.5f, Math.Min(r.Width, r.Height) / 2f));

    private static Spot OnCorner(float cx, float cy, float radius, float startDeg, float along)
    {
        var a = startDeg * MathF.PI / 180f + along / radius;
        var up = new PointF(MathF.Cos(a), MathF.Sin(a));
        return new Spot(new PointF(cx + up.X * radius, cy + up.Y * radius), up);
    }
}
