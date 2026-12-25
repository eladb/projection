import { defineConfig, type Plugin } from 'vite';
import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Dev-server API that keeps presets as JSON files in ./presets, so they live with the project
 * (not in one browser's storage) and survive switching browser or address.
 *   GET    /api/presets          -> [{ name, file, savedAt }]
 *   GET    /api/presets/:file    -> preset JSON
 *   PUT    /api/presets/:file    -> save (body = preset JSON)
 *   DELETE /api/presets/:file
 */
function presetsApi(): Plugin {
  const dir = path.resolve('presets');
  const safe = (f: string) => /^[\w-]{1,80}$/.test(f);
  return {
    name: 'presets-api',
    configureServer(server) {
      server.middlewares.use('/api/presets', async (req, res) => {
        const send = (code: number, body: unknown) => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        try {
          await fs.mkdir(dir, { recursive: true });
          const file = decodeURIComponent((req.url ?? '/').split('?')[0].replace(/^\//, ''));
          if (!file && req.method === 'GET') {
            const names = (await fs.readdir(dir)).filter((n) => n.endsWith('.json'));
            const list = await Promise.all(names.map(async (n) => {
              try {
                const j = JSON.parse(await fs.readFile(path.join(dir, n), 'utf8'));
                return { file: n.slice(0, -5), name: j.name ?? n.slice(0, -5), savedAt: j.savedAt ?? null };
              } catch { return null; }
            }));
            return send(200, list.filter(Boolean).sort((a, b) => (b!.savedAt ?? '').localeCompare(a!.savedAt ?? '')));
          }
          if (!safe(file)) return send(400, { error: 'bad preset name' });
          const p = path.join(dir, `${file}.json`);
          if (req.method === 'GET') return send(200, JSON.parse(await fs.readFile(p, 'utf8')));
          if (req.method === 'DELETE') { await fs.rm(p, { force: true }); return send(200, { ok: true }); }
          if (req.method === 'PUT') {
            let body = '';
            for await (const chunk of req) body += chunk;
            if (body.length > 5_000_000) return send(413, { error: 'too large' });
            const json = JSON.parse(body);
            await fs.writeFile(p, JSON.stringify(json, null, 2));
            return send(200, { ok: true });
          }
          send(405, { error: 'method not allowed' });
        } catch (e) {
          send(500, { error: String(e) });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [presetsApi()],
  server: { port: 5173, host: '127.0.0.1', watch: { ignored: ['**/presets/**'] } },
  build: {
    rollupOptions: {
      input: { index: 'index.html', control: 'control.html', stage: 'stage.html' },
    },
  },
});
