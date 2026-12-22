/* LE OSINT Framework: track a container.
   1. identify the box and the shipping line, 2. open the line's own tracking page (number filled in or copied),
   3. put the journey on one timeline and flag transshipment, long stops and changes.
   Live events are optional: they need the small worker in tools/container-proxy and free keys from the shipping lines. */
(function () {
  "use strict";
  const host = document.getElementById("track");
  if (!host || !window.LE_LINES) return;
  const O = window.LE_OSINT;
  const $ = function (s) { return host.querySelector(s); };
  const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };
  const plain = function (s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };

  const LINES = window.LE_LINES.rows.map(function (r) { return { n: r[0], aka: r[1], scac: r[2].split(" ").filter(Boolean), pre: r[3].split(" ").filter(Boolean), web: r[7], trk: r[8], stt: r[9] }; });
  const LIVE = { "Hapag-Lloyd": "hlag", "CMA CGM": "cma" };
  const EVENTS = ["Gate in", "Loaded", "Departed", "Arrived", "Discharged", "Gate out", "Empty picked up", "Empty returned", "Rail or road", "Customs or inspection", "Other"];

  // ---------------------------------------------------------------- ports
  let byCode = null, byName = null;
  function ports() {
    if (byCode) return;
    byCode = {}; byName = {};
    const D = window.LE_PORTS; if (!D) return;
    D.wpi.concat(D.unl).forEach(function (r) {
      if (r[1] && !byCode[r[1]]) byCode[r[1]] = r[0];
      [r[0]].concat(typeof r[12] === "string" ? r[12].split(";") : []).forEach(function (n) { const k = plain(n); if (k.length > 3 && !byName[k]) byName[k] = r[0]; });
    });
  }
  function placeName(p) { ports(); const c = String(p || "").trim().toUpperCase(); return /^[A-Z]{2}[A-Z0-9]{3}$/.test(c) && byCode[c] ? byCode[c] + " (" + c + ")" : String(p || "").trim(); }
  const placeKey = function (p) { return plain(String(p || "").replace(/\([A-Z]{2}[A-Z0-9]{3}\)/, "").split(",")[0]); };

  // ---------------------------------------------------------------- the number
  function checkDigit(s) {
    const V = {}; let v = 10;
    for (let c = 65; c <= 90; c++) { if (v % 11 === 0) v++; V[String.fromCharCode(c)] = v; v++; }
    let sum = 0; for (let i = 0; i < 10; i++) sum += (/\d/.test(s[i]) ? +s[i] : V[s[i]]) * Math.pow(2, i);
    return (sum % 11) % 10;
  }
  const st = { num: "", kind: "", line: "", rows: [], dest: "", days: 7 };
  let conn = { url: "", code: "" };
  try { conn = Object.assign(conn, JSON.parse(localStorage.getItem("leosint.trackproxy") || "{}")); } catch (e) { /* storage blocked */ }

  host.innerHTML =
    '<h2 class="st-h">Track a container</h2>' +
    '<form class="st-form" id="tk-form" novalidate><label for="tk-in">Container or bill of lading number</label><div class="st-row"><input id="tk-in" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="MSCU1234566"><button type="submit" class="btn primary">Check</button></div><p class="st-hint">Checking happens in this browser. Nothing is sent until you open a tracking page.</p></form>' +
    '<div id="tk-box"></div>' +
    '<section id="tk-journey" hidden><h3 class="st-h3">The journey</h3>' +
    '<p class="tk-p">Copy the movements from the tracking page and paste them here, or add them by hand. The tool puts them in order and shows stops, transshipment and changes.</p>' +
    '<textarea id="tk-paste" rows="5" placeholder="Paste the movements here"></textarea>' +
    '<div class="tk-btns"><button type="button" class="btn primary" id="tk-read">Read movements</button><button type="button" class="btn ghost" id="tk-add">Add a movement by hand</button></div><p class="tk-msg" id="tk-msg" role="status"></p>' +
    '<div class="tk-opts"><label>Port of discharge on the bill of lading<input id="tk-dest" type="text" autocomplete="off" placeholder="Antwerp"></label><label>Flag a stop longer than (days)<input id="tk-days" type="number" min="1" max="90" value="7"></label></div>' +
    '<div id="tk-flags"></div><div id="tk-rows"></div>' +
    '<div class="tk-btns" id="tk-out" hidden><button type="button" class="btn primary" id="tk-case">Add to case summary</button><button type="button" class="btn ghost" id="tk-copy">Copy</button><button type="button" class="btn ghost" id="tk-clear">Clear movements</button></div>' +
    '<p class="st-hint">The journey is not saved. Dates such as 03/04/2026 are read as day first. Check each row against the tracking page.</p></section>' +
    '<details class="tk-set"><summary>Live movements inside this tool (optional)</summary>' +
    '<p class="tk-p">Shipping lines do not let other websites read their tracking. Hapag-Lloyd and CMA CGM offer a data connection with a key. If your unit runs the small worker in <code>tools/container-proxy</code>, enter its address and access code here and a <b>Get live movements</b> button appears for those lines.</p>' +
    '<div class="tk-opts"><label>Worker address<input id="tk-url" type="url" spellcheck="false" autocomplete="off" placeholder="https://container-proxy.your-unit.workers.dev"></label><label>Access code<input id="tk-code" type="password" autocomplete="off"></label></div>' +
    '<div class="tk-btns"><button type="button" class="btn" id="tk-save">Save on this computer</button><button type="button" class="btn ghost" id="tk-forget">Remove</button></div></details>';

  function lineOf(name) { return LINES.find(function (l) { return l.n === name; }); }
  function check(v) {
    const s = String(v || "").toUpperCase().replace(/[\s\-\/.]/g, ""), box = $("#tk-box");
    st.num = ""; st.line = ""; st.kind = "";
    if (!s) { box.innerHTML = '<p class="st-err">Type a number first, for example MSCU1234566.</p>'; return; }
    const isBox = /^[A-Z]{3}[UJZ]\d{7}$/.test(s), code = s.slice(0, 4);
    if (!isBox && /^[A-Z]{3}[UJZ]\d{5,8}$/.test(s) && LINES.every(function (l) { return l.scac.indexOf(code) < 0; })) {
      box.innerHTML = '<p class="st-err">A container number has 4 letters and 7 digits. This one has ' + (s.length - 4) + " digits.</p>"; return;
    }
    st.num = s; st.kind = isBox ? "container" : "bill of lading";
    const facts = [];
    let hits = [];
    if (isBox) {
      const cd = checkDigit(s), ok = cd === +s[10], own = window.LE_OWNERS && window.LE_OWNERS.find ? window.LE_OWNERS.find(code) : null;
      facts.push(ok ? '<li class="ok">The check digit is valid.</li>' : '<li class="bad"><b>The check digit is wrong</b>: it should be ' + cd + ". This is a typing error or a false number.</li>");
      hits = LINES.filter(function (l) { return l.pre.indexOf(code) > -1; });
      if (own && own.cancelled) facts.push('<li class="bad"><b>' + esc(code) + " is no longer registered</b>: " + esc(own.cancelled) + "</li>");
      if (own && own.owner && own.type !== "carrier") { facts.push("<li>The owner is <b>" + esc(own.owner) + "</b>, " + (own.type === "lessor" ? "a leasing company. Any shipping line can be using this box: take the line from the bill of lading." : "not a shipping line.") + "</li>"); hits = hits.filter(function () { return false; }); }
      else if (own && own.owner) facts.push("<li>The owner is <b>" + esc(own.owner) + "</b>.</li>");
      else if (hits.length) facts.push("<li>The prefix belongs to <b>" + esc(hits[0].n) + "</b>.</li>");
      else if (!own || !own.cancelled) facts.push("<li>The prefix <b>" + esc(code) + '</b> is not in this list. Look it up in the <a href="https://www.bic-code.org/" target="_blank" rel="noopener">BIC register</a>.</li>');
    } else {
      hits = LINES.filter(function (l) { return l.scac.indexOf(code) > -1; });
      if (/^[A-Z]{3}[UJZ]\d{4,8}$/.test(s)) facts.push('<li class="bad">If this is a container number it is not complete: a container number has 7 digits, this one has ' + (s.length - 4) + ".</li>");
      facts.push(hits.length ? "<li><b>" + esc(code) + "</b> is the carrier code of <b>" + esc(hits[0].n) + "</b>.</li>" : "<li>The first four letters are not a carrier code in this list. Choose the shipping line below.</li>");
    }
    const live = hits.filter(function (l) { return !l.stt; });
    st.line = (live[0] || {}).n || "";
    const sorted = LINES.filter(function (l) { return !l.stt && l.trk; }).sort(function (a, b) { return a.n.localeCompare(b.n); });
    box.innerHTML = '<div class="tk-id"><p class="tk-num">' + esc(s) + "</p><ul>" + facts.join("") + '</ul><label class="tk-line">Shipping line moving it<select id="tk-line"><option value="">Not known yet</option>' + sorted.map(function (l) { return "<option" + (l.n === st.line ? " selected" : "") + ">" + esc(l.n) + "</option>"; }).join("") + '</select></label><div id="tk-open"></div></div>';
    $("#tk-journey").hidden = false;
    drawOpen();
  }
  function drawOpen() {
    const l = lineOf(st.line), el = $("#tk-open"); if (!el) return;
    const deep = l && l.trk.indexOf("{q}") > -1, key = l && LIVE[l.n];
    el.innerHTML = '<div class="tk-btns">' +
      (l && l.trk ? '<button type="button" class="btn primary" data-open="line">Open ' + esc(l.n.length > 26 && l.aka ? l.aka.split(/[;,]/)[0] : l.n) + " tracking</button>" : "") +
      (key && conn.url ? '<button type="button" class="btn primary" data-live="' + key + '">Get live movements</button>' : "") +
      '<button type="button" class="btn ghost" data-open="any">Open Track-Trace (any line)</button></div>' +
      '<p class="st-hint">' + (l && l.trk ? (deep ? "Opens with the number filled in." : "The number is copied first: paste it into the box on that page.") : "Track-Trace works for many lines. The number is copied first: paste it into the box on that page.") + "</p>" +
      '<p class="st-note"><b>The website you open receives this number.</b> People inside the supply chain can be part of the crime, so in a sensitive case agree first who does the look-up, and from which network.</p>';
  }

  // ---------------------------------------------------------------- reading pasted movements
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const M3 = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
  const DATE = new RegExp("\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b|\\b(\\d{1,2})[\\/.](\\d{1,2})[\\/.](\\d{4})\\b|\\b(\\d{1,2})[ -]" + M3 + "[ ,-]+(\\d{4})\\b|\\b" + M3 + " (\\d{1,2}),? (\\d{4})\\b", "i");
  const pad = function (n) { return (n < 10 ? "0" : "") + (+n); };
  function readDate(t) {
    const m = t.match(DATE); if (!m) return null;
    let y, mo, d;
    if (m[1]) { y = m[1]; mo = +m[2]; d = +m[3]; }
    else if (m[4]) { y = m[6]; d = +m[4]; mo = +m[5]; if (mo > 12 && d <= 12) { const x = d; d = mo; mo = x; } }
    else if (m[7]) { y = m[9]; d = +m[7]; mo = MON[m[8].toLowerCase()]; }
    else { y = m[12]; d = +m[11]; mo = MON[m[10].toLowerCase()]; }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const rest = t.slice(m.index + m[0].length), h = rest.match(/^[T ,]*\s*(\d{1,2}):(\d{2})(?::\d{2})?/);
    return { d: y + "-" + pad(mo) + "-" + pad(d) + (h && +h[1] < 24 ? "T" + pad(h[1]) + ":" + h[2] : ""), text: t.replace(m[0], "\t").replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/, "\t") };
  }
  const WORDS = [
    ["Empty returned", /\bempty\b[^\t]{0,30}\b(return\w*|received|in)\b|\bgate in empty\b/i],
    ["Empty picked up", /\bempty\b[^\t]{0,30}\b(to shipper|pick\w*|release\w*|out|dispatch\w*)\b|\bgate out empty\b/i],
    ["Discharged", /\bdischarg\w*|\bunload\w*/i], ["Loaded", /\bload(?:ed|ing)?\b/i],
    ["Departed", /\bdepart\w*|\bsailed\b|\bsailing\b|\bETD\b|\bATD\b/i], ["Arrived", /\barriv\w*|\bberth\w*|\bETA\b|\bATA\b/i],
    ["Gate in", /\bgate[- ]?in\b|\bexport received\b|\breceived (?:at|for)\b/i], ["Gate out", /\bgate[- ]?out\b|\bto consignee\b|\bdeliver\w*/i],
    ["Rail or road", /\brail\b|\btruck\b|\broad\b/i], ["Customs or inspection", /\bcustoms\b|\binspect\w*|\bscan\w*/i]
  ];
  const evOf = function (t) { const w = WORDS.find(function (x) { return x[1].test(t); }); return w ? w[0] : ""; };
  function parse(text) {
    ports();
    const lines = String(text).split(/\r?\n/).map(function (l) { return l.replace(/\s{2,}|\s*\|\s*/g, "\t").trim(); }).filter(Boolean);
    const dated = lines.filter(function (l) { return readDate(l); }), full = dated.filter(evOf);
    let recs = [];
    if (dated.length && full.length >= dated.length * 0.6) recs = dated;
    else { // one movement over several lines: does the date open or close it?
      const fd = lines.findIndex(function (l) { return readDate(l); }), fe = lines.findIndex(evOf), first = fd > -1 && fd <= fe;
      let cur = [];
      lines.forEach(function (l) {
        const d = !!readDate(l);
        if (first && d && cur.length) { recs.push(cur.join("\t")); cur = []; }
        cur.push(l);
        if (!first && d) { recs.push(cur.join("\t")); cur = []; }
      });
      if (first && cur.length) recs.push(cur.join("\t"));
    }
    return recs.map(function (r) {
      const D = readDate(r); if (!D) return null;
      const ev = evOf(D.text), seg = D.text.split(/\t+/).map(function (x) { return x.trim().replace(/^[,;:]+|[,;:]+$/g, "").trim(); }).filter(Boolean);
      let place = "", ves = "";
      seg.forEach(function (x) {
        const tail = (x.match(/\b(?:at|in|from)\s+([A-Z][^\t]+)$/) || [])[1] || x, k = placeKey(tail), c = tail.toUpperCase();
        if (!place && ((/^[A-Z]{2}[A-Z0-9]{3}$/.test(c) && byCode[c]) || byName[k])) { place = placeName(tail); return; }
        const m = x.match(/^(?:vessel\s*:?\s*)?([A-Z][A-Z .'\-]{3,30}?)\s*(?:\/|\bvoy(?:age)?\.?\s*:?)\s*([A-Z0-9]{2,8})$/i);
        if (!ves && m) ves = m[1].trim() + " " + m[2];
      });
      if (!place) { const s = seg.find(function (x) { return /^[A-Z][^\d]{2,40},\s*[A-Z][A-Za-z ]+$/.test(x) && !evOf(x); }); if (s) place = s; }
      return ev || place ? { d: D.d, place: place, ev: ev || "Other", ves: ves, plan: /\b(estimat\w*|planned|expected|ETA|ETD)\b/i.test(r), ts: /\btrans-?ship/i.test(r), seal: "" } : null;
    }).filter(Boolean);
  }

  // ---------------------------------------------------------------- live events (DCSA track and trace format)
  const EQ = { LOAD: "Loaded", DISC: "Discharged", GTIN: "Gate in", GTOT: "Gate out", PICK: "Gate out", DROP: "Gate in", INSP: "Customs or inspection", STUF: "Other", STRP: "Other", RSEA: "Customs or inspection", RMVD: "Customs or inspection" };
  function fromDcsa(list) {
    return (Array.isArray(list) ? list : (list && (list.events || list.data)) || []).map(function (e) {
      const t = String(e.eventType || "").toUpperCase(), tc = e.transportCall || {}, loc = e.eventLocation || tc.location || {}, ves = tc.vessel || {};
      let ev = "";
      if (t === "EQUIPMENT") {
        ev = EQ[e.equipmentEventTypeCode] || "Other";
        if (/EMPTY/i.test(e.emptyIndicatorCode || "")) ev = ev === "Gate in" ? "Empty returned" : ev === "Gate out" ? "Empty picked up" : ev;
      } else if (t === "TRANSPORT") ev = e.transportEventTypeCode === "ARRI" ? "Arrived" : e.transportEventTypeCode === "DEPA" ? "Departed" : "";
      if (!ev || !e.eventDateTime) return null;
      const code = loc.UNLocationCode || tc.UNLocationCode || "";
      return { d: String(e.eventDateTime).slice(0, 16), place: placeName(code) || loc.locationName || (loc.address || {}).cityName || (loc.address || {}).city || "", ev: ev,
        ves: [ves.vesselName, tc.carrierVoyageNumber || tc.exportVoyageNumber || ""].filter(Boolean).join(" "), plan: e.eventClassifierCode !== "ACT", ts: e.isTransshipmentMove === true,
        seal: (e.seals || []).map(function (s) { return s.sealNumber; }).filter(Boolean).join(", ") };
    }).filter(Boolean);
  }
  async function getLive(key) {
    const num = st.num; msg("Asking the shipping line…");
    try {
      const c = new AbortController(), t = setTimeout(function () { c.abort(); }, 25000);
      const r = await fetch(conn.url.replace(/\/+$/, "") + "/events?carrier=" + key + "&number=" + encodeURIComponent(num), { headers: { "X-Access-Code": conn.code }, signal: c.signal, referrerPolicy: "no-referrer", cache: "no-store" });
      clearTimeout(t);
      const j = await r.json().catch(function () { return {}; });
      if (num !== st.num) return;
      if (!r.ok) { msg(r.status === 401 ? "The access code was refused. Check it under Live movements." : r.status === 404 ? "The shipping line has no movements for this number. It may be moving with another line." : "The shipping line did not answer (" + (j.error || r.status) + "). Open its tracking page instead.", true); return; }
      const rows = fromDcsa(j);
      if (!rows.length) { msg("The shipping line sent no movements for this number.", true); return; }
      add(rows); msg(rows.length + " movements received from the shipping line.");
    } catch (e) { msg("The worker could not be reached. Check its address, or open the tracking page instead.", true); }
  }

  // ---------------------------------------------------------------- what the journey shows
  const time = function (r) { return Date.parse(r.d.length > 10 ? r.d : r.d + "T12:00"); };
  const src = function (id) { const r = window.LE_RISK && window.LE_RISK.sea.find(function (x) { return x[0] === id; }); return r ? { why: r[3], level: r[4], src: window.LE_RISK.sources[r[5]] } : { why: "", level: "supporting" }; };
  function analyse() {
    const R = st.rows.filter(function (r) { return r.d; }).slice().sort(function (a, b) { return time(a) - time(b); }), F = [], stops = [];
    const put = function (id, title, ev) { const s = src(id); let f = F.find(function (x) { return x.title === title; }); if (!f) { f = { title: title, why: s.why, level: s.level, src: s.src, ev: [] }; F.push(f); } if (f.ev.indexOf(ev) < 0) f.ev.push(ev); };
    R.forEach(function (r) { const k = placeKey(r.place), l = stops[stops.length - 1]; if (l && k && l.k === k) l.rows.push(r); else if (k) stops.push({ k: k, name: r.place, rows: [r] }); });
    stops.forEach(function (s) {
      const a = s.rows[0], z = s.rows[s.rows.length - 1];
      s.days = Math.round((time(z) - time(a)) / 864e5);
      const dis = s.rows.findIndex(function (r) { return r.ev === "Discharged"; }), ts = s.rows.some(function (r) { return r.ts; }) || (dis > -1 && s.rows.slice(dis + 1).some(function (r) { return r.ev === "Loaded"; }));
      if (ts) put("S18", "Transshipped on the way", s.name);
      if (s.days > st.days) put("S34", "Long stop", s.days + " days in " + s.name + " (" + a.d.slice(0, 10) + " to " + z.d.slice(0, 10) + ")");
      if (O.cocaineRegion && O.cocaineRegion(s.name.replace(/\(([A-Z]{2})[A-Z0-9]{3}\)/, function (x, c) { return "(" + c + ")"; }))) put("S16", "Passed a cocaine source or transit region", s.name);
    });
    const seals = R.map(function (r) { return r.seal; }).filter(Boolean).filter(function (s, i, l) { return l.indexOf(s) === i; });
    if (seals.length > 1) put("S29", "The seal number changed", seals.join(" then "));
    const last = R.filter(function (r) { return r.ev === "Discharged" && r.place; }).pop();
    if (st.dest && last) {
      const a = placeKey(placeName(st.dest)), b = placeKey(last.place);
      if (a && b && a.indexOf(b) < 0 && b.indexOf(a) < 0) put("S20", "Discharged at another port than the bill of lading shows", last.place + ", bill of lading: " + st.dest);
    }
    const rank = { strong: 0, supporting: 1 };
    F.sort(function (a, b) { return rank[a.level] - rank[b.level]; });
    return { R: R, F: F, stops: stops };
  }

  function drawFlags() {
    const A = analyse(), has = st.rows.length > 0;
    $("#tk-out").hidden = !has;
    $("#tk-flags").innerHTML = !has ? "" : (A.F.length ? '<ul class="mf-list">' + A.F.map(function (f) {
      return '<li class="mf-f mf-' + f.level + '"><span class="mf-tag">' + (f.level === "strong" ? "Strong" : "Supporting") + "</span><div><b>" + esc(f.title) + '</b><br><span class="hint">' + esc(f.why) + (f.src ? ' <a href="' + esc(f.src[1]) + '" target="_blank" rel="noopener" title="' + esc(f.src[0]) + '">Source</a>' : "") + "</span><ul>" + f.ev.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul></div></li>";
    }).join("") + "</ul>" : '<p class="tk-p">Nothing stands out in these movements. That does not clear the container.</p>') +
      (A.stops.length > 1 ? '<p class="tk-route">' + A.stops.map(function (s) { return "<span><b>" + esc(s.name) + "</b>" + (s.days ? "<br>" + s.days + (s.days === 1 ? " day" : " days") : "") + "</span>"; }).join("") + "</p>" : "");
  }
  function drawRows() {
    st.rows.sort(function (a, b) { return a.d && b.d ? time(a) - time(b) : a.d ? -1 : 1; });
    $("#tk-rows").innerHTML = st.rows.length ? '<ol class="tk-list">' + st.rows.map(function (r, i) {
      const f = function (k, label, type, v) { return "<label>" + label + '<input data-i="' + i + '" data-k="' + k + '" type="' + type + '" value="' + esc(v) + '" autocomplete="off"></label>'; };
      return '<li class="' + (r.plan ? "plan" : "") + '">' + f("d", "Date", "date", r.d.slice(0, 10)) + '<label>Movement<select data-i="' + i + '" data-k="ev">' + EVENTS.map(function (e) { return "<option" + (e === r.ev ? " selected" : "") + ">" + e + "</option>"; }).join("") + "</select></label>" +
        f("place", "Place", "text", r.place) + f("ves", "Ship and voyage", "text", r.ves) + '<label class="tk-plan"><input type="checkbox" data-i="' + i + '" data-k="plan"' + (r.plan ? " checked" : "") + '> Planned</label><button type="button" class="btn ghost" data-del="' + i + '">Remove</button></li>';
    }).join("") + "</ol>" : "";
    drawFlags();
  }
  function add(rows) {
    rows.forEach(function (r) { if (!st.rows.some(function (x) { return x.d === r.d && x.ev === r.ev && placeKey(x.place) === placeKey(r.place); })) st.rows.push(r); });
    drawRows();
  }
  function msg(t, bad) { const m = $("#tk-msg"); m.textContent = t || ""; m.classList.toggle("bad", !!bad); }
  function asText() {
    const A = analyse();
    return ["Container journey: " + st.num + (st.line ? " (" + st.line + ")" : "")].concat(
      A.F.map(function (f) { return "- [" + (f.level === "strong" ? "Strong" : "Supporting") + "] " + f.title + ": " + f.ev.join(" | "); }),
      A.R.map(function (r) { return "  " + r.d.replace("T", " ") + "  " + r.ev + (r.plan ? " (planned)" : "") + (r.place ? ", " + r.place : "") + (r.ves ? ", " + r.ves : "") + (r.seal ? ", seal " + r.seal : ""); })).join("\n");
  }

  $("#tk-form").addEventListener("submit", function (e) { e.preventDefault(); st.rows = []; msg(""); check($("#tk-in").value); drawRows(); });
  host.addEventListener("click", function (e) {
    const o = e.target.closest("[data-open]");
    if (o) {
      const l = lineOf(st.line);
      if (o.dataset.open === "line" && l) { if (l.trk.indexOf("{q}") < 0) O.copy(st.num); window.open(window.LE_LINES.fill(l.trk, st.num), "_blank", "noopener"); }
      else { O.copy(st.num); window.open("https://www.track-trace.com/container", "_blank", "noopener"); }
      return;
    }
    const lv = e.target.closest("[data-live]"); if (lv) { getLive(lv.dataset.live); return; }
    const d = e.target.closest("[data-del]"); if (d) { st.rows.splice(+d.dataset.del, 1); drawRows(); return; }
    const id = e.target.id;
    if (id === "tk-read") {
      const rows = parse($("#tk-paste").value);
      if (!rows.length) { msg("No dated movements found. Copy the whole table from the tracking page, or add the movements by hand.", true); return; }
      add(rows); $("#tk-paste").value = ""; msg(rows.length + (rows.length === 1 ? " movement" : " movements") + " read. Check each row.");
    }
    else if (id === "tk-add") { st.rows.push({ d: "", place: "", ev: "Gate in", ves: "", plan: false, ts: false, seal: "" }); drawRows(); const x = host.querySelectorAll('.tk-list input[type="date"]'); if (x.length) x[x.length - 1].focus(); }
    else if (id === "tk-clear") { st.rows = []; msg(""); drawRows(); }
    else if (id === "tk-copy") O.copy(asText());
    else if (id === "tk-case") { if (O.caseKind) O.caseKind("Sea container"); if (O.caseAddRisk) O.caseAddRisk(asText()); O.showView("case"); }
    else if (id === "tk-save") {
      const u = $("#tk-url").value.trim();
      if (!/^https:\/\/[^\s]+$/.test(u)) { O.toast("The address must start with https://"); return; }
      conn = { url: u, code: $("#tk-code").value.trim() };
      try { localStorage.setItem("leosint.trackproxy", JSON.stringify(conn)); } catch (err) { /* this session only */ }
      O.toast("Saved"); drawOpen();
    }
    else if (id === "tk-forget") { conn = { url: "", code: "" }; try { localStorage.removeItem("leosint.trackproxy"); } catch (err) { /* ignore */ } $("#tk-url").value = ""; $("#tk-code").value = ""; O.toast("Removed"); drawOpen(); }
  });
  host.addEventListener("change", function (e) {
    if (e.target.id === "tk-line") { st.line = e.target.value; drawOpen(); return; }
    if (e.target.id === "tk-dest") { st.dest = e.target.value.trim(); drawFlags(); return; }
    if (e.target.id === "tk-days") { st.days = Math.max(1, +e.target.value || 7); drawFlags(); return; }
    const i = e.target.dataset.i, k = e.target.dataset.k; if (i === undefined) return;
    const r = st.rows[+i];
    if (k === "plan") r.plan = e.target.checked; else if (k === "d") r.d = e.target.value; else { r[k] = e.target.value.trim(); if (k === "ev") r.ts = false; }
    if (k === "d" || k === "plan") drawRows(); else drawFlags();
  });
  $("#tk-url").value = conn.url; $("#tk-code").value = conn.code;

  O.trackSearch = function (v) { $("#tk-in").value = v; st.rows = []; msg(""); check(v); drawRows(); };
  const h = (location.hash || "").match(/^#track=(.+)/);
  if (h) { O.showView("track"); try { O.trackSearch(decodeURIComponent(h[1])); } catch (e) { /* bad address */ } }
})();
