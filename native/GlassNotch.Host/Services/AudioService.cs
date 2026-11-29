using System.Runtime.InteropServices;

namespace GlassNotch.Host.Services;

public sealed class AudioService : IDisposable
{
    public event Action<int, bool>? VolumeChanged;

    private IMMDeviceEnumerator? _enumerator;
    private IMMDevice? _device;
    private IAudioEndpointVolume? _endpointVolume;
    private VolumeCallback? _callback;

    public AudioService()
    {
        try
        {
            var type = Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"));
            if (type is null) return;
            _enumerator = Activator.CreateInstance(type) as IMMDeviceEnumerator;
            if (_enumerator is null) return;

            var hr = _enumerator.GetDefaultAudioEndpoint(0 /* eRender */, 1 /* eMultimedia */, out _device);
            if (hr != 0 || _device is null) return;

            var iid = typeof(IAudioEndpointVolume).GUID;
            hr = _device.Activate(ref iid, 23 /* CLSCTX_ALL */, IntPtr.Zero, out var obj);
            if (hr != 0 || obj is not IAudioEndpointVolume volume) return;

            _endpointVolume = volume;
            _callback = new VolumeCallback((percent, muted) => VolumeChanged?.Invoke(percent, muted));
            _ = _endpointVolume.RegisterControlChangeNotify(_callback);
        }
        catch
        {
            // Gracefully degrade on systems without active audio endpoints
        }
    }

    public (int Percent, bool Muted) GetVolume()
    {
        if (_endpointVolume is null) return (50, false);
        try
        {
            _ = _endpointVolume.GetMasterVolumeLevelScalar(out var level);
            _ = _endpointVolume.GetMute(out var muted);
            return ((int)Math.Round(Math.Clamp(level, 0f, 1f) * 100f), muted);
        }
        catch
        {
            return (50, false);
        }
    }

    public void SetVolume(int percent)
    {
        if (_endpointVolume is null) return;
        try
        {
            var scalar = Math.Clamp(percent, 0, 100) / 100f;
            var ctx = Guid.Empty;
            _ = _endpointVolume.SetMasterVolumeLevelScalar(scalar, ref ctx);
            if (percent > 0)
            {
                _ = _endpointVolume.SetMute(false, ref ctx);
            }
        }
        catch
        {
            // Ignore audio endpoint rejection
        }
    }

    public void ToggleMute()
    {
        if (_endpointVolume is null) return;
        try
        {
            _ = _endpointVolume.GetMute(out var muted);
            var ctx = Guid.Empty;
            _ = _endpointVolume.SetMute(!muted, ref ctx);
        }
        catch
        {
            // Ignore audio endpoint rejection
        }
    }

    public void Dispose()
    {
        try
        {
            if (_endpointVolume is not null && _callback is not null)
            {
                _ = _endpointVolume.UnregisterControlChangeNotify(_callback);
            }
        }
        catch
        {
            // Ignore teardown errors
        }

        if (_endpointVolume is not null) _ = Marshal.ReleaseComObject(_endpointVolume);
        if (_device is not null) _ = Marshal.ReleaseComObject(_device);
        if (_enumerator is not null) _ = Marshal.ReleaseComObject(_enumerator);
        _endpointVolume = null;
        _device = null;
        _enumerator = null;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct AUDIO_VOLUME_NOTIFICATION_DATA
    {
        public Guid guidEventContext;
        [MarshalAs(UnmanagedType.Bool)]
        public bool bMuted;
        public float fMasterVolume;
        public uint nChannels;
        public float afChannelVolumes;
    }

    [ComImport]
    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDeviceEnumerator
    {
        [PreserveSig]
        int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IntPtr ppDevices);
        [PreserveSig]
        int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
    }

    [ComImport]
    [Guid("D666063F-1587-4E43-81F1-B948E807363F")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDevice
    {
        [PreserveSig]
        int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
    }

    [ComImport]
    [Guid("657804FA-D6AD-4496-8A60-352752AF4F89")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioEndpointVolumeCallback
    {
        [PreserveSig]
        int OnNotify(IntPtr pNotifyData);
    }

    [ComImport]
    [Guid("5CDF2C82-841E-4546-9722-0CF74078229A")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioEndpointVolume
    {
        [PreserveSig] int RegisterControlChangeNotify(IAudioEndpointVolumeCallback pNotify);
        [PreserveSig] int UnregisterControlChangeNotify(IAudioEndpointVolumeCallback pNotify);
        [PreserveSig] int GetChannelCount(out uint pnChannelCount);
        [PreserveSig] int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);
        [PreserveSig] int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
        [PreserveSig] int GetMasterVolumeLevel(out float pfLevelDB);
        [PreserveSig] int GetMasterVolumeLevelScalar(out float pfLevel);
        [PreserveSig] int SetChannelVolumeLevel(uint nChannel, float fLevelDB, ref Guid pguidEventContext);
        [PreserveSig] int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, ref Guid pguidEventContext);
        [PreserveSig] int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
        [PreserveSig] int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
    }

    [ComVisible(true)]
    private sealed class VolumeCallback(Action<int, bool> onChanged) : IAudioEndpointVolumeCallback
    {
        public int OnNotify(IntPtr pNotifyData)
        {
            if (pNotifyData == IntPtr.Zero) return 0;
            var data = Marshal.PtrToStructure<AUDIO_VOLUME_NOTIFICATION_DATA>(pNotifyData);
            var percent = (int)Math.Round(Math.Clamp(data.fMasterVolume, 0f, 1f) * 100f);
            onChanged(percent, data.bMuted);
            return 0;
        }
    }
}
