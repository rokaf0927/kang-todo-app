(() => {
    const firebaseConfig = {
        apiKey: 'AIzaSyDsOja9tE80-U3NZ-K_CrMjYhaDRloqAGc',
        authDomain: 'kang-todo-app.firebaseapp.com',
        projectId: 'kang-todo-app',
        storageBucket: 'kang-todo-app.firebasestorage.app',
        messagingSenderId: '721241667381',
        appId: '1:721241667381:web:f56cb39cfcd0ffc6fd7e7c'
    };

    const calendarGrid = document.querySelector('#calendar-grid');
    const monthTitle = document.querySelector('#month-title');
    const selectedDateTitle = document.querySelector('#selected-date-title');
    const selectedDateCaption = document.querySelector('#selected-date-caption');
    const taskList = document.querySelector('#task-list');
    const taskForm = document.querySelector('#task-form');
    const taskTitleInput = document.querySelector('#task-title');
    const taskPriorityInput = document.querySelector('#task-priority');
    const taskProgress = document.querySelector('#task-progress');
    const taskSummary = document.querySelector('#task-summary');
    const emptyState = document.querySelector('#empty-state');
    const syncIndicator = document.querySelector('#sync-indicator');
    const syncStatus = document.querySelector('#sync-status');
    const today = new Date();
    const todayKey = toDateKey(today);

    let visibleMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    let selectedDate = todayKey;
    let tasksByDate = loadTasks();
    let storageMode = 'local';
    let userId = null;
    let tasksCollection = null;
    let firestoreApi = null;
    let unsubscribeTasks = null;

    document.querySelector('#top-today').textContent = `${today.getFullYear()}.${pad(today.getMonth() + 1)}.${pad(today.getDate())}`;
    document.querySelector('#today-label').textContent = `${today.getFullYear()}.${pad(today.getMonth() + 1)}.${pad(today.getDate())}`;

    document.querySelector('#previous-month').addEventListener('click', () => moveMonth(-1));
    document.querySelector('#next-month').addEventListener('click', () => moveMonth(1));
    taskForm.addEventListener('submit', addTask);

    calendarGrid.addEventListener('click', (event) => {
        const dayButton = event.target.closest('[data-date]');
        if (!dayButton) return;
        selectedDate = dayButton.dataset.date;
        renderCalendar();
        renderTasks();
    });

    taskList.addEventListener('change', (event) => {
        const checkbox = event.target.closest('[data-task-id]');
        if (!checkbox) return;
        const task = (tasksByDate[selectedDate] || []).find((item) => item.id === checkbox.dataset.taskId);
        if (!task) return;
        task.completed = checkbox.checked;
        saveTasks();
        renderCalendar();
        renderTasks();
        if (storageMode === 'firestore') {
            firestoreApi.updateDoc(firestoreApi.doc(tasksCollection, task.id), { completed: task.completed })
                .catch(handleFirestoreError);
        }
    });

    taskList.addEventListener('click', (event) => {
        const deleteButton = event.target.closest('[data-delete-task-id]');
        if (!deleteButton) return;

        const dayTasks = tasksByDate[selectedDate] || [];
        const remainingTasks = dayTasks.filter((task) => task.id !== deleteButton.dataset.deleteTaskId);
        if (remainingTasks.length === dayTasks.length) return;

        if (remainingTasks.length) {
            tasksByDate[selectedDate] = remainingTasks;
        } else {
            delete tasksByDate[selectedDate];
        }
        saveTasks();
        renderCalendar();
        renderTasks();
        if (storageMode === 'firestore') {
            firestoreApi.deleteDoc(firestoreApi.doc(tasksCollection, deleteButton.dataset.deleteTaskId))
                .catch(handleFirestoreError);
        }
    });

    renderCalendar();
    renderTasks();
    connectToFirestore();

    function addTask(event) {
        event.preventDefault();
        const title = taskTitleInput.value.trim();
        if (!title) {
            taskTitleInput.focus();
            return;
        }

        const dayTasks = tasksByDate[selectedDate] || (tasksByDate[selectedDate] = []);
        dayTasks.push({
            id: createId(),
            date: selectedDate,
            title,
            priority: taskPriorityInput.value,
            completed: false,
            createdAt: Date.now()
        });
        const newTask = dayTasks[dayTasks.length - 1];
        saveTasks();
        taskForm.reset();
        renderCalendar();
        renderTasks();
        taskTitleInput.focus();

        if (storageMode === 'firestore') {
            setSyncStatus('할 일 저장 중');
            const { id, ...taskData } = newTask;
            firestoreApi.setDoc(firestoreApi.doc(tasksCollection, id), taskData)
                .then(() => setSyncStatus('Firestore 동기화됨', 'connected'))
                .catch(handleFirestoreError);
        }
    }

    async function connectToFirestore() {
        if (location.protocol === 'file:') {
            startLocalMode('Firestore는 localhost 또는 웹 주소에서 연결됩니다');
            return;
        }

        try {
            const [appSdk, authSdk, firestoreSdk] = await Promise.all([
                import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),
                import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js'),
                import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js')
            ]);
            const firebaseApp = appSdk.initializeApp(firebaseConfig);
            const auth = authSdk.getAuth(firebaseApp);
            const db = firestoreSdk.getFirestore(firebaseApp);
            firestoreApi = {
                collection: firestoreSdk.collection,
                deleteDoc: firestoreSdk.deleteDoc,
                doc: firestoreSdk.doc,
                onSnapshot: firestoreSdk.onSnapshot,
                setDoc: firestoreSdk.setDoc,
                updateDoc: firestoreSdk.updateDoc
            };

            setSyncStatus('Firebase 로그인 중');
            const credential = await authSdk.signInAnonymously(auth);
            userId = credential.user.uid;
            tasksCollection = firestoreApi.collection(db, 'users', userId, 'tasks');
            await migrateLocalTasks();
            storageMode = 'firestore';
            setSyncStatus('Firestore 연결 중');
            unsubscribeTasks = firestoreApi.onSnapshot(tasksCollection, (snapshot) => {
                const nextTasksByDate = {};
                snapshot.forEach((taskDocument) => {
                    const task = taskDocument.data();
                    if (!isValidDateKey(task.date) || typeof task.title !== 'string') return;
                    const dateTasks = nextTasksByDate[task.date] || (nextTasksByDate[task.date] = []);
                    dateTasks.push({
                        id: taskDocument.id,
                        date: task.date,
                        title: task.title,
                        priority: ['normal', 'low', 'urgent'].includes(task.priority) ? task.priority : 'normal',
                        completed: task.completed === true,
                        createdAt: Number(task.createdAt) || 0
                    });
                });
                Object.values(nextTasksByDate).forEach((dateTasks) => dateTasks.sort((a, b) => a.createdAt - b.createdAt));
                tasksByDate = nextTasksByDate;
                saveTasks();
                renderCalendar();
                renderTasks();
                setSyncStatus('Firestore 동기화됨', 'connected');
            }, handleFirestoreError);
        } catch (error) {
            handleFirestoreError(error);
            startLocalMode(getFirestoreErrorMessage(error));
        }
    }

    async function migrateLocalTasks() {
        const migrationKey = `still-planner-migrated-${userId}`;
        if (localStorage.getItem(migrationKey)) return;

        const legacyTasks = Object.entries(tasksByDate).flatMap(([date, tasks]) =>
            isValidDateKey(date) && Array.isArray(tasks)
                ? tasks.filter((task) => task && typeof task.title === 'string' && task.title.trim())
                    .map((task, index) => ({ date, task, index }))
                : []
        );

        await Promise.all(legacyTasks.map(({ date, task, index }) => {
            const safeId = String(task.id || `${date}_${index}`).replace(/[^a-zA-Z0-9_-]/g, '_');
            const id = `legacy_${safeId}`;
            return firestoreApi.setDoc(firestoreApi.doc(tasksCollection, id), {
                date,
                title: task.title.trim().slice(0, 80),
                priority: ['normal', 'low', 'urgent'].includes(task.priority) ? task.priority : 'normal',
                completed: task.completed === true,
                createdAt: Number(task.createdAt) || Date.now()
            });
        }));
        localStorage.setItem(migrationKey, '1');
    }

    function startLocalMode(message) {
        if (unsubscribeTasks) unsubscribeTasks();
        unsubscribeTasks = null;
        storageMode = 'local';
        tasksCollection = null;
        userId = null;
        tasksByDate = loadTasks();
        setSyncStatus(message, 'error');
        renderCalendar();
        renderTasks();
    }

    function setSyncStatus(message, state = '') {
        syncStatus.textContent = message;
        syncIndicator.classList.toggle('is-connected', state === 'connected');
        syncIndicator.classList.toggle('is-error', state === 'error');
    }

    function handleFirestoreError(error) {
        console.error('Firestore 오류:', error);
        startLocalMode(getFirestoreErrorMessage(error));
    }

    function getFirestoreErrorMessage(error) {
        if (error?.code === 'auth/operation-not-allowed') return '익명 인증 설정을 확인하세요';
        if (error?.code === 'auth/unauthorized-domain') return 'Firebase 승인 도메인을 확인하세요';
        if (error?.code === 'permission-denied' || error?.code === 'firestore/permission-denied') return 'Firestore 보안 규칙을 확인하세요';
        return 'Firestore 연결 실패 · 이 브라우저에 저장 중';
    }

    function moveMonth(offset) {
        visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1);
        const lastDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
        const selectedDay = Number(selectedDate.slice(-2));
        selectedDate = toDateKey(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), Math.min(selectedDay, lastDay)));
        renderCalendar();
        renderTasks();
    }

    function renderCalendar() {
        const year = visibleMonth.getFullYear();
        const month = visibleMonth.getMonth();
        const firstWeekday = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        monthTitle.textContent = `${year}년 ${month + 1}월`;
        calendarGrid.replaceChildren();

        for (let index = 0; index < firstWeekday; index += 1) {
            const blank = document.createElement('span');
            blank.className = 'calendar-cell calendar-blank';
            blank.setAttribute('role', 'presentation');
            calendarGrid.append(blank);
        }

        for (let day = 1; day <= daysInMonth; day += 1) {
            const key = toDateKey(new Date(year, month, day));
            const dayTasks = tasksByDate[key] || [];
            const cell = document.createElement('div');
            const button = document.createElement('button');
            const classes = ['calendar-day'];
            button.type = 'button';
            button.className = classes.join(' ');
            button.textContent = String(day);
            button.dataset.date = key;
            button.setAttribute('role', 'gridcell');
            button.setAttribute('aria-label', `${year}년 ${month + 1}월 ${day}일${dayTasks.length ? `, 할 일 ${dayTasks.length}개` : ''}`);
            if (key === todayKey) classes.push('is-today');
            if (key === selectedDate) classes.push('is-selected');
            if (dayTasks.length) classes.push('has-tasks');
            button.className = classes.join(' ');
            if (key === todayKey) button.setAttribute('aria-current', 'date');
            if (key === selectedDate) button.setAttribute('aria-pressed', 'true');
            cell.className = 'calendar-cell';
            cell.append(button);
            calendarGrid.append(cell);
        }
    }

    function renderTasks() {
        const [year, month, day] = selectedDate.split('-').map(Number);
        const date = new Date(year, month - 1, day);
        const weekday = new Intl.DateTimeFormat('ko-KR', { weekday: 'short' }).format(date);
        selectedDateTitle.textContent = `${month}월 ${day}일`;
        selectedDateCaption.textContent = selectedDate === todayKey ? 'TODAY’S TASKS' : `${weekday}요일의 일정`;

        const tasks = tasksByDate[selectedDate] || [];
        const completed = tasks.filter((task) => task.completed).length;
        taskProgress.textContent = `${completed} / ${tasks.length}`;
        taskSummary.textContent = tasks.length ? `남은 할 일 ${tasks.length - completed}개` : (storageMode === 'firestore' ? 'Firestore에 저장됩니다.' : '일정은 이 브라우저에 자동 저장됩니다.');
        emptyState.hidden = tasks.length > 0;
        taskList.replaceChildren();

        for (const task of tasks) {
            const item = document.createElement('li');
            const checkbox = document.createElement('input');
            const title = document.createElement('span');
            const priority = document.createElement('span');
            const deleteButton = document.createElement('button');
            item.className = `task-item${task.completed ? ' is-complete' : ''}`;
            checkbox.className = 'task-check';
            checkbox.type = 'checkbox';
            checkbox.checked = task.completed;
            checkbox.dataset.taskId = task.id;
            checkbox.setAttribute('aria-label', `${task.title} 완료 표시`);
            title.className = 'task-title';
            title.textContent = task.title;
            priority.className = `priority${task.priority === 'urgent' ? ' is-urgent' : task.priority === 'low' ? ' is-low' : ''}`;
            priority.textContent = task.priority === 'urgent' ? '긴급' : task.priority === 'low' ? '여유' : '보통';
            deleteButton.className = 'delete-task-button';
            deleteButton.type = 'button';
            deleteButton.dataset.deleteTaskId = task.id;
            deleteButton.setAttribute('aria-label', `할 일 삭제: ${task.title}`);
            deleteButton.textContent = '삭제';
            item.append(checkbox, title, priority, deleteButton);
            taskList.append(item);
        }
    }

    function loadTasks() {
        try {
            const stored = JSON.parse(localStorage.getItem('still-planner-tasks') || '{}');
            return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
        } catch {
            return {};
        }
    }

    function saveTasks() {
        try {
            localStorage.setItem('still-planner-tasks', JSON.stringify(tasksByDate));
        } catch (error) {
            console.error('브라우저 저장 오류:', error);
        }
    }

    function isValidDateKey(value) {
        return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
    }

    function toDateKey(date) {
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function pad(value) {
        return String(value).padStart(2, '0');
    }

    function createId() {
        return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }
})();
