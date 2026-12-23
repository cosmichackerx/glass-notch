using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

namespace GlassNotch.Host.UI;

/// <summary>Off-screen 32bpp premultiplied canvas handed straight to UpdateLayeredWindow.</summary>
internal sealed class LayeredCanvas
{
    private IntPtr _memDc;
    private IntPtr _dib;
    private IntPtr _bits;
    private IntPtr _oldBitmap;
    private Size _size;

    public Bitmap? Bitmap { get; private set; }

    public bool Ensure(Size size)
    {
        if (Bitmap is not null && size == _size) return true;
        Free();
        if (size.Width <= 0 || size.Height <= 0) return false;

        var screenDc = GetDC(IntPtr.Zero);
        try
        {
            _memDc = CreateCompatibleDC(screenDc);
            var info = new BITMAPINFO
            {
                biSize = Marshal.SizeOf<BITMAPINFO>(),
                biWidth = size.Width,
                biHeight = -size.Height, // top-down
                biPlanes = 1,
                biBitCount = 32,
            };
            _dib = CreateDIBSection(screenDc, ref info, 0, out _bits, IntPtr.Zero, 0);
            if (_dib == IntPtr.Zero) { Free(); return false; }
            _oldBitmap = SelectObject(_memDc, _dib);
            Bitmap = new Bitmap(size.Width, size.Height, size.Width * 4, PixelFormat.Format32bppPArgb, _bits);
            _size = size;
            return true;
        }
        finally
        {
            _ = ReleaseDC(IntPtr.Zero, screenDc);
        }
    }

    /// <summary>Replace every pixel (premultiplied BGRA, exactly width x height).</summary>
    public void Write(int[] pixels)
    {
        if (_bits != IntPtr.Zero && pixels.Length == _size.Width * _size.Height) Marshal.Copy(pixels, 0, _bits, pixels.Length);
    }

    public void Present(IntPtr window, Rectangle bounds, byte opacity)
    {
        if (_memDc == IntPtr.Zero) return;
        var screenDc = GetDC(IntPtr.Zero);
        try
        {
            var dst = new POINT { X = bounds.X, Y = bounds.Y };
            var size = new SIZE { CX = bounds.Width, CY = bounds.Height };
            var src = new POINT();
            var blend = new BLENDFUNCTION { BlendOp = 0, BlendFlags = 0, SourceConstantAlpha = opacity, AlphaFormat = 1 };
            _ = UpdateLayeredWindow(window, screenDc, ref dst, ref size, _memDc, ref src, 0, ref blend, ULW_ALPHA);
        }
        finally
        {
            _ = ReleaseDC(IntPtr.Zero, screenDc);
        }
    }

    public void Free()
    {
        Bitmap?.Dispose();
        Bitmap = null;
        if (_memDc != IntPtr.Zero)
        {
            if (_oldBitmap != IntPtr.Zero) _ = SelectObject(_memDc, _oldBitmap);
            _ = DeleteDC(_memDc);
        }
        if (_dib != IntPtr.Zero) _ = DeleteObject(_dib);
        _memDc = _dib = _bits = _oldBitmap = IntPtr.Zero;
        _size = Size.Empty;
    }

    private const int ULW_ALPHA = 2;

    [StructLayout(LayoutKind.Sequential)]
    private struct POINT { public int X; public int Y; }

    [StructLayout(LayoutKind.Sequential)]
    private struct SIZE { public int CX; public int CY; }

    [StructLayout(LayoutKind.Sequential, Pack = 1)]
    private struct BLENDFUNCTION { public byte BlendOp; public byte BlendFlags; public byte SourceConstantAlpha; public byte AlphaFormat; }

    [StructLayout(LayoutKind.Sequential)]
    private struct BITMAPINFO
    {
        public int biSize;
        public int biWidth;
        public int biHeight;
        public short biPlanes;
        public short biBitCount;
        public int biCompression;
        public int biSizeImage;
        public int biXPelsPerMeter;
        public int biYPelsPerMeter;
        public int biClrUsed;
        public int biClrImportant;
        public int bmiColors;
    }

    [DllImport("user32.dll")] private static extern IntPtr GetDC(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);
    [DllImport("gdi32.dll")] private static extern IntPtr CreateCompatibleDC(IntPtr hdc);
    [DllImport("gdi32.dll")] private static extern bool DeleteDC(IntPtr hdc);
    [DllImport("gdi32.dll")] private static extern IntPtr SelectObject(IntPtr hdc, IntPtr h);
    [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr ho);
    [DllImport("gdi32.dll")] private static extern IntPtr CreateDIBSection(IntPtr hdc, ref BITMAPINFO pbmi, uint usage, out IntPtr ppvBits, IntPtr hSection, uint offset);
    [DllImport("user32.dll")] private static extern bool UpdateLayeredWindow(IntPtr hwnd, IntPtr hdcDst, ref POINT pptDst, ref SIZE psize, IntPtr hdcSrc, ref POINT pptSrc, int crKey, ref BLENDFUNCTION pblend, int dwFlags);
}
