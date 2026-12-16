// SPDX-License-Identifier: GPL-3.0-only
// JDM 1.0 compact and dense streams. Adapted from jhd3197/JDM src/main.rs
// for a single-threaded decoder with fixed budgets in a browser worker.
#[allow(dead_code)]
#[path = "../../src/model_v5.rs"]
mod model_v5;

fn u32le(input: &mut &[u8]) -> Result<usize> {
    Ok(u32::from_le_bytes(take(input, 4)?.try_into()?) as usize)
}

fn lines<const N: usize>(
    mut meta: &[u8],
    mut streams: &[u8],
    cdf: fn(&Chess, &shakmaty::MoveList, &[Move], &[i8; N], &mut Vec<u64>),
) -> Result<Vec<u8>> {
    let count = u32le(&mut meta)?;
    ensure!(count > 0 && count <= 100_000 && meta.len() >= N, "Invalid JDM row count");
    let descriptors = meta.len() - N;
    let mut rows = take(&mut meta, descriptors)?;
    let weights = std::array::from_fn(|i| meta[i] as i8);
    let mut output = Vec::new();
    let mut plies = 0;
    let mut dist = Vec::new();
    for start in (0..count).step_by(1024) {
        let length = u32le(&mut streams)?;
        ensure!(length > 0, "Missing arithmetic stream");
        let mut decoder = coder::Decoder::new(take(&mut streams, length)?);
        let mut line = Vec::new();
        for _ in start..(start + 1024).min(count) {
            let prefix = u16::from_le_bytes(take(&mut rows, 2)?.try_into()?) as usize;
            let suffix = u16::from_le_bytes(take(&mut rows, 2)?.try_into()?) as usize;
            if prefix == 65535 {
                line.clear();
                output.extend((suffix as u32).to_le_bytes());
                output.extend(take(&mut rows, suffix)?);
            } else {
                let more = suffix & 16383;
                plies += prefix + more;
                ensure!(prefix <= line.len() && prefix + more <= 4096 && suffix >> 14 < 3
                    && plies <= 2_000_000, "Invalid JDM line or move budget exceeded");
                line.truncate(prefix);
                let mut pos = Chess::default();
                for mv in &line {
                    pos.play_unchecked(mv);
                }
                for _ in 0..more {
                    let mut legal = pos.legal_moves();
                    legal.sort_unstable_by_key(|mv| {
                        (mv.from().unwrap() as u32) * 512 + (mv.to() as u32) * 8
                            + mv.promotion().map_or(0, |r| r as u32)
                    });
                    ensure!(!legal.is_empty(), "JDM game already ended");
                    cdf(&pos, &legal, &line, &weights, &mut dist);
                    let mv = legal.get(decoder.get(&dist)?).context("Bad JDM move")?;
                    pos.play_unchecked(mv);
                    line.push(mv.clone());
                }
                let mut san = String::new();
                let mut board = Chess::default();
                for mv in &line {
                    if !san.is_empty() {
                        san.push(' ');
                    }
                    SanPlus::from_move_and_play_unchecked(&mut board, mv).append_to_string(&mut san);
                }
                if suffix >> 14 != 0 {
                    ensure!(san.pop() == Some('#'), "Invalid JDM mate flag");
                    if suffix >> 14 == 1 {
                        san.push('+');
                    }
                }
                output.extend((san.len() as u32).to_le_bytes());
                output.extend(san.as_bytes());
            }
            ensure!(output.len() <= 30_400_000, "JDM SAN budget exceeded");
        }
    }
    ensure!(rows.is_empty() && streams.is_empty(), "Trailing JDM move payload");
    Ok(output)
}

#[wasm_bindgen]
pub fn compact_san(meta: &[u8], streams: &[u8], dense: bool) -> Result<Vec<u8>, JsError> {
    if dense {
        lines(meta, streams, model_v5::cdf)
    } else {
        lines(meta, streams, model::cdf)
    }
    .map_err(|err| JsError::new(&err.to_string()))
}
