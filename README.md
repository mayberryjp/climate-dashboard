# Climate cards

A mock climate dashboard for Home Assistant. Open `preview.html` in a browser to see it with sample data.

- `greenhouse-card`: combined temperature scale and seven-day ceiling/ground temperature chart.
- `temperature-scale-card`: several locations on one temperature scale.
- `climate-card`: reusable site card with a 24-hour temperature trend and optional second temperature, humidity, PM2.5, rain, freshness and alert.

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
secondary_temperature_entity: sensor.YOUR_OTHER_TEMPERATURE  # optional
secondary_temperature_name: Other temperature  # optional
humidity_entity: sensor.YOUR_BARN_HUMIDITY     # optional
pm25_entity: sensor.YOUR_BARN_PM25             # optional
rain_entity: sensor.YOUR_RAIN                  # optional
freshness_entity: binary_sensor.YOUR_DATA_FRESH # optional; on = fresh, off = stale
alert_entity: binary_sensor.YOUR_BARN_PROBLEM  # optional, shown when on
alert_text: Alert                              # optional
```

For example, add three separate Manual cards for these sites:

```yaml
type: custom:climate-card
name: Barn
temperature_entity: sensor.ikea_of_sweden_vindstyrka_temperature
secondary_temperature_entity: sensor.temperature
humidity_entity: sensor.ikea_of_sweden_vindstyrka_humidity
pm25_entity: sensor.ikea_of_sweden_vindstyrka_pm2_5
freshness_entity: binary_sensor.barn_climate_fresh
```

```yaml
type: custom:climate-card
name: Weather Station
temperature_entity: sensor.mayberryfarmvegetablegarden_temperature_2
humidity_entity: sensor.mayberryfarmvegetablegarden_humidity_2
rain_entity: sensor.mayberryfarmvegetablegarden_event_rain
freshness_entity: binary_sensor.vegetable_garden_climate_fresh
```

```yaml
type: custom:climate-card
name: Greenhouse
temperature_entity: sensor.greenhouse_temperate_low_sonoff
secondary_temperature_entity: sensor.greenhouse_temperature_high_sonoff
secondary_temperature_name: Ceiling
```

Temperatures can be in °C or °F and are shown in °C. A missing or unavailable reading shows as "—". The site card shows the age of the freshness sensor when configured, otherwise the temperature sensor's age. A freshness state other than `on` or `off` is shown as unavailable.
