document.addEventListener('DOMContentLoaded', () => {
    // --- Elements ---
    const views = document.querySelectorAll('.view');
    const navMenu = document.getElementById('navMenu');
    const burgerBtn = document.getElementById('burgerBtn');
    const closeMenuBtn = document.getElementById('closeMenuBtn');
    const mainNav = document.getElementById('mainNav');
    const authActionBtn = document.getElementById('authActionBtn');

    // Dashboard Elements
    const earliestContainer = document.getElementById('earliestDueContainer');
    const earliestCard = document.getElementById('earliestDueCard');

    // --- State ---
    let savedUser = localStorage.getItem('scholora_user_name'); // Current session user
    let userType = localStorage.getItem('scholora_user_type');

    // Scoped Data Keys
    let currentTasksKey = '';
    let currentStatsKey = '';

    let tasks = [];

    // Alert Logic
    const ALERT_LEVELS = [60, 45, 30, 20, 10, 5, 3, 2, 1];

    // --- Init ---
    if (Notification.permission !== 'granted' && Notification.permission !== 'denied') {
        Notification.requestPermission();
    }

    // --- Navigation Logic ---
    function showScreen(screenId) {
        views.forEach(view => {
            if (view.id === screenId) {
                view.classList.remove('hidden');
                setTimeout(() => view.classList.add('active'), 10);
            } else {
                view.classList.remove('active');
                view.classList.add('hidden');
            }
        });

        if (screenId === 'auth-screen') {
            mainNav.classList.add('hidden');
        } else {
            mainNav.classList.remove('hidden');
        }

        if (screenId === 'list-view') renderTasks();
        if (screenId === 'home-screen') updateStats();
        if (screenId === 'pomodoro-view') resetPomodoroUI();

        closeMenu();
    }

    window.addEventListener('scroll', () => {
        if (!navMenu.classList.contains('open')) {
            if (window.scrollY > 20) {
                mainNav.classList.add('scrolled');
            } else {
                mainNav.classList.remove('scrolled');
            }
        }
    });

    burgerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        navMenu.classList.add('open');
        mainNav.classList.remove('scrolled');
    });

    closeMenuBtn.addEventListener('click', closeMenu);

    document.addEventListener('click', (e) => {
        if (navMenu.classList.contains('open') &&
            !navMenu.contains(e.target) &&
            !burgerBtn.contains(e.target)) {
            closeMenu();
        }
    });

    function closeMenu() {
        navMenu.classList.remove('open');
        if (window.scrollY > 20) mainNav.classList.add('scrolled');
    }

    document.body.addEventListener('click', (e) => {
        const target = e.target.closest('[data-target]');
        if (target) {
            showScreen(target.getAttribute('data-target'));
        }
    });

    // --- Auth Logic (Hardened) ---
    const authLanding = document.getElementById('auth-landing');
    const signinBox = document.getElementById('signin-form-box');
    const signupBox = document.getElementById('signup-form-box');
    const showSignUpLink = document.getElementById('showSignUpLink');

    window.showAuthLanding = () => {
        signinBox.classList.add('hidden');
        signupBox.classList.add('hidden');
        authLanding.classList.remove('hidden');
    };

    document.getElementById('showSignInBtn').addEventListener('click', () => {
        authLanding.classList.add('hidden');
        signinBox.classList.remove('hidden');
    });

    showSignUpLink.addEventListener('click', () => {
        authLanding.classList.add('hidden');
        signupBox.classList.remove('hidden');
    });

    document.getElementById('guestBtn').addEventListener('click', () => loginUser('Guest', 'guest'));

    // Sign In Handler
    document.getElementById('signInForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('si-email').value.trim();
        const pass = document.getElementById('si-password').value;
        const users = JSON.parse(localStorage.getItem('scholora_users_db')) || {};

        if (users[email]) {
            if (users[email].password === pass) {
                loginUser(users[email].name, 'registered');
                document.getElementById('signInForm').reset();
            } else {
                alert("Incorrect password!");
            }
        } else {
            alert("Account not found. Please sign up.");
        }
    });

    // Sign Up Handler
    document.getElementById('signUpForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('su-email').value.trim();
        const pass = document.getElementById('su-password').value;
        const confirm = document.getElementById('su-confirm').value;

        if (pass !== confirm) { alert("Passwords do not match!"); return; }

        const users = JSON.parse(localStorage.getItem('scholora_users_db')) || {};

        if (users[email]) {
            alert("Account already created with this email! Please sign in.");
            return;
        }

        // Create new user
        const name = email.split('@')[0].trim();
        users[email] = {
            name: name,
            password: pass
        };

        localStorage.setItem('scholora_users_db', JSON.stringify(users));

        loginUser(name, 'registered');
        document.getElementById('signUpForm').reset();
    });

    authActionBtn.addEventListener('click', () => {
        if (userType) {
            // Logout
            localStorage.removeItem('scholora_user_name');
            localStorage.removeItem('scholora_user_type');
            savedUser = null;
            userType = null;
            tasks = []; // Clear memory

            document.getElementById('signInForm').reset();
            document.getElementById('signUpForm').reset();
            showAuthLanding();
            showScreen('auth-screen');
        } else {
            showScreen('auth-screen');
        }
    });

    function loginUser(name, type) {
        localStorage.setItem('scholora_user_name', name);
        localStorage.setItem('scholora_user_type', type);
        savedUser = name;
        userType = type;

        // Initialize User Keys
        loadUserData();

        initLoggedInState();
    }

    function loadUserData() {
        if (!savedUser) return;

        // Create safe key from username (remove spaces/special chars)
        const safeKey = savedUser.replace(/[^a-zA-Z0-9]/g, '_');
        currentTasksKey = `scholora_tasks_${safeKey}`;
        currentStatsKey = `scholora_stats_${safeKey}`;

        tasks = JSON.parse(localStorage.getItem(currentTasksKey)) || [];
    }

    function initLoggedInState() {
        if (!savedUser) {
            showScreen('auth-screen');
            return;
        }

        document.querySelector('.user-name').textContent = savedUser;
        if (userType === 'guest') authActionBtn.textContent = 'Sign In';
        else authActionBtn.textContent = 'Sign Out';

        updateStats();
        showScreen('home-screen');
    }

    // --- Dashboard Stats & Earliest Due ---
    function updateStats() {
        const pending = tasks.length;
        const completedCount = JSON.parse(localStorage.getItem(currentStatsKey)) || 0;

        let urgent = 0;
        const now = new Date();

        // Find Earliest
        let earliestTask = null;
        let minTime = Infinity;

        tasks.forEach(t => {
            const due = new Date(t.dueDate);
            const diffMs = due - now;
            const diffHours = diffMs / (1000 * 60 * 60);

            if (diffHours < 24 && diffHours > 0) urgent++;

            // Earliest Logic
            if (!t.completed) {
                if (minTime === Infinity) {
                    minTime = diffMs; earliestTask = t;
                } else if (minTime < 0 && diffMs > 0) {
                    minTime = diffMs; earliestTask = t;
                } else if (minTime > 0 && diffMs > 0 && diffMs < minTime) {
                    minTime = diffMs; earliestTask = t;
                } else if (minTime < 0 && diffMs < 0 && diffMs > minTime) {
                    minTime = diffMs; earliestTask = t;
                }
            }
        });

        document.getElementById('pendingCount').textContent = pending;
        document.getElementById('urgentCount').textContent = urgent;
        document.getElementById('completedCount').textContent = completedCount;

        // Render Earliest
        if (earliestTask) {
            earliestContainer.classList.remove('hidden');
            const due = new Date(earliestTask.dueDate);
            const diffMs = due - now;

            let timeText = '';
            let timeClass = 'earliest-time';

            if (diffMs < 0) {
                timeText = 'Overdue!';
                timeClass += ' overdue';
            } else {
                const diffMins = Math.ceil(diffMs / 60000);
                if (diffMins < 60) {
                    timeText = `Due in ${diffMins} min`;
                    timeClass += ' urgent';
                } else {
                    const diffHours = Math.round(diffMins / 60);
                    if (diffHours < 24) timeText = `Due in ${diffHours} hours`;
                    else timeText = `Due ${due.toLocaleDateString()}`;
                }
            }

            earliestCard.innerHTML = `
                <div class="earliest-info">
                    <h4>${escapeHtml(earliestTask.subject)}</h4>
                    <span class="${timeClass}">${timeText}</span>
                </div>
                <div class="emoji-indicator" style="font-size: 1.5rem;">🔥</div>
            `;
            earliestCard.onclick = () => { showScreen('pomodoro-view'); };
            earliestCard.style.cursor = 'pointer';

        } else {
            earliestContainer.classList.add('hidden');
        }
    }

    // --- Task Logic ---
    const form = document.getElementById('homeworkForm');
    form.addEventListener('submit', (e) => {
        e.preventDefault();

        const dueVal = document.getElementById('dueDate').value;
        const now = new Date();
        const due = new Date(dueVal);
        const diffMins = (due - now) / 60000;

        const newTask = {
            id: Date.now().toString(),
            subject: document.getElementById('subject').value,
            category: document.getElementById('subjectCategory').value,
            dueDate: dueVal,
            completed: false,
            lastNotificationLevel: diffMins > 0 ? diffMins : 0
        };

        tasks.push(newTask);
        saveTasks();
        form.reset();
        showScreen('list-view');
    });

    function renderTasks() {
        const listContainer = document.getElementById('homeworkList');
        listContainer.innerHTML = '';

        tasks.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

        if (tasks.length === 0) {
            listContainer.innerHTML = '<div style="text-align:center; opacity:0.6; padding:2rem;">No assignments. Relax! 🌴</div>';
            return;
        }

        const now = new Date();
        tasks.forEach(task => {
            const dateObj = new Date(task.dueDate);
            const dateStr = dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            const isOverdue = (dateObj - now) < 0 && !task.completed;

            const item = document.createElement('div');
            item.className = `homework-card ${isOverdue ? 'overdue' : ''}`;
            item.id = `task-${task.id}`;
            item.innerHTML = `
                <div class="card-info">
                    <h4><span class="subject-tag">${task.category}</span> ${escapeHtml(task.subject)}</h4>
                    <p>${isOverdue ? '⚠️ Late! ' : ''}${dateStr} at ${timeStr}</p>
                </div>
                <!-- Checkbox -->
                <label class="checkbox-container">
                    <input type="checkbox" onclick="completeTask('${task.id}')">
                    <span class="checkmark"></span>
                </label>
            `;
            listContainer.appendChild(item);
        });
    }

    window.completeTask = (id) => {
        const card = document.getElementById(`task-${id}`);
        if (card) {
            card.querySelector('input').disabled = true;
            card.classList.add('completed-success');
        }

        setTimeout(() => {
            if (card) card.classList.add('completed');
            setTimeout(() => {
                tasks = tasks.filter(t => t.id !== id);
                let done = JSON.parse(localStorage.getItem(currentStatsKey)) || 0;
                done++;
                localStorage.setItem(currentStatsKey, done);

                saveTasks();
                renderTasks();
            }, 500);
        }, 5000);
    };

    function saveTasks() {
        if (!currentTasksKey) return;
        localStorage.setItem(currentTasksKey, JSON.stringify(tasks));
        // We also want to save the user DB just in case, though it only changes on signup
        // But localStorage auto-saves.
    }

    // --- Notification Logic ---
    function checkReminders() {
        if (!savedUser) return;

        const now = new Date();
        let changed = false;

        tasks.forEach(task => {
            if (task.completed) return;

            const due = new Date(task.dueDate);
            const diffMs = due - now;
            const diffMins = diffMs / 60000;

            if (diffMs > 0) {
                for (let level of ALERT_LEVELS) {
                    if (diffMins <= level && task.lastNotificationLevel > level) {
                        triggerAlert(task, level);
                        task.lastNotificationLevel = level;
                        changed = true;
                        break;
                    }
                }
            } else {
                if (task.lastNotificationLevel > 0) {
                    triggerAlert(task, 0, true);
                    task.lastNotificationLevel = 0;
                    changed = true;
                    if (!document.getElementById('list-view').classList.contains('hidden')) renderTasks();
                    if (!document.getElementById('home-screen').classList.contains('hidden')) updateStats();
                }
            }
        });

        if (changed) saveTasks();
    }

    function triggerAlert(task, minutes, isLate = false) {
        let title, msg;
        if (isLate) {
            title = "Assignment Overdue! 🚨";
            msg = `"${task.subject}" was due! Submit it now!`;
        } else {
            title = "Time to Focus! ⏰";
            msg = `"${task.subject}" is due in ${minutes} minute${minutes !== 1 ? 's' : ''}!`;
        }

        showCustomAlert(title, msg);
        if (Notification.permission === 'granted') {
            new Notification('Scholora Reminder', { body: msg });
        }
    }

    // --- Pomodoro ---
    const timerLabel = document.getElementById('timerLabel');
    const ringProgress = document.querySelector('.ring-progress');
    const startBtn = document.getElementById('startTimerBtn');
    const durationSlider = document.getElementById('durationSlider');
    const durationValue = document.getElementById('durationValue');
    const taskSelect = document.getElementById('pomodoroTaskSelect');
    const CIRCUMFERENCE = 565;
    let pomodoroInterval, timeLeft, totalTime, isRunning = false;

    function populatePomodoroSelect() {
        taskSelect.innerHTML = '<option value="">Select a task...</option>';
        tasks.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
        tasks.forEach(t => {
            if (!t.completed) {
                const opt = document.createElement('option');
                opt.value = t.id;
                opt.textContent = `${t.category}: ${t.subject}`;
                taskSelect.appendChild(opt);
            }
        });
    }

    durationSlider.addEventListener('input', (e) => {
        if (!isRunning) {
            durationValue.textContent = e.target.value;
            timeLeft = e.target.value * 60;
            totalTime = timeLeft;
            updateTimerDisplay();
        }
    });

    startBtn.addEventListener('click', () => {
        if (isRunning) pauseTimer();
        else startTimer();
    });

    document.getElementById('resetTimerBtn').addEventListener('click', resetPomodoroUI);

    function startTimer() {
        if (!timeLeft) {
            timeLeft = durationSlider.value * 60;
            totalTime = timeLeft;
        }
        isRunning = true;
        startBtn.textContent = '⏸';
        startBtn.classList.remove('play');

        pomodoroInterval = setInterval(() => {
            timeLeft--;
            updateTimerDisplay();
            if (timeLeft <= 0) completeTimer();
        }, 1000);
    }

    function pauseTimer() {
        isRunning = false;
        clearInterval(pomodoroInterval);
        startBtn.textContent = '▶';
        startBtn.classList.add('play');
    }

    function resetPomodoroUI() {
        pauseTimer();
        timeLeft = durationSlider.value * 60;
        totalTime = timeLeft;
        updateTimerDisplay();
        ringProgress.style.strokeDashoffset = 0;
    }

    function updateTimerDisplay() {
        const m = Math.floor(timeLeft / 60);
        const s = timeLeft % 60;
        timerLabel.textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        const offset = CIRCUMFERENCE - (timeLeft / totalTime) * CIRCUMFERENCE;
        ringProgress.style.strokeDashoffset = offset;
    }

    function completeTimer() {
        pauseTimer();
        showCustomAlert("Session Complete", "Great job! Take a small break.");
        resetPomodoroUI();
    }

    // --- Helpers ---
    function escapeHtml(text) {
        if (!text) return text;
        return text.replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]; });
    }

    const reminderModal = document.getElementById('reminderModal');
    const reminderText = document.getElementById('reminderText');
    const closeModal = document.getElementById('closeModal');

    window.showCustomAlert = (title, msg) => {
        reminderModal.querySelector('h3').textContent = title;
        reminderText.textContent = msg || '';
        reminderModal.classList.remove('hidden');
    };

    closeModal.addEventListener('click', () => reminderModal.classList.add('hidden'));

    if (savedUser) loadUserData();

    if (savedUser) {
        initLoggedInState();
    } else {
        showScreen('auth-screen');
    }

    setInterval(checkReminders, 2000);

    timeLeft = durationSlider.value * 60;
    totalTime = timeLeft;
});
