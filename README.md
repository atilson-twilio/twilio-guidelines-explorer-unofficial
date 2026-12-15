# Twilio SMS, Voice & RCS Guidelines Explorer

A searchable, filterable table of Twilio's per-country [SMS](https://www.twilio.com/en-us/guidelines/sms),
[Voice](https://www.twilio.com/en-us/guidelines/voice), [RCS](https://www.twilio.com/en-us/guidelines/rcs) and
[Porting](https://www.twilio.com/en-us/guidelines/porting)
guidelines, for answering questions like *"which
countries can we reach by SMS or voice from out-of-country numbers?"*

If you have access to Twilio's internal **Weather Report** sheet (phone number, porting, short code and
alphanumeric sender ID availability, with list prices), you can optionally merge it into your **local copy**.
That data is never committed or published: this repository contains only what's on
Twilio's public guideline pages. See [Add the Weather Report (local only)](#add-the-weather-report-local-only).

## Use it

**Download this repository** (green **Code** button → **Download ZIP**, or `git clone`), unzip it, and
**open `ui/index.html` in a browser.** That's it: no install or server, and it works offline. The data is
built in (see the scrape date at the top of the page).

- **Saved views** (top buttons) answer common questions, e.g. *SMS from out-of-country numbers* or
  *Voice from out-of-country numbers*.
- **Search** (`/` to focus) looks through every field, including long notes that aren't currently shown.
  Use quotes for phrases: `"verified caller id"`. When a match is in a hidden column, the row says where,
  with a link to show it.
- **Country lists**: paste or type several countries separated by commas, semicolons, tabs or new lines
  (e.g. a column copied from a spreadsheet) to show just those. Names, ISO codes and common aliases
  (USA, UK, UAE, Czechia…) all work; anything not recognised is listed next to the row count.
- **Column filters**: click ⏷ in a header to filter by status (Supported / Limited / Not supported …) or
  by text. The counts show how many countries each choice leaves.
- **Sort** by clicking a header. Click a **cell** for its full text and a link to Twilio's page. Click a
  **country** for everything Twilio publishes about it.
- **Compare**: tick 2 or more countries, then choose *Compare side by side*. Differences are highlighted.
- **Columns**: add any of the ~95 available fields.
- **Export CSV** downloads exactly what's on screen. **Copy link** copies a URL that reopens the current view.
- **Changes** lists what changed in Twilio's text between scrapes. Changed cells are outlined.
- **Help Center articles**: the *Alphanumeric sender ID* and *Short codes* views include a link column to the
  country's Twilio Help Center article: alphanumeric sender ID registration (documents required) and short code
  best practices. The same links appear in those columns' "more info" links and in the country panel.
- **RCS**: the *RCS* view covers the 22 countries with Twilio RCS guidelines. It shows:
  - **List prices** (USD) from each country's Twilio pricing page: *Outbound text* (RCS Basic, or RCS Rich in the
    US and Canada, charged per segment), *Outbound rich* (RCS Single, or RCS Rich Media) and *Inbound*.
  - **Only what differs between countries.** Most of the RCS guideline text is the same everywhere. A link above the
    table opens that **standard text** once. The rows show *Key requirements* (tags such as *Attestation letter* or
    *Brand approval email*), *Carrier-specific requirements*, the *Approval path* after Twilio's review, and
    *Other differences*.
  - **Tag filter:** filter *Key requirements* by tag, e.g. every country that needs a brand verification letter.

  Tags and summaries are derived from Twilio's wording, so they are a reading aid only. Click a cell for Twilio's
  full text. The original columns (Prerequisites, Restrictions, Timeframe…) are still available under **Columns**.
  *Overview* has an *RCS supported* column: supported when Twilio publishes RCS guidelines for the country, which is
  how Twilio lists where it offers RCS.
- **Porting**: *Porting requirements* shows Twilio's porting guidelines (28 countries) in full. For porting cells,
  the "more info" links go to the porting guideline page, then the country's porting FAQ on help.twilio.com
  (found automatically from the porting page).

With the Weather Report merged locally, you also get:

- **Weather Report columns** (green group header), next to the matching guideline column. A **dashed
  orange outline** means the two sources disagree. **The Weather Report wins**: the guideline column then shows
  the Weather Report's answer, marked *per Weather Report*, with the guideline page's text in the cell details.
  The same happens where the guideline page has no answer. Status changes in the last 90 days are noted under
  the badge.
- Three extra saved views: *Phone numbers*, *Number porting* (porting status by number type) and *Guidelines vs
  Weather Report* (every disagreement). Porting cells also link to the regulatory requirements page.

> Status badges (✓ / ! / ✕) are derived automatically from Twilio's wording and are a reading aid only.
> Twilio's linked guideline page is always the authoritative source.

## Refresh the data

Requires Node.js 18 or newer.

```sh
npm install
npm run scrape        # ~2 minutes; rewrites ui/data.js and data/
```

### Refresh from the page

Run `npm start` and open <http://localhost:4173>. The **Refresh data** button (top right) then runs the scrape
and shows its progress, and the page reloads with the new data when it finishes. If the scrape fails, the
existing data is kept and the output is shown. The server listens on 127.0.0.1 only (`PORT=8080 npm start` to
change the port). Opened straight from `ui/index.html`, the button explains how to refresh instead.

If the data is more than 7 days old, a warning banner appears at the top of the page (in either mode). It can
be dismissed for the current browser session.

### Add the Weather Report (local only)

The Weather Report is an internal Twilio Google Sheet. It is read from CSV exports rather than the Google API,
and kept out of git: `weather-report-data/`, `data/local/` and `ui/data.local.js` are all in `.gitignore`.

1. In the sheet, for each of the 4 tabs: **File → Download → Comma-separated values (.csv)**.
2. Put the files in `weather-report-data/` (any file names work; tabs are recognised by their columns).
3. Run `npm run weather` to merge them in a second, without re-scraping. `npm run scrape` also merges whatever
   is in that folder.

The merge writes `ui/data.local.js` (loaded by `ui/index.html` in place of `ui/data.js`) and `data/local/`.
The published `ui/data.js` and `data/*.json` are never touched by it. Remove the CSVs and run `npm run scrape`
to go back to the public data; the local files are deleted.

The merge prints any Weather Report country it couldn't match to a guideline page; add spellings to
`COUNTRY_ALIASES` in [scraper/weather.js](scraper/weather.js). Status mapping: GA / API & Console / Standard
Porting / Pre-registration → supported; Private Offering / Beta / By request through Sales / Custom Porting /
Paused → limited; Not Available / Unavailable → not supported. A country missing from a tab shows as *Not listed*.
Prices are Twilio list prices as written in the sheet (decimal commas converted to points).

### Help Center articles

The scrape also reads two [Twilio Help Center](https://help.twilio.com) sections:
[SMS](https://help.twilio.com/sections/205104768-SMS) (alphanumeric sender ID registration) and
[Short Codes](https://help.twilio.com/sections/205112927-Short-Codes) (best practices). help.twilio.com is a
JavaScript app, but it loads each section's article list from a public JSON endpoint
(`https://www.twilio.com/console/help-center/v1/knowledge-base/sections/<id>`), so this is one request per
section, with no browser. Articles are picked by title (e.g. *…Register Your Alphanumeric Sender ID in Kenya*,
*Brazil Short Code Best Practices*) and matched to a country by the name in the title. New articles are picked up
automatically. A title the scraper can't match to a country is printed; add its spelling to `TITLE_ALIASES` in
[scraper/help.js](scraper/help.js). If the Help Center can't be reached, the previous links are kept.

### RCS pricing and summaries

For each RCS country the scrape also fetches its SMS pricing page (`twilio.com/en-us/sms/pricing/<iso>`). The
*RCS pricing* table is in the page's static HTML ([scraper/rcs.js](scraper/rcs.js)), so this adds one request
per RCS country. If the pricing pages can't be reached, the previous prices are kept. Price changes appear under
**Changes** like any other value.

The summaries need no requests. A guideline line is *standard* when it appears on at least a third of the RCS
pages. Lines are compared after evening out quotes, hyphens and the country's own name, and near-identical
rewordings also count as standard. What remains is country-specific. Document tags are keyword patterns
(`TAGS` in [scraper/rcs.js](scraper/rcs.js)); add one there when Twilio starts asking for something new. The
derived `rcs.summary.*` columns are left out of the changelog, which already records the changes to the text
they're built from.

### Scrape options

Options: `npm run scrape -- --only GB,US` makes a quick test run that writes nothing. `--force` overrides the
safety check, which refuses to overwrite good data if a scrape returns far fewer countries or columns than
the last one (e.g. after a Twilio site redesign).

### Automatic weekly refresh

[.github/workflows/refresh.yml](.github/workflows/refresh.yml) re-scrapes every Monday and commits any changes,
so the data in the repository stays current: download or `git pull` to get the latest. You can also run it any
time from the Actions tab. It needs **Settings → Actions → General → Workflow permissions: Read and write**.
The workflow fails rather than commit if the data contains any Weather Report fields.

## Customise

- **Saved views:** edit [ui/presets.js](ui/presets.js). Hover a column in the Columns picker to see its id.
- **Look and feel:** [ui/styles.css](ui/styles.css). Colours are CSS variables at the top, and dark mode
  follows the OS setting.
- **App behaviour:** [ui/app.js](ui/app.js). Plain JavaScript with no framework or build step.

## How it works

```
scraper/
  raw.js        fetches the SMS, Voice, RCS and Porting index pages, then every country page (4 at a time, with retries)
  parse.js      turns each page's tables into { section, column, row, text, html } fields
  normalize.js  merges SMS + Voice + Porting per country (and finds each porting FAQ link), standardises names, classifies each value's status, diffs runs
  help.js       adds the Help Center article link columns
  rcs.js        adds RCS list prices (per-country pricing pages) and the RCS summary columns (standard vs country-specific text)
  weather.js    reads the Weather Report CSVs, adds wr.* columns and cross-checks them against the guidelines
  output.js     writes the files below and records changes
  scrape.js     entry point for `npm run scrape`
  merge-weather.js  entry point for `npm run weather`
weather-report-data/  (local only) CSV exports of the Weather Report sheet's tabs
data/
  guidelines.json  the normalized dataset (handy for other tools)
  changelog.json   value-level changes detected on each run
  local/           (local only) the same two files with the Weather Report merged in
ui/
  index.html, app.js, styles.css, presets.js
  data.js          generated: window.GUIDELINES = { columns, countries, changelog }
  data.local.js    (local only) generated: the same, with the Weather Report merged in
```

Each column has an id such as `voice.callerid.outbound.international` (channel · table · sub-column · row).
Weather Report columns use the channel `wr` (e.g. `wr.shortcode.availability`, `wr.numbers.mobile.list-price`).
A column's `compare` names the column in the other source that answers the same question, and each country's
`conflicts` lists the cells where the two disagree.
Each value keeps Twilio's text (`t`), lightly sanitised HTML when it contains links or lists (`h`), and a status
(`s`): `yes`, `limited`, `notRequired`, `required`, `no`, `info` (free text) or `na` (blank / N/A).

The scraper uses only the public guideline pages, with a low request rate. If Twilio changes the page
layout, the scrape will fail its safety check rather than publish bad data. Start debugging in `parse.js`.
