# Latency

Ping up to 8 hosts at once for 5 minutes, or a duration you choose, and watch the latency of each one, live.

## Run the app

You need the .NET 11 SDK, Node.js, and pnpm.

```sh
dotnet run
```

Then open <http://localhost:5199>. The first build installs the web packages and builds the React app into `wwwroot/`. Later builds skip that step until a file in `web/` changes.

To change the length of a run, set **Duration** next to **Start**, from 10 to 3600 seconds. The browser remembers it.

## Run in dev mode

Start the API in one terminal and Vite in another:

```sh
dotnet run
pnpm -C web dev
```

Then open the URL that Vite prints. Vite forwards `/api` to port 5199.

To run the tests and the type check, use `pnpm -C web test` and `pnpm -C web typecheck`.

## How the app measures

- The server sends one ICMP echo (ping) to every host each second. A slow host does not delay the others.
- The server resolves each DNS name once, at the start of the run, and prefers IPv4.
- A reply that does not arrive in 1 second counts as lost. So does a ping error.
- Each latency is the whole number of milliseconds that the operating system reports. A fast local device can show 0 ms.
- **P95** is the nearest-rank 95th percentile. **Jitter** is the mean absolute difference between consecutive replies. **Loss** is the share of pings with no reply.

## Limits

- Many game servers and firewalls block ICMP ping. Such a host shows 100% loss even when the game works. Try another host in the same region.
- ICMP latency is not the same as in-game latency. Games use their own UDP or TCP traffic, and networks can treat ping differently.
- The app listens on `localhost` only, because it pings any host that you enter. Do not expose it to a network.
- One browser request is one run. If you reload or close the page, the run stops and its data is gone. The host list and duration stay in the browser.
