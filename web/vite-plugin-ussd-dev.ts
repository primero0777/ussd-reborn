import type { IncomingMessage } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import type { GatewayInput } from '../api/_src/ussd';
import type { GatewayHttpResponse } from '../api/_src/respond-format';

const API_PATH = '/api/ussd';
const API_MODULE = fileURLToPath(new URL('../api/_src/ussd.ts', import.meta.url));

type ApiModule = {
  handleGatewayRequest: (input: GatewayInput) => Promise<GatewayHttpResponse>;
};

const ENV_FILE = fileURLToPath(new URL('../.env', import.meta.url));

/**
 * Loads the repository-root `.env` into `process.env` (server side only, no
 * `VITE_` prefix, so nothing reaches the client bundle). A missing or
 * unreadable file is ignored: no key means no AI client is injected.
 * Never logs file contents or values.
 */
function loadRootEnv(): void {
  try {
    process.loadEnvFile(ENV_FILE);
  } catch {
    // Absent or unreadable .env: continue without it.
  }
}

async function readRawBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Dev-only middleware serving `/api/ussd` in-process through the same
 * `handleGatewayRequest` the Vercel function uses. No Vercel CLI.
 */
export function ussdDevPlugin(): Plugin {
  return {
    name: 'ussd-dev-middleware',
    apply: 'serve',
    configureServer(server) {
      loadRootEnv();
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0];
        if (pathname !== API_PATH) return next();

        try {
          // ssrLoadModule transpiles the TypeScript sources (api/_src and ussd-core) on the fly.
          const api = (await server.ssrLoadModule(API_MODULE)) as ApiModule;
          const rawBody = req.method === 'POST' ? await readRawBody(req) : '';
          const { status, headers, body } = await api.handleGatewayRequest({
            method: req.method,
            contentType: req.headers['content-type'],
            rawBody,
          });
          res.statusCode = status;
          for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
          res.end(body);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}
