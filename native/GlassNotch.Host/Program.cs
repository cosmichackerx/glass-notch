using GlassNotch.Host.UI;

namespace GlassNotch.Host;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();

        string? configDir = null;
        string? devUrl = Environment.GetEnvironmentVariable("GLASSNOTCH_DEV_URL");
        var openSettings = false;

        for (var i = 0; i < args.Length; i++)
        {
            if (args[i] == "--config-dir" && i + 1 < args.Length)
            {
                configDir = args[++i];
            }
            else if (args[i] == "--dev-url" && i + 1 < args.Length)
            {
                devUrl = args[++i];
            }
            else if (args[i] == "--settings")
            {
                openSettings = true;
            }
        }

        using var singleInstance = new Mutex(true, @"Local\GlassNotch_SingleInstance_v1", out var createdNew);
        if (!createdNew)
        {
            return;
        }

        using var context = new NotchApplicationContext(configDir, devUrl, openSettings);
        Application.Run(context);
    }
}
