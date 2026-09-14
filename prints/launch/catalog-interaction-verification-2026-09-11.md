# Shared print-shop interaction verification

Local implementation only; production was not deployed in this task.

Coverage: Maui, Oʻahu, Kauaʻi, Hawaiʻi, Molokaʻi, Lānaʻi, Niʻihau, Kahoʻolawe, and Ibiza; personal atlas and island map; art print, digital artwork, and framed print.

- Browser: all 18 catalog edition URLs expose the expected navigation and neutral gray preview canvas. All 54 edition/format combinations retain that canvas and select the requested format.
- Browser: all nine personal atlases preserve an unfinished memory when opening Your trip and returning to Your Map; each displays the correct live character counter.
- Browser: all 18 edition URLs at 390 × 844 have the neutral canvas and no horizontal page overflow. Entry review with a 216-character unbroken word wraps correctly and activates the near-limit counter.
- Browser: clicking the Oʻahu gallery image opens its matching builder. The Oʻahu artwork finishes rendering. These checks do not measure render latency for every map.
- Shared spelling service: shop quotas and concurrency rejection are temporarily bypassed for spelling and grammar checks. Research and expansion retain their controls. A regression test verifies 32 concurrent spelling/proofreading calls with no shared quota RPC or allowance. Provider output is mocked; live paid provider behavior was not tested.
- Automated: 49 tests passed across print-ai, print-proofreading, and atlas-interview. Modified JavaScript syntax checks passed.

The shared builder retains the earlier 80 ms preview debounce. Mobile and desktop stylesheet overrides were corrected in map-studio.css. No payment configuration or production assets were changed by deployment.
