using Microsoft.AspNetCore.Http.HttpResults;

// The content root is the output folder, so `dotnet run` and the built exe find the same settings and wwwroot.
var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args, ContentRootPath = AppContext.BaseDirectory });
var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

var duration = app.Configuration.GetValue("Latency:DurationSeconds", 300);

app.MapGet("/api/latency", Results<ProblemHttpResult, ServerSentEventsResult<object>> (string[] host, CancellationToken ct) =>
{
    var hosts = host.Select(h => h.Trim()).ToArray();
    return LatencyRun.Validate(hosts) is { } problem
        ? TypedResults.Problem(problem, statusCode: StatusCodes.Status400BadRequest)
        : TypedResults.ServerSentEvents(LatencyRun.Stream(hosts, duration, app.Lifetime.ApplicationStopping, ct));
});

app.Run();
