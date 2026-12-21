/**
 * Map of the Heavens — Historical & Cross-Cultural Constellation Lore
 * ====================================================================
 * Authentic astronomical & cultural names across Babylonian (MUL.APIN),
 * Classical Greek (Ptolemy's Almagest), Arabic, Hawaiian/Polynesian navigation,
 * Chinese, Vedic, and early-modern European star atlases (Bayer 1603, Lacaille 1756).
 */

export const CONSTELLATION_LORE = Object.freeze({
  Ari: {
    meaning: "The Ram",
    era: "Babylonian / Ptolemaic (c. 1000 BCE)",
    names: [
      { culture: "Babylonian", name: "MUL.LU.HUN.GA (The Agrarian Worker)" },
      { culture: "Greek", name: "Krios (The Golden-Fleeced Ram)" },
      { culture: "Arabic", name: "Al-Hamal (The Sheep)" },
      { culture: "Vedic", name: "Mesha" },
    ],
    note: "Marked the vernal equinox point in classical antiquity, giving its name to the First Point of Aries.",
  },
  Tau: {
    meaning: "The Bull",
    era: "Bronze Age / Paleolithic",
    names: [
      { culture: "Babylonian", name: "GU4.AN.NA (The Bull of Heaven)" },
      { culture: "Greek", name: "Tauros" },
      { culture: "Arabic", name: "Al-Thawr" },
      { culture: "Hawaiian", name: "Makali\u02BBi (Pleiades cluster)" },
    ],
    note: "Home to the Pleiades and Hyades open clusters; one of humanity's oldest recorded sky figures.",
  },
  Gem: {
    meaning: "The Twins",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "MA\u0160.TAB.BA.GAL.GAL (The Great Twins)" },
      { culture: "Greek", name: "Didymoi (Castor & Pollux)" },
      { culture: "Arabic", name: "Al-Jawza\u02BC / Al-Taw\u02BCaman" },
      { culture: "Hawaiian", name: "N\u0101n\u0101mua & N\u0101n\u0101hope (Castor & Pollux)" },
      { culture: "Vedic", name: "Mithuna" },
    ],
    note: "Anchored by the twin beacon stars Castor and Pollux, used by ancient mariners and Polynesian wayfinders.",
  },
  Cnc: {
    meaning: "The Crab",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "AL.LUL (The Crayfish)" },
      { culture: "Greek", name: "Karkinos" },
      { culture: "Arabic", name: "Al-Sarat\u0101n" },
      { culture: "Egyptian", name: "Khepri (The Scarab)" },
    ],
    note: "Hosted the northern summer solstice in antiquity, naming the Tropic of Cancer; holds the Beehive Cluster (M44).",
  },
  Leo: {
    meaning: "The Lion",
    era: "Mesopotamian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "UR.GU.LA (The Great Lion)" },
      { culture: "Greek", name: "Le\u014dn (Nemean Lion)" },
      { culture: "Arabic", name: "Al-Asad" },
      { culture: "Persian", name: "Sh\u012br" },
      { culture: "Vedic", name: "Simha" },
    ],
    note: "Crowned by the sickle asterism and Regulus ('Little King'), one of the four Royal Stars of ancient Persia.",
  },
  Vir: {
    meaning: "The Maiden",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "AB.SIN (The Furrow)" },
      { culture: "Greek", name: "Parthenos (Astraea / Demeter)" },
      { culture: "Arabic", name: "Al-\u02BFAdhr\u0101\u02BC / Al-Sunbula (The Ear of Grain)" },
      { culture: "Vedic", name: "Kanya" },
    ],
    note: "The second-largest constellation in the sky, anchored by blue-white Spica ('ear of wheat') along the ecliptic.",
  },
  Lib: {
    meaning: "The Scales",
    era: "Babylonian / Roman",
    names: [
      { culture: "Babylonian", name: "ZI.BA.AN.NA (Scales of Heaven)" },
      { culture: "Greek", name: "Ch\u0113lai (The Claws of the Scorpion)" },
      { culture: "Arabic", name: "Al-M\u012bz\u0101n" },
      { culture: "Vedic", name: "Tula" },
    ],
    note: "The only inanimate zodiac figure, symbolizing equinox balance; its main stars still carry Arabic 'claw' names.",
  },
  Sco: {
    meaning: "The Scorpion",
    era: "Babylonian / Polynesian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "G\u00cdR.TAB (The Scorpion)" },
      { culture: "Hawaiian", name: "Ka Makau Nui o M\u0101ui (M\u0101ui's Great Fishhook)" },
      { culture: "Greek", name: "Skorpios" },
      { culture: "Arabic", name: "Al-\u02BFAqrab" },
      { culture: "Chinese", name: "Azure Dragon of the East (Heart & Tail)" },
    ],
    note: "Blazes with red supergiant Antares ('rival of Mars') beside the dense core of the southern Milky Way.",
  },
  Sgr: {
    meaning: "The Archer",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "PA.BIL.SAG (The Overseer)" },
      { culture: "Greek", name: "Toxot\u0113s" },
      { culture: "Arabic", name: "Al-Qaws (The Bow)" },
      { culture: "Vedic", name: "Dhanus" },
    ],
    note: "Points directly toward the Galactic Center of the Milky Way, rich with nebulae and globular clusters.",
  },
  Cap: {
    meaning: "The Sea-Goat",
    era: "Sumerian / Babylonian",
    names: [
      { culture: "Babylonian", name: "SUHUR.M\u00c1\u0160 (The Goat-Fish of Enki)" },
      { culture: "Greek", name: "Aigoker\u014ds" },
      { culture: "Arabic", name: "Al-Jady" },
      { culture: "Vedic", name: "Makara" },
    ],
    note: "Marked the Northern winter (Southern summer) solstice in classical times, lending its name to the Tropic of Capricorn.",
  },
  Aqr: {
    meaning: "The Water-Bearer",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "GU.LA (The Great One / Ea)" },
      { culture: "Greek", name: "Hydrochoos" },
      { culture: "Arabic", name: "S\u0101kib al-M\u0101\u02BC (The Water Pourer)" },
      { culture: "Vedic", name: "Kumbha" },
    ],
    note: "Part of the ancient 'Celestial Sea' alongside Pisces, Cetus, and Eridanus.",
  },
  Psc: {
    meaning: "The Fishes",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "KUN.ME\u0160 (The Tails / Two Rivers)" },
      { culture: "Greek", name: "Ichthyes" },
      { culture: "Arabic", name: "Al-H\u016bt" },
      { culture: "Vedic", name: "Meena" },
    ],
    note: "Currently contains the vernal equinox point due to Earth's 25,772-year axial precession.",
  },
  Ori: {
    meaning: "The Hunter",
    era: "Universal / Prehistoric",
    names: [
      { culture: "Babylonian", name: "SIPA.ZI.AN.NA (True Shepherd of Anu)" },
      { culture: "Egyptian", name: "Sah (Soul of Osiris)" },
      { culture: "Hawaiian", name: "Ka Heihei o n\u0101 Keiki (The Cat's Cradle)" },
      { culture: "Arabic", name: "Al-Jabb\u0101r (The Giant)" },
      { culture: "Greek", name: "Ori\u014dn" },
    ],
    note: "Straddles the Celestial Equator, making its hourglass of Betelgeuse, Rigel, and the three Belt stars visible worldwide.",
  },
  UMa: {
    meaning: "The Great Bear",
    era: "Ice Age / Circumpolar",
    names: [
      { culture: "Greek", name: "Arktos Megal\u0113 / Hamaxa (The Wagon)" },
      { culture: "Hawaiian", name: "N\u0101 Hiku (The Seven)" },
      { culture: "Arabic", name: "Ban\u0101t Na\u02BFsh al-Kubr\u0101 (Daughters of the Bier)" },
      { culture: "Vedic", name: "Saptarshi (The Seven Sages)" },
      { culture: "Chinese", name: "B\u011bid\u01d2u (The Northern Dipper)" },
    ],
    note: "Its two outer bowl stars, Dubhe and Merak, point directly across the northern sky to Polaris.",
  },
  UMi: {
    meaning: "The Little Bear",
    era: "Phoenician / Greek (c. 600 BCE)",
    names: [
      { culture: "Phoenician", name: "Navigation Star Guide (introduced by Thales)" },
      { culture: "Greek", name: "Kynosoura (The Dog's Tail)" },
      { culture: "Arabic", name: "Al-Dubb al-Asghar" },
      { culture: "Hawaiian", name: "H\u014dk\u016bpa\u02BBa (Polaris — Fixed Star)" },
    ],
    note: "Anchors the current North Celestial Pole at Polaris; sailors relied on its tight circumpolar arc for millennia.",
  },
  Cas: {
    meaning: "The Seated Queen",
    era: "Ptolemaic",
    names: [
      { culture: "Greek", name: "Kassiepeia" },
      { culture: "Arabic", name: "Dh\u0101t al-Kurs\u012b (Lady of the Chair)" },
      { culture: "Hawaiian", name: "\u02BBIwa Keli\u02BBi (The Frigatebird)" },
      { culture: "Celtic", name: "Llys D\u00f4n (Court of D\u00f4n)" },
    ],
    note: "Unmistakable W-shaped beacon immersed in the northern Milky Way opposite the Big Dipper.",
  },
  Cyg: {
    meaning: "The Swan",
    era: "Ptolemaic",
    names: [
      { culture: "Greek", name: "Ornis (The Bird) / Kyknos" },
      { culture: "Arabic", name: "Al-Daj\u0101ja (The Hen)" },
      { culture: "Chinese", name: "Ti\u0101nj\u012bn (The Celestial Ford)" },
    ],
    note: "Soars down the Great Rift of the Milky Way with supergiant Deneb at its tail.",
  },
  CMa: {
    meaning: "The Greater Dog",
    era: "Egyptian / Babylonian / Ptolemaic",
    names: [
      { culture: "Egyptian", name: "Sopdet (Sirius — Bringer of the Nile Flood)" },
      { culture: "Babylonian", name: "KAK.SI.S\u00c1 (The Arrow)" },
      { culture: "Hawaiian", name: "Ka\u02BBulua (Sirius)" },
      { culture: "Arabic", name: "Al-Kalb al-Akbar" },
    ],
    note: "Contains Sirius, the brightest star in Earth's night sky, whose heliacal rising anchored the Egyptian calendar.",
  },
  Lyr: {
    meaning: "The Lyre",
    era: "Mesopotamian / Ptolemaic",
    names: [
      { culture: "Arabic", name: "Al-Nasr al-W\u0101qi\u02BF (The Swooping Eagle / Vulture)" },
      { culture: "Greek", name: "Lyra (Harp of Orpheus)" },
      { culture: "Hawaiian", name: "Keoe (Vega)" },
      { culture: "Chinese", name: "Zh\u012bn\u01dc (The Weaver Girl)" },
    ],
    note: "Home to Vega, which served as Earth's North Pole Star about 14,000 years ago and will again around 13,700 CE.",
  },
  Aql: {
    meaning: "The Eagle",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "TI8 (The Eagle)" },
      { culture: "Arabic", name: "Al-Nasr al-T\u0101\u02BCir (The Flying Eagle)" },
      { culture: "Hawaiian", name: "Humu (Altair)" },
      { culture: "Chinese", name: "Ni\u00fal\u00e1ng (The Cowherd)" },
    ],
    note: "Led by rapidly spinning Altair, one vertex of the Summer Triangle.",
  },
  Per: {
    meaning: "The Hero",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "\u0160U.GI (The Old Man)" },
      { culture: "Greek", name: "Perseus" },
      { culture: "Arabic", name: "H\u0101mil Ra\u02BCs al-Gh\u016bl (Bearer of the Demon's Head)" },
    ],
    note: "Contains the famous eclipsing binary Algol ('the Demon Star') and the radiant of the Perseid meteor shower.",
  },
  And: {
    meaning: "The Chained Princess",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "ANUN\u012aTU (Goddess of the Tigris)" },
      { culture: "Greek", name: "Andromeda" },
      { culture: "Arabic", name: "Al-Mar\u02BCa al-Musalsala" },
    ],
    note: "Hosts M31, the Andromeda Galaxy — at 2.5 million light-years, the most distant object easily visible to the naked eye.",
  },
  Peg: {
    meaning: "The Winged Horse",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "IKU (The Field — Great Square)" },
      { culture: "Greek", name: "Hippos (The Horse)" },
      { culture: "Arabic", name: "Al-Faras al-A\u02BFzam" },
      { culture: "Hawaiian", name: "Ka Lupe o Kawelo (The Kite of Kawelo)" },
    ],
    note: "The Great Square of Pegasus serves as an autumn landmark guiding observers to Andromeda and Pisces.",
  },
  Dra: {
    meaning: "The Dragon",
    era: "Ancient Circumpolar",
    names: [
      { culture: "Egyptian", name: "Taweret (Hippopotamus Goddess)" },
      { culture: "Greek", name: "Drak\u014dn (Ladon)" },
      { culture: "Arabic", name: "Al-Tinn\u012bn" },
    ],
    note: "Winds around the North Ecliptic Pole; its star Thuban was the Pole Star when the Great Pyramids were built.",
  },
  Aur: {
    meaning: "The Charioteer",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "GAM (The Crook / Scimitar)" },
      { culture: "Greek", name: "H\u0113niochos" },
      { culture: "Arabic", name: "Mumsik al-A\u02BFinna (Holder of the Reins)" },
      { culture: "Hawaiian", name: "H\u014dk\u016blei (Capella — Star Wreath)" },
    ],
    note: "Guided by golden Capella, the sixth-brightest star in the night sky.",
  },
  Boo: {
    meaning: "The Herdsman",
    era: "Homeric / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "\u0160U.PA (Enlil)" },
      { culture: "Greek", name: "Bo\u014dt\u0113s (The Ploughman / Bear-Guard)" },
      { culture: "Hawaiian", name: "H\u014dk\u016ble\u02BBa (Arcturus — Star of Gladness)" },
      { culture: "Arabic", name: "Al-\u02BFAww\u0101\u02BC" },
    ],
    note: "Anchored by Arcturus (H\u014dk\u016ble\u02BBa), the zenith star of Hawai\u02BBi used by Polynesian voyagers to find the islands.",
  },
  Cen: {
    meaning: "The Centaur",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "GUD.ALIM (The Bison-Man)" },
      { culture: "Greek", name: "Kentauros (Chiron)" },
      { culture: "Arabic", name: "Qant\u016bris" },
      { culture: "Hawaiian", name: "Kamailemua & Kamailehope (Alpha & Beta Cen)" },
    ],
    note: "Contains Alpha Centauri, the closest star system to our Sun at 4.37 light-years.",
  },
  Cru: {
    meaning: "The Southern Cross",
    era: "Navigation / 16th c. (separated from Centaurus)",
    names: [
      { culture: "Hawaiian", name: "H\u0101naiakamalama (Caregiver of the Moon)" },
      { culture: "Inca", name: "Chakana (The Great Stairway)" },
      { culture: "Latin", name: "Crux Australis" },
    ],
    note: "The smallest of all 88 constellations, yet one of the brightest; points directly toward the South Celestial Pole.",
  },
  Cet: {
    meaning: "The Sea Monster / Whale",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Greek", name: "K\u0113tos" },
      { culture: "Arabic", name: "Al-Qaytus" },
    ],
    note: "Home to Mira ('the Wonderful'), the first periodic variable star ever discovered (1596).",
  },
  Eri: {
    meaning: "The Celestial River",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Greek", name: "Potamos (The River)" },
      { culture: "Arabic", name: "Al-Nahr" },
    ],
    note: "Winds from near Rigel in Orion all the way down to bright southern star Achernar ('River's End').",
  },
  Oph: {
    meaning: "The Serpent Bearer",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Greek", name: "Ophiouchos (Asclepius)" },
      { culture: "Arabic", name: "Al-Haww\u0101\u02BC" },
    ],
    note: "Astronomically crossed by the Sun each year from Nov 29 to Dec 18 (~19 days), making it the unofficial '13th' ecliptic constellation.",
  },
  Her: {
    meaning: "The Kneeling Hero",
    era: "Ptolemaic",
    names: [
      { culture: "Greek", name: "Engonasin (The Kneeler)" },
      { culture: "Arabic", name: "Al-J\u0101th\u012b (The Kneeling One)" },
    ],
    note: "Contains the Solar Apex — the direction toward which our Solar System is moving relative to nearby stars in the Milky Way.",
  },
  Car: {
    meaning: "The Keel (of Argo Navis)",
    era: "Ptolemaic / Lacaille (1756)",
    names: [
      { culture: "Classical", name: "Argo Navis (Ship of the Argonauts)" },
      { culture: "Hawaiian", name: "Ke Ali\u02BBi o Kona i ka Lewa (Canopus)" },
      { culture: "Arabic", name: "Suhayl (Canopus)" },
    ],
    note: "Holds Canopus, the second-brightest star in the night sky and a vital celestial navigation anchor.",
  },
  Pup: {
    meaning: "The Stern (of Argo Navis)",
    era: "Ptolemaic / Lacaille (1756)",
    names: [
      { culture: "Classical", name: "Argo Navis (Poop Deck)" },
      { culture: "Latin", name: "Puppis" },
    ],
    note: "Largest of the three constellations carved from the ancient vessel Argo Navis; rich with Milky Way clusters.",
  },
  Vel: {
    meaning: "The Sails (of Argo Navis)",
    era: "Ptolemaic / Lacaille (1756)",
    names: [
      { culture: "Classical", name: "Argo Navis (Sails of the Ship)" },
      { culture: "Latin", name: "Vela" },
      { culture: "Arabic", name: "Al-Suhayl al-Mu\u1E25lif (Suhail / \u03BB Velorum)" },
    ],
    note: "Carved from the ancient vessel Argo Navis by Nicolas-Louis de Lacaille in 1756; home to Suhail, the luminous Wolf-Rayet multiple system Gamma Velorum (Regor), and the vast Gum Nebula.",
  },
  Tri: {
    meaning: "The Triangle",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "APIN (The Plough)" },
      { culture: "Greek", name: "Delt\u014dton (Letter Delta)" },
      { culture: "Arabic", name: "Al-Muthallath" },
    ],
    note: "Hosts the Triangulum Galaxy (M33), the third-largest member of our Local Group.",
  },
  Cep: {
    meaning: "The King",
    era: "Ptolemaic",
    names: [
      { culture: "Greek", name: "K\u0113pheus" },
      { culture: "Arabic", name: "Al-Multahib (The Flaming One)" },
    ],
    note: "Contains Delta Cephei, the prototype Cepheid variable star that allowed astronomers to measure cosmic distances.",
  },
  CMi: {
    meaning: "The Lesser Dog",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Greek", name: "Proky\u014dn ('Before the Dog')" },
      { culture: "Arabic", name: "Al-Kalb al-Asghar" },
      { culture: "Hawaiian", name: "Puana (Procyon)" },
    ],
    note: "Procyon rises just before Sirius in northern latitudes, forming a corner of the Winter Triangle.",
  },
  Hya: {
    meaning: "The Water Snake",
    era: "Babylonian / Ptolemaic",
    names: [
      { culture: "Babylonian", name: "MU\u0160 (The Serpent)" },
      { culture: "Greek", name: "Hydra" },
      { culture: "Arabic", name: "Al-Shuj\u0101\u02BF (The Brave Serpent)" },
    ],
    note: "The largest of all 88 modern constellations, stretching over 100 degrees across the sky.",
  },
});

// Ptolemy's 47 intact Almagest constellations (the 48th, Argo Navis, was subdivided by Lacaille in 1756
// into Carina [Car], Puppis [Pup], and Vela [Vel], tracked explicitly below).
const PTOLEMAIC_CODES = new Set([
  "And","Aql","Aqr","Ara","Ari","Aur","Boo","Cap","Cas","Cen","Cep","Cet","CMa","CMi","Cnc",
  "CrA","CrB","Crt","Crv","Cyg","Del","Dra","Equ","Eri","Gem","Her","Hya","Leo","Lep","Lib",
  "Lup","Lyr","Oph","Ori","Peg","Per","PsA","Psc","Sco","Ser","Sge","Sgr","Tau","Tri","UMa",
  "UMi","Vir",
]);
const ARGO_NAVIS_SUBDIVISION_CODES = new Set(["Car", "Pup", "Vel"]);

/**
 * Retrieve historical & cross-cultural names + lore for any of the 88 IAU constellations.
 */
export function getConstellationLore(iauCode, name = "") {
  const exact = CONSTELLATION_LORE[iauCode];
  if (exact) return exact;
  const isArgoSubdivision = ARGO_NAVIS_SUBDIVISION_CODES.has(iauCode);
  const isPtolemaic = PTOLEMAIC_CODES.has(iauCode) || isArgoSubdivision;
  return {
    meaning: name || iauCode,
    era: isPtolemaic ? "Classical Ptolemaic (2nd c. CE)" : "Early Modern Star Atlas (17th–18th c.)",
    names: [
      { culture: "Classical Name", name: `${name || iauCode} (${iauCode})` },
      {
        culture: "Catalog Origin",
        name: isPtolemaic
          ? "Ptolemy's Almagest (48 Ancient Constellations)"
          : "Bayer Uranometria / Hevelius / Lacaille Southern Survey",
      },
    ],
    note: isPtolemaic
      ? "One of the 48 classical constellations cataloged by Claudius Ptolemy in 2nd-century Alexandria."
      : "Charted during the 17th–18th century expansion of celestial cartography into fainter northern and southern skies.",
  };
}
