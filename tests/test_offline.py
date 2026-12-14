"""Versi offline (offline/engine.js) harus memberi hasil yang sama dengan pipeline Python."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from evaltumor import pipeline

ROOT = Path(__file__).resolve().parent.parent
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None or not (ROOT / "offline" / "model.json").exists(),
                                reason="butuh Node.js dan offline/model.json")

SCRIPT = r"""
const fs = require('fs'), E = require(process.argv[1]);
const [modelPath, dir, mode] = process.argv.slice(2);
const rd = (p) => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const has = (f) => fs.existsSync(dir + '/' + f);
E.analyze(E.makeModel(JSON.parse(fs.readFileSync(modelPath))), {
  t1c: rd(dir + '/t1c.nii.gz'), flair: has('flair.nii.gz') ? rd(dir + '/flair.nii.gz') : null,
  mask: mode === 'mask' ? rd(dir + '/label.nii.gz') : null, mode,
}).then(({ result }) => process.stdout.write(JSON.stringify({ fitur: result.fitur, akhir: result.probabilitas.akhir })));
"""


@pytest.mark.parametrize("sample", ["contoh-glioblastoma", "contoh-hipofisis"])
@pytest.mark.parametrize("mode", ["baseline", "mask"])
def test_engine_sama_dengan_python(tmp_path, sample, mode):
    d = ROOT / "sample_data" / sample
    flair = d / "flair.nii.gz"
    r = pipeline.analyze(pipeline.Store(tmp_path), ROOT / "models", name=sample, t1c_path=d / "t1c.nii.gz",
                         flair_path=flair if flair.exists() else None,
                         mask_path=d / "label.nii.gz" if mode == "mask" else None, mode=mode)
    out = subprocess.run([NODE, "-e", SCRIPT, str(ROOT / "offline" / "engine.js"), str(ROOT / "offline" / "model.json"),
                          str(d), mode], capture_output=True, text=True, check=True, timeout=120)
    js = json.loads(out.stdout)
    for k, v in r["fitur"].items():
        if v is None:
            assert js["fitur"][k] is None, k
        else:
            assert js["fitur"][k] == pytest.approx(v, rel=1e-3, abs=1e-3), k
    for k, v in r["probabilitas"]["akhir"].items():
        assert js["akhir"][k] == pytest.approx(v, abs=1e-6), k
