/**
 * Map of the Heavens - Esoteric & Astronomical Lexicon
 * ====================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Plain-spoken, rigorously grounded educational copy for celestial astronomy
 * and natal astrology across the Desktop folio, Mobile reading view, and
 * engraved 16x20 poster plate.
 */

import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

export const BODY_MEANINGS = Object.freeze({
  Sun: Object.freeze({
    key: "Sun",
    glyph: "\u2609",
    title: "Sun",
    group: "luminaries",
    shortRole: "Core Vitality & Purpose",
    posterKey: "Core",
    plainIntro:
      "Your Sun sign marks the center of your vitality, willpower, and the steady light you grow into across a lifetime.",
    astronomicalNote:
      "The Sun's apparent longitude along the ecliptic, advancing roughly one degree each day through the twelve zodiac signs.",
    readingLead: "Your core vitality and sense of purpose unfold",
    domainFocus: "In shaping your identity",
    aspectNoun: "core vitality",
  }),
  Moon: Object.freeze({
    key: "Moon",
    glyph: "\u263D",
    title: "Moon",
    group: "luminaries",
    shortRole: "Inner Tide & Instinct",
    posterKey: "Inner",
    plainIntro:
      "Your Moon sign governs emotional rhythm, private memory, and what restores calm when the outer world grows loud.",
    astronomicalNote:
      "The Moon's position along the zodiac band at birth, advancing roughly thirteen degrees each day.",
    readingLead: "Your inner tide and emotional instincts move",
    domainFocus: "In matters of feeling and shelter",
    aspectNoun: "emotional instinct",
  }),
  Ascendant: Object.freeze({
    key: "Ascendant",
    glyph: "ASC",
    title: "Ascendant",
    group: "angles",
    shortRole: "Eastern Horizon",
    posterKey: "Rising",
    plainIntro:
      "Your Ascendant, or Rising sign, shapes your outward bearing, first impressions, and the lens through which you meet new terrain.",
    astronomicalNote:
      "The exact zodiac degree rising over the eastern horizon at your birth minute and birthplace.",
    readingLead: "You cross every threshold and meet the world",
    domainFocus: "As the eastern horizon of your chart",
    aspectNoun: "outward bearing",
  }),
  Midheaven: Object.freeze({
    key: "Midheaven",
    glyph: "MC",
    title: "Midheaven",
    group: "angles",
    shortRole: "Crown & Calling",
    posterKey: "Calling",
    plainIntro:
      "Your Midheaven points to public craft, long-range vocation, and the visible work you build in full view of the world.",
    astronomicalNote:
      "The upper intersection of the ecliptic with your local celestial meridian at the exact minute of birth (distinct from the Nonagesimal, the highest-altitude point of the ecliptic).",
    readingLead: "Your public calling and long-range craft rise",
    domainFocus: "In vocation and public standing",
    aspectNoun: "public calling",
  }),
  Descendant: Object.freeze({
    key: "Descendant",
    glyph: "DSC",
    title: "Descendant",
    group: "angles",
    shortRole: "Western Horizon",
    posterKey: "Partner",
    plainIntro:
      "Your Descendant reflects what you seek in committed partnership and the qualities close allies mirror back to you.",
    astronomicalNote:
      "The zodiac degree setting over the western horizon at birth, directly opposite the Ascendant.",
    readingLead: "In committed bonds, you meet others",
    domainFocus: "Across close partnerships",
    aspectNoun: "relational mirror",
  }),
  ImumCoeli: Object.freeze({
    key: "ImumCoeli",
    glyph: "IC",
    title: "Imum Coeli",
    group: "angles",
    shortRole: "Roots & Sanctuary",
    posterKey: "Roots",
    plainIntro:
      "Your Imum Coeli anchors family lineage, private shelter, and the quiet foundation you return to in order to mend.",
    astronomicalNote:
      "The lower intersection of the ecliptic with your local celestial meridian beneath the horizon at birth, directly opposite the Midheaven.",
    readingLead: "Your private sanctuary and ancestral roots hold steady",
    domainFocus: "At the quiet root of your life",
    aspectNoun: "private foundation",
  }),
  Mercury: Object.freeze({
    key: "Mercury",
    glyph: "\u263F",
    title: "Mercury",
    group: "personal",
    shortRole: "Mind & Voice",
    posterKey: "Mind",
    plainIntro:
      "Mercury describes how you think, gather clues, speak, write, and turn fleeting observations into clear language.",
    astronomicalNote:
      "The innermost planet, orbiting swiftly close to the Sun and never straying more than twenty-eight degrees from it.",
    readingLead: "Your mind, voice, and habit of inquiry move",
    domainFocus: "In thought and conversation",
    aspectNoun: "mental focus",
  }),
  Venus: Object.freeze({
    key: "Venus",
    glyph: "\u2640",
    title: "Venus",
    group: "personal",
    shortRole: "Heart & Desire",
    posterKey: "Heart",
    plainIntro:
      "Venus reveals how you give and receive affection, what kind of beauty arrests your gaze, and what you hold dear.",
    astronomicalNote:
      "Earth's bright inner neighbor, shining as either the Morning Star before dawn or the Evening Star after dusk.",
    readingLead: "Your heart, aesthetic eye, and way of giving affection unfold",
    domainFocus: "In affection, beauty, and value",
    aspectNoun: "affection",
  }),
  Mars: Object.freeze({
    key: "Mars",
    glyph: "\u2642",
    title: "Mars",
    group: "personal",
    shortRole: "Will & Drive",
    posterKey: "Drive",
    plainIntro:
      "Mars governs courage, physical stamina, how you pursue what you want, and how you hold your ground under pressure.",
    astronomicalNote:
      "The red planet orbiting just beyond Earth, completing one circuit of the zodiac roughly every two years.",
    readingLead: "Your will, stamina, and decisive drive act",
    domainFocus: "In action, desire, and resolve",
    aspectNoun: "forward drive",
  }),
  Jupiter: Object.freeze({
    key: "Jupiter",
    glyph: "\u2643",
    title: "Jupiter",
    group: "social",
    shortRole: "Growth & Horizon",
    posterKey: "Horizon",
    plainIntro:
      "Jupiter marks where life widens naturally through curiosity, generosity, fortunate timing, and a larger search for wisdom.",
    astronomicalNote:
      "The largest planet in the solar system, gliding through roughly one zodiac sign each year.",
    readingLead: "Your sense of growth, wisdom, and wider horizon expands",
    domainFocus: "Where life widens and matures",
    aspectNoun: "wider horizon",
  }),
  Saturn: Object.freeze({
    key: "Saturn",
    glyph: "\u2644",
    title: "Saturn",
    group: "social",
    shortRole: "Craft & Structure",
    posterKey: "Craft",
    plainIntro:
      "Saturn shows where patience, discipline, and honest boundaries turn sustained effort into lasting mastery.",
    astronomicalNote:
      "The farthest classical naked-eye planet, completing one ringed revolution around the Sun every twenty-nine and a half years.",
    readingLead: "Your craft, patience, and lasting structure take form",
    domainFocus: "Where discipline matures into mastery",
    aspectNoun: "steady structure",
  }),
  Uranus: Object.freeze({
    key: "Uranus",
    glyph: "\u2645",
    title: "Uranus",
    group: "outer",
    shortRole: "Awakening & Spark",
    posterKey: "Spark",
    plainIntro:
      "Uranus signals where you break stale convention, guard independence, and welcome sudden flashes of original insight.",
    astronomicalNote:
      "A tilted ice giant orbiting far beyond Saturn, remaining in each zodiac sign for roughly seven years.",
    readingLead: "Your spark of independence and original insight emerge",
    domainFocus: "Where convention loosens",
    aspectNoun: "original spark",
  }),
  Neptune: Object.freeze({
    key: "Neptune",
    glyph: "\u2646",
    title: "Neptune",
    group: "outer",
    shortRole: "Dream & Dissolve",
    posterKey: "Dream",
    plainIntro:
      "Neptune softens hard boundaries, opening imagination, deep empathy, artistic longing, and quiet devotion to the unseen.",
    astronomicalNote:
      "The outermost major planet, moving slowly across the sky and spending about fourteen years in each sign.",
    readingLead: "Your imagination, empathy, and attunement to the unseen flow",
    domainFocus: "In art, intuition, and longing",
    aspectNoun: "quiet imagination",
  }),
  Pluto: Object.freeze({
    key: "Pluto",
    glyph: "\u2647",
    title: "Pluto",
    group: "outer",
    shortRole: "Depth & Renewal",
    posterKey: "Depth",
    plainIntro:
      "Pluto points to quiet endurance, honest reckoning, and the slow shedding of outworn forms to begin anew.",
    astronomicalNote:
      "A distant Kuiper Belt world on an elliptical 248-year orbit, marking deep generational undercurrents.",
    readingLead: "Your deepest resilience and capacity for renewal work",
    domainFocus: "Through slow, lasting change",
    aspectNoun: "deep resilience",
  }),
  NorthNode: Object.freeze({
    key: "NorthNode",
    glyph: "\u260A",
    title: "North Node",
    group: "nodes",
    shortRole: "Compass of Growth",
    posterKey: "Growth",
    plainIntro:
      "The North Node points toward unfamiliar skills and experiences that stretch you forward into fuller maturity.",
    astronomicalNote:
      "The ascending intersection where the Moon's tilted orbit crosses northward across the Sun's ecliptic plane.",
    readingLead: "Your compass of growth draws you forward",
    domainFocus: "As a direction to practice over time",
    aspectNoun: "chosen growth",
  }),
  SouthNode: Object.freeze({
    key: "SouthNode",
    glyph: "\u260B",
    title: "South Node",
    group: "nodes",
    shortRole: "Familiar Roots",
    posterKey: "Origin",
    plainIntro:
      "The South Node reflects ingrained talents and well-worn habits that feel effortless yet ask not to keep you standing still.",
    astronomicalNote:
      "The descending point where the Moon's orbit crosses southward across the ecliptic, directly opposite the North Node.",
    readingLead: "Your ingrained talents and familiar habits operate",
    domainFocus: "As an effortless starting point",
    aspectNoun: "familiar instinct",
  }),
});

export const SIGN_MEANINGS = Object.freeze({
  Aries: Object.freeze({
    name: "Aries",
    glyph: "\u2648",
    iauCode: "Ari",
    element: "Fire",
    modality: "Cardinal",
    ruler: "Mars",
    archetype: "The Ram",
    essence: "bold, direct, pioneering",
    plainSummary:
      "Aries initiates with direct heat, favoring decisive first steps, candor, and the courage to begin before certainty arrives.",
    mannerCore: "through direct courage, fresh initiative, and unguarded candor",
    mannerAction: "with brisk heat, decisive momentum, and fearless first steps",
    groupNotes: Object.freeze({
      luminaries: "This Cardinal Fire placement thrives on clean starts and honest self-reliance.",
      angles: "This Cardinal Fire angle meets the world head-on, favoring clear motion over hesitation.",
      personal: "This Cardinal Fire sign favors direct expression and learns fastest through firsthand action.",
      social: "This Cardinal Fire placement grows whenever courage and independent trailblazing lead the way.",
      outer: "This Cardinal Fire signature cuts cleanly through inertia in favor of fresh beginnings.",
      nodes: "This Cardinal Fire current asks for clear initiative and trust in decisive self-direction.",
    }),
  }),
  Taurus: Object.freeze({
    name: "Taurus",
    glyph: "\u2649",
    iauCode: "Tau",
    element: "Earth",
    modality: "Fixed",
    ruler: "Venus",
    archetype: "The Bull",
    essence: "steady, tactile, enduring",
    plainSummary:
      "Taurus builds with patient weight, valuing craftsmanship, sensory richness, loyalty, and anything made to last.",
    mannerCore: "through patient steadiness, sensory richness, and quiet endurance",
    mannerAction: "with deliberate care, tactile devotion, and unhurried resolve",
    groupNotes: Object.freeze({
      luminaries: "This Fixed Earth placement settles deeply into trust, quality, and physical calm.",
      angles: "This Fixed Earth angle anchors life through reliable craft and measured presence.",
      personal: "This Fixed Earth sign prefers durable beauty and steady rhythm over passing noise.",
      social: "This Fixed Earth placement rewards patience, stewardship, and work built to endure.",
      outer: "This Fixed Earth signature reshapes material habits slowly and thoroughly.",
      nodes: "This Fixed Earth current favors grounded simplicity and devotion to what truly sustains you.",
    }),
  }),
  Gemini: Object.freeze({
    name: "Gemini",
    glyph: "\u264A",
    iauCode: "Gem",
    element: "Air",
    modality: "Mutable",
    ruler: "Mercury",
    archetype: "The Twins",
    essence: "curious, articulate, quick-minded",
    plainSummary:
      "Gemini moves through alert curiosity, linking ideas, stories, and perspectives with nimble wit and lively exchange.",
    mannerCore: "through restless curiosity, swift perception, and lively exchange",
    mannerAction: "with nimble wit, keen observation, and agile conversation",
    groupNotes: Object.freeze({
      luminaries: "This Mutable Air placement stays vivid when mind and hands have fresh questions to explore.",
      angles: "This Mutable Air angle opens doors through curiosity, humor, and alert adaptability.",
      personal: "This Mutable Air sign prizes clarity of language and the freedom to hold more than one viewpoint.",
      social: "This Mutable Air placement broadens life through study, dialogue, and nimble connection.",
      outer: "This Mutable Air signature stirs old assumptions through new words and unexpected parallels.",
      nodes: "This Mutable Air current invites lighter curiosity and a willingness to listen before concluding.",
    }),
  }),
  Cancer: Object.freeze({
    name: "Cancer",
    glyph: "\u264B",
    iauCode: "Cnc",
    element: "Water",
    modality: "Cardinal",
    ruler: "Moon",
    archetype: "The Crab",
    essence: "protective, intuitive, devoted",
    plainSummary:
      "Cancer feels deeply and remembers vividly, guarding kin, sanctuary, and the quiet emotional truth beneath surface appearances.",
    mannerCore: "through intuitive care, vivid memory, and fierce devotion to kin",
    mannerAction: "with protective warmth, subtle attunement, and emotional honesty",
    groupNotes: Object.freeze({
      luminaries: "This Cardinal Water placement draws quiet strength from belonging, memory, and trusted shelter.",
      angles: "This Cardinal Water angle moves carefully at first, opening deeply once genuine safety is felt.",
      personal: "This Cardinal Water sign senses unspoken moods quickly and responds with loyal care.",
      social: "This Cardinal Water placement matures by tending people, home, and emotional continuity.",
      outer: "This Cardinal Water signature deepens attachment to lineage, shelter, and inward truth.",
      nodes: "This Cardinal Water current emphasizes tenderness, emotional honesty, and nourishing roots.",
    }),
  }),
  Leo: Object.freeze({
    name: "Leo",
    glyph: "\u264C",
    iauCode: "Leo",
    element: "Fire",
    modality: "Fixed",
    ruler: "Sun",
    archetype: "The Lion",
    essence: "radiant, generous, wholehearted",
    plainSummary:
      "Leo leads with open warmth and creative pride, bringing color, loyalty, and unmistakable presence to whatever it loves.",
    mannerCore: "through generous warmth, creative pride, and unmistakable presence",
    mannerAction: "with wholehearted vigor, bright clarity, and steadfast loyalty",
    groupNotes: Object.freeze({
      luminaries: "This Fixed Fire placement shines brightest when creating freely and standing openly by its convictions.",
      angles: "This Fixed Fire angle carries natural poise and invites warmth wherever it enters.",
      personal: "This Fixed Fire sign asks for sincerity, color, and effort you genuinely stand behind.",
      social: "This Fixed Fire placement brings fortune when confidence and encouragement are shared generously.",
      outer: "This Fixed Fire signature wakes creative courage and authentic self-expression.",
      nodes: "This Fixed Fire current encourages stepping into visible warmth rather than hiding your craft.",
    }),
  }),
  Virgo: Object.freeze({
    name: "Virgo",
    glyph: "\u264D",
    iauCode: "Vir",
    element: "Earth",
    modality: "Mutable",
    ruler: "Mercury",
    archetype: "The Maiden",
    essence: "discerning, practical, attentive",
    plainSummary:
      "Virgo refines what is rough into something useful and true, noticing fine details and serving through careful, steady craft.",
    mannerCore: "through careful discernment, practical grace, and devotion to craft",
    mannerAction: "with observant precision, quiet humility, and steady refinement",
    groupNotes: Object.freeze({
      luminaries: "This Mutable Earth placement finds deep satisfaction in making imperfect things clearer and more humane.",
      angles: "This Mutable Earth angle notices what others overlook and brings calm order to complexity.",
      personal: "This Mutable Earth sign expresses care through attentiveness, clean craft, and useful follow-through.",
      social: "This Mutable Earth placement prospers through skill, daily discipline, and honest craftsmanship.",
      outer: "This Mutable Earth signature gently rearranges habits, tools, and practical systems.",
      nodes: "This Mutable Earth current favors grounded service and calm attention to real details.",
    }),
  }),
  Libra: Object.freeze({
    name: "Libra",
    glyph: "\u264E",
    iauCode: "Lib",
    element: "Air",
    modality: "Cardinal",
    ruler: "Venus",
    archetype: "The Scales",
    essence: "diplomatic, balanced, aesthetic",
    plainSummary:
      "Libra weighs both sides with poise, drawn toward fairness, harmonious form, and thoughtful dialogue between distinct perspectives.",
    mannerCore: "through measured grace, keen proportion, and thoughtful dialogue",
    mannerAction: "with quiet diplomacy, aesthetic clarity, and a steady eye for fairness",
    groupNotes: Object.freeze({
      luminaries: "This Cardinal Air placement feels most settled when relationships and surroundings carry real balance.",
      angles: "This Cardinal Air angle bridges distance with courtesy, taste, and attentive listening.",
      personal: "This Cardinal Air sign seeks mutual respect and weighs choices carefully before committing.",
      social: "This Cardinal Air placement expands through partnership, mediation, and shared artistry.",
      outer: "This Cardinal Air signature tests old agreements in search of truer fairness.",
      nodes: "This Cardinal Air current invites balanced partnership without surrendering your own center.",
    }),
  }),
  Scorpio: Object.freeze({
    name: "Scorpio",
    glyph: "\u264F",
    iauCode: "Sco",
    element: "Water",
    modality: "Fixed",
    ruler: "Pluto",
    traditionalRuler: "Mars",
    archetype: "The Scorpion",
    essence: "perceptive, resolute, intense",
    plainSummary:
      "Scorpio looks past polite surfaces toward underlying truth, bringing fierce loyalty, quiet strategy, and capacity for renewal.",
    mannerCore: "through piercing perception, quiet resolve, and undivided depth",
    mannerAction: "with steady intensity, strategic focus, and unblinking honesty",
    groupNotes: Object.freeze({
      luminaries: "This Fixed Water placement values genuine trust above small talk and endures seasons of deep change.",
      angles: "This Fixed Water angle carries quiet magnetism and reads the undercurrent of any room immediately.",
      personal: "This Fixed Water sign commits completely once trust is earned and prefers depth over surface ease.",
      social: "This Fixed Water placement grows through candor, shared resilience, and fearless inquiry.",
      outer: "This Fixed Water signature clears away what is hollow so truer foundations can hold.",
      nodes: "This Fixed Water current calls for emotional courage and trust in slow transformation.",
    }),
  }),
  Sagittarius: Object.freeze({
    name: "Sagittarius",
    glyph: "\u2650",
    iauCode: "Sgr",
    element: "Fire",
    modality: "Mutable",
    ruler: "Jupiter",
    archetype: "The Archer",
    essence: "expansive, candid, far-seeking",
    plainSummary:
      "Sagittarius aims toward wider horizons, propelled by honesty, philosophical hunger, humor, and the joy of open exploration.",
    mannerCore: "through open candor, wide curiosity, and a restless love of horizon",
    mannerAction: "with buoyant honesty, philosophical reach, and adventurous spirit",
    groupNotes: Object.freeze({
      luminaries: "This Mutable Fire placement needs room to roam, test big ideas, and speak plainly.",
      angles: "This Mutable Fire angle greets life with humor, stride, and an eye fixed on distant terrain.",
      personal: "This Mutable Fire sign looks for the larger meaning behind facts and stays energized by discovery.",
      social: "This Mutable Fire placement flourishes through travel, teaching, and generous perspective.",
      outer: "This Mutable Fire signature widens inherited beliefs and opens new cultural terrain.",
      nodes: "This Mutable Fire current asks you to trust wider horizons over narrow certainty.",
    }),
  }),
  Capricorn: Object.freeze({
    name: "Capricorn",
    glyph: "\u2651",
    iauCode: "Cap",
    element: "Earth",
    modality: "Cardinal",
    ruler: "Saturn",
    archetype: "The Sea-Goat",
    essence: "disciplined, strategic, steadfast",
    plainSummary:
      "Capricorn climbs with measured resolve, turning ambition into durable structure through patience, dry wit, and accountability.",
    mannerCore: "through measured resolve, quiet accountability, and long-range craft",
    mannerAction: "with disciplined focus, dry composure, and durable ambition",
    groupNotes: Object.freeze({
      luminaries: "This Cardinal Earth placement respects honest effort and grows more assured with every passing year.",
      angles: "This Cardinal Earth angle projects quiet authority and builds credibility through steady delivery.",
      personal: "This Cardinal Earth sign measures promises carefully and proves devotion through reliable deeds.",
      social: "This Cardinal Earth placement turns patience and clear structure into lasting public craft.",
      outer: "This Cardinal Earth signature tests institutions and refines long-standing traditions.",
      nodes: "This Cardinal Earth current rewards self-governance, patience, and visible follow-through.",
    }),
  }),
  Aquarius: Object.freeze({
    name: "Aquarius",
    glyph: "\u2652",
    iauCode: "Aqr",
    element: "Air",
    modality: "Fixed",
    ruler: "Uranus",
    traditionalRuler: "Saturn",
    archetype: "The Water-Bearer",
    essence: "independent, inventive, clear-eyed",
    plainSummary:
      "Aquarius stands slightly apart to see the wider pattern, championing original thought, principled friendship, and future-minded craft.",
    mannerCore: "through independent vision, clear-eyed detachment, and inventive thought",
    mannerAction: "with principled originality, wide perspective, and quiet unconventionality",
    groupNotes: Object.freeze({
      luminaries: "This Fixed Air placement prizes intellectual honesty and loyalty to humane, forward-looking ideals.",
      angles: "This Fixed Air angle moves to its own cadence, drawn to fresh patterns and unforced fellowship.",
      personal: "This Fixed Air sign connects best where autonomy, candor, and original ideas are welcomed.",
      social: "This Fixed Air placement builds lasting contribution through community, invention, and clear principles.",
      outer: "This Fixed Air signature overturns outworn habits in favor of freer, wider systems.",
      nodes: "This Fixed Air current invites stepping beyond private habit toward shared, principled fellowship.",
    }),
  }),
  Pisces: Object.freeze({
    name: "Pisces",
    glyph: "\u2653",
    iauCode: "Psc",
    element: "Water",
    modality: "Mutable",
    ruler: "Neptune",
    traditionalRuler: "Jupiter",
    archetype: "The Fishes",
    essence: "empathic, imaginative, porous",
    plainSummary:
      "Pisces perceives through feeling and symbol, carrying gentle compassion, artistic sensitivity, and quiet attunement to subtle currents.",
    mannerCore: "through quiet empathy, fluid imagination, and subtle intuition",
    mannerAction: "with gentle compassion, poetic feeling, and porous sensitivity",
    groupNotes: Object.freeze({
      luminaries: "This Mutable Water placement draws renewal from art, solitude, and unhurried compassion.",
      angles: "This Mutable Water angle absorbs atmosphere keenly and softens sharp edges around it.",
      personal: "This Mutable Water sign understands through resonance, symbol, and quiet kindness.",
      social: "This Mutable Water placement expands through artistry, empathy, and service without vanity.",
      outer: "This Mutable Water signature dissolves rigid borders and deepens collective imagination.",
      nodes: "This Mutable Water current invites trust, quiet surrender, and listening beyond strict calculation.",
    }),
  }),
});

export const HOUSE_MEANINGS = Object.freeze({
  1: Object.freeze({
    number: 1,
    numeral: "I",
    name: "First House \u00b7 Self & Presence",
    sphere: "Self & Presence",
    plainMeaning:
      "Governs physical bearing, instinctive temperament, and how you first enter unfamiliar ground.",
    focusClause:
      "shapes your outward bearing, instinctive reactions, and first steps into new ground",
  }),
  2: Object.freeze({
    number: 2,
    numeral: "II",
    name: "Second House \u00b7 Worth & Substance",
    sphere: "Worth & Substance",
    plainMeaning:
      "Governs material resources, personal values, livelihood, and the tangible things you rely on for steadiness.",
    focusClause:
      "anchors how you build stability, steward resources, and honor what you truly value",
  }),
  3: Object.freeze({
    number: 3,
    numeral: "III",
    name: "Third House \u00b7 Speech & Kin",
    sphere: "Speech & Kin",
    plainMeaning:
      "Governs everyday conversation, learning, writing, siblings, and the familiar streets around you.",
    focusClause:
      "animates everyday conversation, learning, writing, and ties with siblings or neighbors",
  }),
  4: Object.freeze({
    number: 4,
    numeral: "IV",
    name: "Fourth House \u00b7 Home & Lineage",
    sphere: "Home & Lineage",
    plainMeaning:
      "Governs private sanctuary, family memory, ancestry, and the quiet ground beneath your public life.",
    focusClause:
      "roots itself in private sanctuary, family memory, and the quiet foundation beneath public life",
  }),
  5: Object.freeze({
    number: 5,
    numeral: "V",
    name: "Fifth House \u00b7 Play & Creation",
    sphere: "Play & Creation",
    plainMeaning:
      "Governs creative expression, romance, joy, children, and the work you make purely for the love of making.",
    focusClause:
      "pours into creative work, romance, pleasure, and whatever you make for sheer joy",
  }),
  6: Object.freeze({
    number: 6,
    numeral: "VI",
    name: "Sixth House \u00b7 Craft & Daily Ritual",
    sphere: "Craft & Daily Ritual",
    plainMeaning:
      "Governs daily routines, bodily health, practical skill, and the disciplined small habits that keep life running.",
    focusClause:
      "takes form through daily habits, steady craftsmanship, health, and practical devotion",
  }),
  7: Object.freeze({
    number: 7,
    numeral: "VII",
    name: "Seventh House \u00b7 Partnership & Covenant",
    sphere: "Partnership & Covenant",
    plainMeaning:
      "Governs committed one-to-one bonds, marriage, close collaborators, and the open mirrors you meet in others.",
    focusClause:
      "unfolds most vividly through committed one-to-one bonds and close collaborators",
  }),
  8: Object.freeze({
    number: 8,
    numeral: "VIII",
    name: "Eighth House \u00b7 Shared Depth & Thresholds",
    sphere: "Shared Depth & Thresholds",
    plainMeaning:
      "Governs shared resources, deep trust, inheritance, psychological depth, and the quiet passages that remake you.",
    focusClause:
      "works through deep trust, shared resources, and seasons of quiet personal renewal",
  }),
  9: Object.freeze({
    number: 9,
    numeral: "IX",
    name: "Ninth House \u00b7 Voyage & Philosophy",
    sphere: "Voyage & Philosophy",
    plainMeaning:
      "Governs distant travel, higher study, ethics, publishing, and the search for a coherent worldview.",
    focusClause:
      "reaches outward through travel, higher study, ethics, and the search for wider perspective",
  }),
  10: Object.freeze({
    number: 10,
    numeral: "X",
    name: "Tenth House \u00b7 Vocation & Public Crown",
    sphere: "Vocation & Public Crown",
    plainMeaning:
      "Governs calling, public standing, long-term mastery, and the visible work you leave behind.",
    focusClause:
      "rises into public calling, long-range mastery, and the visible mark you leave",
  }),
  11: Object.freeze({
    number: 11,
    numeral: "XI",
    name: "Eleventh House \u00b7 Fellowship & Future",
    sphere: "Fellowship & Future",
    plainMeaning:
      "Governs chosen community, allies, shared ideals, and the long hopes you work toward with others.",
    focusClause:
      "gathers around chosen community, allies, and shared visions of what comes next",
  }),
  12: Object.freeze({
    number: 12,
    numeral: "XII",
    name: "Twelfth House \u00b7 Solitude & Unseen",
    sphere: "Solitude & Unseen",
    plainMeaning:
      "Governs quiet retreat, dreams, hidden patterns, compassion, and restorative time away from the crowd.",
    focusClause:
      "moves inward through quiet retreat, dreams, empathy, and restorative solitude",
  }),
});

export const ASPECT_MEANINGS = Object.freeze({
  Conjunction: Object.freeze({
    name: "Conjunction",
    symbol: "\u260C",
    angleDeg: 0,
    tone: "peak",
    plainTitle: "Merged Force (0\u00b0)",
    plainMeaning:
      "Two bodies stand together in the same slice of sky, blending their qualities into one concentrated current.",
    verbPhrase: "forms a direct 0\u00b0 conjunction with",
    effectClause: "merge into one concentrated current",
  }),
  Opposition: Object.freeze({
    name: "Opposition",
    symbol: "\u260D",
    angleDeg: 180,
    tone: "tension",
    plainTitle: "Mirror & Polarity (180\u00b0)",
    plainMeaning:
      "Two bodies face each other across the full sky, creating vivid contrast that invites balance rather than tug-of-war.",
    verbPhrase: "stands in 180\u00b0 opposition across the sky from",
    effectClause: "face each other as vivid mirrors seeking balance",
  }),
  Trine: Object.freeze({
    name: "Trine",
    symbol: "\u25B3",
    angleDeg: 120,
    tone: "flow",
    plainTitle: "Open Current (120\u00b0)",
    plainMeaning:
      "Two bodies share the same element a third of the sky apart, letting their strengths support one another with natural ease.",
    verbPhrase: "forms a harmonious 120\u00b0 trine to",
    effectClause: "move in easy, natural alignment",
  }),
  Square: Object.freeze({
    name: "Square",
    symbol: "\u25A1",
    angleDeg: 90,
    tone: "pivot",
    plainTitle: "Creative Friction (90\u00b0)",
    plainMeaning:
      "Two bodies meet at a sharp right angle, generating productive pressure that pushes ideas into tangible action.",
    verbPhrase: "meets at a sharp 90\u00b0 square with",
    effectClause: "press against each other in productive friction that calls for action",
  }),
  Sextile: Object.freeze({
    name: "Sextile",
    symbol: "\u26B9",
    angleDeg: 60,
    tone: "open",
    plainTitle: "Kindled Opportunity (60\u00b0)",
    plainMeaning:
      "Two bodies stand sixty degrees apart in compatible elements, offering a quiet opening that rewards deliberate initiative.",
    verbPhrase: "forms a supportive 60\u00b0 sextile to",
    effectClause: "open a quiet doorway that rewards conscious initiative",
  }),
});

export const RETROGRADE_GUIDE = Object.freeze({
  symbol: "\u211E",
  title: "Retrograde Motion",
  astronomy:
    "Planets never reverse their real orbits around the Sun. Retrograde is a line-of-sight illusion as Earth overtakes an outer planet, or an inner planet overtakes Earth, causing it to trace a brief backward loop against the distant stars.",
  esoteric:
    "In a natal chart or passing transit, retrograde marks no misfortune. It turns a planet's current inward, favoring reflection, careful revision, and ripening craft on your own schedule rather than rushing outward.",
  shortNote:
    "Apparent backward arc against the stars; turns a planet's current inward for reflection and deliberate craft.",
});

export const ELEMENT_MEANINGS = Object.freeze({
  Fire: Object.freeze({
    name: "Fire",
    motto: "Spark & Momentum",
    plainMeaning:
      "Fire brings warmth, courage, creative initiative, and the instinct to act from conviction.",
    balancedPhrase: "warmth, candor, and creative initiative",
  }),
  Earth: Object.freeze({
    name: "Earth",
    motto: "Craft & Permanence",
    plainMeaning:
      "Earth grounds vision into tangible form through patience, sensory presence, and steady reliability.",
    balancedPhrase: "patience, practical craft, and lasting stability",
  }),
  Air: Object.freeze({
    name: "Air",
    motto: "Clarity & Exchange",
    plainMeaning:
      "Air brings perspective, curiosity, clear language, and the gift of connecting people and ideas.",
    balancedPhrase: "clarity of mind, curiosity, and thoughtful exchange",
  }),
  Water: Object.freeze({
    name: "Water",
    motto: "Depth & Resonance",
    plainMeaning:
      "Water moves through intuition, memory, empathy, and quiet attunement to unspoken feeling.",
    balancedPhrase: "emotional depth, intuition, and quiet loyalty",
  }),
});

export const UI_LEXICON = Object.freeze({
  modes: Object.freeze({
    local: Object.freeze({
      full: "Today",
      short: "Today",
      subtitle: "The living sky above your horizon",
    }),
    birth: Object.freeze({
      full: "Natal Sky",
      short: "Natal",
      subtitle: "The heavens at the exact minute of birth",
    }),
    outlook: Object.freeze({
      full: "Transits",
      short: "Transits",
      subtitle: "Planetary passages, retrogrades, and returning seasons",
    }),
  }),
  skyVeils: Object.freeze({
    figures: Object.freeze({
      label: "Figures",
      description: "Full engraved constellation figures and star lines",
    }),
    veiled: Object.freeze({
      label: "Veiled",
      description: "Softened mythic figures resting behind the starfield",
    }),
    stars: Object.freeze({
      label: "Pure Stars",
      description: "Unadorned starlight with optional birth & planet markers",
    }),
    planets: Object.freeze({
      label: "Planets",
      description: "Isolate live planets and ecliptic without starfield clutter",
    }),
    focus: Object.freeze({
      label: "Focus",
      description: "Dim background sky and spotlight active reading target & measurements",
    }),
  }),
  chronometer: Object.freeze({
    title: "Celestial Cadence",
    play: "Set the sky in motion",
    pause: "Still the heavens",
    birthPassage: "Watch Six Hours Unfold",
    birthPassageShort: "Six Hours",
    returnToTonight: "Observe Today with Natal Stars",
    returnToTonightShort: "Today with Natal",
    cadenceSpans: Object.freeze({
      daily: "Day",
      weekly: "Seven Days",
      monthly: "Lunar Month",
      yearly: "Solar Year",
    }),
    cadenceSpansCompact: Object.freeze({
      daily: "1 Day",
      weekly: "7 Days",
      monthly: "30 Days",
      yearly: "1 Year",
    }),
  }),
  navigation: Object.freeze({
    folioTrigger: "Menu",
    searchPlaceholder: "Seek a star, planet, or sign...",
    locationTriggerTitle: "Choose where on Earth you stand and sky theme",
    returnToPlate: "Return to the Plate",
    dismissHint: "Touch outside the sheet or press Esc to return",
    fullscreenEnter: "Full Plate",
    fullscreenExit: "Return",
  }),
  margins: Object.freeze({
    fieldStudyHeading: "FIELD STUDY",
    fieldStudyEmpty: "Touch any star, planet, or figure on the plate to gather its notes here.",
    clearStudy: "Clear",
    symbolsHeading: "CELESTIAL KEY",
    insetHeading: "PLATE INSET",
    natalHeading: "NATAL CHART",
    natalOpenAction: "Reading",
    birthInscriptionAction: "Birth Inscription",
    placeAndFinishAction: "Location & Theme",
    natalOverlayAction: "Natal Stars",
    drawerTabs: Object.freeze({
      survey: "Atlas & Key",
      natal: "Natal Reading",
    }),
  }),
  reading: Object.freeze({
    kicker: "NATAL EPHEMERIS & CELESTIAL READING",
    title: "NATAL READING",
    sectionLuminaries: "PRIMARY TRIAD & ANGLES",
    sectionPersonal: "PERSONAL PLANETS",
    sectionSocialOuter: "OUTER SPHERES & LUNAR NODES",
    sectionHouses: "THE TWELVE HOUSES",
    sectionElements: "ELEMENTAL BALANCE",
    sectionBirthForm: "BIRTH INSCRIPTION",
    birthDateLabel: "Date of Birth",
    birthTimeLabel: "Exact Hour & Minute",
    birthPlaceLabel: "Birthplace or Coordinates",
    birthPlacePlaceholder: "City, town, or latitude, longitude...",
    sectionAspectsBirth: "NATAL ASPECTS & RETROGRADES",
    sectionAspectsTonight: "ACTIVE TRANSITS TO YOUR CHART",
    illuminateTriadAction: "Illuminate Triad",
    illuminateAllNatalAction: "Illuminate Full Chart",
    quietBirthAspects: "No tight major natal aspects stand within narrow orb at birth.",
    quietTonightTransits: "A quiet passage in the heavens. No exact major transits press on your natal points today.",
  }),
  placeAndPlate: Object.freeze({
    kicker: "OBSERVATORY & CELESTIAL THEME",
    title: "PLACE & PLATE",
    observerPlaceLabel: "Where on Earth You Stand",
    veilHeading: "CONSTELLATION VEIL",
    highlightHeading: "ILLUMINATE ON PLATE",
    highlightOptions: Object.freeze({
      planets: "Planets",
      retrograde: "Retrograde",
      natal: "Natal",
      all: "All Heavens",
    }),
    finishHeading: "THEME",
    finishes: Object.freeze({
      AHSOKA_HOLO: "Indigo Holo",
      GILDED_OBSIDIAN: "Gilded Obsidian",
      ASA_SMITH_1850: "Archival Rag",
      ROSE_AMETHYST: "Rose Amethyst",
      DUNE_TAROT: "Dune Tarot",
      CELESTIAL_EMERALD: "Celestial Emerald",
      CELESTIAL_SKY: "Archival Sky",
      ARCHIVAL_SUN: "Archival Sun",
    }),
    framingHeading: "FRAMING & PERSPECTIVE",
    framingOptions: Object.freeze({
      plate: "Engraved Plate",
      stage: "Open Vault",
    }),
    projectionOptions: Object.freeze({
      zenith: "Zenith Plate",
      relief: "Oblique Relief",
    }),
  }),
  transits: Object.freeze({
    kicker: "PLANETARY PASSAGES & STATIONS",
    title: "TRANSITS & RETROGRADES",
    emptySummary: "All classical planets move direct across this span.",
  }),
  mobile: Object.freeze({
    cuePrompt: "Read full entry",
    printSeal: "Archival Print Edition",
  }),
  poster: Object.freeze({
    natalHeader: "NATAL CHART",
    natalSubheader: "HEAVENS AT THE MOMENT OF BIRTH",
    glossaryKey:
      "\u2609 Core Vitality \u00b7 \u263D Inner Tide \u00b7 ASC Eastern Horizon \u00b7 MC Calling \u00b7 \u211E Inward Arc",
    glossaryKeyCompact:
      "\u2609 Core \u00b7 \u263D Inner \u00b7 ASC Rising \u00b7 MC Calling \u00b7 \u211E Inward Arc",
    houseKeyNote: "Whole-sign houses count eastward from the Rising sign.",
  }),
});

const BODY_ALIASES = Object.freeze({
  sun: "Sun",
  sol: "Sun",
  moon: "Moon",
  luna: "Moon",
  ascendant: "Ascendant",
  asc: "Ascendant",
  rising: "Ascendant",
  risingsign: "Ascendant",
  midheaven: "Midheaven",
  mc: "Midheaven",
  mediumcoeli: "Midheaven",
  descendant: "Descendant",
  dsc: "Descendant",
  dc: "Descendant",
  imumcoeli: "ImumCoeli",
  ic: "ImumCoeli",
  nadir: "ImumCoeli",
  mercury: "Mercury",
  venus: "Venus",
  mars: "Mars",
  jupiter: "Jupiter",
  saturn: "Saturn",
  uranus: "Uranus",
  neptune: "Neptune",
  pluto: "Pluto",
  northnode: "NorthNode",
  truenode: "NorthNode",
  meannode: "NorthNode",
  rahu: "NorthNode",
  southnode: "SouthNode",
  ketu: "SouthNode",
});

const SIGN_ALIASES = Object.freeze({
  ari: "Aries",
  aries: "Aries",
  tau: "Taurus",
  taurus: "Taurus",
  gem: "Gemini",
  gemini: "Gemini",
  cnc: "Cancer",
  cancer: "Cancer",
  leo: "Leo",
  vir: "Virgo",
  virgo: "Virgo",
  lib: "Libra",
  libra: "Libra",
  sco: "Scorpio",
  scorpio: "Scorpio",
  scorpius: "Scorpio",
  sgr: "Sagittarius",
  sagittarius: "Sagittarius",
  cap: "Capricorn",
  capricorn: "Capricorn",
  capricornus: "Capricorn",
  aqr: "Aquarius",
  aquarius: "Aquarius",
  psc: "Pisces",
  pisces: "Pisces",
});

export function normalizeBodyKey(rawName) {
  if (!rawName) return null;
  const cleaned = String(rawName)
    .replace(/^natal\s+/i, "")
    .replace(/\u211E/g, "")
    .replace(/[^a-zA-Z]/g, "")
    .toLowerCase();
  return BODY_ALIASES[cleaned] || null;
}

export function normalizeSignKey(rawSign) {
  if (!rawSign) return null;
  const cleaned = String(rawSign).replace(/[^a-zA-Z]/g, "").toLowerCase();
  return SIGN_ALIASES[cleaned] || null;
}

export function getBodyMeaning(bodyName) {
  const key = normalizeBodyKey(bodyName);
  return key ? BODY_MEANINGS[key] : null;
}

export function getSignMeaning(signName) {
  const key = normalizeSignKey(signName);
  return key ? SIGN_MEANINGS[key] : null;
}

export function getHouseMeaning(houseNum) {
  const n = toFiniteNumberOrNull(houseNum);
  if (n === null || !Number.isInteger(n) || n < 1 || n > 12) return null;
  return HOUSE_MEANINGS[n] || null;
}

export function getAspectMeaning(aspectName) {
  if (!aspectName) return null;
  const lower = String(aspectName).trim().toLowerCase();
  for (const asp of Object.values(ASPECT_MEANINGS)) {
    if (asp.name.toLowerCase() === lower) return asp;
  }
  return null;
}

/**
 * Produce an immediately readable, non-generic 2-sentence plain-English reading
 * combining any celestial body/angle, zodiac sign, optional house, and retrograde state.
 */
export function describeNatalPlacement({
  bodyName,
  signName,
  degFormatted = "",
  houseNum = null,
  isRetrograde = false,
} = {}) {
  const body = getBodyMeaning(bodyName);
  const sign = getSignMeaning(signName);
  const house = getHouseMeaning(houseNum);

  const displayBody = body ? body.title : String(bodyName || "Placement");
  const displaySign = sign ? sign.name : String(signName || "");
  const rxMark = isRetrograde ? " \u211E" : "";
  const degSuffix = degFormatted ? ` \u00b7 ${degFormatted}` : "";

  const headline = displaySign
    ? `${displayBody}${rxMark} in ${displaySign}${degSuffix}`
    : `${displayBody}${rxMark}${degSuffix}`;

  const roleParts = [];
  if (body) roleParts.push(body.shortRole);
  if (sign) roleParts.push(`${sign.element} \u00b7 ${sign.modality}`);
  if (isRetrograde) roleParts.push("Retrograde");
  const roleCaption = roleParts.join(" \u00b7 ");

  const houseCaption = house ? house.name : "";
  const skyNote = body
    ? (isRetrograde
        ? `${body.astronomicalNote} ${RETROGRADE_GUIDE.shortNote}`
        : body.astronomicalNote)
    : "";

  if (!body || !sign) {
    const fallback = body?.plainIntro || sign?.plainSummary || "";
    return {
      headline,
      roleCaption,
      reading: fallback,
      skyNote,
      houseCaption,
    };
  }

  const useActionManner =
    body.group === "personal" || body.group === "social" || body.group === "outer";
  const manner = useActionManner ? sign.mannerAction : sign.mannerCore;
  const sentence1 = `${body.readingLead} ${manner}.`;

  let sentence2 = "";
  if (house) {
    const houseTitle = house.name.split(" \u00b7 ")[0];
    if (isRetrograde) {
      sentence2 = `In the ${houseTitle} (${house.sphere}), this current turns inward first, ripening on a deliberate cadence as it ${house.focusClause}.`;
    } else {
      sentence2 = `In the ${houseTitle} (${house.sphere}), this energy ${house.focusClause}.`;
    }
  } else if (isRetrograde) {
    sentence2 = `Because ${body.title} was retrograde at birth, ${body.domainFocus.toLowerCase()} this ${sign.modality.toLowerCase()} ${sign.element} current turns inward first, favoring private reflection and deliberate refinement.`;
  } else {
    const groupNote = sign.groupNotes?.[body.group] || sign.plainSummary;
    sentence2 = `${body.domainFocus}, ${groupNote.charAt(0).toLowerCase()}${groupNote.slice(1)}`;
  }

  return {
    headline,
    roleCaption,
    reading: `${sentence1} ${sentence2}`,
    skyNote,
    houseCaption,
  };
}

/**
 * Explain any geometric transit or natal aspect hit in plain, human terms.
 * Accepts hits from `computeDailyNatalBrief()` or `{ bodyA, bodyB, aspectName, orbDeg, isTransit }`.
 */
export function describeNatalAspect(aspectHit) {
  if (!aspectHit || typeof aspectHit !== "object") {
    return {
      headline: "",
      plainExplanation: "",
      aspectTitle: "",
      angleDeg: null,
    };
  }

  // Retrograde alert hit (e.g., from computeDailyNatalBrief)
  if (aspectHit.kind === "natal_retrograde") {
    const planetName = aspectHit.transitPlanet || aspectHit.bodyA || "Planet";
    const body = getBodyMeaning(planetName);
    const title = aspectHit.title || `${planetName} \u211E Retrograde`;
    const domain = body ? body.aspectNoun : "this planet's themes";
    const plainExplanation = `${planetName} appears to trace a backward arc against the stars, turning ${domain} inward for review, unhurried reflection, and quiet refinement.`;
    return {
      headline: title,
      plainExplanation,
      aspectTitle: RETROGRADE_GUIDE.title,
      angleDeg: null,
    };
  }

  const aspect = getAspectMeaning(aspectHit.aspectName || aspectHit.name);
  const rawA = aspectHit.transitPlanet || aspectHit.bodyA || "";
  const rawB = aspectHit.natalLabel || aspectHit.bodyB || "";
  const bodyA = getBodyMeaning(rawA);
  const bodyB = getBodyMeaning(rawB);

  const labelA = bodyA ? bodyA.title : String(rawA || "Planet");
  const isNatalTarget = /^natal\s+/i.test(String(rawB)) || aspectHit.isTransit === true;
  const cleanB = bodyB ? bodyB.title : String(rawB || "Point").replace(/^Natal\s+/i, "");
  const labelB = isNatalTarget ? `your Natal ${cleanB}` : cleanB;

  const sym = aspect?.symbol || aspectHit.aspectSymbol || "\u00b7";
  const headline = aspect
    ? `${labelA} ${sym} ${isNatalTarget ? `Natal ${cleanB}` : cleanB} \u00b7 ${aspect.plainTitle}`
    : (aspectHit.title || `${labelA} ${sym} ${cleanB}`);

  if (!aspect) {
    return {
      headline,
      plainExplanation: aspectHit.detail || "",
      aspectTitle: "",
      angleDeg: null,
    };
  }

  const validOrb = toFiniteNumberOrNull(aspectHit.orbDeg);
  const orbPart = validOrb !== null
    ? ` (${validOrb.toFixed(1)}\u00b0 orb)`
    : "";
  const nounA = bodyA ? bodyA.aspectNoun : labelA.toLowerCase();
  const nounB = bodyB ? bodyB.aspectNoun : cleanB.toLowerCase();
  const capNounA = nounA.charAt(0).toUpperCase() + nounA.slice(1);

  const plainExplanation = `${labelA} ${aspect.verbPhrase} ${labelB}${orbPart}: ${capNounA} and ${nounB} ${aspect.effectClause}.`;

  return {
    headline,
    plainExplanation,
    aspectTitle: aspect.plainTitle,
    angleDeg: aspect.angleDeg,
  };
}

/**
 * Summarize the Fire / Earth / Air / Water elemental balance of a natal chart.
 * Accepts an array of placement objects (`{ sign }` or `{ signName }` or `{ element }`)
 * or a full `natalChart` object from `computeBirthChart()`.
 */
export function describeElementBalance(placementsInput) {
  const counts = { Fire: 0, Earth: 0, Air: 0, Water: 0 };

  let list = [];
  if (Array.isArray(placementsInput)) {
    list = placementsInput;
  } else if (placementsInput && typeof placementsInput === "object") {
    const seenKeys = new Set();
    if (Array.isArray(placementsInput.placements)) {
      for (const p of placementsInput.placements) {
        if (!p) continue;
        const k = normalizeBodyKey(p.name);
        if (k) seenKeys.add(k);
        list.push(p);
      }
    }
    if (placementsInput.sunSign && !seenKeys.has("Sun")) {
      list.push({ name: "Sun", sign: placementsInput.sunSign.name });
    }
    if (placementsInput.moonSign && !seenKeys.has("Moon")) {
      list.push({ name: "Moon", sign: placementsInput.moonSign.name });
    }
    const isTimeUnknown = Boolean(placementsInput.timeUnknown || placementsInput.profile?.timeUnknown);
    if (!isTimeUnknown && placementsInput.risingSign && !seenKeys.has("Ascendant")) {
      list.push({ name: "Ascendant", sign: placementsInput.risingSign.name });
    }
    if (!isTimeUnknown && placementsInput.mcSign && !seenKeys.has("Midheaven")) {
      list.push({ name: "Midheaven", sign: placementsInput.mcSign.name });
    }
  }

  for (const item of list) {
    if (!item) continue;
    let el = item.element;
    if (!el || !(el in counts)) {
      const sign = getSignMeaning(item.sign || item.signName || item.name);
      el = sign?.element;
    }
    if (el && el in counts) {
      counts[el] += 1;
    }
  }

  const entries = Object.entries(counts);
  const total = entries.reduce((acc, [, n]) => acc + n, 0);

  if (total === 0) {
    return {
      counts,
      dominant: "Balanced",
      summary: "Elemental distribution awaits planetary placements.",
    };
  }

  const maxCount = Math.max(...entries.map(([, n]) => n));
  const leaders = entries.filter(([, n]) => n === maxCount).map(([k]) => k);
  const missing = entries.filter(([, n]) => n === 0).map(([k]) => k);

  let dominant = leaders[0];
  let summary = "";

  if (leaders.length === 1) {
    const leadMeta = ELEMENT_MEANINGS[leaders[0]];
    const secondEntries = entries
      .filter(([k, n]) => k !== leaders[0] && n > 0)
      .sort((a, b) => b[1] - a[1]);
    const secondary = secondEntries[0]?.[0] || null;
    if (secondary && counts[secondary] >= Math.max(2, maxCount - 1)) {
      const secMeta = ELEMENT_MEANINGS[secondary];
      summary = `${leaders[0]} leads your chart (${counts[leaders[0]]} placements), paired with ${secondary} (${counts[secondary]}), blending ${leadMeta.balancedPhrase} with ${secMeta.balancedPhrase}.`;
    } else if (missing.length === 1) {
      summary = `${leaders[0]} anchors your chart (${counts[leaders[0]]} of ${total} placements), bringing ${leadMeta.balancedPhrase}, while ${missing[0]} invites conscious cultivation over time.`;
    } else {
      summary = `${leaders[0]} leads your chart (${counts[leaders[0]]} of ${total} placements), lending steady ${leadMeta.balancedPhrase}.`;
    }
  } else if (leaders.length === 2) {
    dominant = `${leaders[0]} & ${leaders[1]}`;
    const m1 = ELEMENT_MEANINGS[leaders[0]];
    const m2 = ELEMENT_MEANINGS[leaders[1]];
    summary = `${leaders[0]} and ${leaders[1]} share equal weight (${maxCount} each), pairing ${m1.balancedPhrase} with ${m2.balancedPhrase}.`;
  } else {
    dominant = "Balanced";
    summary = "Your chart spreads evenly across the four elements, drawing steadily on intuition, intellect, craft, and initiative alike.";
  }

  return {
    counts,
    dominant,
    summary,
  };
}

/**
 * Format concise, fine-lettered engraved copy for the 16x20 poster's Natal Chart cartouche
 * so someone viewing a printed poster understands every glyph and placement at a glance.
 */
export function formatPosterNatalCopy(natalChart) {
  if (!natalChart) return null;

  const fmtDegShort = (z) => {
    if (!z) return "";
    if (z.degFormatted) return z.degFormatted.split("\u00b0")[0] + "\u00b0";
    const degVal = toFiniteNumberOrNull(z.degInSign);
    if (degVal !== null) return `${Math.floor(degVal)}\u00b0`;
    return "";
  };

  const fmtSignShort = (signName) => {
    const meta = getSignMeaning(signName);
    if (meta?.iauCode) return meta.iauCode;
    return String(signName || "").slice(0, 3);
  };

  const isTimeUnknown = Boolean(natalChart.timeUnknown || natalChart.profile?.timeUnknown);

  // Optional formatted birth epoch line if profile metadata is attached
  let birthLine = "";
  if (natalChart.profile?.dateStr) {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const [yStr, mStr, dStr] = String(natalChart.profile.dateStr).split("-");
    const mIdx = Math.max(0, Math.min(11, (parseInt(mStr, 10) || 1) - 1));
    const dayNum = parseInt(dStr, 10) || 1;
    const hhmm = String(natalChart.profile.timeStr || "12:00").slice(0, 5);
    const tz = natalChart.profile.tzLabel || "UTC";
    const timePart = isTimeUnknown ? "Noon Chart" : `${hhmm} ${tz}`;
    const cityShort = String(natalChart.profile.label || natalChart.profile.locationName || "")
      .split(",")[0]
      .trim();
    birthLine = `${months[mIdx]} ${dayNum}, ${yStr} \u00b7 ${timePart}${cityShort ? ` \u00b7 ${cityShort}` : ""}`;
  }

  // Primary Triad line (Sun, Moon, Rising — concise so it stays >= 10.1 pt / 3.55 mm inside 196 mm!)
  const triadItems = [];
  if (natalChart.sunSign) {
    triadItems.push(
      `${BODY_MEANINGS.Sun.glyph} ${BODY_MEANINGS.Sun.posterKey} ${natalChart.sunSign.name} ${fmtDegShort(natalChart.sunSign)}`
    );
  }
  if (natalChart.moonSign) {
    triadItems.push(
      `${BODY_MEANINGS.Moon.glyph} ${BODY_MEANINGS.Moon.posterKey} ${natalChart.moonSign.name} ${fmtDegShort(natalChart.moonSign)}`
    );
  }
  if (!isTimeUnknown && natalChart.risingSign) {
    triadItems.push(
      `${BODY_MEANINGS.Ascendant.glyph} ${BODY_MEANINGS.Ascendant.posterKey} ${natalChart.risingSign.name} ${fmtDegShort(natalChart.risingSign)}`
    );
  }

  const placements = Array.isArray(natalChart.placements) ? natalChart.placements : [];
  const personalOrder = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  const outerOrder = ["Uranus", "Neptune", "Pluto"];

  const fmtPersonalEntry = (p) => {
    const meta = getBodyMeaning(p.name);
    const sign = getSignMeaning(p.sign);
    const glyph = meta?.glyph || p.symbol || "";
    const role = meta?.posterKey || p.name;
    const signLabel = sign?.name || String(p.sign || "");
    const rx = p.isRetrograde ? " \u211E" : "";
    return `${glyph} ${role} ${signLabel}${rx}`;
  };

  const fmtOuterEntry = (p) => {
    const meta = getBodyMeaning(p.name);
    const glyph = meta?.glyph || p.symbol || "";
    const role = meta?.posterKey || p.name;
    const signShort = fmtSignShort(p.sign);
    const rx = p.isRetrograde ? " \u211E" : "";
    return `${glyph} ${role} ${signShort}${rx}`;
  };

  const planetsLine = personalOrder
    .map((name) => placements.find((p) => normalizeBodyKey(p.name) === name))
    .filter(Boolean)
    .map(fmtPersonalEntry)
    .join(" \u00b7 ");

  const outerItems = outerOrder
    .map((name) => placements.find((p) => normalizeBodyKey(p.name) === name))
    .filter(Boolean)
    .map(fmtOuterEntry);

  // Read North Node & Midheaven directly from top-level natalChart (never silently dropped!)
  const northNode = natalChart.northNodeSign || natalChart.meanNorthNodeSign || null;
  if (northNode?.name) {
    outerItems.push(
      `${BODY_MEANINGS.NorthNode.glyph} ${BODY_MEANINGS.NorthNode.posterKey} ${fmtSignShort(northNode.name)}`
    );
  }
  if (!isTimeUnknown && natalChart.mcSign?.name) {
    outerItems.push(
      `${BODY_MEANINGS.Midheaven.glyph} ${BODY_MEANINGS.Midheaven.posterKey} ${natalChart.mcSign.name}`
    );
  }
  const outerLine = outerItems.join(" \u00b7 ");

  const elem = describeElementBalance(natalChart);
  const firstHouseSign = isTimeUnknown ? "" : (natalChart.houses?.[0]?.sign || natalChart.risingSign?.name || "");
  const elementLine = `Fire ${elem.counts.Fire} \u00b7 Earth ${elem.counts.Earth} \u00b7 Air ${elem.counts.Air} \u00b7 Water ${elem.counts.Water}`;
  const housesParts = [];
  if (firstHouseSign) housesParts.push(`1st House ${firstHouseSign}`);
  housesParts.push(elementLine);
  housesParts.push("\u211E Inward Arc");
  const housesLine = housesParts.join(" \u00b7 ");

  const bigThreeLine = triadItems.join(" \u00b7 ");

  return {
    header: UI_LEXICON.poster.natalHeader,
    subheader: UI_LEXICON.poster.natalSubheader,
    birthLine,
    bigThreeLine,
    triadLine: bigThreeLine,
    planetsLine,
    personalLine: planetsLine,
    outerLine,
    housesLine,
    elementLine,
    southNodeSign: natalChart.southNodeSign?.name || "",
    descendantSign: isTimeUnknown ? "" : (natalChart.descendantSign?.name || ""),
    icSign: isTimeUnknown ? "" : (natalChart.icSign?.name || ""),
  };
}
