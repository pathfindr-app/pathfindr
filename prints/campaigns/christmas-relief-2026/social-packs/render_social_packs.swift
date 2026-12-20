import Foundation
import AppKit
import CoreGraphics
import CoreImage
import CoreText
import ImageIO

let ROOT = "/Users/bradleyarakaki/Desktop/Pathfindr"
let PACK_DIR = "\(ROOT)/prints/campaigns/christmas-relief-2026/social-packs"
let QA_DIR = "\(PACK_DIR)/qa-proofs"

let fm = FileManager.default
try? fm.createDirectory(atPath: PACK_DIR, withIntermediateDirectories: true)
try? fm.createDirectory(atPath: QA_DIR, withIntermediateDirectories: true)

func registerFont(_ path: String) -> String {
    let url = URL(fileURLWithPath: path) as CFURL
    CTFontManagerRegisterFontsForURL(url, .process, nil)
    if let descs = CTFontManagerCreateFontDescriptorsFromURL(url) as? [CTFontDescriptor],
       let first = descs.first,
       let name = CTFontDescriptorCopyAttribute(first, kCTFontNameAttribute) as? String {
        return name
    }
    fatalError("Failed to register font: \(path)")
}

let ebRegularName = registerFont("\(ROOT)/prints/assets/fonts/EBGaramond.ttf")
let ebItalicName  = registerFont("\(ROOT)/prints/assets/fonts/EBGaramond-Italic.ttf")
let ciContext = CIContext(options: [.useSoftwareRenderer: false])

func loadCGImage(_ relPath: String) -> CGImage {
    let fullPath = relPath.hasPrefix("/") ? relPath : "\(ROOT)/\(relPath)"
    let url = URL(fileURLWithPath: fullPath)
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        fatalError("Failed to load image: \(fullPath)")
    }
    return img
}

func color(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1.0) -> CGColor {
    CGColor(colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!, components: [r/255.0, g/255.0, b/255.0, a])!
}

func makeContext(w: Int, h: Int) -> CGContext {
    let cs = CGColorSpace(name: CGColorSpace.sRGB)!
    guard let ctx = CGContext(
        data: nil, width: w, height: h,
        bitsPerComponent: 8, bytesPerRow: w * 4, space: cs,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { fatalError("Failed to create CGContext") }
    ctx.interpolationQuality = .high
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    ctx.setAllowsFontSmoothing(true)
    ctx.setShouldSmoothFonts(true)
    ctx.translateBy(x: 0, y: CGFloat(h))
    ctx.scaleBy(x: 1, y: -1)
    return ctx
}

func drawImageTopLeft(_ ctx: CGContext, _ img: CGImage, rect: CGRect) {
    ctx.saveGState()
    ctx.translateBy(x: rect.origin.x, y: rect.origin.y + rect.size.height)
    ctx.scaleBy(x: 1, y: -1)
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: rect.size.width, height: rect.size.height))
    ctx.restoreGState()
}

func drawSubImageTopLeft(_ ctx: CGContext, _ img: CGImage, srcRect: CGRect, dstRect: CGRect) {
    let cropRect = CGRect(
        x: srcRect.origin.x.rounded(),
        y: srcRect.origin.y.rounded(),
        width: max(1, srcRect.size.width.rounded()),
        height: max(1, srcRect.size.height.rounded())
    )
    if let sub = img.cropping(to: cropRect) {
        drawImageTopLeft(ctx, sub, rect: dstRect)
    }
}

func drawPlasterBg(_ ctx: CGContext, w: CGFloat, h: CGFloat) {
    let cs = CGColorSpace(name: CGColorSpace.sRGB)!
    let colors = [color(247, 243, 234), color(241, 235, 224), color(231, 224, 211)] as CFArray
    let grad = CGGradient(colorsSpace: cs, colors: colors, locations: [0.0, 0.55, 1.0])!
    ctx.drawLinearGradient(grad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: w, y: h), options: [])

    let glowColors = [color(255, 253, 247, 0.45), color(255, 253, 247, 0.0)] as CFArray
    let glowGrad = CGGradient(colorsSpace: cs, colors: glowColors, locations: [0.0, 1.0])!
    ctx.drawRadialGradient(
        glowGrad,
        startCenter: CGPoint(x: w * 0.16, y: h * 0.10), startRadius: 0,
        endCenter: CGPoint(x: w * 0.18, y: h * 0.14), endRadius: w * 0.80,
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
}

func drawProdigiFrame(_ ctx: CGContext, frameImg: CGImage, ax: CGFloat, ay: CGFloat, aw: CGFloat, ah: CGFloat, b: CGFloat) {
    let sx: [CGFloat] = [238, 282, 969, 1014]
    let sy: [CGFloat] = [95, 140, 1110, 1155]
    let dx: [CGFloat] = [ax - b, ax, ax + aw, ax + aw + b]
    let dy: [CGFloat] = [ay - b, ay, ay + ah, ay + ah + b]
    for r in 0..<3 {
        for c in 0..<3 {
            if r == 1 && c == 1 { continue }
            let src = CGRect(x: sx[c], y: sy[r], width: sx[c+1] - sx[c], height: sy[r+1] - sy[r])
            let dst = CGRect(x: dx[c], y: dy[r], width: dx[c+1] - dx[c], height: dy[r+1] - dy[r])
            drawSubImageTopLeft(ctx, frameImg, srcRect: src, dstRect: dst)
        }
    }
}

func drawFramedMap(_ ctx: CGContext, art: CGImage, frameImg: CGImage, fx: CGFloat, fy: CGFloat, fw: CGFloat, fh: CGFloat, b: CGFloat, paperBg: CGColor, shadowScale: CGFloat = 1.0, glassSheen: Bool = false) {
    let ax = fx + b
    let ay = fy + b
    let aw = fw - 2 * b
    let ah = fh - 2 * b

    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 6 * shadowScale, height: -14 * shadowScale), blur: 24 * shadowScale, color: color(26, 34, 28, 0.27))
    ctx.setFillColor(paperBg)
    ctx.fill(CGRect(x: fx + 1, y: fy + 1, width: fw - 2, height: fh - 2))
    ctx.restoreGState()

    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 2 * shadowScale, height: -4 * shadowScale), blur: 6 * shadowScale, color: color(18, 24, 20, 0.18))
    ctx.setFillColor(paperBg)
    ctx.fill(CGRect(x: fx + 1, y: fy + 1, width: fw - 2, height: fh - 2))
    ctx.restoreGState()

    ctx.setFillColor(paperBg)
    ctx.fill(CGRect(x: ax, y: ay, width: aw, height: ah))

    let artRatio = CGFloat(art.width) / CGFloat(art.height)
    let boxRatio = aw / ah
    var dw = aw, dh = ah
    if abs(artRatio - boxRatio) > 0.004 {
        if artRatio > boxRatio { dh = aw / artRatio } else { dw = ah * artRatio }
    }
    drawImageTopLeft(ctx, art, rect: CGRect(x: ax + (aw - dw)/2, y: ay + (ah - dh)/2, width: dw, height: dh))

    if glassSheen {
        // Subtle diagonal museum-glazing sheen + studio vignette so scraper cannot pull flat digital plate
        ctx.saveGState()
        ctx.clip(to: CGRect(x: ax, y: ay, width: aw, height: ah))
        let cs = CGColorSpace(name: CGColorSpace.sRGB)!
        let sheenColors = [
            color(255, 252, 245, 0.00),
            color(255, 253, 248, 0.09),
            color(255, 253, 248, 0.03),
            color(255, 252, 245, 0.00),
            color(30, 26, 20, 0.05)
        ] as CFArray
        let grad = CGGradient(colorsSpace: cs, colors: sheenColors, locations: [0.0, 0.24, 0.42, 0.65, 1.0])!
        ctx.drawLinearGradient(grad, start: CGPoint(x: ax, y: ay), end: CGPoint(x: ax + aw, y: ay + ah), options: [])
        ctx.restoreGState()
    }

    ctx.setStrokeColor(color(20, 24, 20, 0.14))
    ctx.setLineWidth(1.0)
    ctx.stroke(CGRect(x: ax + 0.5, y: ay + 0.5, width: aw - 1, height: ah - 1))

    drawProdigiFrame(ctx, frameImg: frameImg, ax: ax, ay: ay, aw: aw, ah: ah, b: b)
}

func drawUnframedPaperPrint(_ ctx: CGContext, art: CGImage, fx: CGFloat, fy: CGFloat, fw: CGFloat, fh: CGFloat, paperBg: CGColor, pad: CGFloat = 10, studioSheen: Bool = false) {
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 7, height: -16), blur: 28, color: color(34, 40, 36, 0.24))
    ctx.setFillColor(paperBg)
    ctx.fill(CGRect(x: fx, y: fy, width: fw, height: fh))
    ctx.restoreGState()

    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 1.5, height: -3), blur: 5, color: color(24, 28, 25, 0.16))
    ctx.setFillColor(paperBg)
    ctx.fill(CGRect(x: fx, y: fy, width: fw, height: fh))
    ctx.restoreGState()

    ctx.setFillColor(paperBg)
    ctx.fill(CGRect(x: fx, y: fy, width: fw, height: fh))

    let aw = fw - 2 * pad
    let ah = fh - 2 * pad
    let artRatio = CGFloat(art.width) / CGFloat(art.height)
    let boxRatio = aw / ah
    var dw = aw, dh = ah
    if abs(artRatio - boxRatio) > 0.004 {
        if artRatio > boxRatio { dh = aw / artRatio } else { dw = ah * artRatio }
    }
    drawImageTopLeft(ctx, art, rect: CGRect(x: fx + pad + (aw - dw)/2, y: fy + pad + (ah - dh)/2, width: dw, height: dh))

    if studioSheen {
        ctx.saveGState()
        ctx.clip(to: CGRect(x: fx, y: fy, width: fw, height: fh))
        let cs = CGColorSpace(name: CGColorSpace.sRGB)!
        let sheenColors = [
            color(255, 252, 245, 0.06),
            color(255, 252, 245, 0.00),
            color(32, 28, 22, 0.05)
        ] as CFArray
        let grad = CGGradient(colorsSpace: cs, colors: sheenColors, locations: [0.0, 0.48, 1.0])!
        ctx.drawLinearGradient(grad, start: CGPoint(x: fx, y: fy), end: CGPoint(x: fx + fw, y: fy + fh), options: [])
        ctx.restoreGState()
    }

    ctx.setStrokeColor(color(255, 253, 248, 0.85))
    ctx.setLineWidth(1.2)
    ctx.move(to: CGPoint(x: fx + 0.6, y: fy + fh - 0.6))
    ctx.addLine(to: CGPoint(x: fx + 0.6, y: fy + 0.6))
    ctx.addLine(to: CGPoint(x: fx + fw - 0.6, y: fy + 0.6))
    ctx.strokePath()

    ctx.setStrokeColor(color(115, 108, 94, 0.26))
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: fx + fw - 0.5, y: fy + 1))
    ctx.addLine(to: CGPoint(x: fx + fw - 0.5, y: fy + fh - 0.5))
    ctx.addLine(to: CGPoint(x: fx + 1, y: fy + fh - 0.5))
    ctx.strokePath()
}

// Anti-Scrape / Anti-Upres Optical Band-Limiter:
// Smoothly downsamples map to 420px long edge + gentle 0.45px Gaussian rolloff (ZERO blocky pixelation)
// so it looks refined & smooth at mobile scale (390w) while micro-typography & fine contour lines
// cannot be zoomed in, upscaled, or counterfeited into a printable master.
func makeAntiScrapeArt(_ img: CGImage, maxLongEdge: Int = 420, blurRadius: Double = 0.45) -> CGImage {
    let w = img.width
    let h = img.height
    let scale = Double(maxLongEdge) / Double(max(w, h))
    let tw = max(64, Int((Double(w) * scale).rounded()))
    let th = max(64, Int((Double(h) * scale).rounded()))

    let cs = CGColorSpace(name: CGColorSpace.sRGB)!
    guard let smallCtx = CGContext(
        data: nil, width: tw, height: th,
        bitsPerComponent: 8, bytesPerRow: tw * 4, space: cs,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { fatalError("smallCtx failed") }
    smallCtx.interpolationQuality = .high
    smallCtx.draw(img, in: CGRect(x: 0, y: 0, width: tw, height: th))
    guard let downsampled = smallCtx.makeImage() else { fatalError("downsampled makeImage failed") }

    let ciIn = CIImage(cgImage: downsampled)
    let clamped = ciIn.clampedToExtent()
    guard let blur = CIFilter(name: "CIGaussianBlur") else { return downsampled }
    blur.setValue(clamped, forKey: kCIInputImageKey)
    blur.setValue(blurRadius, forKey: kCIInputRadiusKey)
    guard let blurred = blur.outputImage?.cropped(to: ciIn.extent),
          let outCG = ciContext.createCGImage(blurred, from: ciIn.extent) else {
        return downsampled
    }
    return outCG
}

func drawCenteredText(_ ctx: CGContext, text: String, cx: CGFloat, baselineY: CGFloat, fontName: String, size: CGFloat, fg: CGColor, tracking: CGFloat = 0.0) {
    let font = CTFontCreateWithName(fontName as CFString, size, nil)
    let attrs: [NSAttributedString.Key: Any] = [
        NSAttributedString.Key(rawValue: kCTFontAttributeName as String): font,
        NSAttributedString.Key(rawValue: kCTForegroundColorAttributeName as String): fg,
        NSAttributedString.Key(rawValue: kCTKernAttributeName as String): tracking,
    ]
    let attrStr = NSAttributedString(string: text, attributes: attrs)
    let line = CTLineCreateWithAttributedString(attrStr)
    let width = CTLineGetTypographicBounds(line, nil, nil, nil)

    ctx.saveGState()
    ctx.translateBy(x: cx - CGFloat(width) / 2.0, y: baselineY)
    ctx.scaleBy(x: 1, y: -1)
    ctx.textMatrix = .identity
    ctx.textPosition = .zero
    CTLineDraw(line, ctx)
    ctx.restoreGState()
}

func saveJPEG(_ ctx: CGContext, to path: String, quality: CGFloat = 0.92, mobileProofPath: String? = nil) {
    guard let img = ctx.makeImage() else { fatalError("makeImage failed") }
    let url = URL(fileURLWithPath: path) as CFURL
    guard let dest = CGImageDestinationCreateWithURL(url, "public.jpeg" as CFString, 1, nil) else {
        fatalError("CGImageDestination failed for \(path)")
    }
    CGImageDestinationAddImage(dest, img, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    guard CGImageDestinationFinalize(dest) else { fatalError("Finalize JPEG failed for \(path)") }

    if let mp = mobileProofPath {
        let targetW = 390
        let targetH = Int((Double(img.height) * Double(targetW) / Double(img.width)).rounded())
        let mctx = makeContext(w: targetW, h: targetH)
        drawImageTopLeft(mctx, img, rect: CGRect(x: 0, y: 0, width: targetW, height: targetH))
        if let mimg = mctx.makeImage(),
           let mdest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: mp) as CFURL, "public.jpeg" as CFString, 1, nil) {
            CGImageDestinationAddImage(mdest, mimg, [kCGImageDestinationLossyCompressionQuality: 0.90] as CFDictionary)
            CGImageDestinationFinalize(mdest)
        }
    }
}

struct EditionPack {
    let id: String
    let titleUpper: String
    let subtitle: String
    let sizeLine: String
    let artPath: String
    let detailPath: String?
    let detailCrop: CGRect? // crop from detailPath (300-DPI master) if set, else artPath
    let detailTitle: String
    let detailCaption: String
    let detail2Crop: CGRect? // optional 2nd up-close 300-DPI macro detail slide (e.g. 3D swatches/inserts)
    let detail2Title: String?
    let detail2Caption: String?
    let paperBg: CGColor
    let unframedOnly: Bool
    let isPortrait: Bool
}

let frameNat   = loadCGImage("prints/assets/product-templates/frame-natural.png")
let roomScene  = loadCGImage("prints/assets/mockups/living-room-wall-v2.png")
let studioFlat = loadCGImage("prints/assets/mockups/studio-scene-v1.png")

let inkDark = color(33, 53, 43)
let inkSub  = color(62, 76, 68)
let inkDisc = color(44, 62, 53)
let inkRule = color(35, 56, 46, 0.22)

let packs: [EditionPack] = [
    EditionPack(
        id: "maui-1942-geology",
        titleUpper: "MAUI 1942 GEOLOGIC SURVEY",
        subtitle: "Stearns & Macdonald Bulletin 7  ·  3D Raytraced Relief",
        sizeLine: "36×24 in Archival Print  ·  Ships Unframed or Framed",
        artPath: "prints/assets/studio/maui-1942-geology.jpg",
        detailPath: "output/prodigi-ready-2026-12-11/maui-1942-geology-v2/maui-1942-geology-v2-36x24-unframed.jpg",
        detailCrop: CGRect(x: 4440, y: 2840, width: 3456, height: 2592),
        detailTitle: "Haleakalā Crater, Koʻolau & Kaupō Gaps",
        detailCaption: "300 DPI master crop of sculpted Haleakalā relief, volcanic flows, and 1942 linework",
        detail2Crop: CGRect(x: 6750, y: 0, width: 3040, height: 2212),
        detail2Title: "Keʻanae & Nāhiku Inserts + 3D Legend Tiles",
        detail2Caption: "300 DPI master crop of East Maui geologic inserts, raised rock swatches, and section profile",
        paperBg: color(228, 221, 201),
        unframedOnly: false,
        isPortrait: false
    ),
    EditionPack(
        id: "hawaii-1945-geology",
        titleUpper: "BIG ISLAND 1945 GEOLOGIC SURVEY",
        subtitle: "Stearns & Macdonald Bulletin 9  ·  3D Raytraced Relief",
        sizeLine: "24×36 in Portrait Print  ·  Ships Unframed or Framed",
        artPath: "prints/assets/studio/hawaii-1945-geology.jpg",
        detailPath: "output/prodigi-ready-2026-12-11/hawaii-1945-geology/hawaii-1945-geology-24x36-unframed.jpg",
        detailCrop: CGRect(x: 3232, y: 3910, width: 3888, height: 2916),
        detailTitle: "Kīlauea Caldera & East Rift Zone",
        detailCaption: "300 DPI master crop of Kīlauea crater, historic lava flows, and sculpted 1945 relief",
        detail2Crop: CGRect(x: 3989, y: 6420, width: 2960, height: 2220),
        detail2Title: "Raised 3D Rock-Unit Swatches & Geologic Key",
        detail2Caption: "300 DPI master crop of beveled 1945 Stearns & Macdonald volcanic formation swatches",
        paperBg: color(230, 224, 209),
        unframedOnly: false,
        isPortrait: true
    ),
    EditionPack(
        id: "oahu-1938-geology",
        titleUpper: "OʻAHU 1938 GEOLOGIC SURVEY",
        subtitle: "Harold T. Stearns Bulletin 2  ·  3D Raytraced Relief",
        sizeLine: "36×24 in Archival Print  ·  Ships Unframed or Framed",
        artPath: "prints/assets/studio/oahu-1938-geology.jpg",
        detailPath: "output/prodigi-ready-2026-12-11/oahu-1938-geology/oahu-1938-geology-36x24-unframed.jpg",
        detailCrop: CGRect(x: 6200, y: 4118, width: 2852, height: 2139),
        detailTitle: "Koʻolau Pali, Honolulu & Diamond Head",
        detailCaption: "300 DPI master crop across Koʻolau ridges, Honolulu shoreline, and Diamond Head crater",
        detail2Crop: CGRect(x: 1010, y: 346, width: 2808, height: 2106),
        detail2Title: "Raised 1938 Honolulu Inset & Kaʻena Point",
        detail2Caption: "300 DPI master crop of the elevated 1938 Honolulu street plinth and sculpted Waiʻanae coast",
        paperBg: color(230, 223, 208),
        unframedOnly: false,
        isPortrait: false
    ),
    EditionPack(
        id: "kauai-1912-topo",
        titleUpper: "KAUAʻI 1912 TOPOGRAPHIC SURVEY",
        subtitle: "U.S. Geological Survey 1:62,500  ·  3D Raytraced Relief",
        sizeLine: "36×24 in Archival Print  ·  Ships Unframed or Framed",
        artPath: "prints/assets/studio/kauai-1912-topo.jpg",
        detailPath: "output/prodigi-ready-2026-12-11/kauai-1912-topo/kauai-1912-topo-36x24-unframed.jpg",
        detailCrop: CGRect(x: 2160, y: 1710, width: 3780, height: 2835),
        detailTitle: "Nā Pali Cliffs & Waimea Canyon",
        detailCaption: "300 DPI master crop of 1912 USGS contour relief along Nā Pali Coast and Waimea Canyon",
        detail2Crop: CGRect(x: 7020, y: 4860, width: 2640, height: 1980),
        detail2Title: "25 Beveled 3D Legend Tiles & Kīpū Kai Coast",
        detail2Caption: "300 DPI master crop of raised 1912 USGS topographic tiles and Haʻupu Ridge relief",
        paperBg: color(221, 215, 199),
        unframedOnly: false,
        isPortrait: false
    ),
    EditionPack(
        id: "maui-relief-archival",
        titleUpper: "MAUI ISLAND RELIEF · ARCHIVAL",
        subtitle: "1954 to 1957 USGS 1:24,000 Quads & NOAA Multibeam Bathymetry",
        sizeLine: "36×24 in Wide Relief  ·  Ships Unframed or Framed",
        artPath: "prints/assets/studio/maui-relief-archival.jpg",
        detailPath: nil,
        detailCrop: CGRect(x: 170, y: 120, width: 680, height: 510),
        detailTitle: "West Maui Ridges & Seafloor Bathymetry",
        detailCaption: "Close-up of 1954 to 1957 USGS contours, sculpted ʻĪao valleys, and NOAA multibeam soundings",
        detail2Crop: nil, detail2Title: nil, detail2Caption: nil,
        paperBg: color(239, 229, 203),
        unframedOnly: false,
        isPortrait: false
    ),
    EditionPack(
        id: "maui-relief-orange-sunshine",
        titleUpper: "MAUI ISLAND RELIEF · ORANGE SUNSHINE",
        subtitle: "1954 to 1957 USGS Quads & Sculpted Seafloor Bathymetry",
        sizeLine: "36×24 in Wide Relief  ·  Ships Unframed or Framed",
        artPath: "prints/assets/studio/maui-relief-orange-sunshine.jpg",
        detailPath: nil,
        detailCrop: CGRect(x: 860, y: 470, width: 720, height: 540),
        detailTitle: "Haleakalā Crater & Kaupō Coastline",
        detailCaption: "Close-up of East Maui volcanic relief, NPS trails, and sunset-amber seafloor bathymetry",
        detail2Crop: nil, detail2Title: nil, detail2Caption: nil,
        paperBg: color(255, 243, 216),
        unframedOnly: false,
        isPortrait: false
    ),
    EditionPack(
        id: "maui-relief-rosewood",
        titleUpper: "MAUI ISLAND RELIEF · ROSEWOOD",
        subtitle: "1954 to 1957 USGS Quads & Sculpted Seafloor Bathymetry",
        sizeLine: "36×24 in Wide Relief  ·  Ships Unframed or Framed",
        artPath: "prints/assets/studio/maui-relief-rosewood.jpg",
        detailPath: nil,
        detailCrop: CGRect(x: 240, y: 520, width: 760, height: 570),
        detailTitle: "Mākena Reefs & ʻAlalākeiki Channel",
        detailCaption: "Close-up of dusty rose-pink reef shelves, soundings, and South Maui volcanic slopes",
        detail2Crop: nil, detail2Title: nil, detail2Caption: nil,
        paperBg: color(247, 236, 231),
        unframedOnly: false,
        isPortrait: false
    ),
    EditionPack(
        id: "haleakala-geology",
        titleUpper: "HALEAKALĀ CRATER GEOLOGY",
        subtitle: "Gordon A. Macdonald 1978 USGS Map I-1088  ·  3D Relief",
        sizeLine: "24×28 & 36×42 in Gallery Sheet  ·  Ships Unframed Only",
        artPath: "prints/assets/studio/haleakala-geology.jpg",
        detailPath: nil,
        detailCrop: CGRect(x: 365, y: 315, width: 720, height: 540),
        detailTitle: "Crater Floor Cinder Cones & NPS Trails",
        detailCaption: "Close-up of sculpted cinder cones, Hōlua Cabin, Kapalaoa, and Palikū trail",
        detail2Crop: nil, detail2Title: nil, detail2Caption: nil,
        paperBg: color(239, 229, 203),
        unframedOnly: true,
        isPortrait: true
    ),
    EditionPack(
        id: "south-maui-geology",
        titleUpper: "SOUTH MAUI · KĪHEI, WAILEA & MĀKENA",
        subtitle: "USGS Volcanic Flows & 2.4× Lidar Terrain Relief",
        sizeLine: "20×28 in Portrait Print  ·  Ships Unframed or Framed",
        artPath: "prints/assets/studio/south-maui-geology.jpg",
        detailPath: nil,
        detailCrop: CGRect(x: 300, y: 768, width: 760, height: 570),
        detailTitle: "Wailea, Mākena & Puʻu Ōlaʻi Cinder Cones",
        detailCaption: "Close-up of coastal beaches, county lidar footprints, and sculpted Haleakalā rift flows",
        detail2Crop: nil, detail2Title: nil, detail2Caption: nil,
        paperBg: color(231, 220, 200),
        unframedOnly: false,
        isPortrait: true
    ),
    EditionPack(
        id: "west-maui-geology",
        titleUpper: "WEST MAUI · KAPALUA, KĀʻANAPALI & LĀHAINĀ",
        subtitle: "USGS Volcanic Flows & 2.4× Lidar Terrain Relief",
        sizeLine: "20×28 in Portrait Print  ·  Ships Unframed or Framed",
        artPath: "prints/assets/studio/west-maui-geology.jpg",
        detailPath: nil,
        detailCrop: CGRect(x: 205, y: 372, width: 840, height: 630),
        detailTitle: "Kapalua, Kāʻanapali & Deep West Maui Valleys",
        detailCaption: "Close-up of sculpted West Maui canyons, coastal beaches, and 25 m volcanic relief contours",
        detail2Crop: nil, detail2Title: nil, detail2Caption: nil,
        paperBg: color(231, 220, 200),
        unframedOnly: false,
        isPortrait: true
    ),
]

let W: CGFloat = 1080
let H: CGFloat = 1350

for (idx, p) in packs.enumerated() {
    let dir = "\(PACK_DIR)/\(String(format: "%02d", idx + 1))-\(p.id)"
    try? fm.createDirectory(atPath: dir, withIntermediateDirectories: true)

    let art = loadCGImage(p.artPath)
    let artRatio = CGFloat(art.width) / CGFloat(art.height)

    // =========================================================================
    // SLIDE 1: PRODUCT RENDER (Living Room Wall for framed editions;
    //          Museum Studio Flat-Lay for unframed-only Haleakala)
    // =========================================================================
    do {
        let ctx = makeContext(w: Int(W), h: Int(H))
        drawPlasterBg(ctx, w: W, h: H)
        let sceneH: CGFloat = 1068

        if p.unframedOnly {
            // Architectural warm plaster gallery presentation for Haleakala (unframed archival paper sheet ONLY!)
            // Visually distinct from Slide 3's plumeria flat-lay studio surface
            let fh: CGFloat = 820
            let fw = (fh * artRatio).rounded()
            let fx = ((W - fw) / 2).rounded()
            let fy = ((sceneH - fh) / 2).rounded()
            let roomArt = makeAntiScrapeArt(art, maxLongEdge: 440, blurRadius: 0.40)
            drawUnframedPaperPrint(ctx, art: roomArt, fx: fx, fy: fy, fw: fw, fh: fh, paperBg: p.paperBg, pad: 14, studioSheen: true)
        } else {
            // Coastal Living Room Wall scene matching pathfindr.world product preview
            let roomZoom: CGFloat = 1.04
            let sc = (sceneH / CGFloat(roomScene.height)) * roomZoom
            let dw = CGFloat(roomScene.width) * sc
            let dh = CGFloat(roomScene.height) * sc
            let rx = W / 2 - 761 * sc
            let ry: CGFloat = -22

            ctx.saveGState()
            ctx.clip(to: CGRect(x: 0, y: 0, width: W, height: sceneH))
            drawImageTopLeft(ctx, roomScene, rect: CGRect(x: rx, y: ry, width: dw, height: dh))

            let bRoom: CGFloat = 12
            let mapW: CGFloat
            let mapH: CGFloat
            let fy: CGFloat
            if p.isPortrait {
                // Sofa cushions begin around y ~ 640 in this scaled crop; hang portrait cleanly at y=98..604
                mapH = 472
                mapW = (mapH * artRatio).rounded()
                fy = 104
            } else {
                // Wide 36x24 hangs grandly above sofa at y=162..562
                mapW = 576
                mapH = (mapW / artRatio).rounded()
                fy = 158
            }
            let fw = mapW + 2 * bRoom
            let fh = mapH + 2 * bRoom
            let fx = ((W - fw) / 2).rounded()
            let roomArt = makeAntiScrapeArt(art, maxLongEdge: 440, blurRadius: 0.42)
            drawFramedMap(ctx, art: roomArt, frameImg: frameNat, fx: fx, fy: fy, fw: fw, fh: fh, b: bRoom, paperBg: p.paperBg, shadowScale: 1.25, glassSheen: true)
            ctx.restoreGState()
        }

        // Bottom gallery plaque
        ctx.setFillColor(color(243, 238, 228))
        ctx.fill(CGRect(x: 0, y: sceneH, width: W, height: H - sceneH))
        ctx.setStrokeColor(color(35, 56, 46, 0.16))
        ctx.setLineWidth(1.0)
        ctx.move(to: CGPoint(x: 0, y: sceneH + 0.5))
        ctx.addLine(to: CGPoint(x: W, y: sceneH + 0.5))
        ctx.strokePath()

        let titleSize: CGFloat = p.titleUpper.count > 36 ? 25.5 : 30.0
        drawCenteredText(ctx, text: p.titleUpper, cx: W/2, baselineY: sceneH + 74, fontName: ebRegularName, size: titleSize, fg: inkDark, tracking: 3.4)
        drawCenteredText(ctx, text: p.subtitle, cx: W/2, baselineY: sceneH + 114, fontName: ebItalicName, size: 22, fg: inkSub, tracking: 0.15)
        ctx.setStrokeColor(inkRule)
        ctx.setLineWidth(1.0)
        ctx.move(to: CGPoint(x: W/2 - 64, y: sceneH + 144))
        ctx.addLine(to: CGPoint(x: W/2 + 64, y: sceneH + 144))
        ctx.strokePath()
        drawCenteredText(ctx, text: p.sizeLine.uppercased(), cx: W/2, baselineY: sceneH + 188, fontName: ebRegularName, size: 17.5, fg: inkDisc, tracking: 1.8)
        drawCenteredText(ctx, text: "PATHFINDR  ·  DESIGNED IN MAUI, HAWAIʻI", cx: W/2, baselineY: sceneH + 228, fontName: ebRegularName, size: 15.5, fg: inkSub, tracking: 2.2)

        saveJPEG(ctx, to: "\(dir)/01-product-room.jpg", quality: 0.92,
                 mobileProofPath: "\(QA_DIR)/\(p.id)-01_390w.jpg")
    }

    // =========================================================================
    // SLIDE 2: UP-CLOSE 300-DPI MACRO DETAIL SHOT
    // =========================================================================
    do {
        let ctx = makeContext(w: Int(W), h: Int(H))
        drawPlasterBg(ctx, w: W, h: H)

        drawCenteredText(ctx, text: p.detail2Crop != nil ? "UP-CLOSE PRINT DETAIL  ·  1 OF 2" : "UP-CLOSE PRINT DETAIL", cx: W/2, baselineY: 96, fontName: ebRegularName, size: 22, fg: inkDisc, tracking: 3.6)
        drawCenteredText(ctx, text: p.titleUpper, cx: W/2, baselineY: 138, fontName: ebItalicName, size: 26, fg: inkDark, tracking: 0.4)
        ctx.setStrokeColor(inkRule)
        ctx.setLineWidth(1.0)
        ctx.move(to: CGPoint(x: W/2 - 72, y: 162))
        ctx.addLine(to: CGPoint(x: W/2 + 72, y: 162))
        ctx.strokePath()

        // Generous 956x717 (4:3) crisp archival macro detail plate with subtle shadow
        let pw: CGFloat = 956
        let ph: CGFloat = 717
        let px: CGFloat = (W - pw) / 2
        let py: CGFloat = 200

        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 6, height: -14), blur: 26, color: color(28, 36, 30, 0.22))
        ctx.setFillColor(p.paperBg)
        ctx.fill(CGRect(x: px, y: py, width: pw, height: ph))
        ctx.restoreGState()

        if let dPath = p.detailPath {
            let dImg = loadCGImage(dPath)
            if let crop = p.detailCrop {
                drawSubImageTopLeft(ctx, dImg, srcRect: crop, dstRect: CGRect(x: px, y: py, width: pw, height: ph))
            } else {
                drawImageTopLeft(ctx, dImg, rect: CGRect(x: px, y: py, width: pw, height: ph))
            }
        } else if let crop = p.detailCrop {
            drawSubImageTopLeft(ctx, art, srcRect: crop, dstRect: CGRect(x: px, y: py, width: pw, height: ph))
        }

        // Crisp fine archival hairline border around macro plate
        ctx.setStrokeColor(color(33, 53, 43, 0.22))
        ctx.setLineWidth(1.2)
        ctx.stroke(CGRect(x: px + 0.6, y: py + 0.6, width: pw - 1.2, height: ph - 1.2))

        // Museum detail caption below (zero overlap on map!)
        drawCenteredText(ctx, text: p.detailTitle, cx: W/2, baselineY: 1004, fontName: ebRegularName, size: 30, fg: inkDark, tracking: 0.6)
        drawCenteredText(ctx, text: p.detailCaption, cx: W/2, baselineY: 1048, fontName: ebItalicName, size: 21, fg: inkSub, tracking: 0.1)

        ctx.setStrokeColor(inkRule)
        ctx.setLineWidth(1.0)
        ctx.move(to: CGPoint(x: W/2 - 64, y: 1106))
        ctx.addLine(to: CGPoint(x: W/2 + 64, y: 1106))
        ctx.strokePath()

        drawCenteredText(ctx, text: p.unframedOnly ? "PRINTED AT 300 DPI ON ARCHIVAL FINE ART MATTE" : "PRINTED AT 300 DPI ON ARCHIVAL MATTE & COTTON RAG", cx: W/2, baselineY: 1168, fontName: ebRegularName, size: 17.5, fg: inkDisc, tracking: 2.0)
        drawCenteredText(ctx, text: "PATHFINDR  ·  PATHFINDR.WORLD", cx: W/2, baselineY: 1212, fontName: ebRegularName, size: 16, fg: inkSub, tracking: 2.4)

        saveJPEG(ctx, to: "\(dir)/02-macro-detail.jpg", quality: 0.93,
                 mobileProofPath: "\(QA_DIR)/\(p.id)-02_390w.jpg")
    }

    // =========================================================================
    // OPTIONAL SLIDE 3 (4-SLIDE PACKS): SECOND UP-CLOSE 300-DPI MACRO DETAIL
    // (Raised 3D legend swatches, historic inserts, or cross-section craft)
    // =========================================================================
    let hasSecondDetail = (p.detail2Crop != nil && p.detail2Title != nil && p.detail2Caption != nil)
    if hasSecondDetail, let crop2 = p.detail2Crop, let title2 = p.detail2Title, let cap2 = p.detail2Caption {
        let ctx = makeContext(w: Int(W), h: Int(H))
        drawPlasterBg(ctx, w: W, h: H)

        drawCenteredText(ctx, text: "UP-CLOSE PRINT DETAIL  ·  2 OF 2", cx: W/2, baselineY: 96, fontName: ebRegularName, size: 22, fg: inkDisc, tracking: 3.6)
        drawCenteredText(ctx, text: p.titleUpper, cx: W/2, baselineY: 138, fontName: ebItalicName, size: 26, fg: inkDark, tracking: 0.4)
        ctx.setStrokeColor(inkRule)
        ctx.setLineWidth(1.0)
        ctx.move(to: CGPoint(x: W/2 - 72, y: 162))
        ctx.addLine(to: CGPoint(x: W/2 + 72, y: 162))
        ctx.strokePath()

        let pw: CGFloat = 956
        let ph: CGFloat = (pw * crop2.height / crop2.width).rounded()
        let px: CGFloat = (W - pw) / 2
        let py: CGFloat = (200 + (717 - ph) / 2).rounded()

        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 6, height: -14), blur: 26, color: color(28, 36, 30, 0.22))
        ctx.setFillColor(p.paperBg)
        ctx.fill(CGRect(x: px, y: py, width: pw, height: ph))
        ctx.restoreGState()

        if let dPath = p.detailPath {
            let dImg = loadCGImage(dPath)
            drawSubImageTopLeft(ctx, dImg, srcRect: crop2, dstRect: CGRect(x: px, y: py, width: pw, height: ph))
        } else {
            drawSubImageTopLeft(ctx, art, srcRect: crop2, dstRect: CGRect(x: px, y: py, width: pw, height: ph))
        }

        ctx.setStrokeColor(color(33, 53, 43, 0.22))
        ctx.setLineWidth(1.2)
        ctx.stroke(CGRect(x: px + 0.6, y: py + 0.6, width: pw - 1.2, height: ph - 1.2))

        drawCenteredText(ctx, text: title2, cx: W/2, baselineY: 1004, fontName: ebRegularName, size: 30, fg: inkDark, tracking: 0.6)
        drawCenteredText(ctx, text: cap2, cx: W/2, baselineY: 1048, fontName: ebItalicName, size: 21, fg: inkSub, tracking: 0.1)

        ctx.setStrokeColor(inkRule)
        ctx.setLineWidth(1.0)
        ctx.move(to: CGPoint(x: W/2 - 64, y: 1106))
        ctx.addLine(to: CGPoint(x: W/2 + 64, y: 1106))
        ctx.strokePath()

        drawCenteredText(ctx, text: p.unframedOnly ? "PRINTED AT 300 DPI ON ARCHIVAL FINE ART MATTE" : "PRINTED AT 300 DPI ON ARCHIVAL MATTE & COTTON RAG", cx: W/2, baselineY: 1168, fontName: ebRegularName, size: 17.5, fg: inkDisc, tracking: 2.0)
        drawCenteredText(ctx, text: "PATHFINDR  ·  PATHFINDR.WORLD", cx: W/2, baselineY: 1212, fontName: ebRegularName, size: 16, fg: inkSub, tracking: 2.4)

        saveJPEG(ctx, to: "\(dir)/03-macro-detail-craft.jpg", quality: 0.93,
                 mobileProofPath: "\(QA_DIR)/\(p.id)-03-craft_390w.jpg")
    }

    // =========================================================================
    // FINAL SLIDE: SMOOTH REDUCED-QUALITY ANTI-SCRAPE / ANTI-UPRES FULL OVERVIEW
    // (NOT pixelated: velvety optical band-limit 420px long edge + 0.45px rolloff
    //  + subtle studio glazing sheen so zooming/upressing recovers zero fine detail)
    // =========================================================================
    do {
        let ctx = makeContext(w: Int(W), h: Int(H))
        drawPlasterBg(ctx, w: W, h: H)

        let studioH: CGFloat = 1076
        ctx.saveGState()
        ctx.clip(to: CGRect(x: 0, y: 0, width: W, height: studioH))
        let sc = max(W / CGFloat(studioFlat.width), studioH / CGFloat(studioFlat.height))
        let dw = CGFloat(studioFlat.width) * sc
        let dh = CGFloat(studioFlat.height) * sc
        drawImageTopLeft(ctx, studioFlat, rect: CGRect(x: (W - dw)/2, y: (studioH - dh)/2, width: dw, height: dh))
        ctx.restoreGState()

        // Tightened smooth optical band-limited artwork (420px long edge + 0.45px Gaussian rolloff):
        // Velvety & non-pixelated at feed/phone scale, while ~25.7x linear (~660x area) below the
        // 10,800px 300-DPI master so fine USGS labels/contours cannot be zoomed or AI-upscaled.
        let protectedArt = makeAntiScrapeArt(art, maxLongEdge: 420, blurRadius: 0.45)

        if p.unframedOnly {
            let fh: CGFloat = 688
            let fw = (fh * artRatio).rounded()
            let fx = ((W - fw) / 2).rounded()
            let fy = ((studioH - fh) / 2 + 12).rounded()
            drawUnframedPaperPrint(ctx, art: protectedArt, fx: fx, fy: fy, fw: fw, fh: fh, paperBg: p.paperBg, pad: 12, studioSheen: true)
        } else {
            let b: CGFloat = 13
            let mapW: CGFloat
            let mapH: CGFloat
            if p.isPortrait {
                mapH = 684
                mapW = (mapH * artRatio).rounded()
            } else {
                mapW = 706
                mapH = (mapW / artRatio).rounded()
            }
            let fw = mapW + 2 * b
            let fh = mapH + 2 * b
            let fx = ((W - fw) / 2 + 8).rounded()
            let fy = ((studioH - fh) / 2 + 10).rounded()
            drawFramedMap(ctx, art: protectedArt, frameImg: frameNat, fx: fx, fy: fy, fw: fw, fh: fh, b: b, paperBg: p.paperBg, shadowScale: 1.25, glassSheen: true)
        }

        // Crisp museum plaque below (text is razor sharp while full plate above is smoothly band-limited)
        ctx.setFillColor(color(243, 238, 228))
        ctx.fill(CGRect(x: 0, y: studioH, width: W, height: H - studioH))
        ctx.setStrokeColor(color(35, 56, 46, 0.16))
        ctx.setLineWidth(1.0)
        ctx.move(to: CGPoint(x: 0, y: studioH + 0.5))
        ctx.addLine(to: CGPoint(x: W, y: studioH + 0.5))
        ctx.strokePath()

        let titleSize: CGFloat = p.titleUpper.count > 36 ? 25.5 : 30.0
        drawCenteredText(ctx, text: p.titleUpper, cx: W/2, baselineY: studioH + 74, fontName: ebRegularName, size: titleSize, fg: inkDark, tracking: 3.4)
        drawCenteredText(ctx, text: "Full Plate Overview  ·  Web Preview Resolution", cx: W/2, baselineY: studioH + 114, fontName: ebItalicName, size: 22, fg: inkSub, tracking: 0.15)
        ctx.setStrokeColor(inkRule)
        ctx.setLineWidth(1.0)
        ctx.move(to: CGPoint(x: W/2 - 64, y: studioH + 144))
        ctx.addLine(to: CGPoint(x: W/2 + 64, y: studioH + 144))
        ctx.strokePath()
        drawCenteredText(ctx, text: "300 DPI ARCHIVAL PRINTS AT PATHFINDR.WORLD", cx: W/2, baselineY: studioH + 188, fontName: ebRegularName, size: 17.5, fg: inkDisc, tracking: 2.0)
        drawCenteredText(ctx, text: p.unframedOnly ? "SHIPS UNFRAMED ONLY  ·  DESIGNED IN MAUI, HAWAIʻI" : "UNFRAMED & FRAMED OPTIONS  ·  DESIGNED IN MAUI, HAWAIʻI", cx: W/2, baselineY: studioH + 228, fontName: ebRegularName, size: 15.0, fg: inkSub, tracking: 1.7)

        let overviewFile = hasSecondDetail ? "04-full-plate-protected.jpg" : "03-full-plate-protected.jpg"
        let overviewProof = hasSecondDetail ? "\(QA_DIR)/\(p.id)-04_390w.jpg" : "\(QA_DIR)/\(p.id)-03_390w.jpg"
        if hasSecondDetail {
            try? fm.removeItem(atPath: "\(dir)/03-full-plate-protected.jpg")
            try? fm.removeItem(atPath: "\(QA_DIR)/\(p.id)-03_390w.jpg")
        }
        saveJPEG(ctx, to: "\(dir)/\(overviewFile)", quality: 0.82,
                 mobileProofPath: overviewProof)
    }

    print("Built \(hasSecondDetail ? 4 : 3)-slide social pack: \(String(format: "%02d", idx + 1))-\(p.id)")
}

// =========================================================================
// BUILD ANTI-SCRAPE 1:1 ZOOM COMPARISON QA PROOF (Maui 1942 Slide 2 vs Slide 4)
// =========================================================================
do {
    let s2 = loadCGImage("\(PACK_DIR)/01-maui-1942-geology/02-macro-detail.jpg")
    let s4 = loadCGImage("\(PACK_DIR)/01-maui-1942-geology/04-full-plate-protected.jpg")
    let ctx = makeContext(w: 1120, h: 660)
    drawPlasterBg(ctx, w: 1120, h: 660)
    drawCenteredText(ctx, text: "ANTI-SCRAPE / ANTI-UPRES 1:1 ZOOM VERIFICATION (MAUI 1942)", cx: 560, baselineY: 46, fontName: ebRegularName, size: 22, fg: inkDark, tracking: 2.2)
    drawCenteredText(ctx, text: "Left: Slide 2 real 300-DPI detail crop   |   Right: Slide 4 100% zoom into Haleakalā (smooth, zero pixelation, unreadable text)", cx: 560, baselineY: 76, fontName: ebItalicName, size: 17.5, fg: inkSub, tracking: 0.1)

    // Left: 500x500 crop of Slide 2 macro detail
    drawSubImageTopLeft(ctx, s2, srcRect: CGRect(x: 240, y: 260, width: 500, height: 500), dstRect: CGRect(x: 40, y: 106, width: 500, height: 500))
    // Right: 230x230 native region of Slide 4 Haleakalā scaled up 2.17x (simulating someone zooming into Slide 4 to steal it!)
    drawSubImageTopLeft(ctx, s4, srcRect: CGRect(x: 495, y: 465, width: 230, height: 230), dstRect: CGRect(x: 580, y: 106, width: 500, height: 500))

    ctx.setStrokeColor(inkRule)
    ctx.setLineWidth(1.0)
    ctx.stroke(CGRect(x: 40, y: 106, width: 500, height: 500))
    ctx.stroke(CGRect(x: 580, y: 106, width: 500, height: 500))

    saveJPEG(ctx, to: "\(QA_DIR)/antiscrape-zoom-proof.jpg", quality: 0.92)
    print("Built QA proof: antiscrape-zoom-proof.jpg")
}

// =========================================================================
// BUILD 2 SQUARE (1080x1080) META ADS CAROUSEL MACRO DETAIL CARDS FOR MAUI 1942
// =========================================================================
do {
    let mauiMaster = loadCGImage("output/prodigi-ready-2026-12-11/maui-1942-geology-v2/maui-1942-geology-v2-36x24-unframed.jpg")
    let creDir = "\(ROOT)/prints/campaigns/christmas-relief-2026/creatives"
    let cards: [(String, String, CGRect, String, String)] = [
        (
            "carousel-00b-maui-1942-detail-haleakala-1080x1080.jpg",
            "carousel-00b_390w.jpg",
            CGRect(x: 4440, y: 2840, width: 3456, height: 2592),
            "HALEAKALĀ CRATER · 300 DPI DETAIL",
            "Sculpted 1942 Stearns & Macdonald volcanic relief"
        ),
        (
            "carousel-00c-maui-1942-detail-insets-1080x1080.jpg",
            "carousel-00c_390w.jpg",
            CGRect(x: 6750, y: 0, width: 3040, height: 2212),
            "3D LEGEND TILES & EAST MAUI INSERTS",
            "Raised geologic swatches, Keʻanae & Nāhiku detail plates"
        )
    ]
    for (fname, pname, crop, title, sub) in cards {
        let ctx = makeContext(w: 1080, h: 1080)
        drawPlasterBg(ctx, w: 1080, h: 1080)
        drawCenteredText(ctx, text: "UP-CLOSE PRINT DETAIL  ·  MAUI 1942", cx: 540, baselineY: 64, fontName: ebRegularName, size: 19, fg: inkDisc, tracking: 3.4)
        let pw: CGFloat = 940
        let ph: CGFloat = (pw * crop.height / crop.width).rounded()
        let px: CGFloat = (1080 - pw) / 2
        let py: CGFloat = (94 + (705 - ph) / 2).rounded()
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 6, height: -12), blur: 24, color: color(28, 36, 30, 0.22))
        ctx.setFillColor(color(228, 221, 201))
        ctx.fill(CGRect(x: px, y: py, width: pw, height: ph))
        ctx.restoreGState()
        drawSubImageTopLeft(ctx, mauiMaster, srcRect: crop, dstRect: CGRect(x: px, y: py, width: pw, height: ph))
        ctx.setStrokeColor(color(33, 53, 43, 0.22))
        ctx.setLineWidth(1.2)
        ctx.stroke(CGRect(x: px + 0.6, y: py + 0.6, width: pw - 1.2, height: ph - 1.2))
        drawCenteredText(ctx, text: title, cx: 540, baselineY: 874, fontName: ebRegularName, size: 28, fg: inkDark, tracking: 2.2)
        drawCenteredText(ctx, text: sub, cx: 540, baselineY: 916, fontName: ebItalicName, size: 21, fg: inkSub, tracking: 0.1)
        ctx.setStrokeColor(inkRule)
        ctx.setLineWidth(1.0)
        ctx.move(to: CGPoint(x: 476, y: 952))
        ctx.addLine(to: CGPoint(x: 604, y: 952))
        ctx.strokePath()
        drawCenteredText(ctx, text: "SHIPS UNFRAMED  ·  FREE 3-DAY EXPRESS US SHIPPING", cx: 540, baselineY: 1004, fontName: ebRegularName, size: 17.5, fg: inkDisc, tracking: 1.8)
        saveJPEG(ctx, to: "\(creDir)/\(fname)", quality: 0.92, mobileProofPath: "\(creDir)/qa-proofs/\(pname)")
        print("Built Meta carousel detail card: \(fname)")
    }
}
