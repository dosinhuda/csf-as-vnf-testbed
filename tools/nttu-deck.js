// SPDX-License-Identifier: AGPL-3.0-or-later
// Dựng bộ slide trên mẫu "Slide Tiến sĩ.pptx" (Trường ĐH Nguyễn Tất Thành) từ một tệp mô tả nội dung.
// Mẫu có 4 trang: bìa (layout 1), nội dung không tiêu đề (layout 2), nội dung có tiêu đề (layout 3), cảm ơn (layout 4).
// Trang nội dung được nhân bản từ slide3 của mẫu: giữ ô tiêu đề, chân trang và số trang, thay hộp chữ thân bài bằng
// các khối của tệp mô tả (gạch đầu dòng, hình PNG, bảng gốc PowerPoint). Bỏ slide2 của mẫu.
// Dùng: NODE_PATH=<node_modules có jszip> node nttu-deck.js <mẫu.pptx> <mô-tả.js> <ra.pptx>
'use strict';
const fs = require('fs'); const path = require('path'); const JSZip = require('jszip');
const [TPL, SPEC, OUT] = process.argv.slice(2);
const spec = require(path.resolve(SPEC));
const EMU = 914400; const I = v => Math.round(v * EMU);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pngSize = f => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const FONT = '<a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/><a:sym typeface="Arial"/>';
const INK = '3F3F3F', MAROON = '581B26';

// Đoạn có gạch đầu dòng theo kiểu của mẫu: cấp 0 "•", cấp 1 "−", cấp 2 "+". Chữ không in đậm (quy tắc viết).
function para(item, o) {
  const it = typeof item === 'string' ? { t: item, lvl: 0 } : item;
  const lv = [[228600, -228600, '•', o.sz0 || 2200, 'Arial', o.sp0 || 600], [457200, -257175, '−', o.sz1 || 1800, 'Arial', o.sp1 || 300], [685800, -168275, '+', o.sz1 || 1800, 'Arial', o.sp1 || 200]][it.lvl || 0];
  const bu = it.nobullet ? '<a:buNone/>' : `<a:buClr><a:srgbClr val="${INK}"/></a:buClr><a:buSzPts val="${lv[3]}"/><a:buFont typeface="${lv[4]}"/><a:buChar char="${lv[2]}"/>`;
  return `<a:p><a:pPr indent="${it.nobullet ? 0 : lv[1]}" lvl="${it.lvl || 0}" marL="${it.nobullet ? 0 : lv[0]}" rtl="0" algn="${it.algn || 'l'}"><a:lnSpc><a:spcPct val="${o.lnPct || 95000}"/></a:lnSpc><a:spcBef><a:spcPts val="${lv[5]}"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft>${bu}</a:pPr>`
    + `<a:r><a:rPr lang="vi-VN" sz="${it.sz || lv[3]}" b="0"><a:solidFill><a:srgbClr val="${it.color || INK}"/></a:solidFill>${FONT}</a:rPr><a:t>${esc(it.t)}</a:t></a:r></a:p>`;
}
function textBox(id, b, items, o = {}) {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${I(b[0])}" y="${I(b[1])}"/><a:ext cx="${I(b[2])}" cy="${I(b[3])}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>`
    + `<p:txBody><a:bodyPr wrap="square" lIns="0" rIns="0" tIns="45700" bIns="45700" anchor="${o.anchor || 't'}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${items.map(x => para(x, o)).join('')}</p:txBody></p:sp>`;
}
function picture(id, rid, file, b) {
  const [w, h] = pngSize(file); const s = Math.min(b[2] / w, b[3] / h); const cw = w * s, ch = h * s;
  const x = b[0] + (b[2] - cw) / 2, y = b[1] + (b[3] - ch) / 2;
  return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}" descr="${esc(path.basename(file))}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>`
    + `<p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${I(x)}" y="${I(y)}"/><a:ext cx="${I(cw)}" cy="${I(ch)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}
// Bảng: hàng đầu nền đỏ sẫm chữ trắng, các hàng sau xen kẽ trắng và hồng nhạt.
function table(id, b, rows, colW, o = {}) {
  const sz = o.sz || 1400; const tw = colW.reduce((a, c) => a + c, 0); const cols = colW.map(c => I(b[2] * c / tw));
  const rh = I(o.rowH || 0.42);
  const line = side => `<a:${side} w="6350"><a:solidFill><a:srgbClr val="BFBFBF"/></a:solidFill></a:${side}>`;
  const cell = (t, head, k, j) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="${head ? 'ctr' : o.justify ? 'just' : j === 0 ? 'ctr' : (o.align || 'l')}"/><a:r><a:rPr lang="vi-VN" sz="${sz}" b="${head ? 1 : 0}"><a:solidFill><a:srgbClr val="${head ? 'FFFFFF' : '262626'}"/></a:solidFill>${FONT}</a:rPr><a:t>${esc(t)}</a:t></a:r></a:p></a:txBody>`
    + `<a:tcPr marL="68580" marR="68580" marT="34290" marB="34290" anchor="ctr">${line('lnL')}${line('lnR')}${line('lnT')}${line('lnB')}<a:solidFill><a:srgbClr val="${head ? MAROON : k % 2 ? 'FFFFFF' : 'F6ECEE'}"/></a:solidFill></a:tcPr></a:tc>`;
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>`
    + `<p:xfrm><a:off x="${I(b[0])}" y="${I(b[1])}"/><a:ext cx="${cols.reduce((a, c) => a + c, 0)}" cy="${rh * rows.length}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">`
    + `<a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${cols.map(c => `<a:gridCol w="${c}"/>`).join('')}</a:tblGrid>`
    + rows.map((r, k) => `<a:tr h="${rh}">${r.map((t, j) => cell(t, k === 0, k, j)).join('')}</a:tr>`).join('') + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
}

(async () => {
  const z = await JSZip.loadAsync(fs.readFileSync(TPL));
  const rd = p => z.file(p).async('string');
  // Trang bìa và trang cảm ơn: thay chữ trong layout và slide, bỏ các khối được chỉ định.
  const edit = async (p, rep, drop = [], dropRun = []) => {
    let s = await rd(p);
    for (const [a, b] of rep) { if (!s.includes(`<a:t>${a}</a:t>`)) throw new Error(`không thấy "${a}" trong ${p}`); s = s.split(`<a:t>${a}</a:t>`).join(`<a:t>${esc(b)}</a:t>`); }
    for (const d of drop) s = s.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, sp => sp.includes(d) ? '' : sp);
    // bỏ một dòng (ngắt dòng và đoạn chữ đi sau) trong khối chữ, giữ các dòng còn lại
    for (const d of dropRun) { const n = s.length; s = s.replace(new RegExp(`<a:br>(?:(?!<a:br>)[\\s\\S])*?</a:br><a:r>(?:(?!<a:r>)[\\s\\S])*?<a:t>${d}</a:t></a:r>`), ''); if (s.length === n) throw new Error(`không bỏ được "${d}" trong ${p}`); }
    z.file(p, s);
  };
  // Bìa bài giảng (spec.cover.lectureStyle): dòng loại tài liệu (BÀI GIẢNG, LECTURE) cỡ 28, nhích lên để không chạm tên buổi;
  // chữ đỏ (FF0000, C00000) trên bìa đổi sang xanh đậm 002060 của mẫu.
  if (spec.cover.lectureStyle) for (const p of ['ppt/slideLayouts/slideLayout1.xml', 'ppt/slides/slide1.xml']) { let s = await rd(p);
    s = s.replace(/<p:sp>(?:(?!<p:sp>)[\s\S])*?<a:t>TÊN ĐỀ TÀI<\/a:t>[\s\S]*?<\/p:sp>/, sp => sp
      .replace('<a:off x="-50213" y="2739577"/><a:ext cx="12116703" cy="400110"/>', '<a:off x="-50213" y="2650000"/><a:ext cx="12116703" cy="523220"/>')
      .replace('sz="2000"', 'sz="2800"'));
    s = s.replace(/srgbClr val="(FF0000|C00000)"/g, 'srgbClr val="002060"');
    z.file(p, s); }
  await edit('ppt/slideLayouts/slideLayout1.xml', spec.cover.layoutText);
  await edit('ppt/slides/slide1.xml', spec.cover.slideText, spec.cover.drop || []);
  // Bìa bài giảng: dòng tên học phần (dòng đầu khối trên cùng) chuyển xuống ngay dưới dòng loại tài liệu (BÀI GIẢNG...);
  // khối trên cùng chỉ còn tên khoa; giảng viên nhích lên, tên buổi nhích xuống cho cân.
  if (spec.cover.lectureStyle) {
    const p = 'ppt/slideLayouts/slideLayout1.xml'; let s = await rd(p); let course = null;
    s = s.replace(/<a:off x="66338" y="794183"\/>[\s\S]*?<\/p:sp>/, sp => sp.replace(/<a:r>(<a:rPr[\s\S]*?<\/a:rPr>)<a:t>([^<]*)<\/a:t><\/a:r><a:br>[\s\S]*?<\/a:br>/, (m, rp, t) => { course = t; return ''; }));
    if (course === null) throw new Error('không tách được dòng tên học phần trên bìa');
    s = s.replace(/<a:off x="-50213" y="2650000"\/><a:ext cx="12116703" cy="523220"\/>([\s\S]*?)<\/a:t><\/a:r>/, (m, mid) => {
      const rp = mid.match(/<a:rPr[\s\S]*?<\/a:rPr>/)[0];
      return '<a:off x="-50213" y="2150000"/><a:ext cx="12116703" cy="1046440"/>' + mid + '</a:t></a:r><a:br>' + rp + '</a:br><a:r>' + rp + '<a:t>' + course + '</a:t></a:r>';
    });
    z.file(p, s);
    const q = 'ppt/slides/slide1.xml'; let t = await rd(q);
    t = t.replace('<a:off x="2251587" y="1882536"/>', '<a:off x="2251587" y="1450000"/>').replace('<a:off x="75297" y="3205580"/>', '<a:off x="75297" y="3350000"/>');
    // dòng tên buổi (BUỔI n: ...) dùng màu đỏ đậm 581B26 của chân trang
    t = t.replace(/<a:off x="75297" y="3350000"\/>[\s\S]*?<\/p:sp>/, sp => sp.replace(/srgbClr val="002060"/g, 'srgbClr val="581B26"'));
    z.file(q, t);
  }
  await edit('ppt/slideLayouts/slideLayout4.xml', spec.closing.layoutText);
  await edit('ppt/slides/slide4.xml', spec.closing.slideText, [], spec.closing.dropRun || []);

  // Trang nội dung.
  const base = await rd('ppt/slides/slide3.xml');
  const head = base.slice(0, base.indexOf('<p:sp><p:nvSpPr><p:cNvPr id="113"'));
  const tail = '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  let media = 0; const newSlides = [];
  spec.slides.forEach((sl, n) => {
    const num = 5 + n; let id = 200; const rels = ['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout3.xml"/>'];
    let body = '';
    for (const blk of sl.blocks) {
      if (blk.text) body += textBox(id++, blk.box, blk.text, blk);
      if (blk.image) {
        const name = `p3img${++media}.png`; z.file(`ppt/media/${name}`, fs.readFileSync(blk.image));
        const rid = `rId${rels.length + 1}`; rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${name}"/>`);
        body += picture(id++, rid, blk.image, blk.box);
      }
      // bài giảng: chữ trong bảng căng đều từ trái, trừ hàng tiêu đề
      if (blk.table) body += table(id++, blk.box, blk.table, blk.colW, spec.cover.lectureStyle ? Object.assign({}, blk, { justify: true }) : blk);
    }
    let x = head.replace('<a:t>Tên tiêu đề mục</a:t>', `<a:t>${esc(sl.title)}</a:t>`).replace('<a:t>Tên đề tài</a:t>', `<a:t>${esc(spec.footer)}</a:t>`);
    z.file(`ppt/slides/slide${num}.xml`, x + body + tail);
    z.file(`ppt/slides/_rels/slide${num}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
    newSlides.push(num);
  });
  // Bỏ slide2, slide3 của mẫu (slide3 chỉ làm khuôn).
  for (const k of [2, 3]) { z.remove(`ppt/slides/slide${k}.xml`); z.remove(`ppt/slides/_rels/slide${k}.xml.rels`); z.remove(`ppt/notesSlides/notesSlide${k}.xml`); z.remove(`ppt/notesSlides/_rels/notesSlide${k}.xml.rels`); }
  // Thứ tự: bìa, các trang nội dung, cảm ơn.
  let prels = await rd('ppt/_rels/presentation.xml.rels');
  prels = prels.replace(/<Relationship Id="rId6"[^>]*\/>/, '').replace(/<Relationship Id="rId7"[^>]*\/>/, '');
  const add = newSlides.map(k => `<Relationship Id="rIdS${k}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${k}.xml"/>`).join('');
  z.file('ppt/_rels/presentation.xml.rels', prels.replace('</Relationships>', add + '</Relationships>'));
  let pres = await rd('ppt/presentation.xml');
  const ids = ['<p:sldId id="256" r:id="rId5"/>'].concat(newSlides.map((k, i) => `<p:sldId id="${300 + i}" r:id="rIdS${k}"/>`), ['<p:sldId id="259" r:id="rId8"/>']);
  z.file('ppt/presentation.xml', pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, `<p:sldIdLst>${ids.join('')}</p:sldIdLst>`));
  let ct = await rd('[Content_Types].xml');
  ct = ct.replace(/<Override PartName="\/ppt\/slides\/slide[23]\.xml"[^>]*\/>/g, '').replace(/<Override PartName="\/ppt\/notesSlides\/notesSlide[23]\.xml"[^>]*\/>/g, '');
  ct = ct.replace('</Types>', newSlides.map(k => `<Override PartName="/ppt/slides/slide${k}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('') + '</Types>');
  z.file('[Content_Types].xml', ct);
  fs.writeFileSync(OUT, await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  console.log(`ok ${OUT}: ${newSlides.length + 2} trang`);
})().catch(e => { console.error(e.message); process.exit(1); });
