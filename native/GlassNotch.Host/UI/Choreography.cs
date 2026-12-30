using System.Drawing;

namespace GlassNotch.Host.UI;

public enum Mood { Slow, Normal, Fast }

/// <summary>How lively the music has been over the last few seconds.</summary>
public sealed class MoodMeter
{
    private const float Window = 6f;
    /// <summary>How long a new song is heard before its mood counts.</summary>
    public const float ListenSeconds = 3f;

    private readonly Queue<float> _beats = new();
    private float _time;
    private float _level = 0.6f;
    private long _seen = -1;

    public Mood Mood { get; private set; } = Mood.Normal;
    public bool Ready => _time >= ListenSeconds;
    public float BeatsPerSecond => _beats.Count / Math.Clamp(_time, 1f, Window);

    /// <summary>A new song: start listening afresh.</summary>
    public void Restart()
    {
        _beats.Clear();
        _time = 0;
        _level = 0.6f;
        Mood = Mood.Normal;
    }

    public void Observe(float dt, long beatCount, float level)
    {
        _time += dt;
        _level += (level - _level) * (1f - MathF.Exp(-dt / 2.5f));
        if (_seen >= 0 && beatCount > _seen) _beats.Enqueue(_time);
        _seen = beatCount;
        while (_beats.TryPeek(out var t) && _time - t > Window) _beats.Dequeue();
        if (!Ready) return;

        var energy = Math.Clamp((BeatsPerSecond - 0.8f) / 1.6f, 0f, 1f) * 0.7f + _level * 0.3f;
        // It takes a clear change to leave a mood, so the dancers do not dither between two
        Mood = energy < (Mood == Mood.Slow ? 0.42f : 0.34f) ? Mood.Slow
            : energy > (Mood == Mood.Fast ? 0.6f : 0.68f) ? Mood.Fast
            : Mood.Normal;
    }
}

/// <summary>Who dances together. Combos are put together to suit each other.</summary>
public static class Lineups
{
    private static readonly string[][] FierceDuos =
        [["ninja", "blade"], ["inferno", "shadow"], ["ninja", "azure"], ["blade", "shadow"], ["luna", "inferno"]];
    private static readonly string[][] GentleDuos =
        [["melody", "clover"], ["nova", "luna"], ["ren", "melody"], ["archer", "jade"], ["clover", "ren"], ["nova", "azure"]];
    private static readonly string[][] FierceTrios =
        [["ninja", "blade", "archer"], ["inferno", "shadow", "azure"], ["blade", "luna", "shadow"], ["ninja", "ren", "inferno"]];
    private static readonly string[][] GentleTrios =
        [["luna", "nova", "melody"], ["clover", "melody", "ren"], ["clover", "archer", "jade"], ["nova", "archer", "azure"]];
    /// <summary>People from left to right with the leads in the middle, dragons above them.</summary>
    private static readonly string[] Team =
        ["clover", "archer", "luna", "ninja", "blade", "nova", "melody", "ren", "shadow", "inferno", "azure", "jade"];

    /// <param name="group">mix, single, duo, trio or team</param>
    public static string[] Pick(string group, Mood mood, bool drop, string[] previous, Random rng)
    {
        if (group == "mix") group = PickGroup(mood, drop, rng.NextSingle());
        if (group == "team") return Team;
        var (fierce, gentle) = group switch
        {
            "duo" => (FierceDuos, GentleDuos),
            "trio" => (FierceTrios, GentleTrios),
            _ => (DanceSheet.Fierce.Select(c => new[] { c }).ToArray(), DanceSheet.Gentle.Select(c => new[] { c }).ToArray()),
        };
        var pool = drop || mood == Mood.Fast ? fierce : mood == Mood.Slow ? gentle : [.. fierce, .. gentle];
        var fresh = pool.Where(p => !p.SequenceEqual(previous)).ToArray();
        return fresh[rng.Next(fresh.Length)];
    }

    /// <summary>Quiet music brings one or two dancers; a drop brings a crowd.</summary>
    public static string PickGroup(Mood mood, bool drop, float roll)
    {
        var (single, duo, trio) = drop ? (0f, 0.2f, 0.4f) : mood switch
        {
            Mood.Slow => (0.4f, 0.4f, 0.2f),
            Mood.Fast => (0.15f, 0.25f, 0.3f),
            _ => (0.25f, 0.3f, 0.3f),
        };
        return roll < single ? "single" : roll < single + duo ? "duo" : roll < single + duo + trio || mood == Mood.Slow && !drop ? "trio" : "team";
    }

    /// <summary>Always the same character for the same song, fierce or gentle to match it.</summary>
    public static string ForSong(string song, float beatsPerSecond)
    {
        var group = beatsPerSecond >= 1.5f ? DanceSheet.Fierce : DanceSheet.Gentle;
        var hash = 2166136261u;
        foreach (var c in song) hash = (hash ^ c) * 16777619u;
        return group[hash % (uint)group.Length];
    }

    /// <summary>A place on stage. X is measured from the middle, Lift from the ground, both in pixels.</summary>
    public readonly record struct Place(string Character, float X, float Lift, int Cell);

    /// <summary>People stand in a row; dragons fly in a row of their own, behind and above them. Back row first.</summary>
    public static Place[] Arrange(string[] cast, float height)
    {
        var h = height * cast.Length switch { 1 => 1f, 2 => 0.9f, 3 => 0.8f, _ => 0.62f };
        var cell = (int)MathF.Round(h / DanceSheet.HeightInCell);
        var dragons = cast.Where(DanceSheet.IsDragon).ToArray();
        var people = cast.Where(c => !DanceSheet.IsDragon(c)).ToArray();
        var both = dragons.Length > 0 && people.Length > 0;
        // One of each: side by side rather than one hiding the other
        var apart = both && cast.Length == 2 ? h * 0.42f : 0f;

        IEnumerable<Place> Row(string[] who, float step, float shift, float lift) =>
            who.Select((c, i) => new Place(c, (i - (who.Length - 1) / 2f) * step + shift, lift, cell));
        return [.. Row(dragons, h * 1.02f, apart, both ? h * 0.6f : 0f), .. Row(people, h * 0.58f, -apart, 0f)];
    }
}

/// <summary>How the dancers move together for eight beats.</summary>
public sealed record Routine(Routine.Styles Style, Mood Mood, string Dance, int Lead)
{
    public enum Styles
    {
        /// <summary>Everyone the same.</summary>
        Together,
        /// <summary>One after the other, running through the row.</summary>
        Wave,
        /// <summary>Neighbours face each other.</summary>
        Mirror,
        /// <summary>One shows a speciality while the others keep the groove.</summary>
        Solo,
        /// <summary>Two sides answer each other with swords, arrows and fire.</summary>
        Duel,
    }

    public const int Beats = 8;

    public static Routine Next(int dancers, Mood mood, Routine? previous, Random rng)
    {
        string[] dances = mood switch
        {
            Mood.Slow => ["slowA", "slowB"],
            Mood.Fast => ["fastA", "fastB", "danceC"],
            _ => ["danceA", "danceB", "danceC"],
        };
        var fresh = dances.Where(d => d != previous?.Dance).ToArray();
        var dance = fresh[rng.Next(fresh.Length)];
        if (dancers == 1) return new Routine(Styles.Together, mood, dance, 0);

        Styles[] styles = mood == Mood.Slow
            ? [Styles.Together, Styles.Wave, Styles.Mirror]
            : [Styles.Together, Styles.Wave, Styles.Mirror, Styles.Solo, Styles.Duel];
        var other = styles.Where(s => s != previous?.Style).ToArray();
        var style = other[rng.Next(other.Length)];
        // Behind a solo the others keep to a simple step
        if (style == Styles.Solo) dance = mood == Mood.Fast ? "fastA" : "danceA";
        return new Routine(style, mood, dance, rng.Next(dancers));
    }

    /// <summary>What each one does best: dragons breathe fire, the others fight, shoot or strike a pose.</summary>
    public static string Speciality(string character) => DanceSheet.IsDragon(character) ? "danceB" : "danceC";

    public string DanceOf(string character, int index) =>
        Style == Styles.Duel || (Style == Styles.Solo && index == Lead) ? Speciality(character) : Dance;

    /// <summary>Frame and direction for one dancer; right is true for those right of the middle.</summary>
    public (int Frame, int Facing) At(double beats, string character, int index, bool right)
    {
        var dance = DanceOf(character, index);
        var loop = DanceSheet.IsSlow(dance) ? 4 : 2;
        var frames = DanceSheet.FramesOf(dance);
        var late = Style switch
        {
            Styles.Wave => index * loop / 8.0,
            Styles.Duel => right ? 1.0 : 0.0, // the answer comes a beat later
            _ => 0.0,
        };
        // Usually everyone looks into the screen, away from its right edge
        var facing = Style switch
        {
            Styles.Mirror => index % 2 == 0 ? 1 : -1,
            Styles.Duel => right ? -1 : 1,
            _ => -1,
        };
        var turn = (beats - late) / loop;
        return ((int)((turn - Math.Floor(turn)) * frames) % frames, facing);
    }
}
