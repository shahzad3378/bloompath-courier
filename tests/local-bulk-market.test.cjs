const { test } = require("node:test");
const assert = require("node:assert/strict");
const { registerHooks } = require("node:module");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

// Resolve the application's TS alias under Node 24.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(pathToFileURL(path.resolve(__dirname, "../src", specifier.slice(2) + ".ts")).href, context);
    }
    return nextResolve(specifier, context);
  },
});
const { getLocalBulkTemplate, parseBulkShipmentFile } = require("../src/lib/bulk-shipments.ts");

const uae = { defaultCountryCode: "AE", currency: "AED", allowedCountryCodes: ["AE"] };
const canada = { defaultCountryCode: "CA", currency: "CAD", allowedCountryCodes: ["CA"] };
function file(csv) { return new File([csv], "shipments.csv", { type: "text/csv" }); }
function makeUaeCsv() { return getLocalBulkTemplate("AE").csv.replace("EXAMPLE-UAE-001", "UAE-ORDER-1"); }

test("UAE template omits province and postal fields, uses local example and AED booking", async () => {
  const template = getLocalBulkTemplate("AE");
  assert.match(template.filename, /^uae-local/);
  assert.doesNotMatch(template.csv, /postal_code|state_province|Toronto|M5V/);
  assert.match(template.csv, /consignee_area/);
  assert.match(template.csv, /Dubai/);
  const result = await parseBulkShipmentFile(file(makeUaeCsv()), uae);
  assert.equal(result.ok, true, JSON.stringify(result));
  const shipment = result.rows[0].shipment;
  assert.equal(shipment.sender_country_code, "AE");
  assert.equal(shipment.consignee_country_code, "AE");
  assert.equal(shipment.consignee_city, "Dubai");
  assert.equal(shipment.consignee_area, "Business Bay");
  assert.equal(shipment.consignee_postal_code, null);
  assert.equal(shipment.currency, "AED");
  assert.equal(shipment.cod_amount, 100);
});

test("Canada template preserves the Canadian format and CAD", async () => {
  const template = getLocalBulkTemplate("CA");
  assert.match(template.filename, /^canada-local/);
  assert.match(template.csv, /consignee_postal_code/);
  assert.match(template.csv, /Toronto/);
  const result = await parseBulkShipmentFile(file(template.csv), canada);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.rows[0].shipment.currency, "CAD");
  assert.equal(result.rows[0].shipment.consignee_postal_code, "M4P 0G2");
});

test("Canadian addresses cannot be accidentally booked in UAE tenant", async () => {
  const result = await parseBulkShipmentFile(file(getLocalBulkTemplate("CA").csv), uae);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.field === "consignee_country_code"));
});

test("UAE example must be replaced before booking", async () => {
  const result = await parseBulkShipmentFile(file(getLocalBulkTemplate("AE").csv), uae);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.field === "reference_number"));
});

test("UAE rejects Canadian form with non-UAE country codes even if abbreviated", async () => {
  const result = await parseBulkShipmentFile(file(makeUaeCsv().replaceAll('"AE"', '"CA"')), uae);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.field === "sender_country_code"));
});

const { getLocalBulkMarket } = require("../src/lib/local-bulk-market.ts");

test("authenticated tenant configuration independently selects UAE or Canada", async () => {
  function client(country, currency) {
    return {
      from(table) {
        const filters = {};
        const result = table === "organization_settings" ? { currency } : [{ country_code: country, is_primary: true }];
        const query = {
          select() { return query; },
          eq(key, value) { filters[key] = value; return query; },
          maybeSingle() { assert.equal(filters.organization_id, "tenant-id"); return Promise.resolve({ data: result, error: null }); },
          order() { assert.equal(filters.organization_id, "tenant-id"); assert.equal(filters.is_active, true); return Promise.resolve({ data: result, error: null }); },
        };
        return query;
      },
    };
  }
  assert.deepEqual(await getLocalBulkMarket(client("AE", "AED"), "tenant-id"), uae);
  assert.deepEqual(await getLocalBulkMarket(client("CA", "CAD"), "tenant-id"), canada);
});
