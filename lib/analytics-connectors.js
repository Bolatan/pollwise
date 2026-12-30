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
 return {powerbi,spss,stata};
}
