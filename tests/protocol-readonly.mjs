import {Connection,PublicKey,Keypair} from '@solana/web3.js';
import {NATIVE_MINT,TOKEN_PROGRAM_ID} from '@solana/spl-token';
import {Raydium,TxVersion,DEVNET_PROGRAM_ID,LaunchpadConfig,PlatformConfig,getPdaLaunchpadConfigId} from '@raydium-io/raydium-sdk-v2';
import BN from 'bn.js';
const connection=new Connection('http://127.0.0.1:8081/api/rpc','confirmed');
console.log('Genesis:',await connection.getGenesisHash());
const program=DEVNET_PROGRAM_ID.LAUNCHPAD_PROGRAM;
const configId=getPdaLaunchpadConfigId(program,NATIVE_MINT,0,0).publicKey;
for(const [label,address,layout] of [['config',configId,LaunchpadConfig],['platform',DEVNET_PROGRAM_ID.LAUNCHPAD_PLATFORM,PlatformConfig]]){
 const account=await connection.getAccountInfo(address);if(!account||!account.owner.equals(program))throw Error(label+' unavailable');const decoded=layout.decode(account.data);console.log(label,address.toBase58(),'exists; owner verified',label==='config'?'quote '+decoded.mintB.toBase58():'fee '+decoded.feeRate.toString());
}
const sdk=await Raydium.load({owner:Keypair.generate().publicKey,connection,cluster:'devnet',disableLoadToken:true,disableFeatureCheck:true});
const configs=await sdk.api.fetchLaunchConfigs();const match=configs.find(c=>c.key.pubKey===configId.toBase58());if(!match)throw Error('No API launch defaults for devnet config');console.log('Defaults:',JSON.stringify(match.defaultParams));
const mint=Keypair.generate();
const built=await sdk.launchpad.createLaunchpad({programId:program,platformId:DEVNET_PROGRAM_ID.LAUNCHPAD_PLATFORM,mintA:mint.publicKey,configId,mintBProgram:TOKEN_PROGRAM_ID,name:'ABRA integration test',symbol:'ABRATEST',uri:'https://example.com/metadata.json',migrateType:'cpmm',buyAmount:new BN(0),createOnly:true,extraSigners:[mint],txVersion:TxVersion.V0,computeBudgetConfig:{units:600000,microLamports:10000}});
console.log('Builder transactions:',built.transactions.length,'pool:',built.extInfo.address.poolId.toBase58());
if(built.transactions.length!==1)throw Error('Expected atomic create transaction');
console.log('Mainnet genesis:',await new Connection('https://api.mainnet-beta.solana.com').getGenesisHash());
console.log('PASS protocol reads and unsigned-wallet transaction construction. Only the ephemeral mint signer was applied locally. No wallet approval or submission.');
