using System.ComponentModel;
using System.Diagnostics;
using System.Net;
using Microsoft.AspNetCore.Http.HttpResults;

// The content root is the output folder, so `dotnet run` and the built exe find the same settings and wwwroot.
var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args, ContentRootPath = AppContext.BaseDirectory });
builder.Services.AddSingleton(new Locator(
    new HttpClient { BaseAddress = new("https://ipwho.is"), Timeout = TimeSpan.FromSeconds(5) },
    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "latency-check", "locations.json"),
    TimeProvider.System));
var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/api/latency", Results<ProblemHttpResult, ServerSentEventsResult<object>> (string[] host, CancellationToken ct, int seconds = 300) =>
{
    var hosts = host.Select(h => h.Trim()).ToArray();
    return LatencyRun.Validate(hosts, seconds) is { } problem
        ? TypedResults.Problem(problem, statusCode: StatusCodes.Status400BadRequest)
        : TypedResults.ServerSentEvents(LatencyRun.Stream(hosts, seconds, app.Lifetime.ApplicationStopping, ct));
});

app.MapGet("/api/locations", async Task<Results<ProblemHttpResult, Ok<MapPlaces>>> (IPAddress[] address, Locator locator, CancellationToken ct) =>
    address.Length > 8
        ? TypedResults.Problem("Ask for up to 8 addresses.", statusCode: StatusCodes.Status400BadRequest)
        : TypedResults.Ok(await locator.LocateAll(address, ct)));

if (app.Configuration.GetValue("OpenBrowser", true))
    app.Lifetime.ApplicationStarted.Register(() => OpenBrowser(app.Urls.First()));

app.Run();

void OpenBrowser(string url)
{
    try
    {
        using var browser = Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    }
    catch (Win32Exception e)
    {
        app.Logger.LogWarning("Could not open a browser ({Reason}). Open {Url} yourself.", e.Message, url);
    }
}
