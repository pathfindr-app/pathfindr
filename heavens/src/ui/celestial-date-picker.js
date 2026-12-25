/**
 * Map of the Heavens — Compact Engraved Date & Time Selectors
 * ============================================================
 * Replaces native OS calendar/clock popovers (`<input type="date">` / `<input type="time">`)
 * AND bulky multi-slider stacks with compact, single-row engraved hairline selectors
 * (`Month · Day · Year` and `Hour : Min · AM / PM`) matching the boxless copperplate plate.
 *
 * Keeps the underlying `<input>` synced bidirectionally (including programmatic `.value = ...`)
 * so every form handler, validator, and deep-link controller works with zero friction.
 */

const MONTHS_SHORT = Object.freeze([
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]);

const MONTHS_FULL = Object.freeze([
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]);

function parseFiniteIntOrDefault(val, fallback) {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") {
    return fallback;
  }
  const n = Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function resolveYearBounds(options = {}) {
  const rawMin = parseFiniteIntOrDefault(options?.minYear, 1800);
  const rawMax = parseFiniteIntOrDefault(options?.maxYear, 2100);
  return rawMin <= rawMax
    ? { minYear: rawMin, maxYear: rawMax }
    : { minYear: rawMax, maxYear: rawMin };
}

export function daysInMonth(year, month1To12) {
  const y = parseFiniteIntOrDefault(year, 2000);
  const m = Math.max(1, Math.min(12, parseFiniteIntOrDefault(month1To12, 1)));
  const d = new Date(0);
  d.setUTCFullYear(y, m, 0);
  return d.getUTCDate();
}

export function parseIsoDate(
  dateStr,
  fallback = { year: 1995, month: 6, day: 15 },
  bounds = {}
) {
  const { minYear, maxYear } = resolveYearBounds(bounds);
  const m = String(dateStr || "").trim().match(/^(-?\d{1,6})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return { ...fallback };
  const year = Math.max(minYear, Math.min(maxYear, parseInt(m[1], 10)));
  const month = Math.max(1, Math.min(12, parseInt(m[2], 10)));
  const maxDay = daysInMonth(year, month);
  const day = Math.max(1, Math.min(maxDay, parseInt(m[3], 10)));
  return { year, month, day };
}

export function formatIsoDate({ year, month, day }, bounds = {}) {
  const { minYear, maxYear } = resolveYearBounds(bounds);
  const y = Math.max(minYear, Math.min(maxYear, parseFiniteIntOrDefault(year, 2000)));
  const m = Math.max(1, Math.min(12, parseFiniteIntOrDefault(month, 1)));
  const maxD = daysInMonth(y, m);
  const d = Math.max(1, Math.min(maxD, parseFiniteIntOrDefault(day, 1)));
  const yStr = y < 0
    ? `-${String(Math.abs(y)).padStart(4, "0")}`
    : String(y).padStart(4, "0");
  return `${yStr}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseTime24(timeStr, fallback = { hour24: 12, minute: 0 }) {
  const m = String(timeStr || "").trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return { ...fallback };
  const hour24 = Math.max(0, Math.min(23, Number(m[1])));
  const minute = Math.max(0, Math.min(59, Number(m[2])));
  return { hour24, minute };
}

export function formatTime24({ hour24, minute }) {
  const h = Math.max(0, Math.min(23, Math.trunc(Number(hour24) || 0)));
  const min = Math.max(0, Math.min(59, Math.trunc(Number(minute) || 0)));
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function hookInputValueSetter(inputEl, onExternalValue) {
  if (!inputEl || inputEl._cdpValueHooked) return;
  const proto = Object.getPrototypeOf(inputEl);
  const desc = Object.getOwnPropertyDescriptor(proto, "value")
    || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  if (!desc || !desc.get || !desc.set) return;
  inputEl._cdpValueHooked = true;
  Object.defineProperty(inputEl, "value", {
    configurable: true,
    enumerable: true,
    get() {
      return desc.get.call(this);
    },
    set(nextVal) {
      desc.set.call(this, nextVal);
      if (!this._cdpInternalWrite) {
        onExternalValue(String(nextVal ?? ""));
      }
    },
  });
}

function setInputValueSilently(inputEl, nextVal, { dispatch = true } = {}) {
  if (!inputEl) return;
  const changed = inputEl.value !== nextVal;
  inputEl._cdpInternalWrite = true;
  try {
    inputEl.value = nextVal;
  } finally {
    inputEl._cdpInternalWrite = false;
  }
  if (dispatch && changed) {
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    inputEl.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

let cdpAutoIdCounter = 0;

function resolveCdpBaseId(inputEl, fallbackPrefix = "cdp") {
  const nativeId = String(inputEl?.id || "").trim();
  if (nativeId) return nativeId;
  cdpAutoIdCounter += 1;
  return `${fallbackPrefix}-${cdpAutoIdCounter}`;
}

function retargetLabelsForInput(nativeId, nextForId) {
  if (!nativeId || !nextForId || typeof document === "undefined") return;
  const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function"
    ? CSS.escape(nativeId)
    : nativeId.replace(/["\\]/g, "\\$&");
  document.querySelectorAll(`label[for="${escaped}"]`).forEach((lbl) => {
    lbl.setAttribute("for", nextForId);
  });
}

/**
 * Mount a compact, single-row engraved hairline Date selector (`Month · Day · Year`)
 * replacing a native `<input type="date">`.
 */
export function attachCelestialDatePicker(inputEl, options = {}) {
  if (!inputEl || typeof document === "undefined") return null;
  if (inputEl._cdpController) return inputEl._cdpController;

  const compact = Boolean(options.compact);
  const requireExplicitTouch = Boolean(options.requireExplicitTouch || options.startBlank);
  const yearBounds = resolveYearBounds(options);
  const { minYear, maxYear } = yearBounds;
  const yearMaxLen = Math.max(4, String(minYear).length, String(maxYear).length);
  const allowNegativeYear = minYear < 0;
  const fallback = options.defaultDate
    ? parseIsoDate(options.defaultDate, { year: 1995, month: 6, day: 15 }, yearBounds)
    : { year: Math.max(minYear, Math.min(maxYear, 1995)), month: 6, day: 15 };

  let isUnset = requireExplicitTouch && !String(inputEl.value || "").trim();
  let state = parseIsoDate(inputEl.value, fallback, yearBounds);

  const nativeId = String(inputEl.id || "").trim();
  const baseId = resolveCdpBaseId(inputEl, "cdp-date");
  const monthId = `${baseId}-cdp-month`;
  const dayId = `${baseId}-cdp-day`;
  const yearId = `${baseId}-cdp-year`;

  // Convert native date input to hidden carrier (eliminates OS calendar popup & invalid hidden autocomplete!)
  inputEl.removeAttribute("autocomplete");
  inputEl.type = "hidden";
  if (!String(inputEl.value || "").trim() && !requireExplicitTouch) {
    setInputValueSilently(inputEl, formatIsoDate(state, yearBounds), { dispatch: false });
  }

  const root = document.createElement("div");
  root.className = `cdp-picker cdp-picker--date cdp-picker--inline${compact ? " cdp-picker--compact" : ""}`;
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", options.ariaLabel || "Date of birth");

  const monthOpts = MONTHS_FULL.map((name, i) => `<option value="${i + 1}">${name}</option>`).join("");

  root.innerHTML = `
    <div class="cdp-inline-row cdp-inline-row--date">
      <div class="cdp-seg cdp-seg--month">
        <select id="${monthId}" name="${baseId}_month" class="cdp-select cdp-select--month" data-cdp-direct="month" aria-label="Birth month">${monthOpts}</select>
      </div>
      <span class="cdp-seg-sep" aria-hidden="true">&middot;</span>
      <div class="cdp-seg cdp-seg--day">
        <input id="${dayId}" name="${baseId}_day" class="cdp-num cdp-num--day" data-cdp-direct="day" type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="DD" aria-label="Birth day" />
      </div>
      <span class="cdp-seg-sep" aria-hidden="true">,</span>
      <div class="cdp-seg cdp-seg--year">
        <input id="${yearId}" name="${baseId}_year" class="cdp-num cdp-num--year" data-cdp-direct="year" type="text" maxlength="${yearMaxLen}" inputmode="${allowNegativeYear ? "text" : "numeric"}" pattern="${allowNegativeYear ? "-?[0-9]*" : "[0-9]*"}" autocomplete="off" placeholder="YYYY" aria-label="Birth year" />
      </div>
    </div>
  `;

  inputEl.insertAdjacentElement("afterend", root);
  retargetLabelsForInput(nativeId, monthId);

  const monthDirect = root.querySelector('[data-cdp-direct="month"]');
  const dayDirect = root.querySelector('[data-cdp-direct="day"]');
  const yearDirect = root.querySelector('[data-cdp-direct="year"]');

  function renderUi({ skipDirectField = null } = {}) {
    const maxD = daysInMonth(state.year, state.month);
    if (state.day > maxD) state.day = maxD;
    dayDirect.max = String(maxD);

    if (skipDirectField !== "month") monthDirect.value = String(state.month);
    if (skipDirectField !== "day") dayDirect.value = String(state.day);
    if (skipDirectField !== "year") yearDirect.value = String(state.year);
    root.dataset.readout = isUnset
      ? ""
      : `${MONTHS_SHORT[state.month - 1].toUpperCase()} ${state.day}, ${state.year}`;
  }

  function commit({ dispatch = true, skipDirectField = null } = {}) {
    isUnset = false;
    const maxD = daysInMonth(state.year, state.month);
    state.day = Math.max(1, Math.min(maxD, state.day));
    renderUi({ skipDirectField });
    setInputValueSilently(inputEl, formatIsoDate(state, yearBounds), { dispatch });
  }

  monthDirect.addEventListener("change", () => {
    state.month = Number(monthDirect.value);
    commit();
  });

  dayDirect.addEventListener("focus", () => dayDirect.select());
  dayDirect.addEventListener("input", () => {
    const digits = String(dayDirect.value || "").replace(/\D+/g, "").slice(0, 2);
    if (dayDirect.value !== digits) dayDirect.value = digits;
    if (!digits) return;
    const v = Number(digits);
    const maxD = daysInMonth(state.year, state.month);
    if (Number.isFinite(v) && v >= 1 && v <= maxD) {
      state.day = Math.trunc(v);
      commit({ skipDirectField: "day" });
    }
  });
  dayDirect.addEventListener("change", () => {
    const digits = String(dayDirect.value || "").replace(/\D+/g, "").slice(0, 2);
    const v = Number(digits);
    if (digits && Number.isFinite(v) && v >= 1) {
      state.day = Math.trunc(v);
      commit();
    } else {
      renderUi();
    }
  });
  dayDirect.addEventListener("blur", () => renderUi());

  const sanitizeYearInput = (rawVal) => {
    const raw = String(rawVal || "");
    if (allowNegativeYear) {
      const leadMinus = raw.startsWith("-") ? "-" : "";
      const digits = raw.replace(/\D+/g, "").slice(0, yearMaxLen - (leadMinus ? 1 : 0));
      return `${leadMinus}${digits}`;
    }
    return raw.replace(/\D+/g, "").slice(0, yearMaxLen);
  };

  yearDirect.addEventListener("focus", () => yearDirect.select());
  yearDirect.addEventListener("input", () => {
    const cleaned = sanitizeYearInput(yearDirect.value);
    if (yearDirect.value !== cleaned) yearDirect.value = cleaned;
    const digitCount = cleaned.replace("-", "").length;
    if (digitCount < 4) return;
    const v = parseInt(cleaned, 10);
    if (Number.isInteger(v) && v >= minYear && v <= maxYear) {
      state.year = v;
      commit({ skipDirectField: "year" });
    }
  });
  yearDirect.addEventListener("change", () => {
    const cleaned = sanitizeYearInput(yearDirect.value);
    const v = parseInt(cleaned, 10);
    const hasDigits = /\d/.test(cleaned);
    if (hasDigits && Number.isInteger(v) && v >= minYear && v <= maxYear) {
      state.year = v;
      commit();
    } else {
      renderUi();
    }
  });
  yearDirect.addEventListener("blur", () => renderUi());

  hookInputValueSetter(inputEl, (raw) => {
    if (!String(raw || "").trim()) {
      state = { ...fallback };
      if (requireExplicitTouch) {
        isUnset = true;
        renderUi();
      } else {
        isUnset = false;
        renderUi();
        setInputValueSilently(inputEl, formatIsoDate(state, yearBounds), { dispatch: false });
      }
      return;
    }
    isUnset = false;
    state = parseIsoDate(raw, state, yearBounds);
    renderUi();
  });

  renderUi();

  const controller = {
    root,
    getEffectiveIsoDate() {
      return formatIsoDate(state, yearBounds);
    },
    getIsoDate() {
      return formatIsoDate(state, yearBounds);
    },
    commitCurrent({ dispatch = false } = {}) {
      commit({ dispatch });
      return formatIsoDate(state, yearBounds);
    },
    syncFromInput() {
      const raw = String(inputEl.value || "").trim();
      state = parseIsoDate(raw, state, yearBounds);
      if (!raw && !requireExplicitTouch) {
        isUnset = false;
        setInputValueSilently(inputEl, formatIsoDate(state, yearBounds), { dispatch: false });
      } else {
        isUnset = requireExplicitTouch && !raw;
      }
      renderUi();
    },
    setDisabled(disabled) {
      const off = Boolean(disabled);
      root.classList.toggle("is-disabled", off);
      for (const el of root.querySelectorAll("input, select, button")) {
        el.disabled = off;
      }
    },
    focus() {
      monthDirect?.focus();
    },
  };
  inputEl._cdpController = controller;
  return controller;
}

/**
 * Mount a compact, single-row engraved hairline Time selector (`Hour : Min · AM / PM`)
 * replacing a native `<input type="time">`.
 */
export function attachCelestialTimePicker(inputEl, options = {}) {
  if (!inputEl || typeof document === "undefined") return null;
  if (inputEl._cdpController) return inputEl._cdpController;

  const compact = Boolean(options.compact);
  const fallback = options.defaultTime
    ? parseTime24(options.defaultTime)
    : { hour24: 12, minute: 0 };

  let state = parseTime24(inputEl.value, fallback);

  const nativeId = String(inputEl.id || "").trim();
  const baseId = resolveCdpBaseId(inputEl, "cdp-time");
  const hourId = `${baseId}-cdp-hour`;
  const minId = `${baseId}-cdp-minute`;

  inputEl.removeAttribute("autocomplete");
  inputEl.type = "hidden";
  if (!inputEl.value) {
    setInputValueSilently(inputEl, formatTime24(state), { dispatch: false });
  }

  const root = document.createElement("div");
  root.className = `cdp-picker cdp-picker--time cdp-picker--inline${compact ? " cdp-picker--compact" : ""}`;
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", options.ariaLabel || "Birth time");

  root.innerHTML = `
    <div class="cdp-inline-row cdp-inline-row--time">
      <div class="cdp-seg cdp-seg--hour">
        <input id="${hourId}" name="${baseId}_hour" class="cdp-num cdp-num--time" data-cdp-direct="hour" type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="12" aria-label="Hour" />
      </div>
      <span class="cdp-seg-sep cdp-seg-sep--colon" aria-hidden="true">:</span>
      <div class="cdp-seg cdp-seg--min">
        <input id="${minId}" name="${baseId}_minute" class="cdp-num cdp-num--time" data-cdp-direct="minute" type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="00" aria-label="Minute" />
      </div>
      <div class="cdp-ampm-toggle" role="group" aria-label="AM or PM">
        <button class="cdp-ampm-btn" type="button" data-cdp-ampm="AM" aria-pressed="false">AM</button>
        <span class="cdp-ampm-sep" aria-hidden="true">&middot;</span>
        <button class="cdp-ampm-btn" type="button" data-cdp-ampm="PM" aria-pressed="false">PM</button>
      </div>
    </div>
  `;

  inputEl.insertAdjacentElement("afterend", root);
  retargetLabelsForInput(nativeId, hourId);

  const hourDirect = root.querySelector('[data-cdp-direct="hour"]');
  const minDirect = root.querySelector('[data-cdp-direct="minute"]');
  const amBtn = root.querySelector('[data-cdp-ampm="AM"]');
  const pmBtn = root.querySelector('[data-cdp-ampm="PM"]');

  function to12h(h24) {
    const isPm = h24 >= 12;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return { h12, isPm };
  }

  function from12h(h12, isPm) {
    const clamped = Math.max(1, Math.min(12, Math.trunc(h12)));
    if (clamped === 12) return isPm ? 12 : 0;
    return isPm ? clamped + 12 : clamped;
  }

  function renderUi({ skipDirectField = null } = {}) {
    const { h12, isPm } = to12h(state.hour24);
    if (skipDirectField !== "hour") hourDirect.value = String(h12);
    if (skipDirectField !== "minute") minDirect.value = String(state.minute).padStart(2, "0");

    amBtn.classList.toggle("is-active", !isPm);
    amBtn.setAttribute("aria-pressed", String(!isPm));
    pmBtn.classList.toggle("is-active", isPm);
    pmBtn.setAttribute("aria-pressed", String(isPm));
    root.dataset.readout = `${h12}:${String(state.minute).padStart(2, "0")} ${isPm ? "PM" : "AM"}`;
  }

  function commit({ dispatch = true, skipDirectField = null } = {}) {
    renderUi({ skipDirectField });
    setInputValueSilently(inputEl, formatTime24(state), { dispatch });
  }

  hourDirect.addEventListener("focus", () => hourDirect.select());
  hourDirect.addEventListener("input", () => {
    const digits = String(hourDirect.value || "").replace(/\D+/g, "").slice(0, 2);
    if (hourDirect.value !== digits) hourDirect.value = digits;
    if (!digits) return;
    const v = Number(digits);
    if (Number.isFinite(v) && v >= 1 && v <= 12) {
      const { isPm } = to12h(state.hour24);
      state.hour24 = from12h(v, isPm);
      commit({ skipDirectField: "hour" });
    }
  });
  hourDirect.addEventListener("change", () => {
    const digits = String(hourDirect.value || "").replace(/\D+/g, "").slice(0, 2);
    const v = Number(digits);
    if (digits && Number.isFinite(v) && v >= 1 && v <= 12) {
      const { isPm } = to12h(state.hour24);
      state.hour24 = from12h(v, isPm);
      commit();
    } else {
      renderUi();
    }
  });
  hourDirect.addEventListener("blur", () => renderUi());

  minDirect.addEventListener("focus", () => minDirect.select());
  minDirect.addEventListener("input", () => {
    const digits = String(minDirect.value || "").replace(/\D+/g, "").slice(0, 2);
    if (minDirect.value !== digits) minDirect.value = digits;
    if (!digits) return;
    const v = Number(digits);
    if (Number.isFinite(v) && v >= 0 && v <= 59) {
      state.minute = Math.trunc(v);
      commit({ skipDirectField: "minute" });
    }
  });
  minDirect.addEventListener("change", () => {
    const digits = String(minDirect.value || "").replace(/\D+/g, "").slice(0, 2);
    const v = Number(digits);
    if (digits && Number.isFinite(v) && v >= 0 && v <= 59) {
      state.minute = Math.trunc(v);
      commit();
    } else {
      renderUi();
    }
  });
  minDirect.addEventListener("blur", () => renderUi());

  amBtn.addEventListener("click", () => {
    const { h12 } = to12h(state.hour24);
    state.hour24 = from12h(h12, false);
    commit();
  });
  pmBtn.addEventListener("click", () => {
    const { h12 } = to12h(state.hour24);
    state.hour24 = from12h(h12, true);
    commit();
  });

  hookInputValueSetter(inputEl, (raw) => {
    if (!raw) return;
    state = parseTime24(raw, state);
    renderUi();
  });

  renderUi();

  const controller = {
    root,
    getTime24() {
      return formatTime24(state);
    },
    getEffectiveTime24() {
      return formatTime24(state);
    },
    commitCurrent({ dispatch = false } = {}) {
      commit({ dispatch });
      return formatTime24(state);
    },
    syncFromInput() {
      const raw = String(inputEl.value || "").trim();
      state = parseTime24(raw, state);
      if (!raw) {
        setInputValueSilently(inputEl, formatTime24(state), { dispatch: false });
      }
      renderUi();
    },
    setDisabled(disabled) {
      const off = Boolean(disabled);
      root.classList.toggle("is-disabled", off);
      for (const el of root.querySelectorAll("input, select, button")) {
        el.disabled = off;
      }
    },
    focus() {
      hourDirect?.focus();
    },
  };
  inputEl._cdpController = controller;
  return controller;
}
