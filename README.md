# LE OSINT Framework: Investigation Desk

**Live site:** https://glretief-ux.github.io/LE-OSINT-Framework/  ·  **Offline copy:** download [`dist/le-osint-framework.html`](dist/le-osint-framework.html) and open it in any browser.  ·  **User guide (PDF):** [`docs/LE-OSINT-Framework-User-Guide.pdf`](docs/LE-OSINT-Framework-User-Guide.pdf)

An open-source intelligence (OSINT) desk for **law enforcement investigators**. Sources are organised by *line of enquiry* (Person, Communications, Goods & transport, Money & companies, Digital infrastructure, Places & media, General research, Procedure & reporting) instead of one alphabetical tree.

- **690+ free resources** in 50 categories (reviewed September 2026: 54 new or updated sources, dead or unreliable ones removed), including law-enforcement additions (marked **LE+**). **Paid services are deliberately excluded**: every link is free, or a free tier that works without payment (some need a free account, flag `R`).
- **Start screen**: four large buttons (container, air cargo, passenger, vessel). Each opens one box for the number you have and the steps to work through, using the tools below. **All tools** lists every section. The steps are in `assets/start.js`.
- **Manifest analyser**: add PDF ship manifests or bills of lading (read in your browser, never uploaded). Splits a manifest into its consignments and puts those with the most risk flags first, each on its own card with parties, goods, route, containers and the line every flag came from. Port and country names only count in routing and address fields, and goods words only in the goods description, so a company or vessel called "Santos" is not flagged. On request it checks each importer and exporter: free company registers (GLEIF, France, Norway), website domain and age, and whether the address and telephone number match the company website. Text PDFs only; scans need OCR first.
- **Track a container**: checks the number, names the owner and the shipping line, and opens the line's own tracking page (number filled in for Maersk, MSC and ONE, copied for the others; Track-Trace for any line). Paste the movements from that page to get a timeline with the days per stop and flags for transshipment, long stops, a changed seal, a cocaine source or transit region and a different port of discharge. Optional live movements for Hapag-Lloyd and CMA CGM through your own worker and keys: see [`tools/container-proxy`](tools/container-proxy/README.md) (not yet tested with real keys).
- **Case playbooks**: step-by-step guides for 8 case types (drugs in a container, suspect's online footprint, online fraud, crypto laundering, missing / wanted person, firearms, human trafficking, vessel of interest), with every step linked to its sources and tools and a tick-list to track progress.
- **Suspect profile**: enter what you know about a suspect; get targeted searches per identifier, intelligence gaps, findings with pivots, and a report (also available on its own as `profiler.html`).
- **World ports directory**: 3,802 commercial seaports from the NGA World Port Index (April 2025) with UN/LOCODE codes, harbour size and type, plus 14,700 further UN/LOCODE port locations (release 2024-2). Search by country, port name or code; copy codes, open the port on a map or sea chart, export to CSV.
- **HS code finder**: all 6,939 chapters, headings and 6-digit subheadings of the Harmonized System (HS 2022). Search by code or words, browse chapter → heading → subheading, filter by enforcement interest (drug precursors, narcotics, arms, excise goods, frequent cover loads, high-value goods, medicines), and open each code in EU TARIC.
- **Shipping lines**: 109 ocean carriers (global and regional container lines, feeders, ro-ro, reefer and freight-ferry operators, plus merged and defunct lines still seen on old paperwork) in a searchable dropdown, with SCAC codes, container owner prefixes, alliance, head office, website and tracking links. Type a container or bill-of-lading number to identify the line (container check digit is verified), then open the carrier's tracking, SeaRates, a sanctions search or seizure news.
- **Flight tracker**: enter a flight number (SN2591), ICAO callsign (BEL2591), registration or ICAO hex. The tool shows the scheduled route on a map and the aircraft details (type, registered owner, photo) from [adsbdb](https://www.adsbdb.com/); **Show live position** opens the free, unfiltered [adsb.lol](https://adsb.lol/) live map in a new tab, filtered to that flight or aircraft (the live maps cannot be embedded in another site). **Aircraft in this area** opens all live traffic around the map centre. Optional: deploy the free Cloudflare Worker in `tools/flight-proxy/worker.js` and enter its address under *Live data connection* to draw the aircraft live on the tool's own map with track, altitude, speed and squawk alerts (7500/7600/7700), refreshed every 10 seconds. Needs internet. Map by [Leaflet](https://leafletjs.com/) (BSD-2).
- **Stolen vehicles (VIN check)**: enter a VIN (and optionally the plate). The VIN is validated (length, illegal letters, check digit), decoded offline (manufacturer, country, model year, plant, serial) and, when you press the button, by NHTSA, and you get 30 free public stolen-vehicle checks in 25 countries (police, ministry and registry services, e.g. CRIMNET Italy, Policie ČR, police.hu, politi.dk, RDW, CPIC, NICB VINCheck, REPUVE, NZ Police), each with what it needs (VIN or plate), a result selector (no record / HIT / could not check), case-log button and a copyable check summary. Also lists the law-enforcement-only systems (Interpol SMV, SIS, EUCARIS, NCIC), free supporting checks and countries without a free public check.
- **Drug precursors (INCB Tables I and II)**: every substance in Table I (27 entries, including the 2024 fentanyl and amphetamine/MDMA designer precursors) and Table II (8) of the 1988 UN Convention, plus non-scheduled chemicals of concern. Search by name, other name, CAS number or HS code to see whether a chemical is under international control, its table, role (precursor, reagent, solvent), the drugs it is used to make, the year it was placed under control, CAS and HS codes (with links to the HS codes tab, EU TARIC and PubChem). Search a drug (e.g. fentanyl, ecstasy, heroin) to list its precursors.
- **Air cargo**: checks an air waybill (AWB) number (mod-7 check digit, issuing airline, tracking link), 156 cargo airlines with IATA / ICAO codes and AWB prefixes, and 5,300+ airports by IATA or ICAO code (OurAirports, public domain) with map, live traffic and departures links.
- **Visas**: choose the country that issued a passport and the country you want to visit, and get the entry requirement (visa free with the permitted stay, visa on arrival, eTA, e-visa, visa required or no admission), a plain-language explanation, the reverse direction and links to confirm it (IATA Travel Centre, official-site search, Wikipedia visa policy). A world map is coloured for the chosen passport (click a country to choose it) and a filterable table lists every destination for that passport, with CSV export. 199 countries and territories, 39,000+ pairs, from the [Passport Index dataset](https://github.com/imorte/passport-index-data) (MIT, February 2026); borders from Natural Earth (public domain). Works offline, no map tiles are loaded. Ordinary passports and short visits only: always confirm with the embassy or the IATA Travel Centre.
- **Risk checklist**: 40 sea-container and 15 air-cargo / express manifest and booking risk indicators, each with the reason and a public source (Europol, EUDA, WCO, UNODC, FATF and others). Tick what applies and send the list to the case summary.
- **Case summary**: a one-page control or seizure summary (case, transport, parties, goods, risk indicators, actions, exhibits). Saved in the browser only; print or save as PDF, or copy as text.
- **Container owner lookup**: the toolbox and the Shipping lines tab now name the registered owner of a container prefix (178 BIC owner codes checked against the BIC register in October 2026, including leasing and tank companies, and codes that are no longer registered).
- **Country sources** for 24 countries: company registers, gazettes, courts, wanted lists and marketplaces.
- **One search bar**: type one selector (username, email, phone, domain, IP, MAC, container number, air waybill, flight number, passport or ID number, IMO/MMSI, crypto wallet, file hash, VIN, aircraft registration, CVE…). The type is detected automatically and every source that accepts it opens with the value already filled in (170+ search templates). If the guess is wrong, one tap changes the type. Passport and ID numbers are recognised but never sent to any site.
- **Flow chart**: a Mural-style, left-to-right board of sticky notes. Start at the hub on the left, click a coloured line of enquiry to open its categories, click a category to open its sources, and click a source card to open the site. Find, zoom, drag and fit controls are included, and cards that accept your current selector are outlined in green.
- **Spider-web map**: all sources drawn as a web around a central hub. Click a line of enquiry to spin out its categories, click a category to spin out its sources, and click a source to open it. Find, zoom, drag and fit controls are included, and sources that accept your current selector are highlighted.
- **Run sheet**: after you enter a selector, every matching search is listed as a checklist grouped by line of enquiry. Opening a search ticks it off, a progress bar shows what is left, **Log** adds the search to the case log with a UTC timestamp, and **Copy run sheet** puts the whole list (with ticks and URLs) on the clipboard for your report.
- **Browse mode**: with the search bar empty, the left rail lets you browse all sources by line of enquiry, with a filter across all of them.
- **Toolbox** that runs entirely in the browser (nothing is uploaded):
  - Case log with UTC timestamps and file hashing, export to CSV/JSON
  - File hash calculator (MD5, SHA-1, SHA-256)
  - EXIF / GPS metadata viewer
  - ISO 6346 container check digit, IMO / MMSI, VIN and IBAN validators
  - Crypto address identifier (BTC, ETH/EVM, TRON, LTC, XMR, XRP, DOGE, SOL)
  - Phone number analyser (country, mobile or fixed, all search formats) and IMEI check-digit validator
  - Coordinate converter (decimal / DMS) with links to 9 map and satellite services
  - Username and email permutation generator
  - Google dork builder (Google, Bing, DuckDuckGo, Yandex)
  - Timestamp converter with X/Twitter and Discord snowflake ID decoding
  - Base64 / URL / hex / ROT13 encoder and URL defang / refang
- **Flags** on every link: `T` local tool · `D` dork · `R` free login · `L` LE/government only · `F` free for verified law enforcement · `new` added in the latest review · `A` may alert the subject · `P` privacy/legal caution.
- **Weekly automatic link check** that opens a GitHub issue listing broken links (run it once by hand after uploading: Actions → Weekly link check → Run workflow).
- **Offline single-file version** (`dist/le-osint-framework.html`) for restricted or air-gapped machines.

## Law-enforcement additions (LE+)

| Category | What it adds |
|---|---|
| Maritime & Containers | AIS tracking, Equasis, IMO GISIS, ITU MARS, port-state control, carrier container tracking, BIC codes, bills of lading |
| Customs & Trade | HS / TARIC / EBTI, EORI, VIES, AEO, trade statistics, counterfeit / IP databases |
| Drug Intelligence | UNODC, EUDA, NPS early warning, INCB precursors, chemical lookup, pill identification, slang and emoji codes |
| Sanctions, PEPs & Watchlists | OpenSanctions, OFAC, EU, UN, UK lists, debarment, FATF |
| Wanted & Missing Persons | Interpol notices, EU Most Wanted, FBI, NCA, Belgian police |
| Financial Crime & Fraud | IBAN / BIC, investment-scam warning lists, Egmont, CARIN |
| LE Request Portals | Meta, Google, Apple, Microsoft, X, TikTok, Snap, Discord, Uber, Airbnb, Binance, Coinbase, Europol SIRIUS, EU e-Evidence |
| Exploitation & Trafficking Reporting | NCMEC, INHOPE, IWF, Europol Trace an Object, ICSE |
| Firearms, Wildlife & Cultural Property | iTrace, Small Arms Survey, iARMS, CITES, Interpol stolen works of art |
| International Cooperation | Interpol, Europol, Eurojust, WCO, UNODC, Frontex, CEPOL |
| Legal & Ethics | Berkeley Protocol, EU LED 2016/680, AI Act, Budapest Convention, ECHR Art. 8 |

## Publish it on GitHub Pages (web browser only, no Git needed)

1. On GitHub, click **New repository**. Name it e.g. `LE-OSINT-Framework`, choose **Public** (GitHub Pages is free for public repos), tick **Add a README**, and click **Create repository**.
2. Unzip `le-osint-framework.zip` on your computer.
3. In the repository, click **Add file → Upload files** and drag in **everything inside** the unzipped folder (`index.html`, `assets`, `data`, `dist`, `tools`, `README.md`, …). Click **Commit changes**.
4. The `.github` folder is hidden on some computers and iPads. If it did not upload, click **Add file → Create new file**, type the name `.github/workflows/link-check.yml`, paste the contents of that file, and commit.
5. Go to **Settings → Pages**. Under *Build and deployment* choose **Deploy from a branch**, branch **main**, folder **/ (root)**, and click **Save**.
6. After a minute the site is live at `https://<your-username>.github.io/LE-OSINT-Framework/`.
7. Optional: **Actions → Weekly link check → Run workflow** to run the first link check now.

## Byte, the helper

The blue robot in the corner answers questions from the data built into the site (nothing is sent anywhere, no AI service is called). Examples:

- Paste a **container number**: Byte checks the ISO 6346 check digit, identifies the owner (BIC register) and the carrier, and opens the carrier's own tracking page (number filled in where the page allows it, otherwise copied to the clipboard). Lessor prefixes go to a multi-carrier tracker.
- **B/L number** (carrier found from its SCAC), **IMO / MMSI**, **AWB** (check digit, airline, tracking page), **flight number**, **VIN**: sent to the right tab or source.
- Data questions: "how many shipping lines are there?", "which lines are in the Gemini alliance?", "port code for Antwerp", "airport code for Brussels", "which airline has AWB prefix 235?", "HS code for cocaine", "is acetic anhydride a precursor?", "which sources can check a Telegram username?", "company registers in Germany".

Byte cannot read live tracking status itself: carrier sites do not allow other sites to pull their data, so it opens the right page for you. The logic is in `assets/byte-brain.js` (hooks `brain` and `brainFallback` of `byte.js`); it only uses the files in `data/`, so updating those updates Byte too.

## Optional: live flight data proxy

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com/) (free account), open **Workers & Pages → Create → Create Worker**, give it a name and click **Deploy**.
2. Click **Edit code**, replace everything with the contents of `tools/flight-proxy/worker.js`, and click **Deploy**.
3. Copy the worker address (`https://<name>.<account>.workers.dev`), open **Flight tracker → Live data connection (advanced)**, paste it and click **Save**. The setting is stored in that browser only.

## Adding or editing links

All links live in one file: **`data/links.js`**. Open it on GitHub, click the pencil icon, edit, and commit. The format is explained at the top of the file:

```
# Category name [LE+]
## Sub-category
> A guidance note shown under the sub-category
Site name | https://example.com/search?q={q} | R | name,org | What the site gives you (optional)
```

- `{q}` marks where the selector goes. List the selector types the URL accepts in the last column.
- Flags: `T D R L A P` (see above). Please do not add paid services.
- After editing, regenerate the offline file with `python tools/build_standalone.py` (or ask a colleague with Python to do it). The online site does not need this step.

## Operational security

- Use an approved, non-attributable research environment and research accounts only.
- There is no tracking, analytics or back-end. Your selector goes to the site you click. These functions send data when you press their button: the Manifest analyser's company checks, the Flight tracker (adsbdb.com), the NHTSA VIN look-up and, if you set it up, live container movements. Map pictures (Esri) and fonts (Google) are loaded from outside. Help → Privacy lists everything.
- The case log, case summary and suspect profile are stored unencrypted in the browser. On a shared computer, export and clear them when you finish.
- Search a file hash before uploading any file to a public sandbox.
- Do not paste case material into public translation or AI services unless your agency has approved them.
- Facial-recognition services (`P`) are restricted or prohibited in many jurisdictions. Get legal approval first.

## Disclaimer

Listed resources are third-party services and are not endorsed. Availability, terms and legality differ by country. Your legal authority decides what you may do, not the availability of a tool. Verify every finding with a second source.

## Credits

Category list originally inspired by [OSINT Framework](https://github.com/lockfale/OSINT-Framework) by Justin Nordine. EXIF reading uses [exifr](https://github.com/MikeKovarik/exifr) (MIT).

## License

MIT. See [LICENSE](LICENSE).
