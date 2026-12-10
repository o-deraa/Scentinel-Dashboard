# LAN setup - letting a physical ESP32 reach the backend

Default run is **local only**: `--host 127.0.0.1`. That is deliberate. A device on
the LAN needs the host to listen on its LAN interface, and Windows needs an
inbound rule for the port. Nothing here should ever be exposed to the internet.

## 1. Find the host computer's LAN IPv4

Windows, in a terminal:

```
ipconfig
```

Read the adapter you actually use (Wi-Fi or Ethernet) and take **IPv4 Address**,
for example `192.168.1.23`. Ignore the `169.254.x.x` addresses (APIPA, meaning no
DHCP) and ignore adapters named "vEthernet" or "VirtualBox", which are not
reachable from the device.

Quick one-liner (git-bash / PowerShell):

```
ipconfig | grep -A5 "Wireless LAN adapter Wi-Fi" | grep "IPv4"
```

Verify from the same machine, with the backend running in LAN mode:

```
curl http://192.168.1.23:8010/api/v1/health
```

If that fails, the cause is almost always the firewall, not FastAPI.

## 2. Two configurations

| Mode | Bind | Use when |
|---|---|---|
| Local dev | `--host 127.0.0.1 --port 8010` | browser and simulator on the same PC |
| LAN integration | `--host 0.0.0.0 --port 8010` + firewall rule | the ESP32 posts telemetry over Wi-Fi |

LAN mode:

```
cd Scentinel-Dashboard/backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir . --host 0.0.0.0 --port 8010
```

`0.0.0.0` means "every interface on this machine". It does **not** open the
internet unless you also forward the port on the router. Do not do that.

## 3. Windows Firewall

The first bind usually raises a prompt. If it does not, or if the device still
cannot connect, add an inbound rule for TCP 8010, limited to the private profile:

PowerShell as administrator:

```
New-NetFirewallRule -DisplayName "Scentinel API 8010" -Direction Inbound `
  -Protocol TCP -LocalPort 8010 -Action Allow -Profile Private
```

Check it:

```
Get-NetFirewallRule -DisplayName "Scentinel API 8010" | Select-Object Enabled,Profile
```

Remove it when finished:

```
Remove-NetFirewallRule -DisplayName "Scentinel API 8010"
```

Symptoms and causes:

| Symptom | Likely cause |
|---|---|
| `curl localhost:8010` works, LAN IP fails | bound to 127.0.0.1, or firewall blocked |
| Device times out, browser on another machine works | firewall profile is Public; change the network to Private |
| Works for a while then stops | DHCP gave the host a new IP, or the device switched networks |
| 401 from the device | `X-Device-Key` does not match `SCENTINEL_DEVICE_KEY` |
| 409 on activate | model was trained on a different profile/mapping |

## 4. Configure the ESP32 target URL

The firmware does not do networking yet (P2 is pending), but the value belongs in
the built profile, not in source. When the HTTP client lands, it reads:

```json
"net": { "backend_url": "http://192.168.1.23:8010", "device_key_env": "SCENTINEL_DEVICE_KEY" }
```

For now, the simulator can be pointed anywhere:

```
.venv\Scripts\python.exe scripts/simulate.py --url http://192.168.1.23:8010 --count 5
```

Use the same URL from a second machine on the LAN to prove reachability before
touching firmware.

## 5. Frontend configuration

Local (default): the Vite dev server proxies `/api` to `127.0.0.1:8010`,
including the websocket (`ws: true`). No env vars needed.

LAN, browser opened on another machine:

```
cd frontend
VITE_API_BASE=http://192.168.1.23:8010/api/v1 \
VITE_WS_URL=ws://192.168.1.23:8010/api/v1/ws \
npm run dev -- --host
```

The backend must allow that origin:

```
SCENTINEL_CORS_ORIGINS=http://192.168.1.23:5173,http://localhost:5173
```

Never set `SCENTINEL_CORS_ORIGINS=*`; the list is explicit on purpose.

## 6. Safety rules

- No port forwarding, no tunnels, no public DNS. LAN only.
- The device key is required for ingest; keep it out of the repo and out of logs.
- The browser has no actuator route to call, because none exists.
- When you are done, close the firewall rule and stop the backend.
