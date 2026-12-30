using GlassNotch.Host.Services;
using Xunit;

namespace GlassNotch.Tests;

public class ArtworkCacheTests
{
    [Fact]
    public async Task CoverThatArrivesAfterTheTitleIsStillShown()
    {
        var cache = new ArtworkCache();
        string? available = null;
        var reads = 0;
        Task<string?> Read() { reads++; return Task.FromResult(available); }

        Assert.Null(await cache.GetAsync("song", Read));
        available = "cover";
        Assert.Equal("cover", await cache.GetAsync("song", Read));
        Assert.Equal("cover", await cache.GetAsync("song", Read));
        Assert.Equal(2, reads); // found once, then remembered
    }

    [Fact]
    public async Task SongWithoutCoverIsNotReadForever()
    {
        var cache = new ArtworkCache();
        var reads = 0;
        for (var i = 0; i < 100; i++) await cache.GetAsync("song", () => { reads++; return Task.FromResult<string?>(null); });
        Assert.InRange(reads, 2, 20);
    }

    [Fact]
    public async Task NextSongNeverShowsThePreviousCover()
    {
        var cache = new ArtworkCache();
        await cache.GetAsync("first", () => Task.FromResult<string?>("first cover"));
        Assert.Null(await cache.GetAsync("second", () => Task.FromResult<string?>(null)));
    }
}