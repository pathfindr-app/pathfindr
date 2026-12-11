/* Fixed-artwork Maui Studio Editions shared by the storefront, studio product page, and server commerce. */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  if (root) root.PrintStudioEditions = mod;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';

  const SIZE_LABELS = {
    '20x28': '20 × 28 in',
    '24x28': '24 × 28 in',
    '36x42': '36 × 42 in',
  };

  const FRAME_COLORS = ['natural', 'black', 'white', 'brown'];

  const editions = {
    'haleakala-geology': {
      id: 'haleakala-geology',
      city: 'maui',
      title: 'Haleakalā Crater Geology',
      shortTitle: 'Haleakalā Geology',
      region: 'East Maui · 1978 USGS Relief',
      subtitle: 'Shaded volcanic relief over Gordon A. Macdonald’s 1978 USGS geological survey of Haleakalā Crater.',
      description: 'Rebuilt from original 1957–1978 USGS geological survey plates draped across 3DEP & lidar terrain relief, with verified NPS crater trails, cabins, and full geological key.',
      sourceNote: 'Geology: Gordon A. Macdonald, USGS Map I-1088 (1978). Terrain: USGS 3DEP & NOAA lidar.',
      preview: '/prints/assets/studio/haleakala-geology.jpg',
      aspect: '6480 / 7110',
      paperBg: '#efe5cb',
      defaultSize: '24x28',
      defaultFormat: 'print',
      sizes: {
        '24x28': {
          label: '24 × 28 in',
          width: 7200,
          height: 8400,
          assetPath: 'studio-editions/haleakala-geology-24x28.jpg',
          fitNote: 'Printed in its native proportions on matching archival cream paper (~0.8" top/bottom trim margin, zero cropping or stretching).',
          formats: {
            print: { fineArtCents: 10900 },
          },
        },
        '36x42': {
          label: '36 × 42 in (Gallery Sheet)',
          width: 10800,
          height: 12600,
          assetPath: 'studio-editions/haleakala-geology-36x42.jpg',
          fitNote: 'Full original 36 × 39.5" gallery composition centered on a 36 × 42" sheet (~1.25" top/bottom matching paper for custom framing).',
          formats: {
            print: { fineArtCents: 14900 },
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
      aspect: '5 / 7',
      paperBg: '#e7dcc8',
      defaultSize: '20x28',
      defaultFormat: 'print',
      sizes: {
        '20x28': {
          label: '20 × 28 in',
          width: 6000,
          height: 8400,
          assetPath: 'studio-editions/south-maui-geology-20x28.jpg',
          fitNote: 'Exact native 20 × 28 in master (6,000 × 8,400 px at 300 DPI). Zero cropping, padding, or stretching.',
          formats: {
            print: { fineArtCents: 9900, cottonCents: 12900 },
            framed: { minimumCents: 19500, colors: FRAME_COLORS },
          },
        },
      },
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
      aspect: '5 / 7',
      paperBg: '#e7dcc8',
      defaultSize: '20x28',
      defaultFormat: 'print',
      sizes: {
        '20x28': {
          label: '20 × 28 in',
          width: 6000,
          height: 8400,
          assetPath: 'studio-editions/west-maui-geology-20x28.jpg',
          fitNote: 'Exact native 20 × 28 in master (6,000 × 8,400 px at 300 DPI). Zero cropping, padding, or stretching.',
          formats: {
            print: { fineArtCents: 9900, cottonCents: 12900 },
            framed: { minimumCents: 19500, colors: FRAME_COLORS },
          },
        },
      },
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
    const sizeSpec = edition.sizes[size];
    if (!sizeSpec) throw Object.assign(Error('Choose an available size for this studio edition.'), { status: 400 });
    if (!['print', 'framed'].includes(deliveryFormat)) {
      throw Object.assign(Error('Studio geology editions are available as unframed art prints or classic framed prints.'), { status: 400 });
    }
    const formatSpec = sizeSpec.formats[deliveryFormat];
    if (!formatSpec) {
      throw Object.assign(Error('This finish is not available for the selected studio edition size.'), { status: 400 });
    }
    if (deliveryFormat === 'framed') {
      if (!formatSpec.colors.includes(frameColor)) {
        throw Object.assign(Error('Choose an available frame finish.'), { status: 400 });
      }
    } else {
      if (!['fine-art', 'cotton'].includes(paperType)) {
        throw Object.assign(Error('Choose an available paper finish.'), { status: 400 });
      }
      if (paperType === 'cotton' && !formatSpec.cottonCents) {
        throw Object.assign(Error('Cotton rag is not available for this size. Choose fine art matte paper.'), { status: 400 });
      }
    }
    const retailCents =
      deliveryFormat === 'framed'
        ? formatSpec.minimumCents
        : paperType === 'cotton'
        ? formatSpec.cottonCents
        : formatSpec.fineArtCents;
    return {
      edition,
      sizeSpec,
      size,
      deliveryFormat,
      frameColor: deliveryFormat === 'framed' ? frameColor : 'natural',
      paperType: deliveryFormat === 'framed' ? 'fine-art' : paperType,
      retailCents,
      assetPath: sizeSpec.assetPath,
    };
  }

  return Object.freeze({ editions, SIZE_LABELS, FRAME_COLORS, get, list, sizeLabel, validateSelection });
});
