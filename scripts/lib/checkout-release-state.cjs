'use strict';
function verify(state,liveReviewCheckout=false){
 const live=liveReviewCheckout===true;
 if(state.available!==live||state.physical!==live||state.digital!==false||state.canvas!==false)
  throw Error('Print checkout availability does not match the authorized release.');
 if(live&&(!Array.isArray(state.cities)||state.cities.length!==1||state.cities[0]!=='maui'))
  throw Error('This checkout release is limited to Maui.');
 return true;
}
module.exports={verify};
