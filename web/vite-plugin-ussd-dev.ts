import type { IncomingMessage } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import type { GatewayInput } from '../api/_src/ussd';
import type { GatewayHttpResponse } from '../api/_src/respond-format';

const API_PATH = '/api/ussd';
const API_MODULE = fileURLToPath(new URL('../api/_src/ussd.ts', import.meta.url));

type ApiModule = {
  handleGatewayRequest: (input: GatewayInput) => GatewayHttpResponse;
};

async function readRawBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Dev-only middleware serving `/api/ussd` in-process through the same
 * `handleGatewayRequest` the Vercel function uses. No Vercel CLI, no env vars.
 */
export function ussdDevPlugin(): Plugin {
  return {
    name: 'ussd-dev-middleware',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0];
        if (pathname !== API_PATH) return next();

        try {
          // ssrLoadModule transpiles the TypeScript sources (api/_src and ussd-core) on the fly.
          const api = (await server.ssrLoadModule(API_MODULE)) as ApiModule;
          const rawBody = req.method === 'POST' ? await readRawBody(req) : '';
          const { status, headers, body } = api.handleGatewayRequest({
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
