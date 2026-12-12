const cluster = process.env.SOLANA_CLUSTER || 'devnet';
if (!['devnet', 'mainnet-beta'].includes(cluster)) throw new Error('Unsupported SOLANA_CLUSTER');

// This Vercel deployment is a read-only preview until the funded LaunchLab
// buy/sell acceptance test passes. Its separate upload server needs durable storage.
export const previewConfig = Object.freeze({
  cluster,
  enabled: false,
  metadataHosting: false,
  platformId: process.env.LAUNCH_PLATFORM_ID || null,
});

export const rpcUrl = process.env.SOLANA_RPC_URL ||
  (cluster === 'devnet' ? 'https://api.devnet.solana.com' : 'https://api.mainnet-beta.solana.com');

export const rpcMethods = new Set([
  'getGenesisHash', 'getVersion', 'getSlot', 'getEpochInfo', 'getBlockHeight',
  'getLatestBlockhash', 'isBlockhashValid', 'getBalance', 'getAccountInfo',
  'getMultipleAccounts', 'getTokenAccountsByOwner', 'getTokenAccountBalance',
  'getTokenSupply', 'getMinimumBalanceForRentExemption', 'getFeeForMessage',
  'simulateTransaction', 'getSignatureStatuses', 'getTransaction',
  'getRecentPrioritizationFees',
]);

export function setHeaders(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}
