let mediaRecorder;
let audioChunks = [];

async function startRecording() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);

        mediaRecorder.ondataavailable = function(event) {
            if (event.data.size > 0) audioChunks.push(event.data);
        };

        mediaRecorder.onstop = function() {
            const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType });
            const url = URL.createObjectURL(blob);
            document.getElementById("recordingResult").innerHTML = `
                <h3>Recording Completed!</h3>
                <audio controls src="${url}"></audio><br>
                <a href="${url}" download="meeting_recording.webm">Download Recording</a>
            `;
            stream.getTracks().forEach(track => track.stop());
            sendAudio(blob, "meeting_recording.webm");
        };

        mediaRecorder.start();
        alert("Recording Started! Speak now.");
    } catch (error) {
        console.error(error);
        alert("Recording Error: " + error.message);
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
        alert("Recording Stopped!");
    }
}
let lastRows = [];

function fillList(id, items) {
    const list = document.getElementById(id);
    list.innerHTML = "";
    items.forEach(text => {
        const li = document.createElement("li");
        li.textContent = text;
        list.appendChild(li);
    });
}

function analyzeMeeting() {
    const text = document.getElementById("transcript").value.trim();
    if (!text) {
        alert("Please enter the meeting conversation.");
        return;
    }

    const sentences = text.split(/\n+|(?<=[.!?])\s+/).filter(s => s.trim());
    const decisions = sentences.filter(s => /\b(decided|agreed|approved|finalized)\b/i.test(s));
    const actions = sentences.filter(s =>
        !decisions.includes(s) && /\b(will|need to|needs to|should|must)\b/i.test(s));

    document.getElementById("words").textContent = text.split(/\s+/).length;
    document.getElementById("sentences").textContent = sentences.length;
    document.getElementById("actions").textContent = actions.length;
    document.getElementById("decisions").textContent = decisions.length;
    document.getElementById("summary").textContent = sentences.slice(0, 3).join(" ");

    fillList("decisionList", decisions);
    fillList("actionList", actions);

    lastRows = [["Type", "Details"],
        ...decisions.map(d => ["Decision", d]),
        ...actions.map(a => ["Action", a])];
}

function downloadCSV() {
    if (!lastRows.length) {
        alert("First click Analyze Meeting.");
        return;
    }
    const csv = lastRows.map(row =>
        row.map(v => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    link.download = "meeting_analysis.csv";
    link.click();
}
async function sendAudio(blob, filename) {
    const form = new FormData();
    form.append("audio", blob, filename);
    try {
        const res = await fetch("/upload", { method: "POST", body: form });
        const data = await res.json();
        alert(data.message);
    } catch (error) {
        alert("Upload Error: " + error.message);
    }
}

function uploadAudio() {
    const file = document.getElementById("audioFile").files[0];
    if (!file) {
        alert("Please choose an audio file.");
        return;
    }
    sendAudio(file, file.name);
}
let deadlines = [];

function findDate(text) {
    const m = text.match(/\b(?:by|before|on)\s+(today|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2})\b/i);
    if (!m) return null;
    const word = m[1].toLowerCase();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const date = new Date(today);
    const days = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
    if (word === "tomorrow") {
        date.setDate(date.getDate() + 1);
    } else if (days.includes(word)) {
        date.setDate(date.getDate() + (days.indexOf(word) - date.getDay() + 7) % 7);
    } else if (word !== "today") {
        const full = new Date(word + " " + today.getFullYear());
        if (full < today) full.setFullYear(full.getFullYear() + 1);
        return full;
    }
    return date;
}

function notifyDeadlines(maxDays) {
    if (Notification.permission !== "granted") return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    deadlines.forEach(d => {
        const left = Math.round((d.date - today) / 86400000);
        if (left >= 0 && left <= maxDays) {
            new Notification(left === 0 ? "Deadline today!" : `Deadline in ${left} day(s)`, { body: d.task });
        }
    });
}

const basicAnalyze = analyzeMeeting;
analyzeMeeting = function () {
    basicAnalyze();
    if (!document.getElementById("transcript").value.trim()) return;
    deadlines = lastRows.filter(r => r[0] === "Action")
        .map(r => ({ task: r[1], date: findDate(r[1]) }))
        .filter(d => d.date);
    Notification.requestPermission().then(() => notifyDeadlines(365));
};

setInterval(() => notifyDeadlines(1), 60 * 60 * 1000);
async function sendAudio(blob, filename) {
    const form = new FormData();
    form.append("audio", blob, filename);
    document.getElementById("summary").textContent = "Converting audio... please wait.";
    try {
        const res = await fetch("/upload", { method: "POST", body: form });
        const data = await res.json();
        if (data.text) {
            document.getElementById("transcript").value = data.text;
            analyzeMeeting();
        } else {
            document.getElementById("summary").textContent = data.message || "No speech found.";
        }
    } catch (error) {
        document.getElementById("summary").textContent = "Upload Error: " + error.message;
    }
}