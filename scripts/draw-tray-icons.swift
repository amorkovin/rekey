import AppKit

// Renders macOS menu-bar template icons (black + alpha) at @1x and @2x.
// Usage: swift scripts/draw-tray-icons.swift <output-dir>
// Electron treats files whose name ends in "Template" as template images and picks up @2x automatically.
let outDir = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
let canvas: CGFloat = 18 // points

func render(_ name: String, scale: CGFloat, draw: (CGContext) -> Void) {
    let px = Int(canvas * scale)
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8,
                               samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                               colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.current = ctx
    let cg = ctx.cgContext
    cg.scaleBy(x: scale, y: scale)
    NSColor.black.setFill()
    NSColor.black.setStroke()
    draw(cg)
    NSGraphicsContext.restoreGraphicsState()
    let suffix = scale == 1 ? "" : "@\(Int(scale))x"
    let url = URL(fileURLWithPath: outDir).appendingPathComponent("\(name)\(suffix).png")
    try! rep.representation(using: .png, properties: [:])!.write(to: url)
    print("wrote \(url.path)")
}

// Speech bubble body + tail as one fillable path (tail filled separately to avoid winding seams)
func bubblePaths(_ r: CGRect, radius: CGFloat, tailLeft: Bool) -> [NSBezierPath] {
    let body = NSBezierPath(roundedRect: r, xRadius: radius, yRadius: radius)
    let tail = NSBezierPath()
    if tailLeft {
        tail.move(to: CGPoint(x: r.minX + 1.8, y: r.minY + 0.5))
        tail.line(to: CGPoint(x: r.minX + 1.2, y: r.minY - 2.6))
        tail.line(to: CGPoint(x: r.minX + 5.0, y: r.minY + 0.5))
    } else {
        tail.move(to: CGPoint(x: r.maxX - 1.8, y: r.minY + 0.5))
        tail.line(to: CGPoint(x: r.maxX - 1.2, y: r.minY - 2.6))
        tail.line(to: CGPoint(x: r.maxX - 5.0, y: r.minY + 0.5))
    }
    tail.close()
    return [body, tail]
}

func knockOutGlyph(_ cg: CGContext, _ s: String, center: CGPoint, size: CGFloat) {
    let font = NSFont.systemFont(ofSize: size, weight: .heavy)
    let str = NSAttributedString(string: s, attributes: [.font: font, .foregroundColor: NSColor.black])
    let w = str.size().width
    cg.saveGState()
    cg.setBlendMode(.destinationOut)
    str.draw(at: CGPoint(x: center.x - w / 2, y: center.y - font.capHeight / 2 + font.descender))
    cg.restoreGState()
}

// Idle: front bubble (filled, "A" knocked out) over a back bubble (filled, "Я" knocked out), separated by a clear gap.
func drawIdle(_ cg: CGContext) {
    let back = CGRect(x: 7.2, y: 3.2, width: 10.0, height: 8.6)
    let front = CGRect(x: 0.8, y: 7.4, width: 10.6, height: 9.0)

    cg.beginTransparencyLayer(auxiliaryInfo: nil)
    bubblePaths(back, radius: 2.6, tailLeft: false).forEach { $0.fill() }
    knockOutGlyph(cg, "Я", center: CGPoint(x: back.midX + 1.9, y: back.midY - 1.3), size: 6.6)

    // clear gap around the front bubble
    cg.saveGState()
    cg.setBlendMode(.clear)
    NSBezierPath(roundedRect: front.insetBy(dx: -1.1, dy: -1.1), xRadius: 3.6, yRadius: 3.6).fill()
    cg.restoreGState()

    bubblePaths(front, radius: 2.6, tailLeft: true).forEach { $0.fill() }
    knockOutGlyph(cg, "A", center: CGPoint(x: front.midX, y: front.midY), size: 7.6)
    cg.endTransparencyLayer()
}

// Busy: clock face with hands and an open arc (request in progress)
func drawBusy(_ cg: CGContext) {
    let c = CGPoint(x: 9, y: 9)
    let arc = NSBezierPath()
    arc.appendArc(withCenter: c, radius: 6.8, startAngle: 120, endAngle: 60, clockwise: false)
    arc.lineWidth = 1.6
    arc.lineCapStyle = .round
    arc.stroke()

    // arrow head at the arc end (top-right)
    let end = CGPoint(x: c.x + 6.8 * cos(.pi / 3), y: c.y + 6.8 * sin(.pi / 3))
    let head = NSBezierPath()
    head.move(to: CGPoint(x: end.x - 3.0, y: end.y + 1.4))
    head.line(to: CGPoint(x: end.x + 0.6, y: end.y + 0.8))
    head.line(to: CGPoint(x: end.x - 0.4, y: end.y - 2.8))
    head.close()
    head.fill()

    let hands = NSBezierPath()
    hands.move(to: CGPoint(x: c.x, y: c.y + 4.0))
    hands.line(to: c)
    hands.line(to: CGPoint(x: c.x + 3.0, y: c.y - 1.6))
    hands.lineWidth = 1.6
    hands.lineCapStyle = .round
    hands.lineJoinStyle = .round
    hands.stroke()
}

for scale: CGFloat in [1, 2] {
    render("trayTemplate", scale: scale, draw: drawIdle)
    render("trayBusyTemplate", scale: scale, draw: drawBusy)
}
