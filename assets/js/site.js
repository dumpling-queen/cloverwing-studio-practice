/* Cloverwing Studio — small progressive enhancements.
   Everything here is optional: the site works without JavaScript. */
(function () {
  "use strict";

  /* ---------------------------------------------- collapsible navigation */
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.getAttribute("data-open") === "true";
      nav.setAttribute("data-open", String(!open));
      toggle.setAttribute("aria-expanded", String(!open));
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        nav.setAttribute("data-open", "false");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.getAttribute("data-open") === "true") {
        nav.setAttribute("data-open", "false");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
  }

  /* ------------------------------------------- product image thumbnails */
  var main = document.getElementById("product-image");
  var thumbs = document.querySelectorAll(".thumb");
  if (main && thumbs.length) {
    thumbs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var full = btn.getAttribute("data-full");
        if (!full) return;
        main.src = full;
        thumbs.forEach(function (b) {
          b.classList.remove("is-current");
          b.removeAttribute("aria-current");
        });
        btn.classList.add("is-current");
        btn.setAttribute("aria-current", "true");
      });
    });
  }


  /* ------------------------------------------------------- contact form */
  var cform = document.getElementById("contact-form");
  if (cform) {
    var cstatus = document.getElementById("form-status");
    var connected = cform.getAttribute("data-connected") === "true";

    cform.addEventListener("submit", function (e) {
      e.preventDefault();

      // Not wired up yet: never pretend a message was sent.
      if (!connected) {
        cstatus.setAttribute("data-state", "error");
        cstatus.textContent = cform.getAttribute("data-error");
        return;
      }

      // Honeypot: a real person never sees or ticks this.
      var hp = cform.querySelector('[name="botcheck"]');
      if (hp && hp.checked) return;

      // Let the browser report missing or malformed fields first.
      if (!cform.reportValidity()) return;

      var button = cform.querySelector('button[type="submit"]');
      button.disabled = true;
      cstatus.setAttribute("data-state", "busy");
      cstatus.textContent = cform.getAttribute("data-sending");

      var payload = {};
      new FormData(cform).forEach(function (v, k) { payload[k] = v; });
      if (!String(payload.subject || "").trim()) {
        payload.subject = cform.getAttribute("data-default-subject") || "Website enquiry";
      }

      fetch(cform.getAttribute("action"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (data) {
          // Success only on an explicit success from the service — never by default.
          if (data && data.success === true) {
            cstatus.setAttribute("data-state", "ok");
            cstatus.textContent = cform.getAttribute("data-success");
            cform.reset();
          } else {
            throw new Error((data && data.message) || "send failed");
          }
        })
        .catch(function () {
          cstatus.setAttribute("data-state", "error");
          cstatus.textContent = cform.getAttribute("data-error");
        })
        .then(function () { button.disabled = false; });
    });
  }

  /* ------------------------------------------------------------- search */
  var form = document.querySelector(".searchbar");
  if (!form) return;

  var input = form.querySelector("#q");
  var status = document.getElementById("search-status");
  var out = document.getElementById("search-results");
  var tplNone = document.getElementById("tpl-none");
  var base = form.getAttribute("data-base") || "";
  var index = null;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  // Split into whole words. Matching on words rather than raw substrings is what
  // stops a search for "art" from hitting the "heart" inside a book's tagline.
  function words(s) {
    return String(s || "").toLowerCase().split(/[^a-z0-9']+/).filter(Boolean);
  }

  // Prepare each entry once, when the index arrives, rather than per keystroke.
  function prepare(data) {
    for (var i = 0; i < data.length; i++) {
      data[i]._t = words(data[i].title);
      data[i]._k = words(data[i].kind);
      data[i]._b = words(data[i].text);
    }
    return data;
  }

  function has(list, term, exact) {
    for (var i = 0; i < list.length; i++) {
      if (exact ? list[i] === term : list[i].indexOf(term) === 0) return true;
    }
    return false;
  }

  // A whole word in the title beats the start of a longer title word, which beats
  // the collection name, which beats the body text. A term matching nowhere as a
  // word scores nothing, and one unmatched term rules the entry out entirely.
  function termScore(term, e) {
    if (has(e._t, term, true))  return 12;
    if (has(e._t, term, false)) return 8;
    if (has(e._k, term, true))  return 5;
    if (has(e._b, term, true))  return 3;
    if (has(e._b, term, false)) return 1;
    return 0;
  }

  function score(entry, terms, q) {
    var total = 0;
    for (var i = 0; i < terms.length; i++) {
      var s = termScore(terms[i], entry);
      if (!s) return 0;
      total += s;
    }
    // Then lift whole-title and phrase matches above scattered word matches.
    var title = entry.title.toLowerCase();
    if (title === q) total += 100;
    else if (title.indexOf(q + " ") === 0) total += 20;
    else if ((" " + title + " ").indexOf(" " + q + " ") > -1) total += 10;
    return total;
  }

  function render(q) {
    var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    out.innerHTML = "";
    if (!terms.length) {
      status.textContent = status.getAttribute("data-empty") || status.textContent;
      return;
    }
    var hits = index
      .map(function (e) { return { e: e, s: score(e, terms, q.toLowerCase().trim()) }; })
      .filter(function (r) { return r.s > 0; })
      .sort(function (a, b) { return b.s - a.s; })
      .map(function (r) { return r.e; });

    if (!hits.length) {
      status.textContent = "No results for “" + q + "”.";
      if (tplNone) out.appendChild(tplNone.content.cloneNode(true));
      return;
    }
    status.textContent = hits.length + (hits.length === 1 ? " result for “" : " results for “") + q + "”.";
    out.innerHTML = hits.map(function (e) {
      return '<a class="result" href="' + esc(base + e.url) + '">' +
             (e.image ? '<span class="result__media"><img src="' + esc(base + e.image) +
                        '" alt="" width="120" height="120" loading="lazy"></span>' : "") +
             '<span class="result__body"><span class="result__kind">' + esc(e.kind) + "</span>" +
             '<span class="result__title">' + esc(e.title) + "</span></span></a>";
    }).join("");
  }

  function run(q) {
    if (index) { render(q); return; }
    fetch(form.getAttribute("data-index"))
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      })
      .then(function (data) { index = prepare(data); render(q); })
      .catch(function () {
        status.textContent = "Search is unavailable just now. Please browse the collections from the menu above.";
      });
  }

  if (status) status.setAttribute("data-empty", status.textContent);

  var initial = new URLSearchParams(location.search).get("q") || "";
  if (initial) { input.value = initial; run(initial); }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = input.value.trim();
    history.replaceState(null, "", q ? "?q=" + encodeURIComponent(q) : location.pathname);
    run(q);
  });

  var timer;
  input.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { run(input.value.trim()); }, 180);
  });
})();
