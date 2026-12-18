import { test } from "node:test";
import assert from "node:assert/strict";
import { normalisePhone, validateLead } from "../lib/core/lead.js";

test("Nigerian numbers are stored in one international form", () => {
  assert.equal(normalisePhone("0803 123 4567"), "+2348031234567");
  assert.equal(normalisePhone("+234 803 123 4567"), "+2348031234567");
  assert.equal(normalisePhone("2348031234567"), "+2348031234567");
  assert.equal(normalisePhone("+44 20 7946 0958"), "+442079460958");
  assert.equal(normalisePhone("12345"), null);
  assert.equal(normalisePhone("call me"), null);
});

test("a callback request needs a name, a phone number, a short need and consent", () => {
  const ok = validateLead({
    name: "  Amina   Bello ",
    phone: "08031234567",
    need: "500 flyers",
    division: "prints",
    contactBy: "whatsapp",
    consent: true,
  });
  assert.deepEqual(ok, {
    ok: true,
    value: {
      name: "Amina Bello",
      phone: "+2348031234567",
      division: "prints",
      contactBy: "whatsapp",
      need: "500 flyers",
    },
  });
  assert.equal(validateLead({ ...ok.value, phone: "08031234567", consent: false }).ok, false);
  assert.equal(validateLead({ ...ok.value, consent: true, phone: "12" }).ok, false);
  assert.equal(validateLead({ ...ok.value, consent: true, need: "" }).ok, false);
});

test("unknown divisions fall back to the group, and the bot trap rejects", () => {
  assert.equal(
    validateLead({ name: "Musa", phone: "08031234567", need: "a quote", division: "x", consent: true }).value.division,
    "group"
  );
  assert.equal(
    validateLead({ name: "Musa", phone: "08031234567", need: "a quote", consent: true, website: "http://spam" }).spam,
    true
  );
});
