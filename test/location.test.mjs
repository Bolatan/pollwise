import test from 'node:test';
import assert from 'node:assert/strict';
import { nigerianStates, lgasForState, normalizeLga, wardsForLga, interviewLocation, validResearchLocation } from '../lib/nigeria-geography.js';
import { captureGps, validGps, GPS_TIMEOUT_MS } from '../lib/gps.js';

test('nationwide directory has all 774 LGAs and FCT councils, with ward suggestions',()=>{
  const expected = {Abia:17,Adamawa:21,'Akwa Ibom':31,Anambra:21,Bauchi:20,Bayelsa:8,Benue:23,Borno:27,'Cross River':18,Delta:25,Ebonyi:13,Edo:18,Ekiti:16,Enugu:17,Gombe:11,Imo:27,Jigawa:27,Kaduna:23,Kano:44,Katsina:34,Kebbi:21,Kogi:21,Kwara:16,Lagos:20,Nasarawa:13,Niger:25,Ogun:20,Ondo:18,Osun:30,Oyo:33,Plateau:17,Rivers:23,Sokoto:23,Taraba:16,Yobe:17,Zamfara:14,FCT:6};
  assert.equal(nigerianStates.length,37);
  assert.equal(nigerianStates.reduce((n,s)=>n+lgasForState(s).length,0),774);
  for(const [state,count] of Object.entries(expected)){
    const lgas=lgasForState(state);
    assert.equal(lgas.length,count,state);
    assert.equal(new Set(lgas).size,count,state);
    for(const lga of lgas){
      assert.ok(validResearchLocation({state,lga}),state+' / '+lga);
      assert.ok(wardsForLga(state,lga).length>0,state+' / '+lga);
    }
  }
  assert.equal(normalizeLga('Abuja','AMAC'),'Abuja Municipal');
  assert.equal(normalizeLga('Lagos','Ifako/Ijaye'),'Ifako-Ijaiye');
  assert.equal(normalizeLga('Rivers','Obio/Akpor'),'Obio/Akpor');
  assert.equal(validResearchLocation({state:'Rivers',lga:'Ikeja'}),false);
  assert.equal(validResearchLocation({state:'Lagos',lga:'AMAC'}),false);
  assert.deepEqual(lgasForState('Unknown'),[]);
  assert.deepEqual(wardsForLga('Lagos','Unknown'),[]);
});

test('interview location validates new pairs while retaining old offline payloads',()=>{
  assert.deepEqual(interviewLocation({state:'Rivers State',lga:'Obia/Akpor',ward:' Custom ward '}),{state:'Rivers',lga:'Obio/Akpor',ward:'Custom ward'});
  assert.deepEqual(interviewLocation({state:'FCT',lga:'AMAC'}),{state:'FCT',lga:'Abuja Municipal',ward:''});
  assert.deepEqual(interviewLocation({lga:'Old free-text location'}),{lga:'Old free-text location'});
  assert.deepEqual(interviewLocation({}),{lga:''});
  assert.deepEqual(interviewLocation({state:'Kano'}),{state:'Kano',lga:'',ward:''});
  for(const body of [{state:'Unknown'},{state:'Kano',lga:'Ikeja'},{state:1},{state:'Lagos',lga:1},{ward:'Custom'},{state:'Lagos',ward:'Custom'},{state:'Lagos',lga:'Ikeja',ward:[]}]) assert.throws(()=>interviewLocation(body));
});

const coords={latitude:6.5,longitude:3.4,accuracy:25};
test('GPS capture distinguishes insecure, unsupported and denied permission without requesting coordinates',async()=>{
  let calls=0;
  const nav={geolocation:{getCurrentPosition:()=>{calls++;}},permissions:{query:async()=>({state:'denied'})}};
  assert.deepEqual(await captureGps({navigator:nav,secure:false}),{error:'insecure'});
  assert.deepEqual(await captureGps({navigator:{},secure:true}),{error:'unsupported'});
  assert.deepEqual(await captureGps({navigator:nav,secure:true}),{error:'denied'});
  assert.equal(calls,0);
});

test('GPS starts with high accuracy and retries once at standard accuracy',async()=>{
  const options=[],nav={geolocation:{getCurrentPosition:(ok,no,opt)=>{options.push(opt);if(options.length===1)no({code:3});else ok({coords});}}};
  let retries=0;
  assert.deepEqual(await captureGps({navigator:nav,secure:true,onRetry:()=>retries++}),{gps:{lat:6.5,lon:3.4,accuracy:25}});
  assert.equal(retries,1);
  assert.deepEqual(options.map(o=>o.enableHighAccuracy),[true,false]);
  assert.ok(options.every(o=>o.timeout===GPS_TIMEOUT_MS&&o.maximumAge===0));
});

test('denials never retry; transient errors retry at most once',async()=>{
  for(const [code,error,expected] of [[1,'denied',1],[2,'unavailable',2],[3,'timeout',2]]){
    let calls=0;
    const nav={geolocation:{getCurrentPosition:(_,no)=>{calls++;no({code});}},permissions:{query:async()=>{throw Error('not supported');}}};
    assert.deepEqual(await captureGps({navigator:nav,secure:true}),{error});
    assert.equal(calls,expected);
  }
});

test('cancelled request never returns a late fix or starts another attempt',async()=>{
  let active=true,calls=0;
  const nav={geolocation:{getCurrentPosition:(ok)=>{calls++;active=false;ok({coords});}}};
  assert.deepEqual(await captureGps({navigator:nav,secure:true,isCurrent:()=>active}),{cancelled:true});
  assert.equal(calls,1);
  assert.deepEqual(await captureGps({navigator:nav,secure:true,isCurrent:()=>false}),{cancelled:true});
  assert.equal(calls,1);
});

test('GPS validates coordinate bounds and accuracy',()=>{
  assert.equal(validGps({lat:6.5,lon:3.4,accuracy:0}),true);
  for(const gps of [null,{}, {lat:91,lon:3,accuracy:1},{lat:6,lon:181,accuracy:1},{lat:6,lon:3,accuracy:-1},{lat:'6',lon:3,accuracy:1},{lat:6,lon:3,accuracy:Infinity}])assert.equal(validGps(gps),false);
});
