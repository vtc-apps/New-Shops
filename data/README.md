# Data files

`stores.enc` is both lists below, encrypted. To update it, put the two CSV files in this folder and run `STORE_PASSWORD='...' node tools/lock-data.mjs`, then commit `stores.enc`. The script leaves out phone numbers. Copies already published stay readable with the password they were locked with.

The app needs two files in this folder. They are not in the repository because it is public and they hold customer details.

- `existing-stores.csv`: `id,name,address,phone,channel,seller,beat,lat,lon,location`
- `new-stores.csv`: `id,name,type,good_for,priority,address,seller,beat,visit_day,stop,lat,lon,check_first`

`priority` is `High` or `Medium`. Leave `lat` and `lon` blank if the map point is unknown: the store still shows under its beat, but not in nearby searches.
