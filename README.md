# Climate cards

A mock climate dashboard for Home Assistant. Open `preview.html` in a browser to see it with sample data.

- `climate-overview-card`: configurable temperature scale, optional humidity and PM2.5, and seven-day temperature history for any site.
- `greenhouse-card`: combined temperature scale and seven-day ceiling/ground temperature chart.
- `temperature-scale-card`: several locations on one temperature scale.
- `climate-card`: reusable site card with a 24-hour temperature trend and optional second temperature, humidity, PM2.5, rain, freshness and alert.

## Install

### HACS

1. In HACS, open the three-dot menu and select **Custom repositories**.
2. Add `https://github.com/mayberryjp/climate-dashboard` with type **Dashboard**.
3. Find **Climate cards** in HACS and select **Download**.
4. HACS normally adds the resource automatically. If it is missing, add `/hacsfiles/climate-dashboard/climate-cards.js` as a **JavaScript Module** under **Settings → Dashboards → Resources**.
5. Remove any older jsDelivr or `/local/` resource for these cards to avoid loading the same script twice, then reload the dashboard.

After an update, use HACS to download or redownload the new version and reload the dashboard. **Update information** alone does not download the files.

### Manual

1. Copy `climate-cards.js` to `/config/www/` in Home Assistant.
2. Go to **Settings → Dashboards → Resources** and add `/local/climate-cards.js` as a **JavaScript module**.

After either installation, add a **Manual** card using one of the configurations below. Replace the entity IDs with yours, from **Developer Tools → States**.

### Climate overview

Configure any number of temperature sensors, with names that suit your site. Each sensor can optionally include `humidity_entity` and `pm25_entity`; unavailable readings show as "—". All temperatures appear in the scale and seven-day history by default; set `history: false` to exclude a sensor from the chart. The scale adjusts to current temperatures unless you set `min` and `max` in °C.

```yaml
type: custom:climate-overview-card
title: Temperatures
sensors:
  - name: Outdoors
    entity: sensor.YOUR_OUTDOOR_TEMPERATURE
  - name: Room 1
    entity: sensor.YOUR_FIRST_TEMPERATURE
    humidity_entity: sensor.YOUR_FIRST_HUMIDITY
    pm25_entity: sensor.YOUR_FIRST_PM25
  - name: Room 2
    entity: sensor.YOUR_SECOND_TEMPERATURE
```

For the farm, the same card can be configured as:

```yaml
type: custom:climate-overview-card
title: Temperatures
sensors:
  - name: Outside
    entity: sensor.mayberryfarmvegetablegarden_temperature_2
    humidity_entity: sensor.mayberryfarmvegetablegarden_humidity_2
  - name: Greenhouse ground
    entity: sensor.greenhouse_temperate_low_sonoff
  - name: Greenhouse ceiling
    entity: sensor.greenhouse_temperature_high_sonoff
  - name: Barn
    entity: sensor.ikea_of_sweden_vindstyrka_temperature
    humidity_entity: sensor.ikea_of_sweden_vindstyrka_humidity
    pm25_entity: sensor.ikea_of_sweden_vindstyrka_pm2_5
  - name: Additional temperature
    entity: sensor.temperature
```

For the office:

```yaml
type: custom:climate-overview-card
title: Office Climate
sensors:
  - name: Outside
    entity: sensor.mayberryfarmmakerspace_temperature
    humidity_entity: sensor.mayberryfarmmakerspace_humidity
  - name: Office
    entity: sensor.desk_temperature_temperature
    humidity_entity: sensor.desk_temperature_humidity
    pm25_entity: sensor.desk_temperature_pm2_5
  - name: Workshop
    entity: sensor.workshop_temperature_temperature
    humidity_entity: sensor.workshop_temperature_humidity
    pm25_entity: sensor.workshop_temperature_pm2_5
  - name: Server closet
    entity: sensor.servercloset_temperature_temperature
    humidity_entity: sensor.servercloset_temperature_humidity
    pm25_entity: sensor.servercloset_temperature_pm2_5
  - name: Gym
    entity: sensor.gym_temperature_temperature
    humidity_entity: sensor.gym_temperature_humidity
    pm25_entity: sensor.gym_temperature_pm2_5
  - name: Additional temperature
    entity: sensor.temperature
```

`sensor.temperature` appeared in the original site configurations without a descriptive name. Rename or remove that entry if it does not represent a separate temperature sensor at the site.

### Other cards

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
