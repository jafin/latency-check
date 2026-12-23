using System.Collections.Concurrent;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;

public class HttpTargetTests
{
    readonly ConcurrentQueue<(string Method, string Path, string Connection)> requests = new();

    [Test]
    public async Task Sends_one_head_request_per_row_on_a_reused_connection()
    {
        await using var server = await Serve(_ => Task.CompletedTask);

        var rtts = await Measure(server.Urls.First() + "/health", seconds: 3);

        await Assert.That(rtts.All(r => r is not null)).IsTrue();
        await Assert.That(requests.All(r => r is { Method: "HEAD", Path: "/health" })).IsTrue();
        await Assert.That(requests.Count).IsEqualTo(4).Because("one request opens the connection before the first row");
        await Assert.That(requests.Select(r => r.Connection).Distinct().Count()).IsEqualTo(1);
    }

    [Test]
    [Arguments(404)]
    [Arguments(500)]
    public async Task Counts_an_error_status_as_a_reply(int status)
    {
        await using var server = await Serve(c => { c.Response.StatusCode = status; return Task.CompletedTask; });

        await Assert.That((await Measure(server.Urls.First()))[0]).IsNotNull();
    }

    [Test]
    public async Task Does_not_follow_a_redirect()
    {
        await using var server = await Serve(c => { c.Response.Redirect("/elsewhere"); return Task.CompletedTask; });

        await Assert.That((await Measure(server.Urls.First() + "/start"))[0]).IsNotNull();
        await Assert.That(requests.All(r => r.Path == "/start")).IsTrue();
    }

    [Test]
    public async Task Measures_the_time_the_server_takes()
    {
        await using var server = await Serve(_ => Task.Delay(200));

        await Assert.That((await Measure(server.Urls.First()))[0]!.Value).IsBetween(190, 900);
    }

    [Test]
    public async Task Counts_a_reply_after_one_second_as_lost()
    {
        await using var server = await Serve(c => Task.Delay(5000, c.RequestAborted));

        await Assert.That((await Measure(server.Urls.First()))[0]).IsNull();
    }

    [Test]
    public async Task Counts_a_refused_connection_as_lost()
    {
        var server = await Serve(_ => Task.CompletedTask);
        var url = server.Urls.First();
        await server.DisposeAsync();

        await Assert.That((await Measure(url))[0]).IsNull();
    }

    async Task<WebApplication> Serve(Func<HttpContext, Task> handler)
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        var app = builder.Build();
        app.Run(context =>
        {
            requests.Enqueue((context.Request.Method, context.Request.Path, context.Connection.Id));
            return handler(context);
        });
        await app.StartAsync();
        return app;
    }

    static async Task<long?[]> Measure(string url, int seconds = 1)
    {
        var rtts = new List<long?>();
        await foreach (var e in LatencyRun.Stream([url], seconds, CancellationToken.None, CancellationToken.None))
            if (e.Data is RunRow row)
                rtts.Add(row.Rtts[0]);
        return [.. rtts];
    }
}
