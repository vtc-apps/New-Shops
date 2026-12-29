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

## Live sites

- **GitHub Pages**: https://vtc-apps.github.io/New-Shops/. The store data is in `data/stores.enc`, encrypted with a password that the app asks for.
- **Hostinger**: https://newshop.srv2313559.hstgr.cloud, behind a password.

The server copies the code from the `main` branch each time its `new-shop` project is deployed, and keeps its own copy of the store data.

## Libraries

[Leaflet](https://leafletjs.com) 1.9.4, in `vendor/leaflet`. Map images come from OpenStreetMap.
