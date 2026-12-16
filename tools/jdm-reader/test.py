"""Cross-check the browser reader with native, generated JDM v1.0 archives."""
import base64
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

root = Path(sys.argv[1]).resolve()
sys.dont_write_bytecode = True
sys.path.insert(0, str(root))
import jdm

fixture = json.loads((root / "web/fixture.json").read_bytes())
with TemporaryDirectory(dir=".build") as temp:
    out = Path(temp)
    src = out / "pgns"
    src.mkdir()
    for name, records in fixture["expected"].items():
        (src / name).write_bytes(b"".join(map(base64.b64decode, records)))
    # Exercise ECO order, u16 dictionary references, and duplicate games.
    rows = []
    for i in range(1600):
        tags = [b"Club", b"Local", b"2026.01.01", str(i).encode(), b"One", b"Two", b"1-0", b"", b""]
        if i % 2:
            tags.append(f"C{i % 99:02}".encode())
        rows.append(jdm.pgn_record(tags, (b"e4 e5 Nf3 Nc6", b"d4 d5", b"f3 e5 g4 Qh4#")[i % 3], i % 4))
    (src / "Club.pgn").write_bytes(b"".join(rows))
    for version in ("2", "5"):
        dest = out / (version + ".jdm")
        subprocess.run([sys.executable, "-B", str(root / "jdm.py"), "pack", str(src), str(dest),
                        *(["--dense"] if version == "5" else [])], check=True)
        assert dest.read_bytes()[:4] == ("JDP" + version).encode()
    files = jdm.load_files(src)
    entries = [f"literal{i}".encode() for i in range(1050)]
    files["Literal.pgn"] = b"".join(jdm.pgn_record([b"X", b"?", b"?", b"1", b"A", b"B", b"*", b"", b""], s, 2)
                                       for s in entries)
    catalog, lines, _ = jdm.analyze(files)
    moves = jdm.pack_moves(lines)
    def archive(catalog, moves):
        return jdm.envelope(b"JDP2", jdm.section(jdm.xz(catalog)) + moves)
    (out / "blocks.jdm").write_bytes(archive(catalog, moves))
    (out / "literal.pgn").write_bytes(files["Literal.pgn"])
    (out / "broken.jdm").write_bytes(archive(catalog, moves[:-1]))
    h, rest = jdm.split_section(catalog)
    manifest = json.loads(h)
    manifest[0][3] = "0" * 64
    (out / "digest.jdm").write_bytes(archive(jdm.section(json.dumps(manifest).encode()) + rest, moves))
    manifest[0][2] = 30_000_001
    (out / "oversize.jdm").write_bytes(archive(jdm.section(json.dumps(manifest).encode()) + rest, moves))
    subprocess.run(["node", "test.mjs", str(out)], check=True)
