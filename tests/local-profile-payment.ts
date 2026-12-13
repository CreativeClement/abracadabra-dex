/** Run against a disposable local validator with its built-in faucet only. */
import assert from "node:assert/strict";
import { Connection, Keypair, PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { payment, validPayment, type Order } from "../src/lib/server/checkout";
import { genesis } from "../src/lib/server/mint";

async function run() {
  const localhost = "http://127.0.0.1:18931";
  const connection = new Connection(localhost, "confirmed");
  const network = await connection.getGenesisHash();
  if (Object.values(genesis).includes(network) || !(await connection.getVersion())["solana-core"])
    throw Error("Expected the local test validator");
  const payer = Keypair.generate();
  const treasury = Keypair.generate().publicKey;
  const airdrop = await connection.requestAirdrop(payer.publicKey,LAMPORTS_PER_SOL);
  await connection.confirmTransaction(airdrop,"confirmed");
  const now = Date.now();
  const order: Order = {
    network: "devnet", editor:payer.publicKey.toBase58(), recipient:treasury.toBase58(), mint:PublicKey.unique().toBase58(),
    reference:Keypair.generate().publicKey.toBase58(), amount:"150000000", method:"SOL", slot:await connection.getSlot(),
    blockhash:(await connection.getLatestBlockhash()).blockhash, digest:"local transfer test only", issued:now, expires:now+90000,
  };
  const tx=payment(order);
  tx.sign(payer);
  const signature = await connection.sendRawTransaction(tx.serialize(),{preflightCommitment:"confirmed"});
  assert.equal((await connection.confirmTransaction(signature,"finalized")).value.err,null);
  const result = await connection.getTransaction(signature,{commitment:"finalized",maxSupportedTransactionVersion:0});
  assert.ok(validPayment(order,signature,result));
  assert.equal(await connection.getBalance(treasury,"finalized"),Number(order.amount));
  console.log(JSON.stringify({validator:localhost,network,signature,amount:order.amount,finalized:true}));
}
run().catch(e=>{console.error(e);process.exitCode=1});
