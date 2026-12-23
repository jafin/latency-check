using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;

public sealed record Place(double Latitude, double Longitude, string? City, string? Country, string? CountryCode);

/// <param name="IsPublic">False for an address that only means something on a local network, so it has no place.</param>
public sealed record Location(bool IsPublic, Place? Place);

public sealed record MapPlaces(Place? You, Location[] Targets);

/// <summary>Finds the approximate place of public addresses with ipwho.is, and keeps each answer on disk for 7 days.</summary>
public sealed class Locator
{
    static readonly TimeSpan KeepFor = TimeSpan.FromDays(7);

    static readonly IPNetwork[] LocalNetworks =
    [
        .. new[]
        {
            "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.168.0.0/16",
            "224.0.0.0/3", "::/127", "fc00::/7", "fe80::/10", "ff00::/8",
        }.Select(n => IPNetwork.Parse(n)),
    ];

    readonly HttpClient http;
    readonly string cacheFile;
    readonly TimeProvider clock;
    readonly ConcurrentDictionary<string, Answer> answers;
    readonly Lock saving = new();

    public Locator(HttpClient http, string cacheFile, TimeProvider clock)
    {
        (this.http, this.cacheFile, this.clock) = (http, cacheFile, clock);
        answers = new(Load());
    }

    public async Task<MapPlaces> LocateAll(IPAddress[] addresses, CancellationToken ct)
    {
        // ipwho.is describes the caller when the path has no address.
        var you = Find("", ct);
        var targets = await Task.WhenAll(addresses.Select(a => Locate(a, ct)));
        return new(await you, targets);
    }

    async Task<Location> Locate(IPAddress address, CancellationToken ct)
    {
        if (address.IsIPv4MappedToIPv6)
            address = address.MapToIPv4();
        return LocalNetworks.Any(n => n.Contains(address)) ? new(false, null) : new(true, await Find(address.ToString(), ct));
    }

    async Task<Place?> Find(string address, CancellationToken ct)
    {
        if (answers.TryGetValue(address, out var answer) && IsFresh(answer))
            return answer.Place;
        try
        {
            var reply = await http.GetFromJsonAsync<Reply>($"/{address}", ct);
            if (reply is not { Success: true, Latitude: { } latitude, Longitude: { } longitude })
                return null;
            var place = new Place(latitude, longitude, reply.City, reply.Country, reply.CountryCode);
            answers[address] = new(place, clock.GetUtcNow());
            Save();
            return place;
        }
        catch (Exception e) when (e is HttpRequestException or JsonException or OperationCanceledException && !ct.IsCancellationRequested)
        {
            return null;
        }
    }

    bool IsFresh(Answer answer) => clock.GetUtcNow() - answer.At < KeepFor;

    IEnumerable<KeyValuePair<string, Answer>> Load()
    {
        try
        {
            return JsonSerializer.Deserialize<Dictionary<string, Answer>>(File.ReadAllBytes(cacheFile))?.Where(a => IsFresh(a.Value)) ?? [];
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            return [];
        }
    }

    void Save()
    {
        lock (saving)
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(cacheFile)!);
                File.WriteAllBytes(cacheFile + ".tmp", JsonSerializer.SerializeToUtf8Bytes(answers));
                File.Move(cacheFile + ".tmp", cacheFile, overwrite: true);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // The answers stay in memory, so only the next start has to ask again.
            }
        }
    }

    sealed record Answer(Place Place, DateTimeOffset At);

    sealed record Reply(
        bool Success, double? Latitude, double? Longitude, string? City, string? Country,
        [property: JsonPropertyName("country_code")] string? CountryCode);
}
