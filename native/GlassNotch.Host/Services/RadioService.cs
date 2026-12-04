using Windows.Devices.Radios;

namespace GlassNotch.Host.Services;

public sealed class RadioService : IDisposable
{
    private readonly object _sync = new();
    private readonly List<Radio> _trackedRadios = [];

    public event Action? RadiosChanged;

    public bool WifiAvailable { get; private set; }
    public bool WifiOn { get; private set; }
    public bool BluetoothAvailable { get; private set; }
    public bool BluetoothOn { get; private set; }

    public async Task InitializeAsync()
    {
        try
        {
            _ = await Radio.RequestAccessAsync();
            await RefreshAsync();
        }
        catch
        {
            // Radios API may be unavailable in restricted sandboxes
        }
    }

    public async Task RefreshAsync()
    {
        try
        {
            var radios = await Radio.GetRadiosAsync();
            bool wifiAvail = false;
            bool wifiOn = false;
            bool btAvail = false;
            bool btOn = false;

            lock (_sync)
            {
                foreach (var existing in _trackedRadios)
                {
                    existing.StateChanged -= OnRadioStateChanged;
                }
                _trackedRadios.Clear();

                foreach (var radio in radios)
                {
                    _trackedRadios.Add(radio);
                    radio.StateChanged += OnRadioStateChanged;

                    if (radio.Kind == RadioKind.WiFi)
                    {
                        wifiAvail = true;
                        if (radio.State == RadioState.On) wifiOn = true;
                    }
                    else if (radio.Kind == RadioKind.Bluetooth)
                    {
                        btAvail = true;
                        if (radio.State == RadioState.On) btOn = true;
                    }
                }
            }

            WifiAvailable = wifiAvail;
            WifiOn = wifiOn;
            BluetoothAvailable = btAvail;
            BluetoothOn = btOn;
        }
        catch
        {
            // Keep prior cached states if WinRT radio query fails
        }
    }

    public async Task<(bool Success, bool IsOn)> ToggleWifiAsync() => await ToggleKindAsync(RadioKind.WiFi);

    public async Task<(bool Success, bool IsOn)> ToggleBluetoothAsync() => await ToggleKindAsync(RadioKind.Bluetooth);

    private async Task<(bool Success, bool IsOn)> ToggleKindAsync(RadioKind kind)
    {
        try
        {
            var access = await Radio.RequestAccessAsync();
            if (access != RadioAccessStatus.Allowed)
            {
                return (false, kind == RadioKind.WiFi ? WifiOn : BluetoothOn);
            }

            var radios = await Radio.GetRadiosAsync();
            var matching = radios.Where(r => r.Kind == kind).ToList();
            if (matching.Count == 0)
            {
                return (false, false);
            }

            var currentlyOn = matching.Any(r => r.State == RadioState.On);
            var target = currentlyOn ? RadioState.Off : RadioState.On;

            var anyAllowed = false;
            foreach (var radio in matching)
            {
                var status = await radio.SetStateAsync(target);
                if (status == RadioAccessStatus.Allowed)
                {
                    anyAllowed = true;
                }
            }

            await RefreshAsync();
            var finalOn = kind == RadioKind.WiFi ? WifiOn : BluetoothOn;
            return (anyAllowed, finalOn);
        }
        catch
        {
            return (false, kind == RadioKind.WiFi ? WifiOn : BluetoothOn);
        }
    }

    private void OnRadioStateChanged(Radio sender, object args)
    {
        _ = sender;
        _ = args;
        _ = Task.Run(async () =>
        {
            await RefreshAsync();
            RadiosChanged?.Invoke();
        });
    }

    public void Dispose()
    {
        lock (_sync)
        {
            foreach (var radio in _trackedRadios)
            {
                radio.StateChanged -= OnRadioStateChanged;
            }
            _trackedRadios.Clear();
        }
    }
}
