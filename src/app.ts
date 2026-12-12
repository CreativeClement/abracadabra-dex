import { Connection, Keypair, PublicKey, VersionedTransaction } from '@solana/web3.js';
import { NATIVE_MINT, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { Raydium, TxVersion, LAUNCHPAD_PROGRAM, LAUNCHPAD_PLATFORM, DEVNET_PROGRAM_ID, LaunchpadConfig, PlatformConfig, getPdaLaunchpadConfigId, getPdaLaunchpadPoolId } from '@raydium-io/raydium-sdk-v2';
import BN from 'bn.js';
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { validateIdentity, validateMetadataUri, decimalUnits, formatUnits, explorer, transactionState, verifyTransactionSignatures } from './domain.mjs';

type Provider = { publicKey:PublicKey|null; connect:()=>Promise<unknown>; disconnect?:()=>Promise<void>; signTransaction:(tx:VersionedTransaction)=>Promise<VersionedTransaction>; signMessage?:(bytes:Uint8Array,encoding?:string)=>Promise<{signature:Uint8Array}|Uint8Array>; on?:(event:string,fn:()=>void)=>void; };
type Config = {cluster:'devnet'|'mainnet-beta';enabled:boolean;metadataHosting:boolean;platformId:string|null};
type Receipt = {signature:string;mint:string;pool:string;owner:string;cluster:string;kind:string;status:string;time:number;blockhash?:string};
type Prepared = {transactions:VersionedTransaction[];mint:string;pool:string;kind:string;owner:string;created:number};
const $ = <T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const input=(id:string)=>$(id) as HTMLInputElement;
const text=(id:string,value:string)=>{$(id).textContent=value;};
const status=(message:string,error=false)=>{$('status').textContent=message;$('status').classList.toggle('error',error);};
const button=(id:string)=>$(id) as HTMLButtonElement;
const dialog=$<HTMLDialogElement>('review');
let config:Config;
let connection:Connection;
let wallet:Provider|undefined;
let sdk:Raydium|undefined;
let prepared:Prepared|undefined;
let currentPool:Awaited<ReturnType<Raydium['launchpad']['getRpcPoolInfo']>>|undefined;
let currentMint:string|undefined;
let busy=false;
let artUrl:string|undefined;
const JOURNAL='abracadabra.transactions.v1';
let receipts:Receipt[]=[];
try {const stored=JSON.parse(localStorage.getItem(JOURNAL)||'[]');if(Array.isArray(stored))receipts=stored.filter((r:any)=>typeof r.signature==='string'&&typeof r.mint==='string'&&typeof r.owner==='string'&&typeof r.cluster==='string'&&Number.isFinite(r.time)).slice(0,300);}catch{status('Saved activity could not be read. Check your wallet history before retrying any transaction.',true);}
function persistReceipts(){localStorage.setItem(JOURNAL,JSON.stringify(receipts));}
function program(){return config.cluster==='devnet'?DEVNET_PROGRAM_ID.LAUNCHPAD_PROGRAM:LAUNCHPAD_PROGRAM;}
function platform(){return config.platformId?new PublicKey(config.platformId):config.cluster==='devnet'?DEVNET_PROGRAM_ID.LAUNCHPAD_PLATFORM:LAUNCHPAD_PLATFORM;}
function owner(){if(!wallet?.publicKey)throw Error('Connect your Solana wallet first.');return wallet.publicKey;}
async function task(fn:()=>Promise<void>){if(busy)return;busy=true;document.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=true);try{await fn();}catch(e){status(e instanceof Error?e.message:String(e),true);}finally{busy=false;document.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=false);button('sign').disabled=!input('acknowledge').checked||!prepared;applyReleaseGate();}}
function applyReleaseGate(){if(!config?.enabled){button('prepare-launch').disabled=true;button('prepare-trade').disabled=true;button('sign').disabled=true;}}
function switchTab(tab:string){for(const id of ['launch','trade','activity'])$(id).hidden=id!==tab;document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));if(tab==='activity')renderActivity();}
document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab!)));
function resetWallet(){sdk=undefined;prepared=undefined;currentPool=undefined;currentMint=undefined;dialog.close();text('connect',wallet?.publicKey?`${wallet.publicKey.toBase58().slice(0,4)}…${wallet.publicKey.toBase58().slice(-4)}`:'Connect wallet');renderActivity();}
button('connect').onclick=()=>task(async()=>{
  if(wallet?.publicKey){await wallet.disconnect?.();wallet=undefined;resetWallet();return;}
  const w=window as any;
  const selected=input('wallet-provider').value;
  const provider=selected==='Phantom'?w.phantom?.solana:selected==='Solflare'?w.solflare:w.backpack?.solana;
  if(!provider?.connect || !provider.signTransaction)throw Error(`Open this app in a browser with ${selected} installed, or its mobile wallet browser.`);
  wallet=provider;await wallet!.connect();owner();wallet!.on?.('accountChanged',resetWallet);wallet!.on?.('disconnect',()=>{wallet=undefined;resetWallet();});resetWallet();
  const balance=await connection.getBalance(owner());status(`Wallet connected · ${(balance/1e9).toFixed(4)} SOL on ${config.cluster}.`);
});
async function assertNetwork(){const hash=await connection.getGenesisHash();const expected=config.cluster==='devnet'?'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG':'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';if(hash!==expected)throw Error('RPC network does not match this launchpad. No transaction was prepared.');if(!config.enabled)throw Error('Mainnet submission is disabled by this deployment.');}
async function getSdk(){await assertNetwork();const address=owner();if(!sdk)sdk=await Raydium.load({owner:address,connection,cluster:config.cluster==='devnet'?'devnet':'mainnet',disableLoadToken:true,disableFeatureCheck:true,blockhashCommitment:'confirmed'});return sdk;}
async function post(url:string,body:unknown){const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Error(data.error||'Request failed');return data;}
function identity(){return validateIdentity({name:input('name').value,symbol:input('symbol').value,description:input('description').value});}
function readImage():Promise<string>{const f=input('artwork').files?.[0];if(!f)return Promise.reject(Error('Choose an image first.'));if(f.size>2*1024*1024||!['image/png','image/jpeg','image/webp'].includes(f.type))return Promise.reject(Error('Choose a PNG, JPEG or WebP image smaller than 2 MB.'));return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('Could not read artwork'));r.readAsDataURL(f);});}
input('artwork').onchange=()=>{if(artUrl)URL.revokeObjectURL(artUrl);const f=input('artwork').files?.[0];if(!f)return;artUrl=URL.createObjectURL(f);$<HTMLImageElement>('art-preview').src=artUrl;$('art-preview').hidden=false;};
button('upload').onclick=()=>task(async()=>{const id=identity();const image=await readImage();const address=owner().toBase58();if(!wallet?.signMessage)throw Error('This wallet does not support upload authorization. Use a public metadata URL.');const {message,nonce}=await post('/api/metadata/challenge',{wallet:address});status('Approve the metadata-upload message in your wallet. This does not spend SOL.');const signed=await wallet.signMessage(new TextEncoder().encode(message),'utf8');const signature=bs58.encode(signed instanceof Uint8Array?signed:signed.signature);const result=await post('/api/metadata',{...id,image,nonce,signature});input('metadata-uri').value=result.uri;status('Artwork and metadata uploaded. You can now review your launch.');});
button('download-metadata').onclick=()=>{try{const id=identity();const url=URL.createObjectURL(new Blob([JSON.stringify({...id,image:'REPLACE_WITH_PUBLIC_HTTPS_IMAGE_URL'},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`${id.symbol}-metadata.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Template downloaded. Replace the image placeholder, host the JSON publicly, then paste its URL.');}catch(e){status(String(e),true);}};
async function checkMetadata(uri:string,id:ReturnType<typeof identity>){let data;try{const res=await fetch(uri,{signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error();const str=await res.text();if(str.length>50000)throw Error();data=JSON.parse(str);}catch{throw Error('Metadata could not be verified. It must be public JSON with browser CORS access.');}if(data.name!==id.name||data.symbol!==id.symbol)throw Error('Metadata name and ticker must match your form.');if(typeof data.image!=='string'||!data.image.startsWith('https://'))throw Error('Metadata must include a public HTTPS image URL.');}
async function review(plan:Omit<Prepared,'created'|'owner'>,details:[string,string][]){
  if(plan.transactions.length!==1)throw Error('This operation requires multiple transactions. This first release only supports atomic, single-transaction actions.');
  const address=owner();
  if(receipts.some(r=>r.cluster===config.cluster&&r.owner===address.toBase58()&&['pending','unresolved'].includes(r.status)))throw Error('A transaction is still unresolved. Refresh My activity and check its explorer receipt before submitting another.');
  const tx=plan.transactions[0];
  if(!tx.message.staticAccountKeys[0].equals(address))throw Error('Transaction payer does not match the connected wallet. Review again.');
  const balance=await connection.getBalance(address);
  const simulation=await connection.simulateTransaction(tx,{sigVerify:false,replaceRecentBlockhash:true,accounts:{encoding:'base64',addresses:[address.toBase58()]}});
  if(simulation.value.err)throw Error(`Simulation rejected: ${JSON.stringify(simulation.value.err)}. ${simulation.value.logs?.slice(-3).join(' ')||''}`);
  const after=simulation.value.accounts?.[0]?.lamports;
  const fee=await connection.getFeeForMessage(tx.message,'confirmed');if(fee.value===null)throw Error('Transaction expired while estimating fees. Review again.');
  details.unshift(['Network',config.cluster],['Wallet',address.toBase58()]);
  details.push(['Network fee estimate',`${fee.value/1e9} SOL`],['Estimated net SOL debit',after===undefined?'Unavailable':`${Math.max(0,balance-after)/1e9} SOL (includes account changes; estimate)`],['Mint',plan.mint],['Pool',plan.pool]);
  const dl=document.createElement('dl');for(const [key,value]of details){const dt=document.createElement('dt');dt.textContent=key;const dd=document.createElement('dd');dd.textContent=value;dl.append(dt,dd);}$('review-details').replaceChildren(dl);text('review-title',plan.kind==='launch'?'Launch your coin':`Review ${plan.kind}`);
  prepared={...plan,created:Date.now(),owner:address.toBase58()};input('acknowledge').checked=false;button('sign').disabled=true;dialog.showModal();status('Simulation passed. Review the details before signing.');
}
$('launch-form').onsubmit=e=>{e.preventDefault();void task(async()=>{
  const id=identity();const uri=validateMetadataUri(input('metadata-uri').value);await checkMetadata(uri,id);status('Reading protocol settings and preparing your launch…');
  const r=await getSdk();const programId=program();const configId=getPdaLaunchpadConfigId(programId,NATIVE_MINT,0,0).publicKey;
  const account=await connection.getAccountInfo(configId);if(!account||!account.owner.equals(programId))throw Error('LaunchLab configuration is unavailable on this network.');const cfg=LaunchpadConfig.decode(account.data);
  const plat=await connection.getAccountInfo(platform());if(!plat||!plat.owner.equals(programId))throw Error('LaunchLab platform account is unavailable.');const fees=PlatformConfig.decode(plat.data);
  const apiConfigs=await r.api.fetchLaunchConfigs();const defaults=apiConfigs.find(c=>c.key.pubKey===configId.toBase58())?.defaultParams;
  if(!defaults)throw Error('LaunchLab has not returned launch defaults for this network.');
  const mint=Keypair.generate();
  const result=await r.launchpad.createLaunchpad({programId,platformId:platform(),mintA:mint.publicKey,configId,configInfo:cfg,mintBProgram:TOKEN_PROGRAM_ID,mintBDecimals:9,decimals:6,name:id.name,symbol:id.symbol,uri,migrateType:'cpmm',buyAmount:new BN(0),createOnly:true,supply:new BN(defaults.supplyInit),totalSellA:new BN(defaults.totalSellA),totalFundRaisingB:new BN(defaults.totalFundRaisingB),extraSigners:[mint],txVersion:TxVersion.V0,computeBudgetConfig:{units:600000,microLamports:10000}});
  await review({transactions:result.transactions,mint:mint.publicKey.toBase58(),pool:result.extInfo.address.poolId.toBase58(),kind:'launch'},[['Coin',`${id.name} (${id.symbol})`],['Total supply',new BN(defaults.supplyInit).div(new BN(1e6)).toString()],['Curve sale allocation',`${new BN(defaults.totalSellA).div(new BN(1e6))} tokens`],['Graduation target',`${new BN(defaults.totalFundRaisingB).toString()} lamports`],['Trading fee rates (millionths)',`Protocol ${cfg.tradeFeeRate}; platform ${fees.feeRate}; creator ${fees.creatorFeeRate}`],['Platform account',platform().toBase58()],['Metadata',uri],['First purchase','None — creation only']]);
});};
button('cancel-review').onclick=()=>{dialog.close();prepared=undefined;};
dialog.addEventListener('cancel',()=>{prepared=undefined;});
input('acknowledge').onchange=()=>{button('sign').disabled=!input('acknowledge').checked||!prepared||busy;};
async function refreshReceipt(receipt:Receipt){const result=await connection.getSignatureStatuses([receipt.signature],{searchTransactionHistory:true});receipt.status=transactionState(result.value[0]);if(!result.value[0]&&receipt.blockhash&&Date.now()-receipt.time>120000){const validity=await connection.isBlockhashValid(receipt.blockhash,{commitment:'finalized'});if(!validity.value){const tx=await connection.getTransaction(receipt.signature,{commitment:'finalized',maxSupportedTransactionVersion:0});receipt.status=tx?(tx.meta?.err?'failed':'confirmed'):'unresolved';}}persistReceipts();return receipt.status;}
button('sign').onclick=()=>task(async()=>{
  const plan=prepared;prepared=undefined;dialog.close();
  if(!plan || !input('acknowledge').checked)throw Error('Review your transaction first.');
  if(Date.now()-plan.created>45000)throw Error('Review expired. Prepare a fresh transaction.');
  if(owner().toBase58()!==plan.owner)throw Error('Wallet changed. Prepare a new review.');
  await assertNetwork();
  const tx=plan.transactions[0];
  const simulation=await connection.simulateTransaction(tx,{sigVerify:false,replaceRecentBlockhash:false});if(simulation.value.err)throw Error('Transaction no longer simulates successfully. Review again.');
  status('Approve the transaction in your wallet.');
  const message=tx.message.serialize();const signed=await wallet!.signTransaction(tx);
  if(bs58.encode(signed.message.serialize())!==bs58.encode(message))throw Error('Wallet returned a different transaction. Nothing was submitted.');
  verifyTransactionSignatures(signed,nacl);
  if(Date.now()-plan.created>60000)throw Error('Wallet approval took too long. Review again with a fresh blockhash.');
  if(owner().toBase58()!==plan.owner)throw Error('Wallet changed before submission.');
  const signature=bs58.encode(signed.signatures[0]);if(signed.signatures[0].every(v=>v===0))throw Error('Wallet did not sign.');
  const receipt:Receipt={signature,mint:plan.mint,pool:plan.pool,kind:plan.kind,owner:plan.owner,cluster:config.cluster,status:'pending',time:Date.now(),blockhash:signed.message.recentBlockhash};
  receipts.unshift(receipt);try{persistReceipts();}catch{receipts.shift();throw Error('Browser storage unavailable. Transaction was not sent; enable storage first.');}
  try{await connection.sendRawTransaction(signed.serialize(),{skipPreflight:false,maxRetries:3});}catch{status('Submission response was uncertain. Checking the recorded signature; do not launch again.',true);}
  switchTab('activity');renderActivity();
  for(let attempt=0;attempt<20;attempt++){try{if(await refreshReceipt(receipt)!=='pending')break;}catch{}await new Promise(r=>setTimeout(r,2000));}
  renderActivity();
  if(receipt.status==='confirmed'){status(`${plan.kind==='launch'?'Launch':'Trade'} confirmed on ${config.cluster}.`);if(plan.kind==='launch'){input('trade-mint').value=plan.mint;}}
  else if(receipt.status==='failed')status('Transaction failed on-chain. Network fees may still apply. Inspect the receipt before retrying.',true);
  else status('Confirmation is still pending. Keep this receipt and use Refresh status. Do not submit a replacement yet.',true);
});
function link(label:string,url:string){const a=document.createElement('a');a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function renderActivity(){const wrap=$('activity-list');wrap.replaceChildren();const own=wallet?.publicKey?.toBase58();const list=receipts.filter(r=>r.cluster===config?.cluster&&(!own||r.owner===own));if(!list.length){const p=document.createElement('p');p.className='empty';p.textContent='Your launch and trade receipts will appear here.';wrap.append(p);return;}for(const receipt of list){const div=document.createElement('article');div.className='receipt';const title=document.createElement('strong');title.textContent=`${receipt.kind.toUpperCase()} · ${receipt.status.toUpperCase()}`;const p=document.createElement('p');p.textContent=`${new Date(receipt.time).toLocaleString()} · ${receipt.mint}`;div.append(title,p,link('View transaction ↗',explorer(`tx/${encodeURIComponent(receipt.signature)}`,receipt.cluster)),link('View token ↗',explorer(`address/${encodeURIComponent(receipt.mint)}`,receipt.cluster)));if(receipt.kind==='launch'&&receipt.status==='confirmed'){const b=document.createElement('button');b.className='text-button';b.textContent='Trade this coin →';b.onclick=()=>{input('trade-mint').value=receipt.mint;switchTab('trade');button('load-pool').click();};div.append(b);}wrap.append(div);}}
button('refresh-activity').onclick=()=>task(async()=>{for(const r of receipts.filter(r=>r.cluster===config.cluster&&['pending','unresolved'].includes(r.status)))await refreshReceipt(r);renderActivity();status('Transaction statuses refreshed from Solana. An unresolved receipt requires an archival RPC or explorer check.');});
button('load-pool').onclick=()=>task(async()=>{
  $('trade-form').hidden=true;currentPool=undefined;currentMint=undefined;const mint=new PublicKey(input('trade-mint').value.trim());const r=await getSdk();const poolId=getPdaLaunchpadPoolId(program(),mint,NATIVE_MINT).publicKey;const account=await connection.getAccountInfo(poolId);if(!account||!account.owner.equals(program()))throw Error('No SOL LaunchLab pool found for this mint on the selected network.');
  const pool=await r.launchpad.getRpcPoolInfo({poolId});currentPool=pool;currentMint=mint.toBase58();const details=$('pool-details');details.hidden=false;details.replaceChildren();const p=document.createElement('p');p.textContent=`Raised: ${Number(pool.realB.toString())/1e9} / ${Number(pool.totalFundRaisingB.toString())/1e9} SOL · Protocol status: ${pool.status}`;details.append(p);
  if(Number(pool.status)!==0){const note=document.createElement('p');note.textContent='This pool is no longer accepting curve trades. Migration may still be in progress.';details.append(note);if(config.cluster==='mainnet-beta')details.append(link('Open Raydium ↗',`https://raydium.io/swap/?inputMint=sol&outputMint=${mint.toBase58()}`));}else $('trade-form').hidden=false;
  status('Loaded current pool state.');
});
$('trade-form').onsubmit=e=>{e.preventDefault();void task(async()=>{
  if(!currentPool||!currentMint||input('trade-mint').value.trim()!==currentMint)throw Error('Load the token pool first.');const r=await getSdk();const mintA=new PublicKey(currentMint);const poolId=getPdaLaunchpadPoolId(program(),mintA,NATIVE_MINT).publicKey;const pool=await r.launchpad.getRpcPoolInfo({poolId});if(Number(pool.status)!==0)throw Error('This pool no longer accepts curve trades.');const side=input('trade-side').value;const amount=new BN(decimalUnits(input('trade-amount').value,side==='buy'?9:pool.mintDecimalsA));const slippage=new BN(input('slippage').value);const mintAccount=await connection.getAccountInfo(mintA);if(!mintAccount?.owner.equals(TOKEN_PROGRAM_ID))throw Error('This release supports standard SPL LaunchLab tokens only.');
  const common={programId:program(),mintA,mintAProgram:TOKEN_PROGRAM_ID,mintB:NATIVE_MINT,mintBProgram:TOKEN_PROGRAM_ID,poolInfo:pool,configInfo:pool.configInfo,slippage,txVersion:TxVersion.V0 as const,computeBudgetConfig:{units:400000,microLamports:10000}};
  const result=side==='buy'?await r.launchpad.buyToken({...common,buyAmount:amount}):await r.launchpad.sellToken({...common,sellAmount:amount});
  const isBuy='decimalOutAmount' in result.extInfo;
  const output='decimalOutAmount' in result.extInfo?`${formatUnits(result.extInfo.decimalOutAmount.toFixed(0),pool.mintDecimalsA)} tokens`:`${formatUnits(result.extInfo.outAmount.toString(),9)} SOL`;
  await review({transactions:[result.transaction],mint:currentMint,pool:poolId.toBase58(),kind:side},[['Action',side==='buy'?`Spend ${input('trade-amount').value} SOL`:`Sell ${input('trade-amount').value} tokens`],[isBuy?'Estimated output':'Minimum output',output],['Slippage tolerance',`${Number(slippage.toString())/100}%`]]);
});};
try{const response=await fetch('/api/config');if(!response.ok)throw Error('Server configuration unavailable');config=await response.json();connection=new Connection(new URL('/api/rpc',location.origin).href,{commitment:'confirmed',disableRetryOnRateLimit:true});text('network',config.cluster==='devnet'?'SOLANA DEVNET':'SOLANA MAINNET');$('network').classList.toggle('mainnet',config.cluster==='mainnet-beta');text('network-note',!config.enabled?'PREVIEW · Launch and trade submissions are disabled while the devnet buy and sell are being validated.':config.cluster==='devnet'?'TEST NETWORK · Devnet SOL has no mainnet value.':'MAINNET · Transactions spend real SOL. Review every wallet request.');if(!config.metadataHosting)text('hosting-note','Built-in hosting is not configured yet. Use a public HTTPS JSON URL with CORS access.');applyReleaseGate();renderActivity();}catch{status('The app server is unavailable. Run npm run build, then npm start, and open the server URL.',true);button('prepare-launch').disabled=true;button('connect').disabled=true;}
