// The SVG allowlist check and sniff (D9, M-2, L-1): reviewer bypasses refused, ordinary SVG accepted, linear time.
import { looksLikeSvg, svgProblems } from './svg.mjs';
import { sniffImage } from './tools/studio-images.mjs';

const NS = 'xmlns="http://www.w3.org/2000/svg"';

describe('svgProblems', () => {
  it('accepts ordinary self-contained SVG', () => {
    const ok = [
      `<?xml version="1.0" encoding="UTF-8"?>\n<!-- made by hand --><svg ${NS} viewBox="0 0 10 10"><rect width="10" height="10" fill="#0af"/></svg>`,
      `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink"><defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs><rect fill="url(#g)" width="5" height="5"/><use xlink:href="#g"/></svg>`,
      `<svg ${NS}><style><![CDATA[ rect { fill: url(#g); stroke: teal } ]]></style><text x="1" y="9">A &amp; B</text></svg>`,
      `<svg ${NS}><metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><cc:Work xmlns:cc="http://creativecommons.org/ns#"><dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">x</dc:title></cc:Work></rdf:RDF></metadata><circle r="2" style="fill: red"/><animate attributeName="r" from="1" to="2" dur="1s"/></svg>`,
    ];
    for (const svg of ok) expect(svgProblems(svg), svg).toEqual([]);
  });

  it('refuses the reviewer bypasses: namespaced script / foreignObject, set to a javascript: href, CSS escapes', () => {
    const bad = {
      nsScript: `<svg ${NS} xmlns:s="http://www.w3.org/2000/svg"><s:script>alert(1)</s:script></svg>`,
      setHrefEntity: `<svg ${NS}><a><set attributeName="href" to="&#106;avascript:alert(1)"/><text>x</text></a></svg>`,
      cssEscapedImport: `<svg ${NS}><style>@\\69mport "https://evil.example/x.css";</style></svg>`,
      cssEscapedUrl: `<svg ${NS}><style>rect{fill:u\\72l(https://evil.example/b)}</style></svg>`,
      nsForeign: `<svg ${NS} xmlns:s="http://www.w3.org/2000/svg"><s:foreignObject><iframe src="https://evil.example"/></s:foreignObject></svg>`,
    };
    for (const [name, svg] of Object.entries(bad)) expect(svgProblems(svg).length, name).toBeGreaterThan(0);
  });

  it('refuses handlers, external and data: links, entities, other PIs, CSS tricks and animations of handlers', () => {
    const bad = [
      `<svg ${NS} onload="x()"/>`,
      `<svg ${NS}><rect ONCLICK="x()"/></svg>`,
      `<svg ${NS}><image href="https://tracker.example/p.png"/></svg>`,
      `<svg ${NS}><image xlink:href=" data:image/png;base64,AAAA"/></svg>`,
      `<svg ${NS}><a href="jav&#x09;ascript:x()"><text>t</text></a></svg>`,
      `<!DOCTYPE svg [<!ENTITY x "y">]><svg ${NS}/>`,
      `<?xml-stylesheet href="https://evil.example/x.css"?><svg ${NS}/>`,
      `<svg ${NS}><rect style="fill:url( 'https://x' )"/></svg>`,
      `<svg ${NS}><rect fill="URL(https://x)"/></svg>`,
      `<svg ${NS}><style>/* c */ rect { background: image-set("x.png" 1x) }</style></svg>`,
      `<svg ${NS}><set attributeName="onclick" to="x()"/></svg>`,
      `<svg ${NS}><animate attributeName="xlink:href" values="#a;#b"/></svg>`,
      `<html><svg ${NS}/></html>`,
      `<svg ${NS}><rect`,
      'just text',
    ];
    for (const svg of bad) expect(svgProblems(svg).length, svg).toBeGreaterThan(0);
  });

  it('runs in linear time on hostile input', () => {
    const inputs = [
      '<!---->'.repeat(150000) + 'x',
      `<svg ${NS}>` + '<g a="1" b=\'2\' c=3>'.repeat(40000) + '</svg>',
      `<svg ${NS}><style>` + 'url('.repeat(200000) + '</style></svg>',
      `<svg ${NS}><style>` + '\\'.repeat(500000) + '</style></svg>',
      '&#'.repeat(300000),
    ];
    // Wall-clock budget: a linear scan takes well under 100 ms per input on an idle machine (about 300 ms on a
    // saturated one), while a quadratic or backtracking pattern on ~300k characters takes minutes. 2 s keeps that
    // signal without flaking on a busy CI runner.
    for (const s of inputs) {
      const t = performance.now();
      svgProblems(s);
      looksLikeSvg(s);
      expect(performance.now() - t).toBeLessThan(2_000);
    }
  });
});

describe('sniffImage (M-2)', () => {
  it('answers the reviewer payload "<!---->" x 585 + "x" in milliseconds and still sniffs SVG', () => {
    const t = performance.now();
    expect(sniffImage(Buffer.from('<!---->'.repeat(585) + 'x'))).toBeNull();
    // The old regex backtracked exponentially here (it did not finish); the linear scan needs about 1 ms. 500 ms
    // still catches that regression and leaves room for a GC pause or a saturated CI runner.
    expect(performance.now() - t).toBeLessThan(500);
    expect(sniffImage(Buffer.from('﻿ <?xml version="1.0"?><!-- a --><!DOCTYPE svg><svg viewBox="0 0 1 1"/>'))).toBe('svg');
    expect(sniffImage(Buffer.from('<svgx/>'))).toBeNull();
  });
});
