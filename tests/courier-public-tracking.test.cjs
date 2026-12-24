const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');

const fd = 'edb6f2a6-1e35-45b6-a60c-35b8ca4aa01e';
const bp = 'd89203fd-4ae6-460b-a27a-43c703f710b1';
const source = fs.readFileSync('supabase/functions/courier-public-tracking/index.ts', 'utf8').replace(/^import .*;\n/, '');
const compiled = stripTypeScriptTypes(source);

function handlerFor(rows, referenceRows = []) {
  let handler, calls = [];
  vm.runInNewContext(compiled, {
    URL, URLSearchParams, Response, Request, console: { warn() {}, error() {} },
    Deno: { env: { get: () => 'https://supabase.example' }, serve(fn) { handler = fn; } },
    fetch: async (url) => {
      const parsed = new URL(url); calls.push(parsed);
      if (parsed.pathname.endsWith('/shipments')) {
        assert.equal(parsed.searchParams.get('deleted_at'), 'is.null');
        assert.equal(parsed.searchParams.get('organization_id'), 'in.(' + fd + ',' + bp + ')');
        return Response.json(parsed.searchParams.has('tracking_number') ? rows : referenceRows);
      }
      assert.equal(parsed.searchParams.get('organization_id'), 'eq.' + (rows[0] || referenceRows[0]).organization_id);
      assert.equal(parsed.searchParams.get('shipment_id'), 'eq.1');
      if (parsed.searchParams.has('status') || parsed.pathname.endsWith('/delivery_attempts')) return Response.json([]);
      return Response.json([{ status: 'scanned_at_sort_hub', created_at: '2026-12-23T10:00:00Z' }]);
    },
  });
  return { calls, track: (number) => handler(new Request('https://supabase.example', { method: 'POST', body: JSON.stringify({ trackingNumber: number }) })) };
}
const row = (organization_id, tracking_number) => ({ id: 1, organization_id, tracking_number, customer_tracking_status: 'scanned_at_sort_hub' });
test('public lookup uses matched organization for events and proof, with matching brand and timezone', async () => {
  for (const [id, number, brand, timeZone] of [[bp, 'BP123', 'BloomPath Courier', 'Asia/Dubai'], [fd, 'FD123', 'FastDrop', 'America/Toronto']]) {
    const { track, calls } = handlerFor([row(id, number)]);
    const response = await track(number.toLowerCase());
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.brand, brand);
    assert.equal(data.timeZone, timeZone);
    assert.equal(data.currentStatus, 'Scanned at Sort Hub');
    assert.equal(calls[0].searchParams.get('tracking_number'), 'eq.' + number);
    assert.equal(data.organization_id, undefined);
    assert.equal(data.manual_remarks, undefined);
  }
});
test('exact reference fallback, ambiguity and unknown tenant are handled safely', async () => {
  const found = handlerFor([], [row(bp, 'BP123')]);
  assert.equal((await found.track('REF123')).status, 200);
  assert.equal(found.calls[1].searchParams.get('reference_number'), 'ilike.REF123');
  const ambiguous = handlerFor([], [row(bp, 'BP123'), row(fd, 'FD123')]);
  assert.equal((await ambiguous.track('REF123')).status, 409);
  assert.equal(ambiguous.calls.length, 2);
  assert.equal((await handlerFor([]).track('REF123')).status, 404);
  assert.equal((await handlerFor([row('unapproved', 'BP123')]).track('BP123')).status, 404);
  assert.equal((await handlerFor([]).track('%%%')).status, 400);
});
