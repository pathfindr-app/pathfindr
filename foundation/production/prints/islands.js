/* Island editions share one compositor and builder. Geographic data stays separate. */
window.PrintIslands={
 maui:{name:'Maui',subtitle:'MAUI · THE VALLEY ISLE · HAWAIIAN ARCHIPELAGO',theme:'clay',mapTheme:'moss'},
 oahu:{name:'Oʻahu',subtitle:'OʻAHU · THE GATHERING PLACE · HAWAIIAN ARCHIPELAGO',theme:'coastal',mapTheme:'rosewood'},
 kauai:{name:'Kauaʻi',subtitle:'KAUAʻI · THE GARDEN ISLE · HAWAIIAN ARCHIPELAGO',theme:'moss',mapTheme:'clay'},
 hawaii:{name:'Hawaiʻi',subtitle:'HAWAIʻI · THE BIG ISLAND · HAWAIIAN ARCHIPELAGO',theme:'survey',mapTheme:'pacific'},
 molokai:{name:'Molokaʻi',subtitle:'MOLOKAʻI · THE FRIENDLY ISLE · HAWAIIAN ARCHIPELAGO',theme:'linen',mapTheme:'coastal'},
 lanai:{name:'Lānaʻi',subtitle:'LĀNAʻI · THE PINEAPPLE ISLE · HAWAIIAN ARCHIPELAGO',theme:'rosewood',mapTheme:'survey'},
 niihau:{name:'Niʻihau',subtitle:'NIʻIHAU · THE FORBIDDEN ISLE · HAWAIIAN ARCHIPELAGO',theme:'coastal',note:'An island atlas. Places shown do not imply public access.'},
 kahoolawe:{name:'Kahoʻolawe',subtitle:'KAHOʻOLAWE · THE TARGET ISLE · HAWAIIAN ARCHIPELAGO',theme:'clay',note:'An island atlas. Places shown do not imply public access.'},
 ...Object.fromEntries(Object.entries(window.PrintEditionCatalog||{}).filter(([,e])=>e.status==='editor'))
};
