import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

// Serves tests/fixtures/*.html on a random local port, so crawler tests never touch the internet.
export async function startFixtureServer() {
  const dir = fileURLToPath(new URL("../fixtures/", import.meta.url));
  const server = createServer(async (req, res) => {
    const name = (req.url ?? "/").split("?")[0].replace(/^\//, "") || "forms.html";
    if (!/^[\w-]+\.html$/.test(name)) return void res.writeHead(404).end();
    try {
      const body = await readFile(dir + name);
      res.writeHead(200, { "content-type": "text/html" }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    base: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
