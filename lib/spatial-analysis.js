// WGS84 longitude/latitude, bounded area queries, no raw respondent points returned.
const coord=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;
const radians=n=>n*Math.PI/180;
export function distanceKm(a,b){const dLat=radians(b[1]-a[1]),dLon=radians(b[0]-a[0]);const h=Math.sin(dLat/2)**2+Math.cos(radians(a[1]))*Math.cos(radians(b[1]))*Math.sin(dLon/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));}
function insideRing(point,ring){let hit=false;const [x,y]=point;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
 const [a,b]=ring[i],[c,d]=ring[j],cross=(x-a)*(d-b)-(y-b)*(c-a);
 if(Math.abs(cross)<1e-10&&x>=Math.min(a,c)&&x<=Math.max(a,c)&&y>=Math.min(b,d)&&y<=Math.max(b,d))return true;
 if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
 }return hit;}
export function parseSpatialQuery(input){
 const resolution=Number(input.resolution??.25);if(![.1,.25,1].includes(resolution))throw Error('Invalid grid resolution');
 if(input.mode==='radius'){if(!coord(input.center)||!Number.isFinite(input.radius)||input.radius<=0||input.radius>2000)throw Error('Radius must be 0–2,000 km with valid centre');return {mode:'radius',center:input.center,radius:input.radius,resolution};}
 if(input.mode==='polygon'){
  const g=input.geometry;const polygons=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:null;
  if(!Array.isArray(polygons)||!polygons.length||polygons.length>50)throw Error('Provide Polygon or MultiPolygon GeoJSON geometry');
  let n=0;for(const p of polygons){if(!Array.isArray(p)||!p.length||p.length>20)throw Error('Invalid polygon');for(const ring of p){if(!Array.isArray(ring)||ring.length<4||ring.some(x=>!coord(x))||JSON.stringify(ring[0])!==JSON.stringify(ring.at(-1)))throw Error('Polygon rings must be closed longitude/latitude coordinates');n+=ring.length;if(n>2000||Math.max(...ring.map(x=>x[0]))-Math.min(...ring.map(x=>x[0]))>180)throw Error('Maximum 2,000 vertices; antimeridian polygons unsupported');}}
  return {mode:'polygon',polygons,resolution};
 }
 if(input.mode==='all')return {mode:'all',resolution};
 throw Error('Select a spatial query mode');
}
export function spatialSummary(rows,query){
 const bins=new Map();let eligible=0,matched=0,totalAccuracy=0;
 for(const r of rows){if(r.consent!==true||r.gpsConsent!==true||r.qaStatus&&r.qaStatus!=='approved'||!r.gps)continue;const p=[r.gps.lon,r.gps.lat];if(!coord(p)||!Number.isFinite(r.gps.accuracy)||r.gps.accuracy<0)continue;eligible++;
 const inside=query.mode==='all'||query.mode==='radius'&&distanceKm(p,query.center)<=query.radius||query.mode==='polygon'&&query.polygons.some(rings=>insideRing(p,rings[0])&&!rings.slice(1).some(ring=>insideRing(p,ring)));
 if(!inside)continue;matched++;totalAccuracy+=r.gps.accuracy;const step=query.resolution;const x=Math.min(180-step,Math.floor(p[0]/step)*step),y=Math.min(90-step,Math.floor(p[1]/step)*step),key=x.toFixed(4)+','+y.toFixed(4);const b=bins.get(key)||{lon:x+step/2,lat:y+step/2,count:0};b.count++;bins.set(key,b);
 }
 return {eligible,matched,meanAccuracy:matched?Math.round(totalAccuracy/matched):null,cells:[...bins.values()],resolution:query.resolution};
}
// Multi-feature administrative layers, with an explicit overlap count.
// All output remains aggregate; no source coordinates/identifiers are returned.
export function parseBoundaryLayer(input){
 if(input?.type!=='FeatureCollection'||!Array.isArray(input.features)||!input.features.length||input.features.length>100)throw Error('Upload a FeatureCollection with 1–100 polygons');
 let vertices=0;const names=new Set();
 return input.features.map((f,i)=>{
  const name=String(f.properties?.name||f.properties?.NAME||'Area '+(i+1)).trim();
  if(!name||name.length>100||names.has(name))throw Error('Boundary names must be unique and at most 100 characters');names.add(name);
  const parsed=parseSpatialQuery({mode:'polygon',geometry:f.geometry,resolution:.25});
  for(const polygon of parsed.polygons)for(const ring of polygon)vertices+=ring.length;
  if(vertices>10000)throw Error('Layer exceeds 10,000 vertices');
  return {name,polygons:parsed.polygons};
 });
}
export function boundaryJoin(rows,layer){
 const areas=layer.map(a=>({name:a.name,count:0})),bounds=layer.map(a=>a.polygons.map(rings=>{const r=rings[0];return [Math.min(...r.map(x=>x[0])),Math.min(...r.map(x=>x[1])),Math.max(...r.map(x=>x[0])),Math.max(...r.map(x=>x[1]))];}));let eligible=0,unmatched=0,overlap=0;
 for(const r of rows){
  if(r.consent!==true||r.gpsConsent!==true||r.qaStatus&&r.qaStatus!=='approved'||!r.gps)continue;
  const p=[r.gps.lon,r.gps.lat];if(!coord(p)||!Number.isFinite(r.gps.accuracy)||r.gps.accuracy<0)continue;eligible++;
  let matches=0;layer.forEach((a,i)=>{if(a.polygons.some((rings,j)=>{const b=bounds[i][j];return p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3]&&insideRing(p,rings[0])&&!rings.slice(1).some(ring=>insideRing(p,ring));})){areas[i].count++;matches++;}});
  if(!matches)unmatched++;if(matches>1)overlap++;
 }
 return {eligible,unmatched,overlap,areas};
}
export function boundaryExtent(layer){
 let west=180,east=-180,south=90,north=-90;
 for(const a of layer)for(const p of a.polygons)for(const r of p)for(const [x,y] of r){west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);}
 const padX=Math.max(.01,(east-west)*.08),padY=Math.max(.01,(north-south)*.08);
 return [west-padX,south-padY,east+padX,north+padY];
}
// Rebin existing privacy-preserving density cells; never fetch raw points.
export function aggregateDensity(cells,step){
 if(![.25,.5,1,2,5].includes(step))throw Error('Invalid cluster size');
 const groups=new Map();
 for(const c of cells){if(!coord([c.lon,c.lat])||!Number.isFinite(c.count)||c.count<0)continue;
  const x=Math.min(180-step,Math.floor(c.lon/step)*step),y=Math.min(90-step,Math.floor(c.lat/step)*step),key=x.toFixed(4)+','+y.toFixed(4),g=groups.get(key)||{lon:x+step/2,lat:y+step/2,count:0};
  g.count+=c.count;groups.set(key,g);
 }
 return [...groups.values()];
}
