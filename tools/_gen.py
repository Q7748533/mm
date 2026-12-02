import base64
import json
import os
import sys
import urllib.request
from pathlib import Path

API_URL = "https://api.apikey.fan/v1/images/generations"
API_KEY = os.environ.get("IMAGE_API_KEY", "")

if not API_KEY:
    raise SystemExit("请先设置环境变量 IMAGE_API_KEY")


def iter_sse(response):
    buffer = ""
    while chunk := response.read(4096):
        buffer += chunk.decode("utf-8", errors="replace")
        frames = buffer.split("\n\n")
        buffer = frames.pop()
        for frame in frames:
            payload = [line[5:].strip() for line in frame.splitlines() if line.startswith("data:")]
            data = "\n".join(payload).strip()
            if data and data != "[DONE]":
                yield data


def generate(prompt, out_path, size="1024x1024"):
    body = {
        "model": "gpt-image-2",
        "prompt": prompt,
        "n": 1,
        "size": size,
        "stream": True,
        "response_format": "b64_json",
    }
    request = urllib.request.Request(
        API_URL,
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": "Bearer " + API_KEY,
            "Content-Type": "application/json",
            "Accept": "text/event-stream",
        },
    )
    with urllib.request.urlopen(request, timeout=900) as response:
        for data in iter_sse(response):
            event = json.loads(data)
            if event.get("type") == "image_generation.partial_image":
                print(".", end="", flush=True)
            if event.get("type") == "image_generation.completed":
                image = event.get("b64_json") or (event.get("data") or [{}])[0].get("b64_json")
                Path(out_path).write_bytes(base64.b64decode(image))
                print(f"\nsaved: {out_path}")
                return True
    return False


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "_gen/test.png"
    prompt = sys.argv[2] if len(sys.argv) > 2 else "生成一只太空猫"
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    ok = generate(prompt, out)
    print("OK" if ok else "FAILED")
