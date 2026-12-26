# Nigeria location directory

The locally bundled location list combines 36 states and the Federal Capital Territory, 774 constitutionally recognised local government areas / FCT area councils and ward-name suggestions for each LGA. It requires no external geography service or API key. Lagos LCDAs are not treated as additional constitutional LGAs. State/LGA names are normalised and common source spelling variants accepted. Ward suggestions are editable rather than enforced because local naming and administrative boundaries can differ. The directory does not supply geographic boundaries, reverse geocoding, or proof of interview location.

## Sources and attribution

* LGA directory: Open Admin Data, Nigeria Administrative Divisions, `data/all-flat.csv` (blob `ccd1248c8f6a90fe0553eb0de8de0abe1bfca345`), https://github.com/open-admin-data/nigeria-administrative-divisions — [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted by extracting names only, correcting selected spelling variants and retaining the application's existing Lagos names.
* Ward suggestions: Temi, Nigeria GeoJSON API, `data/lgas-with-wards.json`, https://github.com/temikeezy/nigeria-geojson-data — MIT. Adapted by extracting names (not coordinates), deduplicating exact names within each LGA and mapping spelling variants to the above directory. These open data sources are not a certification by INEC.

## MIT license (ward data)

MIT License

Copyright (c) 2025 Temi

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
