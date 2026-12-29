# New Shops

A web app for field sellers: every seller and beat, the new shops to visit, and the shops nearest to you.

## What it does

- **Find shops near me** uses the phone's GPS and lists shops nearest first, within 500 m to 10 km.
- **Sellers and beats** lists each seller's beats with their existing stores, new shops and High priority count. Tap a beat to see its shops by visit day.
- **High priority new shops** shows only those, for all sellers or one.
- **New shops nearby**, on each existing store, finds new shops around that store.
- **Navigate** opens Google Maps directions.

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
