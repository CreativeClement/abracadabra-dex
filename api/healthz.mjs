import {previewConfig, setHeaders} from '../lib/vercel-config.mjs';

export default function handler(req, res) {
  setHeaders(res);
  if (req.method !== 'GET') return res.status(405).json({error: 'Method not allowed'});
  return res.status(200).json({status: 'ok', cluster: previewConfig.cluster, submissionsEnabled: false});
}
