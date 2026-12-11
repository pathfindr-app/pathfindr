/* Editorial Maui atlas. The same entries feed the guide and print builder. */
(function(root){
  const places=[
    {id:'haleakala',label:'Haleakalā Summit',pos:[-156.252652,20.70985],icon:'mountain',region:'Upcountry',description:'At 10,023 feet, Haleakalā’s summit opens onto a broad volcanic basin. Trails cross cinder slopes, and the park road climbs into cool air. Temperatures can fall below freezing. The summit is sacred to Native Hawaiians.',source:'https://www.nps.gov/hale/planyourvisit/summit-district.htm',tip:'Sunrise entry between 3 and 7 a.m. requires a reservation.'},
    {id:'iao',label:'ʻĪao Valley',pos:[-156.5466707,20.8803987],icon:'valley',region:'Central Maui',description:'Green ridges enclose this West Maui valley. A walk leads to views of Kukaʻemoku, the rock formation called ʻĪao Needle. An ethnobotanical loop shows plants brought by Hawaiians. ʻĪao Stream runs through the valley.',source:'https://dlnr.hawaii.gov/dsp/parks/maui/iao-valley-state-monument/',tip:'Check current park access and entry reservations.'},
    {id:'kaanapali',label:'Kāʻanapali Beach',pos:[-156.6947,20.9236],icon:'beach',region:'West Maui',description:'This West Maui shoreline runs from paths to Puʻu Kekaʻa, the lava point at its northern end. A walk connects hotels and public access points. The channel opens toward Lānaʻi and Molokaʻi. Puʻu Kekaʻa is Black Rock.',source:'https://www.gohawaii.com/islands/maui/regions/west-maui/kaanapali-beach'},
    {id:'honolua',label:'Honolua Bay',pos:[-156.639170,21.015240],icon:'bay',region:'West Maui',description:'Honolua Bay lies on Maui’s northwest coast within a Marine Life Conservation District. Its reefs shelter marine life, while winter swells draw experienced surfers. A wooded valley meets the rocky shoreline at the head of the bay.',source:'https://dlnr.hawaii.gov/dar/regulated-areas/honolua-mokuleia-bay-mlcd/'},
    {id:'hookipa',label:'Hoʻokipa Beach',pos:[-156.3605556,20.9366667],icon:'turtle',region:'North Shore',description:'Waves break along this north-shore beach near Pāʻia. Windsurfers use the water, while honu, green sea turtles, often rest on the sand. Watch wildlife from a respectful distance. A lookout above the beach faces the surf.',source:'https://www.mauicounty.gov/facilities/facility/details/hookipabeachpark-169'},
    {id:'road-to-hana',label:'Road to Hāna',pos:[-155.9879846,20.7573988],icon:'road',region:'East Maui',description:'The Hāna Highway winds east from Pāʻia past narrow bridges, rainforest, waterfalls and coastal communities. The marker identifies Hāna town at the eastern end of this drive. Take the route slowly and use legal pullouts. Local traffic also uses the highway.',source:'https://www.gohawaii.com/islands/maui/regions/east-maui/Hana',tip:'Allow a full day, use designated parking, and respect private land.'},
    {id:'waianapanapa',label:'Waiʻānapanapa State Park',pos:[-156.00355,20.78869],icon:'lava',region:'East Maui',description:'Black volcanic sand fills a cove inside Waiʻānapanapa State Park. Lava cliffs, trails and strong surf frame the beach just outside Hāna. The park also has sea arches and a hala grove. A coastal trail follows the shore.',source:'https://dlnr.hawaii.gov/dsp/parks/maui/waianapanapa-state-park/',tip:'Nonresident entry and parking reservations are required.'},
    {id:'wailea',label:'Wailea Beach',pos:[-156.4430594,20.6829994],icon:'beach',region:'South Maui',description:'This South Maui beach sits below the Wailea resort shoreline. A coastal path links beaches, with views west toward Kahoʻolawe and Lānaʻi. Public access reaches the sand between the resorts. The path follows the coast.',source:'https://www.gohawaii.com/islands/maui/regions/south-maui/Wailea'},
    {id:'oneloa',label:'Oneloa Beach',pos:[-156.44729,20.63204],icon:'beach',region:'South Maui',description:'Also called Big Beach, Oneloa stretches across a sweep of golden sand at Mākena State Park. A shorebreak meets the beach below a low volcanic headland. Check the surf before entering the water. Puʻu Olaʻi rises nearby.',source:'https://dlnr.hawaii.gov/dsp/parks/maui/makena-state-park/'},
    {id:'molokini',label:'Molokini',pos:[-156.4967,20.6307],icon:'crater',region:'Offshore',description:'This crescent-shaped volcanic islet rises from the channel off South Maui. Its crater edge shelters reef habitat within a protected marine-life area. Boats approach from Maui, subject to weather and sea conditions.',source:'https://dar.hawaii.gov/know-the-rules/fishing-regulations/non-commercial-managed-areas/marine-life/maui-molokini-shoal-marine-life-conservation-district-mlcd/',tip:'Visit by permitted boat tour; ocean conditions vary.'}
  ];
  // Print copy is edited here alongside the full guide descriptions.
  const printDescriptions={
    haleakala:'Haleakalā means “House of the Sun.” Its 10,023-foot summit overlooks a volcanic basin of cinder cones, sacred to Native Hawaiians.',
    iao:'ʻĪao means “cloud supreme.” Green ridges enclose ʻĪao Stream and Kukaʻemoku, or ʻĪao Needle. Paths pass plants brought here by Hawaiians.',
    kaanapali:'A beach path follows this West Maui shore to Puʻu Kekaʻa, the lava point known as Black Rock. Across the channel lie Lānaʻi and Molokaʻi.',
    honolua:'Winter swells draw surfers to this northwest Maui bay. Its reefs lie within a Marine Life Conservation District, sheltering fish and coral.',
    hookipa:'A surf park on Maui’s north shore, with waves breaking below a coastal lookout. Honu often rest on the sand beside the rocky shoreline.',
    'road-to-hana':'The Hāna Highway winds past rainforest, waterfalls and coastal communities to Hāna town, marked here. Go slowly and use legal pullouts.',
    waianapanapa:'Waiʻānapanapa means “glistening waters.” Paʻiloa’s black sand, lava cliffs, sea arches and hala forest line this coast just outside Hāna.',
    wailea:'A coastal path links Wailea Beach to other South Maui shores. From the sand, the channel opens toward Kahoʻolawe and Lānaʻi.',
    oneloa:'Also called Big Beach, Oneloa sweeps along Mākena State Park below Puʻu Olaʻi. Strong shorebreak can make entering the water dangerous.',
    molokini:'This crescent-shaped islet rises off South Maui. Its crater shelters reef habitat in a protected marine-life area reached by boat.'
  };
  // Location references are distinct from the place-writing references.
  // Beaches and the Hāna road are extended features, so their pins identify
  // a representative point rather than claiming a precise boundary.
  const locationSources={
    haleakala:'https://www.nps.gov/planyourvisit/event-details.htm?id=CEB250B8-A064-5546-8DD53C4AE2B4364E',
    iao:'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/files/Review%20List%20421.pdf',
    kaanapali:'https://pubs.usgs.gov/of/2001/0308/MDATA/Maui_Profiles.pdf',
    honolua:'https://www.mauicounty.gov/documentcenter/view/8198',
    hookipa:'https://www.geonames.org/advanced-search.html?q=Maui+Hawaii&startRow=50',
    'road-to-hana':'https://www.openstreetmap.org/?mlat=20.7573988&mlon=-155.9879846#map=15/20.7574/-155.9880',
    waianapanapa:'https://dlnr.hawaii.gov/dsp/parks/maui/waianapanapa-state-park/',
    wailea:'https://www.geonames.org/advanced-search.html?q=Lahaina%2F&startRow=950',
    oneloa:'https://mapcarta.com/24049164',
    molokini:'https://planning.hawaii.gov/Gis/Download-Gis-Data-Expanded/'
  };
  for(const place of places)place.locationSource=locationSources[place.id];
  root.MauiHighlights={id:'maui-highlights',title:'Maui · Ten Places to Discover',subtitle:'The best of Maui, mapped for you',places,
    markers(ids=places.map(p=>p.id)){return ids.map(id=>places.find(p=>p.id===id)).filter(Boolean).map(p=>({label:p.label,pos:p.pos.slice(),icon:p.icon,description:printDescriptions[p.id],note:'',descriptionSources:[{url:p.source,title:'Place reference'}]}));}};
})(typeof window!=='undefined'?window:this);
