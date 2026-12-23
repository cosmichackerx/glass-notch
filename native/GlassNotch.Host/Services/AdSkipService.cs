using System.Diagnostics;
using System.Windows.Automation;

namespace GlassNotch.Host.Services;

/// <summary>
/// Finds a site's own "Skip ad" button in a browser that is playing media, through Windows UI Automation (the
/// accessibility tree), and presses it on request. It never blocks or hides ads: it only offers the button the
/// site already shows, exactly as if the user clicked it.
/// </summary>
public sealed class AdSkipService : IDisposable
{
    private static readonly string[] BrowserProcesses = ["msedge", "chrome", "brave", "firefox", "opera", "vivaldi"];
    private static readonly string[] SkipLabels = ["Skip", "Skip ad", "Skip ads", "Skip Ad", "Skip Ads"];
    private const int ScanIntervalMs = 1000;

    private readonly Condition _skipButton;
    private readonly Thread _thread;
    private readonly ManualResetEventSlim _wake = new(false);
    private volatile bool _watching;
    private volatile bool _disposed;
    private AutomationElement? _found;

    public event Action<bool>? AvailabilityChanged;
    public bool Available { get; private set; }

    public AdSkipService()
    {
        var names = SkipLabels
            .Select(n => (Condition)new PropertyCondition(AutomationElement.NameProperty, n, PropertyConditionFlags.IgnoreCase))
            .ToArray();
        _skipButton = new AndCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Button),
            new OrCondition(names));
        _thread = new Thread(Run) { IsBackground = true, Name = "GlassNotch.AdSkip" };
        _thread.SetApartmentState(ApartmentState.MTA);
        _thread.Start();
    }

    /// <summary>True when the playing media comes from a web browser, where skippable ads appear.</summary>
    public static bool IsBrowserSource(string sourceApp)
    {
        var s = sourceApp.ToLowerInvariant();
        return s.Contains("edge") || s.Contains("chrome") || s.Contains("brave") || s.Contains("firefox")
            || s.Contains("opera") || s.Contains("vivaldi");
    }

    /// <summary>Only scan while a browser has media; otherwise the service sleeps and costs nothing.</summary>
    public void SetWatching(bool watching)
    {
        _watching = watching;
        if (watching) _wake.Set();
    }

    /// <summary>Press the site's skip button, if it is still there.</summary>
    public void Skip()
    {
        var element = _found;
        if (element is null) return;
        _ = Task.Run(() =>
        {
            try
            {
                if (element.TryGetCurrentPattern(InvokePattern.Pattern, out var pattern))
                {
                    ((InvokePattern)pattern).Invoke();
                }
            }
            catch (Exception ex) when (ex is ElementNotAvailableException or InvalidOperationException or System.Runtime.InteropServices.COMException)
            {
                // The ad ended on its own between the scan and the press
            }
            _wake.Set();
        });
    }

    private void Run()
    {
        while (!_disposed)
        {
            if (!_watching)
            {
                SetAvailable(null);
                _wake.Wait();
                _wake.Reset();
                continue;
            }

            SetAvailable(Scan());
            _wake.Wait(ScanIntervalMs);
            _wake.Reset();
        }
    }

    private AutomationElement? Scan()
    {
        try
        {
            // Still showing the one found last time? Cheaper than searching the whole page again.
            if (_found is { } last && !last.Current.IsOffscreen && last.Current.IsEnabled) return last;
        }
        catch (Exception ex) when (ex is ElementNotAvailableException or System.Runtime.InteropServices.COMException)
        {
        }

        foreach (var pid in BrowserProcessIds())
        {
            try
            {
                var windows = AutomationElement.RootElement.FindAll(
                    TreeScope.Children, new PropertyCondition(AutomationElement.ProcessIdProperty, pid));
                foreach (AutomationElement window in windows)
                {
                    var button = window.FindFirst(TreeScope.Descendants, _skipButton);
                    if (button is not null && !button.Current.IsOffscreen && button.Current.IsEnabled) return button;
                }
            }
            catch (Exception ex) when (ex is ElementNotAvailableException or InvalidOperationException or System.Runtime.InteropServices.COMException)
            {
                // A window closed mid-scan; try the next one
            }
        }
        return null;
    }

    private static List<int> BrowserProcessIds()
    {
        var ids = new List<int>();
        foreach (var name in BrowserProcesses)
        {
            foreach (var p in Process.GetProcessesByName(name))
            {
                // Only processes that own a top-level window (the browser frames, not renderer helpers)
                if (p.MainWindowHandle != IntPtr.Zero) ids.Add(p.Id);
                p.Dispose();
            }
        }
        return ids;
    }

    private void SetAvailable(AutomationElement? element)
    {
        _found = element;
        var available = element is not null;
        if (available == Available) return;
        Available = available;
        AvailabilityChanged?.Invoke(available);
    }

    public void Dispose()
    {
        _disposed = true;
        _watching = false;
        _wake.Set();
    }
}
