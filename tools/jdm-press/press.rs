// SPDX-License-Identifier: GPL-3.0-only
// The packing half of JDM 1.0 for a browser worker. Adapted from jhd3197/JDM jdm.py
// (layout of the scoresheets) and src/main.rs (move stream), single-threaded.
// The JavaScript side adds the SHA-256 envelopes and reads every result back.
use lzma_rust2::{XzOptions, XzWriter};
use shakmaty::san::San;
use std::collections::{BTreeMap, BTreeSet};
use std::io::Write;

const TAG_NAMES: [&[u8]; 10] = [
    b"Event", b"Site", b"Date", b"Round", b"White", b"Black", b"Result", b"WhiteElo", b"BlackElo",
    b"ECO",
];
const GROUPS: [&[usize]; 8] = [&[0], &[1], &[2], &[3], &[4, 5], &[6], &[7, 8], &[9]];
const BLOCK: usize = 1024;
const MAX_LINE: usize = 65535;
// What readCompact accepts (../jdm-reader/compact.js and compact.rs). A collection
// past these is kept as plain compressed text instead.
const MAX_RECORDS: usize = 100_000;
const MAX_PLIES: usize = 2_000_000;
const MAX_SAN: usize = 30_000_000;

fn put(out: &mut Vec<u8>, data: &[u8]) {
    out.extend((data.len() as u32).to_le_bytes());
    out.extend(data);
}

fn compress(data: &[u8]) -> Result<Vec<u8>> {
    let mut writer = XzWriter::new(Vec::new(), XzOptions::with_preset(6))?;
    writer.write_all(data)?;
    Ok(writer.finish()?)
}

/// Each game starts at a line beginning with `[Event `. Anything before the first one is its own record.
fn records(data: &[u8]) -> Vec<&[u8]> {
    let mut rows = vec![];
    let mut start = 0;
    for at in 1..data.len() {
        if data[at - 1] == b'\n' && data[at..].starts_with(b"[Event ") {
            rows.push(&data[start..at]);
            start = at;
        }
    }
    if start < data.len() {
        rows.push(&data[start..]);
    }
    rows
}

fn find(data: &[u8], needle: &[u8]) -> Option<usize> {
    data.windows(needle.len()).position(|part| part == needle)
}

struct Plain<'a> {
    tags: Vec<&'a [u8]>,
    san: Vec<u8>,
    style: u8,
}

fn plain_record(tags: &[&[u8]], san: &[u8], style: u8) -> Vec<u8> {
    let nl: &[u8] = if style & 1 == 1 { b"\r\n" } else { b"\n" };
    let mut out = vec![];
    for (i, tag) in tags.iter().enumerate() {
        if i > 0 {
            out.extend(nl);
        }
        for part in [b"[", TAG_NAMES[i], b" \"", tag, b"\"]"] {
            out.extend(part);
        }
    }
    out.extend(nl);
    out.extend(nl);
    let moves: Vec<&[u8]> = san.split(|&b| b == b' ').filter(|m| !m.is_empty()).collect();
    let mut length = 0;
    for (i, pair) in moves.chunks(2).enumerate() {
        if length >= 72 {
            out.extend(nl);
            length = 0;
        }
        let from = out.len();
        if length > 0 {
            out.push(b' ');
        }
        out.extend((i + 1).to_string().as_bytes());
        out.push(b'.');
        out.extend(pair[0]);
        if let Some(reply) = pair.get(1) {
            out.push(b' ');
            out.extend(*reply);
        }
        length += out.len() - from;
    }
    out.extend(b"  ");
    out.extend(tags[6]);
    for _ in 0..1 + (style >> 1) {
        out.extend(nl);
    }
    out
}

/// The layout Torre's master files use. Taken only when it rebuilds the exact bytes.
fn recognize(record: &[u8]) -> Option<Plain<'_>> {
    if record.contains(&0) {
        return None;
    }
    let windows = find(record, b"\r\n").is_some();
    let (nl, gap): (&[u8], &[u8]) = if windows { (b"\r\n", b"\r\n\r\n") } else { (b"\n", b"\n\n") };
    let split = find(record, gap)?;
    let (mut head, body) = (&record[..split], &record[split + gap.len()..]);
    let mut tags = vec![];
    loop {
        let end = find(head, nl).unwrap_or(head.len());
        let name = TAG_NAMES.get(tags.len())?;
        let value = head[..end].strip_prefix(b"[")?.strip_prefix(*name)?.strip_prefix(b" \"")?;
        tags.push(value.strip_suffix(b"\"]")?);
        if end == head.len() {
            break;
        }
        head = &head[end + nl.len()..];
    }
    if tags.len() < 9 {
        return None;
    }
    let trimmed = body.len() - body.iter().rev().take_while(|b| matches!(b, b'\r' | b'\n')).count();
    let main = body[..trimmed].strip_suffix(tags[6])?.strip_suffix(b"  ")?;
    if !main.is_ascii() || main.len() > MAX_LINE || main.iter().any(|b| b"{(;$\x0b\x0c".contains(b)) {
        return None;
    }
    let mut san = vec![];
    for token in main.split(u8::is_ascii_whitespace) {
        let digits = token.iter().take_while(|b| b.is_ascii_digit()).count();
        let bare = if digits > 0 && token.get(digits) == Some(&b'.') { &token[digits + 1..] } else { token };
        if !bare.is_empty() {
            if !san.is_empty() {
                san.push(b' ');
            }
            san.extend(bare);
        }
    }
    let style = windows as u8 + 2 * record.ends_with(gap) as u8;
    (plain_record(&tags, &san, style) == record).then_some(Plain { tags, san, style })
}

/// Any other standard game: its moves, and its text with a zero byte where each move was.
/// Comments, clocks and variations stay in the text.
fn template(record: &[u8]) -> Option<(Vec<u8>, Vec<u8>)> {
    if record.contains(&0) || !record.starts_with(b"[Event ") {
        return None;
    }
    let mut at = (0..record.len()).find_map(|i| {
        let rest = &record[i..];
        [&b"\r\n\r\n"[..], b"\r\n\n", b"\n\r\n", b"\n\n"].iter().find(|gap| rest.starts_with(gap)).map(|gap| i + gap.len())
    })?;
    if find(&record[..at], b"[FEN ").is_some() || find(&record[..at], b"[Variant ").is_some() {
        return None;
    }
    let mut pattern = record[..at].to_vec();
    let (mut san, mut moves, mut depth) = (Vec::new(), 0, 0usize);
    while at < record.len() {
        let rest = &record[at..];
        let length = match rest[0] {
            b'{' => rest.iter().position(|&b| b == b'}')? + 1,
            b'}' => return None,
            b';' => rest.iter().position(|b| matches!(b, b'\r' | b'\n')).unwrap_or(rest.len()),
            b'(' => {
                depth += 1;
                1
            }
            b')' => {
                depth = depth.checked_sub(1)?;
                1
            }
            b'$' | b' ' | b'\t' | b'\r' | b'\n' => 1,
            0x0b | 0x0c => return None,
            _ => {
                let digits = rest.iter().take_while(|b| b.is_ascii_digit()).count();
                let dots = rest[digits..].iter().take(3).take_while(|&&b| b == b'.').count();
                let word = if digits > 0 && dots > 0 {
                    digits + dots
                } else {
                    rest.iter().position(|b| b" \t\r\n\x0b\x0c{};$()".contains(b)).unwrap_or(rest.len())
                };
                let token = &rest[..word];
                let marks = token.iter().rev().take_while(|b| matches!(b, b'!' | b'?')).count();
                let name = &token[..word - marks];
                if depth == 0 && digits == 0 && !name.is_empty() && name != b"*" {
                    if moves > 0 {
                        san.push(b' ');
                    }
                    san.extend(name);
                    moves += 1;
                    pattern.push(0);
                    pattern.extend(&token[name.len()..]);
                    at += word;
                    continue;
                }
                word
            }
        };
        pattern.extend(&rest[..length]);
        at += length;
    }
    (depth == 0 && moves > 0 && moves <= 4096 && san.len() <= MAX_LINE && san.is_ascii()).then_some((san, pattern))
}

/// Equal names and ratings on either side share one dictionary.
fn put_columns(out: &mut Vec<u8>, mut columns: Vec<Vec<&[u8]>>, lines: &[Vec<u8>]) {
    let mut by_line: Vec<usize> = (0..lines.len()).collect();
    by_line.sort_by(|&a, &b| lines[a].cmp(&lines[b]));
    columns[9] = by_line.iter().map(|&i| columns[9][i]).collect();
    for group in GROUPS {
        let values: Vec<&[u8]> = group.iter().flat_map(|&k| columns[k].iter().copied()).collect();
        let words: BTreeSet<&[u8]> = values.iter().copied().collect();
        let ids: BTreeMap<&[u8], usize> = words.iter().enumerate().map(|(i, &w)| (w, i)).collect();
        let bits = usize::BITS - words.len().saturating_sub(1).leading_zeros();
        let width = (bits as usize).div_ceil(8).max(1);
        put(out, &words.iter().flat_map(|w| w.iter().copied().chain([0])).collect::<Vec<u8>>());
        put(out, &values.iter().flat_map(|v| ids[v].to_le_bytes().into_iter().take(width)).collect::<Vec<u8>>());
    }
}

fn read_moves(text: &str) -> Option<(Vec<Move>, u16)> {
    let mut pos = Chess::default();
    let (mut moves, mut exact) = (vec![], String::new());
    for word in text.split_ascii_whitespace() {
        if moves.len() >= 4096 {
            return None;
        }
        let mv = San::from_ascii(word.as_bytes()).ok()?.to_move(&pos).ok()?;
        if !exact.is_empty() {
            exact.push(' ');
        }
        SanPlus::from_move_and_play_unchecked(&mut pos, &mv).append_to_string(&mut exact);
        moves.push(mv);
    }
    if exact == text {
        return Some((moves, 0));
    }
    // Some scoresheets write a mate with + or nothing. Keep that spelling.
    let stem = exact.strip_suffix('#')?;
    if text.strip_suffix('+') == Some(stem) {
        Some((moves, 1))
    } else {
        (text == stem).then_some((moves, 2))
    }
}

type Cdf<const N: usize> = fn(&Chess, &shakmaty::MoveList, &[Move], &[i8; N], &mut Vec<u64>);

/// Returns (lengths and weights, arithmetic streams), or None past the reader's move budget.
fn move_stream<const N: usize>(
    entries: &[&[u8]],
    train: fn(&[Vec<Move>]) -> [i8; N],
    cdf: Cdf<N>,
) -> Result<Option<(Vec<u8>, Vec<u8>)>> {
    let mut lines = Vec::with_capacity(entries.len());
    let mut variants = Vec::with_capacity(entries.len());
    for entry in entries {
        let (line, variant) = read_moves(std::str::from_utf8(entry)?).unwrap_or((vec![], 3));
        lines.push(line);
        variants.push(variant);
    }
    if lines.iter().map(Vec::len).sum::<usize>() > MAX_PLIES {
        return Ok(None);
    }
    let mut meta = (entries.len() as u32).to_le_bytes().to_vec();
    let mut shared = Vec::with_capacity(entries.len());
    for (i, line) in lines.iter().enumerate() {
        let same = if variants[i] == 3 {
            meta.extend(u16::MAX.to_le_bytes());
            meta.extend(u16::try_from(entries[i].len())?.to_le_bytes());
            meta.extend(entries[i]);
            0
        } else {
            let same = if i % BLOCK == 0 {
                0
            } else {
                line.iter().zip(&lines[i - 1]).take_while(|(a, b)| a == b).count()
            };
            meta.extend((same as u16).to_le_bytes());
            meta.extend(((line.len() - same) as u16 | (variants[i] << 14)).to_le_bytes());
            same
        };
        shared.push(same);
    }
    let weights = train(&lines);
    meta.extend(weights.map(|w| w as u8));
    let mut streams = vec![];
    let mut dist = vec![];
    for (chunk, shared) in lines.chunks(BLOCK).zip(shared.chunks(BLOCK)) {
        let mut encoder = coder::Encoder::new();
        for (line, &same) in chunk.iter().zip(shared) {
            let mut pos = Chess::default();
            for (ply, mv) in line.iter().enumerate() {
                if ply >= same {
                    let mut legal = pos.legal_moves();
                    legal.sort_unstable_by_key(|m| {
                        (m.from().unwrap() as u32) * 512 + (m.to() as u32) * 8 + m.promotion().map_or(0, |r| r as u32)
                    });
                    cdf(&pos, &legal, &line[..ply], &weights, &mut dist);
                    encoder.put(&dist, legal.iter().position(|m| m == mv).context("Illegal move")?);
                }
                pos.play_unchecked(mv);
            }
        }
        put(&mut streams, &encoder.finish());
    }
    Ok(Some((meta, streams)))
}

fn planes(data: &[u8], n: usize) -> Vec<u8> {
    (0..n).flat_map(|i| data.iter().skip(i).step_by(n).copied()).collect()
}

/// The PGNs in `data`, one after another. `names` holds a JSON string and `hashes` a SHA-256 per line.
/// Returns section(catalog) + section(side data) + streams, or nothing when the chess codec cannot help.
fn pack(data: &[u8], sizes: &[u32], names: &str, hashes: &str, dense: bool) -> Result<Vec<u8>> {
    let mut rest = data;
    let (mut rows, mut manifest) = (vec![], vec![]);
    for ((&size, name), hash) in sizes.iter().zip(names.lines()).zip(hashes.lines()) {
        let (file, after) = rest.split_at_checked(size as usize).context("Wrong file sizes")?;
        rest = after;
        let games = records(file);
        manifest.push(format!("[{name},{},{size},\"{hash}\"]", games.len()));
        rows.extend(games);
    }
    ensure!(rest.is_empty() && manifest.len() == sizes.len(), "Wrong file list");
    if rows.len() > MAX_RECORDS {
        return Ok(vec![]);
    }
    let (mut styles, mut literals, mut lines, mut main) = (vec![], vec![], vec![], vec![]);
    let mut columns: Vec<Vec<&[u8]>> = vec![vec![]; 10];
    for row in rows {
        if let Some(game) = recognize(row) {
            styles.push(game.style + 4 * (game.tags.len() == 10) as u8);
            for (k, column) in columns.iter_mut().enumerate() {
                column.push(game.tags.get(k).copied().unwrap_or(b""));
            }
            lines.push(game.san.clone());
            main.push(game.san);
        } else if let Some((san, pattern)) = template(row) {
            styles.push(254);
            put(&mut literals, &pattern);
            lines.push(san);
        } else {
            styles.push(255);
            put(&mut literals, row);
        }
    }
    if lines.is_empty() {
        return Ok(vec![]);
    }
    let mut catalog = vec![];
    put(&mut catalog, format!("[{}]", manifest.join(",")).as_bytes());
    put(&mut catalog, &styles);
    put_columns(&mut catalog, columns, &main);
    catalog.extend(literals);
    let unique: Vec<&[u8]> = lines.iter().map(Vec::as_slice).collect::<BTreeSet<_>>().into_iter().collect();
    if catalog.len() > MAX_PAGE || unique.iter().map(|s| s.len()).sum::<usize>() > MAX_SAN {
        return Ok(vec![]);
    }
    let moves = if dense {
        move_stream(&unique, model_v5::train, model_v5::cdf)?
    } else {
        move_stream(&unique, model::train, model::cdf)?
    };
    let Some((meta, streams)) = moves else { return Ok(vec![]) };
    let order: Vec<u8> = lines
        .iter()
        .flat_map(|line| unique.binary_search(&line.as_slice()).unwrap().to_le_bytes().into_iter().take(3))
        .collect();
    let mut side = vec![];
    put(&mut side, &planes(&order, 3));
    side.extend(planes(&meta, 4));
    let mut out = vec![];
    put(&mut out, &compress(&catalog)?);
    put(&mut out, &compress(&side)?);
    out.extend(streams);
    Ok(out)
}

#[wasm_bindgen]
pub fn press(data: &[u8], sizes: &[u32], names: &str, hashes: &str, dense: bool) -> Result<Vec<u8>, JsError> {
    pack(data, sizes, names, hashes, dense).map_err(|err| JsError::new(&err.to_string()))
}

#[wasm_bindgen]
pub fn xz(data: &[u8]) -> Result<Vec<u8>, JsError> {
    compress(data).map_err(|err| JsError::new(&err.to_string()))
}

/// A whole portable archive, up to `limit` bytes. `unxz` stops at the 16 MiB of an indexed page.
#[wasm_bindgen]
pub fn unxz_portable(data: &[u8], limit: usize) -> Result<Vec<u8>, JsError> {
    let mut out = vec![];
    let mut reader = XzReader::new(data, false).take(limit as u64 + 1);
    reader.read_to_end(&mut out)?;
    if out.len() > limit || !reader.into_inner().into_inner().is_empty() {
        return Err(JsError::new("Oversized or trailing XZ data"));
    }
    Ok(out)
}
