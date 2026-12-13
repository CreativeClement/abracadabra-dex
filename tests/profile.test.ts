import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { generateKeyPairSync, sign } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { Keypair, PublicKey, type VersionedTransactionResponse } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID, MINT_SIZE } from "@solana/spl-token";
import { DEVNET_PROGRAMS, WSOL_MINT, deriveGlobalConfigPda, deriveLaunchPoolPda, readDevnetConfig } from "@abracadabra/sdk";
import sharp from "sharp";
import { emptyDraft, linkError, formatUnits, totalUsd, artPrefix } from "../src/lib/profile";
import { inspectMint } from "../src/lib/server/mint";
import { recordProfile, type Query } from "../src/lib/server/receipts";
import { validateArt } from "../src/lib/server/art";
import { authenticated, challenge, checkedProfile, checkEditor, payment, seal, solLamports, validFreeSignature, validPayment, type Order } from "../src/lib/server/checkout";

const pk = () => Keypair.generate().publicKey;
const mint = pk();
const account = (owner:PublicKey,size:number) => ({owner, data:Buffer.alloc(size), lamports:1,executable:false,rentEpoch:0});
test("Devnet preflight checks the Anchor config header, treasury, pause, quote count and pool capacity",()=>{
  const config=account(DEVNET_PROGRAMS.core,336);
  const authority=new PublicKey("91ZosTY55m2LnEbMuVkoXxqvrnXVL6QPEorNFQaV85Dt");
  Buffer.from("95089ccaa0fcb0d9","hex").copy(config.data);
  authority.toBuffer().copy(config.data,8);authority.toBuffer().copy(config.data,40);
  DEVNET_PROGRAMS.router.toBuffer().copy(config.data,104);
  WSOL_MINT.toBuffer().copy(config.data,136);
  config.data.writeUInt32LE(10,292);
  config.data[300]=1;
  config.data[302]=deriveGlobalConfigPda(DEVNET_PROGRAMS.core)[1];
  assert.ok(readDevnetConfig(config).equals(authority));
  for (const [position,value] of [[0,1],[40,0],[104,0],[136,0],[288,10],[300,5],[301,1],[302,0]]) {
    const data=Buffer.from(config.data);data[position]=value;
    assert.throws(()=>readDevnetConfig({...config,data}));
  }
});
test("reject missing, non-mint, and uninitialized accounts and preserve exact token supply",()=>{
  for (const value of [null,account(pk(),82),account(TOKEN_PROGRAM_ID,165),account(TOKEN_2022_PROGRAM_ID,165),account(TOKEN_PROGRAM_ID,MINT_SIZE)])
    assert.throws(()=>inspectMint(mint,"devnet",42,[value]));
  const a=account(TOKEN_PROGRAM_ID,82);
  a.data.writeBigUInt64LE(18446744073709551615n,36);a.data[44]=6;a.data[45]=1;
  const info=inspectMint(mint,"devnet",42,[a]);
  assert.equal(formatUnits(info.supply,info.decimals),"18446744073709.551615");
  assert.equal(info.editor,null);
  assert.throws(()=>checkEditor(info,pk().toBase58()));
});
test("native creator eligibility requires the complete bound pool on Devnet",()=>{
  const a=account(TOKEN_2022_PROGRAM_ID,82);a.data[45]=1;
  const core = new PublicKey("75hEMbsdH1jpWE2XWGFZ3TUq6SwesDjXh44mJ9roti7z");
  const pool=account(core,640);
  Buffer.from("1d41bdd84381b33d","hex").copy(pool.data);
  const creator=pk();creator.toBuffer().copy(pool.data,8);mint.toBuffer().copy(pool.data,40);
  pool.data[635]=deriveLaunchPoolPda(mint,core)[1];
  const accounts=[a,null,{...account(pk(),0),executable:true},pool];
  const info=inspectMint(mint,"devnet",42,accounts);
  assert.equal(info.creator,creator.toBase58());
  checkEditor(info,creator.toBase58());
  assert.throws(()=>checkEditor(info,pk().toBase58()));
  assert.equal(inspectMint(mint,"mainnet-beta",42,accounts).creator,null);
  pool.data[40]^=1;
  assert.equal(inspectMint(mint,"devnet",42,accounts).creator,null);
});
test("strict media and link checks, including publication revalidation",async()=>{
  const png=await sharp({create:{width:300,height:100,channels:3,background:"blue"}}).png().toBuffer();
  await assert.rejects(validateArt(png,"logo"));
  await assert.rejects(validateArt(Buffer.from("not an image"),"banner"));
  await assert.rejects(validateArt(Buffer.alloc(2097153),"logo"));
  const banner=await validateArt(png,"banner");
  assert.ok(banner.startsWith(artPrefix));
  const draft={...emptyDraft,description:"Example",banner};
  const first=await checkedProfile(draft);
  assert.notEqual(first.digest,(await checkedProfile({...draft,description:"Changed"})).digest);
  await assert.rejects(checkedProfile({...draft,logo:banner}));
  await assert.rejects(checkedProfile({...draft,method:"ABRA"}));
  for(const url of ["http://site.com","https://name:pass@site.com","https://localhost","https://127.0.0.1","javascript:foo"])assert.ok(linkError("website",url));
  assert.ok(linkError("x","https://x.com.example.org/a"));
  assert.equal(linkError("x","https://x.com/example"),null);
});
const order:Order={network:"devnet",mint:mint.toBase58(),editor:pk().toBase58(),recipient:pk().toBase58(),digest:"abcd",
  reference:pk().toBase58(),method:"SOL",amount:"150000000",issued:1_000_000,expires:1_090_000,slot:5,blockhash:pk().toBase58()};
test("payment must match the complete quote, successful confirmation and time window",()=>{
  for(const method of ["SOL","USDC"] as const) {
    const o={...order,method};
    const tag=seal(o,"test-key");
    assert.ok(authenticated(o,tag,"test-key"));
    assert.ok(!authenticated({...o,digest:"new"},tag,"test-key"));
    const result = {slot:6,version:"legacy",blockTime:1020,meta:{err:null},transaction:{signatures:["fixture"],message:payment(o).compileMessage()}} as unknown as VersionedTransactionResponse;
    assert.ok(validPayment(o,"fixture",result));
    for(const key of ["recipient","amount","editor","blockhash","reference"])
      assert.ok(!validPayment({...o,[key]:key==="amount"?"1":pk().toBase58()},"fixture",result));
    assert.ok(!validPayment(o,"fixture",{...result,blockTime:1110}));
    assert.ok(!validPayment(o,"fixture",{...result,meta:null}));
    assert.ok(!validPayment(o,"fixture",{...result,meta:{...result.meta!,err:"AccountNotFound"}}));
    assert.ok(!validPayment(o,"wrong",result));
  }
});
test("free profile requires the exact signed creator message before expiry",()=>{
  const {publicKey,privateKey}=generateKeyPairSync("ed25519");
  const editor = new PublicKey(publicKey.export({type:"spki",format:"der"}).subarray(-32)).toBase58();
  const o:Order={...order,method:"FREE",editor,amount:"0",recipient:""};
  const signature=sign(null,Buffer.from(challenge(o)),privateKey).toString("base64");
  assert.ok(validFreeSignature(o,signature,o.issued));
  assert.ok(!validFreeSignature({...o,mint:pk().toBase58()},signature,o.issued));
  assert.ok(!validFreeSignature(o,signature,o.expires+1));
});
test("pricing includes only selected options and rejects stale or uncertain prices",()=>{
  assert.equal(totalUsd("ABRA",false,true,true),83);
  assert.equal(totalUsd("USDC",false,false,false),15);
  assert.equal(totalUsd("SOL",true,false,false),0);
  const feed={id:"ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",price:{price:"11000",expo:-2,conf:"1",publish_time:100}};
  assert.equal(solLamports(15,feed,110),136363637n);
  assert.throws(()=>solLamports(15,feed,170));
  assert.throws(()=>solLamports(15,{...feed,price:{...feed.price,conf:"1000"}},110));
});
test("PostgreSQL publishes once and preserves the latest profile on retries",async()=>{
  const db = new PGlite();
  try {
    await db.exec(await readFile("migrations/005_devnet_profiles.sql","utf8"));
    const query: Query = async (statement,args)=>(await db.query<Record<string,unknown>>(statement,args)).rows;
    const receipt={...order,signature:"original"};
    const profile={...emptyDraft,description:"Hello"};
    assert.equal(await recordProfile(query,receipt,profile),"published");
    assert.equal(await recordProfile(query,receipt,profile),"already-confirmed");
    await assert.rejects(recordProfile(query,{...receipt,reference:"other"},profile));
    assert.equal(await recordProfile(query,{...receipt,issued:999_000,signature:"past",reference:"past"},{...profile,description:"Stale"}),"superseded");
    const rows=await query("SELECT profile->>'description' AS description FROM abra_staging.profiles",[]);
    assert.deepEqual(rows,[{description:"Hello"}]);
  } finally { await db.close(); }
});
