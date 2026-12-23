using System.Net;
using System.Net.NetworkInformation;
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
    static readonly TimeSpan Timeout = TimeSpan.FromSeconds(1);

    public static string? Validate(string[] hosts, int seconds)
    {
        if (seconds is < 10 or > 3600)
            return "Enter a duration from 10 to 3600 seconds.";
        if (hosts.Length is 0 or > 8)
            return "Enter between 1 and 8 hosts.";
        if (hosts.FirstOrDefault(h => Uri.CheckHostName(h) == UriHostNameType.Unknown) is { } invalid)
            return $"'{invalid}' is not a valid IP address or DNS name.";
        if (hosts.Distinct(StringComparer.OrdinalIgnoreCase).Count() != hosts.Length)
            return "Each host can appear only once.";
        return null;
    }

    public static async IAsyncEnumerable<SseItem<object>> Stream(
        string[] hosts, int seconds, CancellationToken stopping, [EnumeratorCancellation] CancellationToken ct)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct, stopping);
        var targets = await Task.WhenAll(hosts.Select(h => Resolve(h, cts.Token)));
        yield return new(new RunStart(seconds, targets), "start");

        var rows = Channel.CreateUnbounded<Task<RunRow>>();
        var ticker = Tick(rows.Writer, targets, seconds, cts.Token);
        try
        {
            await foreach (var row in rows.Reader.ReadAllAsync(cts.Token))
                yield return new(await row, "row");
            await ticker;
            yield return new(new RunDone(), "done");
        }
        finally
        {
            await cts.CancelAsync();
            await ticker.ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
        }
    }

    // Rows are queued as running tasks, so a slow or dead host never delays the next tick.
    static async Task Tick(ChannelWriter<Task<RunRow>> rows, Target[] targets, int seconds, CancellationToken ct)
    {
        try
        {
            var addresses = targets.Select(t => t.Address is null ? null : IPAddress.Parse(t.Address)).ToArray();
            using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
            var second = 0;
            do rows.TryWrite(PingAll(second, addresses, ct));
            while (++second < seconds && await timer.WaitForNextTickAsync(ct));
        }
        finally
        {
            rows.Complete();
        }
    }

    static async Task<RunRow> PingAll(int second, IPAddress?[] addresses, CancellationToken ct) =>
        new(second, await Task.WhenAll(addresses.Select(a => PingOnce(a, ct))));

    static async Task<long?> PingOnce(IPAddress? address, CancellationToken ct)
    {
        if (address is null)
            return null;
        try
        {
            using var ping = new Ping();
            var reply = await ping.SendPingAsync(address, Timeout, cancellationToken: ct);
            return reply.Status == IPStatus.Success ? reply.RoundtripTime : null;
        }
        catch (Exception e) when (e is PingException or OperationCanceledException)
        {
            return null;
        }
    }

    static async Task<Target> Resolve(string host, CancellationToken ct)
    {
        try
        {
            var addresses = IPAddress.TryParse(host, out var literal) ? [literal] : await Dns.GetHostAddressesAsync(host, ct);
            var address = addresses.OrderBy(a => a.AddressFamily != AddressFamily.InterNetwork).FirstOrDefault();
            // Ping rejects the unspecified addresses with an ArgumentException.
            return address is null || address.Equals(IPAddress.Any) || address.Equals(IPAddress.IPv6Any)
                ? new(host, null, "No usable address")
                : new(host, address.ToString(), null);
        }
        catch (Exception e) when (e is SocketException or ArgumentException)
        {
            return new(host, null, e.Message);
        }
    }
}
