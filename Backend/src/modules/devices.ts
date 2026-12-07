import type {Pool} from 'pg';
import type {Principal} from './auth.js';
export function parseDeviceQuery(params:URLSearchParams){
  for (const key of ['page', 'q', 'online']) {
    if (params.getAll(key).length > 1) throw new Error('INVALID_INPUT');
  }
  const rawPage = params.get('page') ?? '1';
  if (!/^[1-9][0-9]{0,5}$/.test(rawPage)) throw new Error('INVALID_INPUT');
  const page=Number(rawPage),q=params.get('q')??'',online=params.get('online');
  if(!Number.isSafeInteger(page)||page<1||page>100000||q.length>200||(online!==null&&online!=='true'&&online!=='false'))throw new Error('INVALID_INPUT');
  return {page,q,online:online===null?null:online==='true'};
}
type Row={device_id:string;pc_name:string;ip:string;online:boolean;cpu_pct:number|null;ram_pct:number|null;sampled_at:Date|null};
export async function listDevices(db:Pick<Pool,'query'>,p:Principal,query:ReturnType<typeof parseDeviceQuery>,staleSeconds:number){
  const result=await db.query<Row>(`SELECT d.id AS device_id,d.pc_name,host(d.ip) AS ip,COALESCE(d.last_seen_at >= now()-($5::int * interval '1 second'),false) AS online,m.cpu_pct,m.ram_pct,m.sampled_at
  FROM devices d LEFT JOIN LATERAL (SELECT cpu_pct,ram_pct,sampled_at FROM metric_samples WHERE device_id=d.id ORDER BY sampled_at DESC,sample_id DESC LIMIT 1) m ON true
  WHERE d.organization_id=$1 AND ($2='' OR strpos(lower(d.pc_name),lower($2))>0 OR strpos(host(d.ip),lower($2))>0) AND ($3::boolean IS NULL OR COALESCE(d.last_seen_at >= now()-($5::int * interval '1 second'),false)=$3)
  ORDER BY d.id LIMIT 26 OFFSET $4`,[p.organizationId,query.q,query.online,(query.page-1)*25,staleSeconds]);
  return {items:result.rows.slice(0,25).map(x=>({deviceId:x.device_id,pcName:x.pc_name,ip:x.ip,online:x.online,cpuPct:x.cpu_pct,ramPct:x.ram_pct,sampledAt:x.sampled_at?.toISOString()??null,incidentId:null,allowedActions:[]})),hasMore:result.rows.length>25};
}
