export function config(env: NodeJS.ProcessEnv = process.env) {
  const databaseUrl=env.DATABASE_URL;
  if(!databaseUrl) throw new Error('DATABASE_URL is required');
  const host=env.HOST ?? '127.0.0.1';
  // Foundation is local only; LAN exposure requires reviewed HTTPS deployment.
  if(host !== '127.0.0.1' && host !== '::1') throw new Error('Foundation must bind loopback');
  const port=Number(env.PORT ?? 8080), staleSeconds=Number(env.HEARTBEAT_STALE_SECONDS ?? 90);
  if(!Number.isInteger(port)||port<1||port>65535||!Number.isInteger(staleSeconds)||staleSeconds<1||staleSeconds>3600) throw new Error('Invalid port or stale threshold');
  return {databaseUrl,host,port,staleSeconds};
}
