import { icons, width, height } from '@iconify-json/meteor-icons/icons.json';
import license from '../assets/meteor-icons-license.txt?raw';

const names = [
  'arrow-down', 'arrow-left', 'arrow-up-right', 'badge-check', 'check', 'chevron-down',
  'circle-question', 'code', 'comment-dots', 'eclipse', 'key', 'minus', 'pencil', 'xmark',
] as const satisfies readonly (keyof typeof icons)[];

export type MeteorIconName = (typeof names)[number];

export function GET() {
  const symbols = names.map((name) =>
    `<symbol id="${name}" viewBox="0 0 ${width} ${height}">${icons[name].body}</symbol>`
  ).join('\n');
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg"><!--\n${license}\n-->\n${symbols}\n</svg>`, {
    headers: { 'Content-Type': 'image/svg+xml' },
  });
}
