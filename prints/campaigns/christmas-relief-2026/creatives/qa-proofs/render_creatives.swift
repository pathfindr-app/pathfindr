import Foundation
import AppKit
import CoreGraphics
import CoreText
import ImageIO

let ROOT = "/Users/bradleyarakaki/Desktop/Pathfindr"
let OUT_DIR = "\(ROOT)/prints/campaigns/christmas-relief-2026/creatives"
let QA_DIR = "\(OUT_DIR)/qa-proofs"

let fm = FileManager.default
try? fm.createDirectory(atPath: OUT_DIR, withIntermediateDirectories: true)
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
print("Loaded official Pathfindr fonts: regular=\(ebRegularName), italic=\(ebItalicName)")

func loadCGImage(_ fullOrRelPath: String) -> CGImage {
    let fullPath = fullOrRelPath.hasPrefix("/") ? fullOrRelPath : "\(ROOT)/\(fullOrRelPath)"
    let url = URL(fileURLWithPath: fullPath)
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        fatalError("Failed to load image: \(fullPath)")
    }
    return img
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

func color(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1.0) -> CGColor {
    CGColor(colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!, components: [r/255.0, g/255.0, b/255.0, a])!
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

// Exact Prodigi 9-slice natural frame boundaries from prints/product-preview.js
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

func drawFramedMap(_ ctx: CGContext, art: CGImage, frameImg: CGImage, fx: CGFloat, fy: CGFloat, fw: CGFloat, fh: CGFloat, b: CGFloat, paperBg: CGColor, shadowScale: CGFloat = 1.0) {
    let ax = fx + b
    let ay = fy + b
    let aw = fw - 2 * b
    let ah = fh - 2 * b

    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 5 * shadowScale, height: -12 * shadowScale), blur: 22 * shadowScale, color: color(28, 36, 30, 0.26))
    ctx.setFillColor(paperBg)
    ctx.fill(CGRect(x: fx + 1, y: fy + 1, width: fw - 2, height: fh - 2))
    ctx.restoreGState()

    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 2 * shadowScale, height: -4 * shadowScale), blur: 6 * shadowScale, color: color(20, 26, 22, 0.18))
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

    ctx.setStrokeColor(color(20, 24, 20, 0.14))
    ctx.setLineWidth(1.0)
    ctx.stroke(CGRect(x: ax + 0.5, y: ay + 0.5, width: aw - 1, height: ah - 1))

    drawProdigiFrame(ctx, frameImg: frameImg, ax: ax, ay: ay, aw: aw, ah: ah, b: b)
}

// Unframed Museum Archival Paper Print (used for Haleakala — never sold framed!)
func drawUnframedPaperPrint(_ ctx: CGContext, art: CGImage, fx: CGFloat, fy: CGFloat, fw: CGFloat, fh: CGFloat, paperBg: CGColor, pad: CGFloat = 10) {
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 6, height: -14), blur: 26, color: color(34, 40, 36, 0.22))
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

func saveJPEG(_ ctx: CGContext, to path: String, quality: CGFloat = 0.94, mobileProofPath: String? = nil) {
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

    let sz = ((try? fm.attributesOfItem(atPath: path)[.size] as? Int) ?? 0) / 1024
    print("Rendered \(URL(fileURLWithPath: path).lastPathComponent): \(img.width)x\(img.height) (\(sz) KB)")
}

// ============================================================================
// Load ALL 10 LIVE Canonical Studio Assets + Prodigi Frame + Room Scene
// ============================================================================
let imgMaui1942   = loadCGImage("prints/assets/studio/maui-1942-geology.jpg")
let imgHawaii1945 = loadCGImage("prints/assets/studio/hawaii-1945-geology.jpg")
let imgOahu1938   = loadCGImage("prints/assets/studio/oahu-1938-geology.jpg")
let imgKauai1912  = loadCGImage("prints/assets/studio/kauai-1912-topo.jpg")

let imgArchival  = loadCGImage("prints/assets/studio/maui-relief-archival.jpg")
let imgOrange    = loadCGImage("prints/assets/studio/maui-relief-orange-sunshine.jpg")
let imgRosewood  = loadCGImage("prints/assets/studio/maui-relief-rosewood.jpg")
let imgHaleakala = loadCGImage("prints/assets/studio/haleakala-geology.jpg")
let imgSouth     = loadCGImage("prints/assets/studio/south-maui-geology.jpg")
let imgWest      = loadCGImage("prints/assets/studio/west-maui-geology.jpg")

let frameNat     = loadCGImage("prints/assets/product-templates/frame-natural.png")
let roomScene    = loadCGImage("prints/assets/mockups/living-room-wall-v2.png")
let refRoom      = loadCGImage("prints/campaigns/mahalo20-launch/assets/maui-atlas-room-18x24.jpg")

let inkDark  = color(33, 53, 43)
let inkSub   = color(62, 76, 68)
let inkDisc  = color(44, 62, 53)
let inkRule  = color(35, 56, 46, 0.22)

let bgMaui1942   = color(228, 221, 201) // #e4ddc9
let bgHawaii1945 = color(230, 224, 209) // #e6e0d1
let bgOahu1938   = color(230, 223, 208) // #e6dfd0
let bgKauai1912  = color(221, 215, 199) // #ddd7c7
let bgArchival   = color(239, 229, 203)
let bgOrange     = color(255, 243, 216)
let bgRosewood   = color(247, 236, 231)
let bgGeology    = color(231, 220, 200)

// ============================================================================
// 1. FLAGSHIP MAUI 4:5 (1080x1350) — MAUI 1942 FRONT & CENTER + ALL 6 MAUI EDITIONS
// ============================================================================
do {
    let W: CGFloat = 1080, H: CGFloat = 1350
    let ctx = makeContext(w: Int(W), h: Int(H))
    drawPlasterBg(ctx, w: W, h: H)

    drawCenteredText(ctx, text: "MAUI RELIEF & GEOLOGY", cx: W/2, baselineY: 56, fontName: ebRegularName, size: 35, fg: inkDark, tracking: 5.2)
    drawCenteredText(ctx, text: "1942 Historic 3D Survey & Archival Relief Prints  ·  20×28 to 36×42 in", cx: W/2, baselineY: 88, fontName: ebItalicName, size: 21, fg: inkSub, tracking: 0.15)
    ctx.setStrokeColor(inkRule)
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: W/2 - 86, y: 105))
    ctx.addLine(to: CGPoint(x: W/2 + 86, y: 105))
    ctx.strokePath()

    // Row 1: Commanding Maui 1942 3D Geologic Relief Hero (684 x 462 framed, x=198, y=120..582)
    drawFramedMap(ctx, art: imgMaui1942, frameImg: frameNat, fx: 198, fy: 120, fw: 684, fh: 462, b: 10, paperBg: bgMaui1942, shadowScale: 1.2)

    // Row 2: All 3 Wide 36x24 Maui Bathymetry Reliefs (Archival, Orange Sunshine, Rosewood)
    // x=62..1018 (956px wide): 3 x 304 + 2 x 22 = 956
    drawFramedMap(ctx, art: imgArchival, frameImg: frameNat, fx: 62,  fy: 608, fw: 304, fh: 208, b: 7.5, paperBg: bgArchival, shadowScale: 0.92)
    drawFramedMap(ctx, art: imgOrange,   frameImg: frameNat, fx: 388, fy: 608, fw: 304, fh: 208, b: 7.5, paperBg: bgOrange,   shadowScale: 0.92)
    drawFramedMap(ctx, art: imgRosewood, frameImg: frameNat, fx: 714, fy: 608, fw: 304, fh: 208, b: 7.5, paperBg: bgRosewood, shadowScale: 0.92)

    // Row 3: South Maui (5:7 framed) + Haleakala Crater (UNFRAMED paper print!) + West Maui (5:7 framed)
    // y=840..1224 (h=384): South 279 + gap 24 + Haleakala 350 + gap 24 + West 279 = 956px (exact match to Row 2!)
    drawFramedMap(ctx, art: imgSouth, frameImg: frameNat, fx: 62,  fy: 840, fw: 279, fh: 384, b: 8.5, paperBg: bgGeology, shadowScale: 0.98)
    drawUnframedPaperPrint(ctx, art: imgHaleakala,        fx: 365, fy: 840, fw: 350, fh: 384, paperBg: bgArchival, pad: 8)
    drawFramedMap(ctx, art: imgWest,  frameImg: frameNat, fx: 739, fy: 840, fw: 279, fh: 384, b: 8.5, paperBg: bgGeology, shadowScale: 0.98)

    drawCenteredText(ctx, text: "SHIPS UNFRAMED (FRAMES SHOWN FOR DISPLAY)  ·  DESIGNED IN MAUI, HAWAIʻI", cx: W/2, baselineY: 1296, fontName: ebRegularName, size: 17.5, fg: inkDisc, tracking: 2.0)

    saveJPEG(ctx, to: "\(OUT_DIR)/01-flagship-maui-relief-collection-1080x1350.jpg",
             mobileProofPath: "\(QA_DIR)/01-flagship-4x5_390w.jpg")
}

// ============================================================================
// 2. FLAGSHIP MAUI 1:1 (1080x1080) — MAUI 1942 HERO + ALL 6 MAUI EDITIONS
// ============================================================================
do {
    let W: CGFloat = 1080, H: CGFloat = 1080
    let ctx = makeContext(w: Int(W), h: Int(H))
    drawPlasterBg(ctx, w: W, h: H)

    drawCenteredText(ctx, text: "MAUI RELIEF & GEOLOGY", cx: W/2, baselineY: 52, fontName: ebRegularName, size: 32, fg: inkDark, tracking: 5.0)
    drawCenteredText(ctx, text: "1942 Historic 3D Survey & Archival Relief Prints  ·  20×28 to 36×42 in", cx: W/2, baselineY: 82, fontName: ebItalicName, size: 19.5, fg: inkSub, tracking: 0.15)
    ctx.setStrokeColor(inkRule)
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: W/2 - 78, y: 97))
    ctx.addLine(to: CGPoint(x: W/2 + 78, y: 97))
    ctx.strokePath()

    // Row 1 (y=112..502, h=390, totalW=956, x=62..1018):
    // Maui 1942 Hero (578 x 390 framed) + Haleakala Crater UNFRAMED (356 x 390 paper sheet)
    drawFramedMap(ctx, art: imgMaui1942, frameImg: frameNat, fx: 62,  fy: 112, fw: 578, fh: 390, b: 9.5, paperBg: bgMaui1942, shadowScale: 1.1)
    drawUnframedPaperPrint(ctx, art: imgHaleakala,           fx: 662, fy: 112, fw: 356, fh: 390, paperBg: bgArchival, pad: 8)

    // Row 2 (y=524..992, h=468, totalW=956, x=62..1018):
    // Left 3-stack of 3:2 Wide Maui Reliefs (fw=226, fh=148 x 3 + 2x12 = 468 exact!)
    // + South Maui (341 x 468) + West Maui (341 x 468), gaps 24px: 226 + 24 + 341 + 24 + 341 = 956 exact!
    drawFramedMap(ctx, art: imgArchival, frameImg: frameNat, fx: 62,  fy: 524, fw: 226, fh: 148, b: 6.0, paperBg: bgArchival, shadowScale: 0.8)
    drawFramedMap(ctx, art: imgOrange,   frameImg: frameNat, fx: 62,  fy: 684, fw: 226, fh: 148, b: 6.0, paperBg: bgOrange,   shadowScale: 0.8)
    drawFramedMap(ctx, art: imgRosewood, frameImg: frameNat, fx: 62,  fy: 844, fw: 226, fh: 148, b: 6.0, paperBg: bgRosewood, shadowScale: 0.8)

    drawFramedMap(ctx, art: imgSouth,    frameImg: frameNat, fx: 312, fy: 524, fw: 341, fh: 468, b: 9.0, paperBg: bgGeology,  shadowScale: 1.0)
    drawFramedMap(ctx, art: imgWest,     frameImg: frameNat, fx: 677, fy: 524, fw: 341, fh: 468, b: 9.0, paperBg: bgGeology,  shadowScale: 1.0)

    drawCenteredText(ctx, text: "SHIPS UNFRAMED (FRAMES SHOWN FOR DISPLAY)  ·  DESIGNED IN MAUI, HAWAIʻI", cx: W/2, baselineY: 1044, fontName: ebRegularName, size: 17, fg: inkDisc, tracking: 1.9)

    saveJPEG(ctx, to: "\(OUT_DIR)/02-flagship-maui-relief-collection-1080x1080.jpg",
             mobileProofPath: "\(QA_DIR)/02-flagship-1x1_390w.jpg")
}

// ============================================================================
// 3. FLAGSHIP LIVING ROOM HERO 4:5 (1080x1350) — MAUI 1942 ABOVE SOFA + 6-EDITION SHELF
// ============================================================================
do {
    let W: CGFloat = 1080, H: CGFloat = 1350
    let ctx = makeContext(w: Int(W), h: Int(H))
    drawPlasterBg(ctx, w: W, h: H)

    let roomH: CGFloat = 876
    let roomZoom: CGFloat = 1.07
    let sc = (roomH / CGFloat(roomScene.height)) * roomZoom
    let dw = CGFloat(roomScene.width) * sc
    let dh = CGFloat(roomScene.height) * sc
    let rx = W / 2 - 761 * sc
    let ry: CGFloat = -18

    ctx.saveGState()
    ctx.clip(to: CGRect(x: 0, y: 0, width: W, height: roomH))
    drawImageTopLeft(ctx, roomScene, rect: CGRect(x: rx, y: ry, width: dw, height: dh))

    let mapW: CGFloat = 504, mapH: CGFloat = 336, bRoom: CGFloat = 11
    let fw = mapW + 2 * bRoom, fh = mapH + 2 * bRoom
    let fx = ((W - fw) / 2).rounded()
    let fy: CGFloat = 120
    drawFramedMap(ctx, art: imgMaui1942, frameImg: frameNat, fx: fx, fy: fy, fw: fw, fh: fh, b: bRoom, paperBg: bgMaui1942, shadowScale: 1.2)
    ctx.restoreGState()

    ctx.setFillColor(color(243, 238, 228))
    ctx.fill(CGRect(x: 0, y: roomH, width: W, height: H - roomH))
    ctx.setStrokeColor(color(35, 56, 46, 0.16))
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: 0, y: roomH + 0.5))
    ctx.addLine(to: CGPoint(x: W, y: roomH + 0.5))
    ctx.strokePath()

    drawCenteredText(ctx, text: "MAUI 1942 GEOLOGIC SURVEY & COLLECTION", cx: W/2, baselineY: roomH + 48, fontName: ebRegularName, size: 26, fg: inkDark, tracking: 3.4)
    drawCenteredText(ctx, text: "36×24 Hero Above Sofa + 6 Companion Maui Editions  ·  Ships Unframed", cx: W/2, baselineY: roomH + 80, fontName: ebItalicName, size: 19.5, fg: inkSub, tracking: 0.15)

    struct ShelfItem {
        let img: CGImage; let bg: CGColor; let fw: CGFloat; let fh: CGFloat; let label: String; let unframed: Bool
    }
    // 6 companion Maui editions across 1008px (x=36..1044)
    let items: [ShelfItem] = [
        ShelfItem(img: imgArchival,  bg: bgArchival, fw: 180, fh: 124, label: "Archival",   unframed: false),
        ShelfItem(img: imgOrange,    bg: bgOrange,   fw: 180, fh: 124, label: "Sunshine",   unframed: false),
        ShelfItem(img: imgRosewood,  bg: bgRosewood, fw: 180, fh: 124, label: "Rosewood",   unframed: false),
        ShelfItem(img: imgHaleakala, bg: bgArchival, fw: 152, fh: 166, label: "Haleakalā",  unframed: true),
        ShelfItem(img: imgSouth,     bg: bgGeology,  fw: 122, fh: 166, label: "South Maui", unframed: false),
        ShelfItem(img: imgWest,      bg: bgGeology,  fw: 122, fh: 166, label: "West Maui",  unframed: false),
    ]
    let gap: CGFloat = 15
    let totalW = items.reduce(0) { $0 + $1.fw } + gap * CGFloat(items.count - 1)
    var sx = ((W - totalW) / 2).rounded()
    let centerY = roomH + 214
    let labelY = roomH + 334

    for it in items {
        let sy = (centerY - it.fh / 2).rounded()
        if it.unframed {
            drawUnframedPaperPrint(ctx, art: it.img, fx: sx, fy: sy, fw: it.fw, fh: it.fh, paperBg: it.bg, pad: 6)
        } else {
            drawFramedMap(ctx, art: it.img, frameImg: frameNat, fx: sx, fy: sy, fw: it.fw, fh: it.fh, b: 5.5, paperBg: it.bg, shadowScale: 0.65)
        }
        drawCenteredText(ctx, text: it.label, cx: sx + it.fw / 2, baselineY: labelY, fontName: ebRegularName, size: 16.5, fg: color(45, 62, 53), tracking: 0.2)
        sx += it.fw + gap
    }

    drawCenteredText(ctx, text: "SHIPS UNFRAMED (FRAMES SHOWN FOR DISPLAY)  ·  DESIGNED IN MAUI, HAWAIʻI", cx: W/2, baselineY: H - 38, fontName: ebRegularName, size: 16.5, fg: inkDisc, tracking: 1.9)

    saveJPEG(ctx, to: "\(OUT_DIR)/03-flagship-maui-relief-room-1080x1350.jpg",
             mobileProofPath: "\(QA_DIR)/03-flagship-room-4x5_390w.jpg")
}

// ============================================================================
// 4. STORIES & REELS 9:16 (1080x1920) — MAUI 1942 HERO + ALL 6 MAUI EDITIONS
// ============================================================================
do {
    let W: CGFloat = 1080, H: CGFloat = 1920
    let ctx = makeContext(w: Int(W), h: Int(H))
    drawPlasterBg(ctx, w: W, h: H)

    // Safe zone y = 250..1670
    drawCenteredText(ctx, text: "MAUI RELIEF & GEOLOGY", cx: W/2, baselineY: 282, fontName: ebRegularName, size: 37, fg: inkDark, tracking: 5.2)
    drawCenteredText(ctx, text: "1942 Historic 3D Survey & Archival Relief Prints · Designed in Maui, Hawaiʻi", cx: W/2, baselineY: 318, fontName: ebItalicName, size: 21, fg: inkSub, tracking: 0.1)
    ctx.setStrokeColor(inkRule)
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: W/2 - 88, y: 338))
    ctx.addLine(to: CGPoint(x: W/2 + 88, y: 338))
    ctx.strokePath()

    // Row 1: Commanding Maui 1942 Hero (810 x 546, x=135, y=362..908)
    drawFramedMap(ctx, art: imgMaui1942, frameImg: frameNat, fx: 135, fy: 362, fw: 810, fh: 546, b: 11, paperBg: bgMaui1942, shadowScale: 1.2)

    // Row 2: 3 Wide 36x24 Maui Reliefs (Archival, Orange Sunshine, Rosewood), x=80..1000 (920px: 3x292 + 2x22)
    drawFramedMap(ctx, art: imgArchival, frameImg: frameNat, fx: 80,  fy: 936, fw: 292, fh: 200, b: 7.5, paperBg: bgArchival, shadowScale: 0.9)
    drawFramedMap(ctx, art: imgOrange,   frameImg: frameNat, fx: 394, fy: 936, fw: 292, fh: 200, b: 7.5, paperBg: bgOrange,   shadowScale: 0.9)
    drawFramedMap(ctx, art: imgRosewood, frameImg: frameNat, fx: 708, fy: 936, fw: 292, fh: 200, b: 7.5, paperBg: bgRosewood, shadowScale: 0.9)

    // Row 3: South Maui (268x368) + Haleakala UNFRAMED (336x368) + West Maui (268x368), gaps 24 -> 920px exact!
    drawFramedMap(ctx, art: imgSouth, frameImg: frameNat, fx: 80,  fy: 1164, fw: 268, fh: 368, b: 8.5, paperBg: bgGeology, shadowScale: 0.95)
    drawUnframedPaperPrint(ctx, art: imgHaleakala,        fx: 372, fy: 1164, fw: 336, fh: 368, paperBg: bgArchival, pad: 8)
    drawFramedMap(ctx, art: imgWest,  frameImg: frameNat, fx: 732, fy: 1164, fw: 268, fh: 368, b: 8.5, paperBg: bgGeology, shadowScale: 0.95)

    drawCenteredText(ctx, text: "SHIPS UNFRAMED  ·  FRAMES SHOWN FOR DISPLAY", cx: W/2, baselineY: 1618, fontName: ebRegularName, size: 20, fg: inkDisc, tracking: 2.8)

    saveJPEG(ctx, to: "\(OUT_DIR)/04-flagship-maui-relief-stories-1080x1920.jpg",
             mobileProofPath: "\(QA_DIR)/04-stories-9x16_390w.jpg")
}

// ============================================================================
// 5. NEW! ALL HAWAIIAN ISLANDS 3D RELIEF 4:5 (1080x1350) — MAUI 1942 HERO + BIG ISLAND, OAHU, KAUAI
// ============================================================================
do {
    let W: CGFloat = 1080, H: CGFloat = 1350
    let ctx = makeContext(w: Int(W), h: Int(H))
    drawPlasterBg(ctx, w: W, h: H)

    drawCenteredText(ctx, text: "HAWAIIAN ISLANDS · 3D RELIEF", cx: W/2, baselineY: 56, fontName: ebRegularName, size: 34, fg: inkDark, tracking: 4.8)
    drawCenteredText(ctx, text: "1912-1945 Historic USGS & Territorial Surveys  ·  36×24 & 24×36 in", cx: W/2, baselineY: 88, fontName: ebItalicName, size: 21, fg: inkSub, tracking: 0.15)
    ctx.setStrokeColor(inkRule)
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: W/2 - 86, y: 105))
    ctx.addLine(to: CGPoint(x: W/2 + 86, y: 105))
    ctx.strokePath()

    // Top Hero: Maui 1942 Front & Center (626 x 422, x=227, y=120..542)
    drawFramedMap(ctx, art: imgMaui1942, frameImg: frameNat, fx: 227, fy: 120, fw: 626, fh: 422, b: 10, paperBg: bgMaui1942, shadowScale: 1.2)
    drawCenteredText(ctx, text: "Maui · 1942 Geologic Survey (36×24 in)", cx: W/2, baselineY: 566, fontName: ebItalicName, size: 17.5, fg: inkSub, tracking: 0.2)

    // Lower Asymmetric Museum Wall (y=588..1234, totalW=920, x=80..1000):
    // Left Column (x=80..526, w=446): Oahu 1938 (446x302) + caption + Kauai 1912 (446x302) + caption
    // Right Column (x=562..1000, w=438): Big Island 1945 (438x646 — exact 2:3 native portrait aligned pixel-for-pixel!)
    drawFramedMap(ctx, art: imgOahu1938, frameImg: frameNat, fx: 80, fy: 588, fw: 446, fh: 302, b: 8.5, paperBg: bgOahu1938, shadowScale: 1.0)
    drawCenteredText(ctx, text: "Oʻahu · 1938 Geologic Survey (36×24 in)", cx: 80 + 223, baselineY: 912, fontName: ebItalicName, size: 17, fg: inkSub, tracking: 0.2)

    drawFramedMap(ctx, art: imgKauai1912, frameImg: frameNat, fx: 80, fy: 932, fw: 446, fh: 302, b: 8.5, paperBg: bgKauai1912, shadowScale: 1.0)
    drawCenteredText(ctx, text: "Kauaʻi · 1912 Topographic Survey (36×24 in)", cx: 80 + 223, baselineY: 1258, fontName: ebItalicName, size: 17, fg: inkSub, tracking: 0.2)

    drawFramedMap(ctx, art: imgHawaii1945, frameImg: frameNat, fx: 562, fy: 588, fw: 438, fh: 646, b: 9.5, paperBg: bgHawaii1945, shadowScale: 1.1)
    drawCenteredText(ctx, text: "Hawaiʻi Island · 1945 Geologic Survey (24×36 in)", cx: 562 + 219, baselineY: 1258, fontName: ebItalicName, size: 17, fg: inkSub, tracking: 0.2)

    drawCenteredText(ctx, text: "SHIPS UNFRAMED (FRAMES SHOWN FOR DISPLAY)  ·  DESIGNED IN MAUI, HAWAIʻI", cx: W/2, baselineY: 1314, fontName: ebRegularName, size: 17.5, fg: inkDisc, tracking: 2.0)

    saveJPEG(ctx, to: "\(OUT_DIR)/05-hawaiian-islands-relief-collection-1080x1350.jpg",
             mobileProofPath: "\(QA_DIR)/05-all-islands-4x5_390w.jpg")
}

// ============================================================================
// 6. NEW! ALL HAWAIIAN ISLANDS 3D RELIEF 1:1 (1080x1080) — MAUI 1942 HERO + BIG ISLAND, OAHU, KAUAI
// ============================================================================
do {
    let W: CGFloat = 1080, H: CGFloat = 1080
    let ctx = makeContext(w: Int(W), h: Int(H))
    drawPlasterBg(ctx, w: W, h: H)

    drawCenteredText(ctx, text: "HAWAIIAN ISLANDS · 3D RELIEF", cx: W/2, baselineY: 50, fontName: ebRegularName, size: 32, fg: inkDark, tracking: 4.8)
    drawCenteredText(ctx, text: "1912-1945 Historic USGS & Territorial Surveys  ·  36×24 & 24×36 in", cx: W/2, baselineY: 80, fontName: ebItalicName, size: 19.5, fg: inkSub, tracking: 0.15)
    ctx.setStrokeColor(inkRule)
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: W/2 - 78, y: 95))
    ctx.addLine(to: CGPoint(x: W/2 + 78, y: 95))
    ctx.strokePath()

    // Top Row (x=52..1028, 976px):
    // Left Hero: Maui 1942 (600 x 404, centered vertically in top zone y=156..560) + caption at y=586
    // Right Portrait: Big Island 1945 (346 x 512, y=110..622) + caption at y=644
    drawFramedMap(ctx, art: imgMaui1942, frameImg: frameNat, fx: 52, fy: 152, fw: 600, fh: 404, b: 9.5, paperBg: bgMaui1942, shadowScale: 1.15)
    drawCenteredText(ctx, text: "Maui · 1942 Geologic Survey", cx: 52 + 300, baselineY: 582, fontName: ebItalicName, size: 17.5, fg: inkSub, tracking: 0.2)

    drawFramedMap(ctx, art: imgHawaii1945, frameImg: frameNat, fx: 682, fy: 110, fw: 346, fh: 512, b: 9.0, paperBg: bgHawaii1945, shadowScale: 1.05)
    drawCenteredText(ctx, text: "Hawaiʻi Island · 1945", cx: 682 + 173, baselineY: 644, fontName: ebItalicName, size: 17, fg: inkSub, tracking: 0.2)

    // Bottom Row (x=52..1028, 976px: 2 x 474 + 28 gap = 976 exact!):
    // Oahu 1938 (474 x 318, y=664..982) + Kauai 1912 (474 x 318, y=664..982)
    drawFramedMap(ctx, art: imgOahu1938,  frameImg: frameNat, fx: 52,  fy: 664, fw: 474, fh: 318, b: 8.5, paperBg: bgOahu1938,  shadowScale: 0.95)
    drawCenteredText(ctx, text: "Oʻahu · 1938 Geologic Survey", cx: 52 + 237, baselineY: 1004, fontName: ebItalicName, size: 16.5, fg: inkSub, tracking: 0.2)

    drawFramedMap(ctx, art: imgKauai1912, frameImg: frameNat, fx: 554, fy: 664, fw: 474, fh: 318, b: 8.5, paperBg: bgKauai1912, shadowScale: 0.95)
    drawCenteredText(ctx, text: "Kauaʻi · 1912 Topographic Survey", cx: 554 + 237, baselineY: 1004, fontName: ebItalicName, size: 16.5, fg: inkSub, tracking: 0.2)

    drawCenteredText(ctx, text: "SHIPS UNFRAMED (FRAMES SHOWN FOR DISPLAY)  ·  DESIGNED IN MAUI, HAWAIʻI", cx: W/2, baselineY: 1052, fontName: ebRegularName, size: 16.5, fg: inkDisc, tracking: 1.9)

    saveJPEG(ctx, to: "\(OUT_DIR)/06-hawaiian-islands-relief-collection-1080x1080.jpg",
             mobileProofPath: "\(QA_DIR)/06-all-islands-1x1_390w.jpg")
}

// ============================================================================
// 7. NEW! ALL HAWAIIAN ISLANDS 3D RELIEF 9:16 STORIES (1080x1920)
// ============================================================================
do {
    let W: CGFloat = 1080, H: CGFloat = 1920
    let ctx = makeContext(w: Int(W), h: Int(H))
    drawPlasterBg(ctx, w: W, h: H)

    // Safe zone y=250..1670
    drawCenteredText(ctx, text: "HAWAIIAN ISLANDS · 3D RELIEF", cx: W/2, baselineY: 282, fontName: ebRegularName, size: 36, fg: inkDark, tracking: 4.8)
    drawCenteredText(ctx, text: "1912-1945 Historic USGS & Territorial Surveys · Designed in Maui, Hawaiʻi", cx: W/2, baselineY: 318, fontName: ebItalicName, size: 21, fg: inkSub, tracking: 0.1)
    ctx.setStrokeColor(inkRule)
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: W/2 - 88, y: 338))
    ctx.addLine(to: CGPoint(x: W/2 + 88, y: 338))
    ctx.strokePath()

    // Top Hero: Maui 1942 Front & Center (758 x 510, x=161, y=362..872)
    drawFramedMap(ctx, art: imgMaui1942, frameImg: frameNat, fx: 161, fy: 362, fw: 758, fh: 510, b: 11, paperBg: bgMaui1942, shadowScale: 1.2)
    drawCenteredText(ctx, text: "Maui · 1942 Geologic Survey (36×24 in)", cx: W/2, baselineY: 898, fontName: ebItalicName, size: 18, fg: inkSub, tracking: 0.2)

    // Lower Asymmetric Wall (y=924..1566, x=76..1004, 928px wide):
    drawFramedMap(ctx, art: imgOahu1938, frameImg: frameNat, fx: 76, fy: 924, fw: 446, fh: 300, b: 8.5, paperBg: bgOahu1938, shadowScale: 1.0)
    drawCenteredText(ctx, text: "Oʻahu · 1938 Geologic Survey", cx: 76 + 223, baselineY: 1246, fontName: ebItalicName, size: 17.5, fg: inkSub, tracking: 0.2)

    drawFramedMap(ctx, art: imgKauai1912, frameImg: frameNat, fx: 76, fy: 1266, fw: 446, fh: 300, b: 8.5, paperBg: bgKauai1912, shadowScale: 1.0)
    drawCenteredText(ctx, text: "Kauaʻi · 1912 Topographic Survey", cx: 76 + 223, baselineY: 1590, fontName: ebItalicName, size: 17.5, fg: inkSub, tracking: 0.2)

    drawFramedMap(ctx, art: imgHawaii1945, frameImg: frameNat, fx: 560, fy: 924, fw: 444, fh: 642, b: 9.5, paperBg: bgHawaii1945, shadowScale: 1.1)
    drawCenteredText(ctx, text: "Hawaiʻi Island · 1945 Survey", cx: 560 + 222, baselineY: 1590, fontName: ebItalicName, size: 17.5, fg: inkSub, tracking: 0.2)

    drawCenteredText(ctx, text: "SHIPS UNFRAMED  ·  FRAMES SHOWN FOR DISPLAY", cx: W/2, baselineY: 1654, fontName: ebRegularName, size: 20, fg: inkDisc, tracking: 2.8)

    saveJPEG(ctx, to: "\(OUT_DIR)/07-hawaiian-islands-relief-stories-1080x1920.jpg",
             mobileProofPath: "\(QA_DIR)/07-all-islands-9x16_390w.jpg")
}

// ============================================================================
// 8. ALL 10 INDIVIDUAL CAROUSEL CARDS (1080x1080) — INCLUDING ALL 4 NEW HISTORIC RELIEFS!
// ============================================================================
struct CardSpec {
    let out: String
    let proof: String
    let img: CGImage
    let bg: CGColor
    let title: String
    let sub: String
    let disclosure: String
    let unframedPaperOnly: Bool
}

let carouselCards: [CardSpec] = [
    CardSpec(out: "carousel-00-maui-1942-geology-1080x1080.jpg",
             proof: "carousel-00_390w.jpg",
             img: imgMaui1942, bg: bgMaui1942,
             title: "MAUI 1942 GEOLOGIC SURVEY · 3D RELIEF",
             sub: "36 × 24 in  ·  1942 Stearns & Macdonald Plate · 4.2× Relief",
             disclosure: "SHIPS UNFRAMED  ·  FRAME SHOWN FOR DISPLAY",
             unframedPaperOnly: false),
    CardSpec(out: "carousel-01-maui-relief-archival-1080x1080.jpg",
             proof: "carousel-01_390w.jpg",
             img: imgArchival, bg: bgArchival,
             title: "MAUI ISLAND RELIEF · ARCHIVAL",
             sub: "36 × 24 in  ·  1954-1957 USGS Survey & 3D NOAA Bathymetry",
             disclosure: "SHIPS UNFRAMED  ·  FRAME SHOWN FOR DISPLAY",
             unframedPaperOnly: false),
    CardSpec(out: "carousel-02-maui-relief-orange-sunshine-1080x1080.jpg",
             proof: "carousel-02_390w.jpg",
             img: imgOrange, bg: bgOrange,
             title: "MAUI ISLAND RELIEF · ORANGE SUNSHINE",
             sub: "36 × 24 in  ·  Sunset-Amber Bathymetry & 4.2× Sculpted Relief",
             disclosure: "SHIPS UNFRAMED  ·  FRAME SHOWN FOR DISPLAY",
             unframedPaperOnly: false),
    CardSpec(out: "carousel-03-maui-relief-rosewood-1080x1080.jpg",
             proof: "carousel-03_390w.jpg",
             img: imgRosewood, bg: bgRosewood,
             title: "MAUI ISLAND RELIEF · ROSEWOOD",
             sub: "36 × 24 in  ·  Rose-Pink Reefs & 1954-1957 USGS Survey",
             disclosure: "SHIPS UNFRAMED  ·  FRAME SHOWN FOR DISPLAY",
             unframedPaperOnly: false),
    CardSpec(out: "carousel-04-haleakala-geology-1080x1080.jpg",
             proof: "carousel-04_390w.jpg",
             img: imgHaleakala, bg: bgArchival,
             title: "HALEAKALĀ CRATER GEOLOGY",
             sub: "24×28 & 36×42 in  ·  1978 USGS Volcanic Relief & Trails",
             disclosure: "SHIPS UNFRAMED  ·  ARCHIVAL PAPER PRINT ONLY",
             unframedPaperOnly: true),
    CardSpec(out: "carousel-05-south-maui-geology-1080x1080.jpg",
             proof: "carousel-05_390w.jpg",
             img: imgSouth, bg: bgGeology,
             title: "SOUTH MAUI · KĪHEI, WAILEA & MĀKENA",
             sub: "20 × 28 in  ·  2.4× Sculpted Lava Flows, Cinder Cones & Beaches",
             disclosure: "SHIPS UNFRAMED  ·  FRAME SHOWN FOR DISPLAY",
             unframedPaperOnly: false),
    CardSpec(out: "carousel-06-west-maui-geology-1080x1080.jpg",
             proof: "carousel-06_390w.jpg",
             img: imgWest, bg: bgGeology,
             title: "WEST MAUI · KAPALUA, KĀʻANAPALI & LĀHAINĀ",
             sub: "20 × 28 in  ·  2.4× Sculpted Canyons, Valleys & Coastline",
             disclosure: "SHIPS UNFRAMED  ·  FRAME SHOWN FOR DISPLAY",
             unframedPaperOnly: false),
    CardSpec(out: "carousel-07-hawaii-1945-geology-1080x1080.jpg",
             proof: "carousel-07_390w.jpg",
             img: imgHawaii1945, bg: bgHawaii1945,
             title: "BIG ISLAND 1945 GEOLOGIC SURVEY · 3D RELIEF",
             sub: "24 × 36 in  ·  1945 Stearns & Macdonald · 5 Volcanoes & Cross-Sections",
             disclosure: "SHIPS UNFRAMED  ·  FRAME SHOWN FOR DISPLAY",
             unframedPaperOnly: false),
    CardSpec(out: "carousel-08-oahu-1938-geology-1080x1080.jpg",
             proof: "carousel-08_390w.jpg",
             img: imgOahu1938, bg: bgOahu1938,
             title: "OʻAHU 1938 GEOLOGIC SURVEY · 3D RELIEF",
             sub: "36 × 24 in  ·  1938 Stearns Bulletin 2 · Koʻolau Pali & Honolulu Inset",
             disclosure: "SHIPS UNFRAMED  ·  FRAME SHOWN FOR DISPLAY",
             unframedPaperOnly: false),
    CardSpec(out: "carousel-09-kauai-1912-topo-1080x1080.jpg",
             proof: "carousel-09_390w.jpg",
             img: imgKauai1912, bg: bgKauai1912,
             title: "KAUAʻI 1912 TOPOGRAPHIC SURVEY · 3D RELIEF",
             sub: "36 × 24 in  ·  1912 USGS 1:62,500 · Nā Pali Coast & Waimea Canyon",
             disclosure: "SHIPS UNFRAMED  ·  FRAME SHOWN FOR DISPLAY",
             unframedPaperOnly: false),
]

for card in carouselCards {
    let W: CGFloat = 1080, H: CGFloat = 1080
    let ctx = makeContext(w: Int(W), h: Int(H))
    drawPlasterBg(ctx, w: W, h: H)

    let maxW: CGFloat = 948, maxH: CGFloat = 824
    let b: CGFloat = card.unframedPaperOnly ? 10 : 15
    let artRatio = CGFloat(card.img.width) / CGFloat(card.img.height)
    var aw = maxW - 2 * b
    var ah = aw / artRatio
    if ah > maxH - 2 * b {
        ah = maxH - 2 * b
        aw = ah * artRatio
    }
    let fw = (aw + 2 * b).rounded()
    let fh = (ah + 2 * b).rounded()
    let fx = ((W - fw) / 2).rounded()
    let fy = ((896 - fh) / 2).rounded() + 12

    if card.unframedPaperOnly {
        drawUnframedPaperPrint(ctx, art: card.img, fx: fx, fy: fy, fw: fw, fh: fh, paperBg: card.bg)
    } else {
        drawFramedMap(ctx, art: card.img, frameImg: frameNat, fx: fx, fy: fy, fw: fw, fh: fh, b: b, paperBg: card.bg, shadowScale: 1.25)
    }

    let plaqueY = max(fy + fh + 48, 944)
    drawCenteredText(ctx, text: card.title, cx: W/2, baselineY: plaqueY, fontName: ebRegularName, size: 23.5, fg: inkDark, tracking: 2.8)
    drawCenteredText(ctx, text: card.sub, cx: W/2, baselineY: plaqueY + 32, fontName: ebItalicName, size: 18.5, fg: inkSub, tracking: 0.15)
    drawCenteredText(ctx, text: card.disclosure, cx: W/2, baselineY: plaqueY + 62, fontName: ebRegularName, size: 16.5, fg: inkDisc, tracking: 2.2)

    saveJPEG(ctx, to: "\(OUT_DIR)/\(card.out)",
             mobileProofPath: "\(QA_DIR)/\(card.proof)")
}

// ============================================================================
// 9. SIDE-BY-SIDE REFERENCE COMPARISON PROOF (ARTWORK_PRESENTATION_GATE.md §2)
// ============================================================================
do {
    let out03 = loadCGImage("\(OUT_DIR)/03-flagship-maui-relief-room-1080x1350.jpg")
    let out01 = loadCGImage("\(OUT_DIR)/01-flagship-maui-relief-collection-1080x1350.jpg")
    let out05 = loadCGImage("\(OUT_DIR)/05-hawaiian-islands-relief-collection-1080x1350.jpg")
    let W: CGFloat = 2400, H: CGFloat = 920
    let ctx = makeContext(w: Int(W), h: Int(H))
    drawPlasterBg(ctx, w: W, h: H)

    drawCenteredText(ctx, text: "ARTWORK PRESENTATION GATE  ·  SIDE-BY-SIDE REFERENCE FIDELITY PROOF (REV 3)", cx: W/2, baselineY: 46, fontName: ebRegularName, size: 22, fg: inkDark, tracking: 3.0)

    let panelY: CGFloat = 86
    let hBox: CGFloat = 720
    let w1: CGFloat = 540
    let w2: CGFloat = 576

    let refH = w1 / (CGFloat(refRoom.width) / CGFloat(refRoom.height))
    drawImageTopLeft(ctx, refRoom, rect: CGRect(x: 30, y: panelY + (hBox - refH)/2, width: w1, height: refH))
    drawCenteredText(ctx, text: "REFERENCE: maui-atlas-room-18x24.jpg", cx: 30 + w1/2, baselineY: 856, fontName: ebRegularName, size: 17, fg: inkDark, tracking: 1.0)
    drawCenteredText(ctx, text: "Coastal plaster wall · 20mm oak frame · zero text on map", cx: 30 + w1/2, baselineY: 882, fontName: ebItalicName, size: 15, fg: inkSub)

    drawImageTopLeft(ctx, out03, rect: CGRect(x: 594, y: panelY, width: w2, height: hBox))
    drawCenteredText(ctx, text: "STAGED 03: MAUI 1942 LIVING ROOM HERO", cx: 594 + w2/2, baselineY: 856, fontName: ebRegularName, size: 17, fg: inkDark, tracking: 1.0)
    drawCenteredText(ctx, text: "Maui 1942 above sofa + 6 companion Maui editions", cx: 594 + w2/2, baselineY: 882, fontName: ebItalicName, size: 15, fg: inkSub)

    drawImageTopLeft(ctx, out01, rect: CGRect(x: 1194, y: panelY, width: w2, height: hBox))
    drawCenteredText(ctx, text: "STAGED 01: MAUI 7-EDITION FLAGSHIP WALL", cx: 1194 + w2/2, baselineY: 856, fontName: ebRegularName, size: 17, fg: inkDark, tracking: 1.0)
    drawCenteredText(ctx, text: "Maui 1942 front & center · Haleakalā unframed · display notice", cx: 1194 + w2/2, baselineY: 882, fontName: ebItalicName, size: 15, fg: inkSub)

    drawImageTopLeft(ctx, out05, rect: CGRect(x: 1794, y: panelY, width: w2, height: hBox))
    drawCenteredText(ctx, text: "STAGED 05: ALL HAWAIIAN ISLANDS 3D RELIEF", cx: 1794 + w2/2, baselineY: 856, fontName: ebRegularName, size: 17, fg: inkDark, tracking: 1.0)
    drawCenteredText(ctx, text: "Maui 1942 hero + Big Island 1945 + Oʻahu 1938 + Kauaʻi 1912", cx: 1794 + w2/2, baselineY: 882, fontName: ebItalicName, size: 15, fg: inkSub)

    saveJPEG(ctx, to: "\(QA_DIR)/reference-comparison.jpg", quality: 0.92)
}

print("ALL 17 REV 3 CREATIVES + 17 MOBILE PROOFS + REFERENCE PROOF COMPLETE!")
