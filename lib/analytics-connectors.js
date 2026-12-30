// Generate source scripts, never embed the access token or automatically publish
// data to an external system. The user executes the script in their licensed tool.
export function connectorScripts(origin,id,layout='wide'){
 const base=new URL(origin);if(!['https:','http:'].includes(base.protocol)||! /^[a-f0-9]{24}$/i.test(id)||!['wide','long'].includes(layout))throw Error('Invalid connector configuration');
 const path='/api/integrations/'+id+'/data',url=base.origin+path+'?layout='+layout;
 const py=`import os, json, urllib.request
key = os.environ.get("FIELDSENSE_API_KEY")
if not key:
    raise RuntimeError("Set FIELDSENSE_API_KEY in your local environment before launching this application.")
url = ${JSON.stringify(url)}
# Optional: append &from=YYYY-MM-DD&to=YYYY-MM-DD to the URL.
request = urllib.request.Request(url, headers={"Authorization": "Bearer " + key})
with urllib.request.urlopen(request, timeout=60) as response:
    dataset = json.load(response)
columns, rows = dataset["columns"], dataset["rows"]`;
 const powerbi=`let
    Response = Json.Document(Web.Contents(${JSON.stringify(base.origin)}, [
        RelativePath = "${path.slice(1)}",
        Query = [layout = "${layout}"],
        Headers = [Authorization = "Bearer " & FieldSenseApiKey]
    ])),
    Columns = Response[columns],
    Data = Table.FromRows(Response[rows], List.Transform(Columns, each _[name])),
    Typed = Table.TransformColumnTypes(Data, List.Transform(Columns,
        each {_[name], if _[type] = "number" then type number else type text}))
in
    Typed`;
 const spss=`* FieldSense live pull. Run in IBM SPSS Statistics with Python 3 integration.
BEGIN PROGRAM PYTHON3.
import spss
${py}
# SPSS strings are limited to 32767 bytes; reject oversize instead of truncating.
widths = []
for i, col in enumerate(columns):
    width = 0 if col["type"] == "number" else max([1] + [len(str(row[i] or "").encode("utf-8")) for row in rows])
    if width > 32767:
        raise RuntimeError("Text exceeds SPSS capacity. Select long layout.")
    widths.append(width)
spss.StartDataStep()
try:
    ds = spss.Dataset(name=None)
    dsname = ds.name
    for col, width in zip(columns, widths):
        ds.varlist.append(col["name"], width)
        ds.varlist[col["name"]].label = col["label"][:256]
    for row in rows:
        ds.cases.append([v if widths[i] == 0 else str(v or "") for i, v in enumerate(row)])
finally:
    spss.EndDataStep()
spss.Submit("DATASET ACTIVATE " + dsname + ".")
END PROGRAM.
* Save using File > Save As if a native .sav is needed.
`;
 const stata=`* FieldSense live pull. Stata with configured Python integration.
* Save your current data first. The script refuses to overwrite a nonempty dataset.
python:
from sfi import Data, Missing
${py}
if Data.getVarCount() or Data.getObsTotal():
    raise RuntimeError("Save and clear the current Stata dataset first.")
for col in columns:
    if col["type"] == "number":
        Data.addVarDouble(col["name"])
    else:
        Data.addVarStrL(col["name"])
    Data.setVarLabel(col["name"], col["label"][:80])
if rows:
    Data.addObs(len(rows))
    Data.store(None, None, [[(Missing.getValue() if v is None else v) if columns[i]["type"] == "number" else str(v or "") for i, v in enumerate(row)] for row in rows])
end
* Save using Stata's save command if a native .dta is needed.
`;
 const sheets=`// FieldSense Google Sheets pull. Run from a bound Apps Script project.
 // Set FIELDSENSE_API_KEY in Project Settings > Script properties.
 // Only grant access to authorised analysts; answers may contain personal data.
 function refreshFieldSense() {
   const key = PropertiesService.getScriptProperties().getProperty('FIELDSENSE_API_KEY');
   if (!key) throw new Error('Set FIELDSENSE_API_KEY in script properties');
   const lock = LockService.getScriptLock();
   if (!lock.tryLock(30000)) throw new Error('Refresh already in progress');
   try {
     const r = UrlFetchApp.fetch(${JSON.stringify(url)}, {headers:{Authorization:'Bearer '+key}, muteHttpExceptions:true});
     if (r.getResponseCode() !== 200) throw new Error('FieldSense HTTP '+r.getResponseCode());
     const d = JSON.parse(r.getContentText());
     const safe = v => typeof v === 'string' && /^[=+@\\-\\t\\r]/.test(v) ? "'" + v : v == null ? '' : v;
     const values = [d.columns.map(c=>safe(c.name)), ...d.rows.map(row=>row.map(safe))];
     if (values.some(row=>row.some(v=>typeof v==='string' && v.length>49000))) throw new Error('Cell exceeds spreadsheet capacity');
     const book = SpreadsheetApp.getActiveSpreadsheet();
     const sheet = book.getSheetByName('FieldSense data') || book.insertSheet('FieldSense data');
     const oldRows=sheet.getLastRow(), oldCols=sheet.getLastColumn(), nr=values.length, nc=values[0].length;
     if (nr>sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(),nr-sheet.getMaxRows());
     if (nc>sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(),nc-sheet.getMaxColumns());
     sheet.getRange(1,1,nr,nc).setValues(values);
     if(oldRows>nr)sheet.getRange(nr+1,1,oldRows-nr,Math.max(oldCols,nc)).clearContent();
     if(oldCols>nc)sheet.getRange(1,nc+1,Math.min(oldRows,nr),oldCols-nc).clearContent();
   } finally { lock.releaseLock(); }
 }
 // Optional: create a time-driven trigger for refreshFieldSense in Apps Script.
 `;
 const zapier=`FieldSense authenticated polling setup (Webhooks by Zapier, GET action)
 URL: ${url}
 Header: Authorization: Bearer YOUR_FIELDSENSE_API_KEY
 Use Schedule by Zapier as the trigger, then GET this URL. The JSON response contains columns and rows.
 In wide layout response_id is a stable key; use it to upsert records in the destination, not append every refresh.
 Do not expose the key or enable publication without authorisation. Your Zapier plan must support these steps.
 `;
 const native=`# Run locally: python -m pip install pandas pyreadstat
# Set FIELDSENSE_API_KEY in your shell. Usage:
# python fieldsense-native.py output.sav   OR   python fieldsense-native.py output.dta
# Wide layout only: optional --merge prior.dta keeps prior-only rows, updating matching response_id rows.
import argparse
from pathlib import Path
import pandas as pd
import pyreadstat
${py}
parser = argparse.ArgumentParser()
parser.add_argument("output")
parser.add_argument("--merge")
args = parser.parse_args()
output = Path(args.output)
if output.exists() or output.suffix.lower() not in (".sav", ".dta"):
    raise RuntimeError("Choose a new .sav or .dta output path")
names = [c["name"] for c in columns]
frame = pd.DataFrame(rows, columns=names)
for col in columns:
    if col["type"] == "number":
        frame[col["name"]] = pd.to_numeric(frame[col["name"]], errors="raise").astype(float)
    else:
        frame[col["name"]] = frame[col["name"]].fillna("").astype(str)
if args.merge:
    if ${JSON.stringify(layout)} != "wide" or not args.merge.lower().endswith(".dta"):
        raise RuntimeError("Merge requires wide layout and prior .dta file")
    prior = pd.read_stata(args.merge, convert_categoricals=False)
    if list(prior.columns) != names or prior["response_id"].duplicated().any() or frame["response_id"].duplicated().any():
        raise RuntimeError("Prior schema or response identifiers differ")
    frame = pd.concat([prior[~prior["response_id"].isin(frame["response_id"])], frame], ignore_index=True)
labels = {c["name"]: c["label"][:80] for c in columns}
if output.suffix.lower() == ".sav":
    pyreadstat.write_sav(frame, str(output), column_labels=labels)
else:
    frame.to_stata(str(output), write_index=False, version=118, variable_labels=labels)
`;
 return {powerbi,spss,stata,sheets,zapier,native};
}
