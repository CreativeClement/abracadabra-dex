export function validateIdentity(input) {
  const name = String(input.name || '').trim();
  const symbol = String(input.symbol || '').trim().toUpperCase();
  const description = String(input.description || '').trim();
  if (!name || new TextEncoder().encode(name).length > 32) throw Error('Name must be 1–32 UTF-8 bytes.');
  if (!/^[A-Z0-9]{1,10}$/.test(symbol)) throw Error('Ticker must contain 1–10 letters or numbers.');
  if (description.length > 1000) throw Error('Description must be at most 1,000 characters.');
  return { name, symbol, description };
}
export function validateMetadataUri(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 200) throw Error('Use a public HTTPS metadata URL under 200 characters.');
  if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw Error('Metadata must be publicly accessible.');
  return url.href;
}
export function decimalUnits(value, decimals) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) throw Error('Invalid precision.');
  if (!/^\d+(\.\d+)?$/.test(value)) throw Error('Enter a positive decimal amount.');
  const [whole, fraction = ''] = value.split('.');
  if (fraction.length > decimals) throw Error(`Use at most ${decimals} decimal places.`);
  const amount = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0') || '0');
  if (amount <= 0n || amount > 18446744073709551615n) throw Error('Amount is outside the supported range.');
  return amount.toString();
}
export function formatUnits(value, decimals) {
  const raw = String(value);
  if (!/^\d+$/.test(raw) || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) throw Error('Invalid amount.');
  if (decimals === 0) return BigInt(raw).toString();
  const padded = raw.padStart(decimals + 1, '0');
  const whole = padded.slice(0, -decimals).replace(/^0+(?=\d)/, '');
  const fraction = padded.slice(-decimals).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}
export function explorer(path, cluster) { return `https://explorer.solana.com/${path}${cluster === 'devnet' ? '?cluster=devnet' : ''}`; }
export function transactionState(status) {
  if (!status) return 'pending';
  if (status.err) return 'failed';
  return ['confirmed','finalized'].includes(status.confirmationStatus) ? 'confirmed' : 'pending';
}
export function verifyTransactionSignatures(transaction, nacl) {
  const message = transaction.message.serialize();
  const required = transaction.message.header.numRequiredSignatures;
  if (transaction.signatures.length !== required) throw Error('Transaction is missing required signatures.');
  for (let i = 0; i < required; i++) {
    const signature = transaction.signatures[i];
    const key = transaction.message.staticAccountKeys[i];
    if (!key || !signature || !nacl.sign.detached.verify(message, signature, key.toBytes())) {
      throw Error('A required transaction signature is missing or invalid. Nothing was submitted.');
    }
  }
}
