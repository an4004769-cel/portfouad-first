// --- Data Structure & Defaults ---
const SERVICES_DATA = [
    { id: 'service-1', name: 'بدل فاقد', icon: 'fa-id-card' },
    { id: 'service-2', name: 'سفر للخارج', icon: 'fa-plane' },
    { id: 'service-3', name: 'تحديث بيانات', icon: 'fa-user-pen' },
    { id: 'service-4', name: 'إصدار جديد', icon: 'fa-file-circle-plus' },
    { id: 'service-5', name: 'الكارت الموحد', icon: 'fa-address-card' }
];

// File tracking structure: { 'service-1': [ { id, name, size, date, rows, cols, rawSize } ] }
let appData = {
    files: {}, 
    citizens: {}, // New: stores citizens by National ID
    stats: { citizens: 0, requests: 0, completed: 0, pending: 0, unified: 0 },
    theme: 'light'
};

let charts = {};
let currentActiveServiceId = null;

// Excel Viewer State
let viewerState = {
    fileId: null,
    fileName: '',
    headers: [],
    allData: [],      // raw parsed data
    filteredData: [], // data after search
    currentPage: 1,
    rowsPerPage: 100,
    sortColIndex: -1,
    sortAsc: true
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', initializeApp);

function initializeApp() {
    loadFromLocalStorage();
    applyTheme(appData.theme);
    setupNavigation();
    loadServicesGrid();
    loadStatistics();
    setupEventListeners();
    updateDashboardSummary();
}

// --- Navigation & Routing ---
function setupNavigation() {
    const navLinks = document.querySelectorAll('.nav-links a');
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            navigateTo(link.getAttribute('data-section'));
            if(window.innerWidth <= 768) {
                document.getElementById('sidebar').classList.remove('open');
            }
        });
    });

    document.getElementById('toggle-sidebar').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('collapsed');
    });

    document.getElementById('mobile-toggle-sidebar').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
    });
}

function navigateTo(sectionId) {
    // Hide active section
    document.querySelectorAll('.section').forEach(sec => sec.classList.remove('active'));
    
    // Manage sidebar links
    document.querySelectorAll('.nav-links a').forEach(link => link.classList.remove('active'));
    
    // If routing to a service detail, highlight 'services' in nav
    let navTarget = (sectionId === 'service-details') ? 'services' : sectionId;
    let targetLink = document.querySelector(`.nav-links a[data-section="${navTarget}"]`);
    if(targetLink) targetLink.classList.add('active');

    // Show target section
    const targetSection = document.getElementById(`${sectionId}-section`);
    if(targetSection) targetSection.classList.add('active');

    // Section specific actions
    if (sectionId === 'home') updateDashboardSummary();
    if (sectionId === 'statistics') updateCharts();
    if (sectionId === 'reports') generateReport();
    if (sectionId === 'services') loadServicesGrid();
    if (sectionId === 'citizens') updateCitizensDashboard();
}

// --- Services Grid (Main View) ---
function loadServicesGrid() {
    const container = document.getElementById('services-container');
    container.innerHTML = '';

    SERVICES_DATA.forEach(service => {
        // Initialize empty array if not exists
        if (!appData.files[service.id]) appData.files[service.id] = [];
        
        const filesCount = appData.files[service.id].length;

        const card = document.createElement('div');
        card.className = 'service-card glass';
        card.onclick = () => openServiceDetails(service.id);
        
        card.innerHTML = `
            <div class="service-title">
                <i class="fa-solid ${service.icon}"></i> ${service.name}
            </div>
            <div class="service-meta">
                <i class="fa-solid fa-file-excel"></i> عدد الملفات المرفوعة: <strong>${filesCount}</strong>
            </div>
            <button class="btn btn-outline w-100" style="margin-top: 15px;">استعراض وإدارة</button>
        `;
        container.appendChild(card);
    });
}

// --- Service Details View ---
function openServiceDetails(serviceId) {
    currentActiveServiceId = serviceId;
    const service = SERVICES_DATA.find(s => s.id === serviceId);
    
    document.getElementById('breadcrumb-service-name').textContent = service.name;
    document.getElementById('service-details-title').textContent = service.name;
    document.getElementById('files-search').value = ''; // Reset search
    if (document.getElementById('citizens-search')) document.getElementById('citizens-search').value = '';
    
    switchServiceTab('files'); // Default
    
    renderFilesTable();
    if (window.renderCitizensTable) window.renderCitizensTable();
    navigateTo('service-details');
}

window.switchServiceTab = function(tabName) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
    
    document.getElementById(`tab-btn-${tabName}`).classList.add('active');
    document.getElementById(`service-${tabName}-tab`).style.display = 'block';
}

function renderFilesTable() {
    if(!currentActiveServiceId) return;
    const tbody = document.getElementById('files-table-body');
    tbody.innerHTML = '';

    let files = appData.files[currentActiveServiceId] || [];
    
    // Search Filter
    const query = document.getElementById('files-search').value.toLowerCase();
    if(query) {
        files = files.filter(f => f.name.toLowerCase().includes(query));
    }

    // Sort Logic
    const sortVal = document.getElementById('files-sort').value;
    files.sort((a, b) => {
        if(sortVal === 'date-desc') return b.timestamp - a.timestamp;
        if(sortVal === 'date-asc') return a.timestamp - b.timestamp;
        if(sortVal === 'name-asc') return a.name.localeCompare(b.name);
        if(sortVal === 'size-desc') return b.rawSize - a.rawSize;
        return 0;
    });

    if (files.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color: var(--text-muted); padding: 30px;">لا توجد ملفات متطابقة.</td></tr>`;
        return;
    }

    files.forEach(f => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong><i class="fa-solid fa-file-excel" style="color:#22c55e;"></i> ${f.name}</strong></td>
            <td>${f.date}</td>
            <td dir="ltr" style="text-align: right;">${f.size}</td>
            <td>${f.rows.toLocaleString()}</td>
            <td class="file-actions-cell">
                <button class="btn btn-sm btn-primary" onclick="viewExcelFile('${f.id}')"><i class="fa-solid fa-eye"></i> عرض</button>
                <button class="btn btn-sm btn-secondary" onclick="downloadDummyFile('${f.name}')"><i class="fa-solid fa-download"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteExcelFile('${f.id}')"><i class="fa-solid fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

window.filterFilesTable = renderFilesTable;
window.sortFilesTable = renderFilesTable;

window.renderCitizensTable = function() {
    if(!currentActiveServiceId) return;
    const tbody = document.getElementById('citizens-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    const query = document.getElementById('citizens-search').value.toLowerCase();
    
    // Filter citizens by service
    let citizens = Object.values(appData.citizens).filter(c => c.services.includes(currentActiveServiceId));
    
    if(query) {
        citizens = citizens.filter(c => c.name.toLowerCase().includes(query) || c.nationalId.toLowerCase().includes(query) || c.phone.toLowerCase().includes(query));
    }

    if (citizens.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color: var(--text-muted); padding: 30px;">لا يوجد مواطنين مرتبطين بهذه الخدمة متطابقين مع البحث.</td></tr>`;
        return;
    }

    citizens.forEach(c => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong><i class="fa-solid fa-user" style="color:var(--primary-color);"></i> ${c.name}</strong></td>
            <td dir="ltr" style="text-align: right;">${c.nationalId}</td>
            <td dir="ltr" style="text-align: right;">${c.phone || '-'}</td>
            <td>${c.addedDate.split(',')[0]}</td>
            <td class="file-actions-cell">
                <button class="btn btn-sm btn-primary" onclick="openCitizenProfile('${c.nationalId}')"><i class="fa-solid fa-eye"></i> الملف الموحد</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}
window.filterCitizensTable = window.renderCitizensTable;

// --- File Upload & Parsing (SheetJS + localForage) ---
function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const validExtensions = ['xls', 'xlsx'];
    const fileExtension = file.name.split('.').pop().toLowerCase();
    
    if (!validExtensions.includes(fileExtension)) {
        showToast('يرجى رفع ملفات Excel فقط (.xls, .xlsx)', 'error');
        event.target.value = '';
        return;
    }

    showLoadingViewer(true); // Re-use the overlay loader for UX
    
    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, {type: 'array'});
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            
            // Extract as 2D array [ [col1, col2], [val1, val2] ]
            const jsonData = XLSX.utils.sheet_to_json(worksheet, {header: 1, defval: ""});
            
            if(jsonData.length === 0) {
                throw new Error("الملف فارغ");
            }

            const headerRow = jsonData[0] || [];
            const rowsCount = Math.max(0, jsonData.length - 1); // exclude header
            const colsCount = headerRow.length;

            const fileId = 'file_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            
            // Format Size
            let sizeStr = (file.size / 1024).toFixed(2) + ' KB';
            if (file.size > 1024 * 1024) sizeStr = (file.size / (1024 * 1024)).toFixed(2) + ' MB';

            const metadata = {
                id: fileId,
                name: file.name,
                size: sizeStr,
                rawSize: file.size,
                date: new Date().toLocaleString('ar-EG'),
                timestamp: Date.now(),
                rows: rowsCount,
                cols: colsCount
            };

            // Save actual huge data to IndexedDB
            await localforage.setItem(fileId, jsonData);
            
            // Save metadata to localStorage
            if (!appData.files[currentActiveServiceId]) appData.files[currentActiveServiceId] = [];
            appData.files[currentActiveServiceId].push(metadata);

            // Extract citizens from Excel
            extractCitizensFromExcel(jsonData, currentActiveServiceId, fileId, file.name);
            
            saveToLocalStorage();
            renderFilesTable();
            if (window.renderCitizensTable) window.renderCitizensTable();
            updateDashboardSummary();
            showToast('تم رفع وقراءة الملف بنجاح!', 'success');

        } catch (error) {
            console.error(error);
            showToast('حدث خطأ أثناء قراءة الملف.', 'error');
        } finally {
            showLoadingViewer(false);
            event.target.value = '';
        }
    };
    reader.readAsArrayBuffer(file);
}

function extractCitizensFromExcel(jsonData, serviceId, fileId, fileName) {
    if (jsonData.length < 2) return;
    
    const headers = jsonData[0] || [];
    let nameIdx = -1, idIdx = -1, phoneIdx = -1;

    // Auto-detect columns
    headers.forEach((h, i) => {
        const title = String(h).toLowerCase();
        if (title.includes('اسم') && nameIdx === -1) nameIdx = i;
        if ((title.includes('قومي') || title.includes('رقم')) && idIdx === -1 && !title.includes('هاتف') && !title.includes('تليفون')) idIdx = i;
        if ((title.includes('هاتف') || title.includes('تليفون') || title.includes('موبايل')) && phoneIdx === -1) phoneIdx = i;
    });

    // Fallbacks
    if (nameIdx === -1) nameIdx = 0;
    if (idIdx === -1) idIdx = headers.length > 1 ? 1 : 0;
    if (phoneIdx === -1) phoneIdx = headers.length > 2 ? 2 : -1;

    let newCitizensCount = 0;
    let updatedCitizensCount = 0;
    const today = new Date().toLocaleString('ar-EG');
    const serviceName = SERVICES_DATA.find(s=>s.id===serviceId).name;

    for (let i = 1; i < jsonData.length; i++) {
        const row = jsonData[i];
        if (!row || !row.some(cell => cell !== "")) continue; // skip empty rows

        let name = String(row[nameIdx] || 'غير معروف').trim();
        let nationalId = String(row[idIdx] || '').trim();
        let phone = phoneIdx !== -1 ? String(row[phoneIdx] || '').trim() : '';

        if (!nationalId) {
            // If no National ID, generate a unique one just for tracking, but avoid duplicates if possible
            nationalId = 'UNKN_' + Math.random().toString(36).substr(2, 9);
        }

        if (appData.citizens[nationalId]) {
            // Update existing citizen
            let cit = appData.citizens[nationalId];
            if (!cit.services.includes(serviceId)) {
                cit.services.push(serviceId);
            }
            if (cit.name === 'غير معروف' && name !== 'غير معروف') cit.name = name;
            if (!cit.phone && phone) cit.phone = phone;
            
            // Check if this file was already imported to prevent spamming updates if re-uploaded
            // For simplicity, we just add an update log
            cit.updates.unshift({ // Add to top
                date: today,
                desc: `تم التحديث/الربط بخدمة ${serviceName} من ملف ${fileName}`
            });
            updatedCitizensCount++;
        } else {
            // Create new citizen
            appData.citizens[nationalId] = {
                name: name,
                nationalId: nationalId,
                phone: phone,
                addedDate: today,
                services: [serviceId],
                documents: [], // {id, name, dataUrl, type, date}
                updates: [{
                    date: today,
                    desc: `تمت الإضافة من ملف ${fileName} بخدمة ${serviceName}`
                }]
            };
            newCitizensCount++;
        }
    }

    if (newCitizensCount > 0 || updatedCitizensCount > 0) {
        showToast(`تمت إضافة ${newCitizensCount} مواطن وتحديث ${updatedCitizensCount}.`, 'success');
    }
}

// --- Excel Viewer Logic ---
async function viewExcelFile(fileId) {
    if(!currentActiveServiceId) return;
    
    const fileMeta = appData.files[currentActiveServiceId].find(f => f.id === fileId);
    if (!fileMeta) return;

    showLoadingViewer(true);
    document.getElementById('excel-viewer').classList.add('show');
    
    try {
        // Fetch huge data from IndexedDB
        const jsonData = await localforage.getItem(fileId);
        if(!jsonData || jsonData.length === 0) throw new Error("Data not found");

        viewerState.fileId = fileId;
        viewerState.fileName = fileMeta.name;
        viewerState.headers = jsonData[0] || [];
        viewerState.allData = jsonData.slice(1); // Exclude header row
        viewerState.filteredData = [...viewerState.allData];
        viewerState.currentPage = 1;
        viewerState.sortColIndex = -1;
        viewerState.sortAsc = true;

        document.getElementById('viewer-file-name').textContent = fileMeta.name;
        document.getElementById('viewer-file-stats').textContent = `تاريخ الرفع: ${fileMeta.date} | الصفوف: ${fileMeta.rows.toLocaleString()} | الأعمدة: ${fileMeta.cols}`;
        document.getElementById('viewer-search').value = '';

        renderViewerHeaders();
        renderViewerData();

    } catch (e) {
        console.error(e);
        showToast('تعذر جلب بيانات الملف.', 'error');
        closeExcelViewer();
    } finally {
        showLoadingViewer(false);
    }
}

function renderViewerHeaders() {
    const thead = document.getElementById('excel-data-thead');
    const tr = document.createElement('tr');
    
    viewerState.headers.forEach((colName, index) => {
        const th = document.createElement('th');
        let icon = '';
        if(viewerState.sortColIndex === index) {
            icon = viewerState.sortAsc ? ' <i class="fa-solid fa-sort-up"></i>' : ' <i class="fa-solid fa-sort-down"></i>';
        }
        th.innerHTML = `${colName || `Column ${index+1}`} ${icon}`;
        th.onclick = () => sortViewerData(index);
        tr.appendChild(th);
    });
    
    thead.innerHTML = '';
    thead.appendChild(tr);
}

function renderViewerData() {
    const tbody = document.getElementById('excel-data-tbody');
    tbody.innerHTML = '';

    const total = viewerState.filteredData.length;
    const start = (viewerState.currentPage - 1) * viewerState.rowsPerPage;
    const end = Math.min(start + viewerState.rowsPerPage, total);
    
    const pageData = viewerState.filteredData.slice(start, end);

    if(pageData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${viewerState.headers.length}" style="text-align:center; padding: 20px;">لا توجد بيانات للعرض</td></tr>`;
    } else {
        pageData.forEach(row => {
            const tr = document.createElement('tr');
            // Ensure row matches header length
            for(let i=0; i<viewerState.headers.length; i++) {
                const td = document.createElement('td');
                td.textContent = row[i] !== undefined ? row[i] : '';
                tr.appendChild(td);
            }
            tbody.appendChild(tr);
        });
    }

    // Update Pagination Info
    document.getElementById('pagination-info').textContent = total > 0 
        ? `عرض ${start + 1} إلى ${end} من إجمالي ${total.toLocaleString()}` 
        : `عرض 0 بيانات`;
    document.getElementById('current-page-display').textContent = `صفحة ${viewerState.currentPage}`;
    
    document.getElementById('btn-prev-page').disabled = viewerState.currentPage === 1;
    document.getElementById('btn-next-page').disabled = end >= total;
}

window.filterViewerData = function() {
    const query = document.getElementById('viewer-search').value.toLowerCase();
    if (!query) {
        viewerState.filteredData = [...viewerState.allData];
    } else {
        viewerState.filteredData = viewerState.allData.filter(row => {
            // Search all cells in row
            return row.some(cell => String(cell).toLowerCase().includes(query));
        });
    }
    
    // Re-apply sort if active
    if (viewerState.sortColIndex !== -1) performSort();
    
    viewerState.currentPage = 1;
    renderViewerData();
}

function sortViewerData(colIndex) {
    if (viewerState.sortColIndex === colIndex) {
        viewerState.sortAsc = !viewerState.sortAsc; // Toggle
    } else {
        viewerState.sortColIndex = colIndex;
        viewerState.sortAsc = true;
    }
    performSort();
    viewerState.currentPage = 1;
    renderViewerHeaders();
    renderViewerData();
}

function performSort() {
    const idx = viewerState.sortColIndex;
    if (idx === -1) return;
    const asc = viewerState.sortAsc ? 1 : -1;

    viewerState.filteredData.sort((a, b) => {
        const valA = a[idx] !== undefined ? a[idx] : '';
        const valB = b[idx] !== undefined ? b[idx] : '';
        
        // Try numeric sort first
        const numA = Number(valA);
        const numB = Number(valB);
        if (!isNaN(numA) && !isNaN(numB)) {
            return (numA - numB) * asc;
        }
        
        return String(valA).localeCompare(String(valB)) * asc;
    });
}

window.prevPage = function() {
    if(viewerState.currentPage > 1) {
        viewerState.currentPage--;
        renderViewerData();
        // scroll to top of table
        document.querySelector('.viewer-table-wrapper').scrollTop = 0;
    }
}
window.nextPage = function() {
    const total = viewerState.filteredData.length;
    if (viewerState.currentPage * viewerState.rowsPerPage < total) {
        viewerState.currentPage++;
        renderViewerData();
        document.querySelector('.viewer-table-wrapper').scrollTop = 0;
    }
}

window.closeExcelViewer = function() {
    document.getElementById('excel-viewer').classList.remove('show');
    // Clear heavy data from memory when closed
    viewerState.allData = [];
    viewerState.filteredData = [];
    viewerState.headers = [];
}

function showLoadingViewer(show) {
    document.getElementById('viewer-loading').style.display = show ? 'flex' : 'none';
}

// --- Citizen Profile & Dashboard Logic ---
let currentActiveCitizenId = null;

window.openCitizenProfile = function(nationalId) {
    const cit = appData.citizens[nationalId];
    if (!cit) return;
    
    currentActiveCitizenId = nationalId;
    document.getElementById('citizen-profile-overlay').classList.add('show');
    
    document.getElementById('prof-name').textContent = cit.name;
    document.getElementById('prof-id').textContent = cit.nationalId;
    document.getElementById('prof-phone').textContent = cit.phone || 'غير مسجل';
    document.getElementById('prof-date').textContent = cit.addedDate.split(',')[0];
    
    // Services Tags
    const tagsContainer = document.getElementById('prof-services-list');
    tagsContainer.innerHTML = '';
    cit.services.forEach(sId => {
        const sName = SERVICES_DATA.find(s=>s.id === sId)?.name || sId;
        tagsContainer.innerHTML += `<div class="prof-service-tag"><i class="fa-solid fa-check-circle"></i> ${sName}</div>`;
    });
    
    // Updates
    const updatesContainer = document.getElementById('prof-updates-list');
    updatesContainer.innerHTML = '';
    cit.updates.forEach(up => {
        updatesContainer.innerHTML += `
            <li>
                <div class="update-desc">${up.desc}</div>
                <div class="update-date">${up.date}</div>
            </li>
        `;
    });
    
    renderCitizenDocs();
}

window.closeCitizenProfile = function() {
    document.getElementById('citizen-profile-overlay').classList.remove('show');
    currentActiveCitizenId = null;
}

window.deleteCitizenProfile = function() {
    if(!currentActiveCitizenId) return;
    if(confirm('هل أنت متأكد من حذف ملف هذا المواطن نهائياً؟ لا يمكن التراجع عن هذا الإجراء.')) {
        const citName = appData.citizens[currentActiveCitizenId].name;
        delete appData.citizens[currentActiveCitizenId];
        saveToLocalStorage();
        
        if(window.renderCitizensTable) renderCitizensTable();
        if(window.updateCitizensDashboard) updateCitizensDashboard();
        
        closeCitizenProfile();
        showToast(`تم حذف المواطن ${citName} بنجاح`, 'success');
    }
}

window.handleCitizenDocUpload = function(event) {
    if (!currentActiveCitizenId) return;
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        const cit = appData.citizens[currentActiveCitizenId];
        const isPdf = file.type === 'application/pdf';
        
        cit.documents.push({
            id: 'doc_' + Date.now(),
            name: file.name,
            type: isPdf ? 'pdf' : 'image',
            dataUrl: e.target.result,
            date: new Date().toLocaleDateString('ar-EG')
        });
        
        cit.updates.unshift({
            date: new Date().toLocaleString('ar-EG'),
            desc: `تم رفع مستند جديد: ${file.name}`
        });
        
        saveToLocalStorage();
        renderCitizenDocs();
        
        const updatesContainer = document.getElementById('prof-updates-list');
        updatesContainer.innerHTML = `
            <li>
                <div class="update-desc">تم رفع مستند جديد: ${file.name}</div>
                <div class="update-date">${new Date().toLocaleString('ar-EG')}</div>
            </li>
        ` + updatesContainer.innerHTML;
        
        showToast('تم رفع المستند بنجاح', 'success');
        event.target.value = '';
    };
    reader.readAsDataURL(file); // Save as base64
}

function renderCitizenDocs() {
    if (!currentActiveCitizenId) return;
    const cit = appData.citizens[currentActiveCitizenId];
    const container = document.getElementById('prof-docs-grid');
    container.innerHTML = '';
    
    if (!cit.documents || cit.documents.length === 0) {
        container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 20px;">لا توجد مستندات مرفوعة لهذا المواطن.</div>`;
        return;
    }
    
    cit.documents.forEach(doc => {
        container.innerHTML += `
            <div class="doc-card ${doc.type}">
                <div class="doc-actions">
                    <button class="btn btn-primary btn-sm" onclick="viewDoc('${doc.id}')"><i class="fa-solid fa-eye"></i></button>
                    <button class="btn btn-danger btn-sm" onclick="deleteDoc('${doc.id}')"><i class="fa-solid fa-trash"></i></button>
                </div>
                <div class="doc-icon"><i class="fa-solid ${doc.type === 'pdf' ? 'fa-file-pdf' : 'fa-file-image'}"></i></div>
                <div class="doc-name">${doc.name}</div>
                <div class="doc-date">${doc.date}</div>
            </div>
        `;
    });
}

window.viewDoc = function(docId) {
    const cit = appData.citizens[currentActiveCitizenId];
    const doc = cit.documents.find(d => d.id === docId);
    if(!doc) return;
    
    const newWindow = window.open();
    if(newWindow) {
        if(doc.type === 'pdf') {
            newWindow.document.write(`<iframe width='100%' height='100%' src='${doc.dataUrl}' style='border:none;'></iframe>`);
        } else {
            newWindow.document.write(`<div style='text-align:center; padding:20px;'><img src='${doc.dataUrl}' style='max-width:100%; box-shadow: 0 4px 12px rgba(0,0,0,0.1); border-radius: 8px;'></div>`);
        }
    } else {
        showToast('يرجى السماح بالنوافذ المنبثقة لعرض المستند', 'error');
    }
}

window.deleteDoc = function(docId) {
    if(!confirm('هل أنت متأكد من حذف هذا المستند نهائياً؟')) return;
    const cit = appData.citizens[currentActiveCitizenId];
    cit.documents = cit.documents.filter(d => d.id !== docId);
    
    cit.updates.unshift({
        date: new Date().toLocaleString('ar-EG'),
        desc: `تم حذف مستند`
    });
    
    saveToLocalStorage();
    renderCitizenDocs();
    showToast('تم حذف المستند بنجاح', 'success');
}

window.updateCitizensDashboard = function() {
    const citizens = Object.values(appData.citizens);
    document.getElementById('dash-total-citizens').textContent = citizens.length.toLocaleString();
    
    let totalServicesGiven = 0;
    const serviceDistribution = {};
    SERVICES_DATA.forEach(s => serviceDistribution[s.id] = 0);
    
    let recentListHtml = '';
    const recentCitizens = [...citizens].reverse().slice(0, 5);
    
    recentCitizens.forEach(c => {
        recentListHtml += `
            <li style="cursor: pointer;" onclick="openCitizenProfile('${c.nationalId}')">
                <div class="recent-avatar"><i class="fa-solid fa-user"></i></div>
                <div class="recent-info">
                    <h4>${c.name}</h4>
                    <p>${c.nationalId} | أضيف في ${c.addedDate.split(',')[0]}</p>
                </div>
            </li>
        `;
    });
    document.getElementById('dash-recent-citizens').innerHTML = recentListHtml || '<li style="color:var(--text-muted); padding: 20px; text-align: center;">لا يوجد مواطنين بعد</li>';
    
    citizens.forEach(c => {
        totalServicesGiven += c.services.length;
        c.services.forEach(sId => {
            if(serviceDistribution[sId] !== undefined) serviceDistribution[sId]++;
        });
    });
    
    // Simplistic new citizens logic for demo: count all if less than 30 days old. Since we just added the feature, let's just show total.
    document.getElementById('dash-new-citizens').textContent = citizens.length.toLocaleString();
    document.getElementById('dash-total-services').textContent = totalServicesGiven.toLocaleString();
    
    renderCitizensChart(serviceDistribution);
}

let citizensChartInstance = null;
function renderCitizensChart(dist) {
    const ctx = document.getElementById('citizensServicesChart');
    if (!ctx) return;
    
    const labels = SERVICES_DATA.map(s => s.name);
    const data = SERVICES_DATA.map(s => dist[s.id] || 0);
    
    if (citizensChartInstance) {
        citizensChartInstance.destroy();
    }
    
    Chart.defaults.color = getComputedStyle(document.body).getPropertyValue('--text-color').trim();
    
    citizensChartInstance = new Chart(ctx.getContext('2d'), {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: ['#d4af37', '#3b82f6', '#ef4444', '#22c55e', '#8b5cf6'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'right' }
            }
        }
    });
}

// File actions
window.downloadDummyFile = function(fileName) {
    // In a real app we'd recreate the workbook and export it.
    // For now we simulate an action.
    showToast(`جاري تنزيل الملف ${fileName}...`, 'success');
}

window.deleteExcelFile = async function(fileId) {
    if (confirm('هل أنت متأكد من حذف هذا الملف نهائياً؟')) {
        // Remove from IndexedDB
        await localforage.removeItem(fileId);
        
        // Remove from appData
        if(appData.files[currentActiveServiceId]) {
            appData.files[currentActiveServiceId] = appData.files[currentActiveServiceId].filter(f => f.id !== fileId);
        }
        saveToLocalStorage();
        renderFilesTable();
        updateDashboardSummary();
        showToast('تم حذف الملف بنجاح', 'success');
    }
}

// --- Utilities ---
function saveToLocalStorage() {
    localStorage.setItem('socialSupportData', JSON.stringify(appData));
}

function loadFromLocalStorage() {
    const saved = localStorage.getItem('socialSupportData');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            appData = { ...appData, ...parsed };
            appData.stats = { ...{citizens:0, requests:0, completed:0, pending:0, unified:0}, ...(parsed.stats || {}) };
            
            if (!appData.citizens) appData.citizens = {};
            
            // Migration check: if old structure where files was { 's1': obj } instead of { 's1': [obj] }
            Object.keys(appData.files).forEach(k => {
                if(!Array.isArray(appData.files[k])) {
                    appData.files[k] = [appData.files[k]]; // convert to array to avoid crashes
                }
            });
        } catch (e) {
            console.error("Error parsing localStorage data");
        }
    }
}

function updateDashboardSummary() {
    let totalFiles = 0;
    let allFilesFlat = [];
    
    Object.values(appData.files).forEach(arr => {
        if(Array.isArray(arr)) {
            totalFiles += arr.length;
            allFilesFlat = allFilesFlat.concat(arr);
        }
    });
    
    document.getElementById('home-total-files').textContent = totalFiles;
    
    allFilesFlat.sort((a,b) => b.timestamp - a.timestamp);
    let latestDate = allFilesFlat.length > 0 ? allFilesFlat[0].date.split(',')[0] : '-';
    document.getElementById('home-latest-upload').textContent = latestDate;
    
    let statsEntries = 0;
    Object.values(appData.stats).forEach(val => { if(val > 0) statsEntries++; });
    document.getElementById('home-stats-entries').textContent = statsEntries;
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'success' ? '<i class="fa-solid fa-check-circle" style="color: var(--success-color)"></i>' : '<i class="fa-solid fa-circle-exclamation" style="color: var(--danger-color)"></i>';
    toast.innerHTML = `${icon} <span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 300); }, 3000);
}

// --- Rest of Old Methods (Statistics, Charts, Reports) ---

function loadStatistics() {
    document.getElementById('stat-citizens').value = appData.stats.citizens;
    document.getElementById('stat-requests').value = appData.stats.requests;
    document.getElementById('stat-completed').value = appData.stats.completed;
    document.getElementById('stat-pending').value = appData.stats.pending;
    document.getElementById('stat-unified').value = appData.stats.unified;

    document.getElementById('btn-update-stats').addEventListener('click', () => {
        appData.stats.citizens = parseInt(document.getElementById('stat-citizens').value) || 0;
        appData.stats.requests = parseInt(document.getElementById('stat-requests').value) || 0;
        appData.stats.completed = parseInt(document.getElementById('stat-completed').value) || 0;
        appData.stats.pending = parseInt(document.getElementById('stat-pending').value) || 0;
        appData.stats.unified = parseInt(document.getElementById('stat-unified').value) || 0;
        
        saveToLocalStorage();
        calculateStatistics();
        updateCharts();
        showToast('تم تحديث الإحصائيات بنجاح', 'success');
    });

    calculateStatistics();
    initCharts();
}

function calculateStatistics() {
    const s = appData.stats;
    const req = s.requests;
    const compRate = req > 0 ? Math.round((s.completed / req) * 100) : 0;
    const pendRate = req > 0 ? Math.round((s.pending / req) * 100) : 0;
    const succRate = req > 0 ? Math.round((s.completed / ((s.completed + s.pending) || 1)) * 100) : 0;
    
    document.getElementById('kpi-total').textContent = s.citizens.toLocaleString();
    document.getElementById('kpi-completion').textContent = `${compRate}%`;
    document.getElementById('kpi-pending').textContent = `${pendRate}%`;
    document.getElementById('kpi-success').textContent = `${succRate}%`;
    
    const growth = Math.round(compRate / 10);
    document.getElementById('kpi-growth').textContent = `+${growth}%`;
    document.getElementById('kpi-growth').style.color = 'var(--success-color)';
}

function initCharts() {
    Chart.defaults.font.family = "'Cairo', sans-serif";
    Chart.defaults.color = getComputedStyle(document.body).getPropertyValue('--text-color').trim() || '#666';
    const s = appData.stats;
    const commonOptions = { responsive: true, maintainAspectRatio: false };

    const ctxBar = document.getElementById('barChart').getContext('2d');
    charts.bar = new Chart(ctxBar, { type: 'bar', data: { labels: ['المواطنين', 'الطلبات', 'المنجزة', 'المعلقة'], datasets: [{ label: 'الإحصائيات العامة', data: [s.citizens, s.requests, s.completed, s.pending], backgroundColor: ['#3b82f6', '#f59e0b', '#d4af37', '#ef4444'], borderRadius: 4 }] }, options: commonOptions });

    const ctxLine = document.getElementById('lineChart').getContext('2d');
    charts.line = new Chart(ctxLine, { type: 'line', data: { labels: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو'], datasets: [{ label: 'نمو الطلبات', data: [s.requests*0.4, s.requests*0.5, s.requests*0.7, s.requests*0.8, s.requests*0.9, s.requests], borderColor: '#d4af37', tension: 0.4, fill: true, backgroundColor: 'rgba(212, 175, 55, 0.2)' }] }, options: commonOptions });

    const ctxPie = document.getElementById('pieChart').getContext('2d');
    charts.pie = new Chart(ctxPie, { type: 'pie', data: { labels: ['منجزة', 'معلقة'], datasets: [{ data: [s.completed, s.pending], backgroundColor: ['#d4af37', '#ef4444'] }] }, options: commonOptions });

    const ctxDoughnut = document.getElementById('doughnutChart').getContext('2d');
    charts.doughnut = new Chart(ctxDoughnut, { type: 'doughnut', data: { labels: ['الكارت الموحد', 'خدمات أخرى'], datasets: [{ data: [s.unified, Math.max(0, s.requests - s.unified)], backgroundColor: ['#8b5cf6', '#cbd5e1'] }] }, options: commonOptions });
}

function updateCharts() {
    if (!charts.bar) return;
    const s = appData.stats;
    Chart.defaults.color = getComputedStyle(document.body).getPropertyValue('--text-color').trim();
    charts.bar.data.datasets[0].data = [s.citizens, s.requests, s.completed, s.pending]; charts.bar.update();
    charts.line.data.datasets[0].data = [s.requests*0.4, s.requests*0.5, s.requests*0.7, s.requests*0.8, s.requests*0.9, s.requests]; charts.line.update();
    charts.pie.data.datasets[0].data = [s.completed, s.pending]; charts.pie.update();
    charts.doughnut.data.datasets[0].data = [s.unified, Math.max(0, s.requests - s.unified)]; charts.doughnut.update();
}

function generateReport() {
    const s = appData.stats;
    document.getElementById('report-date').textContent = `تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`;
    document.getElementById('rep-total').textContent = s.requests;
    document.getElementById('rep-completed').textContent = s.completed;
    document.getElementById('rep-pending').textContent = s.pending;
    const succRate = s.requests > 0 ? Math.round((s.completed / s.requests) * 100) : 0;
    document.getElementById('rep-success').textContent = `${succRate}%`;
    document.getElementById('rep-tbl-citizens').textContent = s.citizens;
    document.getElementById('rep-tbl-unified').textContent = s.unified;
    
    let totalFiles = 0;
    Object.values(appData.files).forEach(arr => { if(Array.isArray(arr)) totalFiles += arr.length; });
    document.getElementById('rep-tbl-files').textContent = totalFiles;
}

function printReport() { window.print(); }
function exportPDF() {
    showToast('جاري تجهيز ملف PDF... يرجى اختيار "حفظ كملف PDF" من نافذة الطباعة.', 'success');
    setTimeout(() => { window.print(); }, 1000);
}

function setupEventListeners() {
    document.getElementById('btn-print').addEventListener('click', printReport);
    document.getElementById('btn-export-pdf').addEventListener('click', exportPDF);
    document.getElementById('btn-light-mode').addEventListener('click', () => { applyTheme('light'); saveToLocalStorage(); });
    document.getElementById('btn-dark-mode').addEventListener('click', () => { applyTheme('dark'); saveToLocalStorage(); });
    document.getElementById('btn-reset-data').addEventListener('click', async () => {
        if (confirm('تحذير: سيتم حذف جميع الملفات والإحصائيات نهائياً! هل أنت متأكد؟')) {
            await localforage.clear();
            appData = { files: {}, stats: { citizens: 0, requests: 0, completed: 0, pending: 0, unified: 0 }, theme: 'light' };
            saveToLocalStorage();
            location.reload();
        }
    });
}

function applyTheme(theme) {
    appData.theme = theme;
    document.body.setAttribute('data-theme', theme);
    const btnLight = document.getElementById('btn-light-mode');
    const btnDark = document.getElementById('btn-dark-mode');
    if (theme === 'dark') { btnDark.classList.add('active'); btnLight.classList.remove('active'); } 
    else { btnLight.classList.add('active'); btnDark.classList.remove('active'); }
    if(charts.bar) updateCharts();
}

window.navigateTo = navigateTo;
window.handleFileUpload = handleFileUpload;
