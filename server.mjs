import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { randomBytes, createHash } from 'node:crypto';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { validateIdentity } from './src/domain.mjs';

const app = express();
app.disable('x-powered-by');
const port = Number(process.env.PORT || 8081);
const cluster = process.env.SOLANA_CLUSTER || 'devnet';
if (!['devnet','mainnet-beta'].includes(cluster)) throw Error('Unsupported SOLANA_CLUSTER');
const enabled = process.env.ENABLE_SUBMISSIONS === 'true' && (cluster === 'devnet' || process.env.ENABLE_MAINNET === 'true');
const rpc = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const origin = (process.env.PUBLIC_ORIGIN || '').replace(/\/$/, '');
if(origin && new URL(origin).protocol !== 'https:') throw Error('PUBLIC_ORIGIN must use HTTPS');
const dataDir = path.resolve(process.env.DATA_DIR || './data');
await mkdir(dataDir, {recursive:true});
app.use(express.json({limit:'3mb'}));
app.use('/api', rateLimit({windowMs:60_000,limit:180,standardHeaders:'draft-8',legacyHeaders:false}));
app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');next();});
app.get('/api/config',(_,res)=>res.json({cluster,enabled,metadataHosting:!!origin,platformId:process.env.LAUNCH_PLATFORM_ID || null}));
app.get('/healthz',(_,res)=>res.json({status:'ok',cluster,submissionsEnabled:enabled}));
const rpcMethods = new Set(['getGenesisHash','getVersion','getSlot','getEpochInfo','getBlockHeight','getLatestBlockhash','isBlockhashValid','getBalance','getAccountInfo','getMultipleAccounts','getTokenAccountsByOwner','getTokenAccountBalance','getTokenSupply','getMinimumBalanceForRentExemption','getFeeForMessage','simulateTransaction','sendTransaction','getSignatureStatuses','getTransaction','getRecentPrioritizationFees']);
app.post('/api/rpc', async(req,res)=>{
  try {
    const body=req.body;
    if(!body || Array.isArray(body) || body.jsonrpc!=='2.0' || !rpcMethods.has(body.method))return res.status(400).json({error:'RPC method not allowed'});
    if(body.method==='sendTransaction'){
      if(!enabled)return res.status(403).json({error:'Transaction submission is disabled on this deployment.'});
      const check=await fetch(rpc,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getGenesisHash'}),signal:AbortSignal.timeout(10000)});
      const hash=(await check.json()).result;
      const expected=cluster==='devnet'?'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG':'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
      if(hash!==expected)return res.status(503).json({error:'RPC network mismatch. Submission blocked.'});
    }
    const response=await fetch(rpc,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25_000)});
    const json=await response.json();res.status(response.status).json(json);
  } catch {res.status(502).json({error:'RPC unavailable. Try again shortly.'});}
});
const challenges = new Map();
app.post('/api/metadata/challenge',rateLimit({windowMs:60_000,limit:10}), (req,res)=>{
  if(!origin)return res.status(503).json({error:'Public metadata hosting is not configured. Use an existing metadata URL.'});
  try {if(bs58.decode(req.body.wallet).length!==32)throw Error();}catch{return res.status(400).json({error:'Invalid wallet'});}
  const nonce=randomBytes(24).toString('hex');
  const message=`ABRACADABRA metadata upload\nOrigin: ${origin}\nWallet: ${req.body.wallet}\nNonce: ${nonce}\nExpires: ${Date.now()+300000}\nThis signature uploads token artwork and metadata. It does not authorize a transaction.`;
  challenges.set(nonce,{wallet:req.body.wallet,message,expiry:Date.now()+300000});
  res.json({nonce,message});
});
setInterval(()=>{for(const [key,value] of challenges)if(value.expiry<Date.now())challenges.delete(key);},60000).unref();
app.post('/api/metadata',rateLimit({windowMs:60_000,limit:5}),async(req,res)=>{
  try {
    if(!origin)throw Error('Metadata hosting is not configured.');
    const {nonce,signature,image}=req.body;const challenge=challenges.get(nonce);challenges.delete(nonce);
    if(!challenge || challenge.expiry<Date.now())throw Error('Upload authorization expired.');
    if(!nacl.sign.detached.verify(Buffer.from(challenge.message),bs58.decode(signature),bs58.decode(challenge.wallet)))throw Error('Invalid wallet signature.');
    const identity=validateIdentity(req.body);
    if(typeof image!=='string'||image.length>2800000)throw Error('Image must be smaller than 2 MB.');
    const match=image.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);if(!match)throw Error('Choose PNG, JPEG, or WebP artwork.');
    const bytes=Buffer.from(match[2],'base64');if(bytes.length>2*1024*1024)throw Error('Image too large.');
    const valid=match[1]==='png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):match[1]==='jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
    if(!valid)throw Error('Image content does not match its type.');
    const imgId=createHash('sha256').update(bytes).digest('hex')+'.'+match[1];
    await writeFile(path.join(dataDir,imgId),bytes,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
    const metadata={...identity,image:`${origin}/media/${imgId}`,properties:{category:'image',files:[{uri:`${origin}/media/${imgId}`,type:`image/${match[1]}`}]}};
    const json=JSON.stringify(metadata);const id=createHash('sha256').update(json).digest('hex')+'.json';
    await writeFile(path.join(dataDir,id),json,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
    res.json({uri:`${origin}/media/${id}`,metadata});
  }catch(e){res.status(400).json({error:e.message || 'Upload failed'});}
});
app.use('/media',express.static(dataDir,{immutable:true,maxAge:'1y',dotfiles:'deny',index:false}));
app.use(express.static('dist'));
app.get('/',async(_,res)=>{try{await stat('dist/index.html');res.sendFile(path.resolve('dist/index.html'));}catch{res.status(503).send('Run npm run build first.');}});
app.use((err,req,res,next)=>res.status(400).json({error:'Invalid request'}));
app.listen(port,process.env.HOST||'127.0.0.1',()=>console.log(`ABRACADABRA: http://127.0.0.1:${port} (${cluster}; submissions ${enabled?'enabled':'disabled'})`));
