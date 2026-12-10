import { test, expect } from '@playwright/test';
import { runGeometryScript } from '../../lib/geometry/universal-figure';

test('free annotations and side measures preserve named vertices and midpoint positions', () => {
  const svg = runGeometryScript(`
    const A = pt('A',0,0), B = pt('B',4,0);
    seg(A,B);
    label('A','β','below');
    label(A,'left');
    segmentLabel(A,'B','3,5 m','below');
    label('√2 cm',1,1,'right');
    labelAt(2,2,'x < y','left');
    label('30°',{x:0,y:1},'right');
    label(1,3,'1:25','above');
    label('B','right',12);
  `);
  for (const text of [
    'A',
    'β',
    '3,5 m',
    '√2 cm',
    'x &lt; y',
    '30°',
    '1:25',
    '12',
  ])
    expect(svg).toContain('>' + text + '</text>');
  const endX = Number(svg.match(/<line[^>]*x2="([^"]+)"/)?.[1]);
  const midX = Number(svg.match(/<text x="([^"]+)"[^>]*>3,5 m</)?.[1]);
  expect(midX).toBeCloseTo(endX / 2, 1);
  expect(svg).not.toContain('>__p');
  expect(() => runGeometryScript("pt('O',0,0);seg('O','4 km')")).toThrow(
    /chưa được đăng ký/,
  );
  expect(() => runGeometryScript("label('4 km','above')")).toThrow(
    /thiếu vị trí/,
  );
});
