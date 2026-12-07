(() => {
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
    const today = new Date();
    const todayKey = toDateKey(today);

    let visibleMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    let selectedDate = todayKey;
    let tasksByDate = loadTasks();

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
    });

    renderCalendar();
    renderTasks();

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
            title,
            priority: taskPriorityInput.value,
            completed: false
        });
        saveTasks();
        taskForm.reset();
        renderCalendar();
        renderTasks();
        taskTitleInput.focus();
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
        taskSummary.textContent = tasks.length ? `남은 할 일 ${tasks.length - completed}개` : '일정은 이 브라우저에 자동 저장됩니다.';
        emptyState.hidden = tasks.length > 0;
        taskList.replaceChildren();

        for (const task of tasks) {
            const item = document.createElement('li');
            const checkbox = document.createElement('input');
            const title = document.createElement('span');
            const priority = document.createElement('span');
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
            item.append(checkbox, title, priority);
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
        localStorage.setItem('still-planner-tasks', JSON.stringify(tasksByDate));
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
