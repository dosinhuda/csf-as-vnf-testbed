// SPDX-License-Identifier: AGPL-3.0-or-later
// JXA: osascript -l JavaScript pdf2png.js in.pdf outdir  -> p01.png, p02.png ... rộng 1100px
ObjC.import('Quartz'); ObjC.import('AppKit');
function run(argv) {
  const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]));
  const n = doc.pageCount;
  for (let i = 0; i < n; i++) {
    const page = doc.pageAtIndex(i);
    const b = page.boundsForBox($.kPDFDisplayBoxMediaBox);
    const W = 1100, s = W / b.size.width, H = Math.round(b.size.height * s);
    const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(null, W, H, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
    $.NSGraphicsContext.saveGraphicsState;
    const ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
    $.NSGraphicsContext.setCurrentContext(ctx);
    $.NSColor.whiteColor.set; $.NSRectFill($.NSMakeRect(0, 0, W, H));
    $.CGContextScaleCTM(ctx.CGContext, s, s);
    page.drawWithBoxToContext($.kPDFDisplayBoxMediaBox, ctx.CGContext);
    $.NSGraphicsContext.restoreGraphicsState;
    rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $()).writeToFileAtomically(argv[1] + '/p' + String(i + 1).padStart(2, '0') + '.png', true);
  }
  return n;
}
