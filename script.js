/**
 * OkJson Pro - App Logic
 * Pure Vanilla JS
 */

// --- Global State ---
const state = {
    currentJson: null,
    isDark: true, // Default to Dark
    accent: 'blue',
    mode: 'code',
    indentSize: 4,
    isErrorActive: false // Track if we are in "Error Correction Mode"
};

// ... (omitted shared logic) ...

// --- Theme Systems ---
function setupTheme() {
    const savedTheme = localStorage.getItem('theme');
    // Light mode only if explicitly set
    if (savedTheme === 'light') {
        document.documentElement.setAttribute('data-theme', 'light');
        state.isDark = false;
    } else {
        // Default to dark (no attribute needed if :root is dark, or explicit dark)
        document.documentElement.setAttribute('data-theme', 'dark');
        state.isDark = true;
    }
    updateThemeIcon();
}

function toggleTheme() {
    state.isDark = !state.isDark;
    const theme = state.isDark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    updateThemeIcon();
}

// --- DOM Elements ---
const elements = {
    input: document.getElementById('json-input'),
    backdrop: document.getElementById('input-backdrop'),
    highlights: document.getElementById('input-highlights'),

    outputViewer: document.getElementById('output-viewer'),
    treeViewer: document.getElementById('tree-viewer'),
    inputLineNumbers: document.getElementById('input-line-numbers'),
    inputInfo: document.getElementById('input-info'),
    outputInfo: document.getElementById('output-info'),
    spinner: document.getElementById('loading-spinner'),
    errorToast: document.getElementById('error-toast'),
    errorMessage: document.getElementById('error-message'),

    // Toolbar Buttons (Now in Header)
    formatBtn: document.getElementById('format-btn'),
    minifyBtn: document.getElementById('minify-btn'),
    validateBtn: document.getElementById('validate-btn'),
    treeViewBtn: document.getElementById('tree-view-btn'),
    sortBtn: document.getElementById('sort-btn'),

    // Panel Buttons
    copyBtn: document.getElementById('copy-btn'),
    clearBtn: document.getElementById('clear-btn'),
    downloadBtn: document.getElementById('download-btn'),
    pasteBtn: document.getElementById('paste-btn'),
    fileUpload: document.getElementById('file-upload'),

    // Theme
    themeToggle: document.getElementById('theme-toggle'),

    // Search
    searchInput: document.getElementById('search-input'),
    searchNext: document.getElementById('search-next'),
    searchPrev: document.getElementById('search-prev')
};

// --- Event Listeners ---
document.addEventListener('DOMContentLoaded', init);

function init() {
    setupTheme();
    setupEventListeners();
    setupHotkeys();

    // Initial Focus
    elements.input.focus();
}

function setupEventListeners() {
    // Input Handling
    elements.input.addEventListener('input', debounce(handleInput, 300));
    elements.input.addEventListener('scroll', syncScroll);
    elements.input.addEventListener('paste', handlePaste);

    // Toolbar Actions
    elements.formatBtn.addEventListener('click', () => processJson('format'));
    elements.minifyBtn.addEventListener('click', () => processJson('minify'));
    elements.validateBtn.addEventListener('click', validateJson);
    elements.treeViewBtn.addEventListener('click', toggleViewMode);
    if (elements.sortBtn) elements.sortBtn.addEventListener('click', sortJson);

    // Panel Actions
    elements.copyBtn.addEventListener('click', copyToClipboard);
    elements.clearBtn.addEventListener('click', clearAll);
    elements.pasteBtn.addEventListener('click', pasteFromClipboard);
    elements.downloadBtn.addEventListener('click', downloadJson);
    elements.fileUpload.addEventListener('change', handleFileUpload);

    // Theme Only
    elements.themeToggle.addEventListener('click', toggleTheme);

    // Search
    elements.searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') searchText(true);
    });
    elements.searchNext.addEventListener('click', () => searchText(true));
    elements.searchPrev.addEventListener('click', () => searchText(false));
}

function setupHotkeys() {
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey) {
            switch (e.key) {
                case 'Enter':
                    e.preventDefault();
                    processJson('format');
                    break;
                case 'm':
                    e.preventDefault();
                    processJson('minify');
                    break;
                case 'l':
                    e.preventDefault();
                    clearAll();
                    break;
            }
        }
    });
}

// --- Core Logic ---

async function handleInput() {
    updateLineNumbers();

    const text = elements.input.value;

    // 1. Basic Backdrop Sync (Default)
    // We do this first so if there is NO error, it clears any old marks
    if (elements.highlights) {
        elements.highlights.innerHTML = text
            .replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))
            .replace(/\n$/, '\n\n');
    }

    elements.inputInfo.textContent = `${text.length} chars`;

    if (text.trim() === '') {
        elements.outputViewer.innerHTML = '';
        elements.treeViewer.innerHTML = '';
        hideError();
        return;
    }

    // 2. Sticky Validation
    // If user previously had an error, keep checking until it's fixed
    if (state.isErrorActive) {
        try {
            JSON.parse(text);
            // It's fixed!
            hideError();
            // Optional: Auto-format once fixed? Maybe too intrusive.
        } catch (e) {
            // Still broken, update the highlight position
            showError(e);
        }
    } else {
        // If not in error mode, silently check to start fresh if they pasted something valid?
        // Actually, if they paste valid JSON, we might as well know, but let's stick to explicit actions or sticky error only.
        try {
            JSON.parse(text);
            hideError(); // Just in case
        } catch (e) { /* ignore */ }
    }
}

function handlePaste(e) {
    setTimeout(() => {
        handleInput();
        processJson('format');
    }, 10);
}

function processJson(action) {
    const raw = elements.input.value;
    if (!raw.trim()) return showToast('Input is empty', 'warning');

    showSpinner(true);

    setTimeout(() => {
        try {
            let parsed;
            try {
                parsed = JSON.parse(raw);
                hideError(); // Valid!
            } catch (e) {
                // Try Auto-Repair
                const repaired = repairJson(raw);
                if (repaired && repaired !== raw) {
                    try {
                        parsed = JSON.parse(repaired);
                        showToast('Auto-corrected JSON issues', 'success');
                        showError(e); // Still show where input is wrong
                    } catch (e2) {
                        throw e; // Original Error
                    }
                } else {
                    throw e;
                }
            }

            state.currentJson = parsed;

            let output = '';

            if (action === 'format') {
                output = JSON.stringify(parsed, null, state.indentSize);
            } else if (action === 'minify') {
                output = JSON.stringify(parsed);
            }

            renderHighlighted(output);
            elements.outputInfo.textContent = `Valid JSON • ${getObjectSize(parsed)} items`;

        } catch (e) {
            showError(e);
            elements.outputInfo.textContent = 'Invalid JSON';
        } finally {
            showSpinner(false);
        }
    }, 50);
}

function repairJson(jsonStr) {
    let repaired = jsonStr;
    // Regex replacements for fixing common JSON issues
    repaired = repaired.replace(/'/g, '"'); // Single -> Dual quotes
    repaired = repaired.replace(/,\s*([\]}])/g, '$1'); // Trailing commas
    repaired = repaired.replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":'); // Unquoted keys
    return repaired;
}

function sortJson() {
    if (!state.currentJson) return;
    const sorted = sortObject(state.currentJson);
    state.currentJson = sorted;
    const output = JSON.stringify(sorted, null, state.indentSize);
    renderHighlighted(output);
    elements.input.value = output; // Update input too
    handleInput();
    showToast('Keys sorted alphabetically', 'success');
}

function sortObject(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(sortObject);

    return Object.keys(obj).sort().reduce((result, key) => {
        result[key] = sortObject(obj[key]);
        return result;
    }, {});
}

function validateJson() {
    const raw = elements.input.value;
    try {
        JSON.parse(raw);
        showToast('Valid JSON!', 'success');
        hideError();
    } catch (e) {
        showError(e);
    }
}

function renderHighlighted(jsonString) {
    if (state.mode === 'tree') {
        renderTree(state.currentJson);
        return;
    }

    const html = jsonString.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g, function (match) {
            let cls = 'number';
            if (/^"/.test(match)) {
                if (/:$/.test(match)) {
                    cls = 'key';
                    return `<span class="${cls}">${match.slice(0, -1)}</span>:`;
                } else {
                    cls = 'string';
                }
            } else if (/true|false/.test(match)) {
                cls = 'boolean';
            } else if (/null/.test(match)) {
                cls = 'null';
            }
            return `<span class="${cls}">${match}</span>`;
        });

    elements.outputViewer.innerHTML = html;
    elements.outputViewer.classList.remove('hidden');
    elements.treeViewer.classList.add('hidden');
}

// --- Tree View Logic ---
function toggleViewMode() {
    state.mode = state.mode === 'code' ? 'tree' : 'code';
    elements.treeViewBtn.classList.toggle('active', state.mode === 'tree');

    if (state.currentJson) {
        if (state.mode === 'tree') {
            renderTree(state.currentJson);
        } else {
            const output = JSON.stringify(state.currentJson, null, state.indentSize);
            renderHighlighted(output);
        }
    }
}

function renderTree(json) {
    elements.outputViewer.classList.add('hidden');
    elements.treeViewer.classList.remove('hidden');
    elements.treeViewer.innerHTML = '';

    const tree = buildTree(json);
    elements.treeViewer.appendChild(tree);
}

function buildTree(item) {
    if (item === null) return createLeaf('null', 'null');
    if (typeof item === 'boolean') return createLeaf(item, 'boolean');
    if (typeof item === 'number') return createLeaf(item, 'number');
    if (typeof item === 'string') return createLeaf(`"${item}"`, 'string');

    const isArray = Array.isArray(item);
    const container = document.createElement('div');
    container.className = 'tree-item collapsible expanded';

    const opening = document.createElement('div');
    opening.className = 'key-wrapper';

    const arrow = document.createElement('span');
    arrow.className = 'arrow';

    const label = document.createElement('span');
    label.className = 'key';
    label.textContent = isArray ? `Array [${item.length}]` : 'Object';
    label.style.color = '#888';

    opening.appendChild(arrow);
    opening.appendChild(label);

    opening.onclick = (e) => {
        e.stopPropagation();
        container.classList.toggle('expanded');
        childrenContainer.classList.toggle('hidden');
    };

    const childrenContainer = document.createElement('div');
    childrenContainer.className = 'children';

    Object.keys(item).forEach(key => {
        const childWrapper = document.createElement('div');
        childWrapper.className = 'tree-row';
        childWrapper.style.paddingLeft = '20px';

        const keySpan = document.createElement('span');
        keySpan.className = 'key';
        keySpan.textContent = `"${key}": `;

        const childNode = buildTree(item[key]);

        childWrapper.appendChild(keySpan);
        childWrapper.appendChild(childNode);
        childrenContainer.appendChild(childWrapper);
    });

    container.appendChild(opening);
    container.appendChild(childrenContainer);

    return container;
}

function createLeaf(val, type) {
    const span = document.createElement('span');
    span.className = type;
    span.textContent = val;
    return span;
}


// --- Helper Utils ---

function updateLineNumbers() {
    const lines = elements.input.value.split('\n').length;
    elements.inputLineNumbers.innerHTML = Array(lines).fill(0).map((_, i) => `<div>${i + 1}</div>`).join('');
}

function syncScroll() {
    const scrollTop = elements.input.scrollTop;
    elements.inputLineNumbers.scrollTop = scrollTop;
    if (elements.backdrop) elements.backdrop.scrollTop = scrollTop;
}

function debounce(func, wait) {
    let timeout;
    return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

function getObjectSize(obj) {
    if (obj === null) return 0;
    if (Array.isArray(obj)) return obj.length;
    if (typeof obj === 'object') return Object.keys(obj).length;
    return 1;
}

function showError(error) {
    state.isErrorActive = true; // Enable sticky error mode

    const msg = error.message;
    const match = msg.match(/position (\d+)/);
    let lineNum = 1;
    let col = '?';

    if (match) {
        const pos = parseInt(match[1]);
        const textUpToError = elements.input.value.substring(0, pos);
        const lines = textUpToError.split('\n');
        lineNum = lines.length;
        col = lines[lines.length - 1].length + 1;

        const allLines = elements.input.value.split('\n');
        let highlightedHtml = '';
        allLines.forEach((lineText, idx) => {
            const escaped = lineText.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'));
            if (idx + 1 === lineNum) {
                highlightedHtml += `<mark>${escaped || ' '}</mark>\n`;
            } else {
                highlightedHtml += `${escaped}\n`;
            }
        });
        if (elements.highlights) elements.highlights.innerHTML = highlightedHtml;

        elements.errorMessage.innerHTML = `${msg}<br><strong>Line: ${lineNum}, Column: ${col}</strong>`;
    } else {
        elements.errorMessage.textContent = msg;
    }

    elements.errorToast.classList.remove('hidden');
    // NO TIMEOUT - Persistent Error
}

function hideError() {
    state.isErrorActive = false; // Disable sticky error mode
    elements.errorToast.classList.add('hidden');
    if (elements.highlights) {
        elements.highlights.innerHTML = elements.input.value
            .replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'));
    }
}

function showToast(msg, type = 'info') {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `
        <div class="toast-icon" style="background:${type === 'success' ? '#10b981' : '#3b82f6'}">i</div>
        <div class="toast-content">
            <div class="toast-title">${msg}</div>
        </div>
    `;
    document.getElementById('toast-container').appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

function showSpinner(show) {
    if (show) elements.spinner.classList.remove('hidden');
    else elements.spinner.classList.add('hidden');
}

// --- Features ---
function copyToClipboard() {
    const text = elements.outputViewer.textContent || elements.input.value;
    navigator.clipboard.writeText(text).then(() => showToast('Copied to clipboard', 'success'));
}

async function pasteFromClipboard() {
    try {
        const text = await navigator.clipboard.readText();
        elements.input.value = text;
        handleInput();
        processJson('format');
        showToast('Pasted from clipboard', 'success');
    } catch (err) {
        showToast('Failed to paste', 'error');
    }
}

function clearAll() {
    elements.input.value = '';
    elements.outputViewer.innerHTML = '';
    elements.treeViewer.innerHTML = '';
    if (elements.highlights) elements.highlights.innerHTML = '';
    handleInput();
}

function downloadJson() {
    if (!state.currentJson) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state.currentJson, null, state.indentSize));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "data.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
}

function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        elements.input.value = event.target.result;
        handleInput();
        processJson('format');
    };
    reader.readAsText(file);
}

// --- Theme Systems ---
function setupTheme() {
    const savedTheme = localStorage.getItem('theme');
    // Light mode only if explicitly set
    if (savedTheme === 'light') {
        document.documentElement.setAttribute('data-theme', 'light');
        state.isDark = false;
    } else {
        // Default to dark
        document.documentElement.setAttribute('data-theme', 'dark');
        state.isDark = true;
    }
    updateThemeIcon();
}

function toggleTheme() {
    state.isDark = !state.isDark;
    const theme = state.isDark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    updateThemeIcon();
}

function updateThemeIcon() {
    const svg = elements.themeToggle.querySelector('svg');
    if (state.isDark) {
        // Moon
        svg.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
        svg.setAttribute('fill', 'currentColor');
    } else {
        // Sun
        svg.innerHTML = '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
        svg.setAttribute('fill', 'none');
    }
}

// Search
let searchMatches = [];

function searchText(next) {
    const query = elements.searchInput.value.trim().toLowerCase();
    if (!query) return;

    const spans = elements.outputViewer.querySelectorAll('span');
    let matchCount = 0;

    spans.forEach(s => s.classList.remove('highlight', 'current'));

    spans.forEach(s => {
        if (s.textContent.toLowerCase().includes(query)) {
            s.classList.add('highlight');
            matchCount++;
        }
    });

    if (matchCount > 0) {
        showToast(`Found ${matchCount} matches`, 'success');
    } else {
        showToast('No matches found', 'warning');
    }
}
