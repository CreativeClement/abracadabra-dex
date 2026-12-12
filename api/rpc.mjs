import {previewConfig, rpcMethods, rpcUrl, setHeaders} from '../lib/vercel-config.mjs';

export default async function handler(req, res) {
  setHeaders(res);
  if (req.method !== 'POST') return res.status(405).json({error: 'Method not allowed'});
  const body = req.body;
  if (!body || Array.isArray(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return res.status(400).json({error: 'Invalid RPC request'});
  }
  if (body.method === 'sendTransaction') {
    return res.status(403).json({error: 'Transaction submission is disabled on this preview.'});
  }
  if (!rpcMethods.has(body.method)) return res.status(400).json({error: 'RPC method not allowed'});
  try {
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const json = await response.json();
    return res.status(response.status).json(json);
  } catch {
    return res.status(502).json({error: 'RPC unavailable. Try again shortly.'});
  }
}
