const MAX_BYTES = 9_000;

export function evidenceChunks(sections, maxChunks) {
  const chunks = [];
  let current = { text: '', locations: [], page: null, size: 0 };

  function flush() {
    if (current.text) chunks.push(current);
    current = { text: '', locations: [], page: null, size: 0 };
  }

  for (const section of sections) {
    if (current.text && current.page !== section.page) flush();
    if (chunks.length >= maxChunks) return { chunks, truncated: true };
    let remaining = section.text;
    while (remaining.length) {
      const breakBytes = current.text ? 1 : 0;
      const available = MAX_BYTES - current.size - breakBytes;
      let part = remaining;
      if (Buffer.byteLength(part) > available) {
        // Ouvrir un nouveau segment pour les longues sections afin de ne pas couper une règle.
        if (current.text) {
          flush();
          if (chunks.length >= maxChunks) return { chunks, truncated: true };
          continue;
        }
        let end = 0;
        let bytes = 0;
        for (const character of part) {
          bytes += Buffer.byteLength(character);
          if (bytes > available) break;
          end += character.length;
        }
        const word = part.lastIndexOf(' ', end);
        part = part.slice(0, word > end / 2 ? word : end);
      }
      if (breakBytes) current.text += '\n';
      current.locations.push({
        start: current.text.length,
        end: current.text.length + part.length,
        section: section.section,
      });
      current.text += part;
      current.page = section.page;
      current.size += Buffer.byteLength(part) + breakBytes;
      remaining = remaining.slice(part.length).trimStart();
      if (remaining) {
        flush();
        if (chunks.length >= maxChunks) return { chunks, truncated: true };
      }
    }
  }
  flush();
  return { chunks, truncated: false };
}

export function excerptSection(chunk, excerpt) {
  const offset = chunk.text.indexOf(excerpt);
  if (offset < 0) return null;
  return chunk.locations.find(({ start, end }) => offset >= start && offset + excerpt.length <= end)?.section ?? null;
}
