'use strict';
// The legacy engine also registers a message listener. Replace it after loading
// the kernels. The caller owns cancellation and ends the worker on navigation.
importScripts('pta.js?v=1.7.0','pta-models.js?v=1.7.0','pta-fit.js?v=1.7.0');
self.onmessage=({data})=>{
  try {
    const fit=PTAFit.run(data,progress=>postMessage({progress}));
    postMessage({fit});
  } catch (e) { postMessage({error:e.message||'domain'}); }
};
