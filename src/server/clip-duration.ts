function box(data: Buffer, name: string): Buffer | undefined {
  for (let start = 0; start + 8 <= data.length;) {
    let length = data.readUInt32BE(start);
    let header = 8;
    if (length === 1) {
      header = 16;
      if (start + header > data.length) return;
      length = Number(data.readBigUInt64BE(start + 8));
    } else if (length === 0) {
      length = data.length - start;
    }
    if (length < header || length > data.length - start) return;
    if (data.toString("ascii", start + 4, start + 8) === name)
      return data.subarray(start + header, start + length);
    start += length;
  }
}

/** Read ISO BMFF movie duration. Fragmented streams with no declared duration are rejected. */
export function clipDuration(data: Buffer) {
  const movie = box(data, "moov");
  const header = movie && box(movie, "mvhd");
  if (!header) return 0;
  if (header[0] === 0 && header.length >= 20) {
    const scale = header.readUInt32BE(12);
    return scale ? header.readUInt32BE(16) / scale : 0;
  }
  if (header[0] === 1 && header.length >= 32) {
    const scale = header.readUInt32BE(20);
    return scale ? Number(header.readBigUInt64BE(24)) / scale : 0;
  }
  return 0;
}
