const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'content-encoding',
]);

function buildFastApiUrl(originalUrl, fastApiUrl) {
  const forwardedPath = originalUrl.replace(/^\/api\/data(?=\/|\?|$)/, '/api');
  return `${fastApiUrl}${forwardedPath}`;
}

function createDataProxy(config, requireAccessToken) {
  const handlers = [];
  if (requireAccessToken) handlers.push(requireAccessToken);
  handlers.push(async (request, response) => {
      const headers = {
        accept: request.get('accept') || '*/*',
      };
      if (request.accessToken) {
        headers.authorization = `Bearer ${request.accessToken}`;
      }
      const contentType = request.get('content-type');
      if (contentType) headers['content-type'] = contentType;

      const options = { method: request.method, headers };
      if (!['GET', 'HEAD'].includes(request.method)) {
        if (request.body !== undefined) {
          options.body = JSON.stringify(request.body);
        } else {
          options.body = request;
          options.duplex = 'half';
        }
      }

      try {
        const upstream = await fetch(buildFastApiUrl(request.originalUrl, config.fastApiUrl), options);
        upstream.headers.forEach((value, name) => {
          if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase())) {
            response.setHeader(name, value);
          }
        });
        response.status(upstream.status);
        response.end(Buffer.from(await upstream.arrayBuffer()));
      } catch (error) {
        console.error(
          'FastAPI upstream request failed:',
          error.cause?.code || error.code || error.name,
        );
        if (!response.headersSent) {
          response.status(502).json({
            error: 'upstream_unavailable',
            message: 'The business data service is unavailable',
          });
        }
      }
    });
  return handlers;
}

module.exports = { buildFastApiUrl, createDataProxy };
