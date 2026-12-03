import {createHash} from 'node:crypto';
import type {Pool} from 'pg';
export type Principal={userId:string;organizationId:string;roles:string[]};
export async function authenticate(db:Pool, authorization:string|undefined):Promise<Principal|null>{
  const match=/^Bearer ([A-Za-z0-9._~-]{32,512})$/.exec(authorization??'');
  if(!match)return null;
  const digest=createHash('sha256').update(match[1]).digest('hex');
  const result=await db.query<{user_id:string;organization_id:string;roles:string[]}>(`SELECT u.id AS user_id,u.organization_id,ARRAY(SELECT role FROM user_roles WHERE user_id=u.id ORDER BY role) AS roles FROM user_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_sha256=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND u.active`,[digest]);
  const row=result.rows[0];return row?{userId:row.user_id,organizationId:row.organization_id,roles:row.roles}:null;
}
// Conservative foundation policy; final RBAC must be independently approved.
export const canReadDevices=(p:Principal)=>p.roles.some(r=>['System Admin','IT Lead','IT Operator'].includes(r));
