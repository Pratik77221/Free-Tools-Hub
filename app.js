/* =============================================
   BG Remover — App Logic
   All processing is 100% local in the browser.
   ============================================= */

import { removeBackground } from '@imgly/background-removal';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

// ---------- DOM refs ----------
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const imageGrid = document.getElementById('imageGrid');
const emptyState = document.getElementById('emptyState');
const progressSection = document.getElementById('progressSection');
const progressText = document.getElementById('progressText');
const progressPercent = document.getElementById('progressPercent');
const progressBar = document.getElementById('progressBar');
const processBtn = document.getElementById('processBtn');
const downloadBtn = document.getElementById('downloadBtn');
const clearBtn = document.getElementById('clearBtn');
const modelOverlay = document.getElementById('modelOverlay');

// ---------- State ----------
let images = [];      // { id, file, name, originalUrl, processedBlob, status }
let isProcessing = false;
let processed = 0;

// ---------- Helpers ----------
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

function updateButtons() {
    const hasImages = images.length > 0;
    const hasProcessed = images.some(i => i.status === 'done');
    const hasPending = images.some(i => i.status === 'pending');

    clearBtn.disabled = !hasImages || isProcessing;
    processBtn.disabled = !hasPending || isProcessing;
    downloadBtn.disabled = !hasProcessed || isProcessing;
}

function updateProgress() {
    const total = images.length;
    processed = images.filter(i => i.status === 'done' || i.status === 'error').length;
    const pct = total === 0 ? 0 : Math.round((processed / total) * 100);

    progressText.textContent = `${processed} / ${total} processed`;
    progressPercent.textContent = `${pct}%`;
    progressBar.style.width = `${pct}%`;
}

function toggleEmptyState() {
    emptyState.classList.toggle('hidden', images.length > 0);
}

// ---------- Card rendering ----------
function createCard(img) {
    const card = document.createElement('div');
    card.className = 'image-card';
    card.id = `card-${img.id}`;

    card.innerHTML = `
    <div class="image-card-preview" id="preview-${img.id}">
      <img src="${img.originalUrl}" alt="${img.name}" />
      <div class="image-card-overlay" id="overlay-${img.id}">
        <div class="spinner"></div>
      </div>
    </div>
    <div class="image-card-info">
      <span class="image-card-name" title="${img.name}">${img.name}</span>
      <span class="status-badge pending" id="badge-${img.id}">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="5"/></svg>
      </span>
    </div>
  `;

    imageGrid.appendChild(card);
}

function setCardStatus(img, status) {
    img.status = status;
    const badge = document.getElementById(`badge-${img.id}`);
    const overlay = document.getElementById(`overlay-${img.id}`);

    badge.className = `status-badge ${status}`;

    if (status === 'processing') {
        badge.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>`;
        overlay.classList.add('active');
    } else if (status === 'done') {
        badge.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
        overlay.classList.remove('active');
    } else if (status === 'error') {
        badge.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
        overlay.classList.remove('active');
    }
}

function showProcessedImage(img) {
    const preview = document.getElementById(`preview-${img.id}`);
    preview.classList.add('transparent-bg');
    const imgEl = preview.querySelector('img');
    imgEl.src = URL.createObjectURL(img.processedBlob);
}

// ---------- File handling ----------
function addFiles(files) {
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const newFiles = Array.from(files).filter(f => validTypes.includes(f.type));
    if (newFiles.length === 0) return;

    newFiles.forEach(file => {
        const img = {
            id: uid(),
            file,
            name: file.name,
            originalUrl: URL.createObjectURL(file),
            processedBlob: null,
            status: 'pending',
        };
        images.push(img);
        createCard(img);
    });

    toggleEmptyState();
    updateButtons();
}

// ---------- Drag & Drop ----------
dropZone.addEventListener('dragenter', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', e => { e.preventDefault(); dropZone.classList.remove('drag-over'); });
dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    addFiles(e.dataTransfer.files);
});

fileInput.addEventListener('change', () => {
    addFiles(fileInput.files);
    fileInput.value = '';
});

// ---------- Process button ----------
processBtn.addEventListener('click', async () => {
    if (isProcessing) return;

    const pending = images.filter(i => i.status === 'pending');
    if (pending.length === 0) return;

    isProcessing = true;
    updateButtons();

    progressSection.classList.remove('hidden');
    updateProgress();

    const mode = document.querySelector('input[name="spriteMode"]:checked').value;

    try {
        const zip = new JSZip();

        if (mode === 'generate') {
            const cols = parseInt(document.getElementById('genCols').value, 10) || 5;
            const space = parseInt(document.getElementById('genSpace').value, 10) || 0;

            // Load all pending images
            const loadedImages = await Promise.all(pending.map(img => new Promise((resolve, reject) => {
                const imgEl = new Image();
                imgEl.onload = () => resolve({ img: imgEl, name: img.name });
                imgEl.onerror = () => reject(new Error('Failed to load ' + img.name));
                imgEl.src = img.originalUrl;
            })));

            // Find max width and height for a grid cell
            let cellW = 0; let cellH = 0;
            loadedImages.forEach(item => {
                if (item.img.width > cellW) cellW = item.img.width;
                if (item.img.height > cellH) cellH = item.img.height;
            });

            const rows = Math.ceil(loadedImages.length / cols);
            const totalW = (cols * cellW) + ((cols - 1) * space);
            const totalH = (rows * cellH) + ((rows - 1) * space);

            const canvas = document.createElement('canvas');
            canvas.width = totalW;
            canvas.height = totalH;
            const ctx = canvas.getContext('2d');

            loadedImages.forEach((item, index) => {
                const r = Math.floor(index / cols);
                const c = index % cols;
                const x = c * (cellW + space);
                const y = r * (cellH + space);
                // Draw centered in cell
                const dx = x + (cellW - item.img.width) / 2;
                const dy = y + (cellH - item.img.height) / 2;
                ctx.drawImage(item.img, dx, dy);

                // update visual card
                const pImg = pending[index];
                pImg.status = 'done';
                setCardStatus(pImg, 'done');
                processed++;
                updateProgress();
            });

            const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
            zip.file('spritesheet.png', blob);

        } else {
            // Extract mode
            const extW = parseInt(document.getElementById('extW').value, 10) || 32;
            const extH = parseInt(document.getElementById('extH').value, 10) || 32;

            for (let i = 0; i < pending.length; i++) {
                const pImg = pending[i];
                setCardStatus(pImg, 'processing');

                const imgEl = new Image();
                await new Promise((res, rej) => {
                    imgEl.onload = res;
                    imgEl.onerror = rej;
                    imgEl.src = pImg.originalUrl;
                });

                const cols = Math.floor(imgEl.width / extW);
                const rows = Math.floor(imgEl.height / extH);

                const canvas = document.createElement('canvas');
                canvas.width = extW;
                canvas.height = extH;
                const ctx = canvas.getContext('2d');

                const baseName = pImg.name.replace(/\.[^/.]+$/, '');

                for (let r = 0; r < rows; r++) {
                    for (let c = 0; c < cols; c++) {
                        ctx.clearRect(0, 0, extW, extH);
                        ctx.drawImage(imgEl, c * extW, r * extH, extW, extH, 0, 0, extW, extH);
                        const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
                        zip.file(`${baseName}_sprite_${r}_${c}.png`, blob);
                    }
                }

                pImg.status = 'done';
                setCardStatus(pImg, 'done');
                processed++;
                updateProgress();
            }
        }

        // Auto download the ZIP after processing
        const content = await zip.generateAsync({ type: 'blob' });
        saveAs(content, mode === 'generate' ? 'spritesheet.zip' : 'extracted_sprites.zip');

    } catch (err) {
        console.error('Sprite Sheet Error:', err);
        alert('An error occurred during Sprite Sheet processing.');
    }

    isProcessing = false;
    updateButtons();
});

// ---------- Download ZIP ----------
downloadBtn.addEventListener('click', async () => {
    alert("Result was already downloaded automatically! Clear and process again to redownload.");
});

// ---------- Clear ----------
clearBtn.addEventListener('click', () => {
    if (isProcessing) return;

    // Revoke all object URLs
    images.forEach(img => {
        URL.revokeObjectURL(img.originalUrl);
    });

    images = [];
    processed = 0;
    imageGrid.innerHTML = '';
    progressSection.classList.add('hidden');
    progressBar.style.width = '0%';
    progressText.textContent = '0 / 0 processed';
    progressPercent.textContent = '0%';

    toggleEmptyState();
    updateButtons();
});

// ---------- Init ----------
toggleEmptyState();
updateButtons();
