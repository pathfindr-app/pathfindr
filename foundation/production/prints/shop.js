'use strict';
// Preserve receipt links and previously shared builder URLs.
const incoming=new URLSearchParams(location.search);
if(incoming.has('order'))location.replace('/prints/builder'+location.search);
addEventListener('DOMContentLoaded',()=>{
  if(!window.PrintCampaign)return;
  for(const link of document.querySelectorAll('a[href^="/prints"]'))link.href=window.PrintCampaign.extend(link.getAttribute('href'));
});
