/* LE OSINT Framework: ship manifest analyser.
   The PDF is read in this browser (pdf.js) and is never uploaded or stored.
   Only when the officer presses a check button are company names, addresses and website names
   sent to free public services: GLEIF, French and Norwegian registers, OpenStreetMap,
   Google DNS, rdap.org and the r.jina.ai page reader. */
(function () {
  "use strict";
  const host = document.getElementById("manifest");
  if (!host) return;
  const $ = function (s, r) { return (r || host).querySelector(s); };
  const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };
  const E = encodeURIComponent;

  let S = { files: [], lines: [], parties: [], cons: [], res: null };
  let run = 0; // bumps on every new document so late answers are dropped

  // ---------------------------------------------------------------- countries and dial codes
  const DIAL = "AE971 AL355 AO244 AR54 AT43 AU61 AZ994 BD880 BE32 BG359 BH973 BR55 BY375 BZ501 CA1 CH41 CI225 CL56 CM237 CN86 CO57 CR506 CU53 CY357 CZ420 DE49 DK45 DO1 DZ213 EC593 EE372 EG20 ES34 FI358 FR33 GB44 GE995 GH233 GM220 GN224 GR30 GT502 GY592 HK852 HN504 HR385 HU36 ID62 IE353 IL972 IN91 IQ964 IR98 IS354 IT39 JM1 JO962 JP81 KE254 KH855 KP850 KR82 KW965 KZ7 LA856 LB961 LK94 LR231 LT370 LU352 LV371 LY218 MA212 MD373 ME382 MK389 MM95 MN976 MT356 MU230 MX52 MY60 MZ258 NA264 NG234 NI505 NL31 NO47 NP977 NZ64 OM968 PA507 PE51 PH63 PK92 PL48 PT351 PY595 QA974 RO40 RS381 RU7 RW250 SA966 SD249 SE46 SG65 SI386 SK421 SL232 SN221 SR597 SV503 SY963 TG228 TH66 TN216 TR90 TT1 TW886 TZ255 UA380 UG256 US1 UY598 UZ998 VE58 VN84 YE967 ZA27 ZM260 ZW263";
  const CC = {};
  DIAL.split(" ").forEach(function (x) { CC[x.slice(0, 2)] = x.slice(2); });
  const names = [];
  let dn = null;
  try { dn = new Intl.DisplayNames(["en"], { type: "region" }); } catch (e) { dn = null; }
  Object.keys(CC).forEach(function (c) { if (dn) names.push([dn.of(c), c]); });
  [["USA", "US"], ["U.S.A", "US"], ["United States of America", "US"], ["UK", "GB"], ["England", "GB"], ["Scotland", "GB"], ["Great Britain", "GB"], ["UAE", "AE"], ["U.A.E", "AE"], ["Dubai", "AE"], ["Holland", "NL"], ["The Netherlands", "NL"], ["Turkey", "TR"], ["Turkiye", "TR"], ["Viet Nam", "VN"], ["Vietnam", "VN"], ["Hong Kong", "HK"], ["South Korea", "KR"], ["North Korea", "KP"], ["Russian Federation", "RU"], ["Czech Republic", "CZ"], ["Ivory Coast", "CI"], ["P.R. China", "CN"], ["PR China", "CN"], ["RSA", "ZA"]].forEach(function (x) { names.push(x); });
  names.sort(function (a, b) { return b[0].length - a[0].length; });
  function countryOf(text) {
    let best = "", pos = -1;
    names.forEach(function (n) {
      const re = new RegExp("(^|[^A-Za-z])" + n[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![A-Za-z])", "gi");
      let m; while ((m = re.exec(text))) { if (m.index > pos) { pos = m.index; best = n[1]; } }
    });
    return best; // the country named last in the address wins
  }
  const cname = function (c) { try { return c && dn ? dn.of(c) : c || ""; } catch (e) { return c; } };

  // ---------------------------------------------------------------- reading the document
  async function readPdf(file) {
    const lib = window.pdfjsLib;
    if (!lib) throw new Error("The PDF reader did not load. Refresh the page.");
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true }).promise;
    const out = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const items = (await page.getTextContent()).items.filter(function (i) { return i.str && i.str.trim(); }).map(function (i) {
        return { s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 9 };
      });
      items.sort(function (a, b) { return Math.abs(a.y - b.y) > Math.min(a.h, b.h) * 0.5 ? b.y - a.y : a.x - b.x; });
      let line = null;
      const rows = [];
      items.forEach(function (i) {
        if (!line || Math.abs(line.y - i.y) > i.h * 0.5) { line = { y: i.y, h: i.h, items: [] }; rows.push(line); }
        line.items.push(i);
      });
      rows.forEach(function (r) {
        r.items.sort(function (a, b) { return a.x - b.x; });
        const cells = [];
        r.items.forEach(function (i) {
          const last = cells[cells.length - 1];
          const gap = last ? i.x - last.end : 0;
          if (!last || gap > r.h * 1.3) cells.push({ x: i.x, end: i.x + i.w, s: i.s });
          else { last.s += (gap > r.h * 0.15 ? " " : "") + i.s; last.end = i.x + i.w; }
        });
        cells.forEach(function (c) { c.s = c.s.replace(/\s+/g, " ").trim(); });
        out.push({ file: file.name, page: p, y: r.y, h: r.h, cells: cells.filter(function (c) { return c.s; }) });
      });
    }
    return { lines: out, pages: doc.numPages };
  }
  function textLines(text) {
    let y = 100000;
    return String(text).split(/\r?\n/).map(function (l) {
      y -= 10;
      const cells = [];
      l.replace(/\S+(?: {1,2}\S+)*/g, function (s, i) { cells.push({ x: i * 6, end: (i + s.length) * 6, s: s.trim() }); return s; });
      return { file: "pasted text", page: 1, y: y, h: 10, cells: cells, blank: !cells.length };
    });
  }

  // ---------------------------------------------------------------- finding the parties
  const ROLE = "shipper|exporter|consignor|consignee|importer|buyer|seller|receiver|notify party|also notify|notify|freight forwarder|forwarding agent";
  const LABEL = new RegExp("^(?:\\d{1,2}[.)]\\s*)?(" + ROLE + ")(?:\\s*/\\s*(?:" + ROLE + "))?(?:\\s*\\([^)]*\\))?(?:\\s*(?:name)?\\s*(?:and|&)?\\s*(?:full )?(?:address|details))?\\s*([:\\-–]\\s*(.*))?$", "i");
  const STOP = /^(?:\d{1,2}[.)]\s*)?(?:b\/?l\b|bill of lading|booking|vessel|voyage|port of|place of|pre-?carriage|final destination|container|seal|marks|description|goods|cargo|packages|no\.? of|gross|net weight|measurement|volume|freight|hs ?code|commodity|total|payment|terms|incoterm|date|remarks|manifest|eta|etd|flag|master|page \d)/i;
  function roleName(r) {
    r = r.toLowerCase();
    if (/shipper|exporter|consignor|seller/.test(r)) return "Exporter";
    if (/consignee|importer|buyer|receiver/.test(r)) return "Importer";
    if (/notify/.test(r)) return "Notify party";
    return "Forwarder";
  }
  const BL = /^(?:\d{1,2}[.)]\s*)?(?:(?:house|master|ocean|sea|original)\s+)?(?:b\s?\/?\s?l|bill of lading|hbl|mbl|hawb|mawb|awb|air ?waybill|(?:sea ?)?waybill)(?![a-z])\s*(no\.?|nr\.?|number|#|ref(?:erence)?\.?)?\s*([:.#]*)\s*(.*)$/i;
  const REF = /^(?=[A-Z0-9\/-]*\d)[A-Z0-9][A-Z0-9\/-]{3,}(?![.\w])/i;
  const KINDS = [
    ["vessel", /^(?:\d{1,2}[.)]\s*)?(?:ocean |mother |feeder |name of )?(?:vessel|voyage|ship(?:'s)? name|m\/?v\b|flight|carrier|master|flag|call sign|imo\b)/i],
    ["route", /^(?:\d{1,2}[.)]\s*)?(?:port of|place of|airport of|pre-?carriage|final destination|destination|(?:country of )?origin|loading port|discharge port|load port|pol\b|pod\b|via\b|rout(?:e|ing)|from\b|to\s*:|trans-?ship(?:ment)? port|t\/s port)/i],
    ["box", /^(?:\d{1,2}[.)]\s*)?(?:container|cntr|ctnr|equipment|uld\b)/i],
    ["seal", /^(?:\d{1,2}[.)]\s*)?seals?\b/i],
    ["weight", /^(?:\d{1,2}[.)]\s*)?(?:gross|net|tare|total)?\s*(?:weight|wt\b|mass|kgs?\b|kilos?)/i],
    ["goods", /^(?:\d{1,2}[.)]\s*)?(?:(?:full )?description|goods|cargo(?! manifest)|commodit(?:y|ies)|marks|nature (?:and|&|of)|packages|said to contain|contents|hs ?code|kind of)/i],
    ["other", STOP]
  ];
  function kindOf(t) {
    if (LABEL.test(t)) return "party";
    if (BL.test(t) && (t.match(BL)[1] || t.match(BL)[2] || !t.match(BL)[3])) return "bl";
    for (let i = 0; i < KINDS.length; i++) if (KINDS[i][1].test(t)) return KINDS[i][0];
    return "";
  }
  const refOf = function (t) { const m = String(t || "").trim().match(REF); return m ? m[0].toUpperCase() : ""; };

  // tables: one header row with party columns, one consignment per row
  function findTables(lines) {
    const blocks = [], used = new Set(), rows = [];
    for (let i = 0; i < lines.length; i++) {
      if (used.has(i)) continue;
      const head = lines[i].cells;
      if (head.length < 3) continue;
      const roles = head.map(function (c) { const m = c.s.match(LABEL); return m && !m[3] ? roleName(m[1]) : ""; });
      const kinds = head.map(function (c) { return c.s.length < 45 && !/:\s*\S/.test(c.s) ? kindOf(c.s) : ""; });
      const nr = roles.filter(Boolean).length;
      if (!nr || (nr < 2 && !(kinds.indexOf("bl") > -1 && kinds.filter(Boolean).length >= 3))) continue;
      const refCol = kinds.indexOf("bl") > -1 ? kinds.indexOf("bl") : roles[0] ? -1 : 0;
      let rec = {}, prevY = lines[i].y, row = null;
      const flush = function () {
        if (row) {
          row.ref = refCol > -1 ? refOf((rec[refCol] || []).join("")) || refOf((rec[refCol] || [])[0]) : "";
          row.noSeal = kinds.indexOf("seal") > -1 && !(rec[kinds.indexOf("seal")] || []).length;
          rows.push(row);
          roles.forEach(function (r, k) { if (r && rec[k] && rec[k].length) blocks.push({ role: r, lines: rec[k], page: lines[i].page, file: lines[i].file, ref: row.ref, line: row.lines[0] }); });
        }
        rec = {}; row = null;
      };
      used.add(i);
      for (let j = i + 1; j < lines.length; j++) {
        const L = lines[j];
        if (L.page !== lines[i].page || L.file !== lines[i].file) break;
        if (!L.cells.length) { flush(); continue; }
        if (/^(?:grand )?total\b/i.test(L.cells[0].s)) break;
        const startsRecord = L.cells.some(function (c) { return Math.abs(c.x - head[0].x) < 15; }) && !roles[0];
        if (startsRecord || prevY - L.y > L.h * 2.2) flush();
        if (!row) row = { lines: [], ref: "", page: L.page, file: L.file };
        row.lines.push(j);
        L.cells.forEach(function (c) {
          let k = 0;
          head.forEach(function (h, n) { if (c.x >= h.x - 12) k = n; });
          c.kind = kinds[k] || "other"; c.val = c.s;
          (rec[k] = rec[k] || []).push(c.s);
        });
        prevY = L.y; used.add(j);
      }
      flush();
    }
    return { blocks: blocks, used: used, rows: rows };
  }

  // what each piece of text is (route, goods, party, vessel ...), so that a word only counts where it means something
  function classify(lines, used) {
    let open = [];
    lines.forEach(function (L, i) {
      const prev = lines[i - 1];
      if (!prev || prev.page !== L.page || prev.file !== L.file || L.blank) open = [];
      if (used.has(i)) return;
      L.cells.forEach(function (c, n) {
        const k = kindOf(c.s);
        if (k) {
          const m = c.s.match(/^[^:]{0,45}:\s*(.*)$/);
          c.kind = k; c.val = m ? m[1] : c.s;
          open = open.filter(function (o) { return Math.abs(o.x - c.x) > 20; });
          open.push({ x: c.x, right: L.cells[n + 1] ? L.cells[n + 1].x : Infinity, kind: k, y: L.y });
          return;
        }
        // no label of its own: it continues the label above it, or the label to its left
        let o = null;
        open.forEach(function (z) { if (c.x >= z.x - 20 && c.x < z.right - 8 && z.y - L.y <= L.h * 2.6 && (!o || z.y <= o.y)) o = z; });
        const left = n && L.cells[n - 1].kind;
        c.val = c.s; c.kind = left && L.cells[n - 1].val === L.cells[n - 1].s && kindOf(L.cells[n - 1].s) ? left : o ? o.kind : "";
        if (o) o.y = L.y;
      });
    });
  }

  // one consignment per bill of lading (or per table row); the rest belongs to the document as a whole
  function segment(lines, tables) {
    const cons = [], byRef = {};
    lines.forEach(function (L) { L.con = -1; });
    function open(ref, file, page) {
      if (ref && byRef[ref] !== undefined) return byRef[ref];
      cons.push({ ref: ref, file: file, page: page, lines: [] });
      if (ref) byRef[ref] = cons.length - 1;
      return cons.length - 1;
    }
    const files = lines.map(function (L) { return L.file; }).filter(function (f, i, all) { return all.indexOf(f) === i; });
    files.forEach(function (file) {
      const idx = []; lines.forEach(function (L, i) { if (L.file === file) idx.push(i); });
      const rows = tables.rows.filter(function (r) { return r.file === file; });
      const inRow = new Set(); rows.forEach(function (r) { r.lines.forEach(function (i) { inRow.add(i); }); });
      // where a bill of lading number is given
      const marks = [], shippers = [];
      idx.forEach(function (i) {
        if (tables.used.has(i)) return;
        lines[i].cells.forEach(function (c, n) {
          const lab = c.s.match(LABEL);
          if (lab && roleName(lab[1]) === "Exporter" && shippers[shippers.length - 1] !== i) shippers.push(i);
          const m = c.s.match(BL);
          if (!m) return;
          let ref = m[1] || m[2] ? refOf(m[3]) : /^\S+$/.test(m[3]) ? refOf(m[3]) : "";
          if (!ref && !m[3] && (m[1] || m[2])) {
            ref = refOf((lines[i].cells[n + 1] || {}).s);
            for (let j = i + 1; !ref && j <= i + 2 && lines[j] && lines[j].file === file && lines[j].page === lines[i].page; j++)
              lines[j].cells.forEach(function (z) { if (!ref && Math.abs(z.x - c.x) < 25) ref = refOf(z.s); });
          }
          if (ref) marks.push({ i: i, ref: ref });
        });
      });
      const refs = marks.map(function (m) { return m.ref; }).filter(function (r, i, all) { return all.indexOf(r) === i; });
      const realRows = rows.length > 1 || rows.some(function (r) { return r.ref; });
      if (refs.length < 2 && !realRows && (refs.length || shippers.length < 2)) {
        const k = open(refs[0] || "", file, 1); // the whole file is one consignment
        idx.forEach(function (i) { lines[i].con = k; });
        return;
      }
      let starts;
      if (refs.length > 1 || (refs.length && !realRows)) {
        // on some forms the shipper box stands above the number: start at the shipper then
        const above = shippers.length && shippers[0] < marks[0].i && lines[shippers[0]].page === lines[marks[0].i].page;
        let last = -1;
        starts = marks.map(function (m) {
          let at = m.i;
          if (above) shippers.forEach(function (x) { if (x > last && x <= m.i && lines[x].page === lines[m.i].page) at = x; });
          last = m.i;
          return { i: at, ref: m.ref };
        });
      } else starts = realRows ? [] : shippers.map(function (i) { return { i: i, ref: "" }; });
      const top = new Set(); let cur = -1, sn = 0;
      idx.forEach(function (i) {
        while (sn < starts.length && starts[sn].i <= i) { cur = open(starts[sn].ref, file, lines[i].page); sn++; }
        const t = lines[i].cells.map(function (c) { return c.s; }).join(" ");
        if (tables.used.has(i)) return;
        if (cur < 0) top.add(t);
        lines[i].con = top.has(t) ? -1 : cur; // page headers that repeat stay with the document
      });
      rows.forEach(function (r) { const k = open(r.ref, file, r.page); if (r.noSeal) cons[k].noSeal = true; cons[k].table = true; r.lines.forEach(function (i) { lines[i].con = k; }); });
    });
    lines.forEach(function (L, i) { if (L.con > -1) cons[L.con].lines.push(i); });
    return cons;
  }

  function findBlocks(lines, tables) {
    const blocks = tables.blocks.slice(), used = tables.used;
    // forms and lists: "Shipper:" followed by the name and address
    for (let i = 0; i < lines.length; i++) {
      if (used.has(i)) continue;
      lines[i].cells.forEach(function (c, n) {
        const m = c.s.match(LABEL);
        if (!m) return;
        const body = [];
        const nextX = lines[i].cells[n + 1] ? lines[i].cells[n + 1].x : Infinity;
        let right = nextX;
        if (m[3]) body.push(m[3].trim());
        else if (nextX - c.end < 90 && lines[i].cells[n + 1] && !LABEL.test(lines[i].cells[n + 1].s)) { body.push(lines[i].cells[n + 1].s); right = lines[i].cells[n + 2] ? lines[i].cells[n + 2].x : Infinity; }
        let prevY = lines[i].y;
        for (let j = i + 1; j < lines.length && body.length < 8; j++) {
          const L = lines[j];
          if (L.page !== lines[i].page || L.file !== lines[i].file) break;
          if (L.blank) { if (body.length) break; continue; }
          if (prevY - L.y > L.h * 2.6) break;
          if (L.cells.some(function (z) { return LABEL.test(z.s) && z.x >= c.x - 20 && z.x < right; })) break;
          const mine = L.cells.filter(function (z) { return z.x >= c.x - 20 && z.x < right - 8; });
          if (!mine.length) continue;
          const t = mine.map(function (z) { return z.s; }).join(" ");
          if (STOP.test(t)) break;
          body.push(t); prevY = L.y;
        }
        if (body.length) blocks.push({ role: roleName(m[1]), lines: body, page: lines[i].page, file: lines[i].file, ref: "", line: i });
      });
    }
    return blocks;
  }

  const FREEMAIL = /^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|proton|protonmail|pm|gmx|aol|mail|yandex|qq|163|126|zoho|web|rediffmail|inbox|tutanota)\.[a-z.]+$/i;
  const SUFFIX = /\b(pty\.? ?\(?ltd\.?\)?|\(pty\) ?ltd\.?|ltd\.?|limited|llc|l\.l\.c\.?|inc\.?|corp\.?|gmbh|b\.?v\.?b?\.?a?\.?|n\.?v\.?|s\.a\.s\.?|s\.a\.c\.?|s\.a\.?|sarl|s\.r\.l\.?|spa|s\.p\.a\.?|oy|a\.?s\.?|ab|plc|fzco|fze|fzc|cc)(?=[\s,.]|$)/i;
  function parseBlock(b) {
    const P = { role: b.role, name: "", address: "", phones: [], fax: [], emails: [], web: "", country: "", refs: b.ref ? [b.ref] : [], cons: b.con > -1 ? [b.con] : [], where: b.file + " p." + b.page };
    const addr = [];
    b.lines.forEach(function (raw, i) {
      let t = raw;
      (t.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).forEach(function (m) { P.emails.push(m.toLowerCase()); t = t.replace(m, " "); });
      const w = t.match(/\b(?:https?:\/\/|www\.)[^\s,;]+/i) || t.match(/\b(?:web(?:site)?)\s*[:.]?\s*([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i);
      if (w) { P.web = cleanDomain(w[1] || w[0]); t = t.replace(w[0], " "); }
      const re = /(\b(?:tel(?:ephone)?|phone|ph|mob(?:ile)?|cell|fax|contact)\b\.?\s*(?:no\.?)?\s*[:.#]?\s*)?((?:\+|\b00)?\(?\d[\d\s().\/-]{5,}\d)/gi;
      t = t.replace(re, function (all, label, num) {
        const d = num.replace(/\D/g, "");
        if (d.length < 7 || d.length > 15 || !(label || /^(\+|00)/.test(num))) return all;
        (label && /fax/i.test(label) ? P.fax : P.phones).push(num.trim());
        return " ";
      });
      t = t.replace(/\b(e-?mail|web(site)?|tel(ephone)?|phone|fax|mobile)\b\s*[:.]?\s*(?=$|[,;|])/gi, "").replace(/[\s,;|/]+$/, "").replace(/^[\s,;|]+/, "").trim();
      if (!t) return;
      if (!P.name) {
        const s = t.match(SUFFIX);
        if (s) { const cut = s.index + s[0].length; P.name = t.slice(0, cut).trim(); const rest = t.slice(cut).replace(/^[\s,.]+/, ""); if (rest) addr.push(rest); }
        else if (t.indexOf(",") > 0) { P.name = t.slice(0, t.indexOf(",")).trim(); addr.push(t.slice(t.indexOf(",") + 1).trim()); }
        else P.name = t;
      } else addr.push(t);
    });
    P.address = addr.join(", ").replace(/\s*,(\s*,)+/g, ",").trim();
    P.country = countryOf(P.address) || countryOf(P.name);
    if (!P.web) { const e = P.emails.find(function (x) { return !FREEMAIL.test(x.split("@")[1]); }); if (e) { P.web = e.split("@")[1]; P.webFromEmail = true; } }
    return P;
  }
  function cleanDomain(s) { return String(s || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[\/?#].*$/, "").replace(/^www\./, "").replace(/[.,;]+$/, ""); }
  const norm = function (s) { return String(s || "").replace(/ß/g, "ss").replace(/str\.(?=[\s,\d]|$)/gi, "strasse ").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
  const seen = new Map();
  const core = function (s) {
    if (!seen.has(s)) seen.set(s, norm(String(s).replace(new RegExp(SUFFIX.source, "gi"), " ")).split(" ").filter(function (w) { return w && ["pty", "co", "company", "the", "and", "ag", "aktiengesellschaft"].indexOf(w) < 0; }));
    return seen.get(s);
  };
  function similar(a, b) {
    const x = core(a), y = core(b);
    if (!x.length || !y.length) return 0;
    const same = x.filter(function (w) { return y.indexOf(w) > -1; }).length;
    return same / Math.max(x.length, y.length);
  }
  function mergeParties(list) {
    const out = [];
    list.forEach(function (p) {
      if (!p.name || p.name.length < 3 || /^(to order|same as|n\/?a$|nil$|none$)/i.test(p.name)) return;
      const q = out.find(function (o) { return o.role === p.role && similar(o.name, p.name) === 1; });
      if (!q) { out.push(p); return; }
      ["phones", "fax", "emails", "refs", "cons"].forEach(function (k) { p[k].forEach(function (v) { if (q[k].indexOf(v) < 0) q[k].push(v); }); });
      if (p.address.length > q.address.length) q.address = p.address;
      q.web = q.web || p.web; q.country = q.country || p.country;
    });
    const order = ["Exporter", "Importer", "Notify party", "Forwarder"];
    return out.sort(function (a, b) { return order.indexOf(a.role) - order.indexOf(b.role); });
  }

  // ---------------------------------------------------------------- containers
  function checkDigit(s) {
    const V = {}; "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").reduce(function (n, c) { if (n % 11 === 0) n++; V[c] = n; return n + 1; }, 10);
    let sum = 0; for (let i = 0; i < 10; i++) sum += (/\d/.test(s[i]) ? +s[i] : V[s[i]]) * Math.pow(2, i);
    return (sum % 11) % 10;
  }

  // ---------------------------------------------------------------- risk indicators
  const WHY = {};
  if (window.LE_RISK) window.LE_RISK.sea.forEach(function (r) { WHY[r[0]] = { why: r[3], level: r[4], src: window.LE_RISK.sources[r[5]] }; });
  // [regex, level, title, risk id or explanation, where it counts]
  //   goods: goods description and text without a label. Never company names, vessel names or ports.
  //   place: routing, party names and addresses.   any: everything except company and vessel names.
  const RULES = [
    [/\b(general (?:cargo|merchandise|goods)|freight (?:of )?all kinds|FAK|consolidated (?:cargo|goods)|mixed (?:cargo|goods)|assorted (?:goods|items)|miscellaneous|various (?:goods|items))\b/i, "supporting", "Vague cargo description", "S9", "goods"],
    [/\b(personal effects|household goods|used clothing|second[- ]hand (?:goods|clothes|clothing)|commercial samples|gifts)\b/i, "supporting", "Low-attention cargo description", "Descriptions of this kind carry little verifiable detail and are hard to check against value or weight.", "goods"],
    [/\b(bananas?|pineapples?|plantains?|avocados?|mangoe?s|fresh fruit|frozen (?:fish|fruit|pulp|seafood)|fruit pulp)\b/i, "supporting", "Perishable cargo used as cover in seizures", "S13", "goods"],
    [/\b(marble|granite blocks|coal|charcoal|textiles|scrap metal|coffee beans|green coffee|raw sugar|soya flour|wood pellets|paving stones)\b/i, "supporting", "Commodity seen as cover load", "S14", "goods"],
    [/\btrans-?ship(?:ment|ped|ping)?\b|\bT\/S\b/i, "supporting", "Transshipment shown", "S18", "any"],
    [/\b(free (?:trade )?zone|free ?port|FZE|FZCO|FTZ|jebel ali|colon free)\b/i, "supporting", "Free zone in the routing or parties", "S21", "place"],
    [/\b(switch(?:ed)? b\/?l|change of destination|destination (?:changed|amended)|amended (?:b\/?l|manifest|consignee))\b/i, "strong", "Switch or change to B/L or destination", "S19", "any"],
    [/\b(paid in cash|cash payment|payment\s*[:\-]?\s*cash)\b/i, "supporting", "Cash payment", "S25", "any"],
    [/\bletter of indemnity\b/i, "supporting", "Letter of indemnity mentioned", "S27", "any"],
    [/\bseal\b[^.]{0,30}\b(broken|replaced|tamper\w*|missing|mismatch|differs)\b/i, "strong", "Seal problem recorded", "S29", "any"],
    [/\b(ivory|pangolin|rhino horn|shark fins?|abalone|rosewood|pterocarpus|dalbergia|sea cucumber|glass eels?|live (?:animals|reptiles|birds))\b/i, "check", "Possible CITES or wildlife goods", "Check species, CITES permits and quotas.", "goods"],
    [/\b(drones?|UAVs?|night[- ]vision|thermal (?:imaging|sights?)|ammunition|firearms?|weapon parts|body armou?r|detonators?|centrifuges?|gyroscopes?)\b/i, "check", "Possible controlled or dual-use goods", "Check export and import licences and end user.", "goods"],
    [/\b(cigarettes?|tobacco|ethyl alcohol|spirits|whisk(?:e)?y|vodka)\b/i, "info", "Excise goods", "Check quantity, value, destination and excise suspension documents.", "goods"],
    [/\b(e-?waste|used batteries|used ty(?:re|ire)s|plastic (?:scrap|waste)|waste oil|used vehicles?|spare parts used)\b/i, "check", "Possible waste or used-vehicle shipment", "Check waste shipment rules and, for vehicles, stolen vehicle records.", "goods"],
    [/\b(pill press|tablet(?:ting)? (?:press|machine)|encapsulat\w+ machine)\b/i, "check", "Tableting equipment", "Equipment used in illicit tablet production; check the end user.", "goods"]
  ];
  // a product named after the goods is not the goods: whisky glasses, coffee bean grinders, ivory-coloured paint
  const LOOKALIKE = /\b(?:whisk(?:e)?y|vodka|spirits?|cigarettes?|tobacco|coffee(?: beans?)?|bananas?|pineapples?|avocados?|mangoe?s?|marble|charcoal|coal|ivory|drones?)[ -]+(?:glass(?:es|ware)?|tumblers?|decanters?|grinders?|roasters?|machines?|makers?|racks?|stands?|holders?|lighters?|ashtrays?|slicers?|peelers?|(?:tree )?plants?|flavou?r(?:s|ed|ing)?|scent(?:s|ed)?|print(?:s|ed)?|pattern(?:s|ed)?|effect|look|shaped|colou?r(?:s|ed)?|white|gr[ae]y|paint|grills?|costumes?|toys?|coast)\b/gi;
  const HARMLESS = /\b(?:methylated|mineral|white|surgical) spirits?\b|\btrans-?ship(?:ment|ping)?\s+(?:is |are )?(?:not )?(?:allowed|permitted|prohibited|forbidden)\b/gi;

  // places: [indicator, countries, ports and the country each one is in]
  const PLACES = [
    { level: "supporting", title: "Routing through a cocaine source or transit region", ref: "S16", cc: ["CO", "EC", "PE", "BR", "PA", "CR", "SR", "GY", "VE", "BO", "PY"],
      ports: { Guayaquil: "EC", Posorja: "EC", "Puerto Bolivar": "EC CO", Santos: "BR", Paranagua: "BR", Navegantes: "BR", Itajai: "BR", Cartagena: "CO", Turbo: "CO", "Santa Marta": "CO", Buenaventura: "CO", Callao: "PE", Paita: "PE", "Puerto Limon": "CR", Moin: "CR", Balboa: "PA", Cristobal: "PA", Manzanillo: "PA MX", Caucedo: "DO", "Puerto Cabello": "VE", Paramaribo: "SR" } },
    { level: "check", title: "Sanctions screening needed (country or port)", ref: "Trade with this destination is subject to sanctions regimes. Screen the parties and goods against the current lists.", cc: ["RU", "BY", "IR", "KP"],
      ports: { Novorossiysk: "RU", "St Petersburg": "RU", "St. Petersburg": "RU", "Bandar Abbas": "IR" } }
  ];
  const plain = function (t) { return String(t).normalize("NFD").replace(/[̀-ͯ]/g, ""); };
  PLACES.forEach(function (P) {
    P.port = {}; Object.keys(P.ports).forEach(function (k) { P.port[k.toLowerCase()] = P.ports[k].split(" "); });
    const land = names.filter(function (n) { return P.cc.indexOf(n[1]) > -1; });
    P.land = {}; land.forEach(function (n) { P.land[plain(n[0]).toLowerCase()] = [n[1]]; });
    if (P.cc.indexOf("KP") > -1) P.land.dprk = ["KP"];
    P.words = Object.keys(P.port).concat(Object.keys(P.land)).sort(function (a, b) { return b.length - a.length; }).map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|");
  });
  // is one of the places named here? free = text that is not a routing field, so it needs "origin", "from" or to stand alone
  function placeHit(P, text, free) {
    const t = plain(text), re = new RegExp("(^|[^A-Za-z])(" + P.words + ")(?![A-Za-z])", "gi");
    let m;
    while ((m = re.exec(t))) {
      const w = m[2].toLowerCase(), after = t.slice(m.index + m[0].length), before = t.slice(0, m.index + m[1].length);
      const own = P.port[w];
      if (own) { // Cartagena, Spain is not Cartagena, Colombia
        const near = after.split(/\b(?:to|via|port|for|and)\b|[\/;|>]| - /i)[0].split(",").slice(0, 2).join(",");
        const code = (near.match(/^\s*[,(]\s*([A-Z]{2})\b/) || [])[1], c = countryOf(near) || (CC[code] ? code : "");
        if (c && own.indexOf(c) < 0) continue;
        if (/petersburg/.test(w) && /\b(?:Florida|FL)\b/.test(near)) continue;
      }
      if (free && !/\b(?:origin|product of|produce of|from|ex|via|loaded (?:at|in)|pol|t\/s)\s*:?\s*(?:port of\s*)?$/i.test(before) &&
        t.replace(new RegExp("\\b(?:" + P.words + ")\\b", "gi"), "").replace(/[^A-Za-z]/g, "").length) continue;
      return true;
    }
    return false;
  }
  // 34,800 / 34.800 / 18,000.500 / 18000.5
  function toNumber(x) {
    x = x.replace(/ /g, "");
    const c = x.lastIndexOf(","), d = x.lastIndexOf(".");
    if (c > -1 && d > -1) return parseFloat(c > d ? x.replace(/\./g, "").replace(",", ".") : x.replace(/,/g, ""));
    if (/^\d{1,3}([.,]\d{3})+$/.test(x)) return parseFloat(x.replace(/[.,]/g, ""));
    return parseFloat(x.replace(",", "."));
  }
  const PRE = !window.LE_PRECURSORS ? [] : window.LE_PRECURSORS.rows.map(function (row) {
    const alts = [row[0]].concat(String(row[1]).split(";")).map(function (x) { return x.replace(/\(.*?\)/g, "").trim(); }).filter(function (x) { return x.length > 4; });
    return { row: row, re: new RegExp("(^|[^A-Za-z0-9-])(?:" + alts.map(function (a) { return a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")(?![A-Za-z0-9-])", "i") };
  });
  const RANK = { strong: 0, supporting: 1, check: 2, info: 3 };
  const NOT_GOODS = ["party", "route", "vessel", "bl", "seal"];

  function analyse(lines, parties, cons) {
    const text = lines.map(function (l) { return l.cells.map(function (c) { return c.s; }).join("  "); });
    const at = function (i) { return (lines[i].file === "pasted text" ? "line " + (i + 1) : "p." + lines[i].page) + ": " + text[i].slice(0, 150); };
    const sealWord = text.some(function (t) { return /\bseal/i.test(t); });

    function bag() {
      const F = [];
      F.add = function (level, title, why, ev, src) {
        let f = F.find(function (x) { return x.title === title; });
        if (!f) { f = { level: level, title: title, why: why, ev: [], src: src || null }; F.push(f); }
        if (ev && f.ev.indexOf(ev) < 0) f.ev.push(ev);
      };
      F.rule = function (level, title, ref, ev) {
        const w = WHY[ref];
        if (w) F.add(w.level === "strong" ? "strong" : level, title, w.why, ev, w.src); else F.add(level, title, ref, ev);
      };
      return F;
    }
    function scope(idx, mine, con) {
      const F = bag(), boxes = {}, goods = [], route = [];
      idx.forEach(function (i) {
        (text[i].toUpperCase().match(/\b[A-Z]{3}[UJZ][ -]?\d{6}[ -]?\d\b/g) || []).forEach(function (m) {
          const n = m.replace(/[ -]/g, "");
          if (!boxes[n]) boxes[n] = { n: n, ok: checkDigit(n) === +n[10], at: at(i) };
        });
      });
      const nBox = Math.max(1, Object.keys(boxes).length);
      idx.forEach(function (i) {
        lines[i].cells.forEach(function (c) {
          const k = c.kind, v = c.val || "";
          if (k === "goods" && v !== c.s || (k === "goods" && !kindOf(c.s))) goods.push(v);
          if (k === "route") route.push(c.s);
          const clean = c.s.replace(HARMLESS, " ").replace(LOOKALIKE, " ");
          if (k !== "party" && k !== "vessel") RULES.forEach(function (r) {
            const ok = r[4] === "goods" ? NOT_GOODS.indexOf(k) < 0 : r[4] === "place" ? k === "route" : true;
            if (ok && r[0].test(clean)) F.rule(r[1], r[2], r[3], at(i));
          });
          if (NOT_GOODS.indexOf(k) < 0) PRE.forEach(function (p) {
            const row = p.row;
            if (!(row[3] && c.s.indexOf(row[3]) > -1) && !p.re.test(c.s)) return;
            if (row[2] === "I" || row[2] === "II") F.add("strong", "Controlled precursor: " + row[0] + " (Table " + row[2] + ")", "Under international control (1988 UN Convention). Check the licence, end user and pre-export notification (PEN Online).", at(i));
            else F.add("check", "Chemical of concern: " + row[0], "Not in Tables I or II but known from illicit drug manufacture. Check the end use.", at(i));
          });
          if (k !== "party" && k !== "vessel" && k !== "bl") PLACES.forEach(function (P) { if (placeHit(P, v, k !== "route")) F.rule(P.level, P.title, P.ref, at(i)); });
          const kg = c.s.match(/(\d[\d., ]*\d)\s*(?:kgs?|kilos?)\b/i) || (k === "weight" && c.s.match(/^(\d[\d., ]*\d)$/));
          if (kg && !/total/i.test(text[i]) && toNumber(kg[1]) > 32500 * nBox) F.rule("supporting", nBox > 1 ? "Weight above what these containers normally carry" : "Weight above what one container normally carries", "S10", at(i));
        });
      });
      const load = goods.join(" ") || idx.map(function (i) { return text[i]; }).join(" ");
      idx.forEach(function (i) {
        const temp = text[i].match(/([+-]?\s?\d{1,2}(?:\.\d)?)\s*(?:°\s?C|deg(?:rees)? ?C)\b/i);
        if (!temp) return;
        const v = parseFloat(temp[1].replace(/\s/g, ""));
        if ((/banana/i.test(load) && (v < 11 || v > 16)) || (/frozen/i.test(load) && v > -10)) F.rule("supporting", "Reefer temperature does not fit the goods", "S32", at(i));
      });
      const list = Object.keys(boxes).map(function (n) { return boxes[n]; });
      list.filter(function (c) { return !c.ok; }).forEach(function (c) { F.add("check", "Container number fails the check digit", "A typing error or a false number. Compare with the box and the carrier.", c.n + " (should end in " + checkDigit(c.n) + "), " + c.at); });
      if (con && list.length && (con.table ? con.noSeal : sealWord || cons.length === 1) && !idx.some(function (i) { return /\bseals?\b/i.test(text[i]) && !con.table; }))
        F.add("check", "No seal number given", "Ask the carrier for the seal number and compare it at inspection.", "");
      if (idx.some(function (i) { return /\bto (?:the )?order\b/i.test(text[i]); })) F.add("info", "Consignment is 'to order'", "Normal with bank finance, but the final receiver is not named. Establish who will take delivery.", "");

      mine.forEach(function (p) {
        const who = p.role + " " + p.name + (p.where ? " (" + p.where + ")" : "");
        const both = p.name + " " + p.address;
        if (/\bP\.?\s?O\.?\s?Box\b|\b(apartment|apt\.|flat \d|residential|c\/o|care of|virtual office|self[- ]storage)\b/i.test(both)) F.rule("supporting", "PO box, residential or care-of address", "S4", who + ": " + p.address);
        if (p.role === "Exporter" && /\b(forward\w*|logistics|nvocc|cargo services|consolidat\w+|shipping agen\w+|bank)\b/i.test(p.name)) F.rule("supporting", "Shipper looks like an intermediary, not the producer", "S3", who);
        RULES.filter(function (r) { return r[4] === "place"; }).forEach(function (r) { if (r[0].test(both)) F.rule(r[1], r[2], r[3], who + ": " + p.address); });
        PLACES.forEach(function (P) {
          // the country decides; a port name alone only counts when no country is given
          if (p.country ? P.cc.indexOf(p.country) > -1 : p.address.split(",").some(function (x) { return x.trim() && placeHit(P, x, true); })) F.rule(P.level, P.title, P.ref, who + ": " + p.address);
        });
        p.emails.filter(function (e) { return FREEMAIL.test(e.split("@")[1]); }).forEach(function (e) { F.add("supporting", "Company uses a free email address", "An established trader normally uses its own domain.", who + ": " + e); });
        if (!p.phones.length && !p.emails.length && !p.web && (p.role === "Exporter" || p.role === "Importer")) F.add("supporting", "No telephone, email or website given", "The party cannot be contacted or verified from the document.", who);
        if (!p.address) F.add("supporting", "No address given", "The party cannot be located from the document.", who);
        p.phones.forEach(function (n) {
          const d = n.replace(/^00/, "+");
          if (d[0] !== "+" || !CC[p.country]) return;
          if (d.replace(/\D/g, "").indexOf(CC[p.country]) !== 0) F.add("supporting", "Telephone country code does not match the address", "The number belongs to another country than the stated address.", who + ": " + n + " but address in " + cname(p.country) + " (+" + CC[p.country] + ")");
        });
      });
      return { F: F, boxes: list, goods: goods.join(" ").trim(), route: route };
    }

    const all = lines.map(function (L, i) { return i; });
    const doc = scope(all.filter(function (i) { return lines[i].con < 0; }), parties.filter(function (p) { return !p.cons.length; }), null);
    if (cons.length > 1 && !sealWord && all.some(function (i) { return /\b[A-Z]{3}[UJZ][ -]?\d{6}[ -]?\d\b/i.test(text[i]); })) doc.F.add("check", "No seal numbers in the document", "Ask the carrier for seal numbers and compare them at inspection.", "");
    const out = cons.map(function (c, k) {
      const mine = parties.filter(function (p) { return p.cons.indexOf(k) > -1; });
      return Object.assign({ k: k, ref: c.ref, file: c.file, page: c.page, parties: mine }, scope(c.lines, mine, c));
    });

    // links between companies that present themselves as separate, within or across consignments
    const phoneKey = function (p, n) { // one form for +32 3 123 45 67, 0032 3 123 45 67 and (Belgium) 03 123 45 67
      const t = n.replace(/\(0\)/g, "").replace(/^\s*00/, "+"), d = t.replace(/\D/g, "");
      return t.trim()[0] === "+" ? d : CC[p.country] && d.length > 6 ? CC[p.country] + d.replace(/^0+/, "") : "";
    };
    [["a telephone number", function (p) { return p.phones.map(function (n) { return phoneKey(p, n); }); }], ["an email address", function (p) { return p.emails; }], ["an address", function (p) { return [norm(p.address)]; }]].forEach(function (t) {
      const by = new Map();
      parties.forEach(function (p) { t[1](p).forEach(function (k) { if (!k) return; if (!by.has(k)) by.set(k, []); if (by.get(k).indexOf(p) < 0) by.get(k).push(p); }); });
      by.forEach(function (list) {
        if (list.length < 2) return;
        const firms = list.filter(function (p, i) { return !list.slice(0, Math.min(i, 30)).some(function (q) { return similar(p.name, q.name) > 0.6; }); });
        if (firms.length < 2) return; // the same company in two roles
        const tag = function (p) { return p.role + " " + p.name + (cons.length > 1 && p.cons.length ? " (" + label(cons[p.cons[0]], p.cons[0]) + ")" : ""); };
        const ev = firms.slice(0, 4).map(tag).join(" and ") + (firms.length > 4 ? " and " + (firms.length - 4) + " more" : "");
        const ids = new Set(); list.forEach(function (p) { p.cons.forEach(function (k) { ids.add(k); }); });
        (ids.size ? Array.from(ids).map(function (k) { return out[k].F; }) : [doc.F]).forEach(function (F) { F.add("supporting", "Different companies share " + t[0], "A link between parties that present themselves as separate.", ev); });
      });
    });

    [doc].concat(out).forEach(function (o) {
      o.F.sort(function (a, b) { return RANK[a.level] - RANK[b.level]; });
      o.n = { strong: 0, supporting: 0, check: 0, info: 0 };
      o.F.forEach(function (f) { o.n[f.level]++; });
      o.flags = o.n.strong + o.n.supporting + o.n.check;
    });
    out.sort(function (a, b) { return b.n.strong - a.n.strong || b.n.supporting - a.n.supporting || b.n.check - a.n.check || a.k - b.k; });
    return { doc: doc, cons: out };
  }
  const label = function (c, k) { return c.ref ? "B/L " + c.ref : "Consignment " + (k + 1); };

  // ---------------------------------------------------------------- online checks
  async function getJson(url, opts) {
    const c = new AbortController(), t = setTimeout(function () { c.abort(); }, 25000);
    try {
      const r = await fetch(url, Object.assign({ signal: c.signal }, opts || {}));
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  let nomAt = 0, nomQueue = Promise.resolve();
  function geocode(q) { // OpenStreetMap allows one request per second
    const job = nomQueue.then(async function () {
      const wait = nomAt + 1100 - Date.now();
      if (wait > 0) await new Promise(function (r) { setTimeout(r, wait); });
      nomAt = Date.now();
      return getJson("https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=" + E(q), { referrerPolicy: "strict-origin-when-cross-origin" });
    });
    nomQueue = job.catch(function () {});
    return job;
  }
  function addressScore(a, b) {
    const x = norm(a).split(" ").filter(function (w) { return w.length > 2 || /\d/.test(w); });
    const y = " " + norm(b) + " ";
    return x.length ? x.filter(function (w) { return y.indexOf(" " + w + " ") > -1; }).length / x.length : 0;
  }

  async function checkRegisters(p) {
    const hits = [], failed = [];
    try {
      // search the name as written first, then without the legal form
      const tries = [p.name, core(p.name).join(" ")];
      for (let n = 0; n < tries.length; n++) {
        const j = await getJson("https://api.gleif.org/api/v1/lei-records?page%5Bsize%5D=50&filter%5Bfulltext%5D=" + E(tries[n]), { headers: { Accept: "application/vnd.api+json" } });
        (j.data || []).forEach(function (d) {
          const e = d.attributes.entity, ad = e.legalAddress || {};
          hits.push({ src: "GLEIF (LEI)", name: e.legalName.name, country: ad.country, address: [].concat(ad.addressLines || [], ad.postalCode, ad.city, cname(ad.country)).filter(Boolean).join(", "), status: e.status, since: (e.creationDate || "").slice(0, 10), url: "https://search.gleif.org/#/record/" + d.id });
        });
        if (hits.some(function (h) { return similar(p.name, h.name) === 1; })) break;
      }
    } catch (e) { failed.push("GLEIF"); }
    if (p.country === "FR") try {
      const j = await getJson("https://recherche-entreprises.api.gouv.fr/search?per_page=5&q=" + E(p.name));
      (j.results || []).forEach(function (r) { hits.push({ src: "French register", name: r.nom_raison_sociale || r.nom_complet, country: "FR", address: (r.siege || {}).adresse, status: r.etat_administratif === "A" ? "ACTIVE" : "CLOSED", since: r.date_creation, url: "https://annuaire-entreprises.data.gouv.fr/entreprise/" + r.siren }); });
    } catch (e) { failed.push("French register"); }
    if (p.country === "NO") try {
      const j = await getJson("https://data.brreg.no/enhetsregisteret/api/enheter?size=5&navn=" + E(p.name));
      ((j._embedded || {}).enheter || []).forEach(function (r) { const a = r.forretningsadresse || {}; hits.push({ src: "Norwegian register", name: r.navn, country: "NO", address: [].concat(a.adresse || [], a.postnummer, a.poststed).filter(Boolean).join(", "), status: r.konkurs ? "BANKRUPT" : "ACTIVE", since: r.stiftelsesdato, url: "https://virksomhet.brreg.no/nb/oppslag/enheter/" + r.organisasjonsnummer }); });
    } catch (e) { failed.push("Norwegian register"); }
    const good = hits.map(function (h) { h.score = similar(p.name, h.name) - (p.country && h.country && p.country !== h.country ? 0.15 : 0); return h; })
      .filter(function (h, i, all) { return h.score >= 0.6 && all.findIndex(function (x) { return x.url === h.url; }) === i; }).sort(function (a, b) { return b.score - a.score || addressScore(p.address, b.address) - addressScore(p.address, a.address); }).slice(0, 3);
    return { hits: good, failed: failed };
  }

  async function checkDomain(d) {
    const out = { domain: d };
    try { const a = await getJson("https://dns.google/resolve?type=A&name=" + E(d)); out.exists = !!(a.Answer && a.Answer.length); } catch (e) { out.exists = null; }
    try { const m = await getJson("https://dns.google/resolve?type=MX&name=" + E(d)); out.mail = !!(m.Answer && m.Answer.length); } catch (e) { out.mail = null; }
    try {
      const r = await getJson("https://rdap.org/domain/" + E(d));
      const ev = (r.events || []).find(function (x) { return x.eventAction === "registration"; });
      if (ev) out.registered = ev.eventDate.slice(0, 10);
    } catch (e) { /* many country domains publish no registration date */ }
    return out;
  }

  async function readPage(url) {
    const c = new AbortController(), t = setTimeout(function () { c.abort(); }, 40000);
    try {
      const r = await fetch("https://r.jina.ai/" + url, { signal: c.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.text();
    } finally { clearTimeout(t); }
  }
  function rankPage(u) {
    return /impressum|imprint|legal-?notice|mentions-legales|corporate-information|company-information/i.test(u) ? 3 : /contact|kontakt|contacto|contato/i.test(u) ? 2 : /about|location|offices/i.test(u) ? 1 : 0;
  }
  async function readSite(domain) {
    let home, base = "https://" + domain;
    try { home = await readPage(base); } catch (e) { return { pages: [], text: "", error: e.message }; }
    const links = [], re = /\]\((https?:\/\/[^)\s]+)/g;
    let m;
    while ((m = re.exec(home))) {
      const u = m[1];
      if (cleanDomain(u).endsWith(domain) && rankPage(u) && links.indexOf(u) < 0) links.push(u);
    }
    links.sort(function (a, b) { return rankPage(b) - rankPage(a); });
    if (!links.length) links.push(base + "/contact");
    const pages = [base];
    let text = home;
    for (const u of links.slice(0, 3)) { try { text += "\n" + (await readPage(u)); pages.push(u); } catch (e) { /* page not available */ } }
    return { pages: pages, text: text };
  }
  function compareSite(p, text) {
    const out = {};
    const digits = (text.match(/\+?\(?\d[\d\s().\/-]{5,}\d/g) || []).map(function (s) { return s.replace(/\D/g, ""); });
    const found = (text.match(/(?:\+|\b00)\d[\d\s().\/-]{6,}\d/g) || []).map(function (s) { return s.trim(); }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    out.sitePhones = found.slice(0, 5);
    out.phones = p.phones.map(function (n) {
      const d = n.replace(/\D/g, ""), tail = d.slice(-Math.min(8, d.length));
      return { n: n, ok: digits.some(function (x) { return x.indexOf(tail) > -1; }) };
    });
    if (p.address) {
      const CITY = { munich: "munchen", cologne: "koln", antwerp: "antwerpen", brussels: "brussel", vienna: "wien", geneva: "geneve", lisbon: "lisboa" };
      let t = " " + norm(text) + " ";
      Object.keys(CITY).forEach(function (k) { if (t.indexOf(" " + CITY[k] + " ") > -1) t += k + " "; });
      const parts = p.address.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
      const words = norm(p.address).split(" ").filter(function (w) { return (w.length > 2 || /\d/.test(w)) && norm(cname(p.country)).split(" ").indexOf(w) < 0; });
      const hit = words.filter(function (w) { return t.indexOf(" " + w + " ") > -1; });
      const street = parts.length ? norm(parts[0]) : "";
      const full = !!street && t.indexOf(" " + street + " ") > -1 && hit.length / Math.max(1, words.length) >= 0.7;
      out.address = { level: full || (words.length && hit.length / words.length >= 0.85) ? "match" : hit.length / Math.max(1, words.length) >= 0.4 ? "partial" : "no", missing: words.filter(function (w) { return hit.indexOf(w) < 0; }) };
    }
    out.name = core(p.name).length > 0 && core(p.name).every(function (w) { return (" " + norm(text) + " ").indexOf(" " + w + " ") > -1; });
    return out;
  }

  async function checkParty(i) {
    const p = S.parties[i], my = run;
    if (!p || p.busy) return;
    p.busy = true; p.res = {}; drawParty(i);
    const step = async function (k, fn) {
      try { p.res[k] = await fn(); } catch (e) { p.res[k] = { error: e.message || String(e) }; }
      if (my === run) drawParty(i);
    };
    await step("reg", function () { return checkRegisters(p); });
    if (p.address) await step("geo", async function () {
      let r = await geocode(p.address), exact = true;
      if (!r.length) { exact = false; const parts = p.address.split(","); if (parts.length > 2) r = await geocode(parts.slice(-3).join(",")); }
      return r.length ? { exact: exact, label: r[0].display_name, type: (r[0].addresstype || r[0].type || ""), cat: r[0].category, cc: ((r[0].address || {}).country_code || "").toUpperCase(), lat: r[0].lat, lon: r[0].lon } : { none: true };
    });
    if (p.web) {
      await step("dom", function () { return checkDomain(p.web); });
      await step("site", async function () {
        const s = await readSite(p.web);
        return s.text ? Object.assign(compareSite(p, s.text), { pages: s.pages }) : { error: s.error || "no text" };
      });
    }
    p.busy = false; p.done = true;
    if (my === run) drawParty(i);
  }

  // ---------------------------------------------------------------- screen
  host.innerHTML =
    '<header class="desk-head"><div><p class="eyebrow">Targeting support · the file stays in this browser</p><h2>Manifest analyser</h2>' +
    '<p class="hint" style="margin:4px 0 0;max-width:84ch">Add ship manifests or bills of lading in PDF. The tool lists the shippers and consignees, puts the consignments in order with the most risk flags first, shows the line each flag came from, and checks whether each company, its address and its telephone number can be confirmed.</p></div></header>' +
    '<div class="mf-drop" id="mf-drop"><label class="btn primary">Choose PDF manifest(s)<input type="file" id="mf-file" accept="application/pdf,.pdf" multiple hidden></label><span class="hint">or drop the files here</span>' +
    '<button type="button" class="btn ghost" id="mf-sample">Try a fictional example</button></div>' +
    '<details class="mf-paste"><summary>Or paste the manifest text</summary><textarea id="mf-text" rows="8" placeholder="Paste text copied from a manifest, email or scanned page"></textarea><button type="button" class="btn" id="mf-go">Analyse text</button></details>' +
    '<p class="note" id="mf-status" hidden></p><div id="mf-out" hidden>' +
    '<div class="rk-actions mf-acts"><button type="button" class="btn primary" id="mf-all">Check all importers and exporters</button><button type="button" class="btn ghost" id="mf-case">Add to case summary</button><button type="button" class="btn ghost" id="mf-copy">Copy report</button><button type="button" class="btn ghost" id="mf-print">Print / save as PDF</button><button type="button" class="btn ghost" id="mf-clear">Clear</button></div>' +
    '<p class="note">Checks send the company name, address and website (never the PDF) to GLEIF, the French and Norwegian registers, OpenStreetMap, Google DNS, rdap.org and the r.jina.ai page reader. Do not run them if your agency does not allow that for this case.</p>' +
    '<h3>Consignments <span class="hint" id="mf-fcount"></span></h3><p class="hint mf-how" id="mf-how"></p><div id="mf-find"></div>' +
    '<h3>Companies <span class="hint">correct any detail the reader got wrong, then check</span></h3><div id="mf-parties"></div><button type="button" class="btn ghost" id="mf-add">Add a company by hand</button>' +
    '<details class="rk-src"><summary>Text read from the document</summary><pre class="out" id="mf-raw"></pre></details>' +
    '<p class="hint" style="max-width:92ch">An indicator is a reason to look closer, not proof. "Not found" means the free source holds no match, not that a company does not exist. Confirm with the national register and your own databases.</p></div>';

  const status = function (t, bad) { const el = $("#mf-status"); el.hidden = !t; el.textContent = t || ""; el.classList.toggle("mf-bad", !!bad); };
  const LV = { strong: "Strong", supporting: "Supporting", check: "Check", info: "Note" };

  function flagList(F) {
    return '<ul class="mf-list">' + F.map(function (f) {
      return '<li class="mf-f mf-' + f.level + '"><span class="mf-tag">' + LV[f.level] + "</span><div><b>" + esc(f.title) + '</b><br><span class="hint">' + esc(f.why) + (f.src ? ' <a href="' + esc(f.src[1]) + '" target="_blank" rel="noopener" title="' + esc(f.src[0]) + '">Source</a>' : "") + "</span>" +
        (f.ev.length ? "<ul>" + f.ev.slice(0, 6).map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + (f.ev.length > 6 ? "<li>and " + (f.ev.length - 6) + " more</li>" : "") + "</ul>" : "") + "</div></li>";
    }).join("") + "</ul>";
  }
  function badges(n) {
    const b = [];
    if (n.strong) b.push('<span class="mf-b mf-bs">' + n.strong + " strong</span>");
    if (n.supporting) b.push('<span class="mf-b mf-bp">' + n.supporting + " supporting</span>");
    if (n.check) b.push('<span class="mf-b mf-bc">' + n.check + " to check</span>");
    return b.length ? b.join("") : '<span class="mf-b">no automatic flag</span>';
  }
  const boxHtml = function (c) { return '<span class="mf-box' + (c.ok ? "" : " bad") + '">' + esc(c.n) + (c.ok ? "" : " ✖ check digit") + "</span>"; };
  const short = function (t, n) { t = String(t || "").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  function cardHtml(c, i) {
    const by = function (r) { return c.parties.filter(function (p) { return p.role === r; }).map(function (p) { return esc(p.name) + (p.country ? ' <span class="hint">' + esc(cname(p.country)) + "</span>" : ""); }).join("<br>"); };
    const facts = [["Exporter", by("Exporter")], ["Importer", by("Importer")], ["Notify party", by("Notify party")], ["Goods", esc(short(c.goods, 260))], ["Route", c.route.map(function (r) { return esc(short(r, 90)); }).slice(0, 4).join("<br>")], ["Containers", c.boxes.slice(0, 12).map(boxHtml).join(" ") + (c.boxes.length > 12 ? " and " + (c.boxes.length - 12) + " more" : "")]];
    const open = S.open[c.k] === undefined ? i < 3 : S.open[c.k];
    return '<details class="mf-con' + (c.n.strong ? " has-strong" : "") + '" data-k="' + c.k + '"' + (open ? " open" : "") + '><summary><span class="mf-rank">' + (i + 1) + '</span><span class="mf-ref">' + esc(label(c, c.k)) + '</span><span class="mf-bs-row">' + badges(c.n) + "</span>" +
      '<span class="mf-sum">' + esc(short(c.goods || (c.parties[0] || {}).name || "", 90)) + "</span></summary>" +
      '<div class="mf-body"><dl class="mf-facts">' + facts.filter(function (f) { return f[1]; }).map(function (f) { return "<dt>" + f[0] + "</dt><dd>" + f[1] + "</dd>"; }).join("") + "</dl>" + (c.F.length ? flagList(c.F) : "") +
      '<div class="rk-actions"><button type="button" class="btn" data-ccase="' + c.k + '">Add this one to the case summary</button><button type="button" class="btn ghost" data-ccopy="' + c.k + '">Copy</button></div></div></details>';
  }
  function drawFindings() {
    const R = S.res; if (!R) return;
    const hot = R.cons.filter(function (c) { return c.flags; }), cold = R.cons.filter(function (c) { return !c.flags; });
    const max = S.all ? hot.length : 40;
    $("#mf-fcount").textContent = R.cons.length + (R.cons.length === 1 ? " in this document" : " in total · " + hot.length + " with flags");
    $("#mf-how").textContent = R.cons.length > 1 ? "Most flags first: strong, then supporting, then to check. The order shows how many flags were found, not how likely an offence is." : "";
    $("#mf-find").innerHTML =
      (R.doc.F.length ? '<section class="mf-doc"><h4>Applies to the whole document</h4>' + flagList(R.doc.F) + "</section>" : "") +
      hot.slice(0, max).map(cardHtml).join("") +
      (hot.length > max ? '<button type="button" class="btn" id="mf-more">Show all ' + hot.length + " consignments with flags</button>" : "") +
      (cold.length ? '<details class="mf-cold"' + (hot.length ? "" : " open") + "><summary>No automatic flag: " + cold.length + " consignment" + (cold.length === 1 ? "" : "s") + '</summary><p class="hint">That does not clear them. Go through the Risk checklist as well.</p>' +
        cold.slice(0, S.all ? cold.length : 60).map(function (c) { return cardHtml(c, hot.length + 3 + R.cons.indexOf(c)).replace(/<span class="mf-rank">\d+<\/span>/, '<span class="mf-rank">–</span>'); }).join("") + (cold.length > 60 && !S.all ? '<button type="button" class="btn" id="mf-more">Show all</button>' : "") + "</details>" : "");
  }
  const link = function (label, url) { return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + "</a>"; };
  const REG = { BE: ["KBO/BCE Belgium", "https://kbopub.economie.fgov.be/kbopub/zoeknaamfonetischform.html"], NL: ["KVK Netherlands", "https://www.kvk.nl/zoeken/?q={q}"], GB: ["Companies House", "https://find-and-update.company-information.service.gov.uk/search/companies?q={q}"], ZA: ["BizPortal South Africa", "https://www.bizportal.gov.za/"], DE: ["Handelsregister", "https://www.handelsregister.de/"], US: ["SEC EDGAR", "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&company={q}"] };
  function extLinks(p) {
    const q = E(p.name), r = REG[p.country];
    const l = [r ? link(r[0], r[1].replace("{q}", q)) : "", link("OpenCorporates", "https://opencorporates.com/companies?q=" + q), link("OpenSanctions", "https://www.opensanctions.org/search/?q=" + q), link("Google name + address", "https://www.google.com/search?q=" + E('"' + p.name + '" ' + p.address)), link("Find website", "https://www.google.com/search?q=" + E('"' + p.name + '" ' + cname(p.country) + " official website"))];
    if (p.phones[0]) l.push(link("Google the telephone", "https://www.google.com/search?q=" + E('"' + p.phones[0] + '"')));
    if (p.address) l.push(link("Map", "https://www.google.com/maps/search/?api=1&query=" + E(p.address)));
    return l.filter(Boolean).join(" · ");
  }
  function row(mark, head, body) {
    const sym = { ok: "✔", warn: "!", bad: "✖", q: "?" };
    return '<li class="mf-r mf-' + mark + '"><i>' + sym[mark] + "</i><div><b>" + esc(head) + "</b> " + body + "</div></li>";
  }
  function results(p) {
    const R = p.res || {}, out = [];
    if (R.reg) {
      if (R.reg.hits && R.reg.hits.length) R.reg.hits.forEach(function (h) {
        const sc = p.address ? addressScore(p.address, h.address) : 0;
        const dead = /INACTIVE|CLOSED|BANKRUPT/.test(h.status || "");
        out.push(row(dead ? "bad" : h.score >= 0.99 ? "ok" : "warn", "Company " + (h.score >= 0.99 ? "found" : "possible match") + " in " + h.src + ":", link(h.name, h.url) + " · " + esc(h.status || "") + (h.since ? " · since " + esc(h.since) : "") + "<br>Registered address: " + esc(h.address || "none") + (p.address ? "<br><span class='hint'>" + (sc >= 0.6 ? "Agrees with the manifest address" : sc >= 0.3 ? "Partly agrees with the manifest address" : "Differs from the manifest address") + "</span>" : "")));
      });
      else if (!R.reg.error && R.reg.failed.indexOf("GLEIF") < 0) out.push(row("q", "Company not found", "in the free registers searched (" + (p.country === "FR" ? "GLEIF, France" : p.country === "NO" ? "GLEIF, Norway" : "GLEIF only: many small companies have no LEI") + "). Use the register links below."));
      if (R.reg.failed && R.reg.failed.length) out.push(row("q", "Could not reach:", esc(R.reg.failed.join(", "))));
    }
    if (R.geo) {
      if (R.geo.error) out.push(row("q", "Address check failed:", esc(R.geo.error)));
      else if (R.geo.none) out.push(row("warn", "Address not found on the map.", "OpenStreetMap is incomplete in some countries; check the map link."));
      else {
        const home = /house|apartments|residential/.test(R.geo.type);
        const wrong = p.country && R.geo.cc && p.country !== R.geo.cc && !(p.country === "HK" && R.geo.cc === "CN");
        out.push(row(wrong ? "bad" : !R.geo.exact || home ? "warn" : "ok", wrong ? "Address maps to another country:" : R.geo.exact ? "Address found on the map:" : "Only the area was found, not the street:", esc(R.geo.label) + " (" + esc(R.geo.type) + (home ? ", looks residential" : "") + ") " + link("view", "https://www.openstreetmap.org/?mlat=" + R.geo.lat + "&mlon=" + R.geo.lon + "#map=18/" + R.geo.lat + "/" + R.geo.lon)));
      }
    }
    if (R.dom) {
      const d = R.dom;
      const young = d.registered && (Date.now() - Date.parse(d.registered)) < 366 * 864e5;
      if (d.exists === false && !d.mail) out.push(row("bad", "Website domain does not resolve:", esc(d.domain)));
      else if (d.exists !== null) out.push(row(young ? "bad" : "ok", young ? "Website domain registered less than a year ago:" : "Website domain exists:", link(d.domain, "https://" + d.domain) + (d.registered ? " · registered " + esc(d.registered) : " · registration date not published") + (d.mail === false ? " · no mail server" : "") + (p.webFromEmail ? " · taken from the email address" : "")));
    } else if (p.done && !p.web) out.push(row("q", "No website known.", "Use Find website, type it in the Website box and check again."));
    if (R.site) {
      const s = R.site;
      if (s.error) out.push(row("q", "Website could not be read", "(" + esc(s.error) + "). Open it and paste the text of its contact page below."));
      else {
        out.push(row(s.name ? "ok" : "warn", "Company name", s.name ? "appears on the website." : "was not seen on the pages read."));
        if (s.address) out.push(row(s.address.level === "match" ? "ok" : s.address.level === "partial" ? "warn" : "bad", s.address.level === "match" ? "Address matches the website." : s.address.level === "partial" ? "Address only partly matches the website." : "Address not seen on the pages read.", s.address.level === "match" || !s.address.missing.length ? "" : "Not seen: " + esc(s.address.missing.join(", "))));
        else out.push(row("q", "Address:", "none on the manifest to compare."));
        if (!s.phones.length) out.push(row("q", "Telephone:", "none on the manifest to compare." + (s.sitePhones.length ? " Website shows " + esc(s.sitePhones.join(" | ")) : "")));
        s.phones.forEach(function (x) { out.push(row(x.ok ? "ok" : "bad", "Telephone " + x.n, x.ok ? "matches the website." : "was not seen on the pages read." + (s.sitePhones.length ? " Website shows " + esc(s.sitePhones.join(" | ")) : ""))); });
        if (s.pages) out.push('<li class="hint">Read: ' + s.pages.map(function (u, i) { return i ? link(u.replace(/^https?:\/\//, "").slice(0, 60), u) : link(p.web, u); }).join(", ") + "</li>");
      }
    }
    return out.join("");
  }
  function needsPaste(s) {
    return !!(s.error || !s.name || (s.address && s.address.level !== "match") || (s.phones || []).some(function (x) { return !x.ok; }));
  }
  function partyHtml(p, i) {
    const f = function (k, label, v, wide) { return '<label class="cs-f' + (wide ? " wide" : "") + '"><span>' + label + '</span><input type="text" data-p="' + i + '" data-k="' + k + '" value="' + esc(v) + '" autocomplete="off"></label>'; };
    return '<div class="mf-party" id="mf-p' + i + '"><div class="mf-phead"><select data-p="' + i + '" data-k="role">' + ["Exporter", "Importer", "Notify party", "Forwarder"].map(function (r) { return "<option" + (r === p.role ? " selected" : "") + ">" + r + "</option>"; }).join("") + "</select>" +
      '<span class="hint">' + esc(p.where || "") + (p.refs.length ? " · " + esc(p.refs.slice(0, 4).join(", ")) : "") + '</span><button type="button" class="btn primary" data-check="' + i + '"' + (p.busy ? " disabled" : "") + ">" + (p.busy ? "Checking…" : p.done ? "Check again" : "Check this company") + "</button></div>" +
      '<div class="cs-grid">' + f("name", "Name", p.name) + f("country", "Country code", p.country) + f("address", "Address", p.address, true) + f("phones", "Telephone(s), separated by ;", p.phones.join("; ")) + f("emails", "Email", p.emails.join("; ")) + f("web", "Website", p.web) + "</div>" +
      '<ul class="mf-res">' + results(p) + "</ul>" +
      (p.res && p.res.site && needsPaste(p.res.site) ? '<textarea rows="3" data-paste="' + i + '" placeholder="Not matched? Paste the text of the company\'s contact or legal notice page here to compare again"></textarea>' : "") +
      '<p class="mf-links">' + extLinks(p) + "</p></div>";
  }
  function drawParty(i) { const el = $("#mf-p" + i); if (el) el.outerHTML = partyHtml(S.parties[i], i); }
  function drawParties() { $("#mf-parties").innerHTML = S.parties.length ? S.parties.map(partyHtml).join("") : '<p class="hint">No shipper or consignee labels were recognised. Add the companies by hand below.</p>'; }

  function redo() { S.res = analyse(S.lines, S.parties, S.cons); drawFindings(); }
  function show() {
    $("#mf-out").hidden = false;
    redo(); drawParties();
    $("#mf-raw").textContent = S.lines.map(function (l) { return l.cells.map(function (c) { return c.s; }).join("    "); }).join("\n");
  }
  function load(lines, files) {
    run++;
    const tables = findTables(lines);
    classify(lines, tables.used);
    const cons = segment(lines, tables);
    const blocks = findBlocks(lines, tables);
    blocks.forEach(function (b) { b.con = lines[b.line].con; if (!b.ref && cons[b.con] && cons.length > 1) b.ref = cons[b.con].ref; });
    S = { files: files, lines: lines, parties: mergeParties(blocks.map(parseBlock)), cons: cons, res: null, open: {}, all: false };
    show();
  }
  async function takeFiles(files) {
    const pdfs = Array.from(files).filter(function (f) { return /\.pdf$/i.test(f.name) || f.type === "application/pdf"; });
    if (!pdfs.length) { status("Choose PDF files.", true); return; }
    let lines = [], pages = 0; const empty = [], broken = [];
    status("Reading…");
    for (const f of pdfs) {
      try {
        const r = await readPdf(f);
        if (r.lines.length < 3) empty.push(f.name); else { lines = lines.concat(r.lines); pages += r.pages; }
      } catch (e) { broken.push(f.name + (e && e.name === "PasswordException" ? " (password protected)" : "")); }
    }
    const warn = (empty.length ? " No text in " + empty.join(", ") + ": it is a scan or photo. Run text recognition (OCR) first, or paste the text." : "") + (broken.length ? " Could not open " + broken.join(", ") + "." : "");
    if (lines.length) load(lines, pdfs.map(function (f) { return f.name; }));
    status((lines.length ? "Read " + pages + " page(s)." : "") + warn, !!warn);
  }

  function flagText(F) { return F.map(function (f) { return "  - [" + LV[f.level] + "] " + f.title + (f.ev.length ? ": " + f.ev.slice(0, 3).join(" | ") : ""); }); }
  function cardText(c, i) {
    const by = function (r) { return c.parties.filter(function (p) { return p.role === r; }).map(function (p) { return p.name; }).join("; "); };
    return [(i === undefined ? "" : i + 1 + ". ") + label(c, c.k) + " (" + (c.flags ? [c.n.strong && c.n.strong + " strong", c.n.supporting && c.n.supporting + " supporting", c.n.check && c.n.check + " to check"].filter(Boolean).join(", ") : "no automatic flag") + ")"]
      .concat([["Exporter", by("Exporter")], ["Importer", by("Importer")], ["Goods", short(c.goods, 200)], ["Containers", c.boxes.map(function (b) { return b.n + (b.ok ? "" : " (check digit invalid)"); }).join(", ")]].filter(function (x) { return x[1]; }).map(function (x) { return "  " + x[0] + ": " + x[1]; }), flagText(c.F)).join("\n");
  }
  function report() {
    const out = ["Manifest analysis: " + (S.files.join(", ") || "pasted text")], R = S.res;
    if (R.doc.F.length) out.push("WHOLE DOCUMENT", flagText(R.doc.F).join("\n"));
    out.push("CONSIGNMENTS" + (R.cons.length > 1 ? " (most flags first; the order is not a probability)" : ""));
    R.cons.filter(function (c) { return c.flags; }).forEach(function (c, i) { out.push(cardText(c, i)); });
    const cold = R.cons.filter(function (c) { return !c.flags; });
    if (cold.length) out.push("No automatic flag: " + cold.map(function (c) { return label(c, c.k); }).join(", "));
    out.push("COMPANIES");
    S.parties.forEach(function (p) {
      out.push("* " + p.role + ": " + [p.name, p.address, p.phones.join("; "), p.emails.join("; "), p.web].filter(Boolean).join(" | "));
      const tmp = document.createElement("ul"); tmp.innerHTML = results(p).replace(/<br>/g, "; ");
      tmp.querySelectorAll("li.mf-r").forEach(function (li) { out.push("    " + li.querySelector("i").textContent + " " + li.querySelector("div").textContent.replace(/\s+/g, " ").trim()); });
      if (!p.done) out.push("    not checked online");
    });
    return out.join("\n");
  }

  const SAMPLE = [
    "CARGO MANIFEST (FICTIONAL TRAINING EXAMPLE)",
    "Vessel: EXAMPLE TRADER   Voyage: 042W",
    "Port of loading: Guayaquil, Ecuador   Port of discharge: Antwerp, Belgium",
    "",
    "B/L No: EXMP240001",
    "Shipper:",
    "Frutas Ejemplo Logistics S.A.",
    "Av. Ficticia 100, Guayaquil, Ecuador",
    "Tel: +507 6000 0000",
    "Email: frutas.ejemplo@gmail.com",
    "",
    "Consignee:",
    "Example Import BVBA",
    "PO Box 0000, 2000 Antwerp, Belgium",
    "Tel: +32 3 000 00 00",
    "",
    "Container: MSCU1234560   Seal: 000111",
    "Description of goods: Fresh bananas and general merchandise",
    "Gross weight: 34,800 kg   Temperature: -2 °C",
    "Freight: paid in cash"
  ].join("\n");

  host.addEventListener("change", function (e) {
    if (e.target.id === "mf-file") { takeFiles(e.target.files).then(function () { e.target.value = ""; }); return; }
    const i = e.target.dataset.p, k = e.target.dataset.k;
    if (i !== undefined && k) {
      const p = S.parties[+i], v = e.target.value.trim();
      if (k === "phones" || k === "emails") p[k] = v.split(";").map(function (x) { return x.trim(); }).filter(Boolean);
      else if (k === "web") { p.web = cleanDomain(v); p.webFromEmail = false; }
      else if (k === "country") p.country = v.toUpperCase().slice(0, 2);
      else p[k] = v;
      p.res = {}; p.done = false;
      redo();
    }
    const pa = e.target.dataset.paste;
    if (pa !== undefined && e.target.value.trim()) {
      const p = S.parties[+pa];
      p.res.site = compareSite(p, e.target.value); drawParty(+pa);
    }
  });
  host.addEventListener("click", function (e) {
    const c = e.target.closest("[data-check]");
    if (c) { checkParty(+c.dataset.check); return; }
    const one = e.target.dataset.ccase || e.target.dataset.ccopy;
    if (one !== undefined) {
      const con = S.res.cons.find(function (x) { return x.k === +one; });
      if (e.target.dataset.ccopy) { window.LE_OSINT.copy(cardText(con)); return; }
      if (window.LE_OSINT.caseAddRisk) window.LE_OSINT.caseAddRisk(cardText(con));
      if (window.LE_OSINT.showView) window.LE_OSINT.showView("case");
      return;
    }
    const id = e.target.id;
    if (id === "mf-go") { const t = $("#mf-text").value; if (t.trim()) { load(textLines(t), []); status("Text analysed."); } }
    else if (id === "mf-sample") { load(textLines(SAMPLE), ["fictional example"]); status("Fictional example: the companies do not exist."); }
    else if (id === "mf-add") { S.parties.push({ role: "Exporter", name: "", address: "", phones: [], fax: [], emails: [], web: "", country: "", refs: [], cons: S.cons.length === 1 ? [0] : [], where: "added by hand" }); drawParties(); }
    else if (id === "mf-more") { S.all = true; drawFindings(); }
    else if (id === "mf-all") {
      (async function () {
        const my = run;
        for (let i = 0; i < S.parties.length; i++) {
          if (my !== run) return;
          const p = S.parties[i];
          if ((p.role === "Exporter" || p.role === "Importer") && p.name) await checkParty(i);
        }
        if (my === run) status("Checks finished.");
      })();
    }
    else if (id === "mf-copy") window.LE_OSINT.copy(report());
    else if (id === "mf-case") {
      if (window.LE_OSINT.caseAddRisk) window.LE_OSINT.caseAddRisk(report());
      if (window.LE_OSINT.showView) window.LE_OSINT.showView("case");
    }
    else if (id === "mf-print") {
      const w = document.createElement("div"); w.id = "case-print";
      const old = document.getElementById("case-print"); if (old) old.remove();
      w.innerHTML = "<h1>Manifest analysis</h1><pre style='white-space:pre-wrap;font:11px/1.45 monospace'>" + esc(report()) + "</pre>";
      document.body.appendChild(w); document.body.classList.add("print-case");
      const done = function () { document.body.classList.remove("print-case"); w.remove(); window.removeEventListener("afterprint", done); };
      window.addEventListener("afterprint", done);
      window.print(); setTimeout(done, 60000);
    }
    else if (id === "mf-clear") { run++; S = { files: [], lines: [], parties: [], cons: [], res: null }; $("#mf-out").hidden = true; $("#mf-text").value = ""; status(""); }
  });
  host.addEventListener("toggle", function (e) { if (e.target.classList && e.target.classList.contains("mf-con") && S.open) S.open[e.target.dataset.k] = e.target.open; }, true);
  const drop = $("#mf-drop");
  ["dragover", "drop"].forEach(function (t) { host.addEventListener(t, function (e) { if (e.dataTransfer && Array.from(e.dataTransfer.types).indexOf("Files") > -1) { e.preventDefault(); if (t === "drop") takeFiles(e.dataTransfer.files); drop.classList.toggle("over", t === "dragover"); } }); });
})();
