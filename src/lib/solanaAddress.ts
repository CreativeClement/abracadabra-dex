const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function validAddress(value: string): boolean {
  if (typeof value !== "string" || value.length < 32 || value.length > 44) return false;

  // Every leading 1 encodes a zero byte that the integer conversion drops.
  let bytes = 0;
  while (value[bytes] === "1") bytes++;
  let number = 0n;
  for (const char of value) {
    const digit = BASE58.indexOf(char);
    if (digit < 0) return false;
    number = number * 58n + BigInt(digit);
  }
  while (number > 0n) {
    bytes++;
    number >>= 8n;
  }
  return bytes === 32;
}
