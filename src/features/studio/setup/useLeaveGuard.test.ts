import { appPathOf } from './useLeaveGuard';

describe('appPathOf', () => {
  it('reads in-app paths of the HashRouter and of plain router links', () => {
    expect(appPathOf('#/p/show/studio')).toBe('/p/show/studio');
    expect(appPathOf('/p/show/studio/setup?x=1')).toBe('/p/show/studio/setup?x=1');
  });

  it('ignores external links, protocol-relative links, anchors and empty hrefs', () => {
    for (const href of ['https://example.com', '//example.com/x', '#section', 'mailto:a@example.com', '', null]) {
      expect(appPathOf(href)).toBeNull();
    }
  });
});
