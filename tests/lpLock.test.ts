import { test } from "node:test";
import assert from "node:assert/strict";
import { PublicKey, type AccountInfo } from "@solana/web3.js";
import { LockError, lockQuery, readLock } from "../src/lib/server/lpLock";

// Public account bytes captured together via finalized mainnet getMultipleAccounts.
// This fixture is used only in tests. The HTTP endpoint always checks RPC.
const slot = 481052385;
const snapshot = [
  {
    key: "8xtGW2DbBM8MXi2g8CZVuU763jh7kxfN8jEGGdQQ9D8g",
    owner: "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C",
    lamports: 5324400,
    data: "9+3j9dfD3kazIT+6i/nIf6keR4GWKMOD4AvqfpjHoD4DuhBpz8P286X9QNKqCVSBeX0Q14EHFg8JtnapGlhywuBrm+bhHkyEFUa/qyMnLh0HG13FH1P7t9sidb+TcEjveSFrflNUPbVgLwTeb+TjCngCtFDrqCdXWfxpafdBRycWKo7Bu0J/ZJ1f910umvYyZ4/hUytK7e+wieAUiTmm/mHYD45sJEn/o0YqoaRpmhTa5XCRCm/+xXYZiVIbONgPxEYsp8b6SfzG+nrzvtutOj1l82qryXQxsbvkwtL24OR8pgIDRS9dYQbd9uHudY/eGEJdvORszdq2GvxNg7kNJ/69+SjYoYv8Bt324ddloZPZy+FGzut5rBy0he1fWzeROoz1hX7/AKk0iHq4Fw7WJ+vujb8UFV+GUKf+rJb4q6iMkMopmTwDTv0ACQkGYubnPiQAAADUzL0BewIAABhGBAAAAAAA/mpPgcIBAABDEAYAAAAAAMo1jGkAAAAAWQQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
  },
  {
    key: "BbKt8hoFC6bkgKGKEjTFNDoeoVS1J7EqtWkhVngnrNuk",
    owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    lamports: 1461600,
    data: "AQAAAOsA2fWykrQhSsfQN7TW8GRQuWRgDfNzBSu16E8vjppn/uXnPiQAAAAJAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
  },
  {
    key: "2ms7HcYaRVnm38k7emAb5EzrkmWndxJoB4MNKt7XxMsL",
    owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    lamports: 2039280,
    data: "nV/3XS6a9jJnj+FTK0rt77CJ4BSJOab+YdgPjmwkSf8neoh79HQpDGESmmuq3GmXmMJigpHJJtJDNiTZp5pgGv7l5z4kAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  },
  {
    key: "CBEPx4VGzCzDYdyQtf9VfPrnx85BnxQH29pghfrifnei",
    owner: "LockrWmn6K5twhz3y9w1dQERbmgSaRkfnTeTKbpofwE",
    lamports: 2672640,
    data: "GQruxc/qSRa2/DbHHQAAAI4n5JcEAAAA7A8AAAAAAACM+w9DJAAAAJ3c9CsK9Fbm1wYAAAAAAABZBAAAAAAAAHZSuJZsZyoPdJvURJazRsL2OWPTFxr5P6hj7PH7eR39C7V9YLggNhasiII98YIbGGzv0kAVhOSSWQlXHF0y7Zul/UDSqglUgXl9ENeBBxYPCbZ2qRpYcsLga5vm4R5MhJ1f910umvYyZ4/hUytK7e+wieAUiTmm/mHYD45sJEn/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
  },
  {
    key: "nhzie5xwZs13S48sMeeHoUysFHBgVjQdJ4P8RSBBeqx",
    owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    lamports: 1461600,
    data: "AAAAACd6iHv0dCkMYRKaa6rcaZeYwmKCkckm0kM2JNmnmmAaAQAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
  },
];
const [pool, lp, vault, lock, key] = snapshot.map((a) => a.key);
const query = (s: string) => lockQuery(new URLSearchParams(s));
type Account = AccountInfo<Buffer>;

function fixture() {
  const accounts = snapshot.map((a) => ({
    owner: new PublicKey(a.owner),
    data: Buffer.from(a.data, "base64"),
    lamports: a.lamports,
    executable: false,
    rentEpoch: 0,
  }));
  const rpc: Parameters<typeof readLock>[0] = {
    async getAccountInfoAndContext(address, c) {
      assert.equal(c, "finalized");
      assert.equal(address.toBase58(), lock);
      return { context: { slot: slot - 1 }, value: accounts[3] };
    },
    async getMultipleAccountsInfoAndContext(keys, c) {
      assert.deepEqual(
        keys.map((k) => k.toBase58()),
        [pool, lp, vault, lock, key].slice(0, keys.length),
      );
      assert.deepEqual(c, {
        commitment: "finalized",
        minContextSlot: keys.length === 5 ? slot - 1 : undefined,
      });
      return { context: { slot }, value: accounts.slice(0, keys.length) };
    },
  };
  return { rpc, accounts };
}

test("a finalized mainnet lock and its fee key resolve to the same Raydium position", async () => {
  const { rpc } = fixture();
  for (const search of ["lock=" + lock, "key=" + key]) {
    const result = await readLock(rpc, query(search));
    assert.equal(result.slot, slot);
    assert.equal(result.lock, lock);
    assert.equal(result.key, key);
    assert.equal(result.pool, pool);
    assert.equal(result.lpMint, lp);
    assert.equal(result.vault, vault);
    assert.equal(result.lockedAmountRaw, "127896321206");
    assert.equal(result.claimedLpRaw, "19728181134");
    assert.equal(result.vaultAmountRaw, "155674207742");
    assert.equal(result.sharePct, 100);
    assert.equal(result.keySupply, "1");
    assert.equal(result.decimals, 9);
    assert.doesNotThrow(() => JSON.stringify(result));
  }
});

test("a pool-only balance cannot establish an individual position", async () => {
  const { rpc } = fixture();
  const r = await readLock(rpc, query("pool=" + pool));
  assert.equal(r.key, null);
  assert.equal(r.lockedAmountRaw, null);
  assert.equal(r.sharePct, 100);
  assert.match(r.limitation, /alone cannot prove/);
  const original = rpc.getMultipleAccountsInfoAndContext.bind(rpc);
  rpc.getMultipleAccountsInfoAndContext = async (keys, c) => {
    const result = await original(keys, c);
    result.value[2] = null;
    return result;
  };
  const absent = await readLock(rpc, query("pool=" + pool));
  assert.equal(absent.vaultExists, false);
  assert.equal(absent.vaultAmountRaw, "0");
  assert.equal(absent.sharePct, 0);
  await assert.rejects(readLock(rpc, query("lock=" + lock)), LockError);
});

test("unsupported, invalid, ambiguous and duplicate address parameters are rejected before RPC", () => {
  for (const search of [
    "",
    "pool=x",
    "pool=" + pool + "&key=" + key,
    "lock=" + lock + "&lock=" + lock,
    "nft=" + key,
    "key=" + "1".repeat(44),
  ])
    assert.throws(
      () => query(search),
      (e) => e instanceof LockError && e.status === 400,
    );
});

test("reject altered program owners, discriminator, pool and LP bindings, custody and NFT mint", async () => {
  for (let i = 0; i < 5; i++) {
    const { rpc, accounts } = fixture();
    accounts[i].owner = PublicKey.default;
    await assert.rejects(readLock(rpc, query("lock=" + lock)), LockError);
  }
  const changes: [number, (a: Account) => void][] = [
    [
      0,
      (a) => {
        a.data[0] ^= 1;
      },
    ],
    [
      0,
      (a) => {
        a.data[136] ^= 1;
      },
    ],
    [
      0,
      (a) => {
        a.data[330] = 8;
      },
    ],
    [
      1,
      (a) => {
        a.data[4] ^= 1;
      },
    ],
    [
      1,
      (a) => {
        a.data[45] = 0;
      },
    ],
    [
      2,
      (a) => {
        a.data[0] ^= 1;
      },
    ],
    [
      2,
      (a) => {
        a.data[32] ^= 1;
      },
    ],
    [
      2,
      (a) => {
        a.data[108] = 2;
      },
    ],
    [
      2,
      (a) => {
        a.data.writeBigUInt64LE(1n, 64);
      },
    ],
    [
      2,
      (a) => {
        a.data.writeBigUInt64LE(2n ** 64n - 1n, 64);
      },
    ],
    [
      3,
      (a) => {
        a.data[0] ^= 1;
      },
    ],
    [
      3,
      (a) => {
        a.data[96] ^= 1;
      },
    ],
    [
      3,
      (a) => {
        a.data[160] ^= 1;
      },
    ],
    [
      3,
      (a) => {
        a.data = a.data.subarray(0, 128);
      },
    ],
    [
      4,
      (a) => {
        a.data[44] = 1;
      },
    ],
    [
      4,
      (a) => {
        a.data.writeBigUInt64LE(2n, 36);
      },
    ],
  ];
  for (const [i, change] of changes) {
    const { rpc, accounts } = fixture();
    change(accounts[i]);
    await assert.rejects(readLock(rpc, query("lock=" + lock)), LockError);
  }
});

test("the final snapshot must include the same binding and be at least as recent as discovery", async () => {
  for (const altered of [false, true]) {
    const { rpc } = fixture();
    const original = rpc.getMultipleAccountsInfoAndContext.bind(rpc);
    rpc.getMultipleAccountsInfoAndContext = async (keys, c) => {
      const result = await original(keys, c);
      if (altered) result.value[3]!.data[64] ^= 1;
      else result.context.slot = slot - 2;
      return result;
    };
    await assert.rejects(readLock(rpc, query("lock=" + lock)), altered ? LockError : /Incomplete/);
  }
});
