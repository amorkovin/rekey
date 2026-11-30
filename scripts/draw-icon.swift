import AppKit

// Renders a 1024x1024 macOS-style app icon: blue squircle with two speech bubbles ("A" and "Я").
let size: CGFloat = 1024
let out = CommandLine.arguments[1]

let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(size), pixelsHigh: Int(size),
                           bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                           colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
let ctx = NSGraphicsContext(bitmapImageRep: rep)!
NSGraphicsContext.current = ctx
let cg = ctx.cgContext

func rgb(_ hex: UInt32, _ a: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
            blue: CGFloat(hex & 0xff) / 255, alpha: a)
}

// Apple icon grid: 824x824 body centered, ~185px corner radius
let body = CGRect(x: 100, y: 100, width: 824, height: 824)
let bodyPath = NSBezierPath(roundedRect: body, xRadius: 185, yRadius: 185)

// Drop shadow under the body
cg.saveGState()
cg.setShadow(offset: CGSize(width: 0, height: -12), blur: 28, color: NSColor.black.withAlphaComponent(0.30).cgColor)
rgb(0x1E40AF).setFill()
bodyPath.fill()
cg.restoreGState()

// Body gradient (top lighter → bottom deeper)
cg.saveGState()
bodyPath.addClip()
NSGradient(starting: rgb(0x4F8DFD), ending: rgb(0x1E3FAE))!.draw(in: body, angle: -90)
// soft top highlight
NSGradient(starting: NSColor.white.withAlphaComponent(0.18), ending: NSColor.white.withAlphaComponent(0))!
    .draw(in: CGRect(x: body.minX, y: body.midY, width: body.width, height: body.height / 2), angle: -90)
cg.restoreGState()

func fillBubble(_ rect: CGRect, radius: CGFloat, tailLeft: Bool) {
    let p = NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius)
    let tail = NSBezierPath()
    if tailLeft {
        tail.move(to: CGPoint(x: rect.minX + 70, y: rect.minY + 10))
        tail.line(to: CGPoint(x: rect.minX + 40, y: rect.minY - 70))
        tail.line(to: CGPoint(x: rect.minX + 150, y: rect.minY + 10))
    } else {
        tail.move(to: CGPoint(x: rect.maxX - 70, y: rect.minY + 10))
        tail.line(to: CGPoint(x: rect.maxX - 40, y: rect.minY - 70))
        tail.line(to: CGPoint(x: rect.maxX - 150, y: rect.minY + 10))
    }
    tail.close()
    // Fill body and tail separately inside one transparency layer so the shadow is applied once to the union
    cg.beginTransparencyLayer(auxiliaryInfo: nil)
    p.fill()
    tail.fill()
    cg.endTransparencyLayer()
}

func drawGlyph(_ s: String, in rect: CGRect, color: NSColor, fontSize: CGFloat) {
    let font = NSFont.systemFont(ofSize: fontSize, weight: .heavy)
    let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color]
    let str = NSAttributedString(string: s, attributes: attrs)
    let b = str.size()
    // optically center using cap height
    // draw(at:) origin is the bottom of the line box; baseline sits |descender| above it
    let y = rect.midY - font.capHeight / 2 + font.descender
    str.draw(at: CGPoint(x: rect.midX - b.width / 2, y: y))
}

// Back bubble (right/bottom): dark navy with "Я"
let backRect = CGRect(x: 430, y: 250, width: 380, height: 340)
cg.saveGState()
cg.setShadow(offset: CGSize(width: 0, height: -8), blur: 20, color: NSColor.black.withAlphaComponent(0.25).cgColor)
rgb(0xFFB020).setFill()
fillBubble(backRect, radius: 90, tailLeft: false)
cg.restoreGState()
drawGlyph("Я", in: backRect.offsetBy(dx: 30, dy: -28), color: rgb(0x1E3A8A), fontSize: 230)

// Front bubble (left/top): white with "A"
let frontRect = CGRect(x: 214, y: 470, width: 400, height: 360)
cg.saveGState()
cg.setShadow(offset: CGSize(width: 0, height: -10), blur: 24, color: NSColor.black.withAlphaComponent(0.28).cgColor)
NSColor.white.setFill()
fillBubble(frontRect, radius: 95, tailLeft: true)
cg.restoreGState()
drawGlyph("A", in: frontRect, color: rgb(0x2453D6), fontSize: 270)

NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
print("wrote \(out)")
