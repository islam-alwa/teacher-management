const DATA_PATH = "teacherSystem/v1";
const DEFAULT_STATE = {
  meta: { activeYearId: null, theme: "dark", globalMonthlyFee: 250 },
  years: [],
  groups: [],
  students: [],
  subscriptions: [],
  payments: []
};

const MONTHS_AR = [
  "January","February","March","April","May","June","July","August","September","October","November","December"
];

const DAYS = ["Saturday","Sunday","Monday","Tuesday","Wednesday","Thursday","Friday"];

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => crypto.randomUUID();
const money = (v) => new Intl.NumberFormat("en-US", { style:"currency", currency:"USD", maximumFractionDigits: 0 }).format(Number(v || 0));
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en-GB") : "—";
const monthKey = (y, m) => `${y}-${String(m).padStart(2,"0")}`;
const nowMonthKey = () => monthKey(new Date().getFullYear(), new Date().getMonth()+1);

let state = structuredClone(DEFAULT_STATE);
let db = null;
let syncReady = false;

const localKey = "teacher-system-local-v1";

function deepClone(x){ return JSON.parse(JSON.stringify(x)); }

function loadLocal(){
  try{
    const raw = localStorage.getItem(localKey);
    if(raw) state = Object.assign(structuredClone(DEFAULT_STATE), JSON.parse(raw));
  }catch(e){}
}
function saveLocal(){
  localStorage.setItem(localKey, JSON.stringify(state));
}
function getActiveYear(){
  return state.years.find(y => y.id === state.meta.activeYearId) || state.years[0] || null;
}
function getGroupsForYear(yearId){
  return state.groups.filter(g => g.yearId === yearId);
}
function getStudentsForYear(yearId){
  return state.students.filter(s => s.yearId === yearId);
}
function getSubsForYear(yearId){
  return state.subscriptions.filter(s => s.yearId === yearId);
}
function groupFee(groupId){
  const g = state.groups.find(x => x.id === groupId);
  return g?.monthlyFee ?? state.meta.globalMonthlyFee ?? 0;
}
function currentMonthSubscriptions(yearId){
  const key = nowMonthKey();
  return getSubsForYear(yearId).filter(s => s.month === key);
}
function setStatus(text, ok=false, warn=false){
  const el = $("#syncStatus");
  el.textContent = text;
  el.className = "badge";
  el.classList.add(ok ? "ok" : warn ? "warn" : "danger");
}
function ensureSeed(){
  if(state.years.length) return;
  const y1 = { id: uid(), name: "First Secondary", code: "Y1", order: 1, monthlyFee: 250, createdAt: Date.now() };
  const y2 = { id: uid(), name: "Second Secondary", code: "Y2", order: 2, monthlyFee: 300, createdAt: Date.now() };
  const y3 = { id: uid(), name: "Third Secondary", code: "Y3", order: 3, monthlyFee: 350, createdAt: Date.now() };
  state.years = [y1,y2,y3];
  state.meta.activeYearId = y1.id;
  state.groups = [
    { id: uid(), yearId: y1.id, name: "A", day: "Monday", time: "16:00", monthlyFee: 250, notes: "" },
    { id: uid(), yearId: y1.id, name: "B", day: "Wednesday", time: "18:00", monthlyFee: 250, notes: "" },
    { id: uid(), yearId: y2.id, name: "A", day: "Tuesday", time: "17:00", monthlyFee: 300, notes: "" },
    { id: uid(), yearId: y2.id, name: "B", day: "Thursday", time: "19:00", monthlyFee: 300, notes: "" },
    { id: uid(), yearId: y3.id, name: "A", day: "Saturday", time: "15:00", monthlyFee: 350, notes: "" },
    { id: uid(), yearId: y3.id, name: "B", day: "Sunday", time: "17:00", monthlyFee: 350, notes: "" }
  ];
  const sampleStudents = [
    ["Ahmed", y1.id, state.groups[0].id, "0100000001"],
    ["Mona", y1.id, state.groups[1].id, "0100000002"],
    ["Omar", y2.id, state.groups[2].id, "0100000003"],
    ["Sara", y2.id, state.groups[3].id, "0100000004"],
    ["Yousef", y3.id, state.groups[4].id, "0100000005"],
    ["Laila", y3.id, state.groups[5].id, "0100000006"]
  ];
  for(let i=0;i<24;i++){
    const [name, yearId, groupId, phone] = sampleStudents[i % sampleStudents.length];
    const id = uid();
    state.students.push({
      id, yearId, groupId,
      code: `ST-${String(i+1).padStart(4,"0")}`,
      name: `${name} ${i+1}`,
      school: "Al-Azhar School",
      phone,
      birthDate: "2008-01-01",
      joinDate: "2026-01-01",
      address: "Cairo",
      notes: ""
    });
    const subId = uid();
    state.subscriptions.push({
      id: subId, yearId, studentId: id, groupId,
      month: nowMonthKey(),
      dueAmount: groupFee(groupId),
      paidAmount: i % 3 === 0 ? groupFee(groupId) : 0,
      status: i % 3 === 0 ? "paid" : "unpaid",
      paidAt: i % 3 === 0 ? Date.now() : null,
      paymentMethod: i % 3 === 0 ? "Cash" : "",
      notes: ""
    });
    if(i % 3 === 0){
      state.payments.push({
        id: uid(), subscriptionId: subId, amount: groupFee(groupId), paymentDate: Date.now(), method: "Cash", notes: ""
      });
    }
  }
  saveLocal();
}
function studentById(id){ return state.students.find(s => s.id === id); }

function statsFor(year){
  const students = getStudentsForYear(year.id);
  const groups = getGroupsForYear(year.id);
  const subs = getSubsForYear(year.id);
  const paid = subs.filter(s => s.status === "paid");
  const unpaid = subs.filter(s => s.status !== "paid");
  const collected = paid.reduce((a,b)=>a + Number(b.paidAmount||0),0);
  return [
    ["Students", students.length, `${groups.length} groups`],
    ["Groups", groups.length, `Monthly fee ${money(year.monthlyFee)}`],
    ["Paid now", paid.length, `${Math.round((paid.length / Math.max(1, subs.length))*100)}%`],
    ["Unpaid", unpaid.length, `Current month ${nowMonthKey()}`],
    ["Collected", money(collected), "Shared across devices"],
    ["Current month due", money(subs.reduce((a,b)=>a+Number(b.dueAmount||0),0)), "Planned revenue"],
    ["Average paid", money(paid.length ? collected/paid.length : 0), "This month"],
    ["Latest archive", `${MONTHS_AR[new Date().getMonth()]}`, "See archive tab"]
  ];
}
function studentStatus(student){
  const sub = state.subscriptions.filter(s => s.studentId === student.id).sort((a,b)=> (b.month||"").localeCompare(a.month||""))[0];
  if(!sub) return { text:"No record", cls:"warn" };
  if(sub.status === "paid") return { text:"Paid", cls:"ok" };
  if(sub.status === "late") return { text:"Late", cls:"warn" };
  return { text:"Unpaid", cls:"danger" };
}
function renderYears(){
  const list = $("#yearList");
  list.innerHTML = state.years.sort((a,b)=>a.order-b.order).map(y => `
    <div class="year-pill ${y.id===state.meta.activeYearId?'active':''}" data-year="${y.id}">
      <div>
        <div><strong>${y.name}</strong></div>
        <small>${y.code} · fee ${money(y.monthlyFee)}</small>
      </div>
      <i data-lucide="chevron-left"></i>
    </div>
  `).join("") || `<div class="muted">No years yet</div>`;
  $$(".year-pill", list).forEach(el => el.onclick = ()=>{ state.meta.activeYearId = el.dataset.year; persist(); render(); });
  $("#archiveYearSelect").innerHTML = state.years.map(y => `<option value="${y.id}" ${y.id===state.meta.activeYearId?'selected':''}>${y.name}</option>`).join("");
}
function renderStats(){
  const year = getActiveYear();
  $("#selectedYearCaption").textContent = year ? `Selected year: ${year.name}` : "No academic year selected";
  $("#yearMonthlyFeeChip").textContent = year ? `Default fee: ${money(year.monthlyFee)}` : "";
  $("#statsGrid").innerHTML = statsFor(year || {id:null}).map(([label,val,sub]) => `
    <div class="card stat">
      <h4>${label}</h4>
      <div class="value">${val}</div>
      <div class="sub">${sub}</div>
    </div>
  `).join("");
  $("#summaryList").innerHTML = `
    <div class="chip"><i data-lucide="calendar-days"></i> Current month: ${nowMonthKey()}</div>
    <div class="chip"><i data-lucide="circle-dollar-sign"></i> Sync mode: ${syncReady ? "Firebase" : "Local fallback"}</div>
    <div class="chip"><i data-lucide="layers-3"></i> Students in year: ${getStudentsForYear(year.id).length}</div>
    <div class="chip"><i data-lucide="credit-card"></i> Subscriptions this month: ${currentMonthSubscriptions(year.id).length}</div>
  `;
}
function renderStudentsTable(){
  const year = getActiveYear();
  const q = ($("#searchInput").value || "").trim().toLowerCase();
  const rows = getStudentsForYear(year.id)
    .filter(s => !q || [s.name,s.code,s.phone].some(v => String(v||"").toLowerCase().includes(q)))
    .map(s => {
      const g = state.groups.find(x => x.id === s.groupId);
      const st = studentStatus(s);
      return `
      <tr>
        <td>${s.code}</td>
        <td>${s.name}</td>
        <td>${g ? g.name : "—"}</td>
        <td>${s.phone || "—"}</td>
        <td><span class="badge ${st.cls}">${st.text}</span></td>
        <td class="actions">
          <button class="ghost-btn" data-edit-student="${s.id}"><i data-lucide="edit-3"></i></button>
          <button class="ghost-btn" data-delete-student="${s.id}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
    }).join("");
  $("#studentsTableBody").innerHTML = rows || `<tr><td colspan="6" class="muted">No students found</td></tr>`;
  $("#fullStudentsTable").innerHTML = getStudentsForYear(year.id).filter(s => !q || [s.name,s.code,s.phone].some(v => String(v||"").toLowerCase().includes(q))).map(s => {
    const g = state.groups.find(x => x.id === s.groupId);
    const sub = state.subscriptions.find(x => x.studentId === s.id && x.month === nowMonthKey());
    return `<tr>
      <td>${s.code}</td><td>${s.name}</td><td>${s.school || "—"}</td><td>${g?.name || "—"}</td><td>${s.phone||"—"}</td><td>${fmtDate(s.birthDate)}</td><td>${fmtDate(s.joinDate)}</td><td>${sub ? sub.status : "—"}</td>
      <td class="actions"><button class="ghost-btn" data-edit-student="${s.id}"><i data-lucide="edit-3"></i></button></td>
    </tr>`;
  }).join("") || `<tr><td colspan="9" class="muted">No students</td></tr>`;
}
function renderSubs(){
  const year = getActiveYear();
  const subs = getSubsForYear(year.id).filter(s => !$("#searchInput").value || [s.month, studentById(s.studentId)?.name, studentById(s.studentId)?.code].some(v => String(v||"").toLowerCase().includes($("#searchInput").value.toLowerCase())));
  $("#subsTable").innerHTML = subs.map(sub => {
    const st = studentById(sub.studentId);
    const g = state.groups.find(x => x.id === sub.groupId);
    return `<tr>
      <td>${sub.month}</td><td>${st?.name || "—"}</td><td>${g?.name || "—"}</td><td>${money(sub.dueAmount)}</td><td>${money(sub.paidAmount)}</td><td><span class="badge ${sub.status==='paid'?'ok':sub.status==='late'?'warn':'danger'}">${sub.status}</span></td>
      <td class="actions">
        <button class="ghost-btn" data-pay-sub="${sub.id}"><i data-lucide="banknote"></i></button>
        <button class="ghost-btn" data-cancel-sub="${sub.id}"><i data-lucide="x"></i></button>
      </td>
    </tr>`;
  }).join("") || `<tr><td colspan="7" class="muted">No subscription rows</td></tr>`;

  const current = currentMonthSubscriptions(year.id);
  const paid = current.filter(s => s.status === "paid").length;
  const unpaid = current.filter(s => s.status !== "paid").length;
  const collected = current.filter(s => s.status === "paid").reduce((a,b)=>a + Number(b.paidAmount||0),0);
  const due = current.reduce((a,b)=>a + Number(b.dueAmount||0),0);
  $("#monthSummary").innerHTML = [
    ["Current month", nowMonthKey()],
    ["Paid", `${paid}`],
    ["Unpaid", `${unpaid}`],
    ["Collected", money(collected)],
    ["Due", money(due)]
  ].map(([a,b]) => `<div class="chip"><strong>${a}:</strong> ${b}</div>`).join("");
}
function renderArchive(){
  const yearId = $("#archiveYearSelect").value || state.meta.activeYearId;
  const months = [...new Set(state.subscriptions.filter(s => s.yearId === yearId).map(s => s.month))].sort().reverse();
  $("#archiveTable").innerHTML = months.map(m => {
    const rows = state.subscriptions.filter(s => s.yearId === yearId && s.month === m);
    const paid = rows.filter(r => r.status === "paid");
    const unpaid = rows.filter(r => r.status !== "paid");
    const collected = paid.reduce((a,b)=>a + Number(b.paidAmount||0),0);
    const due = rows.reduce((a,b)=>a + Number(b.dueAmount||0),0);
    return `<tr>
      <td>${m}</td><td>${paid.length}</td><td>${unpaid.length}</td><td>${money(collected)}</td><td>${money(due)}</td>
      <td><button class="ghost-btn" data-view-month="${m}"><i data-lucide="file-text"></i></button></td>
    </tr>`;
  }).join("") || `<tr><td colspan="6" class="muted">No archive yet</td></tr>`;
}
function renderSettings(){
  $("#globalFeeInput").value = state.meta.globalMonthlyFee || 0;
  $("#themeSelect").value = state.meta.theme || "dark";
  $("#dataMode").textContent = syncReady ? "Firebase" : "Local";
  $("#firebaseState").textContent = window.FIREBASE_CONFIG ? "Config present" : "Not configured";
  $("#firebaseState").className = "badge " + (window.FIREBASE_CONFIG ? "ok" : "warn");
}
function render(){
  document.getElementById("app").dataset.theme = state.meta.theme || "dark";
  renderYears();
  renderStats();
  renderStudentsTable();
  renderSubs();
  renderArchive();
  renderSettings();
  lucide.createIcons();
}
function persist(){
  if(!state.meta.activeYearId && state.years[0]) state.meta.activeYearId = state.years[0].id;
  if(syncReady && db){
    setStatus("Syncing…", false, true);
    firebase.database().ref(DATA_PATH).set(state).then(()=>{
      setStatus("Synced", true);
    }).catch(err=>{
      console.error(err);
      setStatus("Sync failed", false, false);
    });
  }else{
    saveLocal();
    setStatus("Local saved", true);
  }
  render();
}
function openModal(content){
  $("#modal").innerHTML = content;
  $("#modalBackdrop").style.display = "flex";
  lucide.createIcons();
}
function closeModal(){ $("#modalBackdrop").style.display = "none"; $("#modal").innerHTML = ""; }
function openYearModal(){
  openModal(`
    <header><h2>Add academic year</h2><button class="ghost-btn" id="closeModalBtn">Close</button></header>
    <div class="subgrid">
      <div><label class="mini">Name</label><input id="yearName" class="input" placeholder="First Secondary"/></div>
      <div><label class="mini">Code</label><input id="yearCode" class="input" placeholder="Y1"/></div>
      <div><label class="mini">Order</label><input id="yearOrder" class="input" type="number" value="${state.years.length+1}"/></div>
      <div><label class="mini">Monthly fee</label><input id="yearFee" class="input" type="number" value="${state.meta.globalMonthlyFee || 0}"/></div>
    </div>
    <div class="actions" style="margin-top:12px">
      <button class="primary-btn" id="saveYearBtn">Save</button>
    </div>
  `);
  $("#closeModalBtn").onclick = closeModal;
  $("#saveYearBtn").onclick = ()=>{
    const year = {
      id: uid(),
      name: $("#yearName").value.trim(),
      code: $("#yearCode").value.trim(),
      order: Number($("#yearOrder").value||1),
      monthlyFee: Number($("#yearFee").value||0),
      createdAt: Date.now()
    };
    if(!year.name) return alert("Year name is required");
    state.years.push(year);
    state.meta.activeYearId = year.id;
    persist(); closeModal();
  };
}
function openStudentModal(id=null){
  const s = id ? state.students.find(x=>x.id===id) : null;
  const year = getActiveYear();
  const groups = getGroupsForYear(year.id);
  openModal(`
    <header><h2>${s ? "Edit student" : "Add student"}</h2><button class="ghost-btn" id="closeModalBtn">Close</button></header>
    <div class="subgrid">
      <div><label class="mini">Name</label><input id="stName" class="input" value="${s?.name||""}" /></div>
      <div><label class="mini">Code</label><input id="stCode" class="input" value="${s?.code||`ST-${String(Date.now()).slice(-6)}`}" /></div>
      <div><label class="mini">School</label><input id="stSchool" class="input" value="${s?.school||""}" /></div>
      <div><label class="mini">Group</label>
        <select id="stGroup" class="input">${groups.map(g=>`<option value="${g.id}" ${g.id===s?.groupId?'selected':''}>${g.name} (${g.day} ${g.time})</option>`).join("")}</select>
      </div>
      <div><label class="mini">Phone</label><input id="stPhone" class="input" value="${s?.phone||""}" /></div>
      <div><label class="mini">Birth date</label><input id="stBirth" class="input" type="date" value="${s?.birthDate||""}" /></div>
      <div><label class="mini">Join date</label><input id="stJoin" class="input" type="date" value="${s?.joinDate||""}" /></div>
      <div><label class="mini">Address</label><input id="stAddress" class="input" value="${s?.address||""}" /></div>
      <div style="grid-column:1/-1"><label class="mini">Notes</label><textarea id="stNotes">${s?.notes||""}</textarea></div>
    </div>
    <div class="actions" style="margin-top:12px">
      <button class="primary-btn" id="saveStudentBtn">Save</button>
    </div>
  `);
  $("#closeModalBtn").onclick = closeModal;
  $("#saveStudentBtn").onclick = ()=>{
    const groupId = $("#stGroup").value;
    const student = {
      id: s?.id || uid(),
      yearId: year.id,
      groupId,
      code: $("#stCode").value.trim(),
      name: $("#stName").value.trim(),
      school: $("#stSchool").value.trim(),
      phone: $("#stPhone").value.trim(),
      birthDate: $("#stBirth").value,
      joinDate: $("#stJoin").value,
      address: $("#stAddress").value.trim(),
      notes: $("#stNotes").value.trim()
    };
    if(!student.name) return alert("Student name is required");
    if(s){
      state.students = state.students.map(x=>x.id===s.id ? student : x);
    }else{
      state.students.push(student);
      ensureSubscriptionForStudent(student, nowMonthKey());
    }
    persist(); closeModal();
  };
}
function ensureSubscriptionForStudent(student, monthKeyStr){
  const exists = state.subscriptions.find(s => s.studentId === student.id && s.month === monthKeyStr);
  if(exists) return exists;
  const sub = {
    id: uid(),
    yearId: student.yearId,
    studentId: student.id,
    groupId: student.groupId,
    month: monthKeyStr,
    dueAmount: groupFee(student.groupId),
    paidAmount: 0,
    status: "unpaid",
    paidAt: null,
    paymentMethod: "",
    notes: ""
  };
  state.subscriptions.push(sub);
  return sub;
}
function openGroupModal(){
  const year = getActiveYear();
  openModal(`
    <header><h2>Add group</h2><button class="ghost-btn" id="closeModalBtn">Close</button></header>
    <div class="subgrid">
      <div><label class="mini">Group name</label><input id="gName" class="input" placeholder="A"/></div>
      <div><label class="mini">Day</label>
        <select id="gDay" class="input">${DAYS.map(d=>`<option>${d}</option>`).join("")}</select>
      </div>
      <div><label class="mini">Time</label><input id="gTime" class="input" type="time" value="16:00" /></div>
      <div><label class="mini">Monthly fee</label><input id="gFee" class="input" type="number" value="${year?.monthlyFee || state.meta.globalMonthlyFee || 0}" /></div>
      <div style="grid-column:1/-1"><label class="mini">Notes</label><textarea id="gNotes"></textarea></div>
    </div>
    <div class="actions" style="margin-top:12px">
      <button class="primary-btn" id="saveGroupBtn">Save</button>
    </div>
  `);
  $("#closeModalBtn").onclick = closeModal;
  $("#saveGroupBtn").onclick = ()=>{
    if(!year) return alert("Choose an academic year first");
    const name = $("#gName").value.trim();
    if(!name) return alert("Group name is required");
    state.groups.push({
      id: uid(),
      yearId: year.id,
      name,
      day: $("#gDay").value,
      time: $("#gTime").value,
      monthlyFee: Number($("#gFee").value || 0),
      notes: $("#gNotes").value.trim()
    });
    persist(); closeModal();
  };
}
function openPaymentModal(subId=null){
  const sub = subId ? state.subscriptions.find(s=>s.id===subId) : null;
  const year = getActiveYear();
  const students = getStudentsForYear(year.id);
  openModal(`
    <header><h2>${sub ? "Record payment" : "Add payment"}</h2><button class="ghost-btn" id="closeModalBtn">Close</button></header>
    <div class="subgrid">
      <div><label class="mini">Student</label>
        <select id="payStudent" class="input">
          ${students.map(st=>`<option value="${st.id}" ${st.id===sub?.studentId?'selected':''}>${st.name} (${st.code})</option>`).join("")}
        </select>
      </div>
      <div><label class="mini">Month</label><input id="payMonth" class="input" type="month" value="${(sub?.month || nowMonthKey())}" /></div>
      <div><label class="mini">Amount</label><input id="payAmount" class="input" type="number" value="${sub?.dueAmount || year.monthlyFee || 0}" /></div>
      <div><label class="mini">Method</label>
        <select id="payMethod" class="input">
          <option>Cash</option><option>Bank transfer</option><option>Vodafone Cash</option><option>Other</option>
        </select>
      </div>
      <div style="grid-column:1/-1"><label class="mini">Notes</label><textarea id="payNotes"></textarea></div>
    </div>
    <div class="actions" style="margin-top:12px">
      <button class="primary-btn" id="savePaymentBtn">Save payment</button>
    </div>
  `);
  $("#closeModalBtn").onclick = closeModal;
  $("#savePaymentBtn").onclick = ()=>{
    const studentId = $("#payStudent").value;
    const month = $("#payMonth").value;
    const amount = Number($("#payAmount").value || 0);
    let target = state.subscriptions.find(s => s.studentId === studentId && s.month === month);
    const student = studentById(studentId);
    if(!student) return alert("Choose a student");
    if(!target){
      target = {
        id: uid(),
        yearId: student.yearId,
        studentId,
        groupId: student.groupId,
        month,
        dueAmount: groupFee(student.groupId),
        paidAmount: 0,
        status: "unpaid",
        paidAt: null,
        paymentMethod: "",
        notes: ""
      };
      state.subscriptions.push(target);
    }
    target.dueAmount = groupFee(student.groupId);
    target.paidAmount = amount;
    target.status = amount > 0 ? "paid" : "unpaid";
    target.paidAt = amount > 0 ? Date.now() : null;
    target.paymentMethod = $("#payMethod").value;
    target.notes = $("#payNotes").value.trim();

    state.payments = state.payments.filter(p => !(p.subscriptionId === target.id));
    if(amount > 0){
      state.payments.push({
        id: uid(),
        subscriptionId: target.id,
        amount,
        paymentDate: Date.now(),
        method: target.paymentMethod,
        notes: target.notes
      });
    }
    persist(); closeModal();
  };
}
function cancelPayment(subId){
  const sub = state.subscriptions.find(s => s.id === subId);
  if(!sub) return;
  if(!confirm("Cancel this payment completely?")) return;
  sub.paidAmount = 0;
  sub.status = "unpaid";
  sub.paidAt = null;
  sub.paymentMethod = "";
  state.payments = state.payments.filter(p => p.subscriptionId !== subId);
  persist();
}
function deleteStudent(id){
  if(!confirm("Delete this student and all related records?")) return;
  state.students = state.students.filter(s => s.id !== id);
  const removedSubs = state.subscriptions.filter(s => s.studentId === id).map(s => s.id);
  state.subscriptions = state.subscriptions.filter(s => s.studentId !== id);
  state.payments = state.payments.filter(p => !removedSubs.includes(p.subscriptionId));
  persist();
}
function openArchiveReport(yearId, month){
  const rows = state.subscriptions.filter(s => s.yearId === yearId && s.month === month);
  const paid = rows.filter(r=>r.status === "paid");
  const unpaid = rows.filter(r=>r.status !== "paid");
  const collected = paid.reduce((a,b)=>a + Number(b.paidAmount || 0), 0);
  const due = rows.reduce((a,b)=>a + Number(b.dueAmount || 0), 0);
  openModal(`
    <header><h2>Archive report: ${month}</h2><button class="ghost-btn" id="closeModalBtn">Close</button></header>
    <div class="subgrid">
      <div class="card"><h4>Paid students</h4><div class="value">${paid.length}</div></div>
      <div class="card"><h4>Unpaid students</h4><div class="value">${unpaid.length}</div></div>
      <div class="card"><h4>Collected</h4><div class="value">${money(collected)}</div></div>
      <div class="card"><h4>Due</h4><div class="value">${money(due)}</div></div>
    </div>
    <div class="table-wrap" style="margin-top:12px">
      <table>
        <thead><tr><th>Student</th><th>Group</th><th>Status</th><th>Paid</th><th>Due</th></tr></thead>
        <tbody>
          ${rows.map(r=>{
            const st = studentById(r.studentId);
            const g = state.groups.find(x=>x.id===r.groupId);
            return `<tr><td>${st?.name||"—"}</td><td>${g?.name||"—"}</td><td>${r.status}</td><td>${money(r.paidAmount)}</td><td>${money(r.dueAmount)}</td></tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>
  `);
  $("#closeModalBtn").onclick = closeModal;
}
function wireActions(){
  $$(".nav button").forEach(btn => btn.onclick = ()=>{
    $$(".nav button").forEach(b=>b.classList.remove("active"));
    btn.classList.add("active");
    const view = btn.dataset.view;
    ["dashboard","students","subscriptions","archives","settings"].forEach(v => {
      $(`#${v}View`).classList.toggle("hidden", v !== view);
    });
  });
  $("#addYearBtn").onclick = openYearModal;
  $("#addStudentBtn").onclick = openStudentModal;
  $("#addGroupBtn").onclick = openGroupModal;
  $("#addPaymentBtn").onclick = () => openPaymentModal();
  $("#toggleThemeBtn").onclick = ()=>{
    state.meta.theme = (state.meta.theme === "dark" ? "light" : "dark");
    persist();
  };
  $("#searchInput").oninput = render;
  $("#saveSettingsBtn").onclick = ()=>{
    state.meta.globalMonthlyFee = Number($("#globalFeeInput").value || 0);
    state.meta.theme = $("#themeSelect").value;
    persist();
  };
  $("#themeSelect").onchange = ()=>{ state.meta.theme = $("#themeSelect").value; persist(); };
  $("#archiveYearSelect").onchange = renderArchive;
  $("#modalBackdrop").onclick = (e)=>{ if(e.target.id === "modalBackdrop") closeModal(); };
  $("#exportBtn").onclick = ()=>{
    const blob = new Blob([JSON.stringify(state, null, 2)], {type:"application/json"});
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "teacher-system-data.json" });
    a.click();
  };
  $("#importInput").onchange = async (e)=>{
    const file = e.target.files?.[0];
    if(!file) return;
    const txt = await file.text();
    try{
      const incoming = JSON.parse(txt);
      state = Object.assign(structuredClone(DEFAULT_STATE), incoming);
      persist();
    }catch(err){ alert("Invalid JSON"); }
  };
  window.addEventListener("click", (e)=>{
    const edit = e.target.closest("[data-edit-student]");
    const del = e.target.closest("[data-delete-student]");
    const pay = e.target.closest("[data-pay-sub]");
    const cancel = e.target.closest("[data-cancel-sub]");
    const viewM = e.target.closest("[data-view-month]");
    if(edit) openStudentModal(edit.dataset.editStudent);
    if(del) deleteStudent(del.dataset.deleteStudent);
    if(pay) openPaymentModal(pay.dataset.paySub);
    if(cancel) cancelPayment(cancel.dataset.cancelSub);
    if(viewM) openArchiveReport($("#archiveYearSelect").value, viewM.dataset.viewMonth);
  });
  window.addEventListener("storage", (e)=>{
    if(e.key === localKey && !syncReady){
      try{
        state = Object.assign(structuredClone(DEFAULT_STATE), JSON.parse(localStorage.getItem(localKey) || "{}"));
        render();
      }catch{}
    }
  });
}
async function initFirebase(){
  const cfg = window.FIREBASE_CONFIG;
  if(!cfg || !cfg.apiKey || !cfg.projectId) {
    syncReady = false;
    $("#syncHint").textContent = "No Firebase config found. Using local fallback only.";
    setStatus("Offline / Local demo", false, true);
    return;
  }
  const firebaseCfg = {
    ...cfg,
    databaseURL: cfg.databaseURL || `https://${cfg.projectId}-default-rtdb.firebaseio.com`
  };
  try{
    firebase.initializeApp(firebaseCfg);
    db = firebase.database();
    syncReady = true;
    $("#syncHint").textContent = "Firebase Realtime Database connected.";
    setStatus("Connected", true);
    firebase.database().ref(DATA_PATH).on("value", (snap)=>{
      const val = snap.val();
      if(val){
        state = Object.assign(structuredClone(DEFAULT_STATE), val);
        render();
      }else{
        persist();
      }
    });
  }catch(err){
    console.error(err);
    syncReady = false;
    $("#syncHint").textContent = "Firebase init failed. Falling back to local.";
    setStatus("Connection failed", false, false);
  }
}
async function boot(){
  loadLocal();
  ensureSeed();
  wireActions();
  await initFirebase();
  if(!syncReady) {
    saveLocal();
    setStatus("Local saved", true);
  }
  render();
}
boot();
