/* =============================================
   BG Remover — App Logic
   All processing is 100% local in the browser.
   ============================================= */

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
const formatSelect = document.getElementById('formatSelect');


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

    const originalSizeMB = (img.file.size / 1024 / 1024).toFixed(2);
    const originalSizeStr = originalSizeMB > 0.1 ? originalSizeMB + ' MB' : (img.file.size / 1024).toFixed(1) + ' KB';

    card.innerHTML = `
    <div class="image-card-preview" id="preview-${img.id}">
      <img src="${img.originalUrl}" alt="${img.name}" />
      <div class="image-card-overlay" id="overlay-${img.id}">
        <div class="spinner"></div>
      </div>
    </div>
    <div class="image-card-info">
      <div class="image-card-details">
        <span class="image-card-name" title="${img.name}">${img.name}</span>
        <span class="image-card-size" id="size-${img.id}">${originalSizeStr}</span>
      </div>
      <div class="image-card-actions">
        <button class="btn-icon hidden" id="dl-${img.id}" title="Download">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        </button>
        <span class="status-badge pending" id="badge-${img.id}">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="5"/></svg>
        </span>
      </div>
    </div>
  `;

    imageGrid.appendChild(card);

    const dlBtn = document.getElementById(`dl-${img.id}`);
    dlBtn.addEventListener('click', () => {
        if (img.processedBlob) {
            const baseName = img.name.replace(/\.[^/.]+$/, '');
            const targetFormat = formatSelect.value;
            let ext = targetFormat;
            if (targetFormat === 'jpeg') ext = 'jpg';
            saveAs(img.processedBlob, `${baseName}_converted.${ext}`);
        }
    });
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
    const imgEl = preview.querySelector('img');
    imgEl.src = URL.createObjectURL(img.processedBlob);

    const sizeSpan = document.getElementById(`size-${img.id}`);
    if (sizeSpan && img.processedBlob) {
        const originalSizeMB = (img.file.size / 1024 / 1024).toFixed(2);
        const originalSizeStr = originalSizeMB > 0.1 ? originalSizeMB + ' MB' : (img.file.size / 1024).toFixed(1) + ' KB';

        const newSizeMB = (img.processedBlob.size / 1024 / 1024).toFixed(2);
        const newSizeStr = newSizeMB > 0.1 ? newSizeMB + ' MB' : (img.processedBlob.size / 1024).toFixed(1) + ' KB';

        sizeSpan.innerHTML = `<span class="size-old">${originalSizeStr}</span> &rarr; <span class="size-new">${newSizeStr}</span>`;
    }

    const dlBtn = document.getElementById(`dl-${img.id}`);
    if (dlBtn) {
        dlBtn.classList.remove('hidden');
    }
}

// ---------- File handling ----------
function addFiles(files) {
    const newFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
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

function convertImageToBlob(file, targetFormat) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);

        img.onload = () => {
            URL.revokeObjectURL(url);

            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');

            // Fill background with white for formats that don't support transparency
            if (targetFormat === 'jpeg') {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }

            ctx.drawImage(img, 0, 0);

            canvas.toBlob(
                (blob) => {
                    if (blob) resolve(blob);
                    else reject(new Error('Canvas toBlob failed'));
                },
                `image/${targetFormat}`,
                0.9 // Quality for formats that support it (JPEG, WEBP)
            );
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Failed to load image for conversion'));
        };

        img.src = url;
    });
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
    isProcessing = true;
    updateButtons();

    progressSection.classList.remove('hidden');
    updateProgress();

    const pending = images.filter(i => i.status === 'pending');
    const targetFormat = formatSelect.value;
    for (const img of pending) {
        setCardStatus(img, 'processing');

        try {
            const blob = await convertImageToBlob(img.file, targetFormat);

            img.processedBlob = blob;
            setCardStatus(img, 'done');
            showProcessedImage(img);
        } catch (err) {
            console.error(`Error processing ${img.name}:`, err);
            setCardStatus(img, 'error');
        }

        updateProgress();
        updateButtons();
    }

    isProcessing = false;
    updateButtons();
});

// ---------- Download ZIP ----------
downloadBtn.addEventListener('click', async () => {
    const doneImages = images.filter(i => i.status === 'done');
    if (doneImages.length === 0) return;

    downloadBtn.disabled = true;

    try {
        const zip = new JSZip();
        for (const img of doneImages) {
            const baseName = img.name.replace(/\.[^/.]+$/, '');
            const targetFormat = formatSelect.value;
            let ext = targetFormat;
            if (targetFormat === 'jpeg') ext = 'jpg';
            zip.file(`${baseName}_converted.${ext}`, img.processedBlob);
        }

        const content = await zip.generateAsync({ type: 'blob' });
        saveAs(content, 'converted_images.zip');
    } catch (err) {
        console.error('Error creating ZIP:', err);
        alert('Failed to create ZIP. Check console for details.');
    }

    downloadBtn.disabled = false;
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
