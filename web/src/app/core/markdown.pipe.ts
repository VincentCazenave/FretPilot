import { Pipe, PipeTransform } from '@angular/core';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Mini rendu Markdown (gras, listes, paragraphes) : le texte est échappé avant. */
@Pipe({ name: 'md' })
export class MarkdownPipe implements PipeTransform {
  transform(text: string): string {
    const lines = escape(text ?? '').split('\n');
    let html = '';
    let inList = false;
    for (const line of lines) {
      const item = line.match(/^\s*[-•]\s+(.*)$/);
      if (item) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += `<li>${item[1]}</li>`;
        continue;
      }
      if (inList) { html += '</ul>'; inList = false; }
      if (line.trim()) html += `<p>${line}</p>`;
    }
    if (inList) html += '</ul>';
    return html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  }
}
