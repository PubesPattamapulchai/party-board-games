import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

export interface Rendered {
  html: string;
  /** Visible text with single spaces, so assertions do not depend on tags. */
  text: string;
  /** Text of every button, with "(disabled)" added where it applies. */
  buttons: string[];
  /** Text of every table row. */
  rows: string[];
}

function plain(html: string): string {
  return html.replace(/<[^>]*>/gu, ' ').replace(/&amp;/gu, '&').replace(/\s+/gu, ' ').trim();
}

export function render(element: ReactElement): Rendered {
  const html = renderToStaticMarkup(element);
  return {
    html,
    text: plain(html),
    buttons: [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gsu)].map(
      ([, attributes = '', content = '']) =>
        `${plain(content)}${/\sdisabled(=|\s|$)/u.test(attributes) ? ' (disabled)' : ''}`,
    ),
    rows: [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gsu)].map(([, content = '']) => plain(content)),
  };
}
