import json

import numpy as np

from champi_pipeline.calibrate_fit import auc, block_folds, logistic, main


def test_auc_basic():
    y = np.array([1, 1, 0, 0])
    assert auc(np.array([0.9, 0.8, 0.1, 0.2]), y) == 1.0
    assert auc(np.array([0.5, 0.5, 0.5, 0.5]), y) == 0.5
    assert auc(np.array([0.1, 0.2, 0.9, 0.8]), y) == 0.0


def test_logistic_recovers_sign():
    rng = np.random.default_rng(0)
    x = rng.normal(size=(2000, 1))
    y = (rng.random(2000) < 1 / (1 + np.exp(-2 * x[:, 0]))).astype(float)
    beta = logistic(x, y)
    assert 1.6 < beta[1] < 2.4


def test_block_folds_keep_blocks_together():
    f = block_folds(np.array([45.01, 45.02, 47.3]), np.array([1.01, 1.02, 3.3]))
    assert f[0] == f[1]


def test_end_to_end(tmp_path, monkeypatch):
    rng = np.random.default_rng(1)
    rows = []
    for sid in ["a", "b"]:
        for _ in range(60):
            rows.append({"kind": "presence", "species": sid, "lat": 43 + 5 * rng.random(), "lon": 5 * rng.random(), "date": "2024-10-01", "licence": "CC BY",
                         "habitatKnown": True, "forest": True, "ind": {"rain15": 30, "rain30": 60, "daysSinceGoodRain": 5, "soilTemp": 12},
                         "factors": {"a": [0.8, float(rng.uniform(0.6, 1)), 0.5], "b": [0.8, float(rng.uniform(0.6, 1)), 0.5]}})
    for _ in range(300):
        rows.append({"kind": "background", "species": None, "lat": 43 + 5 * rng.random(), "lon": 5 * rng.random(), "date": "2024-06-01", "licence": "CC0",
                     "habitatKnown": True, "forest": bool(rng.random() < 0.5), "ind": {"rain15": 20, "rain30": 40, "daysSinceGoodRain": None, "soilTemp": 15},
                     "factors": {"a": [0.5, float(rng.uniform(0, 0.8)), 0.5], "b": [0.5, float(rng.uniform(0, 0.8)), 0.5]}})
    p = tmp_path / "scored.jsonl"
    p.write_text("\n".join(json.dumps(r) for r in rows))
    rep, cal = tmp_path / "MODEL_REPORT.md", tmp_path / "calibration.json"
    monkeypatch.setattr("sys.argv", ["x", str(p), "--report", str(rep), "--calibration", str(cal)])
    main()
    c = json.loads(cal.read_text())
    assert c["cvAuc"]["rule"] > 0.8
    assert "Résultats par espèce" in rep.read_text()
