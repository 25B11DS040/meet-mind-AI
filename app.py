import os
from datetime import datetime
from flask import Flask, render_template, request, jsonify
from faster_whisper import WhisperModel

app = Flask(__name__)
UPLOAD_FOLDER = os.path.join(app.root_path, "uploads")
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
ALLOWED = {".webm", ".mp3", ".wav", ".m4a", ".ogg", ".mp4",".mpeg"}
model = WhisperModel("base", device="cpu", compute_type="int8")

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

    name = datetime.now().strftime("audio_%Y%m%d_%H%M%S_%f") + ext
    path = os.path.join(UPLOAD_FOLDER, name)
    file.save(path)


    try:
        segments, info = model.transcribe(path)
        text = " ".join(s.text.strip() for s in segments)
    except Exception as error:
        return jsonify(message="Conversion failed: " + str(error)), 500

    return jsonify(message="Converted: " + name, text=text)

if __name__ == "__main__":
    app.run(debug=True)