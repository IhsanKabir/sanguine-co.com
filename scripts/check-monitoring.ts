// Checks that error reports sent to Sentry never carry a customer's email, phone or order link code: npx tsx scripts/check-monitoring.ts
import assert from "node:assert/strict";
import { maskContext, maskEmail, scrubEvent, scrubText, tunnelTarget } from "../src/lib/monitoring-mask";
import { browserReportEnvironment, serverReportEnvironment } from "../src/lib/monitoring-env";

// Emails: only the domain is kept (with few customers, even a first letter can identify someone).
assert.equal(maskEmail("ayesha.rahman@gmail.com"), "***@gmail.com", "an email keeps its domain only");
assert.equal(maskEmail("not an email"), "***", "anything that is not an email is hidden whole");

// Any text: emails (also URL-encoded), Bangladeshi mobile numbers and order link codes are masked.
assert.equal(scrubText('[brevo] 400: {"message":"invalid email ayesha.rahman@gmail.com"}'), '[brevo] 400: {"message":"invalid email ***@gmail.com"}', "an address inside error text");
assert.equal(scrubText("o'brien+gifts@mail.example.co"), "***@mail.example.co", "an address with an apostrophe or plus is masked whole");
assert.equal(scrubText("https://sanguine-co.com/en/admin/customers/ayesha%40gmail.com"), "https://sanguine-co.com/en/admin/customers/***@gmail.com", "a URL-encoded address in a path");
assert.equal(scrubText("Pathao: recipient 01711223344 not reachable"), "Pathao: recipient ***3344 not reachable", "a mobile number in courier text");
assert.equal(scrubText("call +8801911223344"), "call ***3344", "a mobile number with the country code");
assert.equal(scrubText("/en/order/SNG-1042?t=abc123XYZ&lang=en"), "/en/order/SNG-1042?t=***&lang=en", "the order link code in a query");
assert.equal(scrubText("timeout after 3000 ms on order SNG-1042"), "timeout after 3000 ms on order SNG-1042", "text with nothing personal is unchanged");

// Context sent with captureError: named fields masked whole, every other text scrubbed, at any depth.
const masked = maskContext({ where: "brevo.sendEmail", to: "ayesha.rahman@gmail.com", subject: "Your order SNG-1042", phone: "01711223344", phoneLast4: "3344", orderId: 42, q: "roses for ayesha@gmail.com", nested: { note: "ring 01811223344" } });
assert.deepEqual(masked, { where: "brevo.sendEmail", to: "***@gmail.com", subject: "Your order SNG-1042", phone: "***3344", phoneLast4: "3344", orderId: 42, q: "roses for ***@gmail.com", nested: { note: "ring ***3344" } },
  "emails and phones are masked wherever they are, everything else is kept");
const input = { email: "x@y.com" };
maskContext(input);
assert.equal(input.email, "x@y.com", "the caller's object is not changed");

// Whole reports: page addresses lose their query, request headers and cookies are dropped, nothing personal survives anywhere.
const event = scrubEvent({
  message: "failed for ayesha@gmail.com",
  exception: { values: [{ type: "Error", value: "courier said 01711223344" }] },
  request: { url: "https://sanguine-co.com/en/order/SNG-1042?t=secret123", query_string: "t=secret123", cookies: { sb: "x" }, headers: { cookie: "sb=x" } },
  transaction: "/en/admin/customers/ayesha%40gmail.com",
  breadcrumbs: [{ category: "navigation", data: { from: "/en/order/SNG-1042?t=secret123", to: "/en/shop" } }],
  user: { id: "u1", email: "ayesha@gmail.com" },
});
const text = JSON.stringify(event);
for (const leak of ["ayesha", "secret123", "01711223344", "sb=x"]) assert.ok(!text.includes(leak), `"${leak}" does not reach Sentry`);
assert.equal(event.request?.url, "https://sanguine-co.com/en/order/SNG-1042", "the page address keeps its path for finding the problem");
assert.equal(event.user, undefined, "no user is attached");

// The relay forwards only to this shop's own Sentry project.
const DSN = "https://publickey@o111.ingest.us.sentry.io/222";
const envelope = (dsn: string) => `${JSON.stringify({ dsn, sent_at: "2026-12-22T00:00:00Z" })}\n{"type":"event"}\n{}`;
assert.equal(tunnelTarget(envelope(DSN), DSN), "https://o111.ingest.us.sentry.io/api/222/envelope/", "our own project is forwarded");
assert.equal(tunnelTarget(envelope("https://k@o999.ingest.us.sentry.io/333"), DSN), null, "another Sentry project is refused");
assert.equal(tunnelTarget(envelope("https://k@evil.example.com/222"), DSN), null, "another host is refused");
assert.equal(tunnelTarget("not an envelope", DSN), null, "rubbish is refused");
assert.equal(tunnelTarget(envelope(DSN), undefined), null, "nothing is forwarded while Sentry is off");

// Who reports: only real visitors on the live site or a Vercel preview; never a PC copy or a script's browser.
const PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36";
assert.equal(browserReportEnvironment("sanguine-co.com", PHONE, false), "production", "a visitor on the live site");
assert.equal(browserReportEnvironment("www.sanguine-co.com", PHONE, false), "production", "the www address too");
assert.equal(browserReportEnvironment("saanguine-the-retail-shop-git-x.vercel.app", PHONE, false), "preview", "a Vercel preview is labelled preview");
assert.equal(browserReportEnvironment("localhost", PHONE, false), null, "a copy on a PC sends nothing (the 22 Dec alerts)");
assert.equal(browserReportEnvironment("127.0.0.1", PHONE, false), null, "nor by address");
assert.equal(browserReportEnvironment("sanguine-co.com", PHONE, true), null, "a script-driven browser on the live site sends nothing");
assert.equal(browserReportEnvironment("sanguine-co.com", PHONE.replace("Chrome/", "HeadlessChrome/"), false), null, "nor a headless browser");
assert.equal(browserReportEnvironment("sanguine-co.com.evil.example", PHONE, false), null, "a look-alike address sends nothing");
assert.equal(serverReportEnvironment({ VERCEL_ENV: "production" }), "production", "the live server");
assert.equal(serverReportEnvironment({ VERCEL_ENV: "preview" }), "preview", "a preview server");
assert.equal(serverReportEnvironment({}), null, "a server on a PC sends nothing");
assert.equal(serverReportEnvironment({ SENTRY_REPORT_LOCAL: "1" }), "local", "unless asked, and then labelled local");

console.log("check-monitoring: all checks passed");
