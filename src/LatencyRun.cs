using System.Net;
using System.Net.Sockets;
using System.Net.ServerSentEvents;
using System.Runtime.CompilerServices;
using System.Threading.Channels;

public sealed record Target(string Host, string? Address, string? Error);
public sealed record RunStart(int DurationSeconds, Target[] Targets);
public sealed record RunRow(int Second, long?[] Rtts);
public sealed record RunDone;

public static class LatencyRun
{
    public static string? Validate(string[] hosts, int seconds)
    {
        if (seconds is < 10 or > 3600)
            return "Enter a duration from 10 to 3600 seconds.";
        if (hosts.Length is 0 or > 8)
            return "Enter between 1 and 8 hosts.";
        if (hosts.FirstOrDefault(h => ParseUrl(h) is null && Uri.CheckHostName(h) == UriHostNameType.Unknown) is { } invalid)
            return $"'{invalid}' is not a valid IP address, DNS name, or http(s) URL.";
        if (hosts.Distinct(StringComparer.OrdinalIgnoreCase).Count() != hosts.Length)
            return "Each host can appear only once.";
        return null;
    }

    public static async IAsyncEnumerable<SseItem<object>> Stream(
        string[] hosts, int seconds, CancellationToken stopping, [EnumeratorCancellation] CancellationToken ct)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct, stopping);
        var nodes = await Task.WhenAll(hosts.Select(h => Connect(h, cts.Token)));
        var probes = nodes.Select(n => n.Probe).ToArray();
        var rows = Channel.CreateUnbounded<Task<RunRow>>();
        var ticker = Task.CompletedTask;
        try
        {
            yield return new(new RunStart(seconds, [.. nodes.Select(n => n.Target)]), "start");

            ticker = Tick(rows.Writer, probes, seconds, cts.Token);
            await foreach (var row in rows.Reader.ReadAllAsync(cts.Token))
                yield return new(await row, "row");
            await ticker;
            yield return new(new RunDone(), "done");
        }
        finally
        {
            await cts.CancelAsync();
            await ticker.ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
            foreach (var probe in probes)
                probe?.Dispose();
        }
    }

    // Rows are queued as running tasks, so a slow or dead host never delays the next tick.
    static async Task Tick(ChannelWriter<Task<RunRow>> rows, IProbe?[] probes, int seconds, CancellationToken ct)
    {
        try
        {
            using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
            var second = 0;
            do rows.TryWrite(MeasureAll(second, probes, ct));
            while (++second < seconds && await timer.WaitForNextTickAsync(ct));
        }
        finally
        {
            rows.Complete();
        }
    }

    static async Task<RunRow> MeasureAll(int second, IProbe?[] probes, CancellationToken ct) =>
        new(second, await Task.WhenAll(probes.Select(p => p?.Measure(ct) ?? Task.FromResult<long?>(null))));

    static async Task<(Target Target, IProbe? Probe)> Connect(string host, CancellationToken ct)
    {
        var url = ParseUrl(host);
        var name = url?.IdnHost ?? host;
        try
        {
            var addresses = IPAddress.TryParse(name, out var literal) ? [literal] : await Dns.GetHostAddressesAsync(name, ct);
            var address = addresses.OrderBy(a => a.AddressFamily != AddressFamily.InterNetwork).FirstOrDefault();
            // Ping rejects the unspecified addresses with an ArgumentException.
            if (address is null || address.Equals(IPAddress.Any) || address.Equals(IPAddress.IPv6Any))
                return (new(host, null, "No usable address"), null);

            IProbe probe = url is null ? new PingProbe(address) : new HttpProbe(url, address);
            // An unrecorded request opens the connection, so the first sample does not include the TCP and TLS setup.
            if (url is not null)
                await probe.Measure(ct);
            return (new(host, address.ToString(), null), probe);
        }
        catch (Exception e) when (e is SocketException or ArgumentException)
        {
            return (new(host, null, e.Message), null);
        }
    }

    static Uri? ParseUrl(string host) =>
        Uri.TryCreate(host, UriKind.Absolute, out var url) && (url.Scheme == Uri.UriSchemeHttp || url.Scheme == Uri.UriSchemeHttps)
            ? url
            : null;
}
