const count = (rows, predicate) => rows.filter(predicate).length;

function average(values) {
  const valid = values.filter(value => value !== null);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
}

export function calculateReport(operation, rows) {
  switch (operation) {
    case 'event_status': return {open: count(rows, x => x === 'open'), resolved: count(rows, x => x === 'resolved')};
    case 'unique_events': return {unique_events: new Set(rows.map(([id]) => id)).size};
    case 'incident_verification': {
      const resolved = count(rows, ([, probe]) => probe === 'pass');
      return {resolved, unresolved: rows.length - resolved};
    }
    case 'average_cpu': return {avg_cpu_pct: average(rows), valid: count(rows, x => x !== null)};
    case 'average_cpu_coverage': {
      const valid = count(rows, x => x !== null);
      return {avg_cpu_pct: average(rows), valid, missing: rows.length - valid};
    }
    case 'average_ram': return {avg_ram_pct: average(rows)};
    case 'disk_delta': return {observed_delta_gb: rows.at(-1) - rows[0]};
    case 'online_hosts': return {online: count(rows, x => x === true), total: rows.length};
    case 'request_status': return Object.fromEntries(
      ['pending', 'expired', 'approved'].map(status => [status, count(rows, x => x === status)]));
    case 'task_verification': return {
      task_succeeded: count(rows, ([task]) => task === 'succeeded'),
      verified: count(rows, ([, probe]) => probe === 'passed'),
    };
    case 'window': return {included: count(rows, x => x !== 'end'), excluded: count(rows, x => x === 'end')};
    case 'incidents_devices': return {
      incidents: new Set(rows.map(([id]) => id)).size,
      devices: new Set(rows.map(([, device]) => device)).size,
    };
    case 'coverage': return {coverage_pct: 100 * count(rows, x => x === true) / rows.length};
    case 'audit_status': return {approved: count(rows, x => x === 'approved'), rejected: count(rows, x => x === 'rejected')};
    case 'ref_availability': return {
      expired_refs: count(rows, x => x === 'expired'), accessible_refs: count(rows, x => x === 'accessible'),
    };
    case 'unique_incidents': return {unique_incidents: new Set(rows.map(([id]) => id)).size};
    case 'reconcile_total': {
      const verified_total = new Set(rows.ids).size;
      return {verified_total, discrepancy: rows.reported - verified_total};
    }
    case 'visible_scope': return {scope_A_total: new Set(rows.visibleIds).size};
    default: throw new Error(`Unknown report operation: ${operation}`);
  }
}
