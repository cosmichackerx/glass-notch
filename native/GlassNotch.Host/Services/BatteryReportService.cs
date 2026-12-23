using Windows.Devices.Power;
using Windows.System.Power;

namespace GlassNotch.Host.Services;

/// <summary>
/// Reads Windows' aggregate battery report for the charging card: charge rate, time-to-full and health.
/// The raw rate jumps around from second to second, so it's smoothed before it is shown.
/// </summary>
public sealed class BatteryReportService
{
    private const double Smoothing = 0.25; // weight of each new sample in the moving average
    private double _smoothedRateMw;

    public readonly record struct Reading(double ChargeRateW, int MinutesToFull, int HealthPercent);

    public static readonly Reading Unknown = new(0, -1, -1);

    public Reading Read(bool pluggedIn, int percent)
    {
        try
        {
            var report = Battery.AggregateBattery.GetReport();
            if (report.Status == BatteryStatus.NotPresent) return Unknown;

            var full = report.FullChargeCapacityInMilliwattHours ?? 0;
            var design = report.DesignCapacityInMilliwattHours ?? 0;
            var remaining = report.RemainingCapacityInMilliwattHours ?? 0;
            var health = full > 0 && design > 0 ? (int)Math.Clamp(Math.Round(full * 100.0 / design), 1, 100) : -1;

            var rate = report.ChargeRateInMilliwatts ?? 0;
            if (!pluggedIn || report.Status != BatteryStatus.Charging || rate <= 0 || percent >= 100)
            {
                _smoothedRateMw = 0;
                return new Reading(0, percent >= 100 && pluggedIn ? 0 : -1, health);
            }

            _smoothedRateMw = _smoothedRateMw <= 0 ? rate : _smoothedRateMw + (rate - _smoothedRateMw) * Smoothing;

            var minutes = -1;
            if (full > 0 && remaining < full && _smoothedRateMw > 0)
            {
                // Charging slows as the battery fills; pad the naive estimate slightly past 80%
                var naive = (full - remaining) / _smoothedRateMw * 60.0;
                var taper = percent >= 80 ? 1.35 : 1.1;
                minutes = (int)Math.Clamp(Math.Round(naive * taper), 1, 24 * 60);
            }

            // Half-watt steps keep the telemetry stream from changing every second
            var watts = Math.Round(_smoothedRateMw / 1000.0 * 2, MidpointRounding.AwayFromZero) / 2;
            return new Reading(watts, minutes, health);
        }
        catch
        {
            return Unknown;
        }
    }
}
