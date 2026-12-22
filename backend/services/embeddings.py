from __future__ import annotations

import hashlib
import threading
from pathlib import Path
from typing import Any, Callable

import httpx
import numpy as np

from ..config import MODEL_DIR
from ..db import db, json_loads, now_iso

MODEL_ID = "Xenova/multilingual-e5-small"
MODEL_FILES = {
    "tokenizer.json": f"https://huggingface.co/{MODEL_ID}/resolve/main/tokenizer.json",
    "model_quantized.onnx": f"https://huggingface.co/{MODEL_ID}/resolve/main/onnx/model_quantized.onnx",
}

_lock = threading.RLock()
_session: Any = None
_tokenizer: Any = None
_numpy: Any = None


def model_ready() -> bool:
    return all((MODEL_DIR / name).is_file() for name in MODEL_FILES)


def download_model(
    progress: Callable[[str, float], None] | None = None,
    *,
    force: bool = False,
) -> bool:
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    changed = False
    with httpx.Client(timeout=httpx.Timeout(300.0, connect=30.0), follow_redirects=True) as client:
        for name, url in MODEL_FILES.items():
            dst = MODEL_DIR / name
            if dst.is_file() and dst.stat().st_size > 1000 and not force:
                continue
            tmp = dst.with_suffix(dst.suffix + ".part")
            if progress:
                progress(f"下载本机语义模型 {name}", 0.0)
            with client.stream("GET", url) as response:
                response.raise_for_status()
                total = int(response.headers.get("content-length") or 0)
                done = 0
                with tmp.open("wb") as handle:
                    for chunk in response.iter_bytes(1024 * 1024):
                        handle.write(chunk)
                        done += len(chunk)
                        if progress and total:
                            progress(f"下载本机语义模型 {name}", done / total)
            tmp.replace(dst)
            changed = True
    return changed


def _load() -> None:
    global _session, _tokenizer, _numpy
    if _session is not None:
        return
    if not model_ready():
        raise RuntimeError("本机语义模型尚未下载")
    with _lock:
        if _session is not None:
            return
        import onnxruntime as ort
        from tokenizers import Tokenizer

        tokenizer = Tokenizer.from_file(str(MODEL_DIR / "tokenizer.json"))
        tokenizer.enable_truncation(max_length=256)
        tokenizer.enable_padding(
            pad_id=tokenizer.token_to_id("<pad>"),
            pad_token="<pad>",
        )
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 4
        opts.inter_op_num_threads = 1
        session = ort.InferenceSession(
            str(MODEL_DIR / "model_quantized.onnx"),
            opts,
            providers=["CPUExecutionProvider"],
        )
        _tokenizer = tokenizer
        _session = session
        _numpy = np


def encode_texts(texts: list[str]) -> np.ndarray:
    _load()
    batch = _tokenizer.encode_batch(texts)
    ids = np.asarray([item.ids for item in batch], dtype=np.int64)
    masks = np.asarray([item.attention_mask for item in batch], dtype=np.int64)
    token_types = np.asarray([item.type_ids for item in batch], dtype=np.int64)
    inputs: dict[str, np.ndarray] = {}
    needed = {item.name for item in _session.get_inputs()}
    if "input_ids" in needed:
        inputs["input_ids"] = ids
    if "attention_mask" in needed:
        inputs["attention_mask"] = masks
    if "token_type_ids" in needed:
        inputs["token_type_ids"] = token_types
    hidden = _session.run(None, inputs)[0]
    masked = masks[:, :, None].astype(np.float32)
    summed = (hidden * masked).sum(axis=1)
    counts = np.clip(masked.sum(axis=1), 1.0, None)
    avg = summed / counts
    norms = np.clip(np.linalg.norm(avg, axis=1, keepdims=True), 1e-9, None)
    return (avg / norms).astype(np.float32)


def embed_query(text: str) -> np.ndarray | None:
    if not model_ready():
        return None
    try:
        return encode_texts(["query: " + text.strip()])[0]
    except Exception:
        return None


def _document_text(row: dict[str, Any]) -> str:
    tags = " ".join(json_loads(row.get("tags_json"), []))
    parts = [
        row.get("title") or "",
        row.get("category_label") or "",
        row.get("vibe") or "",
        row.get("looks_like") or "",
        row.get("use_for") or "",
        row.get("avoid_for") or "",
        row.get("intention") or "",
        row.get("summary") or "",
        row.get("energy") or "",
        tags,
        row.get("prompt") or "",
        row.get("instructions") or "",
    ]
    return "passage: " + " \n".join(part for part in parts if part).strip()


def _doc_hash(text: str) -> str:
    return hashlib.sha256((MODEL_ID + "\n" + text).encode("utf-8")).hexdigest()


def rebuild_embeddings(
    *,
    force: bool = False,
    progress: Callable[[str, float], None] | None = None,
    batch_size: int = 16,
) -> dict[str, Any]:
    if not model_ready():
        download_model(progress)
    _load()
    with db() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM motions ORDER BY id").fetchall()]
        existing = {
            r["motion_id"]: r["doc_hash"]
            for r in conn.execute("SELECT motion_id, doc_hash FROM motion_embeddings").fetchall()
        }
    pending: list[tuple[dict[str, Any], str, str]] = []
    for row in rows:
        text = _document_text(row)
        digest = _doc_hash(text)
        if force or existing.get(row["id"]) != digest:
            pending.append((row, text, digest))
    if not pending:
        if progress:
            progress("语义向量已是最新", 1.0)
        return {"embedded": 0, "total": len(rows)}
    done = 0
    for offset in range(0, len(pending), batch_size):
        batch = pending[offset : offset + batch_size]
        vectors = encode_texts([item[1] for item in batch])
        stamp = now_iso()
        with db() as conn:
            for (row, _text, digest), vector in zip(batch, vectors):
                conn.execute(
                    """
                    INSERT INTO motion_embeddings(motion_id, model, dim, vector, doc_hash, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(motion_id) DO UPDATE SET
                        model=excluded.model, dim=excluded.dim, vector=excluded.vector,
                        doc_hash=excluded.doc_hash, updated_at=excluded.updated_at
                    """,
                    (row["id"], MODEL_ID, int(vector.shape[0]), vector.tobytes(), digest, stamp),
                )
        done += len(batch)
        if progress:
            progress(f"建立本机语义向量 {done}/{len(pending)}", done / len(pending))
    with db() as conn:
        conn.execute(
            "DELETE FROM motion_embeddings WHERE motion_id NOT IN (SELECT id FROM motions)"
        )
    return {"embedded": len(pending), "total": len(rows)}


def load_vectors(ids: list[str]) -> tuple[list[str], np.ndarray]:
    if not ids:
        return [], np.zeros((0, 0), dtype=np.float32)
    placeholders = ",".join("?" for _ in ids)
    with db() as conn:
        rows = conn.execute(
            f"SELECT motion_id, dim, vector FROM motion_embeddings WHERE motion_id IN ({placeholders})",
            ids,
        ).fetchall()
    found: list[str] = []
    vectors: list[np.ndarray] = []
    for row in rows:
        found.append(row["motion_id"])
        vectors.append(np.frombuffer(row["vector"], dtype=np.float32, count=row["dim"]))
    if not vectors:
        return [], np.zeros((0, 0), dtype=np.float32)
    return found, np.stack(vectors)


def embeddings_status() -> dict[str, Any]:
    with db() as conn:
        total_motions = conn.execute("SELECT COUNT(*) AS n FROM motions").fetchone()["n"]
        total_vectors = conn.execute("SELECT COUNT(*) AS n FROM motion_embeddings").fetchone()["n"]
    return {
        "model": MODEL_ID,
        "model_ready": model_ready(),
        "vectors": total_vectors,
        "motions": total_motions,
        "ready": model_ready() and total_motions > 0 and total_vectors >= total_motions,
    }
