import os
from datetime import datetime
import requests
from flask import Flask, render_template, request, jsonify

app = Flask(__name__)
ALLOWED = {".webm", ".mp3", ".wav", ".m4a", ".ogg", ".mp4", ".mpeg"}
OPENAI_TRANSCRIBE_URL = "https://api.openai.com/v1/audio/transcriptions"


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/upload", methods=["POST"])
def upload():
    file = request.files.get("audio")
    if not file or not file.filename:
        return jsonify(message="No file selected"), 400

    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ALLOWED:
        return jsonify(message="Only audio files allowed"), 400

    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        return jsonify(
            message="OPENAI_API_KEY is not configured. Add it in Vercel Project Settings → Environment Variables."
        ), 503

    name = datetime.now().strftime("audio_%Y%m%d_%H%M%S_%f") + ext
    content_type = file.mimetype or "application/octet-stream"

    try:
        resp = requests.post(
            OPENAI_TRANSCRIBE_URL,
            headers={"Authorization": f"Bearer {api_key}"},
            data={"model": "whisper-1"},
            files={"file": (name, file.read(), content_type)},
            timeout=55,
        )
        if not resp.ok:
            try:
                err_msg = resp.json().get("error", {}).get("message", resp.text)
            except ValueError:
                err_msg = resp.text
            return jsonify(message="Conversion failed: " + err_msg), 500
        text = resp.json().get("text", "").strip()
    except Exception as error:
        return jsonify(message="Conversion failed: " + str(error)), 500

    return jsonify(message="Converted: " + name, text=text)


if __name__ == "__main__":
    app.run(debug=True)
