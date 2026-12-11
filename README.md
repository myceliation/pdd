# Coming into the public domain

A page that lists the creators and works entering the public domain on 1 January of a chosen year (2026, 2027 or 2028 by default). It groups them by copyright rule (life + 50, 60, 70, 80, and the United States rule for published works and sound recordings) and by country. Each entry links to Wikidata and Wikipedia.

This is a guide, not legal advice. Rules have exceptions: wartime extensions, anonymous works, unpublished works.

Live page: https://myceliation.github.io/public-domain-day/

## Files

- `index.html`, `style.css`, `app.js`: the page. It loads the static files in `data/`. It makes no calls to Wikidata.
- `tools/build_data.py`: queries the Wikidata SPARQL endpoint and writes `data/*.json`. It uses only the Python standard library.
- `.github/workflows/update-data.yml`: runs the script on 2 December each year. It needs no secrets.

## Rebuild the data

```
python tools/build_data.py        # next year, plus the year before and after
python tools/build_data.py 2030   # centre on 2030
```

To view the page on your own computer, serve the folder (`python -m http.server`) and open http://localhost:8000/. Opening the file directly does not work, because browsers block local file requests.

## Licence

Viral Public License. See `LICENSE`. Wikidata content is CC0.
