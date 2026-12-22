/* LE OSINT Framework: start screen. Four jobs (container, air cargo, passenger, vessel), each with one box to type in
   and the steps that use the tools already in this site. Edit the steps in JOBS below. */
(function () {
  "use strict";
  const host = document.getElementById("start");
  if (!host) return;
  const O = window.LE_OSINT;
  const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };
  const go = function (v) { return function () { O.showView(v); }; };
  const run = function (v, fn, arg) { return function () { O.showView(v); if (O[fn]) O[fn](arg); }; };
  const summary = function (kind) { return function () { if (O.caseKind) O.caseKind(kind); O.showView("case"); }; };

  // markings officers read on the real thing: container doors, a waybill barcode, passport lines, draught marks
  const bars = [3, 1, 2, 1, 4, 2, 1, 3, 1, 1, 2, 4, 1, 2, 3, 1, 2, 1, 4, 1];
  const ART = {
    container: '<g fill="none" stroke="currentColor" stroke-width="3"><rect x="8" y="10" width="104" height="80"/><path d="M60 10V90"/><path d="M20 20V80M28 20V80M36 20V80M44 20V80M76 20V80M84 20V80M92 20V80M100 20V80" stroke-width="2"/><path d="M52 16V84M68 16V84" stroke-width="4"/><path d="M47 56H57M63 56H73" stroke-width="4"/></g>',
    air: '<g fill="currentColor">' + (function () { let x = 8, h = ""; bars.forEach(function (w) { h += '<rect x="' + x + '" y="12" width="' + w * 1.5 + '" height="52"/>'; x += w * 1.5 + 2.4; }); return h; })() + '<path d="M8 74H112V77H8zM8 84H70V87H8z"/></g>',
    passenger: '<g fill="none" stroke="currentColor" stroke-width="3"><rect x="8" y="10" width="104" height="80" rx="5"/><circle cx="34" cy="34" r="9"/><path d="M18 60C18 48 50 48 50 60"/><path d="M62 28H100M62 40H100M62 52H86" stroke-width="2.5"/></g><g fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 70H36"/>' + [44, 54, 64, 74, 84, 94].map(function (x) { return '<path d="M' + (x + 5) + ' 66L' + x + " 70L" + (x + 5) + ' 74"/>'; }).join("") + '<path d="M18 82H60"/>' + [68, 78, 88].map(function (x) { return '<path d="M' + (x + 5) + ' 78L' + x + " 82L" + (x + 5) + ' 86"/>'; }).join("") + "</g>",
    vessel: '<g fill="none" stroke="currentColor" stroke-width="3"><path d="M10 52H110L98 84H24Z"/><path d="M26 52V34H58V52M34 34V20H48V34"/><path d="M66 52V40H102V52M84 40V52" stroke-width="2.5"/><path d="M4 92Q14 86 24 92T44 92T64 92T84 92T104 92T116 92" stroke-width="2.5"/></g><g stroke="currentColor" stroke-width="2.5"><path d="M94 58H100M92 65H98M90 72H96"/></g>'
  };
  const art = function (k) { return '<svg class="st-art" viewBox="0 0 120 100" aria-hidden="true">' + ART[k] + "</svg>"; };

  const JOBS = {
    container: {
      name: "Container", line: "Container number, bill of lading or ship manifest",
      ask: "Container or bill of lading number", ph: "MSCU1234566", btn: "Track",
      hint: "Checks the number, finds the owner and the shipping line, and opens the tracking. Nothing is sent until you open a tracking page.",
      find: function (v) { run("track", "trackSearch", v)(); },
      steps: [
        ["Read the manifest", "Add a PDF. The consignments with the most risk flags come first.", go("manifest")],
        ["Track the container", "Open the shipping line's tracking and look for transshipment and long stops.", go("track")],
        ["Check the goods code", "Search the HS code or the words used for the goods.", go("hs")],
        ["Check for drug precursors", "See whether a chemical is under international control.", go("precursors")],
        ["Check the ports", "Find a port by name or code and open it on a map.", go("ports")],
        ["Tick the risk indicators", "40 published indicators for sea containers.", run("risk", "riskMode", "sea")],
        ["Write the case summary", "One page to print or save as PDF.", summary("Sea container")]
      ], guide: "container"
    },
    air: {
      name: "Air cargo", line: "Air waybill, airline or express parcel",
      ask: "Air waybill number (11 digits)", ph: "235-32642956", btn: "Check",
      hint: "Checks the last digit, names the airline and links to tracking. Nothing is sent.",
      find: function (v) { run("air", "airSearch", v)(); },
      steps: [
        ["Read the waybill or cargo manifest", "Add a PDF. Parties, goods and risk flags are listed per consignment.", go("manifest")],
        ["Check the flight", "Route, aircraft and live position.", go("flights")],
        ["Check the goods code", "Search the HS code or the words used for the goods.", go("hs")],
        ["Check for drug precursors", "See whether a chemical is under international control.", go("precursors")],
        ["Tick the risk indicators", "15 published indicators for air cargo and express parcels.", run("risk", "riskMode", "air")],
        ["Write the case summary", "One page to print or save as PDF.", summary("Air cargo")]
      ]
    },
    passenger: {
      name: "Passenger", line: "Flight, travel document or traveller",
      ask: "Flight number", ph: "SN2591", btn: "Look up",
      hint: "Shows the route and the airline. The flight number is sent to adsbdb.com.",
      find: function (v) { run("flights", "flightSearch", v)(); },
      note: "<b>Select on behaviour, route and document facts.</b> Never on race, ethnic origin, religion or similar. Nationality on its own is not a reason. An officer decides, not this tool. Passenger data (API and PNR) is only available through your national Passenger Information Unit.",
      steps: [
        ["Check the entry rules", "Does this passport need a visa for the destination?", go("visas")],
        ["Compare the document with a genuine one", "PRADO shows the security features of real passports and ID cards.", { src: "PRADO (EU register of authentic documents)" }],
        ["Check stolen and lost documents", "Interpol SLTD, through your NCB or border system. Police access only.", { src: "Interpol SLTD (stolen & lost travel documents)" }],
        ["Check public wanted notices", "Interpol Red Notices. Most notices are not public, so check your own system as well.", { src: "Interpol Red Notices" }],
        ["Research one person", "Open a profile when you have a legal reason to look further.", go("profile")],
        ["Write the case summary", "One page to print or save as PDF.", summary("Passenger / baggage")]
      ]
    },
    vessel: {
      name: "Vessel", line: "Ship name, IMO number or MMSI",
      ask: "Ship name, IMO number or MMSI", ph: "9074729", btn: "Find sources",
      hint: "Lists every source that can search this ship, already filled in. Nothing is sent until you open one.",
      check: function (v) {
        const d = v.replace(/^IMO\s*/i, "").replace(/\s/g, "");
        if (!/^\d{7}$/.test(d)) return "";
        let s = 0; for (let i = 0; i < 6; i++) s += +d[i] * (7 - i);
        return s % 10 === +d[6] ? "" : "IMO " + d + " is not valid: the last digit should be " + (s % 10) + ". Check for a typing error, or an invented number.";
      },
      find: function (v) {
        const d = v.replace(/^(IMO|MMSI)\s*/i, "").replace(/\s/g, "");
        O.setSelector(/^\d{7}$/.test(d) || /^\d{9}$/.test(d) ? d : v, /^\d{7}$/.test(d) ? "imo" : /^\d{9}$/.test(d) ? "mmsi" : "vessel");
      },
      steps: [
        ["Check the owner and inspections", "Equasis lists owners, managers and port inspections. Free account needed.", { src: "Equasis (owner, manager, inspections)" }],
        ["Look for gaps in the track", "Global Fishing Watch shows where a ship stopped sending its position.", { src: "Global Fishing Watch (AIS gaps)" }],
        ["Check the ports", "Find a port by name or code and open it on a map.", go("ports")],
        ["Read the cargo manifest", "Add a PDF. The consignments with the most risk flags come first.", go("manifest")],
        ["Write the case summary", "One page to print or save as PDF.", summary("Vessel")]
      ], guide: "vessel"
    }
  };
  const srcOf = function (n) { return O.LEAVES.find(function (l) { return l.name === n; }); };

  let open = "";
  function home() {
    host.innerHTML = '<h2 class="st-h">What are you checking?</h2><div class="st-grid">' + Object.keys(JOBS).map(function (k) {
      return '<button type="button" class="st-tile st-' + k + '" data-job="' + k + '"><span class="st-name">' + JOBS[k].name + '</span><span class="st-line">' + JOBS[k].line + "</span>" + art(k) + "</button>";
    }).join("") + '</div><p class="st-more">Something else? Type any name, number or address in the search bar above, or <button type="button" class="st-link" data-job-all="1">open all tools</button>.</p>';
  }
  function job(k) {
    const J = JOBS[k];
    host.innerHTML = '<button type="button" class="st-back" data-job="">Back to start</button>' +
      '<div class="st-head st-' + k + '"><h2>' + J.name + "</h2>" + art(k) + "</div>" +
      '<form class="st-form" id="st-form" novalidate><label for="st-in">' + J.ask + '</label><div class="st-row"><input id="st-in" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="' + J.ph + '"><button type="submit" class="btn primary">' + J.btn + '</button></div><p class="st-err" id="st-err" role="alert" hidden></p><p class="st-hint">' + J.hint + "</p></form>" +
      (J.note ? '<p class="st-note">' + J.note + "</p>" : "") +
      '<h3 class="st-h3">Then work through these</h3><ol class="st-steps">' + J.steps.map(function (s, i) {
        const l = s[2].src ? srcOf(s[2].src) : null;
        if (s[2].src && !l) return "";
        const inner = "<b>" + esc(s[0]) + "</b><span>" + esc(s[1]) + (l ? " <em>Opens a website.</em>" : "") + "</span>";
        return "<li>" + (l ? '<a class="st-step" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + inner + "</a>" : '<button type="button" class="st-step" data-step="' + i + '">' + inner + "</button>") + "</li>";
      }).join("") + "</ol>" +
      (J.guide ? '<button type="button" class="btn ghost st-guide" data-guide="' + J.guide + '">Open the full step-by-step guide</button>' : "");
  }
  function show(k) {
    open = JOBS[k] ? k : "";
    if (open) job(open); else home();
    document.body.classList.toggle("in-job", !!open);
    O.showView("start");
  }
  host.addEventListener("click", function (e) {
    const j = e.target.closest("[data-job]"); if (j) { show(j.dataset.job); return; }
    const s = e.target.closest("[data-step]"); if (s) { JOBS[open].steps[+s.dataset.step][2](); return; }
    const g = e.target.closest("[data-guide]"); if (g) { O.playbook(g.dataset.guide); return; }
    if (e.target.closest("[data-job-all]")) { e.stopPropagation(); O.allTools(true); }
  });
  host.addEventListener("submit", function (e) {
    e.preventDefault();
    const J = JOBS[open], v = document.getElementById("st-in").value.trim(), err = document.getElementById("st-err");
    const wrong = !v ? "Type a number first, for example " + J.ph + "." : J.check && err.dataset.for !== v ? J.check(v) : "";
    err.hidden = !wrong; err.textContent = wrong; err.dataset.for = "";
    if (wrong) {
      if (v) { err.dataset.for = v; err.textContent = wrong + " Press the button again to search anyway."; }
      document.getElementById("st-in").focus(); return;
    }
    J.find(v);
  });
  home();
  O.startJob = show;
  const m = (location.hash || "").match(/^#start=(\w+)/);
  if (m) show(m[1]);
})();
