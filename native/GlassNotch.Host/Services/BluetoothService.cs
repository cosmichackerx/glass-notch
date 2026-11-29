using Windows.Devices.Bluetooth;
using Windows.Devices.Enumeration;

namespace GlassNotch.Host.Services;

public sealed class BluetoothService : IDisposable
{
    public event Action<string, bool>? DeviceConnectionChanged;

    private DeviceWatcher? _watcher;
    private readonly Dictionary<string, string> _connectedDevices = new(StringComparer.OrdinalIgnoreCase);
    private bool _enumerationCompleted;

    public void Start()
    {
        try
        {
            var selector = BluetoothDevice.GetDeviceSelectorFromConnectionStatus(BluetoothConnectionStatus.Connected);
            _watcher = DeviceInformation.CreateWatcher(selector);
            _watcher.Added += OnAdded;
            _watcher.Removed += OnRemoved;
            _watcher.EnumerationCompleted += OnEnumerationCompleted;
            _watcher.Start();
        }
        catch
        {
            // Gracefully ignore when Bluetooth radio is absent
        }
    }

    private void OnEnumerationCompleted(DeviceWatcher sender, object args)
    {
        _enumerationCompleted = true;
    }

    private void OnAdded(DeviceWatcher sender, DeviceInformation info)
    {
        if (string.IsNullOrWhiteSpace(info.Name)) return;
        _connectedDevices[info.Id] = info.Name;
        if (_enumerationCompleted)
        {
            DeviceConnectionChanged?.Invoke(info.Name, true);
        }
    }

    private void OnRemoved(DeviceWatcher sender, DeviceInformationUpdate info)
    {
        if (_connectedDevices.Remove(info.Id, out var name) && _enumerationCompleted)
        {
            DeviceConnectionChanged?.Invoke(name, false);
        }
    }

    public void Dispose()
    {
        try
        {
            if (_watcher is not null)
            {
                _watcher.Added -= OnAdded;
                _watcher.Removed -= OnRemoved;
                _watcher.EnumerationCompleted -= OnEnumerationCompleted;
                if (_watcher.Status is DeviceWatcherStatus.Started or DeviceWatcherStatus.EnumerationCompleted)
                {
                    _watcher.Stop();
                }
            }
        }
        catch
        {
            // Ignore shutdown issues
        }
        _watcher = null;
    }
}
