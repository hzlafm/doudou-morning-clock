#!/usr/bin/env python3
"""
Batch-record all 316 voice lines from 乖乖兔语音脚本.md using Aliyun Bailian TTS:
  - zhiying:    sambert-zhiying-v1 (WebSocket, free tier 30k chars/month)
  - longpaopao: qwen-audio-3.0-tts-flash / longpaopao_v3.6 (HTTP TTS, ~1 RMB / 10k chars)

Usage:
  DASHSCOPE_API_KEY=... .venv/bin/python scripts/record_bailian_voices.py --dry-run
  DASHSCOPE_API_KEY=... .venv/bin/python scripts/record_bailian_voices.py --only zhiying longpaopao
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
import uuid
from pathlib import Path

import aiohttp

ROOT = Path(__file__).resolve().parent.parent
SCRIPT_MD = ROOT / "乖乖兔语音脚本.md"
OUT_ROOT = ROOT / "public" / "audio"

WS_URL = "wss://dashscope.aliyuncs.com/api-ws/v1/inference/"
HTTP_TTS_URL = "https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer"

VOICE_CONFIGS = {
    "zhiying": {
        "label": "知颖（软萌童声）",
        "kind": "sambert_ws",
        "model": "sambert-zhiying-v1",
        "sample_rate": 16000,
    },
    "zhiqi": {
        "label": "知琪（温柔女声）",
        "kind": "sambert_ws",
        "model": "sambert-zhiqi-v1",
        "sample_rate": 48000,
    },
    "longpaopao": {
        "label": "龙泡泡（软糯可爱）",
        "kind": "qwen_http",
        "model": "qwen-audio-3.0-tts-flash",
        "voice": "longpaopao_v3.6",
        "sample_rate": 24000,
    },
    "longjielidou": {
        "label": "龙杰力豆（天真男童）",
        "kind": "qwen_http",
        "model": "qwen-audio-3.0-tts-flash",
        "voice": "longjielidou_v3.6",
        "sample_rate": 24000,
    },
}


def parse_script(md_path: Path) -> dict[str, str]:
    text = md_path.read_text(encoding="utf-8")
    lines = text.splitlines()
    entries: dict[str, str] = {}
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        m = re.match(r"^\d+\.\s+`([a-z0-9_]+)`[：:]\s*(.+)$", line)
        if m:
            k, v = m.group(1), m.group(2).strip()
            if k in entries:
                raise ValueError(f"Duplicate audio key in script: {k}")
            entries[k] = v
            i += 1
            continue
        m2 = re.match(r"^\d+\.\s+\*\*`(story_\d+)`《([^》]+)》\*\*", line)
        if m2:
            k = m2.group(1)
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            if j >= len(lines):
                raise ValueError(f"Missing story text for {k}")
            v = lines[j].strip()
            if k in entries:
                raise ValueError(f"Duplicate story key in script: {k}")
            entries[k] = v
            i = j + 1
            continue
        i += 1

    all_tokens = set(re.findall(r"`([a-z][a-z0-9_]+)`", text))
    missed = all_tokens - set(entries.keys())
    if missed:
        raise ValueError(f"Unparsed keys in script: {sorted(missed)}")
    return entries


async def synth_sambert_ws(
    session: aiohttp.ClientSession,
    api_key: str,
    model: str,
    sample_rate: int,
    text: str,
) -> bytes:
    task_id = uuid.uuid4().hex
    headers = {"Authorization": f"Bearer {api_key}"}
    start_msg = {
        "header": {
            "action": "run-task",
            "task_id": task_id,
            "streaming": "out",
        },
        "payload": {
            "model": model,
            "task_group": "audio",
            "task": "tts",
            "function": "SpeechSynthesizer",
            "input": {"text": text},
            "parameters": {
                "text_type": "PlainText",
                "format": "mp3",
                "sample_rate": sample_rate,
            },
        },
    }
    chunks = bytearray()
    async with session.ws_connect(WS_URL, headers=headers, heartbeat=30) as ws:
        await ws.send_str(json.dumps(start_msg, ensure_ascii=False))
        async for msg in ws:
            if msg.type == aiohttp.WSMsgType.BINARY:
                chunks.extend(msg.data)
            elif msg.type == aiohttp.WSMsgType.TEXT:
                data = json.loads(msg.data)
                ev = data.get("header", {}).get("event")
                if ev == "task-finished":
                    break
                if ev == "task-failed":
                    code = data.get("header", {}).get("error_code")
                    emsg = data.get("header", {}).get("error_message")
                    raise RuntimeError(f"WS task-failed: {code} - {emsg}")
            elif msg.type in (aiohttp.WSMsgType.ERROR, aiohttp.WSMsgType.CLOSED):
                break
    return bytes(chunks)


async def synth_qwen_http(
    session: aiohttp.ClientSession,
    api_key: str,
    model: str,
    voice: str,
    sample_rate: int,
    text: str,
) -> bytes:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    body = {
        "model": model,
        "input": {
            "text": text,
            "voice": voice,
            "format": "mp3",
            "sample_rate": sample_rate,
        },
    }
    async with session.post(HTTP_TTS_URL, headers=headers, json=body) as resp:
        data = await resp.json(content_type=None)
        if resp.status != 200 or data.get("code"):
            raise RuntimeError(f"HTTP {resp.status}: {data.get('code')} - {data.get('message')}")
        audio_info = (data.get("output") or {}).get("audio") or {}
        audio_url = audio_info.get("url")
        if not audio_url:
            raise RuntimeError(f"Missing output.audio.url in response: {list(data.keys())}")
    async with session.get(audio_url) as aresp:
        if aresp.status != 200:
            raise RuntimeError(f"Audio download HTTP {aresp.status}")
        return await aresp.read()


async def synth_one_with_retry(
    sem: asyncio.Semaphore,
    session: aiohttp.ClientSession,
    api_key: str,
    pack_id: str,
    cfg: dict,
    key: str,
    text: str,
    out_path: Path,
    max_attempts: int = 5,
):
    tmp_path = out_path.with_suffix(".mp3.tmp")
    last_exc = None
    for attempt in range(1, max_attempts + 1):
        try:
            async with sem:
                if cfg["kind"] == "sambert_ws":
                    audio = await asyncio.wait_for(
                        synth_sambert_ws(session, api_key, cfg["model"], cfg["sample_rate"], text),
                        timeout=35,
                    )
                else:
                    audio = await asyncio.wait_for(
                        synth_qwen_http(session, api_key, cfg["model"], cfg["voice"], cfg["sample_rate"], text),
                        timeout=35,
                    )
            if audio and len(audio) > 1500:
                tmp_path.write_bytes(audio)
                tmp_path.replace(out_path)
                return
            raise RuntimeError(f"Truncated audio ({len(audio) if audio else 0} bytes)")
        except Exception as exc:
            last_exc = exc
            tmp_path.unlink(missing_ok=True)
            backoff = min(10.0, 1.2 * attempt)
            print(f"  [retry {attempt}/{max_attempts}] {pack_id}/{key}: {type(exc).__name__}: {exc}", flush=True)
            await asyncio.sleep(backoff)
    raise RuntimeError(f"Failed {pack_id}/{key} after {max_attempts} attempts: {last_exc}")


async def record_packs(
    api_key: str,
    entries: dict[str, str],
    packs: list[str],
    force: bool,
    limit: int | None,
    concurrency: int,
):
    items = list(entries.items())
    if limit is not None:
        items = items[:limit]

    timeout = aiohttp.ClientTimeout(total=60)
    sem = asyncio.Semaphore(concurrency)
    async with aiohttp.ClientSession(timeout=timeout, trust_env=True) as session:
        for pack_id in packs:
            cfg = VOICE_CONFIGS[pack_id]
            pack_dir = OUT_ROOT / pack_id
            pack_dir.mkdir(parents=True, exist_ok=True)
            pending = []
            for key, text in items:
                out_path = pack_dir / f"{key}.mp3"
                if not force and out_path.exists() and out_path.stat().st_size > 1500:
                    continue
                pending.append((key, text, out_path))
            print(
                f"[{pack_id}] {cfg['label']}: {len(pending)}/{len(items)} to record...",
                flush=True,
            )
            done = 0
            # Process in modest batches for clean progress output
            batch_size = 12
            for start in range(0, len(pending), batch_size):
                batch = pending[start : start + batch_size]
                await asyncio.gather(
                    *(
                        synth_one_with_retry(sem, session, api_key, pack_id, cfg, k, t, p)
                        for k, t, p in batch
                    )
                )
                done += len(batch)
                print(f"  [{pack_id}] progress: {done}/{len(pending)}", flush=True)
            total_size = sum(p.stat().st_size for p in pack_dir.glob("*.mp3"))
            total_count = len(list(pack_dir.glob("*.mp3")))
            print(
                f"[{pack_id}] DONE: {total_count} mp3 files, {total_size / (1024 * 1024):.2f} MB",
                flush=True,
            )


def main():
    parser = argparse.ArgumentParser(description="Record Guaiguai Bunny voices via Aliyun Bailian.")
    parser.add_argument("--only", nargs="+", choices=list(VOICE_CONFIGS.keys()), default=list(VOICE_CONFIGS.keys()))
    parser.add_argument("--keys", nargs="+", default=None, help="Only record specific audio keys.")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--concurrency", type=int, default=3)
    parser.add_argument("--key-stdin", action="store_true", help="Read API key from stdin instead of env.")
    parser.add_argument("--key-file", type=str, default=None, help="Read API key from a local file (CSV or text).")
    args = parser.parse_args()

    entries = parse_script(SCRIPT_MD)
    if args.keys:
        missing_keys = [k for k in args.keys if k not in entries]
        if missing_keys:
            print(f"ERROR: unknown keys: {missing_keys}", file=sys.stderr)
            sys.exit(2)
        entries = {k: entries[k] for k in args.keys}
    total_chars = sum(len(v) for v in entries.values())
    print(f"Parsed {len(entries)} lines ({total_chars} chars) from {SCRIPT_MD.name}")
    if args.dry_run:
        for k in list(entries.keys())[:5]:
            print(f"  {k}: {entries[k]}")
        print("  ...")
        for k in list(entries.keys())[-3:]:
            print(f"  {k}: {entries[k]}")
        return

    if args.key_file:
        raw = Path(args.key_file).read_text(encoding="utf-8", errors="ignore")
        m_key = re.search(r"sk-[A-Za-z0-9._-]+", raw)
        api_key = m_key.group(0).strip() if m_key else ""
    elif args.key_stdin:
        api_key = sys.stdin.read().strip()
    else:
        api_key = os.environ.get("DASHSCOPE_API_KEY", "").strip()
    if not api_key.startswith("sk-"):
        print("ERROR: missing valid DashScope API key", file=sys.stderr)
        sys.exit(2)

    asyncio.run(record_packs(api_key, entries, args.only, args.force, args.limit, args.concurrency))


if __name__ == "__main__":
    main()
