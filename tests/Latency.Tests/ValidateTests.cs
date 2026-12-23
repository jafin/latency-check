public class ValidateTests
{
    [Test]
    [Arguments("192.168.0.6")]
    [Arguments("::1")]
    [Arguments("game.example.com")]
    public async Task Accepts_an_address_or_dns_name(string host) =>
        await Assert.That(LatencyRun.Validate([host], 300)).IsNull();

    [Test]
    [Arguments("")]
    [Arguments("bad host")]
    [Arguments("http://example.com")]
    public async Task Rejects_a_malformed_host(string host) =>
        await Assert.That(LatencyRun.Validate([host], 300)).IsEqualTo($"'{host}' is not a valid IP address or DNS name.");

    [Test]
    public async Task Rejects_duplicates_without_regard_to_case() =>
        await Assert.That(LatencyRun.Validate(["a.example", "A.Example"], 300)).IsEqualTo("Each host can appear only once.");

    [Test]
    [Arguments(0, false)]
    [Arguments(1, true)]
    [Arguments(8, true)]
    [Arguments(9, false)]
    public async Task Accepts_one_to_eight_hosts(int count, bool valid)
    {
        var hosts = Enumerable.Range(1, count).Select(i => $"10.0.0.{i}").ToArray();
        await Assert.That(LatencyRun.Validate(hosts, 300)).IsEqualTo(valid ? null : "Enter between 1 and 8 hosts.");
    }

    [Test]
    [Arguments(9, false)]
    [Arguments(10, true)]
    [Arguments(3600, true)]
    [Arguments(3601, false)]
    public async Task Accepts_ten_to_3600_seconds(int seconds, bool valid) =>
        await Assert.That(LatencyRun.Validate(["1.1.1.1"], seconds))
            .IsEqualTo(valid ? null : "Enter a duration from 10 to 3600 seconds.");
}
