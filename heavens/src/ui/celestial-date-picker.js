/**
 * Map of the Heavens — Branded Engraved Date & Time Vernier Sliders
 * ==================================================================
 * Replaces native OS calendar/clock popovers (`<input type="date">` / `<input type="time">`)
 * with Pathfindr's bespoke copperplate / gilded vernier sliders PLUS individual direct
 * selectors & numeric inputs on every axis (Month, Day, Year; Hour, Minute, AM/PM).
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

export function daysInMonth(year, month1To12) {
  const y = Number(year) || 2000;
  const m = Math.max(1, Math.min(12, Math.trunc(Number(month1To12) || 1)));
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function parseIsoDate(dateStr, fallback = { year: 1995, month: 6, day: 15 }) {
  const m = String(dateStr || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return { ...fallback };
  const year = Math.max(1800, Math.min(2100, Number(m[1])));
  const month = Math.max(1, Math.min(12, Number(m[2])));
  const maxDay = daysInMonth(year, month);
  const day = Math.max(1, Math.min(maxDay, Number(m[3])));
  return { year, month, day };
}

export function formatIsoDate({ year, month, day }) {
  const y = Math.max(1800, Math.min(2100, Math.trunc(Number(year) || 2000)));
  const m = Math.max(1, Math.min(12, Math.trunc(Number(month) || 1)));
  const maxD = daysInMonth(y, m);
  const d = Math.max(1, Math.min(maxD, Math.trunc(Number(day) || 1)));
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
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

/**
 * Mount the branded Month / Day / Year Vernier Slider + Individual Option picker
 * directly replacing a native `<input type="date">`.
 */
export function attachCelestialDatePicker(inputEl, options = {}) {
  if (!inputEl || typeof document === "undefined") return null;
  if (inputEl._cdpController) return inputEl._cdpController;

  const minYear = Number(options.minYear ?? 1920);
  const maxYear = Number(options.maxYear ?? 2032);
  const compact = Boolean(options.compact);
  const requireExplicitTouch = Boolean(options.requireExplicitTouch || options.startBlank);
  const fallback = options.defaultDate
    ? parseIsoDate(options.defaultDate)
    : { year: 1995, month: 6, day: 15 };

  let isUnset = requireExplicitTouch && !String(inputEl.value || "").trim();
  let state = parseIsoDate(inputEl.value, fallback);

  // Convert native date input to hidden text carrier (eliminates OS calendar popup!)
  inputEl.type = "hidden";
  if (!String(inputEl.value || "").trim() && !requireExplicitTouch) {
    setInputValueSilently(inputEl, formatIsoDate(state), { dispatch: false });
  }

  const root = document.createElement("div");
  root.className = `cdp-picker cdp-picker--date${compact ? " cdp-picker--compact" : ""}`;
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", options.ariaLabel || "Date selector with sliders and individual fields");

  const monthOpts = MONTHS_FULL.map((name, i) => `<option value="${i + 1}">${name}</option>`).join("");

  root.innerHTML = `
    <div class="cdp-header">
      <span class="cdp-readout" aria-live="polite"></span>
      <span class="cdp-mode-hint">Slide or choose</span>
    </div>
    <div class="cdp-rows">
      <div class="cdp-row">
        <span class="cdp-axis-label">Month</span>
        <div class="cdp-slider-wrap">
          <input class="cdp-slider" data-cdp-slider="month" type="range" min="1" max="12" step="1" aria-label="Month slider" />
        </div>
        <div class="cdp-direct">
          <button class="cdp-step-btn" type="button" data-cdp-step="month:-1" aria-label="Previous month">&lsaquo;</button>
          <select class="cdp-select cdp-select--month" data-cdp-direct="month" aria-label="Choose month">${monthOpts}</select>
          <button class="cdp-step-btn" type="button" data-cdp-step="month:1" aria-label="Next month">&rsaquo;</button>
        </div>
      </div>

      <div class="cdp-row">
        <span class="cdp-axis-label">Day</span>
        <div class="cdp-slider-wrap">
          <input class="cdp-slider" data-cdp-slider="day" type="range" min="1" max="31" step="1" aria-label="Day slider" />
        </div>
        <div class="cdp-direct">
          <button class="cdp-step-btn" type="button" data-cdp-step="day:-1" aria-label="Previous day">&lsaquo;</button>
          <input class="cdp-num cdp-num--day" data-cdp-direct="day" type="number" min="1" max="31" inputmode="numeric" aria-label="Day number" />
          <button class="cdp-step-btn" type="button" data-cdp-step="day:1" aria-label="Next day">&rsaquo;</button>
        </div>
      </div>

      <div class="cdp-row">
        <span class="cdp-axis-label">Year</span>
        <div class="cdp-slider-wrap">
          <input class="cdp-slider" data-cdp-slider="year" type="range" min="${minYear}" max="${maxYear}" step="1" aria-label="Year slider" />
        </div>
        <div class="cdp-direct">
          <button class="cdp-step-btn" type="button" data-cdp-step="year:-1" aria-label="Previous year">&lsaquo;</button>
          <input class="cdp-num cdp-num--year" data-cdp-direct="year" type="number" min="1800" max="2100" inputmode="numeric" aria-label="Year number" />
          <button class="cdp-step-btn" type="button" data-cdp-step="year:1" aria-label="Next year">&rsaquo;</button>
        </div>
      </div>
    </div>
  `;

  inputEl.insertAdjacentElement("afterend", root);

  const readoutEl = root.querySelector(".cdp-readout");
  const monthSlider = root.querySelector('[data-cdp-slider="month"]');
  const daySlider = root.querySelector('[data-cdp-slider="day"]');
  const yearSlider = root.querySelector('[data-cdp-slider="year"]');
  const monthDirect = root.querySelector('[data-cdp-direct="month"]');
  const dayDirect = root.querySelector('[data-cdp-direct="day"]');
  const yearDirect = root.querySelector('[data-cdp-direct="year"]');

  function updateSliderFill(slider) {
    if (!slider) return;
    const min = Number(slider.min) || 0;
    const max = Number(slider.max) || 100;
    const val = Number(slider.value) || min;
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    slider.style.setProperty("--cdp-pct", `${Math.max(0, Math.min(100, pct)).toFixed(2)}%`);
  }

  function renderUi({ skipDirectField = null } = {}) {
    const maxD = daysInMonth(state.year, state.month);
    if (state.day > maxD) state.day = maxD;
    daySlider.max = String(maxD);
    dayDirect.max = String(maxD);

    // Expand year slider gracefully if an older/newer year is typed directly
    if (state.year < Number(yearSlider.min)) yearSlider.min = String(Math.max(1800, state.year));
    if (state.year > Number(yearSlider.max)) yearSlider.max = String(Math.min(2100, state.year));

    monthSlider.value = String(state.month);
    daySlider.value = String(state.day);
    yearSlider.value = String(state.year);

    if (skipDirectField !== "month") monthDirect.value = String(state.month);
    if (skipDirectField !== "day") dayDirect.value = String(state.day);
    if (skipDirectField !== "year") yearDirect.value = String(state.year);

    updateSliderFill(monthSlider);
    updateSliderFill(daySlider);
    updateSliderFill(yearSlider);

    readoutEl.textContent = isUnset
      ? "Slide or select date"
      : `${MONTHS_SHORT[state.month - 1].toUpperCase()} ${state.day}, ${state.year}`;
    readoutEl.classList.toggle("is-placeholder", isUnset);
  }

  function commit({ dispatch = true, skipDirectField = null } = {}) {
    isUnset = false;
    const maxD = daysInMonth(state.year, state.month);
    state.day = Math.max(1, Math.min(maxD, state.day));
    renderUi({ skipDirectField });
    setInputValueSilently(inputEl, formatIsoDate(state), { dispatch });
  }

  monthSlider.addEventListener("input", () => {
    state.month = Number(monthSlider.value);
    commit();
  });
  daySlider.addEventListener("input", () => {
    state.day = Number(daySlider.value);
    commit();
  });
  yearSlider.addEventListener("input", () => {
    state.year = Number(yearSlider.value);
    commit();
  });

  monthDirect.addEventListener("change", () => {
    state.month = Number(monthDirect.value);
    commit();
  });
  dayDirect.addEventListener("input", () => {
    const raw = String(dayDirect.value || "").trim();
    if (!/^\d{1,2}$/.test(raw)) return;
    const v = Number(raw);
    const maxD = daysInMonth(state.year, state.month);
    if (Number.isFinite(v) && v >= 1 && v <= maxD) {
      state.day = Math.trunc(v);
      commit({ skipDirectField: "day" });
    }
  });
  dayDirect.addEventListener("change", () => {
    const v = Number(dayDirect.value);
    if (Number.isFinite(v) && v >= 1) {
      state.day = Math.trunc(v);
      commit();
    } else {
      renderUi();
    }
  });
  yearDirect.addEventListener("input", () => {
    const raw = String(yearDirect.value || "").trim();
    if (!/^\d{4}$/.test(raw)) return;
    const v = Number(raw);
    if (Number.isFinite(v) && v >= 1800 && v <= 2100) {
      state.year = Math.trunc(v);
      commit({ skipDirectField: "year" });
    }
  });
  yearDirect.addEventListener("change", () => {
    const v = Number(yearDirect.value);
    if (Number.isFinite(v) && v >= 1800 && v <= 2100) {
      state.year = Math.trunc(v);
      commit();
    } else {
      renderUi();
    }
  });

  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cdp-step]");
    if (!btn) return;
    const [axis, deltaStr] = btn.dataset.cdpStep.split(":");
    const delta = Number(deltaStr) || 0;
    if (axis === "month") {
      state.month = ((state.month - 1 + delta + 12) % 12) + 1;
    } else if (axis === "day") {
      const maxD = daysInMonth(state.year, state.month);
      state.day = ((state.day - 1 + delta + maxD) % maxD) + 1;
    } else if (axis === "year") {
      state.year = Math.max(1800, Math.min(2100, state.year + delta));
    }
    commit();
  });

  hookInputValueSetter(inputEl, (raw) => {
    if (!String(raw || "").trim()) {
      state = { ...fallback };
      if (requireExplicitTouch) {
        isUnset = true;
        renderUi();
      } else {
        isUnset = false;
        renderUi();
        setInputValueSilently(inputEl, formatIsoDate(state), { dispatch: false });
      }
      return;
    }
    isUnset = false;
    state = parseIsoDate(raw, state);
    renderUi();
  });

  renderUi();

  const controller = {
    root,
    getEffectiveIsoDate() {
      return formatIsoDate(state);
    },
    getIsoDate() {
      return formatIsoDate(state);
    },
    commitCurrent({ dispatch = false } = {}) {
      commit({ dispatch });
      return formatIsoDate(state);
    },
    syncFromInput() {
      const raw = String(inputEl.value || "").trim();
      state = parseIsoDate(raw, state);
      if (!raw && !requireExplicitTouch) {
        isUnset = false;
        setInputValueSilently(inputEl, formatIsoDate(state), { dispatch: false });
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
 * Mount the branded Hour / Minute / AM-PM Vernier Slider + Individual Option picker
 * directly replacing a native `<input type="time">`.
 */
export function attachCelestialTimePicker(inputEl, options = {}) {
  if (!inputEl || typeof document === "undefined") return null;
  if (inputEl._cdpController) return inputEl._cdpController;

  const compact = Boolean(options.compact);
  const fallback = options.defaultTime
    ? parseTime24(options.defaultTime)
    : { hour24: 12, minute: 0 };

  let state = parseTime24(inputEl.value, fallback);

  inputEl.type = "hidden";
  if (!inputEl.value) {
    setInputValueSilently(inputEl, formatTime24(state), { dispatch: false });
  }

  const root = document.createElement("div");
  root.className = `cdp-picker cdp-picker--time${compact ? " cdp-picker--compact" : ""}`;
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", options.ariaLabel || "Time selector with sliders and individual fields");

  root.innerHTML = `
    <div class="cdp-header">
      <span class="cdp-readout" aria-live="polite"></span>
      <div class="cdp-ampm-toggle" role="group" aria-label="AM or PM">
        <button class="cdp-ampm-btn" type="button" data-cdp-ampm="AM" aria-pressed="false">AM</button>
        <button class="cdp-ampm-btn" type="button" data-cdp-ampm="PM" aria-pressed="false">PM</button>
      </div>
    </div>
    <div class="cdp-rows">
      <div class="cdp-row">
        <span class="cdp-axis-label">Hour</span>
        <div class="cdp-slider-wrap">
          <input class="cdp-slider" data-cdp-slider="hour" type="range" min="1" max="12" step="1" aria-label="Hour slider" />
        </div>
        <div class="cdp-direct">
          <button class="cdp-step-btn" type="button" data-cdp-step="hour:-1" aria-label="Previous hour">&lsaquo;</button>
          <input class="cdp-num cdp-num--time" data-cdp-direct="hour" type="number" min="1" max="12" inputmode="numeric" aria-label="Hour" />
          <button class="cdp-step-btn" type="button" data-cdp-step="hour:1" aria-label="Next hour">&rsaquo;</button>
        </div>
      </div>

      <div class="cdp-row">
        <span class="cdp-axis-label">Min</span>
        <div class="cdp-slider-wrap">
          <input class="cdp-slider" data-cdp-slider="minute" type="range" min="0" max="59" step="1" aria-label="Minute slider" />
        </div>
        <div class="cdp-direct">
          <button class="cdp-step-btn" type="button" data-cdp-step="minute:-5" aria-label="Minus 5 minutes">&lsaquo;</button>
          <input class="cdp-num cdp-num--time" data-cdp-direct="minute" type="number" min="0" max="59" inputmode="numeric" aria-label="Minute" />
          <button class="cdp-step-btn" type="button" data-cdp-step="minute:5" aria-label="Plus 5 minutes">&rsaquo;</button>
        </div>
      </div>
    </div>
  `;

  inputEl.insertAdjacentElement("afterend", root);

  const readoutEl = root.querySelector(".cdp-readout");
  const hourSlider = root.querySelector('[data-cdp-slider="hour"]');
  const minSlider = root.querySelector('[data-cdp-slider="minute"]');
  const hourDirect = root.querySelector('[data-cdp-direct="hour"]');
  const minDirect = root.querySelector('[data-cdp-direct="minute"]');
  const amBtn = root.querySelector('[data-cdp-ampm="AM"]');
  const pmBtn = root.querySelector('[data-cdp-ampm="PM"]');

  function updateSliderFill(slider) {
    if (!slider) return;
    const min = Number(slider.min) || 0;
    const max = Number(slider.max) || 100;
    const val = Number(slider.value) || min;
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    slider.style.setProperty("--cdp-pct", `${Math.max(0, Math.min(100, pct)).toFixed(2)}%`);
  }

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
    hourSlider.value = String(h12);
    minSlider.value = String(state.minute);
    if (skipDirectField !== "hour") hourDirect.value = String(h12);
    if (skipDirectField !== "minute") minDirect.value = String(state.minute).padStart(2, "0");

    amBtn.classList.toggle("is-active", !isPm);
    amBtn.setAttribute("aria-pressed", String(!isPm));
    pmBtn.classList.toggle("is-active", isPm);
    pmBtn.setAttribute("aria-pressed", String(isPm));

    updateSliderFill(hourSlider);
    updateSliderFill(minSlider);

    readoutEl.textContent = `${h12}:${String(state.minute).padStart(2, "0")} ${isPm ? "PM" : "AM"}`;
  }

  function commit({ dispatch = true, skipDirectField = null } = {}) {
    renderUi({ skipDirectField });
    setInputValueSilently(inputEl, formatTime24(state), { dispatch });
  }

  hourSlider.addEventListener("input", () => {
    const { isPm } = to12h(state.hour24);
    state.hour24 = from12h(Number(hourSlider.value), isPm);
    commit();
  });
  minSlider.addEventListener("input", () => {
    state.minute = Number(minSlider.value);
    commit();
  });
  hourDirect.addEventListener("input", () => {
    const raw = String(hourDirect.value || "").trim();
    if (!/^\d{1,2}$/.test(raw)) return;
    const v = Number(raw);
    if (Number.isFinite(v) && v >= 1 && v <= 12) {
      const { isPm } = to12h(state.hour24);
      state.hour24 = from12h(v, isPm);
      commit({ skipDirectField: "hour" });
    }
  });
  hourDirect.addEventListener("change", () => {
    const v = Number(hourDirect.value);
    if (Number.isFinite(v) && v >= 1 && v <= 12) {
      const { isPm } = to12h(state.hour24);
      state.hour24 = from12h(v, isPm);
      commit();
    } else {
      renderUi();
    }
  });
  minDirect.addEventListener("input", () => {
    const raw = String(minDirect.value || "").trim();
    if (!/^\d{1,2}$/.test(raw)) return;
    const v = Number(raw);
    if (Number.isFinite(v) && v >= 0 && v <= 59) {
      state.minute = Math.trunc(v);
      commit({ skipDirectField: "minute" });
    }
  });
  minDirect.addEventListener("change", () => {
    const v = Number(minDirect.value);
    if (Number.isFinite(v) && v >= 0 && v <= 59) {
      state.minute = Math.trunc(v);
      commit();
    } else {
      renderUi();
    }
  });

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

  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cdp-step]");
    if (!btn) return;
    const [axis, deltaStr] = btn.dataset.cdpStep.split(":");
    const delta = Number(deltaStr) || 0;
    if (axis === "hour") {
      state.hour24 = (state.hour24 + delta + 24) % 24;
    } else if (axis === "minute") {
      state.minute = (state.minute + delta + 60) % 60;
    }
    commit();
  });

  hookInputValueSetter(inputEl, (raw) => {
    if (!raw) return;
    state = parseTime24(raw, state);
    renderUi();
  });

  // Also observe disabled state toggling (e.g. "I don't know my birth time")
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
