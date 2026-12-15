import { handleApiRequest } from '../../src/apiRouter.js';

export async function onRequest(context: {
  request: Request;
  env?: Record<string, string | undefined>;
}): Promise<Response> {
  return handleApiRequest(context.request, context.env);
}
