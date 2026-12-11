"use strict";
(function () {
  var CATS = { writer: "Writers", composer: "Composers", artist: "Painters and other artists", film: "Film", photographer: "Photographers" };
  var WORK_CATS = { film: "Films", writing: "Books, plays and poems", music: "Music" };
  var PAGE = 150;

  var RULES = {
    "70": { label: "Life + 70", people: 70,
      where: "The European Union and EEA, the United Kingdom, Switzerland, Russia, Turkey, Ukraine, Israel, Brazil, Argentina, Chile and Australia (creators who died in 1955 or later).",
      extra: "In France, wartime extensions and the 30-year extra term for composers and writers killed for France can keep a work protected." },
    "60": { label: "Life + 60", people: 60,
      where: "India, Bangladesh and Venezuela, among others.",
      extra: "Counted from 1 January after the death year. Some laws give shorter or longer terms for photographs and films." },
    "50": { label: "Life + 50", people: 50,
      where: "China, Hong Kong, Taiwan, Egypt, South Africa, Thailand, Vietnam, the Philippines, Pakistan and New Zealand, among others.",
      extra: "New Zealand plans to move to life + 70. Check the current law there before you rely on this date." },
    "80": { label: "Life + 80", people: 80,
      where: "Spain (creators who died before 8 December 1987), Colombia and Equatorial Guinea.",
      extra: "Spain gives life + 80 only to creators who died before 8 December 1987. Everywhere else in the EU these creators are already free under life + 70." },
    "works": { label: "United States: works", works: true,
      where: "The United States. Works first published in the US before 1978 have a term of 95 years from publication. The term ends on 31 December, so the work is free on the next 1 January.",
      extra: "This list shows works first published in that year, anywhere. Works by foreign authors that the US restored in 1996 follow the same 95-year term. A work can still be protected in other countries. A new song arrangement, translation or recording can have its own copyright. Paintings are not listed, because Wikidata dates them by creation, not by publication." },
    "recordings": { label: "United States: sound recordings", recordings: true,
      where: "The United States. The Music Modernization Act gives recordings first published from 1923 to 1946 a term of 100 years from publication. The term ends on 31 December, so the recording is free on the next 1 January.",
      extra: "Wikidata has few recordings with usable dates, so this list is short or empty. The underlying song or composition has its own, separate term. Recordings from 1947 to 1956 last 110 years. Later recordings made before 1972 are protected until 2067." }
  };

  var state = { year: null, rule: "70", cat: "all", q: "", country: "all", order: "group", shown: PAGE };
  var index, cache = {};
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function link(href, text, cls) {
    var a = el("a", cls, text);
    a.href = href;
    return a;
  }
  function safeUrl(u) { return /^https:\/\/[a-z-]+\.wikipedia\.org\//.test(u || "") ? u : null; }

  function readHash() {
    var p = location.hash.replace(/^#/, "").split("/");
    if (p[0] && index.years.indexOf(+p[0]) >= 0) state.year = +p[0];
    if (p[1] && RULES[p[1]]) state.rule = p[1];
    if (p[2]) state.cat = p[2];
  }
  function writeHash() {
    history.replaceState(null, "", "#" + state.year + "/" + state.rule + "/" + state.cat);
  }

  function load(year) {
    if (cache[year]) return Promise.resolve(cache[year]);
    return fetch("data/" + year + ".json").then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (d) { cache[year] = d; return d; });
  }

  function items() {
    var d = cache[state.year], r = RULES[state.rule];
    if (r.works) return d.works.map(function (w) { return { w: w, cat: w.cat }; });
    if (r.recordings) return d.recordings.map(function (w) { return { w: w, cat: w.cat }; });
    return d.people[String(r.people)].map(function (p) { return { p: p }; });
  }

  function catList() {
    var r = RULES[state.rule];
    return (r.works || r.recordings) ? (r.works ? WORK_CATS : {}) : CATS;
  }

  function buildControls() {
    var yb = $("years");
    yb.textContent = "";
    index.years.forEach(function (y) {
      var b = el("button", null, String(y));
      b.type = "button";
      b.setAttribute("aria-pressed", y === state.year);
      b.onclick = function () { state.year = y; state.country = "all"; state.shown = PAGE; refresh(); };
      yb.appendChild(b);
    });
    var c = index.counts[state.year];
    $("builtinfo").textContent = "Data built " + index.built + ". Wikidata is edited all the time, so these lists will change.";

    var rb = $("rules");
    rb.textContent = "";
    ["70", "60", "50", "80", "works", "recordings"].forEach(function (k) {
      var n = c ? (RULES[k].people ? c[RULES[k].people] : (k === "works" ? c.works : c.recordings)) : 0;
      var b = el("button", null, RULES[k].label + " ");
      b.appendChild(el("small", null, "(" + n + ")"));
      b.type = "button";
      b.setAttribute("aria-pressed", k === state.rule);
      b.onclick = function () { state.rule = k; state.cat = "all"; state.country = "all"; state.shown = PAGE; refresh(); };
      rb.appendChild(b);
    });

    var r = RULES[state.rule], rt = $("ruletext");
    rt.textContent = "";
    var year = state.year;
    var head;
    if (r.people) {
      head = "Creators who died in " + (year - r.people - 1) + ". Their works are free on 1 January " + year + " in countries with a term of " + r.people + " years after death.";
    } else if (r.works) {
      head = "Works first published in " + (year - 96) + ", free in the United States on 1 January " + year + ".";
    } else {
      head = "Sound recordings first published in " + (year - 101) + ", free in the United States on 1 January " + year + ".";
    }
    rt.appendChild(el("p", null, head));
    rt.appendChild(el("p", null, "Where: " + r.where));
    rt.appendChild(el("p", null, r.extra));
    if (r.people) rt.appendChild(el("p", null, "Country is the creator's citizenship, not where the rule applies. In the United States, the publication rule decides, so see the United States tabs."));

    var cb = $("cats");
    cb.textContent = "";
    var cl = catList();
    var all = Object.keys(cl).length ? { all: "All" } : {};
    var both = Object.assign({}, all, cl);
    Object.keys(both).forEach(function (k) {
      var b = el("button", null, both[k]);
      b.type = "button";
      b.setAttribute("aria-pressed", k === state.cat);
      b.onclick = function () { state.cat = k; state.shown = PAGE; render(); buildControls(); };
      cb.appendChild(b);
    });
    cb.hidden = !Object.keys(cl).length;
  }

  function primaryCountry(it) {
    return it.p ? (it.p.countries[0] || "Country not recorded") : null;
  }

  function buildCountries(all) {
    var sel = $("country"), counts = {};
    all.forEach(function (it) { var c = primaryCountry(it); if (c) counts[c] = (counts[c] || 0) + 1; });
    var names = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); });
    sel.textContent = "";
    var o = el("option", null, "All countries"); o.value = "all"; sel.appendChild(o);
    names.forEach(function (n) {
      var op = el("option", null, n + " (" + counts[n] + ")"); op.value = n; sel.appendChild(op);
    });
    sel.value = counts[state.country] ? state.country : "all";
    state.country = sel.value;
    sel.disabled = !names.length;
    $("order").disabled = !names.length;
  }

  function matches(it) {
    var q = state.q.trim().toLowerCase();
    var rec = it.p || it.w;
    if (state.cat !== "all") {
      if (it.p ? it.p.cats.indexOf(state.cat) < 0 : it.cat !== state.cat) return false;
    }
    if (state.country !== "all" && primaryCountry(it) !== state.country) return false;
    if (q) {
      var hay = (rec.name + " " + (rec.desc || "") + " " + (it.p ? it.p.countries.join(" ") : (rec.by || []).join(" "))).toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  }

  function entry(it) {
    var li = el("li");
    var rec = it.p || it.w;
    var name = el("span", "name");
    var wp = safeUrl(rec.wp);
    name.appendChild(wp ? link(wp, rec.name) : document.createTextNode(rec.name));
    li.appendChild(name);
    var meta = [];
    if (it.p) {
      var kinds = it.p.cats.map(function (c) { return (CATS[c] || c).toLowerCase(); });
      meta.push(kinds.join(", "));
      if (it.p.born) meta.push(it.p.born + "–" + it.p.died);
      else meta.push("died " + it.p.died);
      if (it.p.countries.length > 1) meta.push("also: " + it.p.countries.slice(1).join(", "));
    } else {
      meta.push((WORK_CATS[it.cat] || "Sound recording"));
      if (rec.by && rec.by.length) meta.push("by " + rec.by.join(", "));
      meta.push("published " + rec.published);
    }
    li.appendChild(el("span", "meta", meta.join(" · ")));
    if (rec.desc) li.appendChild(el("span", "desc", rec.desc));
    var src = el("span", "src");
    src.appendChild(link("https://www.wikidata.org/wiki/" + rec.id, "Wikidata " + rec.id));
    li.appendChild(src);
    return li;
  }

  function render() {
    var all = items();
    buildCountries(all);
    var list = all.filter(matches);
    var out = $("list");
    out.textContent = "";
    $("count").textContent = list.length + " of " + all.length + " entries";
    writeHash();
    if (!list.length) {
      var msg = RULES[state.rule].recordings && !all.length
        ? "Wikidata has no sound recordings for this year with enough data. The rule above still applies."
        : "Nothing matches. Clear the search or choose another filter.";
      out.appendChild(el("p", null, msg));
      return;
    }
    var grouped = state.order === "group" && list[0].p;
    var visible = list.slice(0, state.shown);
    var ul;
    if (grouped) {
      var groups = {}, order = [];
      visible.forEach(function (it) {
        var c = primaryCountry(it);
        if (!groups[c]) { groups[c] = []; order.push(c); }
        groups[c].push(it);
      });
      var totals = {};
      list.forEach(function (it) { var c = primaryCountry(it); totals[c] = (totals[c] || 0) + 1; });
      order.sort(function (a, b) { return totals[b] - totals[a] || a.localeCompare(b); });
      order.forEach(function (c) {
        var h = el("h3", null, c);
        h.appendChild(el("span", null, totals[c] + (totals[c] === 1 ? " entry" : " entries")));
        out.appendChild(h);
        ul = el("ul", "entries");
        groups[c].forEach(function (it) { ul.appendChild(entry(it)); });
        out.appendChild(ul);
      });
    } else {
      ul = el("ul", "entries");
      visible.forEach(function (it) { ul.appendChild(entry(it)); });
      out.appendChild(ul);
    }
    if (list.length > visible.length) {
      var b = el("button", "more", "Show " + Math.min(PAGE, list.length - visible.length) + " more (" + (list.length - visible.length) + " left)");
      b.type = "button";
      b.onclick = function () { state.shown += PAGE; render(); };
      out.appendChild(b);
    }
  }

  function refresh() {
    load(state.year).then(function () { buildControls(); render(); }).catch(function (e) {
      $("list").textContent = "The data did not load (" + e.message + "). If you opened this file from disk, serve the folder with a local web server instead.";
    });
  }

  $("q").addEventListener("input", function (e) { state.q = e.target.value; state.shown = PAGE; render(); });
  $("country").addEventListener("change", function (e) { state.country = e.target.value; state.shown = PAGE; render(); });
  $("order").addEventListener("change", function (e) { state.order = e.target.value; render(); });
  window.addEventListener("hashchange", function () { readHash(); refresh(); });

  fetch("data/index.json").then(function (r) { return r.json(); }).then(function (d) {
    index = d;
    state.year = d["default"];
    readHash();
    refresh();
  }).catch(function (e) {
    $("list").textContent = "The data did not load (" + e.message + "). If you opened this file from disk, serve the folder with a local web server instead.";
  });
})();
