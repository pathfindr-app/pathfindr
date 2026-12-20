import Foundation
import AppKit
import CoreGraphics
import CoreImage
import ImageIO

let ROOT = "/Users/bradleyarakaki/Desktop/Pathfindr"
let GALLERY_DIR = "\(ROOT)/prints/assets/studio/gallery"

let fm = FileManager.default
try? fm.createDirectory(atPath: GALLERY_DIR, withIntermediateDirectories: true)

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

func drawUnframedPaperPrint(_ ctx: CGContext, art: CGImage, fx: CGFloat, fy: CGFloat, fw: CGFloat, fh: CGFloat, paperBg: CGColor, pad: CGFloat = 0, studioSheen: Bool = false, shadowScale: CGFloat = 1.0) {
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 4 * shadowScale, height: -8 * shadowScale), blur: 16 * shadowScale, color: color(34, 32, 26, 0.20))
    ctx.setFillColor(paperBg)
    ctx.fill(CGRect(x: fx, y: fy, width: fw, height: fh))
    ctx.restoreGState()

    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 1.2 * shadowScale, height: -2.2 * shadowScale), blur: 3.5 * shadowScale, color: color(24, 24, 20, 0.16))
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

    ctx.setStrokeColor(color(255, 253, 248, 0.72))
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: fx + 0.5, y: fy + fh - 0.5))
    ctx.addLine(to: CGPoint(x: fx + 0.5, y: fy + 0.5))
    ctx.addLine(to: CGPoint(x: fx + fw - 0.5, y: fy + 0.5))
    ctx.strokePath()

    ctx.setStrokeColor(color(115, 108, 94, 0.24))
    ctx.setLineWidth(1.0)
    ctx.move(to: CGPoint(x: fx + fw - 0.5, y: fy + 1))
    ctx.addLine(to: CGPoint(x: fx + fw - 0.5, y: fy + fh - 0.5))
    ctx.addLine(to: CGPoint(x: fx + 1, y: fy + fh - 0.5))
    ctx.strokePath()
}

// Smooth optical anti-scrape / anti-upres band limiter (zero blocky pixelation)
func makeAntiScrapeArt(_ img: CGImage, maxLongEdge: Int = 460, blurRadius: Double = 0.42) -> CGImage {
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

func saveJPEG(_ ctx: CGContext, to path: String, quality: CGFloat = 0.90) {
    guard let img = ctx.makeImage() else { fatalError("makeImage failed") }
    let url = URL(fileURLWithPath: path) as CFURL
    guard let dest = CGImageDestinationCreateWithURL(url, "public.jpeg" as CFString, 1, nil) else {
        fatalError("CGImageDestination failed for \(path)")
    }
    CGImageDestinationAddImage(dest, img, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    guard CGImageDestinationFinalize(dest) else { fatalError("Finalize JPEG failed for \(path)") }
}

struct SizeMockupSpec {
    let key: String
    let widthIn: CGFloat
    let heightIn: CGFloat
    let framed: Bool
    let isDefault: Bool
}

struct GallerySpec {
    let id: String
    let artPath: String
    let detailPath: String?
    let detail1Crop: CGRect
    let detail2Crop: CGRect?
    let paperBg: CGColor
    let sizes: [SizeMockupSpec]
}

let landscape3x2Sizes: [SizeMockupSpec] = [
    SizeMockupSpec(key: "18x12", widthIn: 18.0, heightIn: 12.0, framed: true,  isDefault: false),
    SizeMockupSpec(key: "36x24", widthIn: 36.0, heightIn: 24.0, framed: true,  isDefault: true),
    SizeMockupSpec(key: "45x30", widthIn: 45.0, heightIn: 30.0, framed: false, isDefault: false),
]

let portrait2x3Sizes: [SizeMockupSpec] = [
    SizeMockupSpec(key: "12x18", widthIn: 12.0, heightIn: 18.0, framed: true,  isDefault: false),
    SizeMockupSpec(key: "24x36", widthIn: 24.0, heightIn: 36.0, framed: true,  isDefault: true),
    SizeMockupSpec(key: "30x45", widthIn: 30.0, heightIn: 45.0, framed: false, isDefault: false),
]

let portrait5x7Sizes: [SizeMockupSpec] = [
    SizeMockupSpec(key: "a3",    widthIn: 297.0 / 25.4, heightIn: 420.0 / 25.4, framed: true, isDefault: false),
    SizeMockupSpec(key: "20x28", widthIn: 20.0, heightIn: 28.0, framed: true,  isDefault: true),
    SizeMockupSpec(key: "28x40", widthIn: 28.0, heightIn: 40.0, framed: true,  isDefault: false),
]

let haleakalaSizes: [SizeMockupSpec] = [
    SizeMockupSpec(key: "16x20", widthIn: 16.0, heightIn: 20.0, framed: false, isDefault: false),
    SizeMockupSpec(key: "24x28", widthIn: 24.0, heightIn: 28.0, framed: false, isDefault: true),
    SizeMockupSpec(key: "36x42", widthIn: 36.0, heightIn: 42.0, framed: false, isDefault: false),
]

let frameNat   = loadCGImage("prints/assets/product-templates/frame-natural.png")
let roomScene  = loadCGImage("prints/assets/mockups/studio-room-tall-v1.jpg")

// Exact Rev 7 QA-verified crops matching prints/campaigns/christmas-relief-2026/social-packs/render_social_packs.swift
let specs: [GallerySpec] = [
    GallerySpec(
        id: "maui-1942-geology",
        artPath: "prints/assets/studio/maui-1942-geology.jpg",
        detailPath: "output/prodigi-ready-2026-12-11/maui-1942-geology-v2/maui-1942-geology-v2-36x24-unframed.jpg",
        detail1Crop: CGRect(x: 4440, y: 2840, width: 3456, height: 2592),
        detail2Crop: CGRect(x: 6750, y: 0, width: 3040, height: 2212),
        paperBg: color(228, 221, 201),
        sizes: landscape3x2Sizes
    ),
    GallerySpec(
        id: "hawaii-1945-geology",
        artPath: "prints/assets/studio/hawaii-1945-geology.jpg",
        detailPath: "output/prodigi-ready-2026-12-11/hawaii-1945-geology/hawaii-1945-geology-24x36-unframed.jpg",
        detail1Crop: CGRect(x: 3232, y: 3910, width: 3888, height: 2916),
        detail2Crop: CGRect(x: 3989, y: 6420, width: 2960, height: 2220),
        paperBg: color(230, 224, 209),
        sizes: portrait2x3Sizes
    ),
    GallerySpec(
        id: "oahu-1938-geology",
        artPath: "prints/assets/studio/oahu-1938-geology.jpg",
        detailPath: "output/prodigi-ready-2026-12-11/oahu-1938-geology/oahu-1938-geology-36x24-unframed.jpg",
        detail1Crop: CGRect(x: 6200, y: 4118, width: 2852, height: 2139),
        detail2Crop: CGRect(x: 1010, y: 346, width: 2808, height: 2106),
        paperBg: color(230, 223, 208),
        sizes: landscape3x2Sizes
    ),
    GallerySpec(
        id: "kauai-1912-topo",
        artPath: "prints/assets/studio/kauai-1912-topo.jpg",
        detailPath: "output/prodigi-ready-2026-12-11/kauai-1912-topo/kauai-1912-topo-36x24-unframed.jpg",
        detail1Crop: CGRect(x: 2160, y: 1710, width: 3780, height: 2835),
        detail2Crop: CGRect(x: 7020, y: 4860, width: 2640, height: 1980),
        paperBg: color(221, 215, 199),
        sizes: landscape3x2Sizes
    ),
    GallerySpec(
        id: "maui-relief-archival",
        artPath: "prints/assets/studio/maui-relief-archival.jpg",
        detailPath: nil,
        detail1Crop: CGRect(x: 170, y: 120, width: 680, height: 510),
        detail2Crop: nil,
        paperBg: color(239, 229, 203),
        sizes: landscape3x2Sizes
    ),
    GallerySpec(
        id: "maui-relief-orange-sunshine",
        artPath: "prints/assets/studio/maui-relief-orange-sunshine.jpg",
        detailPath: nil,
        detail1Crop: CGRect(x: 860, y: 470, width: 720, height: 540),
        detail2Crop: nil,
        paperBg: color(255, 243, 216),
        sizes: landscape3x2Sizes
    ),
    GallerySpec(
        id: "maui-relief-rosewood",
        artPath: "prints/assets/studio/maui-relief-rosewood.jpg",
        detailPath: nil,
        detail1Crop: CGRect(x: 240, y: 520, width: 760, height: 570),
        detail2Crop: nil,
        paperBg: color(247, 236, 231),
        sizes: landscape3x2Sizes
    ),
    GallerySpec(
        id: "haleakala-geology",
        artPath: "prints/assets/studio/haleakala-geology.jpg",
        detailPath: nil,
        detail1Crop: CGRect(x: 365, y: 315, width: 720, height: 540),
        detail2Crop: nil,
        paperBg: color(239, 229, 203),
        sizes: haleakalaSizes
    ),
    GallerySpec(
        id: "south-maui-geology",
        artPath: "prints/assets/studio/south-maui-geology.jpg",
        detailPath: nil,
        detail1Crop: CGRect(x: 300, y: 768, width: 760, height: 570),
        detail2Crop: nil,
        paperBg: color(231, 220, 200),
        sizes: portrait5x7Sizes
    ),
    GallerySpec(
        id: "west-maui-geology",
        artPath: "prints/assets/studio/west-maui-geology.jpg",
        detailPath: nil,
        detail1Crop: CGRect(x: 205, y: 372, width: 840, height: 630),
        detail2Crop: nil,
        paperBg: color(231, 220, 200),
        sizes: portrait5x7Sizes
    ),
]

func renderStudioRoomMockup(art: CGImage, paperBg: CGColor, sizeSpec: SizeMockupSpec, framed: Bool, to path: String) {
    // Exact physical room calibration matching prints/product-preview.js studioRoomScale:
    // studio-room-tall-v1.jpg (1152x864, 4:3):
    // - Back-wall plane sofa width (x=183..967) = 784.0 px = 84.0 in (7 ft) -> 9.3333 px/in
    // - Horizontal wall center = 575.0 px
    // - Sofa back top = 553.0 px (59.25 in of unobstructed matte plaster wall above sofa)
    // - Gallery eye-level hanging center = 278.0 px (~58 in off floor; >= 6.96 in clear above sofa even at 30x45)
    let W: CGFloat = 1280
    let H: CGFloat = 960
    let ctx = makeContext(w: Int(W), h: Int(H))

    let sofaWidthIn: CGFloat = 84.0
    let sofaWallWidthPxOnScene: CGFloat = 784.0
    let pxPerInOnScene: CGFloat = sofaWallWidthPxOnScene / sofaWidthIn
    let frameWidthIn: CGFloat = 20.0 / 25.4 // Prodigi Classic 20 mm solid wood profile

    let sc = W / CGFloat(roomScene.width) // exact 1280/1152 = 1.111111 (both 4:3)
    drawImageTopLeft(ctx, roomScene, rect: CGRect(x: 0, y: 0, width: W, height: H))

    let pxPerIn = pxPerInOnScene * sc
    let centerX = 575.0 * sc
    let centerY = 278.0 * sc
    let mapW = (sizeSpec.widthIn * pxPerIn).rounded()
    let mapH = (sizeSpec.heightIn * pxPerIn).rounded()

    let roomArt = makeAntiScrapeArt(art, maxLongEdge: 520, blurRadius: 0.30)

    if framed {
        let bRoom = frameWidthIn * pxPerIn
        let fw = mapW + 2 * bRoom
        let fh = mapH + 2 * bRoom
        let fx = (centerX - fw / 2).rounded()
        let fy = (centerY - fh / 2).rounded()
        drawFramedMap(ctx, art: roomArt, frameImg: frameNat, fx: fx, fy: fy, fw: fw, fh: fh, b: bRoom, paperBg: paperBg, shadowScale: 1.05, glassSheen: true)
    } else {
        let fx = (centerX - mapW / 2).rounded()
        let fy = (centerY - mapH / 2).rounded()
        drawUnframedPaperPrint(ctx, art: roomArt, fx: fx, fy: fy, fw: mapW, fh: mapH, paperBg: paperBg, pad: 0, studioSheen: true, shadowScale: 0.90)
    }
    saveJPEG(ctx, to: path, quality: 0.90)
}

for s in specs {
    let dir = "\(GALLERY_DIR)/\(s.id)"
    try? fm.createDirectory(atPath: dir, withIntermediateDirectories: true)

    let art = loadCGImage(s.artPath)
    let artRatio = CGFloat(art.width) / CGFloat(art.height)

    // -------------------------------------------------------------------------
    // SHOT 1 + PER-SIZE ROOM MOCKUPS (Framed + Unframed, Clean photography, 1280x960)
    // -------------------------------------------------------------------------
    for sizeSpec in s.sizes {
        let sizeOut = "\(dir)/room-\(sizeSpec.key).jpg"
        renderStudioRoomMockup(art: art, paperBg: s.paperBg, sizeSpec: sizeSpec, framed: sizeSpec.framed, to: sizeOut)
        if sizeSpec.framed {
            let unframedOut = "\(dir)/room-\(sizeSpec.key)-unframed.jpg"
            renderStudioRoomMockup(art: art, paperBg: s.paperBg, sizeSpec: sizeSpec, framed: false, to: unframedOut)
        }
        if sizeSpec.isDefault {
            let heroOut = "\(dir)/01-room.jpg"
            try? fm.removeItem(atPath: heroOut)
            try! fm.copyItem(atPath: sizeOut, toPath: heroOut)
        }
    }

    // -------------------------------------------------------------------------
    // SHOT 2: UP-CLOSE DETAIL 1 (Pure full-bleed Rev 7 QA-verified terrain crop)
    // -------------------------------------------------------------------------
    let detailSrc = s.detailPath != nil ? loadCGImage(s.detailPath!) : art
    do {
        let outW = 1200
        let outH = Int((Double(outW) * Double(s.detail1Crop.height) / Double(s.detail1Crop.width)).rounded())
        let ctx = makeContext(w: outW, h: outH)
        drawSubImageTopLeft(ctx, detailSrc, srcRect: s.detail1Crop, dstRect: CGRect(x: 0, y: 0, width: outW, height: outH))
        saveJPEG(ctx, to: "\(dir)/02-detail-1.jpg", quality: 0.92)
    }

    // -------------------------------------------------------------------------
    // SHOT 3 (01-04 ONLY): UP-CLOSE DETAIL 2 (3D Legend Tiles / Inserts / Plinth)
    // -------------------------------------------------------------------------
    if let crop2 = s.detail2Crop {
        let outW = 1200
        let outH = Int((Double(outW) * Double(crop2.height) / Double(crop2.width)).rounded())
        let ctx = makeContext(w: outW, h: outH)
        drawSubImageTopLeft(ctx, detailSrc, srcRect: crop2, dstRect: CGRect(x: 0, y: 0, width: outW, height: outH))
        saveJPEG(ctx, to: "\(dir)/03-detail-2.jpg", quality: 0.92)
    }

    // -------------------------------------------------------------------------
    // FINAL SHOT: FULL PLATE OVERVIEW (Pure edge-to-edge map, crisp web preview / anti-print resolution)
    // -------------------------------------------------------------------------
    do {
        let longEdge: CGFloat = 1100
        let outW: Int
        let outH: Int
        if artRatio >= 1.0 {
            outW = Int(longEdge)
            outH = Int((longEdge / artRatio).rounded())
        } else {
            outH = Int(longEdge)
            outW = Int((longEdge * artRatio).rounded())
        }
        let ctx = makeContext(w: outW, h: outH)
        let protectedArt = makeAntiScrapeArt(art, maxLongEdge: 860, blurRadius: 0.20)
        drawImageTopLeft(ctx, protectedArt, rect: CGRect(x: 0, y: 0, width: CGFloat(outW), height: CGFloat(outH)))

        let overviewName = s.detail2Crop != nil ? "04-overview.jpg" : "03-overview.jpg"
        saveJPEG(ctx, to: "\(dir)/\(overviewName)", quality: 0.88)
    }

    print("Built website gallery (\(s.detail2Crop != nil ? 4 : 3) shots): \(s.id)")
}
