class AdvancedFaceExpressionDetector {
    constructor() {
        this.video = document.getElementById("video");
        this.canvas = document.getElementById("canvas");
        this.ctx = this.canvas.getContext("2d");
        
        this.isModelLoaded = false;
        this.isCameraOn = false;
        this.isDetecting = false;
        this.stream = null;
        this.detectionInterval = null;
        this.faceDetected = false;
        this.currentTheme = 'dark';
        this.sessionStartTime = null;
        this.detectionCount = 0;
        this.lastMinuteDetections = 0;
        this.lastMinuteTimer = null;
        this.fps = 0;
        this.frameCount = 0;
        this.fpsInterval = null;
        this.tutorialStep = 0;
        
        this.emotionHistory = [];
        this.currentEmotion = null;
        
        this.emotionConfig = {
            happy: { color: "#10B981", emoji: "😊", sound: "happy" },
            sad: { color: "#6B7280", emoji: "😢", sound: "sad" },
            angry: { color: "#EF4444", emoji: "😠", sound: "angry" },
            surprised: { color: "#F59E0B", emoji: "😲", sound: "surprised" },
            neutral: { color: "#8B5CF6", emoji: "😐", sound: "neutral" },
            fearful: { color: "#EC4899", emoji: "😨", sound: "fearful" },
            disgusted: { color: "#84CC16", emoji: "🤢", sound: "disgusted" }
        };
        
        this.init();
    }
    
    async init() {
        try {
            await this.loadModels();
            this.setupEventListeners();
            this.showMainApp();
            this.checkFirstTimeVisit();
        } catch (error) {
            this.showError(error.message);
        }
    }
    
    async loadModels() {
        try {
            const MODEL_URL = "https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights";
            
            // Show loading progress
            const progressFill = document.querySelector('.progress-fill');
            const models = [
                faceapi.nets.tinyFaceDetector,
                faceapi.nets.faceLandmark68Net,
                faceapi.nets.faceRecognitionNet,
                faceapi.nets.faceExpressionNet
            ];
            
            for (let i = 0; i < models.length; i++) {
                await models[i].loadFromUri(MODEL_URL);
                progressFill.style.width = `${(i + 1) * 25}%`;
            }
            
            console.log("All models loaded successfully");
            this.isModelLoaded = true;
            this.updateAIStatus("ready", "Ready");
            this.enableCameraButton();
        } catch (error) {
            console.error("Error loading models:", error);
            throw new Error("Failed to load AI models. Please refresh the page.");
        }
    }
    
    setupEventListeners() {
        const cameraBtn = document.getElementById("camera-btn");
        cameraBtn.addEventListener("click", () => {
            if (this.isCameraOn) {
                this.stopCamera();
            } else {
                this.startCamera();
            }
        });
        
        const themeToggle = document.getElementById("theme-toggle");
        themeToggle.addEventListener("click", () => {
            this.toggleTheme();
        });
        
        const exportCsv = document.getElementById("export-csv");
        exportCsv.addEventListener("click", () => {
            this.exportData("csv");
        });
        
        const exportJson = document.getElementById("export-json");
        exportJson.addEventListener("click", () => {
            this.exportData("json");
        });
        
        this.video.addEventListener("loadedmetadata", () => {
            this.canvas.width = this.video.videoWidth;
            this.canvas.height = this.video.videoHeight;
            this.startDetection();
        });
        
        // Keyboard shortcuts
        document.addEventListener("keydown", (e) => {
            if (e.key === " " || e.key === "k") {
                e.preventDefault();
                if (this.isCameraOn) {
                    this.stopCamera();
                } else {
                    this.startCamera();
                }
            }
            
            if (e.key === "t" || e.key === "/") {
                e.preventDefault();
                this.toggleTheme();
            }
            
            if (e.key === "Escape") {
                this.closeTutorial();
            }
        });
        
        // Add tutorial event listeners
        document.getElementById("tutorial-close").addEventListener("click", () => {
            this.closeTutorial();
        });
        
        document.getElementById("tutorial-next").addEventListener("click", () => {
            this.nextTutorialStep();
        });
        
        document.getElementById("tutorial-prev").addEventListener("click", () => {
            this.prevTutorialStep();
        });
    }
    
    showMainApp() {
        document.getElementById("loading-screen").classList.add("hidden");
        document.getElementById("main-app").classList.remove("hidden");
    }
    
    showError(message) {
        document.getElementById("loading-screen").classList.add("hidden");
        document.getElementById("error-message").textContent = message;
        document.getElementById("error-screen").classList.remove("hidden");
    }
    
    updateAIStatus(status, text) {
        const statusDot = document.getElementById("ai-status");
        const statusText = document.getElementById("ai-status-text");
        
        statusDot.className = `status-dot ${status}`;
        statusText.textContent = text;
    }
    
    updateDetectionStatus(status, text) {
        const statusDot = document.getElementById("detection-status");
        const statusText = document.getElementById("detection-status-text");
        
        statusDot.className = `status-dot ${status}`;
        statusText.textContent = text;
    }
    
    enableCameraButton() {
        const cameraBtn = document.getElementById("camera-btn");
        cameraBtn.disabled = false;
        document.getElementById("placeholder-text").textContent = "Click to start camera";
    }
    
    async startCamera() {
        try {
            this.hideError();
            
            this.stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: "user",
                },
            });
            
            this.video.srcObject = this.stream;
            this.isCameraOn = true;
            this.sessionStartTime = Date.now();
            this.startSessionTimer();
            this.startDetectionCounter();
            this.startFpsCounter();
            
            this.updateCameraUI();
            this.updateDetectionStatus("active", "Active");
            
            this.showToast("Camera started successfully", "success");
        } catch (error) {
            console.error("Error accessing camera:", error);
            this.showCameraError("Camera access denied. Please allow camera permissions.");
            this.showToast("Camera access denied", "error");
        }
    }
    
    stopCamera() {
        if (this.stream) {
            this.stream.getTracks().forEach((track) => track.stop());
            this.stream = null;
        }
        
        if (this.detectionInterval) {
            clearInterval(this.detectionInterval);
            this.detectionInterval = null;
        }
        
        if (this.lastMinuteTimer) {
            clearInterval(this.lastMinuteTimer);
            this.lastMinuteTimer = null;
        }
        
        if (this.fpsInterval) {
            clearInterval(this.fpsInterval);
            this.fpsInterval = null;
        }
        
        this.isCameraOn = false;
        this.isDetecting = false;
        this.faceDetected = false;
        this.currentEmotion = null;
        
        this.updateCameraUI();
        this.updateDetectionStatus("inactive", "Inactive");
        this.updateCurrentEmotion(null);
        this.hideFaceStatus();
        this.hideError();
        
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.showToast("Camera stopped", "info");
    }
    
    updateCameraUI() {
        const cameraBtn = document.getElementById("camera-btn");
        const btnIcon = cameraBtn.querySelector(".btn-icon");
        const btnText = cameraBtn.querySelector(".btn-text");
        const video = document.getElementById("video");
        const placeholder = document.getElementById("camera-placeholder");
        
        if (this.isCameraOn) {
            cameraBtn.classList.add("stop");
            btnIcon.innerHTML = '<i class="fas fa-stop"></i>';
            btnText.textContent = "Stop Camera";
            video.classList.add("active");
            placeholder.style.display = "none";
        } else {
            cameraBtn.classList.remove("stop");
            btnIcon.innerHTML = '<i class="fas fa-camera"></i>';
            btnText.textContent = "Start Camera";
            video.classList.remove("active");
            placeholder.style.display = "flex";
        }
    }
    
    startDetection() {
        if (this.isDetecting) return;
        
        this.isDetecting = true;
        let lastTime = performance.now();
        
        const detectFrame = async () => {
            if (!this.isDetecting) return;
            
            const now = performance.now();
            const deltaTime = now - lastTime;
            lastTime = now;
            
            this.fps = Math.round(1000 / deltaTime);
            this.updateFpsCounter();
            
            await this.detectEmotion();
            requestAnimationFrame(detectFrame);
        };
        
        detectFrame();
    }
    
    async detectEmotion() {
        if (!this.video || !this.canvas || !this.isCameraOn || !this.isModelLoaded) return;
        
        if (this.video.readyState !== 4) return;
        
        try {
            const displaySize = {
                width: this.video.videoWidth,
                height: this.video.videoHeight,
            };
            faceapi.matchDimensions(this.canvas, displaySize);
            
            const detectionOptions = new faceapi.TinyFaceDetectorOptions({
                inputSize: 416,
                scoreThreshold: 0.3,
            });
            
            const detection = await faceapi
                .detectSingleFace(this.video, detectionOptions)
                .withFaceLandmarks()
                .withFaceExpressions();
            
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            
            if (detection) {
                this.faceDetected = true;
                this.detectionCount++;
                this.showFaceStatus();
                
                const resizedDetection = faceapi.resizeResults(detection, displaySize);
                
                // Draw face detection box
                this.ctx.strokeStyle = "#10B981";
                this.ctx.lineWidth = 3;
                this.ctx.strokeRect(
                    resizedDetection.detection.box.x,
                    resizedDetection.detection.box.y,
                    resizedDetection.detection.box.width,
                    resizedDetection.detection.box.height
                );
                
                // Draw landmarks
                const landmarks = resizedDetection.landmarks;
                this.ctx.fillStyle = "#10B981";
                landmarks.positions.forEach((point) => {
                    this.ctx.beginPath();
                    this.ctx.arc(point.x, point.y, 2, 0, 2 * Math.PI);
                    this.ctx.fill();
                });
                
                // Process emotions
                const expressions = detection.expressions;
                const sortedExpressions = Object.entries(expressions).sort(
                    ([, a], [, b]) => b - a
                );
                
                const [maxExpression, confidence] = sortedExpressions[0];
                
                if (confidence > 0.1) {
                    const emotionData = {
                        emotion: maxExpression,
                        confidence: confidence,
                        timestamp: Date.now(),
                    };
                    
                    this.currentEmotion = emotionData;
                    this.updateCurrentEmotion(emotionData);
                    this.addToHistory(emotionData);
                    this.updateEmotionBreakdown(expressions);
                    
                    // Play sound for the detected emotion (if enabled)
                    if (localStorage.getItem('soundEnabled') !== 'false') {
                        this.playEmotionSound(maxExpression);
                    }
                }
            } else {
                this.faceDetected = false;
                this.hideFaceStatus();
                
                setTimeout(() => {
                    if (!this.faceDetected) {
                        this.updateCurrentEmotion(null);
                    }
                }, 1000);
            }
        } catch (error) {
            console.error("Detection error:", error);
        }
    }
    
    updateCurrentEmotion(emotionData) {
        const emotionIcon = document.querySelector(".emotion-icon");
        const emotionName = document.querySelector(".emotion-name");
        const confidenceFill = document.querySelector(".confidence-fill");
        const confidenceText = document.querySelector(".confidence-text");
        
        if (emotionData) {
            const config = this.emotionConfig[emotionData.emotion];
            const confidence = (emotionData.confidence * 100).toFixed(1);
            
            emotionIcon.style.backgroundColor = config.color + "20";
            emotionIcon.style.borderColor = config.color;
            emotionIcon.style.boxShadow = `0 0 20px ${config.color}40`;
            emotionIcon.textContent = config.emoji;
            
            emotionName.textContent = emotionData.emotion;
            emotionName.style.color = config.color;
            
            confidenceFill.style.background = `linear-gradient(90deg, ${config.color}, ${this.adjustColor(config.color, 20)})`;
            confidenceFill.style.width = `${confidence}%`;
            
            confidenceText.textContent = `${confidence}% confidence`;
            confidenceText.style.color = config.color;
            
            // Update current accuracy stat
            document.getElementById("current-accuracy").textContent = `${confidence}%`;
        } else {
            emotionIcon.style.backgroundColor = "rgba(99, 102, 241, 0.2)";
            emotionIcon.style.borderColor = "var(--primary)";
            emotionIcon.style.boxShadow = "none";
            emotionIcon.textContent = "🤖";
            
            emotionName.textContent = this.faceDetected ? "Analyzing..." : "No face detected";
            emotionName.style.color = "var(--gray)";
            
            confidenceFill.style.width = "0%";
            confidenceText.textContent = "0% confidence";
            confidenceText.style.color = "var(--gray)";
            
            document.getElementById("current-accuracy").textContent = "0%";
        }
    }
    
    adjustColor(color, amount) {
        let usePound = false;
        
        if (color[0] === "#") {
            color = color.slice(1);
            usePound = true;
        }
        
        let num = parseInt(color, 16);
        let r = (num >> 16) + amount;
        
        if (r > 255) r = 255;
        else if (r < 0) r = 0;
        
        let b = ((num >> 8) & 0x00FF) + amount;
        
        if (b > 255) b = 255;
        else if (b < 0) b = 0;
        
        let g = (num & 0x0000FF) + amount;
        
        if (g > 255) g = 255;
        else if (g < 0) g = 0;
        
        return (usePound ? "#" : "") + (g | (b << 8) | (r << 16)).toString(16);
    }
    
    updateEmotionBreakdown(expressions) {
        const breakdownContainer = document.getElementById("emotion-breakdown");
        
        if (!expressions) {
            breakdownContainer.innerHTML = '<p class="no-data">No data available yet</p>';
            return;
        }
        
        let html = '';
        Object.entries(expressions)
            .sort(([, a], [, b]) => b - a)
            .forEach(([emotion, value]) => {
                const percentage = (value * 100).toFixed(1);
                const config = this.emotionConfig[emotion];
                
                html += `
                    <div class="emotion-bar">
                        <div class="emotion-label-small">${emotion}</div>
                        <div class="emotion-progress">
                            <div class="emotion-progress-fill" style="width: ${percentage}%; background: ${config.color};"></div>
                        </div>
                        <div class="emotion-percentage">${percentage}%</div>
                    </div>
                `;
            });
        
        breakdownContainer.innerHTML = html;
    }
    
    addToHistory(emotionData) {
        this.emotionHistory.push(emotionData);
        
        if (this.emotionHistory.length > 20) {
            this.emotionHistory = this.emotionHistory.slice(-20);
        }
        
        this.updateHistoryUI();
        this.updateStats();
    }
    
    updateHistoryUI() {
        const historyContainer = document.getElementById("emotion-history");
        
        if (this.emotionHistory.length === 0) {
            historyContainer.innerHTML = '<p class="no-data">No emotions detected yet</p>';
            return;
        }
        
        const recentEmotions = this.emotionHistory.slice(-6).reverse();
        
        historyContainer.innerHTML = recentEmotions
            .map((emotion) => {
                const config = this.emotionConfig[emotion.emotion];
                const confidence = (emotion.confidence * 100).toFixed(0);
                const time = new Date(emotion.timestamp).toLocaleTimeString();
                
                return `
                    <div class="emotion-item">
                        <div class="emotion-info">
                            <span class="emotion-emoji">${config.emoji}</span>
                            <div>
                                <div class="emotion-label">${emotion.emotion}</div>
                                <div class="emotion-time">${time}</div>
                            </div>
                        </div>
                        <span class="emotion-confidence">${confidence}%</span>
                    </div>
                `;
            })
            .join("");
    }
    
    updateStats() {
        document.getElementById("total-detections").textContent = this.emotionHistory.length;
        
        if (this.emotionHistory.length > 0) {
            const recentEmotions = this.emotionHistory.slice(-10);
            const emotionCounts = recentEmotions.reduce((acc, emotion) => {
                acc[emotion.emotion] = (acc[emotion.emotion] || 0) + 1;
                return acc;
            }, {});
            
            const mostFrequent = Object.entries(emotionCounts).sort(
                ([, a], [, b]) => b - a
            )[0];
            
            if (mostFrequent) {
                document.getElementById("frequent-emotion-name").textContent = mostFrequent[0];
                document.getElementById("most-frequent").classList.remove("hidden");
            }
        }
    }
    
    startSessionTimer() {
        const sessionTimeElement = document.getElementById("session-time");
        
        const updateTimer = () => {
            if (!this.isCameraOn) return;
            
            const elapsed = Date.now() - this.sessionStartTime;
            const minutes = Math.floor(elapsed / 60000);
            const seconds = Math.floor((elapsed % 60000) / 1000);
            
            sessionTimeElement.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
            
            setTimeout(updateTimer, 1000);
        };
        
        updateTimer();
    }
    
    startDetectionCounter() {
        const detectionCountElement = document.getElementById("detection-count");
        
        // Reset counter every minute
        this.lastMinuteTimer = setInterval(() => {
            this.lastMinuteDetections = this.detectionCount;
            this.detectionCount = 0;
            detectionCountElement.textContent = this.lastMinuteDetections;
        }, 60000);
    }
    
    startFpsCounter() {
        const fpsValueElement = document.getElementById("fps-value");
        const fpsDotElement = document.getElementById("fps-counter");
        
        this.fpsInterval = setInterval(() => {
            fpsValueElement.textContent = this.fps;
            
            if (this.fps > 20) {
                fpsDotElement.className = "status-dot ready";
            } else if (this.fps > 10) {
                fpsDotElement.className = "status-dot loading";
            } else {
                fpsDotElement.className = "status-dot inactive";
            }
        }, 1000);
    }
    
    updateFpsCounter() {
        this.frameCount++;
    }
    
    toggleTheme() {
        const body = document.body;
        const themeToggle = document.getElementById("theme-toggle");
        const icon = themeToggle.querySelector("i");
        
        if (this.currentTheme === 'dark') {
            body.setAttribute('data-theme', 'light');
            icon.classList.remove("fa-moon");
            icon.classList.add("fa-sun");
            this.currentTheme = 'light';
            localStorage.setItem('theme', 'light');
        } else {
            body.setAttribute('data-theme', 'dark');
            icon.classList.remove("fa-sun");
            icon.classList.add("fa-moon");
            this.currentTheme = 'dark';
            localStorage.setItem('theme', 'dark');
        }
    }
    
    exportData(format) {
        if (this.emotionHistory.length === 0) {
            this.showToast("No data to export yet!", "warning");
            return;
        }
        
        let data;
        let filename;
        let mimeType;
        
        if (format === "csv") {
            // Create CSV content
            const headers = "Timestamp,Emotion,Confidence\n";
            const rows = this.emotionHistory.map(entry => {
                const date = new Date(entry.timestamp).toLocaleString();
                return `${date},${entry.emotion},${(entry.confidence * 100).toFixed(2)}%`;
            }).join("\n");
            
            data = headers + rows;
            filename = "emotion-data.csv";
            mimeType = "text/csv";
        } else {
            // Create JSON content
            data = JSON.stringify(this.emotionHistory, null, 2);
            filename = "emotion-data.json";
            mimeType = "application/json";
        }
        
        // Create download link
        const blob = new Blob([data], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        this.showToast(`Data exported as ${format.toUpperCase()}`, "success");
    }
    
    checkFirstTimeVisit() {
        if (!localStorage.getItem('firstVisitCompleted')) {
            setTimeout(() => {
                this.showTutorial();
            }, 2000);
        } else {
            // Apply saved theme
            const savedTheme = localStorage.getItem('theme');
            if (savedTheme && savedTheme !== this.currentTheme) {
                this.toggleTheme();
            }
        }
    }
    
    showTutorial() {
        document.getElementById('tutorial-overlay').classList.add('active');
        this.tutorialStep = 0;
        this.updateTutorialStep();
    }
    
    closeTutorial() {
        document.getElementById('tutorial-overlay').classList.remove('active');
        localStorage.setItem('firstVisitCompleted', 'true');
    }
    
    nextTutorialStep() {
        if (this.tutorialStep < 3) {
            this.tutorialStep++;
            this.updateTutorialStep();
        } else {
            this.closeTutorial();
        }
    }
    
    prevTutorialStep() {
        if (this.tutorialStep > 0) {
            this.tutorialStep--;
            this.updateTutorialStep();
        }
    }
    
    updateTutorialStep() {
        const tutorialTitle = document.getElementById('tutorial-title');
        const tutorialContent = document.getElementById('tutorial-content');
        const prevBtn = document.getElementById('tutorial-prev');
        const nextBtn = document.getElementById('tutorial-next');
        const indicators = document.querySelectorAll('.tutorial-indicator');
        
        // Update indicators
        indicators.forEach((indicator, index) => {
            if (index === this.tutorialStep) {
                indicator.classList.add('active');
            } else {
                indicator.classList.remove('active');
            }
        });
        
        // Update button text for last step
        if (this.tutorialStep === 3) {
            nextBtn.textContent = 'Finish';
        } else {
            nextBtn.textContent = 'Next';
        }
        
        // Show/hide previous button
        if (this.tutorialStep === 0) {
            prevBtn.style.visibility = 'hidden';
        } else {
            prevBtn.style.visibility = 'visible';
        }
        
        // Update content based on step
        switch (this.tutorialStep) {
            case 0:
                tutorialTitle.textContent = "Welcome to Face Expression Detector";
                tutorialContent.innerHTML = `
                    <p>This application uses AI to detect your facial expressions in real-time.</p>
                    <p>You'll need to allow camera access to use this tool.</p>
                    <p><strong>Keyboard shortcuts:</strong></p>
                    <ul>
                        <li>Space/K - Toggle camera</li>
                        <li>T - Toggle theme</li>
                        <li>Esc - Close tutorials</li>
                    </ul>
                `;
                break;
            case 1:
                tutorialTitle.textContent = "Starting the Camera";
                tutorialContent.innerHTML = `
                    <p>Click the <strong>"Start Camera"</strong> button to begin detection.</p>
                    <p>Make sure you're in a well-lit environment and your face is clearly visible.</p>
                    <p>The application will analyze your facial expressions and display the results in real-time.</p>
                `;
                break;
            case 2:
                tutorialTitle.textContent = "Understanding the Results";
                tutorialContent.innerHTML = `
                    <p>The application detects seven basic emotions:</p>
                    <ul>
                        <li>😊 Happy</li>
                        <li>😢 Sad</li>
                        <li>😠 Angry</li>
                        <li>😲 Surprised</li>
                        <li>😐 Neutral</li>
                        <li>😨 Fearful</li>
                        <li>🤢 Disgusted</li>
                    </ul>
                    <p>You can see the confidence level for each emotion in the breakdown section.</p>
                `;
                break;
            case 3:
                tutorialTitle.textContent = "Exporting Your Data";
                tutorialContent.innerHTML = `
                    <p>You can export your emotion data for further analysis:</p>
                    <ul>
                        <li><strong>CSV</strong> - For spreadsheets and data analysis</li>
                        <li><strong>JSON</strong> - For developers and applications</li>
                    </ul>
                    <p>Your data is processed locally and never leaves your browser.</p>
                `;
                break;
        }
    }
    
    showFaceStatus() {
        document.getElementById("face-status").classList.remove("hidden");
    }
    
    hideFaceStatus() {
        document.getElementById("face-status").classList.add("hidden");
    }
    
    showCameraError(message) {
        document.getElementById("camera-error-text").textContent = message;
        document.getElementById("camera-error").classList.remove("hidden");
        document.getElementById("camera-placeholder").style.display = "none";
    }
    
    hideError() {
        document.getElementById("camera-error").classList.add("hidden");
        if (!this.isCameraOn) {
            document.getElementById("camera-placeholder").style.display = "flex";
        }
    }
    
    showToast(message, type = "info") {
        const toastContainer = document.getElementById('toast-container');
        if (!toastContainer) return;
        
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let icon = 'ℹ️';
        if (type === 'success') icon = '✅';
        if (type === 'error') icon = '❌';
        if (type === 'warning') icon = '⚠️';
        
        toast.innerHTML = `
            <span class="toast-icon">${icon}</span>
            <span class="toast-message">${message}</span>
        `;
        
        toastContainer.appendChild(toast);
        
        // Remove toast after 3 seconds
        setTimeout(() => {
            toast.remove();
        }, 3000);
    }
    
    playEmotionSound(emotion) {
        // This is a placeholder for sound functionality
        // In a real implementation, you would play a sound based on the emotion
        console.log(`Playing sound for emotion: ${emotion}`);
    }
}

// Initialize the application when the DOM is fully loaded
document.addEventListener("DOMContentLoaded", () => {
    new AdvancedFaceExpressionDetector();
});