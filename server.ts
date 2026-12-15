import express, { Request as ExpressRequest, Response as ExpressResponse } from 'express';
import path from 'node:path';
import { handleApiRequest } from './src/apiRouter.js';

const publicDir = path.resolve(process.cwd(), 'public');
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(express.raw({ type: '*/*' }));

async function bridgeToWebRouter(req: ExpressRequest, res: ExpressResponse) {
  const protocol = req.protocol || 'http';
  const host = req.get('host') || `localhost:${PORT}`;
  const fullUrl = `${protocol}://${host}${req.originalUrl}`;

  const headers = new Headers();
  for (const [key, val] of Object.entries(req.headers)) {
    if (typeof val === 'string') {
      headers.set(key, val);
    } else if (Array.isArray(val)) {
      headers.set(key, val.join(', '));
    }
  }

  const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
  const rawBody =
    hasBody && Buffer.isBuffer(req.body) && req.body.length > 0 ? new Uint8Array(req.body) : undefined;

  const webReq = new Request(fullUrl, {
    method: req.method,
    headers,
    body: rawBody,
  });

  const webRes = await handleApiRequest(webReq, process.env);

  res.status(webRes.status);
  webRes.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });

  const bodyText = await webRes.text();
  res.send(bodyText);
}

app.all('/up', bridgeToWebRouter);
app.all('/api/{*rest}', bridgeToWebRouter);

app.get('/', (_req: ExpressRequest, res: ExpressResponse) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.use(express.static(publicDir));

if (!process.env.VERCEL) {
  app.listen(PORT, HOST, () => {
    console.log(`CookieShield Backend listening on http://${HOST}:${PORT}`);
  });
}

export default app;
