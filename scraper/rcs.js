// RCS additions to the dataset, built after normalize():
//
// 1. Pricing: Twilio's per-country pricing page (twilio.com/en-us/sms/pricing/<iso>) has an "RCS
//    pricing" table in its static HTML. One request per RCS country adds three price columns.
//    Pricing models differ by country: most list RCS Basic / RCS Single outbound and RCS inbound;
//    the US and Canada list RCS Rich and RCS Rich Media, each outbound and inbound.
//
// 2. Summary: most of the RCS guideline text is the same for every country. Lines that appear on
//    at least a third of the RCS pages are "standard" and stored once (dataset.rcsStandard); what is
//    left over is what's specific to a country. Derived columns show that, plus document tags and
//    the approval path. Twilio's full text stays in the original rcs.guidelines.* columns.

import * as cheerio from "cheerio";
import { fetchText, mapLimit } from "./fetch.js";

const PRICING_URL = (iso) => `https://www.twilio.com/en-us/sms/pricing/${iso.toLowerCase()}`;
const G = "rcs.guidelines.";

// ---------------------------------------------------------------------------
// Pricing
// ---------------------------------------------------------------------------

export const PRICE_COLUMNS = [
  {
    id: "rcs.pricing.outbound-text",
    label: "Outbound text",
    description:
      "Twilio list price per outbound RCS text message (USD): RCS Basic in most countries, RCS Rich (charged per segment) in the US and Canada. From the country's Twilio pricing page; carrier fees may apply.",
  },
  {
    id: "rcs.pricing.outbound-rich",
    label: "Outbound rich",
    description:
      "Twilio list price per outbound rich RCS message (USD): RCS Single in most countries, RCS Rich Media in the US and Canada. From the country's Twilio pricing page; carrier fees may apply.",
  },
  {
    id: "rcs.pricing.inbound",
    label: "Inbound",
    description: "Twilio list price per inbound RCS message (USD). From the country's Twilio pricing page.",
  },
].map((c) => ({ ...c, channel: "rcs", group: "pricing", groupLabel: "RCS pricing", sub: null, kind: "price", numeric: true }));

const squash = (s) => String(s || "").replace(/\s+/g, " ").trim();

/**
 * Parse the RCS pricing table on a Twilio SMS pricing page.
 * @returns {{ prices: { tier: string, direction: "Outbound"|"Inbound", price: number, text: string }[], note: string } | null}
 */
export function parseRcsPricing(html) {
  const $ = cheerio.load(html);
  const anchor = $("#rcs-pricing").first();
  if (!anchor.length) return null;
  // The table is the first pricing table after the "RCS pricing" heading in document order.
  const all = $(".pricing-table, #rcs-pricing").toArray();
  const table = all.slice(all.indexOf(anchor[0]) + 1).find((n) => $(n).is(".pricing-table"));
  if (!table) return null;

  const heads = $(table).find("thead th").toArray().map((th) => squash($(th).text()));
  const row = $(table).find("tbody tr").first().find("td").toArray().map((td) => squash($(td).text()));
  const prices = [];
  heads.forEach((head, i) => {
    const m = head.match(/^(.*?)\s*(Outbound|Inbound)\*?$/i);
    const p = (row[i] || "").match(/\$\s?(\d+(?:\.\d+)?)/);
    if (!m || !p) return;
    prices.push({ tier: m[1] || "RCS", direction: m[2][0].toUpperCase() + m[2].slice(1).toLowerCase(), price: +p[1], text: `$${p[1]}` });
  });
  if (!prices.length) return null;

  // The footnote paragraph that follows the table ("* Learn more about RCS character limits…").
  let note = "";
  for (let n = $(table).next(); n.length && !note; n = n.next()) {
    const t = squash(n.text());
    if (/^\*/.test(t)) note = t.replace(/^\*\s*/, "");
  }
  return { prices, note };
}

/** Fetch the RCS pricing of every RCS country. Pages without an RCS table are reported, not fatal. */
export async function fetchRcsPricing(dataset, { concurrency = 4 } = {}) {
  const countries = dataset.countries.filter((c) => c.urls.rcs);
  const out = {};
  const errors = [];
  await mapLimit(countries, concurrency, async (c) => {
    const url = pricingUrlFor(c);
    try {
      const { html } = await fetchText(url);
      const parsed = parseRcsPricing(html);
      if (parsed) out[c.iso] = { url, ...parsed };
      else errors.push(`${c.iso}: no RCS pricing table on ${url}`);
    } catch (err) {
      errors.push(`${c.iso}: ${err.message}`);
    }
  });
  if (!Object.keys(out).length) throw new Error(`no RCS prices found (${errors.slice(0, 3).join("; ")})`);
  return { pricing: out, errors };
}

/** The pricing page the guideline's Pricing cell links to, else the usual URL for the country. */
function pricingUrlFor(c) {
  const m = (c.values[G + "pricing"]?.h || "").match(/https:\/\/www\.twilio\.com\/[a-z-]+\/sms\/pricing\/[a-z]{2}/i);
  return m ? m[0] : PRICING_URL(c.iso);
}

const escHtml = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

/** Add the price columns to a normalized dataset (mutates it). Returns the number of countries priced. */
export function addRcsPricing(dataset, pricing) {
  let priced = 0;
  for (const c of dataset.countries) {
    const p = pricing[c.iso];
    if (!p) continue;
    priced++;
    c.urls.rcsPricing = p.url + "#rcs-pricing";
    // Every price cell carries the country's whole RCS price table and footnote for the cell popover.
    const h =
      `<ul>${p.prices.map((x) => `<li><b>${escHtml(x.tier)} ${x.direction.toLowerCase()}:</b> ${escHtml(x.text)}</li>`).join("")}</ul>` +
      (p.note ? `<p><i>${escHtml(p.note)}</i></p>` : "") +
      `<p><a href="${escHtml(c.urls.rcsPricing)}">Twilio RCS pricing for ${escHtml(c.name)}</a></p>`;
    // "$0.0979 · RCS Basic"; a lone generic "RCS" tier (most inbound prices) needs no label.
    const line = (x) => (/^rcs$/i.test(x.tier) ? x.text : `${x.text} · ${x.tier}`);
    const cell = (list) => (list.length ? { t: list.map(line).join("\n"), h, s: "info", n: list[0].price } : null);
    const outbound = p.prices.filter((x) => x.direction === "Outbound");
    const values = {
      "rcs.pricing.outbound-text": cell(outbound.slice(0, 1)),
      "rcs.pricing.outbound-rich": cell(outbound.slice(1)),
      "rcs.pricing.inbound": cell(p.prices.filter((x) => x.direction === "Inbound")),
    };
    for (const [id, v] of Object.entries(values)) if (v) c.values[id] = v;
  }
  placeColumns(dataset, PRICE_COLUMNS);
  return priced;
}

/** Copy the pricing columns from a previous dataset (used when the pricing pages can't be reached). */
export function carryOverRcsPricing(prev, next) {
  if (!prev?.columns.some((c) => c.group === "pricing" && c.channel === "rcs")) return false;
  const ids = PRICE_COLUMNS.map((c) => c.id);
  const prevByIso = new Map(prev.countries.map((c) => [c.iso, c]));
  for (const c of next.countries) {
    const p = prevByIso.get(c.iso);
    if (!p) continue;
    for (const id of ids) if (p.values[id]) c.values[id] = p.values[id];
    if (p.urls.rcsPricing) c.urls.rcsPricing = p.urls.rcsPricing;
  }
  placeColumns(next, PRICE_COLUMNS);
  return true;
}

// ---------------------------------------------------------------------------
// Standard text vs country-specific text
// ---------------------------------------------------------------------------

// Fields compared line by line. Regulatory bodies and other options are published for so few
// countries that they are country-specific as a whole.
const COMPARED = ["prerequisites", "restrictions", "requirements", "timeframe", "next-steps", "pricing"];
const WHOLE = ["regulatory-bodies", "other-options"];
const STANDARD_SHARE = 1 / 3;
// A country line this similar (shared words) to a standard line is a rewording of it, not a difference.
const NEAR_DUPLICATE = 0.75;

/** Comparable form of a line: lower case, plain quotes and hyphens, the country's own name replaced. */
function lineKey(line, country) {
  const n = (s) =>
    s
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[-‐–—]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  return n(line)
    .split(n(country.name))
    .join("{country}")
    .replace(/\bthe \{country\}/g, "{country}")
    .replace(/[.:;,]+$/, "")
    .trim();
}

const words = (key) => new Set(key.match(/[a-z0-9{}$%#]+/g) || []);
function similarity(a, b) {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / (a.size + b.size - shared || 1);
}

const linesOf = (v) => (v?.t || "").split("\n").map((s) => s.trim()).filter(Boolean);

/**
 * Split each compared field into standard lines (shared by many countries) and per-country lines.
 * @returns {{ standard: Record<string, string[]>, specific: Map<string, Record<string, string[]>> }}
 */
export function splitStandard(countries) {
  const standard = {};
  const specific = new Map(countries.map((c) => [c.iso, {}]));
  for (const field of COMPARED) {
    const id = G + field;
    const counts = new Map();
    const firstSeen = new Map(); // key → display text, with the country name as [country]
    for (const c of countries) {
      for (const line of linesOf(c.values[id])) {
        const key = lineKey(line, c);
        if (!key) continue;
        if (!firstSeen.has(key)) {
          firstSeen.set(key, line.split(c.name).join("[country]"));
          counts.set(key, new Set());
        }
        counts.get(key).add(c.iso);
      }
    }
    const min = Math.max(3, Math.ceil(countries.length * STANDARD_SHARE));
    const stdKeys = [...counts].filter(([, isos]) => isos.size >= min).map(([k]) => k);
    const stdWords = stdKeys.map(words);
    standard[field] = stdKeys.map((k) => firstSeen.get(k));
    for (const c of countries) {
      specific.get(c.iso)[field] = linesOf(c.values[id]).filter((line) => {
        const key = lineKey(line, c);
        if (!key || stdKeys.includes(key)) return false;
        const w = words(key);
        return !stdWords.some((s) => similarity(w, s) >= NEAR_DUPLICATE);
      });
    }
  }
  for (const c of countries) for (const field of WHOLE) specific.get(c.iso)[field] = linesOf(c.values[G + field]);
  return { standard, specific };
}

// ---------------------------------------------------------------------------
// Derived columns
// ---------------------------------------------------------------------------

// Documents and checks named in a country's specific text. Keyword matches, so a reading aid only:
// the cell popover shows Twilio's full text.
const TAGS = [
  ["Brand verification letter", /brand verification letter/i],
  ["Attestation letter", /attestation letter/i],
  ["Agent verification form", /agent verification form/i],
  ["Letter of Authorisation", /letter of authori[sz]ation/i],
  ["Brand approval email", /brand (approval|validation) email|brand approval from/i],
  ["Third-party brand vetting", /\baegis\b/i],
  ["Company registration details", /\bCNPJ\b|\bACRA\b|BizFile|\bUEN\b|registration number|company legal information|legal name, registered address/i],
  ["Local sender ID registration", /\bSGNIC\b/i],
  ["Local-language content", /in (german|spanish|french|portuguese)\b|translatable to/i],
  ["Local contact number", /valid and active .* number \(\+\d+\)|use a contact phone number with the \+\d+/i],
  ["Website, ToS & privacy policy", /active website|privacy policy and terms of service|terms of service & privacy policy/i],
  ["Volume forecast", /volume forecast|expected (rcs )?traffic|frequency and volume|monthly sms volume/i],
  ["Existing SMS sender or campaign", /existing short code, toll free, or 10dlc/i],
  ["Message schedule", /message schedule/i],
  ["Premium-rate number check", /premium rate number/i],
  ["Demo video", /demo video/i],
  ["Onboarding by form, not Console", /submit this form|cannot be done in the twilio console/i],
  ["Separate sender for this country", /cannot be used to send messages in other countries|must be created separately/i],
  ["Carrier onboarding fees", /onboarding fee/i],
  ["Idle senders suspended", /suspend .*if no messaging traffic/i],
];
export const STANDARD_ONLY = "Standard requirements only";

// Lines that only introduce or point elsewhere, dropped from the derived text.
const FILLER = [
  /^(general requirements|carrier[- ]specific requirements|the required information includes|you need to provide the following details|also, be aware that)[.:,]?$/i,
  /^there are no unique carrier[- ]specific requirements\b/i,
  /^(learn more here|click to see pricing\b.*)\.?$/i,
  /^step \d+:/i,
];
const isFiller = (line) => FILLER.some((re) => re.test(line));

export const SUMMARY_COLUMNS = [
  {
    id: "rcs.summary.key-requirements",
    label: "Key requirements",
    description:
      "Documents and checks this country asks for beyond Twilio's standard RCS requirements. Derived from Twilio's wording by keyword: a reading aid only; click for the full text.",
    kind: "tags",
    none: STANDARD_ONLY, // the tag shown when nothing beyond the standard is asked for
    from: [G + "requirements", G + "restrictions", G + "prerequisites", G + "pricing"],
  },
  {
    id: "rcs.summary.carrier-requirements",
    label: "Carrier-specific requirements",
    description: "The part of Twilio's Requirements text that is specific to this country (the standard requirements are left out). Click for the full text.",
    kind: "text",
    from: [G + "requirements"],
  },
  {
    id: "rcs.summary.approval",
    label: "Approval path",
    description: "Who reviews an RCS sender after Twilio's internal review, from Twilio's Timeframe text.",
    kind: "text",
    from: [G + "timeframe"],
  },
  {
    id: "rcs.summary.other",
    label: "Other differences",
    description:
      "Prerequisites, restrictions, pricing notes, next steps, regulatory bodies and other options that differ from Twilio's standard RCS text for this country. Click for the full text.",
    kind: "text",
    from: [G + "prerequisites", G + "restrictions", G + "pricing", G + "next-steps", G + "regulatory-bodies", G + "other-options"],
  },
].map((c) => ({ ...c, channel: "rcs", group: "summary", groupLabel: "RCS summary", sub: null }));

const FIELD_LABEL = {
  prerequisites: "Prerequisites",
  restrictions: "Restrictions",
  pricing: "Pricing",
  "next-steps": "Next steps",
  "regulatory-bodies": "Regulatory bodies",
  "other-options": "Other options",
};

/** Who reviews the sender after Twilio: parsed from "…we submit it to X for approval." */
function approvalPath(c, countries) {
  const text = (c.values[G + "timeframe"]?.t || "").replace(/\s+/g, " ");
  const m = text.match(/we submit it to (.+?)(?: for approval)?\./i);
  if (!m) return null;
  const to = m[1];
  const parties = [];
  if (/\baegis\b/i.test(to)) parties.push("Aegis");
  if (/\bgoogle\b/i.test(to)) parties.push("Google");
  if (/\bCTA\b|canadian telecommunications association/i.test(to)) parties.push("CTA");
  if (/\bcarriers?\b/i.test(to)) parties.push("carriers");
  const lines = [`Twilio review → ${parties.length ? parties.join(", ") : to}`];
  // Flag copy errors such as a page naming another country's carriers.
  const other = countries.find((o) => o.iso !== c.iso && o.name.length > 3 && new RegExp(`\\b${o.name}\\b`, "i").test(to));
  if (other && !new RegExp(`\\b${c.name}\\b`, "i").test(to)) lines.push(`Note: Twilio's page says "${to}"`);
  return lines.join("\n");
}

/** Add the derived summary columns and dataset.rcsStandard (mutates the dataset). */
export function addRcsSummary(dataset) {
  const countries = dataset.countries.filter((c) => c.urls.rcs);
  if (!countries.length) return null;
  const { standard, specific } = splitStandard(countries);

  for (const c of countries) {
    const spec = specific.get(c.iso);
    const req = spec.requirements.filter((l) => !isFiller(l));
    const none = linesOf(c.values[G + "requirements"]).some((l) => /^there are no unique carrier[- ]specific requirements\b/i.test(l));

    // Tags come from the country-specific lines only, so standard text never tags every country.
    const tagText = [...spec.requirements, ...spec.restrictions, ...spec.prerequisites, ...spec.pricing].join("\n");
    const tags = TAGS.filter(([, re]) => re.test(tagText)).map(([t]) => t);
    c.values["rcs.summary.key-requirements"] = { t: (tags.length ? tags : [STANDARD_ONLY]).join("\n"), s: "info" };

    c.values["rcs.summary.carrier-requirements"] = req.length
      ? { t: req.join("\n"), s: "info" }
      : { t: none ? "None beyond the standard requirements" : "—", s: none ? "info" : "na" };

    const path = approvalPath(c, dataset.countries);
    if (path) c.values["rcs.summary.approval"] = { t: path, s: "info" };

    const other = Object.keys(FIELD_LABEL).flatMap((f) => {
      const lines = spec[f].filter((l) => !isFiller(l));
      return lines.length ? [`${FIELD_LABEL[f]}: ${lines.join("\n")}`] : [];
    });
    c.values["rcs.summary.other"] = other.length ? { t: other.join("\n"), s: "info" } : { t: "—", s: "na" };
  }

  const coverage = (id) => countries.filter((c) => c.values[id] && c.values[id].s !== "na").length;
  placeColumns(
    dataset,
    SUMMARY_COLUMNS.map((col) => ({ ...col, coverage: coverage(col.id) })),
  );

  dataset.rcsStandard = {
    countries: countries.length,
    fields: COMPARED.filter((f) => standard[f].length).map((f) => ({
      id: G + f,
      label: dataset.columns.find((col) => col.id === G + f)?.label || f,
      lines: standard[f],
    })),
  };
  return { countries: countries.length };
}

/** Put RCS columns after the last rcs.* column (replacing earlier copies), keeping groups together. */
function placeColumns(dataset, defs) {
  const ids = new Set(defs.map((d) => d.id));
  dataset.columns = dataset.columns.filter((c) => !ids.has(c.id));
  const metas = defs.map((d) => ({
    ...d,
    coverage: d.coverage ?? dataset.countries.filter((c) => c.values[d.id]).length,
  }));
  let at = -1;
  dataset.columns.forEach((c, i) => c.channel === "rcs" && (at = i));
  dataset.columns.splice(at >= 0 ? at + 1 : dataset.columns.length, 0, ...metas);
}
