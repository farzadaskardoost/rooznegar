/* روزنگار | Task Manager
   داده‌ها در LocalStorage ذخیره می‌شوند.
   ورودی‌های کاربر فقط با textContent نمایش داده می‌شوند تا HTML ناخواسته اجرا نشود.
*/

"use strict";

const STORAGE_KEY = "tasks";
const PRIORITIES = Object.freeze({ low: 1, medium: 2, high: 3 });
const PRIORITY_LABELS = Object.freeze({
    low: "کم",
    medium: "متوسط",
    high: "زیاد"
});
const CATEGORIES = Object.freeze({
    uncategorized: "بدون دسته",
    study: "درس و مدرسه",
    programming: "برنامه‌نویسی",
    personal: "کارهای شخصی",
    home: "خانه و خانواده",
    health: "سلامت و ورزش",
    other: "سایر"
});

const elements = {
    taskForm: document.querySelector("#task-form"),
    taskInput: document.querySelector("#task-input"),
    taskPriority: document.querySelector("#task-priority"),
    taskDueDate: document.querySelector("#task-due-date"),
    taskCategory: document.querySelector("#task-category"),
    categoryFilter: document.querySelector("#category-filter"),
    taskList: document.querySelector("#task-list"),
    taskPagination: document.querySelector("#task-pagination"),
    previousPage: document.querySelector("#page-prev"),
    nextPage: document.querySelector("#page-next"),
    pageStatus: document.querySelector("#page-status"),
    searchInput: document.querySelector("#search-input"),
    clearSearch: document.querySelector("#clear-search"),
    taskResultsStatus: document.querySelector("#task-results-status"),
    clearAll: document.querySelector("#clear-all"),
    selectAllVisible: document.querySelector("#select-all-visible"),
    selectedCount: document.querySelector("#selected-count"),
    deleteSelected: document.querySelector("#delete-selected"),
    filterButtons: [...document.querySelectorAll("[data-filter]")],
    sortSelect: document.querySelector("#sort-select"),
    message: document.querySelector("#message"),
    total: document.querySelector("#total-tasks"),
    completed: document.querySelector("#completed-tasks"),
    pending: document.querySelector("#pending-tasks"),
    overdue: document.querySelector("#overdue-tasks"),
    filterAllCount: document.querySelector("#filter-all-count"),
    filterPendingCount: document.querySelector("#filter-pending-count"),
    filterCompletedCount: document.querySelector("#filter-completed-count"),
    filterOverdueCount: document.querySelector("#filter-overdue-count"),
    progressLabel: document.querySelector("#progress-label"),
    progressPercent: document.querySelector("#progress-percent"),
    progressTrack: document.querySelector("#progress-track"),
    progressFill: document.querySelector("#progress-fill"),
    todayDate: document.querySelector("#today-date"),
    editDialog: document.querySelector("#edit-dialog"),
    editForm: document.querySelector("#edit-form"),
    editId: document.querySelector("#edit-task-id"),
    editTitle: document.querySelector("#edit-task-title"),
    editPriority: document.querySelector("#edit-task-priority"),
    editDueDate: document.querySelector("#edit-task-due-date"),
    editCategory: document.querySelector("#edit-task-category"),
    closeEdit: document.querySelector("#close-edit"),
    cancelEdit: document.querySelector("#cancel-edit"),
    exportBackup: document.querySelector("#export-backup"),
    exportRawData: document.querySelector("#export-raw-data"),
    importBackup: document.querySelector("#import-backup"),
    backupFile: document.querySelector("#backup-file"),
    backupMessage: document.querySelector("#backup-message")
};

let tasks = [];
let trashTasks = [];
const TRASH_KEY = "rooznegar-trash";
const STATE_KEY = "rooznegar-state";
const STATE_FORMAT = "rooznegar-state";
const STATE_VERSION = 1;
let unifiedTrashRaw = null;
let usingUnifiedStorage = false;
const pendingNoteSaves = new Map();
const NOTIFIED_KEY = "rooznegar-notified";
let calendarCursor = new Date();
let notificationTimer = null;
let dateRefreshTimer = null;
let lastRenderedDate = getLocalDateString();
let calendarSelectedDate = getLocalDateString();
const selectedTaskIds = new Set();
let currentFilter = "all";
let searchQuery = "";
let currentPage = 1;
const TASKS_PER_PAGE = 25;
let messageTimer = null;
let storageAvailable = true;
let storageWritable = true;
let dataIntegritySafe = true;
let lastFocusedElement = null;

/* ---------- تاریخ و ابزارهای کمکی ---------- */

function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function formatDateTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "تاریخ ثبت نامشخص";

    return new Intl.DateTimeFormat("fa-IR", {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(date);
}

function formatDueDate(value) {
    if (!isValidDateString(value)) return "بدون مهلت";
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" }).format(date);
}

function getPersianDateParts(date) {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", {
        year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC"
    }).formatToParts(date);
    return Object.fromEntries(parts.filter(part => part.type !== "literal").map(part => [part.type, Number(part.value)]));
}

function toPersianDate(value) {
    if (!isValidDateString(value)) return "";
    const [year, month, day] = value.split("-").map(Number);
    const parts = getPersianDateParts(new Date(Date.UTC(year, month - 1, day, 12)));
    return `${String(parts.year).padStart(4, "0")}/${String(parts.month).padStart(2, "0")}/${String(parts.day).padStart(2, "0")}`
        .replace(/[0-9]/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

function toGregorianDate(persianValue) {
    const normalized = String(persianValue ?? "")
        .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
        .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
        .trim();
    if (!normalized) return null;
    const match = normalized.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
    if (!match) return false;
    const [, yearText, monthText, dayText] = match;
    const jy = Number(yearText), jm = Number(monthText), jd = Number(dayText);
    if (jy < 1200 || jy > 1600 || jm < 1 || jm > 12 || jd < 1 || jd > 31) return false;

    // جست‌وجوی دودویی در بازه دو سال میلادی؛ تبدیل سریع و بدون وابستگی خارجی.
    let low = Math.floor(Date.UTC(jy + 621, 0, 1, 12) / 86400000);
    let high = Math.floor(Date.UTC(jy + 623, 0, 1, 12) / 86400000) - 1;
    while (low <= high) {
        const middle = Math.floor((low + high) / 2);
        const date = new Date(middle * 86400000 + 12 * 60 * 60 * 1000);
        const parts = getPersianDateParts(date);
        const comparison = parts.year - jy || parts.month - jm || parts.day - jd;
        if (comparison === 0) {
            return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
        }
        if (comparison < 0) low = middle + 1;
        else high = middle - 1;
    }
    return false;
}

function normalizePersianDateInput(input) {
    input.inputMode = "numeric";
    input.addEventListener("input", () => {
        const original = input.value;
        const cursor = input.selectionStart ?? original.length;
        const cursorPrefix = original.slice(0, cursor);
        const digitsBeforeCursor = cursorPrefix
            .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
            .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
            .replace(/\D/g, "").length;
        const separatorsBeforeCursor = (cursorPrefix.match(/[\/.-]/g) || []).length;
        let digits = original
            .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
            .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
            .replace(/\D/g, "").slice(0, 8);
        if (digits.length > 4) digits = `${digits.slice(0, 4)}/${digits.slice(4, 6)}${digits.length > 6 ? `/${digits.slice(6)}` : ""}`;
        input.value = digits.replace(/[0-9]/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
        const expectedSeparators = (digitsBeforeCursor > 4 ? 1 : 0) + (digitsBeforeCursor > 6 ? 1 : 0);
        const nextCursor = digitsBeforeCursor + Math.min(separatorsBeforeCursor, expectedSeparators);
        input.setSelectionRange(Math.min(nextCursor, input.value.length), Math.min(nextCursor, input.value.length));
    });
}

function readPersianDateInput(input) {
    return toGregorianDate(input.value);
}

function isValidDateString(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    // setUTCFullYear handles years 0000–0099 without Date.UTC's 1900 offset.
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    return date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day;
}

function normalizeTitle(value) {
    return String(value ?? "")
        .normalize("NFC")
        .replace(/[يى]/g, "ی")
        .replace(/ك/g, "ک")
        .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
        .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
        .replace(/[\u200b-\u200d\uFEFF]/g, " ")
        .replace(/ـ/g, "")
        .replace(/[\u064B-\u065F\u0670]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .toLocaleLowerCase("fa");
}

function createId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `task-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isOverdue(task) {
    return !task.completed && isValidDateString(task.dueDate) &&
        task.dueDate < getLocalDateString();
}

function isDueSoon(task) {
    if (task.completed || !isValidDateString(task.dueDate)) return false;
    const today = getLocalDateString();
    const soon = new Date();
    soon.setDate(soon.getDate() + 2);
    return task.dueDate >= today && task.dueDate <= getLocalDateString(soon);
}

/* ---------- اعتبارسنجی و ذخیره‌سازی ---------- */

function normalizeTask(raw, index) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

    const title = typeof raw.title === "string"
        ? raw.title.trim().replace(/\s+/g, " ").slice(0, 120)
        : "";
    if (!title) return null;

    const priority = Object.hasOwn(PRIORITIES, raw.priority) ? raw.priority : "medium";
    const createdAt = typeof raw.createdAt === "string" &&
        !Number.isNaN(new Date(raw.createdAt).getTime())
        ? raw.createdAt
        : new Date().toISOString();
    const storedId = typeof raw.id === "string" || typeof raw.id === "number"
        ? String(raw.id).trim()
        : "";

    const seenSubtaskIds = new Set();
    const subtasks = Array.isArray(raw.subtasks) ? raw.subtasks.slice(0, 50).map((item, subIndex) => {
        let subtaskId = typeof item?.id === "string" && item.id.trim()
            ? item.id.trim()
            : `sub-${index}-${subIndex}-${createId()}`;
        if (seenSubtaskIds.has(subtaskId)) subtaskId = `sub-${index}-${subIndex}-${createId()}`;
        seenSubtaskIds.add(subtaskId);
        return {
            id: subtaskId,
            title: typeof item?.title === "string" ? item.title.trim().replace(/\s+/g, " ").slice(0, 80) : "",
            completed: item?.completed === true
        };
    }).filter(item => item.title) : [];

    return {
        id: storedId || `legacy-${index}-${createId()}`,
        title,
        completed: raw.completed === true,
        priority,
        category: Object.hasOwn(CATEGORIES, raw.category) ? raw.category : "uncategorized",
        dueDate: isValidDateString(raw.dueDate) ? raw.dueDate : null,
        note: typeof raw.note === "string" ? raw.note.slice(0, 1000) : "",
        subtasks,
        createdAt
    };
}

function hasLossyTaskData(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return true;
    if (typeof raw.title !== "string" || !raw.title.trim() || raw.title.length > 120) return true;
    if (raw.id !== undefined && (typeof raw.id !== "string" && typeof raw.id !== "number" || String(raw.id).trim().length > 128)) return true;
    if (raw.note !== undefined && (typeof raw.note !== "string" || raw.note.length > 1000)) return true;
    if (raw.priority !== undefined && !Object.hasOwn(PRIORITIES, raw.priority)) return true;
    if (raw.category !== undefined && !Object.hasOwn(CATEGORIES, raw.category)) return true;
    if (raw.completed !== undefined && typeof raw.completed !== "boolean") return true;
    if (raw.dueDate !== undefined && raw.dueDate !== null && !isValidDateString(raw.dueDate)) return true;
    if (raw.createdAt !== undefined && (typeof raw.createdAt !== "string" || Number.isNaN(new Date(raw.createdAt).getTime()))) return true;
    if (raw.subtasks !== undefined && (!Array.isArray(raw.subtasks) || raw.subtasks.length > 50)) return true;
    if (Array.isArray(raw.subtasks)) {
        const subtaskIds = new Set();
        for (const item of raw.subtasks) {
            if (!item || typeof item !== "object" || Array.isArray(item) ||
                typeof item.id !== "string" || !item.id.trim() || item.id.trim().length > 128 ||
                subtaskIds.has(item.id.trim()) ||
                typeof item.title !== "string" || !item.title.trim() || item.title.length > 80 ||
                (item.completed !== undefined && typeof item.completed !== "boolean")) return true;
            subtaskIds.add(item.id.trim());
        }
    }
    return false;
}

function loadTasks() {
    storageAvailable = true;
    storageWritable = true;
    dataIntegritySafe = true;
    usingUnifiedStorage = false;
    unifiedTrashRaw = null;

    try {
        const unifiedRaw = localStorage.getItem(STATE_KEY);
        let saved = null;
        if (unifiedRaw !== null) {
            usingUnifiedStorage = true;
            const state = JSON.parse(unifiedRaw);
            if (!state || typeof state !== "object" || Array.isArray(state) ||
                state.format !== STATE_FORMAT || state.version !== STATE_VERSION ||
                !Array.isArray(state.tasks) || !Array.isArray(state.deletedTasks)) {
                throw new Error("ساختار مخزن یکپارچه روزنگار معتبر نیست.");
            }
            saved = JSON.stringify(state.tasks);
            unifiedTrashRaw = state.deletedTasks;
            if (state.tasks.length > 10000 || state.deletedTasks.length > 1000) {
                storageWritable = false;
                dataIntegritySafe = false;
                showMessage("حجم اطلاعات ذخیره‌شده از حد مجاز بیشتر است؛ برای محافظت از داده‌ها، ویرایش غیرفعال شد.", "error");
            }
        } else {
            saved = localStorage.getItem(STORAGE_KEY);
        }

        if (saved === null) return [];
        const parsed = JSON.parse(saved);
        if (!Array.isArray(parsed)) throw new Error("ساختار فهرست وظایف معتبر نیست.");
        if (parsed.length > 10000) {
            storageWritable = false;
            dataIntegritySafe = false;
            showMessage("تعداد وظایف ذخیره‌شده از حد مجاز بیشتر است؛ برای محافظت از اطلاعات، ویرایش غیرفعال شد.", "error");
        }

        const normalized = [];
        const usedIds = new Set();
        let invalidRecords = false;

        parsed.forEach((record, index) => {
            const originalId = record && (typeof record.id === "string" || typeof record.id === "number")
                ? String(record.id).trim()
                : "";
            if (hasLossyTaskData(record)) invalidRecords = true;
            const task = normalizeTask(record, index);
            if (!task) {
                invalidRecords = true;
                return;
            }
            if (!originalId || usedIds.has(task.id)) {
                invalidRecords = true;
                if (usedIds.has(task.id)) task.id = createId();
            }
            usedIds.add(task.id);
            normalized.push(task);
        });

        if (invalidRecords) {
            storageWritable = false;
            dataIntegritySafe = false;
            showMessage("بخشی از اطلاعات وظایف ناقص یا ناسازگار است؛ برای جلوگیری از حذف داده‌ها، ذخیره تغییرات غیرفعال شد.", "error");
        }
        return normalized;
    } catch (error) {
        storageAvailable = false;
        storageWritable = false;
        dataIntegritySafe = false;
        console.error("خطا در خواندن اطلاعات روزنگار:", error);
        showMessage("خواندن اطلاعات ذخیره‌شده ممکن نشد؛ داده قبلی دست‌نخورده باقی مانده و ذخیره‌سازی غیرفعال است.", "error");
        return [];
    }
}

function saveTasks() {
    if (!storageWritable) {
        showMessage("برای جلوگیری از بازنویسی اطلاعات قبلی، ذخیره‌سازی غیرفعال است. ابتدا داده‌های مرورگر را بررسی کن.", "error");
        return false;
    }

    try {
        // یک setItem برای کل وضعیت، ذخیره را اتمیک می‌کند؛ دو فهرست دیگر جداگانه نوشته نمی‌شوند.
        const state = {
            format: STATE_FORMAT,
            version: STATE_VERSION,
            updatedAt: new Date().toISOString(),
            tasks,
            deletedTasks: trashTasks
        };
        localStorage.setItem(STATE_KEY, JSON.stringify(state));
        usingUnifiedStorage = true;
        unifiedTrashRaw = trashTasks;
        storageAvailable = true;

        // کلیدهای قدیمی فقط پس از ثبت موفق مخزن جدید پاک می‌شوند.
        try {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem(TRASH_KEY);
        } catch (cleanupError) {
            console.warn("پاک‌سازی کلیدهای قدیمی انجام نشد؛ مخزن یکپارچه همچنان معتبر است:", cleanupError);
        }
        return true;
    } catch (error) {
        // شکست نوشتن (مثلاً پرشدن فضا) به معنی غیرقابل‌خواندن بودن داده نیست؛
        // آخرین وضعیت معتبر همچنان قابل خروجی گرفتن است.
        storageAvailable = true;
        storageWritable = false;
        disableStorageActions();
        elements.importBackup.disabled = true;
        if (!dataIntegritySafe) elements.exportBackup.disabled = true;
        console.error("خطا در ذخیره‌سازی یکپارچه:", error);
        showMessage("ذخیره اطلاعات انجام نشد؛ نسخه قبلی داده‌ها حفظ شده و ویرایش تا رفع مشکل غیرفعال شد.", "error");
        return false;
    }
}

function disableStorageActions() {
    document.querySelectorAll("#task-form input, #task-form select, #task-form button, #edit-form input, #edit-form select, #edit-form button[type=submit], .task-item button, .task-item input, .task-item select, .task-item textarea, #clear-all, #select-all-visible, #delete-selected, #empty-trash, #restore-all-trash, .trash-item button")
        .forEach(control => { control.disabled = true; });
}

/* ---------- پیام‌ها ---------- */

function showMessage(text, type = "success") {
    window.clearTimeout(messageTimer);
    elements.message.textContent = text;
    elements.message.className = `toast is-visible ${type}`;

    // پیام‌های خطا زمان بیشتری برای خواندن نیاز دارند.
    messageTimer = window.setTimeout(() => {
        elements.message.textContent = "";
        elements.message.className = "toast";
    }, type === "error" ? 6000 : 4000);
}

/* ---------- آمار ---------- */

function updateStats() {
    const total = tasks.length;
    const completed = tasks.filter(task => task.completed).length;
    const pending = total - completed;
    const overdue = tasks.filter(isOverdue).length;
    const percentage = total ? Math.round((completed / total) * 100) : 0;

    elements.total.textContent = total.toLocaleString("fa-IR");
    elements.completed.textContent = completed.toLocaleString("fa-IR");
    elements.pending.textContent = pending.toLocaleString("fa-IR");
    elements.overdue.textContent = overdue.toLocaleString("fa-IR");

    elements.filterAllCount.textContent = total.toLocaleString("fa-IR");
    elements.filterPendingCount.textContent = pending.toLocaleString("fa-IR");
    elements.filterCompletedCount.textContent = completed.toLocaleString("fa-IR");
    elements.filterOverdueCount.textContent = overdue.toLocaleString("fa-IR");

    elements.progressPercent.textContent = `${percentage.toLocaleString("fa-IR")}٪`;
    elements.progressTrack.setAttribute("aria-valuenow", String(percentage));
    elements.progressTrack.setAttribute("aria-valuetext", `${completed} از ${total} وظیفه انجام شده است، ${percentage} درصد`);
    elements.progressFill.style.width = `${percentage}%`;
    elements.progressLabel.textContent = total
        ? `${completed.toLocaleString("fa-IR")} مورد از ${total.toLocaleString("fa-IR")} وظیفه انجام شده است`
        : "هنوز وظیفه‌ای ثبت نشده است";

    elements.clearAll.disabled = total === 0;
}

/* ---------- ساخت رابط وظیفه ---------- */

function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function createEmptyState(title, description, symbol = "✦") {
    const item = createElement("li", "empty-state");
    item.append(
        createElement("span", "empty-icon", symbol),
        createElement("strong", "", title),
        createElement("span", "", description)
    );
    return item;
}

function createTaskItem(task) {
    const item = createElement("li", `task-item${task.completed ? " is-completed" : ""}`);
    item.dataset.taskId = task.id;

    const checkbox = createElement("input", "task-check");
    checkbox.type = "checkbox";
    checkbox.dataset.focusKey = "task-check";
    checkbox.dataset.taskId = task.id;
    checkbox.checked = task.completed;
    checkbox.disabled = !storageWritable;
    checkbox.setAttribute("aria-label", `علامت‌گذاری «${task.title}» به‌عنوان ${task.completed ? "انجام‌نشده" : "انجام‌شده"}`);
    checkbox.addEventListener("change", () => toggleTask(task.id, checkbox));

    const selection = createElement("input", "task-select");
    selection.type = "checkbox";
    selection.dataset.focusKey = "task-select";
    selection.dataset.taskId = task.id;
    selection.checked = selectedTaskIds.has(task.id);
    selection.disabled = !storageWritable;
    selection.setAttribute("aria-label", `انتخاب وظیفه «${task.title}» برای عملیات گروهی`);
    selection.addEventListener("change", () => {
        if (selection.checked) selectedTaskIds.add(task.id);
        else selectedTaskIds.delete(task.id);
        updateBulkActions(getVisibleTasks());
    });

    const content = createElement("div", "task-content");
    content.appendChild(createElement("span", "task-title", task.title));

    const meta = createElement("div", "task-meta");
    const priority = createElement("span", `priority-badge priority-${task.priority}`, `اولویت ${PRIORITY_LABELS[task.priority]}`);
    meta.appendChild(priority);
    const category = createElement("span", `category-badge category-${task.category || "uncategorized"}`, CATEGORIES[task.category] || CATEGORIES.uncategorized);
    meta.appendChild(category);

    if (task.dueDate) {
        let dueClass = "due-normal";
        let dueText = `مهلت: ${formatDueDate(task.dueDate)}`;

        if (task.completed) {
            dueClass = "due-completed";
            dueText = `مهلت: ${formatDueDate(task.dueDate)} · تکمیل‌شده`;
        } else if (isOverdue(task)) {
            dueClass = "due-overdue";
            dueText = `عقب‌افتاده · ${formatDueDate(task.dueDate)}`;
        } else if (isDueSoon(task)) {
            dueClass = "due-soon";
            dueText = `نزدیک موعد · ${formatDueDate(task.dueDate)}`;
        }

        meta.appendChild(createElement("span", `due-badge ${dueClass}`, dueText));
    }

    const created = createElement("span", "date-badge", `ثبت: ${formatDateTime(task.createdAt)}`);
    meta.appendChild(created);
    content.appendChild(meta);

    const details = createElement("details", "task-details");
    const detailSummary = createElement("summary", "task-details-summary", "یادداشت و زیر‌وظیفه‌ها");
    const subtaskDone = task.subtasks.filter(item => item.completed).length;
    const detailCount = createElement("span", "subtask-progress", task.subtasks.length
        ? `${task.subtasks.length.toLocaleString("fa-IR")} قدم`
        : "بدون زیر‌وظیفه");
    detailSummary.appendChild(detailCount);

    const detailBody = createElement("div", "task-details-body");
    const detailsGrid = createElement("div", "details-grid");

    const noteCard = createElement("section", "detail-card note-card");
    const noteHeader = createElement("div", "detail-card-heading");
    const noteTitleGroup = createElement("div", "detail-title-group");
    noteTitleGroup.append(
        createElement("strong", "details-label", "یادداشت وظیفه"),
        createElement("span", "detail-helper", "جزئیات و نکته‌های مهم را ثبت کن")
    );
    const noteMeta = createElement("div", "note-meta");
    const noteCount = createElement("span", "character-count", `${(task.note || "").length.toLocaleString("fa-IR")}/۱۰۰۰`);
    const noteStatus = createElement("span", "note-save-status", "ذخیره‌شده");
    noteStatus.setAttribute("role", "status");
    noteStatus.setAttribute("aria-live", "polite");
    noteMeta.append(noteCount, noteStatus);
    noteHeader.append(noteTitleGroup, noteMeta);
    const note = createElement("textarea", "task-note", task.note || "");
    note.id = `task-note-${task.id}`;
    note.dataset.focusKey = "task-note";
    note.dataset.taskId = task.id;
    note.maxLength = 1000;
    note.dir = "auto";
    note.placeholder = "مثلاً منابع موردنیاز، نکته‌های مهم یا توضیحات این کار...";
    note.disabled = !storageWritable;
    note.setAttribute("aria-label", `یادداشت وظیفه ${task.title}`);
    note.addEventListener("input", () => {
        noteCount.textContent = `${note.value.length.toLocaleString("fa-IR")}/۱۰۰۰`;
        noteStatus.textContent = "در حال ذخیره...";
        noteStatus.classList.add("is-saving");
        scheduleNoteSave(task.id, note.value, noteStatus);
    });
    noteCard.append(noteHeader, note);

    const subtaskCard = createElement("section", "detail-card subtask-card");
    const subtaskHeader = createElement("div", "detail-card-heading");
    const subtaskTitleGroup = createElement("div", "detail-title-group");
    subtaskTitleGroup.append(
        createElement("strong", "details-label", "زیر‌وظیفه‌ها"),
        createElement("span", "detail-helper", "کار بزرگ را به قدم‌های کوچک تقسیم کن")
    );
    const subtaskPercent = task.subtasks.length ? Math.round((subtaskDone / task.subtasks.length) * 100) : 0;
    const subtaskProgress = createElement("span", "subtask-progress", `${subtaskDone.toLocaleString("fa-IR")} از ${task.subtasks.length.toLocaleString("fa-IR")} · ${subtaskPercent.toLocaleString("fa-IR")}٪`);
    subtaskHeader.append(subtaskTitleGroup, subtaskProgress);
    const progressTrack = createElement("div", "subtask-progress-track");
    progressTrack.setAttribute("role", "progressbar");
    progressTrack.setAttribute("aria-label", `پیشرفت زیر‌وظیفه‌های ${task.title}`);
    progressTrack.setAttribute("aria-valuemin", "0");
    progressTrack.setAttribute("aria-valuemax", String(Math.max(1, task.subtasks.length)));
    progressTrack.setAttribute("aria-valuenow", String(subtaskDone));
    progressTrack.setAttribute("aria-valuetext", `${subtaskDone} از ${task.subtasks.length} زیر‌وظیفه انجام شده است`);
    const progressFill = createElement("span", "subtask-progress-fill");
    progressFill.style.width = `${task.subtasks.length ? (subtaskDone / task.subtasks.length) * 100 : 0}%`;
    progressTrack.appendChild(progressFill);
    const subtaskList = createElement("ul", "subtask-list");
    task.subtasks.forEach(subtask => {
        const subItem = createElement("li", `subtask-item${subtask.completed ? " is-completed" : ""}`);
        const subCheck = createElement("input", "subtask-check");
        subCheck.type = "checkbox";
        subCheck.dataset.focusKey = "subtask-check";
        subCheck.dataset.taskId = task.id;
        subCheck.dataset.subtaskId = subtask.id;
        subCheck.checked = subtask.completed;
        subCheck.disabled = !storageWritable;
        subCheck.setAttribute("aria-label", `وضعیت زیر‌وظیفه ${subtask.title}`);
        subCheck.addEventListener("change", () => toggleSubtask(task.id, subtask.id, subCheck));
        const subTitle = createElement("span", "subtask-title", subtask.title);
        const removeSubtask = createElement("button", "subtask-delete", "×");
        removeSubtask.type = "button";
        removeSubtask.dataset.focusKey = "subtask-delete";
        removeSubtask.dataset.taskId = task.id;
        removeSubtask.dataset.subtaskId = subtask.id;
        removeSubtask.disabled = !storageWritable;
        removeSubtask.setAttribute("aria-label", `حذف زیر‌وظیفه ${subtask.title}`);
        removeSubtask.addEventListener("click", () => deleteSubtask(task.id, subtask.id));
        subItem.append(subCheck, subTitle, removeSubtask);
        subtaskList.appendChild(subItem);
    });
    if (!task.subtasks.length) subtaskList.appendChild(createElement("li", "subtask-empty", "هنوز قدمی ثبت نشده؛ اولین زیر‌وظیفه را اضافه کن."));

    const subtaskForm = createElement("form", "subtask-form");
    const subtaskInput = createElement("input", "subtask-input");
    subtaskInput.type = "text";
    subtaskInput.dataset.focusKey = "subtask-input";
    subtaskInput.dataset.taskId = task.id;
    subtaskInput.maxLength = 80;
    subtaskInput.placeholder = "عنوان قدم بعدی را بنویس...";
    subtaskInput.setAttribute("aria-label", `عنوان زیر‌وظیفه برای ${task.title}`);
    subtaskInput.disabled = !storageWritable || task.subtasks.length >= 50;
    const addSubtaskButton = createElement("button", "button button-primary", "افزودن قدم");
    addSubtaskButton.type = "submit";
    addSubtaskButton.dataset.focusKey = "subtask-add";
    addSubtaskButton.dataset.taskId = task.id;
    addSubtaskButton.disabled = !storageWritable || task.subtasks.length >= 50;
    subtaskForm.addEventListener("submit", event => {
        event.preventDefault();
        addSubtask(task.id, subtaskInput.value);
    });
    subtaskForm.append(subtaskInput, addSubtaskButton);
    subtaskCard.append(subtaskHeader, progressTrack, subtaskList, subtaskForm);
    detailsGrid.append(noteCard, subtaskCard);
    detailBody.appendChild(detailsGrid);
    details.append(detailSummary, detailBody);

    const actions = createElement("div", "task-actions");

    const prioritySelect = createElement("select");
    prioritySelect.disabled = !storageWritable;
    prioritySelect.dataset.focusKey = "task-priority";
    prioritySelect.dataset.taskId = task.id;
    prioritySelect.setAttribute("aria-label", `تغییر اولویت «${task.title}»`);
    Object.entries(PRIORITY_LABELS).forEach(([value, label]) => {
        const option = createElement("option", "", `اولویت ${label}`);
        option.value = value;
        option.selected = task.priority === value;
        prioritySelect.appendChild(option);
    });
    prioritySelect.addEventListener("change", () => changePriority(task.id, prioritySelect.value, prioritySelect));

    const editButton = createElement("button", "icon-button", "✎");
    editButton.type = "button";
    editButton.dataset.focusKey = "task-edit";
    editButton.dataset.taskId = task.id;
    editButton.disabled = !storageWritable;
    editButton.title = "ویرایش وظیفه";
    editButton.setAttribute("aria-label", `ویرایش وظیفه «${task.title}»`);
    editButton.addEventListener("click", () => openEditDialog(task.id));

    const deleteButton = createElement("button", "icon-button delete", "×");
    deleteButton.type = "button";
    deleteButton.dataset.focusKey = "task-delete";
    deleteButton.dataset.taskId = task.id;
    deleteButton.disabled = !storageWritable;
    deleteButton.title = "حذف وظیفه";
    deleteButton.setAttribute("aria-label", `حذف وظیفه «${task.title}»`);
    deleteButton.addEventListener("click", () => deleteTask(task.id));

    actions.append(prioritySelect, editButton, deleteButton);
    item.append(selection, checkbox, content, actions, details);
    return item;
}

/* ---------- فیلتر، مرتب‌سازی و نمایش ---------- */

function getFilteredTasks() {
    const query = normalizeTitle(searchQuery);

    const filtered = tasks.filter(task => {
        if (currentFilter === "completed" && !task.completed) return false;
        if (currentFilter === "pending" && task.completed) return false;
        if (currentFilter === "overdue" && !isOverdue(task)) return false;
        if (elements.categoryFilter.value !== "all" && (task.category || "uncategorized") !== elements.categoryFilter.value) return false;
        const searchableText = [task.title, task.note || "", ...task.subtasks.map(item => item.title)].join(" ");
        return normalizeTitle(searchableText).includes(query);
    });

    const priorityValue = task => PRIORITIES[task.priority] || PRIORITIES.medium;

    return filtered.sort((a, b) => {
        switch (elements.sortSelect.value) {
            case "oldest":
                return (new Date(a.createdAt) - new Date(b.createdAt)) || a.id.localeCompare(b.id);
            case "priority-high":
                return priorityValue(b) - priorityValue(a) ||
                    new Date(b.createdAt) - new Date(a.createdAt);
            case "priority-low":
                return priorityValue(a) - priorityValue(b) ||
                    new Date(b.createdAt) - new Date(a.createdAt);
            case "due-soon": {
                const dateCompare = (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31");
                return dateCompare || new Date(b.createdAt) - new Date(a.createdAt);
            }
            case "newest":
            default:
                return (new Date(b.createdAt) - new Date(a.createdAt)) || a.id.localeCompare(b.id);
        }
    });
}

function getVisibleTasks(filteredTasks = getFilteredTasks()) {
    const totalPages = Math.max(1, Math.ceil(filteredTasks.length / TASKS_PER_PAGE));
    currentPage = Math.min(Math.max(1, currentPage), totalPages);
    const start = (currentPage - 1) * TASKS_PER_PAGE;
    return filteredTasks.slice(start, start + TASKS_PER_PAGE);
}

function renderPagination(totalCount) {
    const totalPages = Math.max(1, Math.ceil(totalCount / TASKS_PER_PAGE));
    currentPage = Math.min(Math.max(1, currentPage), totalPages);
    elements.taskPagination.hidden = totalCount <= TASKS_PER_PAGE;
    elements.pageStatus.textContent = `صفحه ${currentPage.toLocaleString("fa-IR")} از ${totalPages.toLocaleString("fa-IR")} · ${totalCount.toLocaleString("fa-IR")} وظیفه`;
    elements.previousPage.disabled = currentPage <= 1;
    elements.nextPage.disabled = currentPage >= totalPages;
}

function updateFilterButtons() {
    elements.filterButtons.forEach(button => {
        const active = button.dataset.filter === currentFilter;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });
}

function updateBulkActions(visibleTasks = getVisibleTasks()) {
    // انتخاب‌ها فقط تا زمانی نگه داشته می‌شوند که وظیفه هنوز وجود داشته باشد.
    const existingIds = new Set(tasks.map(task => task.id));
    selectedTaskIds.forEach(id => {
        if (!existingIds.has(id)) selectedTaskIds.delete(id);
    });

    const visibleIds = visibleTasks.map(task => task.id);
    const selectedVisibleCount = visibleIds.filter(id => selectedTaskIds.has(id)).length;
    const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;

    elements.selectAllVisible.disabled = !storageWritable || visibleIds.length === 0;
    elements.selectAllVisible.checked = allVisibleSelected;
    elements.selectAllVisible.indeterminate = selectedVisibleCount > 0 && !allVisibleSelected;
    elements.selectedCount.textContent = `${selectedTaskIds.size.toLocaleString("fa-IR")} مورد انتخاب‌شده`;
    elements.deleteSelected.disabled = !storageWritable || selectedTaskIds.size === 0;
    // وقتی هنوز هیچ وظیفه‌ای وجود ندارد، کنترل‌های انتخاب گروهی فقط شلوغی بصری ایجاد می‌کنند.
    const bulkActions = document.querySelector("#bulk-actions");
    if (bulkActions) bulkActions.hidden = tasks.length === 0;
}

function toggleSelectAllVisible() {
    const visibleTasks = getVisibleTasks();
    const visibleIds = visibleTasks.map(task => task.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedTaskIds.has(id));

    visibleIds.forEach(id => {
        if (allSelected) selectedTaskIds.delete(id);
        else selectedTaskIds.add(id);
    });

    renderTasks();
}

function renderTasks() {
    flushPendingNoteSaves();
    const activeElement = document.activeElement;
    const activeTaskId = activeElement?.dataset?.taskId || activeElement?.closest?.(".task-item")?.dataset.taskId || null;
    const activeFocusKey = activeElement?.dataset?.focusKey || null;
    const activeSubtaskId = activeElement?.dataset?.subtaskId || null;
    const filteredTasks = getFilteredTasks();
    const visibleTasks = getVisibleTasks(filteredTasks);
    const openDetailIds = new Set([...elements.taskList.querySelectorAll(".task-details[open]")]
        .map(detail => detail.closest(".task-item")?.dataset.taskId).filter(Boolean));
    elements.taskList.replaceChildren();
    updateFilterButtons();

    elements.clearSearch.hidden = searchQuery.length === 0;
    const resultCount = filteredTasks.length.toLocaleString("fa-IR");
    elements.taskResultsStatus.textContent = `${resultCount} وظیفه در فهرست فعلی`;

    if (visibleTasks.length === 0) {
        let title = "هنوز وظیفه‌ای ثبت نکرده‌ای";
        let description = "از فرم افزودن وظیفه، اولین مورد را ثبت کن.";
        let symbol = "✦";

        if (tasks.length > 0 && searchQuery.trim()) {
            title = "نتیجه‌ای پیدا نشد";
            description = "عبارت جست‌وجو را تغییر بده یا آن را پاک کن.";
            symbol = "⌕";
        } else if (currentFilter === "overdue") {
            title = "وظیفه عقب‌افتاده‌ای نداری";
            description = "عالی است؛ مهلت‌هایت را به‌موقع پیگیری می‌کنی.";
            symbol = "✓";
        } else if (currentFilter === "completed") {
            title = "هنوز وظیفه‌ای تکمیل نشده";
            description = "با انجام یک وظیفه، آن را به این بخش منتقل کن.";
        } else if (currentFilter === "pending") {
            title = "همه وظایف انجام شده‌اند";
            description = "می‌توانی وظیفه تازه‌ای ثبت کنی.";
            symbol = "✓";
        } else if (tasks.length > 0) {
            title = "وظیفه‌ای در این بخش نیست";
            description = "فیلتر دیگری را امتحان کن.";
        }

        elements.taskList.appendChild(createEmptyState(title, description, symbol));
    } else {
        visibleTasks.forEach(task => {
            const item = createTaskItem(task);
            const details = item.querySelector(".task-details");
            if (details && openDetailIds.has(task.id)) details.open = true;
            elements.taskList.appendChild(item);
        });
    }

    updateStats();
    updateBulkActions(visibleTasks);
    renderPagination(filteredTasks.length);
    renderCalendar();

    // بازسازی DOM نباید بی‌دلیل تمرکز صفحه‌کلید را از کنترل وظیفه بگیرد.
    if (activeTaskId && activeFocusKey) {
        const candidates = [...elements.taskList.querySelectorAll("[data-focus-key]")];
        const target = candidates.find(control => control.dataset.taskId === activeTaskId &&
            control.dataset.focusKey === activeFocusKey &&
            (!activeSubtaskId || control.dataset.subtaskId === activeSubtaskId));
        if (target && !target.disabled) {
            target.focus({ preventScroll: true });
        } else {
            const fallback = activeFocusKey.startsWith("subtask")
                ? candidates.find(control => control.dataset.taskId === activeTaskId && control.dataset.focusKey === "subtask-input" && !control.disabled)
                : elements.taskList.querySelector(".task-item .task-check");
            (fallback || elements.searchInput).focus({ preventScroll: true });
        }
    }
}

/* ---------- عملیات وظایف ---------- */

function addTask(event) {
    event.preventDefault();

    const title = elements.taskInput.value.trim().replace(/\s+/g, " ");
    const priority = elements.taskPriority.value;
    const dueDate = readPersianDateInput(elements.taskDueDate);
    const category = elements.taskCategory.value;

    if (tasks.length >= 10000) {
        showMessage("حداکثر ۱۰٬۰۰۰ وظیفه فعال قابل نگهداری است؛ ابتدا موارد قدیمی را بایگانی یا حذف کن.", "error");
        return;
    }
    if (!title) {
        showMessage("لطفاً عنوان وظیفه را وارد کن.", "error");
        elements.taskInput.focus();
        return;
    }
    if (title.length > 120) {
        showMessage("عنوان وظیفه نباید بیشتر از ۱۲۰ نویسه باشد.", "error");
        return;
    }
    if (!Object.hasOwn(PRIORITIES, priority)) {
        showMessage("اولویت انتخاب‌شده معتبر نیست.", "error");
        return;
    }
    if (!Object.hasOwn(CATEGORIES, category)) {
        showMessage("دسته‌بندی انتخاب‌شده معتبر نیست.", "error");
        return;
    }
    if (dueDate === false) {
        showMessage("تاریخ شمسی معتبر نیست؛ نمونه درست: ۱۴۰۵/۰۹/۲۳", "error");
        elements.taskDueDate.focus();
        return;
    }
    if (tasks.some(task => normalizeTitle(task.title) === normalizeTitle(title))) {
        showMessage("وظیفه‌ای با این عنوان قبلاً ثبت شده است.", "error");
        elements.taskInput.focus();
        return;
    }

    const newTask = {
        id: createId(),
        title,
        completed: false,
        priority,
        category,
        dueDate,
        note: "",
        subtasks: [],
        createdAt: new Date().toISOString()
    };

    tasks.unshift(newTask);
    if (!saveTasks()) {
        tasks = tasks.filter(task => task.id !== newTask.id);
        return;
    }

    elements.taskForm.reset();
    elements.taskPriority.value = "medium";
    elements.taskCategory.value = "uncategorized";
    currentFilter = "all";
    currentPage = 1;
    elements.categoryFilter.value = "all";
    searchQuery = "";
    selectedTaskIds.clear();
    elements.searchInput.value = "";
    showMessage("وظیفه با موفقیت اضافه شد.");
    renderTasks();
    const tasksHeading = document.querySelector("#tasks-title");
    if (tasksHeading) {
        tasksHeading.focus({ preventScroll: true });
        tasksHeading.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
}

function toggleTask(taskId, checkboxElement = null) {
    const task = tasks.find(item => item.id === taskId);
    if (!task) return;

    task.completed = !task.completed;
    if (!saveTasks()) {
        task.completed = !task.completed;
        if (checkboxElement) checkboxElement.checked = task.completed;
        return;
    }

    showMessage(task.completed ? "آفرین! وظیفه انجام شد." : "وظیفه به فهرست باقی‌مانده برگشت.");
    renderTasks();
}

function changePriority(taskId, newPriority, selectElement = null) {
    if (!Object.hasOwn(PRIORITIES, newPriority)) return;
    const task = tasks.find(item => item.id === taskId);
    if (!task || task.priority === newPriority) return;

    const oldPriority = task.priority;
    task.priority = newPriority;
    if (!saveTasks()) {
        task.priority = oldPriority;
        if (selectElement) selectElement.value = oldPriority;
        return;
    }

    showMessage("اولویت وظیفه به‌روزرسانی شد.");
    renderTasks();
}

function persistTaskNote(taskId, statusElement = null) {
    const pending = pendingNoteSaves.get(taskId);
    if (pending?.timer) window.clearTimeout(pending.timer);
    pendingNoteSaves.delete(taskId);
    const task = tasks.find(item => item.id === taskId);
    if (!task) return;
    if (!saveTasks()) {
        // اگر ذخیره‌سازی شکست خورد، متن موقتِ فقط در حافظه را هم به مقدار قبلی برگردان.
        // در غیر این صورت رابط کاربری می‌توانست متنی را نشان دهد که واقعاً ذخیره نشده است.
        task.note = pending?.originalNote ?? task.note;
        const noteInput = document.getElementById(`task-note-${taskId}`);
        if (noteInput) {
            noteInput.value = task.note;
            const count = noteInput.closest(".note-card")?.querySelector(".character-count");
            if (count) count.textContent = `${task.note.length.toLocaleString("fa-IR")}/۱۰۰۰`;
        }
        if (statusElement) {
            statusElement.textContent = "ذخیره ناموفق؛ متن قبلی بازیابی شد";
            statusElement.classList.remove("is-saving");
            statusElement.classList.add("is-error");
        }
        return;
    }
    if (statusElement) {
        statusElement.textContent = "ذخیره شد";
        statusElement.classList.remove("is-saving", "is-error");
    }
}

function scheduleNoteSave(taskId, value, statusElement) {
    const task = tasks.find(item => item.id === taskId);
    if (!task || !storageWritable) return;
    const previous = pendingNoteSaves.get(taskId);
    const originalNote = previous?.originalNote ?? task.note;
    task.note = String(value).slice(0, 1000);
    if (previous?.timer) window.clearTimeout(previous.timer);
    const timer = window.setTimeout(() => persistTaskNote(taskId, statusElement), 650);
    pendingNoteSaves.set(taskId, { timer, statusElement, originalNote });
}

function flushPendingNoteSaves() {
    [...pendingNoteSaves.entries()].forEach(([taskId, pending]) => {
        if (pending.timer) window.clearTimeout(pending.timer);
        persistTaskNote(taskId, pending.statusElement);
    });
}

function addSubtask(taskId, value) {
    const task = tasks.find(item => item.id === taskId);
    const title = String(value || "").trim().replace(/\s+/g, " ");
    if (!task || !title) {
        showMessage("عنوان زیر‌وظیفه را وارد کن.", "error");
        return;
    }
    if (title.length > 80 || task.subtasks.length >= 50) {
        showMessage("حداکثر ۸۰ نویسه برای عنوان و ۵۰ زیر‌وظیفه مجاز است.", "error");
        return;
    }
    if (task.subtasks.some(item => normalizeTitle(item.title) === normalizeTitle(title))) {
        showMessage("این زیر‌وظیفه قبلاً ثبت شده است.", "error");
        return;
    }
    const subtask = { id: createId(), title, completed: false };
    task.subtasks.push(subtask);
    if (!saveTasks()) {
        task.subtasks = task.subtasks.filter(item => item.id !== subtask.id);
        return;
    }
    showMessage("زیر‌وظیفه اضافه شد.");
    renderTasks();
}

function toggleSubtask(taskId, subtaskId, checkboxElement = null) {
    const task = tasks.find(item => item.id === taskId);
    const subtask = task?.subtasks.find(item => item.id === subtaskId);
    if (!subtask) return;
    subtask.completed = !subtask.completed;
    if (!saveTasks()) {
        subtask.completed = !subtask.completed;
        if (checkboxElement) checkboxElement.checked = subtask.completed;
        return;
    }
    renderTasks();
}

function deleteSubtask(taskId, subtaskId) {
    const task = tasks.find(item => item.id === taskId);
    if (!task) return;
    const previous = task.subtasks;
    task.subtasks = previous.filter(item => item.id !== subtaskId);
    if (!saveTasks()) {
        task.subtasks = previous;
        return;
    }
    showMessage("زیر‌وظیفه حذف شد.");
    renderTasks();
}

/* ---------- ویرایش با پنجره دسترس‌پذیر ---------- */

function openEditDialog(taskId) {
    const task = tasks.find(item => item.id === taskId);
    if (!task) return;

    lastFocusedElement = document.activeElement;
    elements.editId.value = task.id;
    elements.editTitle.value = task.title;
    elements.editPriority.value = task.priority;
    elements.editDueDate.value = toPersianDate(task.dueDate);
    elements.editCategory.value = task.category || "uncategorized";

    if (typeof elements.editDialog.showModal === "function") {
        elements.editDialog.showModal();
        elements.editTitle.focus();
    } else {
        showMessage("مرورگر از پنجره ویرایش پشتیبانی نمی‌کند.", "error");
    }
}

function closeEditDialog() {
    if (elements.editDialog.open) elements.editDialog.close();
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
        lastFocusedElement.focus();
    }
}

function saveEditedTask(event) {
    event.preventDefault();

    const taskId = elements.editId.value;
    const task = tasks.find(item => item.id === taskId);
    if (!task) {
        closeEditDialog();
        return;
    }

    const title = elements.editTitle.value.trim().replace(/\s+/g, " ");
    const priority = elements.editPriority.value;
    const dueDate = readPersianDateInput(elements.editDueDate);
    const category = elements.editCategory.value;

    if (!title) {
        showMessage("عنوان وظیفه نمی‌تواند خالی باشد.", "error");
        elements.editTitle.focus();
        return;
    }
    if (title.length > 120) {
        showMessage("عنوان وظیفه نباید بیشتر از ۱۲۰ نویسه باشد.", "error");
        elements.editTitle.focus();
        return;
    }
    if (tasks.some(item => item.id !== taskId && normalizeTitle(item.title) === normalizeTitle(title))) {
        showMessage("وظیفه دیگری با این عنوان وجود دارد.", "error");
        elements.editTitle.focus();
        return;
    }
    if (!Object.hasOwn(PRIORITIES, priority) || !Object.hasOwn(CATEGORIES, category) || dueDate === false) {
        showMessage("اطلاعات واردشده معتبر نیست؛ تاریخ را به شمسی وارد کن.", "error");
        if (dueDate === false) elements.editDueDate.focus();
        return;
    }

    const previous = { title: task.title, priority: task.priority, dueDate: task.dueDate, category: task.category || "uncategorized" };
    Object.assign(task, { title, priority, dueDate, category });

    if (!saveTasks()) {
        Object.assign(task, previous);
        return;
    }

    closeEditDialog();
    showMessage("تغییرات وظیفه ذخیره شد.");
    renderTasks();
}

/* ---------- پشتیبان‌گیری و بازیابی ---------- */

const BACKUP_FORMAT = "rooznegar-backup";
const BACKUP_VERSION = 2;
const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

function showBackupMessage(message, type = "success") {
    elements.backupMessage.textContent = message;
    elements.backupMessage.className = `backup-message ${type}`;
}

function exportBackup() {
    if (!storageAvailable || !dataIntegritySafe) {
        showBackupMessage("ساختار داده‌ها برای تهیه پشتیبان مطمئن نیست؛ ابتدا باید اطلاعات بررسی شوند.", "error");
        return;
    }

    const backup = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        tasks,
        deletedTasks: trashTasks
    };

    try {
        const backupText = JSON.stringify(backup);
        const blob = new Blob([backupText], { type: "application/json;charset=utf-8" });
        if (blob.size > MAX_BACKUP_BYTES) {
            showBackupMessage("حجم پشتیبان از سقف ۵ مگابایت بیشتر است؛ برای جلوگیری از ساخت فایلی که قابل بازیابی نیست، خروجی متوقف شد.", "error");
            return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const date = getLocalDateString();
        link.href = url;
        link.download = `rooznegar-backup-${date}.json`;
        link.hidden = true;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        showBackupMessage(`پشتیبان شامل ${tasks.length.toLocaleString("fa-IR")} وظیفه فعال و ${trashTasks.length.toLocaleString("fa-IR")} مورد حذف‌شده آماده شد.`, "success");
    } catch (error) {
        console.error("خطا در تهیه پشتیبان:", error);
        showBackupMessage("ساخت فایل پشتیبان انجام نشد. دوباره تلاش کن.", "error");
    }
}

function exportRawStorageSnapshot() {
    const keys = [STATE_KEY, STORAGE_KEY, TRASH_KEY, NOTIFIED_KEY];
    try {
        const entries = {};
        keys.forEach(key => {
            const value = localStorage.getItem(key);
            if (value !== null) entries[key] = value;
        });
        if (!Object.keys(entries).length) {
            showBackupMessage("داده خامی برای دریافت پیدا نشد.", "error");
            return;
        }
        const snapshot = {
            format: "rooznegar-raw-storage-snapshot",
            version: 1,
            exportedAt: new Date().toISOString(),
            note: "این فایل نسخه خام مقادیر ذخیره‌شده است و فایل پشتیبان معمولی برای واردکردن مستقیم نیست.",
            entries
        };
        const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `rooznegar-raw-snapshot-${getLocalDateString()}.json`;
        link.hidden = true;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        showBackupMessage("نسخه خام ذخیره‌شده دریافت شد؛ این فایل برای بازیابی یا بررسی فنی است، نه ورود مستقیم به برنامه.", "success");
    } catch (error) {
        console.error("دریافت نسخه خام ناموفق بود:", error);
        showBackupMessage("خواندن داده خام از حافظه مرورگر ممکن نشد.", "error");
    }
}

function validateBackup(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("ساختار فایل پشتیبان معتبر نیست.");
    }
    if (data.format !== BACKUP_FORMAT || ![1, 2].includes(data.version) || !Array.isArray(data.tasks)) {
        throw new Error("این فایل، پشتیبان معتبر روزنگار یا نسخه پشتیبانی‌شده‌ای نیست.");
    }
    if (data.version === 2 && data.deletedTasks !== undefined && !Array.isArray(data.deletedTasks)) {
        throw new Error("ساختار سطل زباله در فایل پشتیبان معتبر نیست.");
    }
    if (data.tasks.length > 10000) {
        throw new Error("تعداد وظایف در فایل بیش از حد مجاز است.");
    }

    const ids = new Set();
    const titles = new Set();
    const importedTasks = [];
    const trashRecords = data.version >= 2 ? (data.deletedTasks || []) : [];
    if (trashRecords.length > 1000) {
        throw new Error("تعداد موارد سطل زباله بیشتر از سقف مجاز (۱۰۰۰ مورد) است.");
    }

    data.tasks.forEach((record, index) => {
        if (!record || typeof record !== "object" || Array.isArray(record)) {
            throw new Error(`اطلاعات وظیفه شماره ${index + 1} معتبر نیست.`);
        }
        if (typeof record.id !== "string" || !record.id.trim() || record.id.trim().length > 128 || ids.has(record.id.trim())) {
            throw new Error(`شناسه وظیفه شماره ${index + 1} خالی یا تکراری است.`);
        }
        if (typeof record.title !== "string" || !record.title.trim() || record.title.trim().length > 120) {
            throw new Error(`عنوان وظیفه شماره ${index + 1} معتبر نیست.`);
        }
        const legacyV1 = data.version === 1;
        const importedPriority = record.priority === undefined && legacyV1 ? "medium" : record.priority;
        const importedCompleted = record.completed === undefined && legacyV1 ? false : record.completed;
        const importedDueDate = record.dueDate === undefined && legacyV1 ? null : record.dueDate;
        const importedCreatedAt = record.createdAt === undefined && legacyV1 ? new Date().toISOString() : record.createdAt;
        if (!Object.hasOwn(PRIORITIES, importedPriority)) {
            throw new Error(`اولویت وظیفه شماره ${index + 1} معتبر نیست.`);
        }
        if (typeof importedCompleted !== "boolean") {
            throw new Error(`وضعیت وظیفه شماره ${index + 1} معتبر نیست.`);
        }
        if (record.category !== undefined && !Object.hasOwn(CATEGORIES, record.category)) {
            throw new Error(`دسته‌بندی وظیفه شماره ${index + 1} معتبر نیست.`);
        }
        if (importedDueDate !== null && !isValidDateString(importedDueDate)) {
            throw new Error(`تاریخ مهلت وظیفه شماره ${index + 1} معتبر نیست.`);
        }
        if (typeof importedCreatedAt !== "string" || Number.isNaN(new Date(importedCreatedAt).getTime())) {
            throw new Error(`تاریخ ثبت وظیفه شماره ${index + 1} معتبر نیست.`);
        }

        const cleanTitle = record.title.trim().replace(/\s+/g, " ");
        const normalized = normalizeTitle(cleanTitle);
        if (titles.has(normalized)) {
            throw new Error("در فایل پشتیبان عنوان‌های تکراری وجود دارد.");
        }

        ids.add(record.id.trim());
        titles.add(normalized);
        if (record.note !== undefined && (typeof record.note !== "string" || record.note.length > 1000)) {
            throw new Error(`یادداشت وظیفه شماره ${index + 1} معتبر نیست.`);
        }
        if (record.subtasks !== undefined && (!Array.isArray(record.subtasks) || record.subtasks.length > 50)) {
            throw new Error(`فهرست زیر‌وظیفه‌های شماره ${index + 1} معتبر نیست.`);
        }
        const subtaskIds = new Set();
        const cleanSubtasks = (record.subtasks || []).map((subtask, subIndex) => {
            if (!subtask || typeof subtask !== "object" || Array.isArray(subtask) ||
                typeof subtask.id !== "string" || !subtask.id.trim() || subtask.id.trim().length > 128 || subtaskIds.has(subtask.id.trim()) ||
                typeof subtask.title !== "string" || !subtask.title.trim() || subtask.title.trim().length > 80 ||
                typeof subtask.completed !== "boolean") {
                throw new Error(`زیر‌وظیفه شماره ${subIndex + 1} در وظیفه ${index + 1} معتبر نیست.`);
            }
            subtaskIds.add(subtask.id.trim());
            return { id: subtask.id.trim(), title: subtask.title.trim().replace(/\s+/g, " "), completed: subtask.completed };
        });

        importedTasks.push({
            id: record.id.trim(),
            title: cleanTitle,
            completed: importedCompleted,
            priority: importedPriority,
            category: record.category || "uncategorized",
            dueDate: importedDueDate,
            note: record.note || "",
            subtasks: cleanSubtasks,
            createdAt: importedCreatedAt
        });
    });

    const importedTrash = [];
    const trashIds = new Set(ids);
    trashRecords.forEach((record, index) => {
        if (!record || typeof record !== "object" || Array.isArray(record) ||
            typeof record.id !== "string" || !record.id.trim() || trashIds.has(record.id.trim()) ||
            typeof record.deletedAt !== "string" || Number.isNaN(new Date(record.deletedAt).getTime()) ||
            typeof record.createdAt !== "string" || Number.isNaN(new Date(record.createdAt).getTime()) ||
            record.id.trim().length > 128 ||
            typeof record.title !== "string" || !record.title.trim() || record.title.trim().length > 120 ||
            !Object.hasOwn(PRIORITIES, record.priority) || typeof record.completed !== "boolean" ||
            (record.dueDate !== null && !isValidDateString(record.dueDate)) ||
            (record.category !== undefined && !Object.hasOwn(CATEGORIES, record.category)) ||
            (record.note !== undefined && (typeof record.note !== "string" || record.note.length > 1000)) ||
            (record.subtasks !== undefined && (!Array.isArray(record.subtasks) || record.subtasks.length > 50))) {
            throw new Error(`اطلاعات مورد حذف‌شده شماره ${index + 1} معتبر نیست.`);
        }
        if (record.subtasks) {
            const subIds = new Set();
            record.subtasks.forEach((subtask, subIndex) => {
                if (!subtask || typeof subtask !== "object" || Array.isArray(subtask) ||
                    typeof subtask.id !== "string" || !subtask.id.trim() || subtask.id.trim().length > 128 || subIds.has(subtask.id.trim()) ||
                    typeof subtask.title !== "string" || !subtask.title.trim() || subtask.title.trim().length > 80 ||
                    typeof subtask.completed !== "boolean") {
                    throw new Error(`زیر‌وظیفه شماره ${subIndex + 1} در مورد حذف‌شده ${index + 1} معتبر نیست.`);
                }
                subIds.add(subtask.id.trim());
            });
        }
        trashIds.add(record.id.trim());
        const normalized = normalizeTask(record, index);
        if (!normalized) throw new Error(`وظیفه حذف‌شده شماره ${index + 1} معتبر نیست.`);
        normalized.deletedAt = record.deletedAt;
        importedTrash.push(normalized);
    });
    return { tasks: importedTasks, deletedTasks: importedTrash };
}

async function importBackup(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
        if (!storageWritable || !storageAvailable) {
            throw new Error("ذخیره‌سازی فعلی قابل اطمینان نیست؛ برای محافظت از اطلاعات، بازیابی متوقف شد.");
        }
        if (file.size > MAX_BACKUP_BYTES) {
            throw new Error("حجم فایل بیشتر از حد مجاز (۵ مگابایت) است.");
        }
        const text = await file.text();
        let parsed;
        try {
            parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
        } catch {
            throw new Error("محتوای فایل JSON معتبر نیست.");
        }

        const importedData = validateBackup(parsed);
        const importedTasks = importedData.tasks;
        const importedTrash = importedData.deletedTasks;
        const confirmed = window.confirm(
            `این فایل شامل ${importedTasks.length.toLocaleString("fa-IR")} وظیفه فعال و ${importedTrash.length.toLocaleString("fa-IR")} مورد در سطل زباله است.\n` +
            `با ادامه، فهرست فعلی (${tasks.length.toLocaleString("fa-IR")} وظیفه و ${trashTasks.length.toLocaleString("fa-IR")} مورد سطل زباله) جایگزین می‌شود.\n` +
            "پیشنهاد می‌شود قبل از ادامه، از اطلاعات فعلی خروجی بگیری. ادامه می‌دهی؟"
        );
        if (!confirmed) {
            showBackupMessage("بازیابی لغو شد؛ اطلاعات فعلی تغییری نکرد.");
            return;
        }

        const previousTasks = tasks;
        const previousTrash = [...trashTasks];
        const previousSelection = new Set(selectedTaskIds);
        tasks = importedTasks;
        trashTasks = importedTrash;
        selectedTaskIds.clear();
        if (!saveTasks()) {
            tasks = previousTasks;
            trashTasks = previousTrash;
            previousSelection.forEach(id => selectedTaskIds.add(id));
            throw new Error("ذخیره اطلاعات بازیابی‌شده ناموفق بود؛ فهرست قبلی در برنامه حفظ شد.");
        }

        currentFilter = "all";
        currentPage = 1;
        searchQuery = "";
        elements.searchInput.value = "";
        elements.categoryFilter.value = "all";
        elements.sortSelect.value = "newest";
        renderTasks();
        renderTrash();
        showBackupMessage(`بازیابی موفق بود؛ ${tasks.length.toLocaleString("fa-IR")} وظیفه و ${trashTasks.length.toLocaleString("fa-IR")} مورد حذف‌شده وارد شد.`, "success");
    } catch (error) {
        console.error("خطا در بازیابی پشتیبان:", error);
        showBackupMessage(error.message || "بازیابی فایل انجام نشد.", "error");
    } finally {
        elements.backupFile.value = "";
    }
}

/* ---------- امکانات یکپارچه: سطل زباله، تقویم و اعلان ---------- */

function loadTrash() {
    try {
        let parsed;
        if (usingUnifiedStorage) {
            parsed = unifiedTrashRaw;
            if (parsed === null) return [];
        } else {
            const raw = localStorage.getItem(TRASH_KEY);
            // فقط نبود کلید به معنی سطل زباله خالی است؛ رشته خالی داده خراب محسوب می‌شود.
            if (raw === null) return [];
            parsed = JSON.parse(raw);
        }
        if (!Array.isArray(parsed)) {
            storageWritable = false;
            dataIntegritySafe = false;
            showMessage("ساختار سطل زباله معتبر نیست؛ برای محافظت از داده‌ها، ذخیره تغییرات غیرفعال شد.", "error");
            return [];
        }

        const normalized = [];
        // شناسه‌های سطل زباله باید با وظایف فعال نیز یکتا باشند؛
        // در غیر این صورت بازیابی یا عملیات شناسه‌محور می‌تواند مورد اشتباهی را هدف بگیرد.
        const usedIds = new Set(tasks.map(task => task.id));
        let invalidRecords = false;

        parsed.forEach((item, index) => {
            const originalId = item && (typeof item.id === "string" || typeof item.id === "number")
                ? String(item.id).trim()
                : "";
            if (hasLossyTaskData(item)) invalidRecords = true;
            const task = normalizeTask(item, index);
            const validDeletedAt = typeof item?.deletedAt === "string" &&
                !Number.isNaN(new Date(item.deletedAt).getTime());

            if (!task || !validDeletedAt || !originalId || usedIds.has(task.id)) {
                invalidRecords = true;
                return;
            }

            usedIds.add(task.id);
            task.deletedAt = item.deletedAt;
            normalized.push(task);
        });

        if (invalidRecords || parsed.length > 1000) {
            // داده خام در LocalStorage حفظ می‌شود؛ تا بررسی دستی، هیچ ذخیره‌ای مجاز نیست.
            storageWritable = false;
            dataIntegritySafe = false;
            showMessage("بخشی از اطلاعات سطل زباله نامعتبر یا بیش از حد مجاز است؛ برای جلوگیری از حذف ناخواسته، ذخیره تغییرات غیرفعال شد.", "error");
        }

        return normalized;
    } catch (error) {
        // در صورت خرابی یا غیرقابل‌خواندن بودن داده‌ها، از بازنویسی آن‌ها جلوگیری کن.
        storageWritable = false;
        dataIntegritySafe = false;
        console.error("خواندن سطل زباله ناموفق بود:", error);
        showMessage("خواندن سطل زباله ممکن نشد؛ برای محافظت از داده‌های قبلی، ذخیره تغییرات غیرفعال شد.", "error");
        return [];
    }
}

function moveTasksToTrash(items) {
    if (trashTasks.length + items.length > 1000) {
        showMessage("سطل زباله به سقف ۱۰۰۰ مورد می‌رسد؛ ابتدا چند مورد را بازیابی یا برای همیشه حذف کن. هیچ وظیفه‌ای حذف نشد.", "error");
        return false;
    }
    const now = new Date().toISOString();
    const moved = items.map(task => ({ ...task, deletedAt: now }));
    trashTasks = [...moved, ...trashTasks];
    return true;
}

function deleteTask(taskId) {
    const task = tasks.find(item => item.id === taskId);
    if (!task) return;
    if (!window.confirm(`وظیفه «${task.title}» به سطل زباله منتقل شود؟`)) return;
    const previousTasks = tasks;
    const previousTrash = [...trashTasks];
    if (!moveTasksToTrash([task])) return;
    tasks = tasks.filter(item => item.id !== taskId);
    if (!saveTasks()) { tasks = previousTasks; trashTasks = previousTrash; return; }
    selectedTaskIds.delete(taskId);
    showMessage("وظیفه به سطل زباله منتقل شد؛ امکان بازیابی آن وجود دارد.");
    renderTasks(); renderTrash(); renderCalendar();
}

function deleteSelectedTasks() {
    const ids = new Set(selectedTaskIds);
    const selected = tasks.filter(task => ids.has(task.id));
    if (!selected.length) return;
    if (!window.confirm(`${selected.length.toLocaleString("fa-IR")} وظیفه به سطل زباله منتقل شوند؟`)) return;
    const previousTasks = tasks; const previousTrash = [...trashTasks];
    if (!moveTasksToTrash(selected)) return;
    tasks = tasks.filter(task => !ids.has(task.id));
    if (!saveTasks()) { tasks = previousTasks; trashTasks = previousTrash; return; }
    selectedTaskIds.clear(); showMessage("وظایف انتخاب‌شده به سطل زباله منتقل شدند.");
    renderTasks(); renderTrash(); renderCalendar();
}

function clearAllTasks() {
    if (!tasks.length) return;
    if (!window.confirm(`تمام ${tasks.length.toLocaleString("fa-IR")} وظیفه به سطل زباله منتقل شوند؟`)) return;
    const previousTasks = tasks;
    const previousTrash = [...trashTasks];
    const previousPage = currentPage;
    if (!moveTasksToTrash(tasks)) return;
    tasks = [];
    currentPage = 1;
    if (!saveTasks()) { tasks = previousTasks; trashTasks = previousTrash; currentPage = previousPage; return; }
    selectedTaskIds.clear();
    showMessage("همه وظایف به سطل زباله منتقل شدند."); renderTasks(); renderTrash(); renderCalendar();
}

function renderTrash() {
    const list = document.querySelector("#trash-list");
    const count = document.querySelector("#trash-count");
    const emptyButton = document.querySelector("#empty-trash");
    const restoreAllButton = document.querySelector("#restore-all-trash");
    if (!list || !count || !emptyButton || !restoreAllButton) return;
    count.textContent = trashTasks.length.toLocaleString("fa-IR");
    emptyButton.disabled = !storageWritable || trashTasks.length === 0;
    restoreAllButton.disabled = !storageWritable || trashTasks.length === 0;
    list.replaceChildren();
    if (!trashTasks.length) {
        list.append(createElement("li", "trash-empty", "سطل زباله خالی است.")); return;
    }
    trashTasks.forEach(task => {
        const li = createElement("li", "trash-item");
        const info = createElement("div", "trash-item-info");
        info.append(createElement("strong", "", task.title));
        info.append(createElement("small", "", `حذف‌شده در ${formatDateTime(task.deletedAt)}`));
        const actions = createElement("div", "trash-item-actions");
        const restore = createElement("button", "button button-quiet", "بازیابی");
        restore.type = "button"; restore.disabled = !storageWritable;
        restore.addEventListener("click", () => restoreTask(task.id));
        const permanent = createElement("button", "button button-quiet button-danger", "حذف دائمی");
        permanent.type = "button"; permanent.disabled = !storageWritable;
        permanent.addEventListener("click", () => permanentlyDeleteTask(task.id));
        actions.append(restore, permanent); li.append(info, actions); list.append(li);
    });
}

function restoreTask(taskId) {
    const task = trashTasks.find(item => item.id === taskId); if (!task) return;
    if (tasks.length >= 10000) {
        showMessage("ظرفیت وظایف فعال تکمیل است؛ ابتدا یک وظیفه را حذف یا بایگانی کن.", "error");
        return;
    }
    if (tasks.some(item => normalizeTitle(item.title) === normalizeTitle(task.title))) {
        showMessage("وظیفه‌ای با همین عنوان در فهرست فعال وجود دارد؛ ابتدا عنوان یکی از آن‌ها را تغییر بده.", "error"); return;
    }
    const oldTasks = tasks; const oldTrash = [...trashTasks]; const oldPage = currentPage;
    const restored = { ...task }; delete restored.deletedAt;
    tasks = [restored, ...tasks]; trashTasks = trashTasks.filter(item => item.id !== taskId); currentPage = 1;
    if (!saveTasks()) { tasks = oldTasks; trashTasks = oldTrash; currentPage = oldPage; return; }
    showMessage("وظیفه با موفقیت بازیابی شد."); renderTasks(); renderTrash(); renderCalendar();
}

function restoreAllTrash() {
    if (!trashTasks.length) return;
    const activeTitles = new Set(tasks.map(task => normalizeTitle(task.title)));
    const restorable = [];
    let skipped = 0;
    trashTasks.forEach(task => {
        const key = normalizeTitle(task.title);
        if (activeTitles.has(key)) { skipped++; return; }
        activeTitles.add(key);
        const restored = { ...task };
        delete restored.deletedAt;
        restorable.push(restored);
    });
    if (!restorable.length) {
        showMessage("همه موارد سطل زباله با وظایف فعال عنوان تکراری دارند و قابل بازیابی نیستند.", "error");
        return;
    }
    if (tasks.length + restorable.length > 10000) {
        showMessage("بازیابی همه موارد از سقف ۱۰٬۰۰۰ وظیفه فعال عبور می‌کند؛ تعدادی از موارد را جداگانه حذف کن.", "error");
        return;
    }
    if (!window.confirm(`${restorable.length.toLocaleString("fa-IR")} وظیفه بازیابی شود؟${skipped ? `\n${skipped.toLocaleString("fa-IR")} مورد به‌دلیل عنوان تکراری نادیده گرفته می‌شود.` : ""}`)) return;
    const oldTasks = tasks;
    const oldTrash = [...trashTasks];
    const oldPage = currentPage;
    const restoredIds = new Set(restorable.map(task => task.id));
    tasks = [...restorable, ...tasks];
    currentPage = 1;
    trashTasks = trashTasks.filter(task => !restoredIds.has(task.id));
    if (!saveTasks()) { tasks = oldTasks; trashTasks = oldTrash; currentPage = oldPage; return; }
    showMessage(`${restorable.length.toLocaleString("fa-IR")} وظیفه بازیابی شد${skipped ? `؛ ${skipped.toLocaleString("fa-IR")} مورد به‌دلیل عنوان تکراری باقی ماند` : ""}.`);
    renderTasks(); renderTrash(); renderCalendar();
}

function permanentlyDeleteTask(taskId) {
    const task = trashTasks.find(item => item.id === taskId); if (!task) return;
    if (!window.confirm(`«${task.title}» برای همیشه حذف شود؟ این کار قابل بازگشت نیست.`)) return;
    const previous = [...trashTasks]; trashTasks = trashTasks.filter(item => item.id !== taskId);
    if (!saveTasks()) { trashTasks = previous; return; }
    showMessage("وظیفه برای همیشه حذف شد."); renderTrash();
}

function emptyTrash() {
    if (!trashTasks.length) return;
    if (!window.confirm(`هر ${trashTasks.length.toLocaleString("fa-IR")} مورد سطل زباله برای همیشه حذف شود؟`)) return;
    const previous = trashTasks; trashTasks = [];
    if (!saveTasks()) { trashTasks = previous; return; }
    showMessage("سطل زباله خالی شد."); renderTrash();
}

function persianParts(date) {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date);
    const get = type => Number(parts.find(part => part.type === type)?.value);
    return { year: get("year"), month: get("month"), day: get("day") };
}
function samePersianMonth(a, b) { const x = persianParts(a), y = persianParts(b); return x.year === y.year && x.month === y.month; }
function persianMonthName(date) {
    const parts = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { month: "long", year: "numeric" }).formatToParts(date);
    const values = Object.fromEntries(parts.filter(part => part.type !== "literal").map(part => [part.type, part.value]));
    return `${values.month} ${values.year}`;
}
function persianDateLabel(date) {
    const parts = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
    }).formatToParts(date);
    const values = Object.fromEntries(parts.filter(part => part.type !== "literal").map(part => [part.type, part.value]));
    return `${values.weekday} ${values.day} ${values.month} ${values.year}`;
}

function dateKey(date) { return getLocalDateString(date); }

function shiftDateKey(value, days) {
    const date = new Date(`${value}T12:00:00`);
    if (Number.isNaN(date.getTime())) return null;
    date.setDate(date.getDate() + days);
    return dateKey(date);
}

function handleCalendarArrowKey(event, currentKey, onMove) {
    const offsets = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -7, ArrowDown: 7 };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const nextKey = shiftDateKey(currentKey, offset);
    if (nextKey) onMove(nextKey);
}

// انتخاب‌گر تاریخ شمسی مستقل برای فرم افزودن و ویرایش وظیفه
const datePickerStates = new Map();
function shiftPersianMonth(date, delta) {
    const current = new Date(date);
    const day = persianParts(current).day;
    current.setDate(current.getDate() + (15 - day) + (delta < 0 ? -32 : 32));
    return current;
}
function renderDatePicker(inputId, restoreFocus = null) {
    const input = document.getElementById(inputId);
    const popover = document.querySelector(`[data-date-popover="${inputId}"]`);
    if (!input || !popover) return;
    const state = datePickerStates.get(inputId);
    const month = state.cursor;
    const today = new Date();
    const selectedValue = toGregorianDate(input.value);
    const selectedKey = typeof selectedValue === "string" ? selectedValue : "";
    let first = new Date(month.getFullYear(), month.getMonth(), month.getDate());
    while (true) { const prev = new Date(first); prev.setDate(first.getDate() - 1); if (!samePersianMonth(prev, month)) break; first = prev; }
    let last = new Date(first);
    while (true) { const next = new Date(last); next.setDate(last.getDate() + 1); if (!samePersianMonth(next, month)) break; last = next; }

    const header = createElement("div", "date-picker-header");
    const previous = createElement("button", "date-picker-month-button", "‹"); previous.type = "button"; previous.dataset.datePickerNav = "previous"; previous.setAttribute("aria-label", "ماه قبل");
    const next = createElement("button", "date-picker-month-button", "›"); next.type = "button"; next.dataset.datePickerNav = "next"; next.setAttribute("aria-label", "ماه بعد");
    const monthLabel = createElement("strong", "", persianMonthName(month));
    monthLabel.id = `date-picker-month-${inputId}`;
    header.append(previous, monthLabel, next);
    popover.setAttribute("role", "group");
    popover.setAttribute("aria-labelledby", monthLabel.id);
    previous.addEventListener("click", () => { state.cursor = shiftPersianMonth(state.cursor, -1); renderDatePicker(inputId, "previous"); });
    next.addEventListener("click", () => { state.cursor = shiftPersianMonth(state.cursor, 1); renderDatePicker(inputId, "next"); });

    const shortcuts = createElement("div", "date-picker-shortcuts");
    const addShortcut = (label, offset) => {
        const button = createElement("button", "date-picker-shortcut", label); button.type = "button";
        button.addEventListener("click", () => {
            const date = new Date(); date.setDate(date.getDate() + offset);
            input.value = toPersianDate(dateKey(date)); input.dispatchEvent(new Event("change", { bubbles: true })); closeDatePicker(inputId); input.focus();
        });
        shortcuts.append(button);
    };
    addShortcut("امروز", 0); addShortcut("فردا", 1); addShortcut("یک هفته بعد", 7);
    const weekdays = createElement("div", "date-picker-weekdays");
    ["ش", "ی", "د", "س", "چ", "پ", "ج"].forEach(day => weekdays.append(createElement("span", "", day)));
    const grid = createElement("div", "date-picker-grid");
    const offset = (first.getDay() + 1) % 7;
    for (let i = 0; i < offset; i++) grid.append(createElement("span", "date-picker-blank"));
    for (let date = new Date(first); date <= last; date.setDate(date.getDate() + 1)) {
        const key = dateKey(date); const button = createElement("button", "date-picker-day", new Intl.NumberFormat("fa-IR").format(persianParts(date).day));
        button.type = "button";
        button.dataset.dateKey = key;
        button.setAttribute("aria-label", persianDateLabel(date));
        button.setAttribute("aria-pressed", String(key === selectedKey));
        const initialFocusKey = selectedKey && samePersianMonth(new Date(`${selectedKey}T12:00:00`), month)
            ? selectedKey
            : (samePersianMonth(today, month) ? dateKey(today) : dateKey(first));
        button.tabIndex = key === initialFocusKey ? 0 : -1;
        if (key === dateKey(today)) { button.classList.add("is-today"); button.setAttribute("aria-current", "date"); }
        if (key === selectedKey) button.classList.add("is-selected");
        button.addEventListener("click", () => { input.value = toPersianDate(key); input.dispatchEvent(new Event("change", { bubbles: true })); closeDatePicker(inputId); input.focus(); });
        button.addEventListener("keydown", event => handleCalendarArrowKey(event, key, nextKey => {
            const nextDate = new Date(`${nextKey}T12:00:00`);
            if (!samePersianMonth(nextDate, state.cursor)) state.cursor = nextDate;
            renderDatePicker(inputId, nextKey);
        }));
        grid.append(button);
    }
    const footer = createElement("div", "date-picker-footer");
    const clear = createElement("button", "date-picker-clear", "حذف مهلت"); clear.type = "button";
    clear.addEventListener("click", () => { input.value = ""; input.dispatchEvent(new Event("change", { bubbles: true })); closeDatePicker(inputId); input.focus(); });
    footer.append(clear);
    popover.replaceChildren(header, shortcuts, weekdays, grid, footer);
    if (restoreFocus === "previous" || restoreFocus === "next") {
        popover.querySelector(`[data-date-picker-nav="${restoreFocus}"]`)?.focus({ preventScroll: true });
    } else if (restoreFocus) {
        popover.querySelector(`[data-date-key="${restoreFocus}"]`)?.focus({ preventScroll: true });
    }
}
function openDatePicker(inputId) {
    const input = document.getElementById(inputId);
    const popover = document.querySelector(`[data-date-popover="${inputId}"]`);
    if (!input || !popover) return;
    document.querySelectorAll(".date-picker-popover:not([hidden])").forEach(panel => {
        panel.hidden = true;
        document.querySelector(`[data-date-picker="${panel.dataset.datePopover}"]`)?.setAttribute("aria-expanded", "false");
    });
    const parsed = toGregorianDate(input.value);
    const cursor = typeof parsed === "string" ? new Date(`${parsed}T12:00:00`) : new Date();
    datePickerStates.set(inputId, { cursor });
    renderDatePicker(inputId); popover.hidden = false;
    document.querySelector(`[data-date-picker="${inputId}"]`)?.setAttribute("aria-expanded", "true");
}
function closeDatePicker(inputId) {
    const popover = document.querySelector(`[data-date-popover="${inputId}"]`);
    if (popover) popover.hidden = true;
    document.querySelector(`[data-date-picker="${inputId}"]`)?.setAttribute("aria-expanded", "false");
}

function renderCalendar(restoreDateKey = null) {
    const grid = document.querySelector("#calendar-grid"); if (!grid) return;
    const label = document.querySelector("#calendar-month-label");
    const selectedLabel = document.querySelector("#calendar-selected-label");
    const dayList = document.querySelector("#calendar-day-tasks");
    const tasksByDate = new Map();
    tasks.forEach(task => {
        if (!task.dueDate) return;
        if (!tasksByDate.has(task.dueDate)) tasksByDate.set(task.dueDate, []);
        tasksByDate.get(task.dueDate).push(task);
    });
    let first = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), calendarCursor.getDate());
    while (true) { const prev = new Date(first); prev.setDate(first.getDate() - 1); if (!samePersianMonth(prev, calendarCursor)) break; first = prev; }
    let last = new Date(first);
    while (true) { const next = new Date(last); next.setDate(last.getDate() + 1); if (!samePersianMonth(next, calendarCursor)) break; last = next; }
    label.textContent = persianMonthName(calendarCursor);
    grid.replaceChildren();
    const offset = (first.getDay() + 1) % 7; // هفته از شنبه آغاز می‌شود.
    for (let i = 0; i < offset; i++) grid.append(createElement("span", "calendar-blank"));
    for (let date = new Date(first); date <= last; date.setDate(date.getDate() + 1)) {
        const key = dateKey(date); const dayTasks = tasksByDate.get(key) || [];
        const button = createElement("button", "calendar-day", new Intl.NumberFormat("fa-IR").format(persianParts(date).day));
        button.type = "button";
        button.dataset.dateKey = key;
        button.setAttribute("aria-label", `${persianDateLabel(date)}، ${dayTasks.length.toLocaleString("fa-IR")} وظیفه`);
        button.setAttribute("aria-pressed", String(key === calendarSelectedDate));
        const initialFocusKey = calendarSelectedDate && samePersianMonth(new Date(`${calendarSelectedDate}T12:00:00`), calendarCursor)
            ? calendarSelectedDate
            : (samePersianMonth(new Date(), calendarCursor) ? dateKey(new Date()) : dateKey(first));
        button.tabIndex = key === initialFocusKey ? 0 : -1;
        if (key === getLocalDateString()) {
            button.classList.add("is-today");
            button.setAttribute("aria-current", "date");
        }
        if (key === calendarSelectedDate) button.classList.add("is-selected");
        if (dayTasks.length) { button.classList.add("has-tasks"); button.append(createElement("span", "calendar-day-count", String(dayTasks.length))); }
        button.addEventListener("click", () => { calendarSelectedDate = key; renderCalendar(key); });
        button.addEventListener("keydown", event => handleCalendarArrowKey(event, key, nextKey => {
            const nextDate = new Date(`${nextKey}T12:00:00`);
            if (!samePersianMonth(nextDate, calendarCursor)) calendarCursor = nextDate;
            calendarSelectedDate = nextKey;
            renderCalendar(nextKey);
        }));
        grid.append(button);
    }
    const selected = new Date(`${calendarSelectedDate}T12:00:00`);
    selectedLabel.textContent = persianDateLabel(selected);
    dayList.replaceChildren();
    const matching = tasksByDate.get(calendarSelectedDate) || [];
    if (!matching.length) dayList.append(createElement("li", "calendar-no-tasks", "برای این روز وظیفه‌ای با مهلت ثبت نشده است."));
    matching.slice(0, 50).forEach(task => {
        const li = createElement("li", "calendar-task");
        li.append(createElement("span", "", task.title), createElement("small", task.completed ? "calendar-completed" : "", task.completed ? "انجام‌شده" : `اولویت ${PRIORITY_LABELS[task.priority]}`));
        dayList.append(li);
    });
    if (matching.length > 50) {
        dayList.appendChild(createElement("li", "calendar-no-tasks", `۵۰ مورد از ${matching.length.toLocaleString("fa-IR")} وظیفه نمایش داده شد؛ برای دیدن بقیه از جست‌وجوی فهرست استفاده کن.`));
    }
    if (restoreDateKey) grid.querySelector(`[data-date-key="${restoreDateKey}"]`)?.focus({ preventScroll: true });
}

function shiftCalendarMonth(delta) {
    // تقویم بر پایه ماه شمسی است؛ جابه‌جایی یک ماه میلادی در مرزهای
    // ماه‌های شمسی گاهی همان ماه یا ماه اشتباه را انتخاب می‌کرد.
    const current = new Date(calendarCursor);
    const currentPersianDay = persianParts(current).day;
    current.setDate(current.getDate() + (15 - currentPersianDay) + (delta < 0 ? -32 : 32));
    calendarCursor = current;
    calendarSelectedDate = dateKey(current);
    renderCalendar();
}

function notifyDueTasks() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    let sent = {};
    try { sent = JSON.parse(localStorage.getItem(NOTIFIED_KEY) || "{}"); } catch { sent = {}; }
    if (!sent || typeof sent !== "object" || Array.isArray(sent)) sent = {};
    const today = getLocalDateString();
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = getLocalDateString(tomorrowDate);
    const dueSoonTasks = tasks.filter(task => !task.completed &&
        (task.dueDate === today || task.dueDate === tomorrow));

    // سابقه اعلان فقط برای موعدهای امروز و فردا لازم است؛ کلیدهای قدیمی
    // (موعد گذشته، وظیفه تکمیل‌شده یا حذف‌شده) را نگه ندار تا LocalStorage رشد نکند.
    const currentKeys = new Set(dueSoonTasks.map(task => `${task.id}:${task.dueDate}`));
    Object.keys(sent).forEach(key => {
        if (!currentKeys.has(key)) delete sent[key];
    });

    dueSoonTasks.forEach(task => {
        const key = `${task.id}:${task.dueDate}`;
        if (sent[key] === today) return;
        const when = task.dueDate === today ? "امروز" : "فردا";
        try {
            new Notification(`یادآوری روزنگار: ${when}`, {
                body: `مهلت «${task.title}» ${when} است.`,
                tag: key
            });
            sent[key] = today;
        } catch (error) {
            console.warn("ارسال اعلان ناموفق بود:", error);
        }
    });
    try { localStorage.setItem(NOTIFIED_KEY, JSON.stringify(sent)); } catch { /* اعلان‌ها بدون ثبت سابقه هم کار می‌کنند. */ }
}

async function enableNotifications() {
    const status = document.querySelector("#notification-status");
    const message = document.querySelector("#notification-message");
    if (!("Notification" in window)) { message.textContent = "این مرورگر از اعلان‌های استاندارد پشتیبانی نمی‌کند."; message.className = "backup-message error"; return; }
    if (!window.isSecureContext) { message.textContent = "برای فعال‌سازی اعلان‌ها، سایت باید روی HTTPS یا localhost اجرا شود."; message.className = "backup-message error"; return; }
    try {
        const permission = await Notification.requestPermission();
        if (permission === "granted") {
            status.textContent = "فعال"; status.classList.add("is-enabled");
            message.textContent = "اعلان‌ها فعال شدند. تا وقتی روزنگار باز باشد، موعدهای امروز و فردا بررسی می‌شوند."; message.className = "backup-message success";
            notifyDueTasks();
            if (!notificationTimer) notificationTimer = window.setInterval(notifyDueTasks, 60000);
        } else {
            status.textContent = permission === "denied" ? "مسدودشده" : "غیرفعال";
            message.textContent = "اجازه اعلان داده نشد. می‌توانی بعداً از تنظیمات مرورگر آن را تغییر بدهی."; message.className = "backup-message error";
        }
    } catch (error) { message.textContent = "درخواست اجازه اعلان انجام نشد."; message.className = "backup-message error"; }
}

/* ---------- به‌روزرسانی خودکار وضعیت وابسته به تاریخ ---------- */

function updateTodayLabel() {
    elements.todayDate.textContent = persianDateLabel(new Date());
}

function refreshDateDependentUI() {
    const today = getLocalDateString();
    if (today !== lastRenderedDate) {
        lastRenderedDate = today;
        updateTodayLabel();
        // آمار، برچسب امروز، موعدها و نشانگرهای تقویم با تغییر روز تازه می‌شوند.
        renderTasks();
    }
}

/* ---------- رویدادها ---------- */

normalizePersianDateInput(elements.taskDueDate);
normalizePersianDateInput(elements.editDueDate);
document.querySelectorAll("[data-date-picker]").forEach(button => {
    const inputId = button.dataset.datePicker;
    button.addEventListener("click", () => {
        const panel = document.querySelector(`[data-date-popover="${inputId}"]`);
        if (panel && !panel.hidden) closeDatePicker(inputId); else openDatePicker(inputId);
    });
});
document.addEventListener("pointerdown", event => {
    if (event.target.closest(".date-picker-control")) return;
    document.querySelectorAll(".date-picker-popover:not([hidden])").forEach(panel => closeDatePicker(panel.dataset.datePopover));
});
document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    document.querySelectorAll(".date-picker-popover:not([hidden])").forEach(panel => {
        const inputId = panel.dataset.datePopover;
        const focusWasInside = panel.contains(event.target);
        closeDatePicker(inputId);
        if (focusWasInside) document.querySelector(`[data-date-picker="${inputId}"]`)?.focus({ preventScroll: true });
    });
});

elements.taskForm.addEventListener("submit", addTask);

elements.searchInput.addEventListener("input", () => {
    searchQuery = elements.searchInput.value;
    currentPage = 1;
    selectedTaskIds.clear();
    renderTasks();
});

elements.clearSearch.addEventListener("click", () => {
    elements.searchInput.value = "";
    searchQuery = "";
    currentPage = 1;
    selectedTaskIds.clear();
    renderTasks();
    elements.searchInput.focus();
});

elements.filterButtons.forEach(button => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;
        currentPage = 1;
        selectedTaskIds.clear();
        renderTasks();
    });
});

elements.sortSelect.addEventListener("change", () => { currentPage = 1; renderTasks(); });
elements.previousPage.addEventListener("click", () => { currentPage = Math.max(1, currentPage - 1); renderTasks(); });
elements.nextPage.addEventListener("click", () => { currentPage += 1; renderTasks(); });
elements.categoryFilter.addEventListener("change", () => {
    currentPage = 1;
    selectedTaskIds.clear();
    renderTasks();
});
elements.clearAll.addEventListener("click", clearAllTasks);
elements.selectAllVisible.addEventListener("change", toggleSelectAllVisible);
elements.deleteSelected.addEventListener("click", deleteSelectedTasks);
elements.editForm.addEventListener("submit", saveEditedTask);
elements.closeEdit.addEventListener("click", closeEditDialog);
elements.cancelEdit.addEventListener("click", closeEditDialog);
elements.exportBackup.addEventListener("click", exportBackup);
elements.exportRawData.addEventListener("click", exportRawStorageSnapshot);
elements.importBackup.addEventListener("click", () => elements.backupFile.click());
elements.backupFile.addEventListener("change", importBackup);
document.querySelector("#empty-trash").addEventListener("click", emptyTrash);
document.querySelector("#restore-all-trash").addEventListener("click", restoreAllTrash);
document.querySelector("#calendar-prev").addEventListener("click", () => shiftCalendarMonth(-1));
document.querySelector("#calendar-next").addEventListener("click", () => shiftCalendarMonth(1));
document.querySelector("#enable-notifications").addEventListener("click", enableNotifications);

// اگر صفحه هنگام تغییر روز باز بماند یا پس از مدتی دوباره فعال شود،
// وضعیت موعدها بدون نیاز به کلیک کاربر تازه می‌شود.
window.addEventListener("focus", refreshDateDependentUI);
window.addEventListener("pagehide", flushPendingNoteSaves);

// جلوگیری از بازنویسی تغییرات تب دیگر: پس از تغییر مخزن در تب دیگر،
// این تب تا بارگذاری مجدد فقط‌خواندنی می‌شود.
window.addEventListener("storage", event => {
    const relevantKeys = [STATE_KEY, STORAGE_KEY, TRASH_KEY];
    if (event.key !== null && !relevantKeys.includes(event.key)) return;

    storageWritable = false;
    disableStorageActions();
    elements.importBackup.disabled = true;
    elements.editDialog.querySelector("button[type=submit]").disabled = true;
    showMessage("اطلاعات روزنگار در تب دیگری تغییر کرده است. برای جلوگیری از بازنویسی تغییرات جدید، این تب فقط‌خواندنی شد؛ صفحه را تازه‌سازی کن تا آخرین اطلاعات بارگذاری شود.", "error");
});
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshDateDependentUI();
});

elements.editDialog.addEventListener("click", event => {
    if (event.target === elements.editDialog) closeEditDialog();
});

/* ---------- شروع برنامه ---------- */

function initializeApp() {
    tasks = loadTasks();
    trashTasks = loadTrash();
    updateTodayLabel();

    // تاریخ گذشته نیز مجاز است؛ اعتبارسنجی فقط قالب واقعی تاریخ را بررسی می‌کند.
    renderTasks();
    renderTrash();
    renderCalendar();
    lastRenderedDate = getLocalDateString();
    if (!dateRefreshTimer) dateRefreshTimer = window.setInterval(refreshDateDependentUI, 60000);
    if ("Notification" in window && Notification.permission === "granted") {
        const status = document.querySelector("#notification-status");
        status.textContent = "فعال"; status.classList.add("is-enabled");
        notifyDueTasks();
        if (!notificationTimer) notificationTimer = window.setInterval(notifyDueTasks, 60000);
    }

    if (!storageWritable) {
        disableStorageActions();
        elements.taskForm.querySelector("button[type=submit]").disabled = true;
        elements.clearAll.disabled = true;
        elements.editDialog.querySelector("button[type=submit]").disabled = true;
        elements.importBackup.disabled = true;
    }
    if (!storageAvailable || !dataIntegritySafe) elements.exportBackup.disabled = true;
    elements.exportRawData.hidden = dataIntegritySafe;

    if (!storageAvailable) {
        console.warn("ذخیره‌سازی مرورگر در دسترس نیست یا داده‌ها قابل خواندن نیستند.");
    }
}

initializeApp();

// کش پوسته برنامه برای اجرای آفلاین پس از نخستین بازدید موفق.
// ثبت Service Worker فقط در مبدأهای امن (HTTPS و localhost) امکان‌پذیر است.
if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js", { scope: "./" })
            .catch(error => console.warn("ثبت قابلیت آفلاین روزنگار انجام نشد:", error));
    }, { once: true });
}
