'use strict';

// Never forward tokens on redirects or print response bodies containing secrets.
async function requestJson(service, url, options = {}) {
  const response = await fetch(url, {
    ...options, redirect: 'error', signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`${service} returned HTTP ${response.status}`);
  const json = await response.json().catch(() => null);
  if (!json || typeof json !== 'object' || json.error || json.error_code || json.status >= 400) {
    const code = Number(json?.error_code || json?.status);
    throw new Error(`${service} rejected the request${code ? ' (' + code + ')' : ''}`);
  }
  return json;
}

module.exports = { requestJson };
