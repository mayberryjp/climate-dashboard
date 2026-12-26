(() => {
  const BASE_STYLE = `
    :host { display:block; container-type:inline-size; font-family:var(--paper-font-body1_-_font-family, Roboto, sans-serif); --muted:var(--secondary-text-color, #666); --line:var(--divider-color, #ddd); }
    * { box-sizing:border-box; }
    ha-card { display:block; height:100%; overflow:hidden; color:var(--primary-text-color, #212121);
      background:var(--ha-card-background, var(--card-background-color, #fff));
      border:var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #ddd));
      border-radius:var(--ha-card-border-radius, 12px); box-shadow:var(--ha-card-box-shadow, none); }
    .header { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:14px 14px 6px; }
    h2 { font-size:20px; font-weight:400; margin:0; }
    .note { font-size:12px; color:var(--muted); text-align:right; }
  `;

  // Degrees Celsius to hue: blue when cold, through green, to red when hot.
  const STOPS = [[0, 215], [10, 185], [18, 130], [26, 40], [34, 5]];
  const tempColor = (celsius) => {
    if (celsius === null) return "var(--line)";
    const upper = STOPS.findIndex(([t]) => celsius <= t);
    if (upper === 0) return `hsl(${STOPS[0][1]} 65% 55%)`;
    if (upper === -1) return `hsl(${STOPS[STOPS.length - 1][1]} 65% 55%)`;
    const [t0, h0] = STOPS[upper - 1];
    const [t1, h1] = STOPS[upper];
    return `hsl(${Math.round(h0 + (h1 - h0) * (celsius - t0) / (t1 - t0))} 65% 55%)`;
  };

  const toCelsius = (value, unit) => unit === "°C" ? value : unit === "°F" ? (value - 32) / 1.8 : null;

  const readValue = (hass, entityId) => {
    const entity = hass.states[entityId];
    if (!entity || typeof entity.state !== "string" || !entity.state.trim()) return null;
    const value = Number(entity.state);
    if (!Number.isFinite(value)) return null;
    // Keep the sensor's own precision ("0.0") unless it is excessively long.
    const text = /\.\d{3,}/.test(entity.state) ? value.toFixed(1) : entity.state;
    return { value, text, unit: entity.attributes.unit_of_measurement || "", updated: entity.last_updated };
  };

  const readTemp = (hass, entityId) => {
    const reading = readValue(hass, entityId);
    return reading ? toCelsius(reading.value, reading.unit) : null;
  };

  const degrees = (value) => value === null ? "—" : `${value.toFixed(1)}°`;

  const age = (timestamp) => {
    const minutes = Math.floor((Date.now() - Date.parse(timestamp)) / 60000);
    if (!Number.isFinite(minutes)) return "";
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
    return `${Math.floor(minutes / 1440)} d ago`;
  };

  const requireStrings = (config, keys) => {
    for (const key of keys) {
      if (typeof config[key] !== "string" || !config[key].trim()) throw new Error(`${key} is required`);
    }
  };

  class ClimateBase extends HTMLElement {
    set hass(hass) {
      this._hass = hass;
      if (!this._config) return;
      const seen = this._entityIds().map((id) => hass.states[id]);
      // The timed redraw keeps "x min ago" current while readings are steady.
      if (!this._seen || Date.now() - this._renderedAt > 30000 || seen.some((state, i) => state !== this._seen[i])) {
        this._seen = seen;
        this._draw();
      }
    }

    _apply(config) {
      this._config = config;
      this._seen = null;
      if (this._hass) this.hass = this._hass;
    }

    _draw() {
      if (!this.shadowRoot) {
        this.attachShadow({ mode: "open" });
        this.shadowRoot.innerHTML = `<style>${BASE_STYLE}${this._style()}</style><ha-card>${this._template()}</ha-card>`;
      }
      this._renderedAt = Date.now();
      this._render();
    }

    _text(selector, value) {
      this.shadowRoot.querySelector(selector).textContent = value;
    }

    getCardSize() {
      return 5;
    }
  }

  class TemperatureScaleCard extends ClimateBase {
    setConfig(config) {
      if (!Array.isArray(config.sensors) || !config.sensors.length) throw new Error("sensors is required");
      config.sensors.forEach((sensor) => requireStrings(sensor, ["name", "entity"]));
      this.shadowRoot?.querySelector(".rows").replaceChildren();
      this._apply({ title: "Temperatures", ...config });
    }

    _entityIds() {
      return this._config.sensors.map((sensor) => sensor.entity);
    }

    _style() {
      return `
        :host { --temperature-track-height:6px; }
        .rows { padding:4px 14px 0; }
        .row { display:grid; grid-template-columns:minmax(8.5em, 8.5em) minmax(0, 1fr) 3.6em; align-items:center; gap:10px; padding:9px 0; font-size:13px; }
        .name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .track { position:relative; height:var(--temperature-track-height); border-radius:6px; background:var(--line); }
        .fill { position:absolute; inset:0 auto 0 0; border-radius:6px; opacity:.55; }
        .dot { position:absolute; top:50%; width:14px; height:14px; border-radius:50%; transform:translate(-50%, -50%); box-shadow:0 0 0 1px rgba(0,0,0,.08); }
        .value { text-align:right; font-weight:500; }
        .ends { display:flex; justify-content:space-between; margin:0 calc(3.6em + 24px) 0 calc(9.5em + 24px); padding:1px 0 12px; font-size:10px; color:var(--muted); }
      `;
    }

    _template() {
      return `<div class="header"><h2></h2><div class="note"></div></div><div class="rows"></div><div class="ends"><span id="low"></span><span id="high"></span></div>`;
    }

    _bounds() {
      return [Number.isFinite(this._config.min) ? this._config.min : 0, Number.isFinite(this._config.max) ? this._config.max : 35];
    }

    _render() {
      const rows = this.shadowRoot.querySelector(".rows");
      const readings = this._config.sensors.map((sensor) => readTemp(this._hass, sensor.entity));
      const valid = readings.filter((value) => value !== null);
      const [low, high] = this._bounds(valid);
      this._text("h2", this._config.title);
      this._text(".note", valid.length > 1 ? `${(Math.max(...valid) - Math.min(...valid)).toFixed(1)}° spread` : "");
      this._text("#low", `${low}°C`);
      this._text("#high", `${high}°C`);
      this._config.sensors.forEach((sensor, i) => {
        if (!rows.children[i]) {
          rows.insertAdjacentHTML("beforeend", `<div class="row"><span class="name"></span><div class="track"><div class="fill"></div><div class="dot"></div></div><span class="value"></span></div>`);
        }
        const row = rows.children[i];
        const value = readings[i];
        const position = value === null ? 0 : Math.max(0, Math.min(100, (value - low) / (high - low) * 100));
        row.querySelector(".name").textContent = sensor.name;
        row.querySelector(".value").textContent = degrees(value);
        row.querySelector(".fill").style.cssText = `width:${position}%; background:${tempColor(value)}`;
        row.querySelector(".dot").style.cssText = `left:${position}%; background:${tempColor(value)}; display:${value === null ? "none" : "block"}`;
      });
    }
  }

  class ClimateOverviewCard extends TemperatureScaleCard {
    setConfig(config) {
      if (!Array.isArray(config.sensors) || !config.sensors.length) throw new Error("sensors is required");
      config.sensors.forEach((sensor) => {
        if (!sensor || typeof sensor !== "object") throw new Error("Each sensor must have a name and entity");
        requireStrings(sensor, ["name", "entity"]);
        if (sensor.history !== undefined && typeof sensor.history !== "boolean") throw new Error("sensor history must be true or false");
        for (const key of ["humidity_entity", "pm25_entity"]) {
          if (sensor[key] !== undefined) requireStrings(sensor, [key]);
        }
      });
      for (const key of ["min", "max"]) {
        if (config[key] !== undefined && !Number.isFinite(config[key])) throw new Error(`${key} must be a number`);
      }
      if (config.min !== undefined && config.max !== undefined && config.min >= config.max) throw new Error("min must be less than max");
      this._request = (this._request || 0) + 1;
      this._history = null;
      this._historyError = false;
      this._loading = false;
      this._fetchedAt = 0;
      this._units = {};
      super.setConfig(config);
    }

    _entityIds() {
      return this._config.sensors.flatMap((sensor) => [sensor.entity, sensor.humidity_entity, sensor.pm25_entity].filter(Boolean));
    }

    set hass(hass) {
      if (this._config) {
        for (const sensor of this._config.sensors) {
          const unit = hass.states[sensor.entity]?.attributes?.unit_of_measurement;
          if (unit === "°C" || unit === "°F") this._units[sensor.entity] = unit;
        }
      }
      super.hass = hass;
      if (this._config && this._historySensors().length && !this._loading && Date.now() - this._fetchedAt > 300000) this._load();
    }

    _historySensors() {
      return this._config.sensors.filter((sensor) => sensor.history !== false);
    }

    _bounds(values) {
      const min = this._config.min;
      const max = this._config.max;
      const low = min ?? (values.length ? Math.floor((Math.min(...values) - 2) / 5) * 5 : 0);
      const high = max ?? (values.length ? Math.ceil((Math.max(...values) + 2) / 5) * 5 : 35);
      return [min === undefined && low >= high ? high - 5 : low, max === undefined && high <= low ? low + 5 : high];
    }

    async _load() {
      const request = this._request;
      const end = Date.now();
      const start = end - 7 * 86400000;
      this._loading = true;
      this._fetchedAt = end;
      try {
        const result = await this._hass.callWS({
          type: "history/history_during_period",
          start_time: new Date(start).toISOString(),
          end_time: new Date(end).toISOString(),
          entity_ids: [...new Set(this._historySensors().map((sensor) => sensor.entity))],
          minimal_response: true,
          no_attributes: true,
          significant_changes_only: false,
        });
        if (request !== this._request) return;
        this._history = { result, start, end };
        this._historyError = false;
      } catch (error) {
        if (request !== this._request) return;
        console.error("climate-overview-card: history request failed", error);
        this._historyError = true;
      }
      this._loading = false;
      this._draw();
    }

    _style() {
      return `${super._style()}
        .table { --columns:minmax(0, 110.5px) minmax(0, 1fr) 46.8px; }
        .table.has-humidity { --columns:minmax(65px, 1fr) minmax(40px, 1.15fr) 41.6px 58.5px; }
        .table.has-pm25 { --columns:minmax(65px, 1fr) minmax(40px, 1.15fr) 41.6px 67.6px; }
        .table.has-humidity.has-pm25 { --columns:minmax(65px, 1fr) minmax(36px, 1.15fr) 41.6px 58.5px 67.6px; }
        .columns, .row, .ends { display:grid; grid-template-columns:var(--columns); gap:8px; }
        .columns { align-items:end; margin:12px 14px 0; padding-bottom:8px; color:var(--muted); font-size:10px; }
        .columns .temperature-heading { grid-column:span 2; }
        .columns .metric-heading { text-align:right; }
        .rows { padding:0 14px; }
        .row { padding:11px 0; border-top:1px solid var(--line); font-variant-numeric:tabular-nums; }
        .metric { min-width:0; text-align:right; overflow-wrap:anywhere; font-size:12px; }
        .metric-unit { color:var(--muted); font-size:10px; }
        .ends { margin:0 14px; padding:2px 0 18px; }
        .ends span { grid-area:1 / 2; }
        .ends span:last-child { justify-self:end; }
        .history { margin:0 14px 14px; padding:16px 16px 14px; border:1px solid var(--line); border-radius:12px; }
        .history-header { display:flex; justify-content:space-between; align-items:baseline; gap:8px; }
        .history-title { font-size:14px; font-weight:500; }
        .history-period { color:var(--muted); font-size:11px; }
        .legend { display:flex; flex-wrap:wrap; gap:8px 18px; margin:12px 0 6px; }
        .legend-item { display:flex; align-items:center; min-width:0; gap:6px; color:var(--muted); font-size:11px; }
        .legend-dot { flex:none; width:8px; height:8px; border-radius:50%; }
        .legend-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .legend-value { color:var(--primary-text-color, #212121); font-weight:500; }
        .chart { position:relative; height:175px; margin-top:10px; }
        .plot-row { display:flex; height:calc(100% - 23px); }
        .y-axis { flex:none; width:35px; display:flex; flex-direction:column; justify-content:space-between; align-items:flex-end; padding-right:8px; }
        .chart svg { display:block; width:100%; min-width:0; height:100%; overflow:visible; }
        .grid { stroke:var(--line); stroke-width:1; stroke-dasharray:3 5; vector-effect:non-scaling-stroke; }
        .y-axis, .x-axis { color:var(--muted); font-size:10px; }
        .x-axis { display:flex; justify-content:space-between; margin-left:35px; padding-top:7px; }
        .message { position:absolute; inset:0; display:grid; place-items:center; color:var(--muted); font-size:12px; text-align:center; }
        [hidden] { display:none !important; }
        @container (max-width: 390px) {
          .table.has-humidity { --columns:minmax(60px, 1fr) minmax(26px, 1fr) 39px 45.5px; }
          .table.has-pm25 { --columns:minmax(60px, 1fr) minmax(26px, 1fr) 39px 55.9px; }
          .table.has-humidity.has-pm25 { --columns:minmax(60px, 1fr) minmax(26px, 1fr) 39px 45.5px 55.9px; }
          .columns, .row, .ends { gap:4px; }
          .name { white-space:normal; overflow-wrap:anywhere; }
          .metric { font-size:11px; }
          .metric-unit { font-size:9px; }
          .table.has-humidity .ends, .table.has-pm25 .ends { display:flex; justify-content:flex-start; gap:0; }
          .table.has-humidity .ends::before, .table.has-pm25 .ends::before { content:"Scale"; margin-right:4px; }
          .table.has-humidity #low::after, .table.has-pm25 #low::after { content:" – "; white-space:pre; }
          .history { padding:14px 10px 12px; }
        }
      `;
    }

    _template() {
      return `<div class="header"><h2></h2><div class="note"></div></div>
        <div class="table">
          <div class="columns" hidden>
            <span>Location</span><span class="temperature-heading">Temperature</span>
            <span class="metric-heading humidity-heading">Humidity</span><span class="metric-heading pm25-heading">PM2.5</span>
          </div>
          <div class="rows"></div><div class="ends"><span id="low"></span><span id="high"></span></div>
        </div>
        <section class="history" aria-label="Temperature history">
          <div class="history-header"><span class="history-title">Temperature history</span><span class="history-period">Last 7 days</span></div>
          <div class="legend"></div>
          <div class="chart"><div class="plot-row"><div class="y-axis"></div><svg viewBox="0 0 500 145" preserveAspectRatio="none" role="img" aria-label="Temperature history over the last 7 days"></svg></div><div class="x-axis"></div><div class="message"></div></div>
        </section>`;
    }

    _render() {
      super._render();
      const hasHumidity = this._config.sensors.some((sensor) => sensor.humidity_entity);
      const hasPm25 = this._config.sensors.some((sensor) => sensor.pm25_entity);
      const table = this.shadowRoot.querySelector(".table");
      table.classList.toggle("has-humidity", hasHumidity);
      table.classList.toggle("has-pm25", hasPm25);
      this.shadowRoot.querySelector(".columns").hidden = !hasHumidity && !hasPm25;
      this.shadowRoot.querySelector(".humidity-heading").hidden = !hasHumidity;
      this.shadowRoot.querySelector(".pm25-heading").hidden = !hasPm25;
      const rows = this.shadowRoot.querySelector(".rows");
      this._config.sensors.forEach((sensor, i) => {
        const row = rows.children[i];
        row.querySelector(".name").title = sensor.name;
        for (const [key, label, entity, visible] of [
          ["humidity", "Humidity", sensor.humidity_entity, hasHumidity],
          ["pm25", "PM2.5", sensor.pm25_entity, hasPm25],
        ]) {
          let item = row.querySelector(`.${key}`);
          if (!item) {
            item = document.createElement("span");
            item.className = `metric ${key}`;
            row.append(item);
          }
          item.hidden = !visible;
          const reading = entity ? readValue(this._hass, entity) : null;
          const text = reading ? `${reading.text}${reading.unit === "%" ? "%" : reading.unit ? ` ${reading.unit}` : ""}` : "—";
          item.replaceChildren(document.createTextNode(reading ? reading.text : "—"));
          if (reading?.unit) {
            const unit = document.createElement("span");
            unit.className = "metric-unit";
            unit.textContent = `${reading.unit === "%" ? "" : " "}${reading.unit}`;
            item.append(unit);
          }
          item.title = entity ? `${label}: ${text}` : `${label}: Not configured`;
          item.setAttribute("aria-label", item.title);
        }
      });
      const sensors = this._historySensors();
      const section = this.shadowRoot.querySelector(".history");
      section.hidden = !sensors.length;
      if (!sensors.length) return;

      const colors = ["#54cfa7", "#63aee8", "#e7ae6a", "#b39ce5", "#e18193", "#8bbb68"];
      const legend = this.shadowRoot.querySelector(".legend");
      legend.replaceChildren();
      sensors.forEach((sensor, i) => {
        const item = document.createElement("div");
        item.className = "legend-item";
        const dot = document.createElement("span");
        dot.className = "legend-dot";
        dot.style.backgroundColor = colors[i % colors.length];
        const name = document.createElement("span");
        name.className = "legend-name";
        name.textContent = sensor.name;
        const value = document.createElement("span");
        value.className = "legend-value";
        value.textContent = degrees(readTemp(this._hass, sensor.entity));
        item.append(dot, name, value);
        legend.append(item);
      });
      this._renderHistory(sensors, colors);
    }

    _renderHistory(sensors, colors) {
      const svg = this.shadowRoot.querySelector(".chart svg");
      const message = this.shadowRoot.querySelector(".message");
      const yAxis = this.shadowRoot.querySelector(".y-axis");
      const xAxis = this.shadowRoot.querySelector(".x-axis");
      yAxis.replaceChildren();
      xAxis.replaceChildren();
      if (!this._history || this._historyError) {
        svg.innerHTML = "";
        message.textContent = this._historyError ? "History unavailable" : "Loading history…";
        return;
      }
      const { result, start, end } = this._history;
      let minimum = Infinity;
      let maximum = -Infinity;
      const series = sensors.map((sensor) => {
        const unit = this._units[sensor.entity];
        const points = [];
        let preceding = null;
        for (const sample of result[sensor.entity] || []) {
          const time = typeof sample.lu === "number" ? sample.lu * 1000 : NaN;
          if (!Number.isFinite(time) || time > end) continue;
          const raw = typeof sample.s === "string" && sample.s.trim() ? Number(sample.s) : NaN;
          const value = Number.isFinite(raw) ? toCelsius(raw, unit) : null;
          if (time < start) preceding = { time: start, value };
          else points.push({ time, value });
        }
        if (preceding && (!points.length || points[0].time > start)) points.unshift(preceding);
        for (const point of points) {
          if (point.value === null) continue;
          minimum = Math.min(minimum, point.value);
          maximum = Math.max(maximum, point.value);
        }
        return points;
      });
      if (!Number.isFinite(minimum)) {
        svg.innerHTML = "";
        message.textContent = "No temperature history available";
        return;
      }
      message.textContent = "";
      const span = Math.max(2, maximum - minimum);
      const step = Math.pow(10, Math.floor(Math.log10(span / 3)));
      const tick = [1, 2, 5, 10].map((n) => n * step).find((n) => n >= span / 3);
      const low = Math.floor((minimum - span * .08) / tick) * tick;
      const high = Math.ceil((maximum + span * .08) / tick) * tick;
      const left = 0, right = 500, top = 5, bottom = 140;
      const x = (time) => left + (time - start) / (end - start) * (right - left);
      const y = (value) => bottom - (value - low) / (high - low) * (bottom - top);
      let markup = "";
      for (let i = 0; i <= 3; i++) {
        const value = low + (high - low) * i / 3;
        const pos = y(value);
        markup += `<line class="grid" x1="${left}" y1="${pos.toFixed(2)}" x2="${right}" y2="${pos.toFixed(2)}"/>`;
        const label = document.createElement("span");
        label.textContent = `${Number(value.toFixed(1))}°`;
        yAxis.prepend(label);
      }
      const formatter = new Intl.DateTimeFormat(undefined, { weekday: "short" });
      for (let i = 0; i <= 3; i++) {
        const time = start + (end - start) * i / 3;
        const label = document.createElement("span");
        label.textContent = i === 3 ? "Now" : formatter.format(new Date(time));
        xAxis.append(label);
      }
      series.forEach((points, index) => {
        const segments = [];
        let segment = [];
        for (const point of points) {
          if (point.value === null) {
            if (segment.length) segments.push(segment);
            segment = [];
            continue;
          }
          segment.push(point);
        }
        if (segment.length) {
          segment.push({ time: end, value: segment[segment.length - 1].value });
          segments.push(segment);
        }
        for (const part of segments) {
          const path = part.map((point, i) => `${i ? "L" : "M"}${x(point.time).toFixed(2)} ${y(point.value).toFixed(2)}`).join(" ");
          const color = colors[index % colors.length];
          if (part.length > 1) markup += `<path d="${path} L${x(part[part.length - 1].time).toFixed(2)} ${bottom} L${x(part[0].time).toFixed(2)} ${bottom} Z" fill="${color}" opacity=".06"/>`;
          if (part.length > 1) markup += `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
          else markup += `<circle cx="${x(part[0].time).toFixed(2)}" cy="${y(part[0].value).toFixed(2)}" r="2" fill="${color}"/>`;
        }
      });
      svg.innerHTML = markup;
    }
  }

  class GreenhouseCard extends ClimateBase {
    setConfig(config) {
      requireStrings(config, ["ceiling_entity", "ground_entity"]);
      this._request = (this._request || 0) + 1;
      this._history = null;
      this._historyError = false;
      this._loading = false;
      this._fetchedAt = 0;
      const sensors = config.sensors || [
        ...(config.outside_entity ? [{ name: "Outside", entity: config.outside_entity }] : []),
        { name: "Greenhouse ground", entity: config.ground_entity },
        { name: "Greenhouse ceiling", entity: config.ceiling_entity },
        ...(config.barn_entity ? [{ name: "Barn", entity: config.barn_entity }] : []),
      ];
      this._apply({ title: "Greenhouse Temperature", min: 0, max: 35, ...config, sensors });
    }

    _entityIds() {
      return [this._config.ceiling_entity, this._config.ground_entity, this._config.outside_entity, ...this._config.sensors.map((sensor) => sensor.entity)].filter(Boolean);
    }

    set hass(hass) {
      super.hass = hass;
      if (this._config && !this._loading && Date.now() - this._fetchedAt > 300000) this._load();
    }

    async _load() {
      const request = this._request;
      const ids = [this._config.ceiling_entity, this._config.ground_entity];
      const end = Date.now();
      const start = end - 7 * 86400000;
      this._loading = true;
      this._fetchedAt = end;
      let result = null;
      try {
        result = await this._hass.callWS({
          type: "history/history_during_period",
          start_time: new Date(start).toISOString(),
          end_time: new Date(end).toISOString(),
          entity_ids: ids,
          minimal_response: true,
          no_attributes: true,
          significant_changes_only: false,
        });
      } catch (error) {
        console.error("greenhouse-card: history request failed", error);
      }
      if (request !== this._request) return;
      this._loading = false;
      this._historyError = result === null;
      this._history = result ? { result, start, end } : null;
      this._draw();
    }

    _style() {
      return `
        .header { padding:14px 14px 2px; }
        .header h2 { font-size:20px; }
        .header .arrow { font-size:24px; line-height:1; color:var(--muted); }
        .scale { padding:0 14px 4px; }
        .scale-row { display:grid; grid-template-columns:minmax(8.5em, 8.5em) minmax(0, 1fr) 3.6em; align-items:center; gap:10px; height:28px; font-size:12px; }
        .scale-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .track { position:relative; height:6px; border-radius:6px; background:var(--line); }
        .fill { position:absolute; inset:0 auto 0 0; height:100%; border-radius:6px; opacity:.55; }
        .dot { position:absolute; top:50%; width:13px; height:13px; border-radius:50%; transform:translate(-50%, -50%); }
        .scale-value { text-align:right; font-weight:500; }
        .scale-ends { display:flex; justify-content:space-between; margin:0 calc(3.6em + 24px) 0 calc(8.5em + 24px); font-size:10px; color:var(--muted); }
        .chart { height:192px; margin:2px 10px 2px; }
        svg { display:block; width:100%; height:100%; }
        text { fill:var(--primary-text-color, #e1e1e1); font-size:11px; }
        .grid { stroke:rgba(140,140,140,.12); stroke-width:1; vector-effect:non-scaling-stroke; }
        .axis { fill:var(--muted); font-size:10px; }
        .legend { display:flex; flex-direction:column; gap:5px; padding:0 14px 10px; font-size:12px; }
        .legend div { display:flex; align-items:center; gap:8px; }
        .swatch { width:10px; height:10px; border-radius:50%; box-shadow:0 0 0 2px #1c1c1c, 0 0 0 3px currentColor; }
        .legend b { font-weight:400; color:var(--muted); }
        [hidden] { display:none !important; }
      `;
    }

    _template() {
      return `
        <div class="header"><h2></h2><div class="arrow">›</div></div>
        <div class="scale"></div>
        <div class="scale-ends"><span id="scale-low"></span><span id="scale-high"></span></div>
        <div class="chart">
          <svg viewBox="0 0 500 210" preserveAspectRatio="none" role="img" aria-label="Greenhouse temperature history"></svg>
        </div>
        <div class="legend">
          <div><span class="swatch" style="color:#2878ff"></span><span id="ground-label"></span></div>
          <div><span class="swatch" style="color:#ffad1f"></span><span id="ceiling-label"></span></div>
        </div>`;
    }

    _render() {
      const config = this._config;
      const ceilingReading = readValue(this._hass, config.ceiling_entity);
      const groundReading = readValue(this._hass, config.ground_entity);
      this._text("h2", config.title);
      this._text("#ground-label", `greenhouse_temperature_low.sunonf ${groundReading ? groundReading.text : "—"} °C`);
      this._text("#ceiling-label", `greenhouse_temperature_high.sunonf ${ceilingReading ? ceilingReading.text : "—"} °C`);
      this._renderScale();
      this._renderHistory();
    }

    _renderScale() {
      const scale = this.shadowRoot.querySelector(".scale");
      const low = Number.isFinite(this._config.min) ? this._config.min : 0;
      const high = Number.isFinite(this._config.max) ? this._config.max : 35;
      this._text("#scale-low", `${low}°C`);
      this._text("#scale-high", `${high}°C`);
      this._config.sensors.forEach((sensor, i) => {
        if (!scale.children[i]) {
          scale.insertAdjacentHTML("beforeend", `<div class="scale-row"><span class="scale-name"></span><div class="track"><div class="fill"></div><div class="dot"></div></div><span class="scale-value"></span></div>`);
        }
        const row = scale.children[i];
        const value = readTemp(this._hass, sensor.entity);
        const position = value === null ? 0 : Math.max(0, Math.min(100, (value - low) / (high - low) * 100));
        row.querySelector(".scale-name").textContent = sensor.name;
        row.querySelector(".scale-value").textContent = degrees(value);
        row.querySelector(".fill").style.cssText = `width:${position}%; background:${tempColor(value)}`;
        row.querySelector(".dot").style.cssText = `left:${position}%; background:${tempColor(value)}; display:${value === null ? "none" : "block"}`;
      });
    }

    _renderHistory() {
      const svg = this.shadowRoot.querySelector("svg");
      const left = 42, right = 490, top = 8, bottom = 178;
      let markup = `
        <defs>
          <linearGradient id="ground-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#2878ff" stop-opacity=".20"/>
            <stop offset="1" stop-color="#2878ff" stop-opacity=".015"/>
          </linearGradient>
          <linearGradient id="ceiling-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ffad1f" stop-opacity=".18"/>
            <stop offset="1" stop-color="#ffad1f" stop-opacity=".015"/>
          </linearGradient>
        </defs>`;
      for (let value = 0; value <= 50; value += 10) {
        const y = bottom - value / 50 * (bottom - top);
        markup += `<line class="grid" x1="${left}" y1="${y}" x2="${right}" y2="${y}"/><text class="axis" x="${left - 8}" y="${y + 4}" text-anchor="end">${value}</text>`;
      }
      for (let i = 0; i < 7; i++) {
        const x = left + i / 6 * (right - left);
        markup += `<line class="grid" x1="${x}" y1="${top}" x2="${x}" y2="${bottom}"/>`;
      }
      const labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      labels.forEach((label, i) => {
        const x = left + i / 6 * (right - left);
        markup += `<text class="axis" x="${x}" y="199" text-anchor="middle">${label}</text>`;
      });
      const addLine = (entityId, color) => {
        const samples = this._history?.result?.[entityId] || [];
        if (!samples.length) return "";
        const points = [];
        samples.forEach((sample) => {
          const raw = typeof sample.s === "string" && sample.s.trim() ? Number(sample.s) : NaN;
          const stateTime = sample.lu ? sample.lu * 1000 : this._history.start;
          if (!Number.isFinite(raw)) return;
          const x = left + (stateTime - this._history.start) / (this._history.end - this._history.start) * (right - left);
          const y = bottom - raw / 50 * (bottom - top);
          points.push({ x, y });
        });
        if (points.length < 2) return "";
        const step = Math.max(1, Math.floor(points.length / 180));
        const compact = points.filter((_, i) => i % step === 0);
        if (compact[compact.length - 1] !== points[points.length - 1]) compact.push(points[points.length - 1]);
        let path = `M${compact[0].x.toFixed(2)} ${compact[0].y.toFixed(2)}`;
        for (let i = 0; i < compact.length - 1; i++) {
          const p0 = compact[i - 1] || compact[i];
          const p1 = compact[i];
          const p2 = compact[i + 1];
          const p3 = compact[i + 2] || p2;
          const cp1x = p1.x + (p2.x - p0.x) / 6;
          const cp1y = p1.y + (p2.y - p0.y) / 6;
          const cp2x = p2.x - (p3.x - p1.x) / 6;
          const cp2y = p2.y - (p3.y - p1.y) / 6;
          path += ` C${cp1x.toFixed(2)} ${cp1y.toFixed(2)} ${cp2x.toFixed(2)} ${cp2y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
        }
        const fillId = color === "#2878ff" ? "ground-fill" : "ceiling-fill";
        const last = compact[compact.length - 1];
        const area = `${path} L${last.x.toFixed(2)} ${bottom} L${compact[0].x.toFixed(2)} ${bottom} Z`;
        return `<path d="${area}" fill="url(#${fillId})"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
      };
      if (this._history) {
        markup += addLine(this._config.ground_entity, "#2878ff");
        markup += addLine(this._config.ceiling_entity, "#ffad1f");
      }
      svg.innerHTML = markup;
    }
  }

  class ClimateCard extends ClimateBase {
    setConfig(config) {
      requireStrings(config, ["name", "temperature_entity"]);
      this._request = (this._request || 0) + 1;
      this._history = null;
      this._historyError = false;
      this._fetchedAt = 0;
      this._loading = false;
      this._unit = null;
      this._apply(config);
    }

    set hass(hass) {
      super.hass = hass;
      if (this._config && !this._loading && Date.now() - this._fetchedAt > 300000) this._load();
    }

    _entityIds() {
      const c = this._config;
      return [c.temperature_entity, c.secondary_temperature_entity, c.humidity_entity, c.pm25_entity, c.rain_entity, c.freshness_entity, c.alert_entity].filter(Boolean);
    }

    async _load() {
      const request = this._request;
      const id = this._config.temperature_entity;
      const end = Date.now();
      const start = end - 86400000;
      this._loading = true;
      this._fetchedAt = end;
      let samples = null;
      try {
        const result = await this._hass.callWS({
          type: "history/history_during_period",
          start_time: new Date(start).toISOString(),
          end_time: new Date(end).toISOString(),
          entity_ids: [id],
          minimal_response: true,
          no_attributes: true,
          significant_changes_only: false,
        });
        samples = result[id] || [];
      } catch (error) {
        console.error("climate-card: history request failed", error);
      }
      if (request !== this._request) return;
      this._loading = false;
      this._historyError = samples === null;
      if (samples) this._history = { samples, start, end };
      this._draw();
    }

    _style() {
      return `
        .main { display:flex; align-items:baseline; justify-content:space-between; gap:12px; padding:0 14px; }
        .temp { font-size:42px; line-height:1.15; }
        .range { font-size:11px; color:var(--muted); text-align:right; line-height:1.6; }
        .spark { position:relative; height:70px; margin:6px 14px 4px; }
        svg { display:block; width:100%; height:100%; overflow:visible; }
        .message { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-size:12px; color:var(--muted); }
        .axis { display:flex; justify-content:space-between; padding:0 14px 8px; font-size:10px; color:var(--muted); }
        .stats { display:flex; flex-wrap:wrap; gap:4px 20px; padding:10px 14px 12px; border-top:1px solid var(--line); font-size:12px; }
        .stats span { color:var(--muted); margin-right:6px; }
        .alert { color:var(--error-color, #db4437); border:1px solid currentColor; border-radius:10px; padding:2px 9px; font-size:12px; }
        .freshness { margin-right:6px; }
        .freshness[data-state="on"] { color:var(--success-color, #5ed08b); }
        .freshness[data-state="off"] { color:var(--warning-color, #ffb74d); }
        [hidden] { display:none !important; }
      `;
    }

    _template() {
      return `
        <div class="header"><h2></h2><div><span class="alert" hidden></span> <span class="freshness" hidden></span><span class="note"></span></div></div>
        <div class="main"><div class="temp"></div><div class="range"><div id="high"></div><div id="low"></div></div></div>
        <div class="spark"><svg viewBox="0 0 300 70" preserveAspectRatio="none" aria-hidden="true"></svg><div class="message"></div></div>
        <div class="axis"><span>24 h ago</span><span>Now</span></div>
        <div class="stats">
          <div id="secondary-temperature-item"><span></span><b></b></div>
          <div id="humidity-item"><span>Humidity</span><b></b></div>
          <div id="pm25-item"><span>PM2.5</span><b></b></div>
          <div id="rain-item"><span>Rain</span><b></b></div>
        </div>`;
    }

    _render() {
      const config = this._config;
      const root = this.shadowRoot;
      const reading = readValue(this._hass, config.temperature_entity);
      const current = readTemp(this._hass, config.temperature_entity);
      this._text("h2", config.name);
      this._text(".temp", current === null ? "—" : `${current.toFixed(1)} °C`);
      const freshnessEntity = config.freshness_entity && this._hass.states[config.freshness_entity];
      const freshness = root.querySelector(".freshness");
      freshness.hidden = !config.freshness_entity;
      freshness.dataset.state = freshnessEntity?.state || "unknown";
      freshness.textContent = freshnessEntity?.state === "on" ? "Fresh" : freshnessEntity?.state === "off" ? "Stale" : "Status unavailable";
      this._text(".note", freshnessEntity ? age(freshnessEntity.last_updated) : current === null ? "Unavailable" : age(reading.updated));

      const alert = root.querySelector(".alert");
      alert.hidden = !config.alert_entity || this._hass.states[config.alert_entity]?.state !== "on";
      alert.textContent = config.alert_text || "Alert";

      const secondary = root.querySelector("#secondary-temperature-item");
      secondary.hidden = !config.secondary_temperature_entity;
      if (config.secondary_temperature_entity) {
        secondary.querySelector("span").textContent = config.secondary_temperature_name || "Other temperature";
        const value = readTemp(this._hass, config.secondary_temperature_entity);
        secondary.querySelector("b").textContent = value === null ? "—" : `${value.toFixed(1)} °C`;
      }

      for (const key of ["humidity", "pm25", "rain"]) {
        const item = root.querySelector(`#${key}-item`);
        const entityId = config[`${key}_entity`];
        item.hidden = !entityId;
        if (!entityId) continue;
        const value = readValue(this._hass, entityId);
        const state = this._hass.states[entityId];
        const text = state?.state;
        const categorical = key === "rain" && typeof text === "string" && text.trim() && !["unknown", "unavailable"].includes(text.toLowerCase());
        item.querySelector("b").textContent = value ? `${value.text}${value.unit === "%" ? "%" : value.unit ? ` ${value.unit}` : ""}` : categorical ? text : "—";
      }
      this._renderHistory(current);
    }

    _renderHistory(current) {
      // History has no attributes, and an unavailable sensor loses its unit.
      this._unit = this._hass.states[this._config.temperature_entity]?.attributes.unit_of_measurement || this._unit;

      const points = [];
      if (this._history && this._unit) {
        const { samples, start, end } = this._history;
        samples.forEach((sample, i) => {
          const raw = typeof sample.s === "string" && sample.s.trim() ? Number(sample.s) : NaN;
          const value = Number.isFinite(raw) ? toCelsius(raw, this._unit) : null;
          const from = Math.max(start, sample.lu * 1000);
          const to = Math.min(end, i + 1 < samples.length ? samples[i + 1].lu * 1000 : end);
          if (value === null || to < from) return;
          points.push({ value, x0: (from - start) / (end - start) * 300, x1: (to - start) / (end - start) * 300 });
        });
      }

      const values = points.map((point) => point.value);
      const min = Math.min(...values);
      const max = Math.max(...values);
      this._text("#high", values.length ? `High ${degrees(max)}` : "");
      this._text("#low", values.length ? `Low ${degrees(min)}` : "");
      this._text(".message", values.length ? ""
        : this._historyError || (this._history && !this._unit) ? "History unavailable"
        : this._history ? "No history" : "Loading history…");

      // A minimum span of 2 degrees stops sensor noise from looking like a big swing.
      const span = Math.max(2, max - min);
      const y = (value) => 35 - (value - (min + max) / 2) / span * 62;
      let path = "";
      let previous = null;
      for (const point of points) {
        const join = previous !== null && Math.abs(previous - point.x0) < 0.01;
        path += `${join ? "L" : "M"}${point.x0.toFixed(2)} ${y(point.value).toFixed(2)}H${point.x1.toFixed(2)}`;
        previous = point.x1;
      }
      const markup = path ? `<path d="${path}" fill="none" stroke-width="2" vector-effect="non-scaling-stroke" style="stroke:${tempColor(current)}"/>` : "";
      if (markup !== this._markup) {
        this.shadowRoot.querySelector("svg").innerHTML = markup;
        this._markup = markup;
      }
    }
  }

  window.customCards = window.customCards || [];
  for (const [type, element, name] of [
    ["climate-overview-card", ClimateOverviewCard, "Climate overview card"],
    ["temperature-scale-card", TemperatureScaleCard, "Temperature scale card"],
    ["greenhouse-card", GreenhouseCard, "Greenhouse card"],
    ["climate-card", ClimateCard, "Climate card"],
  ]) {
    if (customElements.get(type)) continue;
    customElements.define(type, element);
    window.customCards.push({ type, name });
  }
})();
