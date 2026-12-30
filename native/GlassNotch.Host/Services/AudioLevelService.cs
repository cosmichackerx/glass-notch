using System.Numerics;
using System.Runtime.InteropServices;

namespace GlassNotch.Host.Services;

/// <summary>One analysed moment of what the speakers are playing. All values are 0..1.</summary>
public sealed record AudioFrame(float Level, float Bass, float Mid, float Treble, float[] Bands, bool Beat)
{
    public const int BandCount = 24;
    public static readonly AudioFrame Silent = new(0, 0, 0, 0, new float[BandCount], false);
}

/// <summary>
/// Listens to the default output device with WASAPI loopback (what you hear, never the microphone) and turns
/// it into loudness, bass/mid/treble and a 24-band spectrum for the visualizer. Samples are analysed in memory
/// and discarded; nothing is stored or sent anywhere.
/// </summary>
public sealed class AudioLevelService : IDisposable
{
    private const int FftSize = 2048;
    private const int AnalysisIntervalMs = 16;
    private const uint AUDCLNT_STREAMFLAGS_LOOPBACK = 0x00020000;
    private const uint AUDCLNT_BUFFERFLAGS_SILENT = 0x2;
    private static readonly Guid FloatSubFormat = new("00000003-0000-0010-8000-00aa00389b71");

    private readonly float[] _ring = new float[FftSize];
    private int _ringPos;
    private readonly Complex[] _spectrum = new Complex[FftSize];
    private readonly object _ringLock = new();
    private readonly float[] _window = BuildHann(FftSize);
    private readonly float[] _smoothBands = new float[AudioFrame.BandCount];
    private readonly float[] _bandPeaks = new float[AudioFrame.BandCount];
    private readonly float[] _bandAverages = new float[AudioFrame.BandCount];
    private float _smoothBass, _smoothMid, _smoothTreble, _smoothLevel, _bassAverage, _levelPeak = 0.05f;
    private long _lastBeatMs;
    private long _lastPacketMs;
    private int _sampleRate = 48000;

    private volatile AudioFrame _latest = AudioFrame.Silent;
    private Thread? _thread;
    private volatile bool _running;

    public AudioFrame Latest => _latest;

    private readonly HeavyBeatDetector _heavy = new();
    private volatile HeavyHit? _lastHit;
    /// <summary>The latest measured kick, compared with the song's typical one.</summary>
    public HeavyHit? LastHit => _lastHit;

    private long _beatCount;
    /// <summary>Beats detected since start; compare two reads to know if a beat happened in between.</summary>
    public long BeatCount => Interlocked.Read(ref _beatCount);
    public bool IsRunning => _running;

    public void Start()
    {
        if (_running) return;
        _running = true;
        _thread = new Thread(CaptureLoop) { IsBackground = true, Name = "GlassNotch audio levels" };
        _thread.SetApartmentState(ApartmentState.MTA);
        _thread.Start();
    }

    public void Stop()
    {
        _running = false;
        _thread?.Join(500);
        _thread = null;
        _latest = AudioFrame.Silent;
    }

    public void Dispose() => Stop();

    private void CaptureLoop()
    {
        while (_running)
        {
            try
            {
                RunCaptureSession();
            }
            catch
            {
                // Device switched, unplugged or busy: rest, then reattach to the new default device
            }
            _latest = AudioFrame.Silent;
            for (var i = 0; i < 20 && _running; i++) Thread.Sleep(100);
        }
    }

    private void RunCaptureSession()
    {
        var enumType = Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"))!;
        var enumerator = (IMMDeviceEnumerator)Activator.CreateInstance(enumType)!;
        IMMDevice? device = null;
        IAudioClient? client = null;
        IAudioCaptureClient? capture = null;
        var mixFormat = IntPtr.Zero;
        try
        {
            Check(enumerator.GetDefaultAudioEndpoint(0 /* eRender */, 0 /* eConsole */, out device));
            var clientIid = typeof(IAudioClient).GUID;
            Check(device.Activate(ref clientIid, 23, IntPtr.Zero, out var clientObj));
            client = (IAudioClient)clientObj;

            Check(client.GetMixFormat(out mixFormat));
            var channels = Marshal.ReadInt16(mixFormat, 2);
            _sampleRate = Marshal.ReadInt32(mixFormat, 4);
            var bits = Marshal.ReadInt16(mixFormat, 14);
            var tag = (ushort)Marshal.ReadInt16(mixFormat, 0);
            var isFloat = tag == 3 || (tag == 0xFFFE && Marshal.PtrToStructure<Guid>(mixFormat + 24) == FloatSubFormat);
            if (!(isFloat && bits == 32) && bits != 16) return; // unusual device format: no visualizer, no harm

            Check(client.Initialize(0 /* shared */, AUDCLNT_STREAMFLAGS_LOOPBACK, 2_000_000 /* 200ms */, 0, mixFormat, IntPtr.Zero));
            var captureIid = typeof(IAudioCaptureClient).GUID;
            Check(client.GetService(ref captureIid, out var captureObj));
            capture = (IAudioCaptureClient)captureObj;
            Check(client.Start());

            var nextAnalysis = Environment.TickCount64;
            while (_running)
            {
                Check(capture.GetNextPacketSize(out var packet));
                while (packet > 0)
                {
                    Check(capture.GetBuffer(out var data, out var frames, out var flags, out _, out _));
                    ReadFrames(data, (int)frames, channels, isFloat, (flags & AUDCLNT_BUFFERFLAGS_SILENT) != 0);
                    Check(capture.ReleaseBuffer(frames));
                    _lastPacketMs = Environment.TickCount64;
                    Check(capture.GetNextPacketSize(out packet));
                }

                var now = Environment.TickCount64;
                if (now >= nextAnalysis)
                {
                    // Loopback delivers no packets during silence: let everything fall back to zero
                    if (now - _lastPacketMs > 150) ClearRing();
                    Analyse(now);
                    nextAnalysis = now + AnalysisIntervalMs;
                }
                Thread.Sleep(5);
            }
            _ = client.Stop();
        }
        finally
        {
            if (mixFormat != IntPtr.Zero) Marshal.FreeCoTaskMem(mixFormat);
            if (capture is not null) _ = Marshal.ReleaseComObject(capture);
            if (client is not null) _ = Marshal.ReleaseComObject(client);
            if (device is not null) _ = Marshal.ReleaseComObject(device);
            _ = Marshal.ReleaseComObject(enumerator);
        }
    }

    private void ReadFrames(IntPtr data, int frames, int channels, bool isFloat, bool silent)
    {
        lock (_ringLock)
        {
            for (var f = 0; f < frames; f++)
            {
                float mono = 0;
                if (!silent)
                {
                    for (var c = 0; c < channels; c++)
                    {
                        mono += isFloat
                            ? BitConverter.Int32BitsToSingle(Marshal.ReadInt32(data, (f * channels + c) * 4))
                            : Marshal.ReadInt16(data, (f * channels + c) * 2) / 32768f;
                    }
                    mono /= channels;
                }
                _ring[_ringPos] = mono;
                _ringPos = (_ringPos + 1) % FftSize;
            }
        }
    }

    private void ClearRing()
    {
        lock (_ringLock) Array.Clear(_ring);
    }

    private void Analyse(long nowMs)
    {
        var buffer = _spectrum;
        float sumSquares = 0;
        lock (_ringLock)
        {
            for (var i = 0; i < FftSize; i++)
            {
                var s = _ring[(_ringPos + i) % FftSize];
                sumSquares += s * s;
                buffer[i] = new Complex(s * _window[i], 0);
            }
        }
        Fft(buffer);

        var binHz = (float)_sampleRate / FftSize;
        float Energy(float lo, float hi)
        {
            var a = Math.Max(1, (int)(lo / binHz));
            var b = Math.Min(FftSize / 2 - 1, Math.Max(a, (int)(hi / binHz)));
            double sum = 0;
            for (var i = a; i <= b; i++) sum += buffer[i].Magnitude;
            return (float)(sum / (b - a + 1));
        }

        // Each value is compressed (sqrt), then auto-gained against its own slowly decaying peak, so quiet
        // and loud tracks both fill the visualizer without clipping.
        var bands = new float[AudioFrame.BandCount];
        for (var i = 0; i < AudioFrame.BandCount; i++)
        {
            var lo = 40f * MathF.Pow(12000f / 40f, i / (float)AudioFrame.BandCount);
            var hi = 40f * MathF.Pow(12000f / 40f, (i + 1) / (float)AudioFrame.BandCount);
            var e = MathF.Sqrt(Energy(lo, hi));
            // Measured against the band's own running average, not just its peak: steady music then
            // moves around the middle instead of pinning every bar at the top
            _bandAverages[i] += (e - _bandAverages[i]) * 0.03f;
            _bandPeaks[i] = Math.Max(_bandPeaks[i] * 0.996f, Math.Max(e, Math.Max(_bandAverages[i] * 1.25f, 0.02f)));
            var floor = _bandAverages[i] * 0.55f;
            var v = Math.Clamp((e - floor) / Math.Max(1e-4f, _bandPeaks[i] - floor), 0f, 1f);
            _smoothBands[i] = Smooth(_smoothBands[i], v);
            bands[i] = _smoothBands[i];
        }

        var rms = MathF.Sqrt(sumSquares / FftSize);
        _levelPeak = Math.Max(_levelPeak * 0.998f, Math.Max(rms, 0.02f));
        _smoothLevel = Smooth(_smoothLevel, Math.Clamp(rms / _levelPeak, 0, 1));
        _smoothBass = Smooth(_smoothBass, Average(bands, 0, 5));
        _smoothMid = Smooth(_smoothMid, Average(bands, 6, 15));
        _smoothTreble = Smooth(_smoothTreble, Average(bands, 16, 23));

        // A beat: bass jumps clearly above its recent average
        var bassNow = Average(bands, 0, 5);
        _bassAverage += (bassNow - _bassAverage) * 0.05f;
        var beat = bassNow > 0.35f && bassNow > _bassAverage * 1.35f && nowMs - _lastBeatMs > 180;
        if (beat)
        {
            _lastBeatMs = nowMs;
            Interlocked.Increment(ref _beatCount);
        }

        // Judged on the raw low end: the bands above are auto-gained, which hides how hard a kick really hits
        if (_heavy.Observe(nowMs, Energy(35f, 160f), beat) is { } hit) _lastHit = hit;

        _latest = new AudioFrame(_smoothLevel, _smoothBass, _smoothMid, _smoothTreble, bands, beat);
    }

    // Fast attack, slower release: punchy but not flickery
    private static float Smooth(float current, float target) =>
        current + (target - current) * (target > current ? 0.55f : 0.14f);

    private static float Average(float[] values, int from, int to)
    {
        float sum = 0;
        for (var i = from; i <= to; i++) sum += values[i];
        return sum / (to - from + 1);
    }

    private static float[] BuildHann(int n)
    {
        var w = new float[n];
        for (var i = 0; i < n; i++) w[i] = 0.5f * (1 - MathF.Cos(2 * MathF.PI * i / (n - 1)));
        return w;
    }

    /// <summary>In-place iterative radix-2 FFT.</summary>
    private static void Fft(Complex[] a)
    {
        var n = a.Length;
        for (int i = 1, j = 0; i < n; i++)
        {
            var bit = n >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) (a[i], a[j]) = (a[j], a[i]);
        }
        for (var len = 2; len <= n; len <<= 1)
        {
            var ang = -2 * Math.PI / len;
            var wl = new Complex(Math.Cos(ang), Math.Sin(ang));
            for (var i = 0; i < n; i += len)
            {
                var w = Complex.One;
                for (var j = 0; j < len / 2; j++)
                {
                    var u = a[i + j];
                    var v = a[i + j + len / 2] * w;
                    a[i + j] = u + v;
                    a[i + j + len / 2] = u - v;
                    w *= wl;
                }
            }
        }
    }

    private static void Check(int hr)
    {
        if (hr < 0) Marshal.ThrowExceptionForHR(hr);
    }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IntPtr ppDevices);
        [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
    }

    [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioClient
    {
        [PreserveSig] int Initialize(int shareMode, uint streamFlags, long hnsBufferDuration, long hnsPeriodicity, IntPtr pFormat, IntPtr audioSessionGuid);
        [PreserveSig] int GetBufferSize(out uint pNumBufferFrames);
        [PreserveSig] int GetStreamLatency(out long phnsLatency);
        [PreserveSig] int GetCurrentPadding(out uint pNumPaddingFrames);
        [PreserveSig] int IsFormatSupported(int shareMode, IntPtr pFormat, out IntPtr ppClosestMatch);
        [PreserveSig] int GetMixFormat(out IntPtr ppDeviceFormat);
        [PreserveSig] int GetDevicePeriod(out long phnsDefaultDevicePeriod, out long phnsMinimumDevicePeriod);
        [PreserveSig] int Start();
        [PreserveSig] int Stop();
        [PreserveSig] int Reset();
        [PreserveSig] int SetEventHandle(IntPtr eventHandle);
        [PreserveSig] int GetService(ref Guid riid, [MarshalAs(UnmanagedType.IUnknown)] out object ppv);
    }

    [ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioCaptureClient
    {
        [PreserveSig] int GetBuffer(out IntPtr ppData, out uint pNumFramesToRead, out uint pdwFlags, out ulong pu64DevicePosition, out ulong pu64QPCPosition);
        [PreserveSig] int ReleaseBuffer(uint numFramesRead);
        [PreserveSig] int GetNextPacketSize(out uint pNumFramesInNextPacket);
    }
}
