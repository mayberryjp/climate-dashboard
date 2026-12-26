# Climate cards

A mock climate dashboard for Home Assistant. Open `preview.html` in a browser to see it with sample data.

- `greenhouse-card`: combined temperature scale and seven-day ceiling/ground temperature chart.
- `temperature-scale-card`: several locations on one temperature scale.
- `climate-card`: one location with a 24-hour temperature trend and optional humidity, PM2.5, rain and alert.

## Install

1. Copy `climate-cards.js` to `/config/www/` in Home Assistant.
2. Go to **Settings → Dashboards → Resources** and add `/local/climate-cards.js` as a **JavaScript module**.
3. Add each card as a **Manual** card. Replace the entity IDs with yours, from **Developer Tools → States**.

```yaml
type: custom:greenhouse-card
ceiling_entity: sensor.YOUR_GREENHOUSE_CEILING
ground_entity: sensor.YOUR_GREENHOUSE_GROUND
outside_entity: sensor.YOUR_OUTSIDE_TEMPERATURE   # optional
```

```yaml
type: custom:temperature-scale-card
sensors:
  - name: Outside
    entity: sensor.YOUR_OUTSIDE_TEMPERATURE
  - name: Barn
    entity: sensor.YOUR_BARN_TEMPERATURE
```

```yaml
type: custom:climate-card
name: Barn
temperature_entity: sensor.YOUR_BARN_TEMPERATURE
humidity_entity: sensor.YOUR_BARN_HUMIDITY     # optional
pm25_entity: sensor.YOUR_BARN_PM25             # optional
rain_entity: sensor.YOUR_RAIN                  # optional
alert_entity: binary_sensor.YOUR_BARN_PROBLEM  # optional, shown when on
alert_text: Alert                              # optional
```

Temperatures can be in °C or °F and are shown in °C. A missing or unavailable reading shows as "—". The age next to a reading is the time since Home Assistant last saw it change.
