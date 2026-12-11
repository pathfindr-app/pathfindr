'use strict';
// Apply the same scoped integration to the local worktree and the verified live game.
module.exports=function(source){
 const insert=(needle,text)=>{if(source.includes(text))return;if(!source.includes(needle))throw Error('Prepared-map patch missing anchor: '+needle);source=source.replace(needle,needle+text);};
 insert('async function updateChallengeButton() {',"\n    if(window.PathfindrPreparedCatalog){const button=document.getElementById('daily-challenge-btn');if(button){button.disabled=true;button.title='Daily challenge maps are being prepared.';}const description=document.getElementById('challenge-desc');if(description)description.textContent='Map preparation in progress';return;}");
 insert('function startGameWithLocation(location,preparedRoads=null) {','\n    globalThis.window?.PathfindrPreparedCatalog?.frame(location);');
 insert('function initLocationSelector() {','\n    if(window.PathfindrPreparedCatalog)return;');
 insert('function selectLocationMode(mode) {', '\n    if(window.PathfindrPreparedCatalog)return PathfindrPreparedCatalog.select(mode);');
 insert('function getRandomCity(mode) {','\n    if(window.PathfindrPreparedCatalog)return PathfindrPreparedCatalog.pick(mode);');
 insert('async function getRandomCityAsync(mode) {','\n    if(window.PathfindrPreparedCatalog)return PathfindrPreparedCatalog.resolve(PathfindrPreparedCatalog.pick(mode));');
 insert('function getLobbyCityPreparation(){','\n    if(window.PathfindrPreparedCatalog)return PathfindrPreparedCatalog.reserves;');
 insert('async function loadRoadNetwork(location, retryCount = 0, serverIndex = 0, requestId = null) {','\n    if(window.PathfindrPreparedCatalog){await PathfindrPreparedCatalog.resolve(location);const p=window.PathfindrCityPacks[location.packId];GameState.map.setMaxBounds([[p.bounds[0],p.bounds[1]],[p.bounds[2],p.bounds[3]]]);}');
 insert('async function preloadNextCity() {','\n    if(window.PathfindrPreparedCatalog)return; // Next prepared bundle is selected by the reserve loader.');
 insert('async function preloadChallengeCity(challenge) {','\n    if(window.PathfindrPreparedCatalog)return; // Historical challenges need their original snapshot, never a substituted map.');
 insert('async function loadRoadNetworkForContinuous(location) {','\n    if(window.PathfindrPreparedCatalog)return loadRoadNetwork(location);');
 insert('async function navigateToCity(city) {','\n    const preparedCity=window.PathfindrPreparedCatalog?await PathfindrPreparedCatalog.resolve({...city}):null;');
 const locationEnd="        zoom: 15\n    };\n\n    // Update location display";
 if(!source.includes('if(preparedCity)Object.assign(GameState.currentCity,preparedCity);')){if(!source.includes(locationEnd))throw Error('Missing navigate location anchor');source=source.replace(locationEnd,"        zoom: 15\n    };\n    if(preparedCity)Object.assign(GameState.currentCity,preparedCity);\n\n    // Update location display");}
 // Query only the prepared inventory in this rollout, preserving existing search UI/keyboard behavior.
 const from="                const response=await fetch(`${PathfindrConfig.supabase.url}/rest/v1/cities?name=ilike.*${encodeURIComponent(query)}*&limit=6&order=population.desc.nullslast`,{signal:controller.signal,headers:{apikey:PathfindrConfig.supabase.anonKey,Authorization:`Bearer ${PathfindrConfig.supabase.anonKey}`}});\n                if(!response.ok)throw Error('Search failed');\n                const cities=await response.json();";
 const to="                let cities;\n                if(window.PathfindrPreparedCatalog)cities=PathfindrPreparedCatalog.search(query);\n                else {\n"+from.replace('const cities=','cities=')+'\n                }';
 if(!source.includes('cities=PathfindrPreparedCatalog.search(query)')){if(!source.includes(from))throw Error('Missing search anchor');source=source.replace(from,to);}
 source=source.replace('const next={name:city.name,country:', 'const next={...city,name:city.name,country:');
 // Existing package facts guard may already be present in the dirty local worktree.
 if(!source.includes('const packagedFacts='))insert('    async fetchFacts(cityInput) {',"\n        const packagedFacts=globalThis.window?.PathfindrCityPacks?.[cityInput?.packId]?.facts;\n        if(packagedFacts?.length)return packagedFacts.map(f=>typeof f==='string'?f:f.text);");
 source=source.replace('    GameState.currentCity = nextCity;\n    GameState.map.stop();','    GameState.currentCity = nextCity;\n    globalThis.window?.PathfindrPreparedCatalog?.frame(nextCity);\n    GameState.map.stop();');
 // Finish asynchronous graph work before endpoints/input on either old or new runtime.
 source=source.replace('        processRoadData(usedPreloadedData);','        await processRoadData(usedPreloadedData);');
 return source;
};
