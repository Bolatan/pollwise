export const GPS_TIMEOUT_MS = 30000;
export const GPS_ERRORS = {
  insecure: 'GPS requires a secure HTTPS connection. Select your location manually instead.',
  unsupported: 'This browser does not support GPS capture. Select your location manually instead.',
  denied: 'Location permission is blocked. Allow location in your browser and device settings, then retry, or continue with manual location.',
  timeout: 'GPS timed out. Move to an open area or enable device location, then retry or continue manually.',
  unavailable: 'Your device could not determine a location. Check location services, retry or continue manually.'
};

const position = (geo, highAccuracy) => new Promise((resolve,reject) => {
  // Also bound browsers which fail to invoke a callback promptly.
  const timer = setTimeout(()=>reject({code:3}), GPS_TIMEOUT_MS);
  const done = fn => value => { clearTimeout(timer); fn(value); };
  try {
    geo.getCurrentPosition(done(resolve),done(reject),{enableHighAccuracy:highAccuracy,timeout:GPS_TIMEOUT_MS,maximumAge:0});
  } catch(e) { done(reject)(e); }
});

export const validGps = gps => Boolean(gps && Number.isFinite(gps.lat) && Math.abs(gps.lat)<=90 &&
  Number.isFinite(gps.lon) && Math.abs(gps.lon)<=180 && Number.isFinite(gps.accuracy) && gps.accuracy>=0);

export async function captureGps({ navigator: nav, secure, isCurrent=()=>true, onRetry=()=>{} }) {
  if (!secure) return {error:'insecure'};
  if (!nav?.geolocation?.getCurrentPosition) return {error:'unsupported'};
  if (!isCurrent()) return {cancelled:true};
  try {
    const permission = await nav.permissions?.query({name:'geolocation'});
    if (!isCurrent()) return {cancelled:true};
    if (permission?.state === 'denied') return {error:'denied'};
  } catch { /* Permissions API is optional; use geolocation callbacks. */ }
  for (let attempt=0; attempt<2; attempt++) {
    if (!isCurrent()) return {cancelled:true};
    try {
      const p=await position(nav.geolocation,attempt===0);
      if (!isCurrent()) return {cancelled:true};
      const gps={lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy};
      if (validGps(gps)) return {gps};
      throw {code:2};
    } catch(e) {
      if (!isCurrent()) return {cancelled:true};
      if (e?.code===1) return {error:'denied'};
      if (attempt===1) return {error:e?.code===3?'timeout':'unavailable'};
      onRetry();
    }
  }
}
