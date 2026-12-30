using System.Drawing;
using GlassNotch.Host.Models;
using GlassNotch.Host.Services;
using GlassNotch.Host.UI;
using Xunit;

namespace GlassNotch.Tests;

public class StageTests
{
    private static readonly RectangleF Lower = new(800, 500, 300, 44);

    [Fact]
    public void TheOutlineIsClosedAndSmooth()
    {
        var total = OutlinePath.Length(Lower, 22);
        for (var s = 0f; s < total; s += 3)
        {
            var a = OutlinePath.At(Lower, 22, s);
            var b = OutlinePath.At(Lower, 22, s + 3);
            Assert.InRange(float.Hypot(a.Feet.X - b.Feet.X, a.Feet.Y - b.Feet.Y), 0f, 3.1f);
            Assert.Equal(1f, float.Hypot(a.Up.X, a.Up.Y), 3);
        }
    }

    [Fact]
    public void EveryCharacterHasEveryDance()
    {
        foreach (var character in DanceSheet.Characters)
        foreach (var dance in DanceSheet.Dances)
        {
            var sheet = DanceSheet.Load(character, dance, 40);
            Assert.True(sheet is not null, $"{character} {dance}");
            // Every frame shows somebody, whole and mirrored, even partly off the canvas
            for (var frame = 0; frame < DanceSheet.FramesOf(dance); frame++)
            {
                var plain = new int[40 * 40];
                var mirrored = new int[40 * 40];
                sheet.Draw(plain, 40, 40, new PointF(20, 40 * DanceSheet.FeetInCell), 1, frame);
                sheet.Draw(mirrored, 40, 40, new PointF(20, 40 * DanceSheet.FeetInCell), -1, frame);
                Assert.True(plain.Count(p => p != 0) > 60, $"{character} {dance} {frame}");
                Assert.Equal(plain[..40].Reverse(), mirrored[..40]);
                sheet.Draw(plain, 40, 40, new PointF(-5, 60), -1, frame);
                sheet.Draw(plain, 40, 40, new PointF(39, 3), 1, frame);
            }
        }
    }

    [Fact]
    public void DancersBlendOverEachOther()
    {
        var pixels = new int[16];
        Array.Fill(pixels, unchecked((int)0x80400000)); // half see-through red
        var dance = new DancePixels(4);
        dance.Add(pixels);
        var canvas = Enumerable.Repeat(unchecked((int)0xFF0000FF), 16).ToArray(); // solid blue
        dance.Draw(canvas, 4, 4, new PointF(2, 4 * DanceSheet.FeetInCell), 1, 0);
        Assert.All(canvas, p => Assert.Equal((0xFFu, 0x40u, 0x00u, 0x7Fu), ((uint)p >> 24, ((uint)p >> 16) & 255, ((uint)p >> 8) & 255, (uint)p & 255)));
    }

    [Theory]
    [InlineData(0.5)]
    [InlineData(0.62)]
    public void TheDanceFollowsTheTempo(double beat)
    {
        var clock = new DanceClock();
        double time = 0, last = 0, from = 0;
        for (var i = 0; i < 1800; i++)
        {
            time += 0.03;
            clock.Advance(0.03f, (long)(time / beat));
            Assert.InRange(clock.Beats - last, 0, 0.12); // no step back and no jump
            last = clock.Beats;
            if (i == 899) from = clock.Beats;
        }
        Assert.InRange((clock.Beats - from) / (900 * 0.03 / beat), 0.93, 1.07);
    }

    [Fact]
    public void EffectsHoldBackOnABusyPcWithoutFlickeringOnAndOff()
    {
        Assert.False(SystemStatsService.IsBusy(70, false));
        Assert.True(SystemStatsService.IsBusy(85, false));
        Assert.True(SystemStatsService.IsBusy(70, true));
        Assert.False(SystemStatsService.IsBusy(50, true));
    }

    [Fact]
    public void ASongAlwaysGetsTheSameCharacterAndItMatchesTheMood()
    {
        Assert.Equal(Lineups.ForSong("Song|Artist", 2f), Lineups.ForSong("Song|Artist", 2.4f));
        Assert.Contains(Lineups.ForSong("Song|Artist", 2f), DanceSheet.Fierce);
        Assert.Contains(Lineups.ForSong("Song|Artist", 0.8f), DanceSheet.Gentle);
    }

    [Theory]
    [InlineData(0.6, 0.3f, Mood.Slow)]
    [InlineData(1.5, 0.6f, Mood.Normal)]
    [InlineData(2.3, 0.7f, Mood.Fast)]
    public void TheMoodFollowsThePace(double beatsPerSecond, float level, Mood expected)
    {
        var meter = new MoodMeter();
        for (var i = 0; i < 400; i++) meter.Observe(0.03f, (long)(i * 0.03 * beatsPerSecond), level);
        Assert.Equal(expected, meter.Mood);
        meter.Restart();
        Assert.False(meter.Ready);
        Assert.Equal(Mood.Normal, meter.Mood);
    }

    [Theory]
    [InlineData("single", 1)]
    [InlineData("duo", 2)]
    [InlineData("trio", 3)]
    [InlineData("team", 12)]
    public void RandomBringsTheGroupAskedForAndNotTheSameOneTwice(string group, int size)
    {
        var rng = new Random(4);
        string[] last = [];
        foreach (var mood in Enum.GetValues<Mood>())
        for (var i = 0; i < 60; i++)
        {
            var cast = Lineups.Pick(group, mood, i % 5 == 0, last, rng);
            Assert.Equal(size, cast.Distinct().Count());
            Assert.All(cast, c => Assert.True(DanceSheet.Has(c)));
            if (group != "team") Assert.False(cast.SequenceEqual(last));
            last = cast;
        }
    }

    [Fact]
    public void QuietMusicBringsAFewAndADropBringsACrowd()
    {
        for (var roll = 0f; roll < 1f; roll += 0.01f)
        {
            Assert.NotEqual("team", Lineups.PickGroup(Mood.Slow, false, roll));
            Assert.NotEqual("single", Lineups.PickGroup(Mood.Normal, true, roll));
        }
        Assert.Equal("team", Lineups.PickGroup(Mood.Fast, false, 0.95f));
    }

    [Fact]
    public void DancesFitTheMoodAndStayInTheirPictures()
    {
        var rng = new Random(7);
        foreach (var mood in Enum.GetValues<Mood>())
        foreach (var size in new[] { 1, 2, 3, 12 })
        {
            Routine? last = null;
            for (var i = 0; i < 80; i++)
            {
                var r = Routine.Next(size, mood, last, rng);
                for (var k = 0; k < size; k++)
                {
                    var who = DanceSheet.Characters[k];
                    Assert.Contains(r.DanceOf(who, k), DanceSheet.Dances);
                    Assert.Equal(mood == Mood.Slow, r.DanceOf(who, k).StartsWith("slow", StringComparison.Ordinal));
                    for (var b = 0.0; b < 9; b += 0.37) Assert.InRange(r.At(b, who, k, k > size / 2).Frame, 0, DanceSheet.FramesOf(r.DanceOf(who, k)) - 1);
                }
                if (size == 1) Assert.NotEqual(last?.Dance, r.Dance);
                last = r;
            }
        }
    }

    [Fact]
    public void ADuelIsFoughtFaceToFace()
    {
        var duel = new Routine(Routine.Styles.Duel, Mood.Fast, "fastA", 0);
        Assert.Equal((0, 1), duel.At(0, "ninja", 0, right: false));
        Assert.Equal((12, -1), duel.At(0, "blade", 1, right: true));
        Assert.Equal(("danceC", "danceB"), (duel.DanceOf("ninja", 0), duel.DanceOf("inferno", 1)));
    }

    [Fact]
    public void DragonsFlyBehindThePeople()
    {
        var team = Lineups.Arrange(Lineups.Pick("team", Mood.Fast, false, [], new Random(1)), 140);
        Assert.Equal(12, team.Length);
        Assert.All(team[..4], p => Assert.True(DanceSheet.IsDragon(p.Character) && p.Lift > 40));
        Assert.All(team[4..], p => Assert.Equal(0, p.Lift));
        Assert.Equal(0, team[4..].Sum(p => p.X), 2);
    }

    [Fact]
    public void StageSettingsRejectUnknownValues()
    {
        var bad = SettingsService.Normalize(new NotchSettings { Stage = new StageSettings { Enabled = true, Character = "cat", Size = "huge", Group = "army", Change = "never" } }).Stage;
        Assert.Equal((true, "auto", "medium", "mix", "beat"), (bad.Enabled, bad.Character, bad.Size, bad.Group, bad.Change));
        var good = SettingsService.Normalize(new NotchSettings { Stage = new StageSettings { Character = "random", Group = "team", Change = "song" } }).Stage;
        Assert.Equal(("random", "team", "song"), (good.Character, good.Group, good.Change));
        Assert.Equal("ninja", SettingsService.Normalize(new NotchSettings { Stage = new StageSettings { Character = "ninja" } }).Stage.Character);
    }
}
