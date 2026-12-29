# New Shops

A web app for field sellers: every seller and beat, the new shops to visit, and the shops nearest to you.

## What it does

- **New / Existing** slide switches every view between new shops and existing stores. On a phone you can also swipe the list.
- **Near me** uses the phone's GPS and lists shops nearest first, within 500 m to 10 km.
- **Sellers** lists each seller's beats. Tap a beat to see its shops, with new shops grouped by visit day.
- **High priority** shows only those new shops, for all sellers or one.
- **New shops nearby**, on each existing store with a map point, finds new shops around that store.
- **Navigate** opens Google Maps directions.

On phones, the views are at the bottom and **Map** switches between the list and the map.

## Run it

There is nothing to build. Add the two files described in `data/README.md`, or use the locked file and its password, then:

```
python3 -m http.server 8000
```

Open http://localhost:8000. On a phone, browsers allow GPS only on an https address.

## Live site

https://vtc-apps.github.io/New-Shops/

GitHub Pages serves it from the `main` branch. The store data is in `data/stores.enc`, encrypted with the password that the app asks for.

## Libraries

[Leaflet](https://leafletjs.com) 1.9.4, in `vendor/leaflet`. Map images come from OpenStreetMap.
