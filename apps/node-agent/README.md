# WoLy Node Agent

> Part of the [woly-server](../../README.md) monorepo. Per-LAN Wake-on-LAN agent with automatic network discovery.

## Features

- Automatic network discovery via ARP scanning with DNS/NetBIOS hostname resolution
- Wake-on-LAN magic packet sending
- Dual status tracking — `status` (ARP-based, reliable) and `pingResponsive` (ICMP, diagnostic)
- Standalone or agent mode (connects to C&C backend via WebSocket)
- Rate limiting, input validation, CORS, Helmet security headers
- Interactive Swagger API docs at `/api-docs`
- Structured Winston logging with file rotation
- 240+ tests with 80%+ coverage

## Quick Start

### Prerequisites

- Node.js 24, 25, or 26 (root `.nvmrc` pins the baseline local runtime)
- npm 10+

### From monorepo root

```bash
npm install
cp apps/node-agent/.env.example apps/node-agent/.env
npm run dev:node-agent
```

### Standalone development

```bash
cd apps/node-agent
npm run dev
```

## Testing

240+ tests with enforced coverage thresholds (50% branches/functions/lines/statements).

```bash
npm test                 # All tests
npm run test:coverage    # With coverage report
npm run test:watch       # Watch mode
npm run test:unit        # Unit tests only
npm run test:integration # Integration tests only
npm run test:ci          # CI mode
npm run typecheck        # Type-check without emitting
```

**Test organization:**

- Unit tests: `src/**/__tests__/*.unit.test.ts` (alongside source)
- Integration tests: `src/__tests__/*.integration.test.ts`

## Host Status Fields

Hosts have two separate status indicators:

### `status` (awake/asleep)

- **Source**: ARP network discovery
- **Meaning**: If a device responds to ARP, it's on the network and awake
- **Reliability**: Very reliable - ARP responses mean the device is active

### `pingResponsive` (1/0/null)

- **Source**: ICMP ping test
- **Values**:
  - `1` - Host responds to ping
  - `0` - Host doesn't respond to ping (may still be awake due to firewall)
  - `null` - Not yet tested
- **Meaning**: Additional diagnostic information about network reachability
- **Note**: Many devices block ping for security, so `pingResponsive: 0` doesn't mean the host is asleep

**Recommended interpretation**: Use `status` for determining if a device is awake. Use `pingResponsive` for network diagnostics and troubleshooting.

## Security

Dependency/security tracking notes and mitigation strategy are documented in [`SECURITY.md`](./SECURITY.md).

## API Documentation

### Interactive Documentation

Visit **http://localhost:8082/api-docs** for interactive Swagger UI documentation with:

- Complete endpoint descriptions
- Request/response schemas
- Try-it-out functionality
- Example payloads

### Quick Reference

#### Health Check

```bash
GET /health
```

**Response:**

```json
{
  "uptime": 73.876685,
  "timestamp": 1763544894939,
  "status": "ok",
  "environment": "development",
  "build": {
    "version": "0.0.1",
    "protocolVersion": "1.0.0"
  },
  "agent": {
    "mode": "agent",
    "authMode": "session-token",
    "connected": true
  },
  "checks": {
    "database": "healthy",
    "networkScan": "idle"
  },
  "telemetry": {
    "reconnect": {
      "scheduled": 0,
      "failed": 0
    },
    "auth": {
      "expired": 0,
      "revoked": 0,
      "unavailable": 0
    },
    "protocol": {
      "inboundValidationFailures": 0,
      "outboundValidationFailures": 0,
      "unsupported": 0,
      "errors": 0
    }
  }
}
```

#### Get All Hosts

```bash
GET /hosts
```

**Response:**

```json
{
  "hosts": [
    {
      "name": "PHANTOM-MBP",
      "mac": "80:6D:97:60:39:08",
      "ip": "192.168.1.147",
      "status": "awake",
      "lastSeen": "2025-11-19 09:24:30",
      "discovered": 1,
      "pingResponsive": 1
    }
  ],
  "scanInProgress": false,
  "lastScanTime": "2025-11-19T09:24:30.000Z"
}
```

#### Get Single Host

```bash
GET /hosts/:name
```

**Example:**

```bash
curl http://localhost:8082/hosts/PHANTOM-MBP
```

#### Wake Up Host

```bash
POST /hosts/wakeup/:name
```

**Example:**

```bash
curl -X POST http://localhost:8082/hosts/wakeup/PHANTOM-MBP
```

**Response:**

```json
{
  "success": true,
  "name": "PHANTOM-MBP",
  "mac": "80:6D:97:60:39:08",
  "message": "Wake-on-LAN packet sent"
}
```

#### Trigger Network Scan

```bash
POST /hosts/scan
```

**Rate Limited:** 5 requests per minute

**Example:**

```bash
curl -X POST http://localhost:8082/hosts/scan
```

#### Add Host Manually

```bash
POST /hosts
Content-Type: application/json

{
  "name": "MY-DEVICE",
  "mac": "AA:BB:CC:DD:EE:FF",
  "ip": "192.168.1.100"
}
```

**Example:**

```bash
curl -X POST http://localhost:8082/hosts \
  -H "Content-Type: application/json" \
  -d '{"name":"MY-DEVICE","mac":"AA:BB:CC:DD:EE:FF","ip":"192.168.1.100"}'
```

#### Get MAC Vendor

```bash
GET /hosts/mac-vendor/:mac
```

**Example:**

```bash
curl http://localhost:8082/hosts/mac-vendor/80:6D:97:60:39:08
```

**Response:**

```json
{
  "mac": "80:6D:97:60:39:08",
  "vendor": "Apple, Inc.",
  "source": "macvendors.com (cached)"
}
```

## Configuration

Configuration is managed via environment variables. Create a `.env` file:

```env
# Server Configuration
PORT=8082
HOST=0.0.0.0
NODE_ENV=development

# Database
DB_PATH=./db/woly.db

# Network Discovery
SCAN_INTERVAL=300000    # 5 minutes
SCAN_DELAY=5000         # 5 seconds initial delay
PING_TIMEOUT=2000       # 2 seconds
USE_PING_VALIDATION=false  # Use ping to validate awake status (default: false, ARP is sufficient)
# Note: ARP discovery means a host is responding on the network (awake)
# Ping validation is optional but may fail even for awake hosts due to firewalls
# With validation disabled, scans do not ping discovered hosts and pingResponsive stays null
# With validation enabled, ping results drive awake/asleep status and pingResponsive

# Caching
MAC_VENDOR_TTL=86400000        # 24 hours
MAC_VENDOR_RATE_LIMIT=1000     # 1 second between API calls

# CORS
CORS_ORIGINS=http://localhost:19000,http://192.168.1.228:8082

# Logging
LOG_LEVEL=info          # error, warn, info, http, debug

# Agent mode + tunnel dispatch
NODE_MODE=agent
CNC_URL=wss://cnc.example.com
NODE_ID=home-office-node
NODE_LOCATION=Home Office
NODE_AUTH_TOKEN=replace-with-cnc-node-token
TUNNEL_MODE=direct      # "direct" or "cloudflare"
CLOUDFLARE_TUNNEL_URL=  # required when TUNNEL_MODE=cloudflare
CLOUDFLARE_TUNNEL_TOKEN=# required when TUNNEL_MODE=cloudflare
NODE_PUBLIC_URL=        # optional override for non-cloudflare public URLs
```

### Reserved hosts when ARP is empty

Leave `WOL_RESERVED_HOSTS` unset to disable this fallback. For a known host with
a fixed address or DHCP reservation, set the following in the agent's `.env`
and restart the agent. Substitute the host's saved primary MAC and IPv4 address.

```bash
WOL_RESERVED_HOSTS='[{"mac":"02:00:00:00:00:01","ip":"192.0.2.10"}]'
```

Only an empty ARP result triggers these individual pings, even when
`USE_PING_VALIDATION=false`. The agent skips missing or mismatched records.
A reply refreshes `lastSeen` and reports the host awake. A failed ping leaves
the saved status and timestamp unchanged. The agent reports the host asleep
only after the usual `NODE_HOST_STALE_AFTER_MS` threshold (15 minutes by default).
Ping cannot establish MAC identity,
so remove a reservation before reassigning its IP. Use unique addresses and
six two-digit MAC octets separated by colons or hyphens. Invalid entries stop
startup. Loopback, multicast, reserved class E and addresses ending in `.255`
are excluded.

### Cloudflare Tunnel Setup (Zero Port-Forwarding)

Use this when you want C&C command routing through a Cloudflare public endpoint for the node-agent.

1. Create/authenticate a Cloudflare Tunnel for the node-agent service (`http://localhost:8082`).
2. Configure node-agent:

```env
NODE_MODE=agent
TUNNEL_MODE=cloudflare
CLOUDFLARE_TUNNEL_URL=https://<your-tunnel-hostname>
CLOUDFLARE_TUNNEL_TOKEN=<your-cloudflare-tunnel-token>
```

3. Keep `NODE_AUTH_TOKEN` aligned with C&C `NODE_AUTH_TOKENS`.
4. Start `cloudflared` with your tunnel token.
5. Start node-agent and verify registration in C&C (`GET /api/nodes` should show `publicUrl`).

When tunnel dispatch fails or is unavailable, C&C falls back to the direct WebSocket path automatically.

## Security Features

### API Authentication (Optional)

**NEW**: Optional API key authentication for `/hosts/*` endpoints.

- **Enable**: Set `NODE_API_KEY` environment variable
- **Disable**: Leave `NODE_API_KEY` unset (default - standalone mode)
- **Header Format**: `Authorization: Bearer <your-api-key>`
- **Protected Endpoints**: All `/hosts/*` routes when enabled
- **Public Endpoints**: `/health` (always accessible)

**Example Usage**:

```bash
# Request without authentication (fails when NODE_API_KEY is set)
curl http://localhost:8082/hosts
# Response: 401 Unauthorized

# Request with authentication
curl -H "Authorization: Bearer your-api-key" http://localhost:8082/hosts
# Response: 200 OK with hosts list

# Health check (always public)
curl http://localhost:8082/health
# Response: 200 OK (no auth required)
```

**Security Features**:

- Constant-time key comparison (prevents timing attacks)
- Flexible whitespace handling per HTTP spec
- Case-sensitive validation
- Descriptive error messages

**Recommendation**: Enable for deployments exposed beyond local network.

### Rate Limiting

- **General API**: 100 requests per 15 minutes per IP
- **Network Scans**: 5 requests per minute per IP
- **Wake Requests**: 20 requests per minute per IP

Rate limit information is returned in response headers:

- `RateLimit-Limit`: Maximum requests per window
- `RateLimit-Remaining`: Requests remaining
- `RateLimit-Reset`: Seconds until reset

### Input Validation

All endpoints validate input using Joi schemas:

- MAC address format: `XX:XX:XX:XX:XX:XX` or `XX-XX-XX-XX-XX-XX`
- IP address format: Valid IPv4/IPv6
- Hostname: 1-255 characters

### Security Headers

Helmet.js provides security headers:

- Content Security Policy
- X-Frame-Options
- X-Content-Type-Options
- Referrer-Policy

### CORS

Configurable CORS origins via environment variable.

## Error Handling

All errors follow a standardized format:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "MAC address must be in format XX:XX:XX:XX:XX:XX",
    "statusCode": 400,
    "timestamp": "2025-11-19T09:35:06.541Z",
    "path": "/hosts/mac-vendor/INVALID"
  }
}
```

### Common Error Codes

- `VALIDATION_ERROR` (400) - Invalid input
- `NOT_FOUND` (404) - Resource not found
- `INTERNAL_ERROR` (500) - Server error

## Docker Deployment

### Build Image

```bash
docker build -f apps/node-agent/Dockerfile -t woly-node-agent:latest .
```

### Run Container

```bash
docker run -d \
  --name woly-backend \
  --net host \
  -v $(pwd)/apps/node-agent/db:/data \
  -v $(pwd)/apps/node-agent/logs:/app/logs \
  -e NODE_ENV=production \
  -e DB_PATH=/data/woly.db \
  woly-node-agent:latest
```

### Docker Compose

```bash
docker compose -f apps/node-agent/docker-compose.yml up -d
```

**Note:** Host networking mode is required for ARP scanning.

## Logging

Winston-based structured logging with levels:

- `error`: Error messages (logged to `logs/error.log`)
- `warn`: Warnings
- `info`: General information
- `http`: HTTP requests
- `debug`: Detailed debugging

Logs are written to:

- Console (colored output in development)
- `logs/combined.log` (all levels)
- `logs/error.log` (errors only)

## Project Structure

```
apps/node-agent/
├── src/
│   ├── app.ts                 # Express app + initialization
│   ├── types.ts               # Local TypeScript types
│   ├── swagger.ts             # OpenAPI/Swagger config
│   ├── config/                # Environment configuration
│   ├── controllers/           # Request handlers
│   ├── middleware/            # Error handling, rate limiting, validation
│   ├── routes/                # Route definitions
│   ├── services/              # Business logic (hostDatabase, networkDiscovery, agent)
│   ├── utils/                 # Logger
│   └── validators/            # Joi schemas
├── types/                     # Ambient .d.ts for untyped packages
├── jest.config.js
├── tsconfig.json              # Extends ../../tsconfig.base.json
└── Dockerfile
```

## Documentation

- [Compatibility Matrix](docs/compatibility.md) — Node ↔ C&C version compatibility
- [Architecture Plan](ARCHITECTURE_PLAN.md) — Multi-phase evolution roadmap
- [Implementation Checklist](IMPLEMENTATION_CHECKLIST.md) — Progress tracking
- [Security](SECURITY.md) — Security considerations and practices
- [Dependency Remediation Plan](docs/security/dependency-remediation-plan.md) — Dependency audit policy and exceptions
- [Testing](TESTING.md) — Testing strategy and guidelines
- [Runbook: Reconnect/Auth Loop](docs/runbooks/reconnect-auth-loop.md)
- [Runbook: Protocol Validation Failures](docs/runbooks/protocol-validation-failures.md)
- [Rollout Policy: Canary to Staged](docs/runbooks/rollout-canary-staged.md)

### Architecture Decision Records (ADRs)

- [ADR 0001: Node Auth Token Transport](docs/adr/0001-node-auth-token-transport.md)
- [ADR 0002: Shared Protocol Package](docs/adr/0002-shared-protocol-package.md)
- [ADR 0003: Command Reliability and Idempotency](docs/adr/0003-command-reliability-and-idempotency.md)

## License

Apache License 2.0 (see `LICENSE` in the repo root).
