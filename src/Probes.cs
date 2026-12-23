using System.Diagnostics;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;

/// <summary>Measures one round trip in milliseconds, or null when no reply arrives in time.</summary>
interface IProbe : IDisposable
{
    static readonly TimeSpan Timeout = TimeSpan.FromSeconds(1);

    Task<long?> Measure(CancellationToken ct);
}

sealed class PingProbe(IPAddress address) : IProbe
{
    public async Task<long?> Measure(CancellationToken ct)
    {
        try
        {
            using var ping = new Ping();
            var reply = await ping.SendPingAsync(address, IProbe.Timeout, cancellationToken: ct);
            return reply.Status == IPStatus.Success ? reply.RoundtripTime : null;
        }
        catch (Exception e) when (e is PingException or OperationCanceledException)
        {
            return null;
        }
    }

    public void Dispose() { }
}

/// <summary>Times a HEAD request on a reused connection. Any status code is a reply.</summary>
sealed class HttpProbe(Uri url, IPAddress address) : IProbe
{
    readonly HttpClient client = new(new SocketsHttpHandler
    {
        AllowAutoRedirect = false,
        UseCookies = false,
        UseProxy = false,
        ActivityHeadersPropagator = null,
        ConnectCallback = async (context, ct) =>
        {
            var socket = new Socket(address.AddressFamily, SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
            try
            {
                await socket.ConnectAsync(address, context.DnsEndPoint.Port, ct);
                return new NetworkStream(socket, ownsSocket: true);
            }
            catch
            {
                socket.Dispose();
                throw;
            }
        },
    })
    { Timeout = IProbe.Timeout };

    public async Task<long?> Measure(CancellationToken ct)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Head, url);
            var start = Stopwatch.GetTimestamp();
            using var response = await client.SendAsync(request, ct);
            return (long)Math.Round(Stopwatch.GetElapsedTime(start).TotalMilliseconds);
        }
        catch (Exception e) when (e is HttpRequestException or OperationCanceledException)
        {
            return null;
        }
    }

    public void Dispose() => client.Dispose();
}
