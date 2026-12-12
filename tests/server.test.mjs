import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
test('wallet-authorized metadata uploads enforce signatures, expiry token and immutable files',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'abra-test-'));
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'18082',PUBLIC_ORIGIN:'https://launch.example',DATA_DIR:dir,SOLANA_CLUSTER:'devnet',ENABLE_SUBMISSIONS:'false'},stdio:['ignore','pipe','pipe'],windowsHide:true});
 try{
  await Promise.race([once(child.stdout,'data'),new Promise((_,reject)=>setTimeout(()=>reject(Error('Server did not start')),5000).unref())]);
  const post=(url,data)=>fetch('http://127.0.0.1:18082'+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const pair=nacl.sign.keyPair();const wallet=bs58.encode(pair.publicKey);
  const challenge=await(await post('/api/metadata/challenge',{wallet})).json();
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  const payload={nonce:challenge.nonce,signature:bs58.encode(nacl.sign.detached(Buffer.from(challenge.message),pair.secretKey)),name:'Test Coin',symbol:'TEST',description:'Metadata test',image};
  const response=await post('/api/metadata',payload);assert.equal(response.status,200);const result=await response.json();assert(result.uri.startsWith('https://launch.example/media/'));
  const metadata=await(await fetch('http://127.0.0.1:18082'+new URL(result.uri).pathname)).json();assert.equal(metadata.name,'Test Coin');
  assert.equal((await post('/api/metadata',payload)).status,400);
  const other=await(await post('/api/metadata/challenge',{wallet})).json();assert.equal((await post('/api/metadata',{...payload,nonce:other.nonce})).status,400);
  assert.equal((await post('/api/rpc',{jsonrpc:'2.0',id:1,method:'requestAirdrop',params:[]})).status,400);
  const health=await(await fetch('http://127.0.0.1:18082/healthz')).json();assert.equal(health.status,'ok');assert.equal(health.submissionsEnabled,false);
  const config=await(await fetch('http://127.0.0.1:18082/api/config')).json();assert.equal(config.enabled,false);
  assert.equal((await post('/api/rpc',{jsonrpc:'2.0',id:1,method:'sendTransaction',params:['ignored']})).status,403);
 }finally{child.kill();await once(child,'exit');await rm(dir,{recursive:true,force:true});}
});
