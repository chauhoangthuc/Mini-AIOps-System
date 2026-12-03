// Source-presence/manifest checks only; not runtime or authorization tests.
import {readFileSync} from 'node:fs';
function runChecks(api,dto,matrix,fixtures){
 const tests=[
 ["QA-030",api.includes('uri.Scheme == "https" || uri.Scheme == "http" && uri.IsLoopback')],
 ["QA-031",api.includes("AllowAutoRedirect = false")&&api.includes("UseCookies = false")],
 ["QA-032",api.includes("string.IsNullOrWhiteSpace(session.AccessToken)")&&api.includes('new AuthenticationHeaderValue("Bearer", session.AccessToken)')],
 ["QA-033",api.includes("status == HttpStatusCode.Unauthorized && Session != null")&&api.includes("SessionExpired?.Invoke()")],
 ["QA-034",api.includes('if (key != null) request.Headers.Add("Idempotency-Key", key)')],
 ["QA-035",/record IncidentDetail\([\s\S]*?string\? TaskStatus, string\? ProbeResult\);/.test(dto)],
 ["QA-036",/Preview => Expired \? "[^"]+" : RedactedPreview/.test(dto)],
 ["QA-037",new Set(matrix.tests.map(x=>x.id)).size===matrix.tests.length&&Array.from({length:22},(_,i)=>"Q"+String(i+1).padStart(2,"0")).every(q=>matrix.tests.some(t=>t.requirements.includes(q)))&&fixtures.length>0&&fixtures.every(f=>matrix.tests.some(t=>t.id===f.testId)&&f.input&&f.expected&&Object.keys(f.expected).length>0)]
 ];return tests.map(([id,ok])=>({id,status:ok?"PASS":"FAIL"}));
}
const api=readFileSync('ChatOps/Services/GuardianApi.cs','utf8');
const dto=readFileSync('ChatOps/Model/Contracts.cs','utf8');
const matrix=JSON.parse(readFileSync('tests/qa/acceptance-matrix.v0.1.json','utf8'));
const fixtures=JSON.parse(readFileSync('tests/qa/fixtures.v0.1.json','utf8'));
const results=runChecks(api,dto,matrix,fixtures);
console.log(JSON.stringify(results,null,2));
if(results.some(x=>x.status==='FAIL')) process.exitCode=1;
