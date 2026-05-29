import http from 'node:http';
import type { Client } from 'discord.js';

// Cloud Run services must listen on $PORT (default 8080). This bot has no inbound
// traffic of its own, so we expose a minimal health endpoint. It doubles as a
// liveness/readiness signal: 200 once the Discord gateway is connected, 503 while
// it's still starting up or reconnecting.
export function startHealthServer(client: Client): http.Server {
  const port = Number(process.env.PORT ?? 8080);

  const server = http.createServer((req, res) => {
    if (req.url === '/health' || req.url === '/') {
      const ready = client.isReady();
      res.writeHead(ready ? 200 : 503, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: ready ? 'ok' : 'starting',
          ws_ping_ms: client.ws.ping,
          guilds: client.guilds.cache.size,
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  server.listen(port, () => {
    console.log({ event: 'HEALTH_SERVER_LISTENING', port });
  });

  return server;
}
