/* Fixed-artwork Hawaiʻi Studio Editions shared by the storefront, studio product page, and server commerce. */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  if (root) root.PrintStudioEditions = mod;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';

  const SIZE_LABELS = {
    '12x18': '12 × 18 in',
    '18x12': '18 × 12 in',
    '16x20': '16 × 20 in',
    'a3': '11.7 × 16.5 in (A3)',
    '20x24': '20 × 24 in',
    '20x28': '20 × 28 in',
    '24x28': '24 × 28 in',
    '24x36': '24 × 36 in',
    '36x24': '36 × 24 in',
    '28x40': '28 × 40 in',
    '30x45': '30 × 45 in',
    '45x30': '45 × 30 in',
    '36x42': '36 × 42 in',
  };

  const FRAME_COLORS = ['natural', 'black', 'white', 'brown'];
  const DIGITAL_CENTS = 2900;

  function makeLandscape3x2Sizes(baseAsset, galleryId = baseAsset) {
    return {
      '18x12': {
        tier: 'Small',
        label: 'Small · 18 × 12 in',
        width: 5400,
        height: 3600,
        assetPath: `studio-editions/${baseAsset}-18x12.jpg`,
        roomMockup: `/prints/assets/studio/gallery/${galleryId}/room-18x12.jpg`,
        roomMockupUnframed: `/prints/assets/studio/gallery/${galleryId}/room-18x12-unframed.jpg`,
        roomFramed: true,
        fitNote: 'Exact 3:2 small archival master (5,400 × 3,600 px at 300 DPI). Frame-safe margins, zero cropping or stretching.',
        formats: {
          print: { fineArtCents: 6900, cottonCents: 8900 },
          framed: { minimumCents: 12900, colors: FRAME_COLORS },
          digital: { retailCents: DIGITAL_CENTS },
        },
      },
      '36x24': {
        tier: 'Standard',
        label: 'Standard · 36 × 24 in',
        width: 10800,
        height: 7200,
        assetPath: `studio-editions/${baseAsset}-36x24.jpg`,
        roomMockup: `/prints/assets/studio/gallery/${galleryId}/room-36x24.jpg`,
        roomMockupUnframed: `/prints/assets/studio/gallery/${galleryId}/room-36x24-unframed.jpg`,
        roomFramed: true,
        fitNote: 'Exact native 36 × 24 in archival master (10,800 × 7,200 px at 300 DPI). Frame-safe margins, zero cropping or stretching.',
        formats: {
          print: { fineArtCents: 13900, cottonCents: 16900 },
          framed: { minimumCents: 26500, colors: FRAME_COLORS },
          digital: { retailCents: DIGITAL_CENTS },
        },
      },
      '45x30': {
        tier: 'Large',
        label: 'Large · 45 × 30 in',
        width: 13500,
        height: 9000,
        assetPath: `studio-editions/${baseAsset}-45x30.jpg`,
        roomMockup: `/prints/assets/studio/gallery/${galleryId}/room-45x30.jpg`,
        roomMockupUnframed: `/prints/assets/studio/gallery/${galleryId}/room-45x30.jpg`,
        roomFramed: false,
        fitNote: 'Exact 3:2 oversized gallery sheet (13,500 × 9,000 px). Ships unframed in a heavy tube for custom framing; zero cropping or stretching.',
        formats: {
          print: { fineArtCents: 19900 },
          digital: { retailCents: DIGITAL_CENTS },
        },
      },
    };
  }

  function makePortrait2x3Sizes(baseAsset, galleryId = baseAsset) {
    return {
      '12x18': {
        tier: 'Small',
        label: 'Small · 12 × 18 in',
        width: 3600,
        height: 5400,
        assetPath: `studio-editions/${baseAsset}-12x18.jpg`,
        roomMockup: `/prints/assets/studio/gallery/${galleryId}/room-12x18.jpg`,
        roomMockupUnframed: `/prints/assets/studio/gallery/${galleryId}/room-12x18-unframed.jpg`,
        roomFramed: true,
        fitNote: 'Exact 2:3 portrait archival master (3,600 × 5,400 px at 300 DPI). Frame-safe margins, zero cropping or stretching.',
        formats: {
          print: { fineArtCents: 6900, cottonCents: 8900 },
          framed: { minimumCents: 12900, colors: FRAME_COLORS },
          digital: { retailCents: DIGITAL_CENTS },
        },
      },
      '24x36': {
        tier: 'Standard',
        label: 'Standard · 24 × 36 in',
        width: 7200,
        height: 10800,
        assetPath: `studio-editions/${baseAsset}-24x36.jpg`,
        roomMockup: `/prints/assets/studio/gallery/${galleryId}/room-24x36.jpg`,
        roomMockupUnframed: `/prints/assets/studio/gallery/${galleryId}/room-24x36-unframed.jpg`,
        roomFramed: true,
        fitNote: 'Exact native 24 × 36 in portrait archival master (7,200 × 10,800 px at 300 DPI). Frame-safe margins, zero cropping or stretching.',
        formats: {
          print: { fineArtCents: 13900, cottonCents: 16900 },
          framed: { minimumCents: 26500, colors: FRAME_COLORS },
          digital: { retailCents: DIGITAL_CENTS },
        },
      },
      '30x45': {
        tier: 'Large',
        label: 'Large · 30 × 45 in',
        width: 9000,
        height: 13500,
        assetPath: `studio-editions/${baseAsset}-30x45.jpg`,
        roomMockup: `/prints/assets/studio/gallery/${galleryId}/room-30x45.jpg`,
        roomMockupUnframed: `/prints/assets/studio/gallery/${galleryId}/room-30x45.jpg`,
        roomFramed: false,
        fitNote: 'Exact 2:3 oversized portrait gallery sheet (9,000 × 13,500 px). Ships unframed in a heavy tube for custom framing; zero cropping or stretching.',
        formats: {
          print: { fineArtCents: 19900 },
          digital: { retailCents: DIGITAL_CENTS },
        },
      },
    };
  }

  function makePortrait5x7Sizes(baseAsset, galleryId = baseAsset) {
    return {
      'a3': {
        tier: 'Small',
        label: 'Small · 11.7 × 16.5 in',
        width: 3507,
        height: 4960,
        assetPath: `studio-editions/${baseAsset}-a3.jpg`,
        roomMockup: `/prints/assets/studio/gallery/${galleryId}/room-a3.jpg`,
        roomMockupUnframed: `/prints/assets/studio/gallery/${galleryId}/room-a3-unframed.jpg`,
        roomFramed: true,
        fitNote: 'Proportion-locked A3 archival print (3,507 × 4,960 px at 300 DPI) on matching warm paper. Zero cropping or stretching.',
        formats: {
          print: { fineArtCents: 6500, cottonCents: 8500 },
          framed: { minimumCents: 12500, colors: FRAME_COLORS },
          digital: { retailCents: DIGITAL_CENTS },
        },
      },
      '20x28': {
        tier: 'Standard',
        label: 'Standard · 20 × 28 in',
        width: 6000,
        height: 8400,
        assetPath: `studio-editions/${baseAsset}-20x28.jpg`,
        roomMockup: `/prints/assets/studio/gallery/${galleryId}/room-20x28.jpg`,
        roomMockupUnframed: `/prints/assets/studio/gallery/${galleryId}/room-20x28-unframed.jpg`,
        roomFramed: true,
        fitNote: 'Exact native 20 × 28 in master (6,000 × 8,400 px at 300 DPI). Zero cropping, padding, or stretching.',
        formats: {
          print: { fineArtCents: 9900, cottonCents: 12900 },
          framed: { minimumCents: 19500, colors: FRAME_COLORS },
          digital: { retailCents: DIGITAL_CENTS },
        },
      },
      '28x40': {
        tier: 'Large',
        label: 'Large · 28 × 40 in',
        width: 8400,
        height: 12000,
        assetPath: `studio-editions/${baseAsset}-28x40.jpg`,
        roomMockup: `/prints/assets/studio/gallery/${galleryId}/room-28x40.jpg`,
        roomMockupUnframed: `/prints/assets/studio/gallery/${galleryId}/room-28x40-unframed.jpg`,
        roomFramed: true,
        fitNote: 'Proportion-locked 28 × 40 in large archival master (8,400 × 12,000 px) on matching warm paper. Zero cropping or stretching.',
        formats: {
          print: { fineArtCents: 15900, cottonCents: 19900 },
          framed: { minimumCents: 29500, colors: FRAME_COLORS },
          digital: { retailCents: DIGITAL_CENTS },
        },
      },
    };
  }

  const editions = {
    'maui-1942-geology': {
      id: 'maui-1942-geology',
      city: 'maui',
      title: 'Maui 1942 Geologic Survey · 3D Relief',
      shortTitle: 'Maui 1942 Survey',
      region: 'Full Island · 1942 Stearns & Macdonald 3D Relief',
      subtitle: 'Harold T. Stearns & Gordon A. Macdonald’s 1942 Bulletin 7 geologic plate raytraced in 4.2× 3D relief with raised legend swatches and bottom volcanic cross-section.',
      description: 'Original 1942 Territory of Hawaiʻi & USGS 1:62,500 geologic and topographic map of Maui raytraced over 3DEP 10 m terrain in warm archival parchment, with raised 3D explanation swatches, East Maui insets, and the full West Maui to Haleakalā cross-section.',
      sourceNote: 'Harold T. Stearns & Gordon A. Macdonald, Territory of Hawaii Division of Hydrography Bulletin 7, Plate 1 (1942, in cooperation with USGS). Terrain: USGS 3DEP 10 m.',
      preview: '/prints/assets/studio/maui-1942-geology.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/maui-1942-geology/01-room.jpg', title: 'Maui 1942 Geologic Survey in a coastal living room', caption: '36 × 24 in archival print shown in a natural wood frame. Available in Small, Standard, Large, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Terrain detail', src: '/prints/assets/studio/gallery/maui-1942-geology/02-detail-1.jpg', title: 'Haleakalā Crater, Koʻolau & Kaupō Gaps', caption: '300 DPI print detail of sculpted Haleakalā relief, volcanic flows, and 1942 linework.' },
        { id: 'detail-2', kind: 'detail', thumbLabel: '3D insets', src: '/prints/assets/studio/gallery/maui-1942-geology/03-detail-2.jpg', title: 'Keʻanae & Nāhiku Inserts + 3D Legend Tiles', caption: '300 DPI print detail of East Maui geologic inserts, raised rock swatches, and section profile.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/maui-1942-geology/04-overview.jpg', title: 'Maui 1942 full plate overview', caption: 'Full plate overview at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/maui-1942-geology/02-detail-1.jpg', title: 'Haleakalā Crater, Koʻolau & Kaupō Gaps', caption: '300 DPI print detail of sculpted Haleakalā relief, volcanic flows, and 1942 linework.' },
        { src: '/prints/assets/studio/gallery/maui-1942-geology/03-detail-2.jpg', title: 'Keʻanae & Nāhiku Inserts + 3D Legend Tiles', caption: '300 DPI print detail of East Maui geologic inserts, raised rock swatches, and section profile.' },
      ],
      aspect: '3 / 2',
      paperBg: '#e4ddc9',
      defaultSize: '36x24',
      defaultFormat: 'print',
      sizes: makeLandscape3x2Sizes('maui-1942-geology-v2', 'maui-1942-geology'),
    },
    'hawaii-1945-geology': {
      id: 'hawaii-1945-geology',
      city: 'hawaii',
      title: 'Big Island 1945 Geologic Survey · 3D Relief',
      shortTitle: 'Big Island 1945',
      region: 'Hawaiʻi Island · 1945 Stearns & Macdonald 3D Relief',
      subtitle: 'Stearns & Macdonald’s 1945/1946 Bulletin 9 geologic plate of Hawaiʻi Island in 4.8× 3D relief with raised rock-unit swatches and three volcanic cross-sections.',
      description: 'Original 1945 Territory of Hawaiʻi & USGS 1:125,000 geologic and topographic map of the Island of Hawaiʻi raytraced over 3DEP terrain across Kohala valleys, Mauna Kea cinder cones, Hualālai, Mauna Loa, and Kīlauea, with 41 raised legend swatches and three bottom volcanic cross-sections.',
      sourceNote: 'Harold T. Stearns & Gordon A. Macdonald, Territory of Hawaii Division of Hydrography Bulletin 9, Plate 1 (1945/1946, in cooperation with USGS). Terrain: USGS 3DEP 10 m.',
      preview: '/prints/assets/studio/hawaii-1945-geology.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/hawaii-1945-geology/01-room.jpg', title: 'Big Island 1945 Geologic Survey in a coastal living room', caption: '24 × 36 in portrait archival print shown in a natural wood frame. Available in Small, Standard, Large, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Kīlauea detail', src: '/prints/assets/studio/gallery/hawaii-1945-geology/02-detail-1.jpg', title: 'Kīlauea Caldera & East Rift Zone', caption: '300 DPI print detail of Kīlauea crater, historic lava flows, and sculpted 1945 relief.' },
        { id: 'detail-2', kind: 'detail', thumbLabel: '3D swatches', src: '/prints/assets/studio/gallery/hawaii-1945-geology/03-detail-2.jpg', title: 'Raised 3D Rock-Unit Swatches & Geologic Key', caption: '300 DPI print detail of beveled 1945 Stearns & Macdonald volcanic formation swatches.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/hawaii-1945-geology/04-overview.jpg', title: 'Big Island 1945 full plate overview', caption: 'Full plate overview at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/hawaii-1945-geology/02-detail-1.jpg', title: 'Kīlauea Caldera & East Rift Zone', caption: '300 DPI print detail of Kīlauea crater, historic lava flows, and sculpted 1945 relief.' },
        { src: '/prints/assets/studio/gallery/hawaii-1945-geology/03-detail-2.jpg', title: 'Raised 3D Rock-Unit Swatches & Geologic Key', caption: '300 DPI print detail of beveled 1945 Stearns & Macdonald volcanic formation swatches.' },
      ],
      aspect: '2 / 3',
      paperBg: '#e6e0d1',
      defaultSize: '24x36',
      defaultFormat: 'print',
      sizes: makePortrait2x3Sizes('hawaii-1945-geology'),
    },
    'oahu-1938-geology': {
      id: 'oahu-1938-geology',
      city: 'oahu',
      title: 'Oʻahu 1938 Geologic Survey · 3D Relief',
      shortTitle: 'Oʻahu 1938 Survey',
      region: 'Oʻahu · 1938 Harold T. Stearns 3D Relief',
      subtitle: 'Harold T. Stearns’ 1938 Bulletin 2 geologic plate of Oʻahu in 4.4× 3D relief with Honolulu detail inset, raised legend swatches, and Koʻolau & Waiʻanae cross-sections.',
      description: 'Original 1938 Territory of Hawaiʻi & USGS 1:62,500 geologic and topographic map of Oʻahu raytraced over 3DEP terrain across Koʻolau Pali, Waiʻanae Range, Pearl Harbor, and Diamond Head, with raised 3D explanation swatches, Honolulu inset, and twin bottom volcanic cross-sections.',
      sourceNote: 'Harold T. Stearns, Territory of Hawaii Division of Hydrography Bulletin 2, Plate 2 (1938, in cooperation with USGS). Terrain: USGS 3DEP 10 m.',
      preview: '/prints/assets/studio/oahu-1938-geology.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/oahu-1938-geology/01-room.jpg', title: 'Oʻahu 1938 Geologic Survey in a coastal living room', caption: '36 × 24 in archival print shown in a natural wood frame. Available in Small, Standard, Large, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Koʻolau detail', src: '/prints/assets/studio/gallery/oahu-1938-geology/02-detail-1.jpg', title: 'Koʻolau Pali, Honolulu & Diamond Head', caption: '300 DPI print detail across Koʻolau ridges, Honolulu shoreline, and Diamond Head crater.' },
        { id: 'detail-2', kind: 'detail', thumbLabel: 'Honolulu inset', src: '/prints/assets/studio/gallery/oahu-1938-geology/03-detail-2.jpg', title: 'Raised 1938 Honolulu Inset & Kaʻena Point', caption: '300 DPI print detail of the elevated 1938 Honolulu street plinth and sculpted Waiʻanae coast.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/oahu-1938-geology/04-overview.jpg', title: 'Oʻahu 1938 full plate overview', caption: 'Full plate overview at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/oahu-1938-geology/02-detail-1.jpg', title: 'Koʻolau Pali, Honolulu & Diamond Head', caption: '300 DPI print detail across Koʻolau ridges, Honolulu shoreline, and Diamond Head crater.' },
        { src: '/prints/assets/studio/gallery/oahu-1938-geology/03-detail-2.jpg', title: 'Raised 1938 Honolulu Inset & Kaʻena Point', caption: '300 DPI print detail of the elevated 1938 Honolulu street plinth and sculpted Waiʻanae coast.' },
      ],
      aspect: '3 / 2',
      paperBg: '#e6dfd0',
      defaultSize: '36x24',
      defaultFormat: 'print',
      sizes: makeLandscape3x2Sizes('oahu-1938-geology'),
    },
    'kauai-1912-topo': {
      id: 'kauai-1912-topo',
      city: 'kauai',
      title: 'Kauaʻi 1912 Topographic Survey · 3D Relief',
      shortTitle: 'Kauaʻi 1912 Survey',
      region: 'Kauaʻi · 1910/1912 USGS 1:62,500 3D Relief',
      subtitle: 'Historic 1910/1912 USGS topographic sheet of Kauaʻi raytraced in 4.0× 3D relief across Nā Pali Coast, Waimea Canyon, and Mount Waiʻaleʻale.',
      description: 'Original 1910 (Edition of 1912) U.S. Geological Survey & Territory of Hawaiʻi 1:62,500 topographic plate of Kauaʻi sculpted over 3DEP 10 m terrain in warm archival parchment, highlighting the Nā Pali cliffs, Waimea Canyon, and Mount Waiʻaleʻale with 25 raised 3D legend tiles.',
      sourceNote: 'U.S. Geological Survey & Territory of Hawaii 1:62,500 Topographic Map of the Island of Kauai (1910 / Ed. 1912). Terrain: USGS 3DEP 10 m.',
      preview: '/prints/assets/studio/kauai-1912-topo.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/kauai-1912-topo/01-room.jpg', title: 'Kauaʻi 1912 Topographic Survey in a coastal living room', caption: '36 × 24 in archival print shown in a natural wood frame. Available in Small, Standard, Large, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Nā Pali detail', src: '/prints/assets/studio/gallery/kauai-1912-topo/02-detail-1.jpg', title: 'Nā Pali Cliffs & Waimea Canyon', caption: '300 DPI print detail of 1912 USGS contour relief along Nā Pali Coast and Waimea Canyon.' },
        { id: 'detail-2', kind: 'detail', thumbLabel: '3D legend', src: '/prints/assets/studio/gallery/kauai-1912-topo/03-detail-2.jpg', title: '25 Beveled 3D Legend Tiles & Kīpū Kai Coast', caption: '300 DPI print detail of raised 1912 USGS topographic tiles and Haʻupu Ridge relief.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/kauai-1912-topo/04-overview.jpg', title: 'Kauaʻi 1912 full plate overview', caption: 'Full plate overview at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/kauai-1912-topo/02-detail-1.jpg', title: 'Nā Pali Cliffs & Waimea Canyon', caption: '300 DPI print detail of 1912 USGS contour relief along Nā Pali Coast and Waimea Canyon.' },
        { src: '/prints/assets/studio/gallery/kauai-1912-topo/03-detail-2.jpg', title: '25 Beveled 3D Legend Tiles & Kīpū Kai Coast', caption: '300 DPI print detail of raised 1912 USGS topographic tiles and Haʻupu Ridge relief.' },
      ],
      aspect: '3 / 2',
      paperBg: '#ddd7c7',
      defaultSize: '36x24',
      defaultFormat: 'print',
      sizes: makeLandscape3x2Sizes('kauai-1912-topo'),
    },
    'maui-relief-archival': {
      id: 'maui-relief-archival',
      city: 'maui',
      title: 'Maui Island Relief · Archival',
      shortTitle: 'Maui Relief · Archival',
      region: 'Full Island · Wide Relief & Bathymetry',
      subtitle: 'All 17 historic 1954 to 1957 USGS 1:24,000 surveys draped in 4.2× relief with 3D NOAA multibeam bathymetry, soundings, and official trails.',
      description: 'Our most detailed island-wide Maui print: all 17 datum-reconciled 1954 to 1957 USGS 1:24,000 historic surveys over subtle archival elevation tint, 4.2× land relief, 1.9× sculpted seafloor bathymetry, NOAA nautical chart soundings, NPS Haleakalā & Kīpahulu trails, DLNR Nā Ala Hele state trails, and State & Maui County parks.',
      sourceNote: 'USGS 1:24,000 Historic Quads (1954 to 1957) & 3DEP (~10 m) · NOAA NCEI Multibeam & ENC · PacIOOS 50 m · NPS · Hawaiʻi DLNR · Maui County GIS.',
      preview: '/prints/assets/studio/maui-relief-archival.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/maui-relief-archival/01-room.jpg', title: 'Maui Island Relief Archival in a coastal living room', caption: '36 × 24 in wide relief print shown in a natural wood frame. Available in Small, Standard, Large, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Print detail', src: '/prints/assets/studio/gallery/maui-relief-archival/02-detail-1.jpg', title: 'West Maui Ridges & Seafloor Bathymetry', caption: 'Close-up of 1954 to 1957 USGS contours, sculpted ʻĪao valleys, and NOAA multibeam soundings.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/maui-relief-archival/03-overview.jpg', title: 'Maui Island Relief Archival full plate overview', caption: 'Full plate overview at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/maui-relief-archival/02-detail-1.jpg', title: 'West Maui Ridges & Seafloor Bathymetry', caption: 'Close-up of 1954 to 1957 USGS contours, sculpted ʻĪao valleys, and NOAA multibeam soundings.' },
      ],
      aspect: '3 / 2',
      paperBg: '#efe5cb',
      defaultSize: '36x24',
      defaultFormat: 'print',
      sizes: makeLandscape3x2Sizes('maui-relief-archival'),
    },
    'maui-relief-orange-sunshine': {
      id: 'maui-relief-orange-sunshine',
      city: 'maui',
      title: 'Maui Island Relief · Orange Sunshine',
      shortTitle: 'Maui · Orange Sunshine',
      region: 'Full Island · Wide Relief & Bathymetry',
      subtitle: 'Golden sunset-amber bathymetry and warm honey-to-terracotta Maui elevation over the complete 1954 to 1957 USGS historic survey.',
      description: 'Pathfindr’s signature Orange Sunshine colorway across our full-island Maui relief master: all 17 1954 to 1957 USGS 1:24,000 surveys, 4.2× land relief, 1.9× sculpted seafloor bathymetry, NOAA nautical soundings, NPS & Nā Ala Hele state trails, and State & Maui County parks.',
      sourceNote: 'USGS 1:24,000 Historic Quads (1954 to 1957) & 3DEP (~10 m) · NOAA NCEI Multibeam & ENC · PacIOOS 50 m · NPS · Hawaiʻi DLNR · Maui County GIS.',
      preview: '/prints/assets/studio/maui-relief-orange-sunshine.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/maui-relief-orange-sunshine/01-room.jpg', title: 'Maui Island Relief Orange Sunshine in a coastal living room', caption: '36 × 24 in wide relief print shown in a natural wood frame. Available in Small, Standard, Large, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Print detail', src: '/prints/assets/studio/gallery/maui-relief-orange-sunshine/02-detail-1.jpg', title: 'Haleakalā Crater & Kaupō Coastline', caption: 'Close-up of East Maui volcanic relief, NPS trails, and sunset-amber seafloor bathymetry.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/maui-relief-orange-sunshine/03-overview.jpg', title: 'Maui Island Relief Orange Sunshine full plate overview', caption: 'Full plate overview at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/maui-relief-orange-sunshine/02-detail-1.jpg', title: 'Haleakalā Crater & Kaupō Coastline', caption: 'Close-up of East Maui volcanic relief, NPS trails, and sunset-amber seafloor bathymetry.' },
      ],
      aspect: '3 / 2',
      paperBg: '#fff3d8',
      defaultSize: '36x24',
      defaultFormat: 'print',
      sizes: makeLandscape3x2Sizes('maui-relief-orange-sunshine'),
    },
    'maui-relief-rosewood': {
      id: 'maui-relief-rosewood',
      city: 'maui',
      title: 'Maui Island Relief · Rosewood',
      shortTitle: 'Maui · Rosewood',
      region: 'Full Island · Wide Relief & Bathymetry',
      subtitle: 'Dusty rose-pink reefs, wine-plum submarine canyons, and blush-to-hibiscus elevation over the complete 1954 to 1957 USGS historic survey.',
      description: 'Pathfindr’s signature Rosewood pink colorway across our full-island Maui relief master: all 17 1954 to 1957 USGS 1:24,000 surveys, 4.2× land relief, 1.9× sculpted seafloor bathymetry, NOAA nautical soundings, NPS & Nā Ala Hele state trails, and State & Maui County parks.',
      sourceNote: 'USGS 1:24,000 Historic Quads (1954 to 1957) & 3DEP (~10 m) · NOAA NCEI Multibeam & ENC · PacIOOS 50 m · NPS · Hawaiʻi DLNR · Maui County GIS.',
      preview: '/prints/assets/studio/maui-relief-rosewood.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/maui-relief-rosewood/01-room.jpg', title: 'Maui Island Relief Rosewood in a coastal living room', caption: '36 × 24 in wide relief print shown in a natural wood frame. Available in Small, Standard, Large, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Print detail', src: '/prints/assets/studio/gallery/maui-relief-rosewood/02-detail-1.jpg', title: 'Mākena Reefs & ʻAlalākeiki Channel', caption: 'Close-up of dusty rose-pink reef shelves, soundings, and South Maui volcanic slopes.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/maui-relief-rosewood/03-overview.jpg', title: 'Maui Island Relief Rosewood full plate overview', caption: 'Full plate overview at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/maui-relief-rosewood/02-detail-1.jpg', title: 'Mākena Reefs & ʻAlalākeiki Channel', caption: 'Close-up of dusty rose-pink reef shelves, soundings, and South Maui volcanic slopes.' },
      ],
      aspect: '3 / 2',
      paperBg: '#f7ece7',
      defaultSize: '36x24',
      defaultFormat: 'print',
      sizes: makeLandscape3x2Sizes('maui-relief-rosewood'),
    },
    'haleakala-geology': {
      id: 'haleakala-geology',
      city: 'maui',
      title: 'Haleakalā Crater Geology',
      shortTitle: 'Haleakalā Geology',
      region: 'East Maui · 1978 USGS Relief',
      subtitle: 'Shaded volcanic relief over Gordon A. Macdonald’s 1978 USGS geological survey of Haleakalā Crater.',
      description: 'Rebuilt from original 1957 to 1978 USGS geological survey plates draped across 3DEP & lidar terrain relief, with verified NPS crater trails, cabins, and full geological key.',
      sourceNote: 'Geology: Gordon A. Macdonald, USGS Map I-1088 (1978). Terrain: USGS 3DEP & NOAA lidar.',
      preview: '/prints/assets/studio/haleakala-geology.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/haleakala-geology/01-room.jpg', title: 'Haleakalā Crater Geology in a coastal living room', caption: 'Unframed archival sheet shown to true scale above an 84 in (7 ft) sofa. Available in 16 × 20 in, 24 × 28 in, 36 × 42 in, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Crater detail', src: '/prints/assets/studio/gallery/haleakala-geology/02-detail-1.jpg', title: 'Crater Floor Cinder Cones & NPS Trails', caption: 'Close-up of sculpted cinder cones, Hōlua Cabin, Kapalaoa, and Palikū trail.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/haleakala-geology/03-overview.jpg', title: 'Haleakalā Crater Geology full plate overview', caption: 'Full unframed gallery sheet at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/haleakala-geology/02-detail-1.jpg', title: 'Crater Floor Cinder Cones & NPS Trails', caption: 'Close-up of sculpted cinder cones, Hōlua Cabin, Kapalaoa, and Palikū trail.' },
      ],
      aspect: '6480 / 7110',
      paperBg: '#efe5cb',
      defaultSize: '24x28',
      defaultFormat: 'print',
      digitalSize: '36x42',
      sizes: {
        '16x20': {
          tier: 'Small',
          label: 'Small · 16 × 20 in',
          width: 4800,
          height: 6000,
          assetPath: 'studio-editions/haleakala-geology-16x20.jpg',
          roomMockup: '/prints/assets/studio/gallery/haleakala-geology/room-16x20.jpg',
          roomMockupUnframed: '/prints/assets/studio/gallery/haleakala-geology/room-16x20.jpg',
          roomFramed: false,
          fitNote: 'Printed in its native proportions on matching archival cream paper (4,800 × 6,000 px at 300 DPI, zero cropping or stretching).',
          formats: {
            print: { fineArtCents: 6900 },
            digital: { retailCents: DIGITAL_CENTS },
          },
        },
        '24x28': {
          tier: 'Standard',
          label: 'Standard · 24 × 28 in',
          width: 7200,
          height: 8400,
          assetPath: 'studio-editions/haleakala-geology-24x28.jpg',
          roomMockup: '/prints/assets/studio/gallery/haleakala-geology/room-24x28.jpg',
          roomMockupUnframed: '/prints/assets/studio/gallery/haleakala-geology/room-24x28.jpg',
          roomFramed: false,
          fitNote: 'Printed in its native proportions on matching archival cream paper (~0.8" top/bottom trim margin, zero cropping or stretching).',
          formats: {
            print: { fineArtCents: 10900 },
            digital: { retailCents: DIGITAL_CENTS },
          },
        },
        '36x42': {
          tier: 'Large',
          label: 'Large · 36 × 42 in',
          width: 10800,
          height: 12600,
          assetPath: 'studio-editions/haleakala-geology-36x42.jpg',
          roomMockup: '/prints/assets/studio/gallery/haleakala-geology/room-36x42.jpg',
          roomMockupUnframed: '/prints/assets/studio/gallery/haleakala-geology/room-36x42.jpg',
          roomFramed: false,
          fitNote: 'Full original 36 × 39.5" gallery composition centered on a 36 × 42" sheet (~1.25" top/bottom matching paper for custom framing).',
          formats: {
            print: { fineArtCents: 14900 },
            digital: { retailCents: DIGITAL_CENTS },
          },
        },
      },
    },
    'south-maui-geology': {
      id: 'south-maui-geology',
      city: 'maui',
      title: 'South Maui · Kīhei, Wailea & Mākena',
      shortTitle: 'South Maui Geology',
      region: 'Kīhei · Wailea · Mākena',
      subtitle: 'High-relief lava flows, coastal beaches, and lidar building footprints from Keālia Pond to Oneloa.',
      description: 'USGS 2021 geological flows and cinder cones sculpted in 2.4× vertical relief with 25 m contours, county building footprints, and every South Maui beach from Keālia to Mākena.',
      sourceNote: 'Geology: USGS (2021), 1:100,000. Contours every 25 m, relief exaggerated 2.4×.',
      preview: '/prints/assets/studio/south-maui-geology.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/south-maui-geology/01-room.jpg', title: 'South Maui Geology in a coastal living room', caption: '20 × 28 in portrait archival print shown in a natural wood frame. Available in Small, Standard, Large, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Print detail', src: '/prints/assets/studio/gallery/south-maui-geology/02-detail-1.jpg', title: 'Wailea, Mākena & Puʻu Ōlaʻi Cinder Cones', caption: 'Close-up of coastal beaches, county lidar footprints, and sculpted Haleakalā rift flows.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/south-maui-geology/03-overview.jpg', title: 'South Maui Geology full plate overview', caption: 'Full plate overview at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/south-maui-geology/02-detail-1.jpg', title: 'Wailea, Mākena & Puʻu Ōlaʻi Cinder Cones', caption: 'Close-up of coastal beaches, county lidar footprints, and sculpted Haleakalā rift flows.' },
      ],
      aspect: '5 / 7',
      paperBg: '#e7dcc8',
      defaultSize: '20x28',
      defaultFormat: 'print',
      sizes: makePortrait5x7Sizes('south-maui-geology'),
    },
    'west-maui-geology': {
      id: 'west-maui-geology',
      city: 'maui',
      title: 'West Maui · Kapalua, Kāʻanapali & Lāhainā',
      shortTitle: 'West Maui Geology',
      region: 'Kapalua · Nāpili · Kāʻanapali · Lāhainā',
      subtitle: 'Sculpted West Maui valleys, Honolua and Wailuku lava flows, and coastal beaches from Honokōhau to Olowalu.',
      description: 'Deeply incised West Maui canyons and volcanic geology rendered in 2.4× vertical relief with 25 m contours, lidar structures, and coastline landmarks from Honolua Bay to Olowalu.',
      sourceNote: 'Geology: USGS (2021), 1:100,000. Contours every 25 m, relief exaggerated 2.4×.',
      preview: '/prints/assets/studio/west-maui-geology.jpg',
      gallery: [
        { id: 'room', kind: 'room', thumbLabel: 'Room view', src: '/prints/assets/studio/gallery/west-maui-geology/01-room.jpg', title: 'West Maui Geology in a coastal living room', caption: '20 × 28 in portrait archival print shown in a natural wood frame. Available in Small, Standard, Large, or Digital.' },
        { id: 'detail-1', kind: 'detail', thumbLabel: 'Print detail', src: '/prints/assets/studio/gallery/west-maui-geology/02-detail-1.jpg', title: 'Kapalua, Kāʻanapali & Deep West Maui Valleys', caption: 'Close-up of sculpted West Maui canyons, coastal beaches, and 25 m volcanic relief contours.' },
        { id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: '/prints/assets/studio/gallery/west-maui-geology/03-overview.jpg', title: 'West Maui Geology full plate overview', caption: 'Full plate overview at web preview resolution. Final prints and digital files run from the clean 300 DPI master.' },
      ],
      details: [
        { src: '/prints/assets/studio/gallery/west-maui-geology/02-detail-1.jpg', title: 'Kapalua, Kāʻanapali & Deep West Maui Valleys', caption: 'Close-up of sculpted West Maui canyons, coastal beaches, and 25 m volcanic relief contours.' },
      ],
      aspect: '5 / 7',
      paperBg: '#e7dcc8',
      defaultSize: '20x28',
      defaultFormat: 'print',
      sizes: makePortrait5x7Sizes('west-maui-geology'),
    },
  };

  function get(id) {
    return Object.prototype.hasOwnProperty.call(editions, id) ? editions[id] : null;
  }

  function list() {
    return Object.values(editions);
  }

  function sizeLabel(size) {
    return SIZE_LABELS[size] || size;
  }

  function validateSelection({ studioEdition, size, deliveryFormat = 'print', frameColor = 'natural', paperType = 'fine-art' } = {}) {
    const edition = get(studioEdition);
    if (!edition) throw Object.assign(Error('Choose an available studio map edition.'), { status: 400 });
    if (!['print', 'framed', 'digital'].includes(deliveryFormat)) {
      throw Object.assign(Error('Studio editions are available as unframed art prints, classic framed prints, or high-resolution digital downloads.'), { status: 400 });
    }
    const resolvedSize = deliveryFormat === 'digital' ? (edition.digitalSize || edition.defaultSize) : size;
    const sizeSpec = edition.sizes[resolvedSize];
    if (!sizeSpec) throw Object.assign(Error('Choose an available size for this studio edition.'), { status: 400 });
    const formatSpec = sizeSpec.formats[deliveryFormat];
    if (!formatSpec) {
      throw Object.assign(Error('This finish is not available for the selected studio edition size.'), { status: 400 });
    }
    if (deliveryFormat === 'framed') {
      if (!formatSpec.colors.includes(frameColor)) {
        throw Object.assign(Error('Choose an available frame finish.'), { status: 400 });
      }
    } else if (deliveryFormat === 'print') {
      if (!['fine-art', 'cotton'].includes(paperType)) {
        throw Object.assign(Error('Choose an available paper finish.'), { status: 400 });
      }
      if (paperType === 'cotton' && !formatSpec.cottonCents) {
        throw Object.assign(Error('Cotton rag is not available for this size. Choose fine art matte paper.'), { status: 400 });
      }
    }
    const retailCents =
      deliveryFormat === 'digital'
        ? formatSpec.retailCents
        : deliveryFormat === 'framed'
        ? formatSpec.minimumCents
        : paperType === 'cotton'
        ? formatSpec.cottonCents
        : formatSpec.fineArtCents;
    return {
      edition,
      sizeSpec,
      size: resolvedSize,
      deliveryFormat,
      frameColor: deliveryFormat === 'framed' ? frameColor : 'natural',
      paperType: deliveryFormat === 'print' ? paperType : 'fine-art',
      retailCents,
      assetPath: sizeSpec.assetPath,
    };
  }

  return Object.freeze({ editions, SIZE_LABELS, FRAME_COLORS, DIGITAL_CENTS, get, list, sizeLabel, validateSelection });
});
