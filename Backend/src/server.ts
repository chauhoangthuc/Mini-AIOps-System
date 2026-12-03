import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {config} from './config.js';
import {authenticate,canReadDevices} from './modules/auth.js';
import {listDevices,parseDeviceQuery} from './modules/devices.js';
const cfg=config(),db=new pg.Pool({connectionString:cfg.databaseUrl,connectionTimeoutMillis:3000,query_timeout:5000});
const server=createServer(async(req,res)=>{
  const traceId=randomUUID();
  const send=(status:number,value:unknown)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  const error=(status:number,code:string)=>send(status,{code,message:code,traceId});
  try{
    const url=new URL(req.url??'/','http://localhost');
    if(req.method==='GET'&&url.pathname==='/api/v1/health'){
      try{await db.query('SELECT 1');send(200,{status:'ok'});}catch{send(503,{code:'UNAVAILABLE',message:'Database unavailable',traceId});}return;
    }
    if(req.method!=='GET'||url.pathname!=='/api/v1/devices'){error(404,'NOT_FOUND');return;}
    const principal=await authenticate(db,req.headers.authorization);
    if(!principal){error(401,'UNAUTHENTICATED');return;}
    if(!canReadDevices(principal)){error(403,'FORBIDDEN');return;}
    let query;try{query=parseDeviceQuery(url.searchParams);}catch{error(400,'INVALID_INPUT');return;}
    send(200,await listDevices(db,principal,query,cfg.staleSeconds));
  }catch{error(503,'UNAVAILABLE');}
});
server.requestTimeout=10000;server.headersTimeout=5000;
server.listen(cfg.port,cfg.host,()=>console.log('Platform foundation listening on loopback'));
const close=()=>server.close(()=>{void db.end();});
process.once('SIGTERM',close);process.once('SIGINT',close);
