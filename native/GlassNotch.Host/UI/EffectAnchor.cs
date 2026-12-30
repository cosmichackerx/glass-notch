namespace GlassNotch.Host.UI;

/// <summary>
/// Decides which island outline the visualizer draws around. The window's outline jumps to the big panel the moment it
/// opens and only shrinks back after the closing animation, so an effect that is fading out keeps the resting outline,
/// and one that comes back waits until the panel is really gone.
/// </summary>
public sealed class EffectAnchor
{
    private NotchForm.IslandGeometry? _resting;
    private bool _blocked;

    /// <param name="allowed">The island is in a state the visualizer may play around.</param>
    /// <param name="settling">The window outline has not shrunk to the island's new size yet.</param>
    public (bool Allowed, NotchForm.IslandGeometry Island) Update(bool allowed, bool settling, NotchForm.IslandGeometry current)
    {
        if (!allowed || (_blocked && settling))
        {
            _blocked = true;
            return (false, _resting ?? current);
        }
        _blocked = false;
        _resting = current;
        return (true, current);
    }
}