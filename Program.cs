using Microsoft.AspNetCore.Http.HttpResults;

// The content root is the output folder, so `dotnet run` and the built exe find the same settings and wwwroot.
var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args, ContentRootPath = AppContext.BaseDirectory });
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

app.Run();
