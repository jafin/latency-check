using System.Net.ServerSentEvents;

public class StreamTests
{
    // Ping cannot use 0.0.0.0, so it stands in for a target that fails without any network access.
    static readonly string[] Hosts = ["127.0.0.1", "0.0.0.0"];

    [Test]
    public async Task Sends_start_then_one_row_per_second_then_done()
    {
        var events = await Collect(LatencyRun.Stream(Hosts, 2, CancellationToken.None, CancellationToken.None));

        await Assert.That(string.Join(' ', events.Select(e => e.EventType))).IsEqualTo("start row row done");
        await Assert.That(string.Join(' ', events.Select(e => e.Data).OfType<RunRow>().Select(r => r.Second))).IsEqualTo("0 1");
        await Assert.That(((RunStart)events[0].Data).DurationSeconds).IsEqualTo(2);
    }

    [Test]
    public async Task An_unusable_target_does_not_stop_the_others()
    {
        var events = await Collect(LatencyRun.Stream(Hosts, 1, CancellationToken.None, CancellationToken.None));

        var targets = ((RunStart)events[0].Data).Targets;
        await Assert.That(targets[0]).IsEqualTo(new Target("127.0.0.1", "127.0.0.1", null));
        await Assert.That(targets[1]).IsEqualTo(new Target("0.0.0.0", null, "No usable address"));

        var row = (RunRow)events[1].Data;
        await Assert.That(row.Rtts[0]).IsNotNull();
        await Assert.That(row.Rtts[1]).IsNull();
    }

    [Test]
    [Arguments(true)]
    [Arguments(false)]
    [Timeout(10_000)]
    public async Task Ends_early_when_the_app_stops_or_the_client_leaves(bool appStops, CancellationToken timeout)
    {
        using var cts = new CancellationTokenSource();
        var stream = appStops
            ? LatencyRun.Stream(Hosts, 3600, cts.Token, CancellationToken.None)
            : LatencyRun.Stream(Hosts, 3600, CancellationToken.None, cts.Token);

        await Assert.That(async () =>
        {
            await foreach (var e in stream.WithCancellation(timeout))
                if (e.EventType == "row")
                    await cts.CancelAsync();
        }).Throws<OperationCanceledException>();
        await Assert.That(timeout.IsCancellationRequested).IsFalse();
    }

    static async Task<List<SseItem<object>>> Collect(IAsyncEnumerable<SseItem<object>> stream)
    {
        var events = new List<SseItem<object>>();
        await foreach (var e in stream)
            events.Add(e);
        return events;
    }
}
