/* Web-only field picker for PBN GameTime Field Manager.
   Enhances the existing server-authorized verification form without changing
   the iOS Controller bundle or the underlying ownership permissions. */
(() => {
  "use strict";

  const root = document.getElementById("app");
  if (!root) return;

  const stateNames = {
    AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",
    CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",
    IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",
    ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",
    MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",
    NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",
    OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",
    SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",
    VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",
    WY:"Wyoming",DC:"District of Columbia"
  };
  const clean = value => String(value || "").normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);
  const fieldLocation = field => [field.city, field.state].filter(Boolean).join(", ");
  const initial = () => ({
    name: "", city: "", state: "", address: "",
    lookup: null, selectedId: "", busy: false, error: "", autoBusinessName: "",
  });

  let search = initial(), fields = null, fieldsPromise = null, currentForm = null;
  let requestNumber = 0;

  async function directory() {
    if (fields) return fields;
    if (!fieldsPromise) {
      fieldsPromise = fetch("/api/fields/hub", {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" },
      }).then(async response => {
        const result = await response.json();
        if (!response.ok || !Array.isArray(result.data?.fields)) throw Error(result.error || "Could not load the field directory.");
        fields = result.data.fields;
        return fields;
      }).finally(() => { fieldsPromise = null; });
    }
    return fieldsPromise;
  }

  function formSelect() { return currentForm?.querySelector('select[name="fieldId"]'); }

  function clearSelection() {
    search.selectedId = "";
    const select = formSelect();
    if (select) {
      select.value = "";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function matchingFields() {
    if (!fields) return [];
    const name = clean(search.name), city = clean(search.city), state = search.state;
    if (search.address.trim() && !search.lookup) return [];
    if (!name && !city && !state && !search.lookup) return [];

    const nearby = search.lookup
      ? new Map((search.lookup.nearby || []).map(item => [item.id, item.distanceMiles]))
      : null;

    return fields
      .filter(field => {
        if (nearby && !nearby.has(field.id)) return false;
        if (name && !clean(field.name).includes(name)) return false;
        if (city && !clean(field.city).includes(city)) return false;
        if (state && String(field.state || "").toUpperCase() !== state) return false;
        return true;
      })
      .sort((left, right) => {
        if (name) {
          const leftStarts = clean(left.name).startsWith(name) ? 0 : 1;
          const rightStarts = clean(right.name).startsWith(name) ? 0 : 1;
          if (leftStarts !== rightStarts) return leftStarts - rightStarts;
        }
        if (nearby) {
          const difference = (nearby.get(left.id) ?? Infinity) - (nearby.get(right.id) ?? Infinity);
          if (difference) return difference;
        }
        return left.name.localeCompare(right.name) || fieldLocation(left).localeCompare(fieldLocation(right));
      })
      .slice(0, 12);
  }

  function message() {
    if (search.error) return '<span class="fm-field-search-error" role="alert">' + escapeHtml(search.error) + '</span>';
    if (search.busy) return "Locating your address and finding fields within 25 miles…";
    if (search.address.trim() && !search.lookup) return "Choose Find nearby to apply the 25-mile limit before selecting a field.";
    if (search.lookup) {
      if (!search.lookup.radiusApplied) {
        return "We couldn't confirm this address's coordinates. Only exact address matches are shown. Try a full street address and ZIP code.";
      }
      return "Showing only fields within 25 miles of " + escapeHtml(search.lookup.address) + ".";
    }
    return "Start with a field name, city or state. Enter a full street address to search within 25 miles.";
  }

  // Use only the directory's actual location details. Many fields have a
  // locality/ZIP address but no street address; never invent a street.
  function venueDetails(field) {
    const address = String(field.address || "").trim();
    const zipFromAddress = address.match(/\b\d{5}(?:-\d{4})?\b/);
    return {
      address,
      city: String(field.city || "").trim(),
      state: String(field.state || "").trim(),
      zip: String(field.postalCode || zipFromAddress?.[0] || "").trim(),
    };
  }

  function selectedMarkup() {
    const selected = fields?.find(field => field.id === search.selectedId);
    if (!selected) return "";
    const details = venueDetails(selected);
    const location = fieldLocation(selected);
    const readonly = (label, value, cssClass = "") => {
      if (!value) return "";
      return '<label class="fm-field-prefill-item ' + cssClass + '">' + label +
        '<input type="text" readonly value="' + escapeHtml(value) +
        '" aria-label="' + escapeHtml(label + " from PBN field directory") + '"></label>';
    };
    const fieldsMarkup = [
      readonly("Listed address", details.address, "fm-field-prefill-address"),
      readonly("City", details.city),
      readonly("State", details.state),
      readonly("ZIP code", details.zip)
    ].join("");
    return '<div class="fm-field-selected"><div><small>VENUE MATCH FOUND</small><strong>' +
      escapeHtml(selected.name) + '</strong><span>' + escapeHtml(location) +
      '</span></div><button type="button" data-field-clear-selection>Change field</button></div>' +
      (fieldsMarkup ? '<section class="fm-field-prefill" aria-label="Venue details filled from the PBN directory">' +
        '<div class="fm-field-prefill-heading"><strong>Venue details filled in</strong>' +
        '<small>From the PBN directory. Missing details are left blank, not guessed.</small></div>' +
        '<div class="fm-field-prefill-grid">' + fieldsMarkup + '</div></section>' : "");
  }

  function render() {
    if (!currentForm?.isConnected) return;
    const info = currentForm.querySelector("#fmFieldSearchInfo");
    const list = currentForm.querySelector("#fmFieldMatches");
    const chosen = currentForm.querySelector("#fmFieldSelected");
    const lookupButton = currentForm.querySelector("[data-field-lookup]");
    if (info) info.innerHTML = message();
    if (lookupButton) {
      lookupButton.disabled = search.busy || search.address.trim().length < 8;
      lookupButton.textContent = search.busy ? "Finding…" : "Find nearby";
    }
    if (chosen) chosen.innerHTML = selectedMarkup();
    if (!list) return;
    if (!fields) { list.innerHTML = search.name.trim() ? '<p class="fm-field-search-empty">Loading suggestions…</p>' : ""; return; }
    const matches = matchingFields();
    if (!matches.length) {
      const active = Boolean(search.name.trim() || search.city.trim() || search.state || search.lookup);
      list.innerHTML = !active || search.address.trim() && !search.lookup ? "" :
        '<p class="fm-field-search-empty">No matching fields' + (search.lookup?.radiusApplied ? ' within 25 miles' : '') + '.</p>';
      return;
    }
    const distanceById = new Map((search.lookup?.nearby || []).map(item => [item.id, item.distanceMiles]));
    list.innerHTML = '<div class="fm-field-search-match-count">SUGGESTED FIELDS' +
      (matches.length === 12 ? ' · Refine for more' : '') +
      '</div><div class="fm-field-search-suggestions" role="group" aria-label="Matching paintball fields">' +
      matches.map(field => {
        const location = fieldLocation(field);
        const distance = distanceById.get(field.id);
        const caption = location || field.address || "Location unavailable";
        const distanceLabel = typeof distance === "number" ? '<small class="fm-field-search-distance">' + distance.toFixed(1) + ' mi</small>' : "";
        return '<button type="button" class="fm-field-search-result" data-field-choice="' + escapeHtml(field.id) +
          '" aria-pressed="' + String(search.selectedId === field.id) + '"><span class="fm-field-search-result-main"><strong>' +
          escapeHtml(field.name) + '</strong><small>' + escapeHtml(caption) +
          '</small></span>' + distanceLabel + '<span class="fm-field-search-arrow" aria-hidden="true">›</span></button>';
      }).join("") + '</div>';
  }

  function restoreInputs() {
    if (!currentForm) return;
    const values = { name:search.name, city:search.city, state:search.state, address:search.address };
    for (const [name, value] of Object.entries(values)) {
      const input = currentForm.querySelector('[data-field-filter="' + name + '"]');
      if (input) input.value = value;
    }
    const select = formSelect();
    if (select && search.selectedId && [...select.options].some(option => option.value === search.selectedId)) {
      select.value = search.selectedId;
      select.dispatchEvent(new Event("change", { bubbles:true }));
    }
  }

  async function mount() {
    const form = root.querySelector("#fmClaimForm");
    if (!form) {
      if (currentForm && !currentForm.isConnected) { search = initial(); currentForm = null; requestNumber++; }
      return;
    }
    if (form === currentForm || form.dataset.fieldSearchFailed === "true") return;
    currentForm = form;
    const select = formSelect();
    if (!select) return;
    search.selectedId = select.value || search.selectedId;
    const previousLabel = select.closest("label");
    if (previousLabel) previousLabel.classList.add("fm-field-original-hidden");
    select.required = false;

    const picker = document.createElement("div");
    picker.className = "fm-field-search";
    const states = fields || [];
    const stateOptions = [...new Set(states.map(field => String(field.state || "").toUpperCase()).filter(Boolean))]
      .sort().map(code => '<option value="' + escapeHtml(code) + '">' +
        escapeHtml((stateNames[code] || code) + " (" + code + ")") + '</option>').join("");

    picker.innerHTML = '<div class="fm-field-search-header"><span class="fm-kicker">FIND YOUR FIELD</span>' +
      '<p>Search by name and location to make sure you select the right venue.</p></div>' +
      '<div id="fmFieldMatches" class="fm-field-inline-matches" aria-live="polite"></div>' +
      '<div class="fm-field-search-grid">' +
        '<label class="fm-field-search-name">Field name<input type="search" data-field-filter="name" ' +
          'autocomplete="off" maxlength="160" placeholder="e.g. The Ranch"></label>' +
        '<label>City<input type="search" data-field-filter="city" autocomplete="off" maxlength="100" placeholder="e.g. Valles Mines"></label>' +
        '<label>State<select data-field-filter="state"><option value="">All states</option>' + stateOptions + '</select></label>' +
      '</div>' +
      '<div class="fm-field-search-address"><label>Search near a street address (optional)' +
        '<input type="search" data-field-filter="address" autocomplete="street-address" maxlength="350" ' +
          'placeholder="Street address, city, state, ZIP"></label>' +
        '<button type="button" class="secondary" data-field-lookup>Find nearby</button></div>' +
      '<p class="fm-field-search-status" id="fmFieldSearchInfo" role="status" aria-live="polite"></p>' +
      '<div id="fmFieldSelected"></div>' +
      '<p class="fm-field-search-footnote">Suggestions come from the PBN field directory. ' +
        'Selecting a field does not verify ownership; PBN reviews your request.</p>';
    form.querySelector("fieldset")?.prepend(picker);
    const panel = form.closest(".fm-panel");
    panel?.classList.add("fm-field-claim-panel");
    requestAnimationFrame(() => {
      if (form.isConnected && form === currentForm) panel?.scrollIntoView({ block: "start", behavior: "auto" });
    });
    restoreInputs();
    render();

    try {
      await directory();
      if (!form.isConnected || form !== currentForm) return;
      const stateSelect = form.querySelector('[data-field-filter="state"]');
      if (stateSelect) {
        stateSelect.innerHTML = '<option value="">All states</option>' +
          [...new Set(fields.map(field => String(field.state || "").toUpperCase()).filter(Boolean))]
            .sort().map(code => '<option value="' + escapeHtml(code) + '">' +
              escapeHtml((stateNames[code] || code) + " (" + code + ")") + '</option>').join("");
        stateSelect.value = search.state;
      }
      render();
    } catch (error) {
      search.error = error.message || "Field search is unavailable.";
      // Preserve the original dropdown if this enhancement cannot load.
      if (form === currentForm) {
        picker.remove();
        if (previousLabel) previousLabel.classList.remove("fm-field-original-hidden");
        select.required = true;
        form.dataset.fieldSearchFailed = "true";
        currentForm = null;
      }
    }
  }

  async function lookupAddress() {
    if (!currentForm || search.busy) return;
    const address = search.address.trim();
    if (address.length < 8) { search.error = "Enter a full street address, city and state."; render(); return; }
    const serial = ++requestNumber;
    search.busy = true;
    search.error = "";
    search.lookup = null;
    clearSelection();
    render();
    try {
      const response = await fetch("/api/fields/hub", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: "LOOKUP_ADDRESS", address }),
      });
      const payload = await response.json();
      if (!response.ok) throw Error(payload.error || "Address lookup failed.");
      if (serial !== requestNumber || search.address.trim() !== address || !currentForm?.isConnected) return;
      const result = payload.data;
      if (!result || !Array.isArray(result.nearby) || result.radiusMiles !== 25) {
        throw Error("The address search did not return nearby field data. Try again.");
      }
      search.lookup = result;
    } catch (error) {
      if (serial === requestNumber) search.error = error.message || "Could not locate the address.";
    } finally {
      if (serial === requestNumber) { search.busy = false; render(); }
    }
  }

  root.addEventListener("input", event => {
    const input = event.target.closest("[data-field-filter]");
    if (!input || !currentForm?.contains(input)) return;
    const key = input.dataset.fieldFilter;
    if (!["name","city","address"].includes(key)) return;
    search[key] = input.value;
    if (key === "address") { search.lookup = null; search.busy = false; requestNumber++; }
    search.error = "";
    clearSelection();
    render(); // update suggestions without replacing the focused input
  });
  root.addEventListener("change", event => {
    const input = event.target.closest('[data-field-filter="state"]');
    if (!input || !currentForm?.contains(input)) return;
    search.state = input.value;
    clearSelection();
    render();
  });

  root.addEventListener("click", event => {
    const lookup = event.target.closest("[data-field-lookup]");
    const choice = event.target.closest("[data-field-choice]");
    const clear = event.target.closest("[data-field-clear-selection]");
    if (!currentForm || !(lookup || choice || clear) || !currentForm.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    if (lookup) { void lookupAddress(); return; }
    if (clear) { clearSelection(); render(); return; }
    const field = matchingFields().find(item => item.id === choice.dataset.fieldChoice);
    if (!field) return;
    // Selecting an existing field fills its name and location from the
    // directory. The optional "search near" address is kept separate so
    // auto-fill cannot accidentally turn on a 25-mile radius filter.
    search.selectedId = field.id;
    search.name = field.name;
    search.city = String(field.city || "");
    search.state = String(field.state || "").toUpperCase();
    const nameSearch = currentForm.querySelector('[data-field-filter="name"]');
    const citySearch = currentForm.querySelector('[data-field-filter="city"]');
    const stateSearch = currentForm.querySelector('[data-field-filter="state"]');
    if (nameSearch) nameSearch.value = search.name;
    if (citySearch) citySearch.value = search.city;
    if (stateSearch && [...stateSearch.options].some(option => option.value === search.state)) {
      stateSearch.value = search.state;
    }
    const select = formSelect();
    if (select) {
      select.value = field.id;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    // Contact email, phone, relationship and manually entered business names
    // belong to the user and must never be overwritten by directory guesses.
    const businessName = currentForm.querySelector('[name="businessName"]');
    if (businessName && (!businessName.value.trim() ||
      businessName.value.trim() === search.autoBusinessName)) {
      businessName.value = field.name;
      search.autoBusinessName = field.name;
      businessName.dispatchEvent(new Event("input", { bubbles: true }));
    }
    render();
  }, true);

  // The hidden original dropdown remains authoritative when the user submits
  // the existing verification form. Do not allow an unselected field through.
  document.addEventListener("submit", event => {
    if (event.target.id !== "fmClaimForm" || event.target !== currentForm) return;
    const selected = formSelect()?.value;
    if (selected && search.address.trim() && (!search.lookup || !matchingFields().some(field => field.id === selected))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      search.error = "Choose a suggested field within the 25-mile search area.";
      render();
    } else if (!selected) {
      event.preventDefault();
      event.stopImmediatePropagation();
      search.error = "Select your field from the suggestions before requesting verification. If it isn't listed, use Add your field by address.";
      render();
      currentForm.querySelector('[data-field-filter="name"]')?.focus();
    }
  }, true);

  const observer = new MutationObserver(() => { void mount(); });
  observer.observe(root, { childList: true, subtree: true });
  void mount();
})();
