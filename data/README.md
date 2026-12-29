# Data files

The app needs two files in this folder. They are not in the repository because it is public and they hold customer details.

- `existing-stores.csv`: `id,name,address,phone,channel,seller,beat,lat,lon,location`
- `new-stores.csv`: `id,name,type,good_for,priority,address,seller,beat,visit_day,stop,lat,lon,check_first`

`priority` is `High` or `Medium`. Leave `lat` and `lon` blank if the map point is unknown: the store still shows under its beat, but not in nearby searches.
