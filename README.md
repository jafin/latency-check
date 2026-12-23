![latency-check](docs/logo.png)

# Latency

Ping up to 8 hosts or time requests to web servers at once for 5 minutes, or a duration you choose, and watch the latency of each one, live.

![The app during a run, with targets in the sidebar, a latency chart, a card for each target, and a statistics table](docs/screenshot.jpg)

## Download and run

You need:

- 64-bit Windows.
- The **ASP.NET Core Runtime 11** for Windows x64, from the [.NET 11 download page](https://dotnet.microsoft.com/download/dotnet/11.0). The .NET 11 SDK includes it. The .NET Runtime and .NET Desktop Runtime do not.

1. Open the [latest release](https://github.com/jafin/latency-check/releases/latest).
2. Under **Assets**, select `latency-win-x64.zip` to download it.
3. Extract the whole zip file to a folder.
4. Run `Latency.exe` from that folder. A console window opens and stays open while the app runs.
5. Your browser opens the app. If it does not, open <http://localhost:5199>.
6. Enter your targets, then select **Start**.

To stop the app, close the console window.

The app is not code-signed, so Windows can show a SmartScreen warning the first time you run it. If a message says that you must install or update .NET, install the ASP.NET Core Runtime 11.

## Run from source

You need the .NET 11 SDK, Node.js, and pnpm.

```sh
dotnet run --project src
```

Your browser opens <http://localhost:5199>. To prevent that, add `-- --OpenBrowser=false`. The first build installs the web packages and builds the React app into `src/wwwroot/`. Later builds skip that step until a file in `src/web/` changes.

To change the length of a run, set **Duration** next to **Start**, from 10 to 3600 seconds. The browser remembers it.

## Run in dev mode

Start the API in one terminal and Vite in another:

```sh
dotnet run --project src -- --OpenBrowser=false
pnpm -C src/web dev
```

Then open the URL that Vite prints. Vite forwards `/api` to port 5199.

## Run the tests

```sh
dotnet test -c Release
pnpm -C src/web test
```

The server tests use [TUnit](https://tunit.dev). To check the web app types, use `pnpm -C src/web typecheck`.

## Create a release

Maintainers can publish a new version. Open **Actions** > [**Release**](https://github.com/jafin/latency-check/actions/workflows/release.yml), select **Run workflow**, and enter a version number such as `1.0.0`. The workflow builds and tests the app, then creates a GitHub release with the tag `v1.0.0` and the zip file.

[MinVer](https://github.com/adamralph/minver) sets the app version from the latest `v` tag. A build after that tag gets a prerelease version, such as `1.0.1-alpha.0.3`.

## Performance ranges

In the **Overlay** view, select **Performance ranges** to shade these ranges behind the lines:

| Latency | Range |
|---|---|
| Under 70 ms | Excellent |
| 70–99 ms | Good |
| 100–149 ms | Playable |
| 150–199 ms | Rough |
| 200 ms and over | Bad |

To change the ranges, edit `src/web/src/ranges.ts`.

## World map

The map shows each target that has a public IP address, in the colour of its median latency range. It also shows your own approximate place.

- The places come from [ipwho.is](https://ipwho.is), a free service that needs no key. The app sends it the public IP addresses of your targets. Like any website, the service also sees your own IP address. The app never sends local addresses.
- The app keeps each answer for 7 days in `%LOCALAPPDATA%\latency-check\locations.json`, so it stays far below the limit of 1000 lookups a day. If you move or connect to a VPN, delete that file and restart the app to update your place.
- To send nothing, clear **Show map**.
- Places are approximate. Large services answer from many places with one address, so their place on the map can be wrong. For example, `8.8.8.8` appears in the United States, but a server near you answers.

The land outline is from [Natural Earth](https://www.naturalearthdata.com).

## How the app measures

- The address sets the method. A host name or IP address, such as `192.168.0.6`, gets an ICMP echo (ping). A web address, such as `https://example.com/health`, gets an HTTP `HEAD` request.
- The server measures every target once each second. A slow target does not delay the others.
- For a web address, the app opens the connection before the first sample and then reuses it. Each sample is one network round trip plus the time the server takes to respond. If the server closes the connection, the next sample also includes the time to connect again.
- Any HTTP status counts as a reply, including errors. The app does not follow redirects. An invalid certificate counts as lost.
- The server resolves each DNS name once, at the start of the run, and prefers IPv4.
- A reply that does not arrive in 1 second counts as lost. So does an error.
- Latency is in whole milliseconds. The operating system reports ping times. The app times web requests itself, so they include a little of its own overhead.
- **P95** is the nearest-rank 95th percentile. **Jitter** is the mean absolute difference between consecutive replies. **Loss** is the share of samples with no reply.
- **Spikes/min** counts jumps well above the usual latency of that target. A spike is more than 10 ms and more than 50% above the median. Consecutive high samples count as one spike. During the first minute, the value is the number of spikes so far.

## Limits

- Many game servers and firewalls block ICMP ping. Such a host shows 100% loss even when the game works. Try another host in the same region.
- ICMP latency is not the same as in-game latency. Games use their own UDP or TCP traffic, and networks can treat ping differently.
- The app listens on `localhost` only, because it pings any host that you enter. Do not expose it to a network.
- One browser request is one run. If you reload or close the page, the run stops and its data is gone. The host list and duration stay in the browser.

## License

This project uses the [MIT License](LICENSE).
