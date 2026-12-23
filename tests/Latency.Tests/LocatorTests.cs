using System.Collections.Concurrent;
using System.Net;

public class LocatorTests
{
    const string Reply = """{"success":true,"latitude":-33.9,"longitude":151.2,"city":"Sydney","country":"Australia","country_code":"AU"}""";
    static readonly Place Sydney = new(-33.9, 151.2, "Sydney", "Australia", "AU");

    readonly string cacheFile = Path.Combine(Path.GetTempPath(), $"latency-tests-{Guid.NewGuid():N}", "locations.json");
    readonly FakeClock clock = new();

    [After(Test)]
    public void DeleteCache()
    {
        var folder = Path.GetDirectoryName(cacheFile)!;
        if (Directory.Exists(folder))
            Directory.Delete(folder, recursive: true);
    }

    [Test]
    [Arguments("192.168.0.6")]
    [Arguments("10.1.2.3")]
    [Arguments("172.31.255.255")]
    [Arguments("127.0.0.1")]
    [Arguments("169.254.1.1")]
    [Arguments("100.64.0.1")]
    [Arguments("::1")]
    [Arguments("fe80::1")]
    [Arguments("fd00::1")]
    [Arguments("::ffff:192.168.0.6")]
    public async Task Never_sends_a_local_address(string address)
    {
        var service = new FakeService(Reply);

        await Assert.That(await Locate(service, address)).IsEqualTo(new Location(false, null));
        await Assert.That(service.Paths).IsEquivalentTo(["/"]);
    }

    [Test]
    [Arguments("8.8.8.8")]
    [Arguments("172.32.0.1")]
    [Arguments("2606:4700:4700::1111")]
    public async Task Locates_a_public_address(string address)
    {
        var service = new FakeService(Reply);

        await Assert.That(await Locate(service, address)).IsEqualTo(new Location(true, Sydney));
        await Assert.That(service.Paths).IsEquivalentTo(["/", $"/{address}"]);
    }

    [Test]
    public async Task Keeps_an_answer_for_seven_days_across_restarts()
    {
        await Locate(new FakeService(Reply), "8.8.8.8");

        clock.Now += TimeSpan.FromDays(7) - TimeSpan.FromSeconds(1);
        var cached = new FakeService(Reply);
        await Assert.That(await Locate(cached, "8.8.8.8")).IsEqualTo(new Location(true, Sydney));
        await Assert.That(cached.Paths).IsEmpty();

        clock.Now += TimeSpan.FromSeconds(1);
        var expired = new FakeService(Reply);
        await Locate(expired, "8.8.8.8");
        await Assert.That(expired.Paths).IsEquivalentTo(["/", "/8.8.8.8"]);
    }

    [Test]
    [Arguments("""{"success":false,"message":"Reserved range"}""", HttpStatusCode.OK)]
    [Arguments("""{"success":false}""", HttpStatusCode.TooManyRequests)]
    [Arguments("<html>", HttpStatusCode.OK)]
    public async Task Does_not_keep_a_failed_answer(string body, HttpStatusCode status)
    {
        await Assert.That(await Locate(new FakeService(body, status), "8.8.8.8")).IsEqualTo(new Location(true, null));
        await Assert.That(await Locate(new FakeService(Reply), "8.8.8.8")).IsEqualTo(new Location(true, Sydney));
    }

    [Test]
    public async Task Ignores_a_damaged_cache_file()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(cacheFile)!);
        await File.WriteAllTextAsync(cacheFile, "{oops");

        await Assert.That(await Locate(new FakeService(Reply), "8.8.8.8")).IsEqualTo(new Location(true, Sydney));
    }

    // Each call uses a new Locator, as each start of the app does.
    async Task<Location> Locate(FakeService service, string address)
    {
        var locator = new Locator(new HttpClient(service) { BaseAddress = new("https://geo.test") }, cacheFile, clock);
        return (await locator.LocateAll([IPAddress.Parse(address)], CancellationToken.None)).Targets[0];
    }

    sealed class FakeClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);

        public override DateTimeOffset GetUtcNow() => Now;
    }

    sealed class FakeService(string body, HttpStatusCode status = HttpStatusCode.OK) : HttpMessageHandler
    {
        public ConcurrentBag<string> Paths { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Paths.Add(request.RequestUri!.AbsolutePath);
            return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body, null, "application/json") });
        }
    }
}
