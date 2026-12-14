/**
 * ระบบจัดการการเรียนการสอน ป.จว. รุ่นที่ 1 (LMS) — ส่วนเซิร์ฟเวอร์
 *
 * หน้าเว็บ (docs/index.html) เรียกผ่าน doPost ใน Code.gs ด้วย action ที่ขึ้นต้นด้วย "lms"
 * ข้อมูลทั้งหมดเก็บในแท็บ "LMS …" ของ Google Sheet นี้ (คอลัมน์ json คือข้อมูลจริง คอลัมน์อื่นไว้อ่าน/แก้ง่าย)
 * แก้ค่าในคอลัมน์ที่อยู่ใน sheetEditable ได้โดยตรงใน Sheet (เช่น PIN, ชื่อ, ลิงก์คลิป, คำแนะนำอาจารย์)
 *
 * การเข้าสู่ระบบ (ตรวจที่เซิร์ฟเวอร์ทั้งหมด):
 *   นักศึกษา  เลขที่ (เช่น 01-043) หรือเลขลำดับ (043) + PIN (ตั้งต้น 1234 — ระบบจะชวนให้เปลี่ยนเมื่อเข้าครั้งแรก)
 *   อาจารย์ / TA  ชื่อผู้ใช้ + รหัสผ่าน (สุ่มให้ตอน setup ดูได้ใน Execution log และหน้า Admin)
 *   Admin  ชื่อผู้ใช้ admin + รหัสผ่านจาก INITIAL_ADMIN_PASSWORD ใน Seed.gs
 */

const LMS_SESSION_SECONDS = 6 * 60 * 60;
const LMS_MAX_JSON = 49000;

const LMS_COLL = {
  students: { sheet: 'LMS นักศึกษา', cols: ['code', 'seq', 'name', 'nickname', 'type', 'province', 'education', 'profession', 'status', 'pin', 'notes'],
    sheetEditable: ['name', 'nickname', 'type', 'province', 'education', 'profession', 'status', 'pin', 'notes'] },
  staff: { sheet: 'LMS บุคลากร', cols: ['role', 'username', 'password', 'displayName'], sheetEditable: ['username', 'password', 'displayName'] },
  sessions: { sheet: 'LMS ตารางเรียน', cols: ['date', 'time', 'title', 'type', 'instructor', 'location'],
    sheetEditable: ['date', 'time', 'title', 'type', 'instructor', 'location'] },
  replays: { sheet: 'LMS คลิปย้อนหลัง', cols: ['sessionId', 'date', 'title', 'url', 'notes'], sheetEditable: ['url', 'notes'] },
  attendance: { sheet: 'LMS เช็กชื่อ', cols: ['userId', 'sessionId', 'checkInTime', 'checkOutTime'], sheetEditable: ['checkInTime', 'checkOutTime'] },
  logs: { sheet: 'LMS บันทึกการปรึกษา', cols: ['studentId', 'studentCode', 'studentName', 'date', 'counselingMode', 'counselingDuration', 'instructorFeedback'],
    sheetEditable: ['instructorFeedback'] },
  selfAssessments: { sheet: 'LMS แบบประเมินตนเอง', cols: [], sheetEditable: [] },
  practiceByUser: { sheet: 'LMS บันทึกปฏิบัติธรรม', cols: ['daily30Rounds', 'daily30Minutes', 'classMinutes'], sheetEditable: [] },
  courseReflections: { sheet: 'LMS สะท้อนรายวิชา', cols: [], sheetEditable: [] },
  settings: { sheet: 'LMS ตั้งค่า', cols: [], sheetEditable: [] },
  // งานสอนของอาจารย์
  assignments: { sheet: 'LMS การบ้าน', cols: ['subject', 'title', 'dueDate', 'maxScore', 'createdBy'],
    sheetEditable: ['title', 'dueDate', 'maxScore'] },
  submissions: { sheet: 'LMS ส่งการบ้าน', cols: ['assignmentId', 'studentId', 'submittedAt', 'score', 'feedback', 'gradedBy'],
    sheetEditable: ['score', 'feedback'] },
  reviews: { sheet: 'LMS คะแนนอาจารย์', cols: ['studentId', 'subject', 'kind', 'score', 'maxScore', 'comment', 'by'],
    sheetEditable: ['score', 'maxScore', 'comment'] },
  // ลงชื่อเข้าสอนของอาจารย์และอาจารย์พิเศษ (15/12/2569)
  teachingLog: { sheet: 'LMS ลงชื่อเข้าสอน', cols: ['sessionId', 'date', 'sessionTitle', 'name', 'kind', 'org', 'topic', 'checkInTime', 'checkOutTime', 'note', 'recordedBy'],
    sheetEditable: [] },
  // โปรไฟล์ รูป และคำอวยพรวันเกิด (เอกสาร 15/12/2569)
  profiles: { sheet: 'LMS โปรไฟล์', cols: ['name', 'role', 'nickname', 'birthDay', 'birthMonth', 'showBirthday', 'acceptWishes'], sheetEditable: [] }, // ห้ามเพิ่ม/ลด cols: ตำแหน่งคอลัมน์ json ขึ้นกับจำนวนนี้
  profilePhotos: { sheet: 'LMS รูปโปรไฟล์', cols: [], sheetEditable: [] },
  birthdayWishes: { sheet: 'LMS คำอวยพรวันเกิด', cols: ['date'], sheetEditable: [] },
  // คลังเอกสารประกอบการสอน (เอกสาร 11/12/2569) — ไฟล์เก็บใน Google Drive โฟลเดอร์ "LMS เอกสารประกอบการสอน" · แท็บนี้เก็บรายการและลิงก์
  materials: { sheet: 'LMS เอกสารประกอบการสอน', cols: ['subject', 'session', 'title', 'kind', 'url', 'fileName', 'addedBy', 'addedAt'],
    sheetEditable: ['session', 'title', 'url'] },
  // ฝึกให้การปรึกษา (เอกสาร 14/12/2569)
  counselTopics: { sheet: 'LMS หัวข้อฝึกปรึกษา', cols: ['order', 'title', 'stageId', 'status', 'minCount', 'dueDate'], sheetEditable: [] },
  counselProgress: { sheet: 'LMS ความก้าวหน้าปรึกษา', cols: ['level', 'records', 'minutes'], sheetEditable: [] },
};

/** คลังเอกสาร: บทบาทที่เพิ่ม/ลบเอกสารได้ (อาจารย์เฉพาะรายวิชาของตน · Admin ทุกหมวด) — เพิ่ม 'ta' ได้ถ้าต้องการ */
const LMS_MATERIAL_ROLES = ['teacher', 'admin'];
/** หมวดที่ไม่ใช่รายวิชา: Admin และสังฆมิตตาเพิ่มได้ ('ทั่วไป' = หมวดเดิม เก็บไว้ให้ข้อมูลเก่าใช้ได้) */
const LMS_MATERIAL_EXTRA = ['เอกสารปฏิบัติธรรม', 'อื่นๆ', 'ทั่วไป'];
const LMS_MATERIAL_SUBJECTS = ['จว 001', 'จว 002', 'จว 003', 'จว 004'].concat(LMS_MATERIAL_EXTRA);
const LMS_MATERIAL_MAX_BYTES = 15 * 1024 * 1024;
const LMS_MATERIAL_FOLDER_NAME = 'LMS เอกสารประกอบการสอน ป.จว. รุ่นที่ 1';

/**
 * นักศึกษาที่ทำหน้าที่สังฆมิตตา (เอกสาร 11/12/2569) — Admin ติ๊ก "ทำหน้าที่สังฆมิตตา" ในทะเบียนนักศึกษา
 * ทำได้เพิ่มจากนักศึกษาทั่วไป: เช็กชื่อเข้า-ออกแทนเพื่อน · ดูว่าใครส่งการบ้านแล้ว (ไม่เห็นเนื้อหางานและคะแนน)
 * · เพิ่ม/แก้ไขการบ้านทุกรายวิชา (ลบและให้คะแนนไม่ได้) · เพิ่ม/แก้ไขคลังเอกสาร (ลบได้เฉพาะที่ตนเพิ่ม)
 */
const LMS_DUTY_SANGHAMITTA = 'สังฆมิตตา';
function lmsIsSanghaRec_(st) { return !!(st && Array.isArray(st.duties) && st.duties.indexOf(LMS_DUTY_SANGHAMITTA) >= 0); }
function lmsIsSangha_(s) { return !!(s && s.role === 'student' && s.sangha); }

/** บทบาทที่ให้คะแนน/สั่งการบ้าน และบทบาทที่เช็กชื่อนักศึกษาได้ (เพิ่ม 'ta' ได้ถ้าต้องการ) */
const LMS_GRADER_ROLES = ['teacher', 'admin'];
/** บทบาทที่อ่านและตรวจการบ้านฝึกให้การปรึกษาได้ (TA เพิ่มตามคำขอ 14/12/2569) */
const LMS_COUNSEL_REVIEWERS = ['teacher', 'ta', 'admin'];
const LMS_ATTENDANCE_ROLES = ['teacher', 'admin'];

/**
 * อาจารย์ผู้สอนตามรายวิชาและตอน (เอกสารแก้ไข 30/11/2569-01)
 * รหัสตอนใช้เป็นรหัส Login · อาจารย์ที่สอนหลายตอนใช้บัญชีเดียว (ใส่รหัสตอนใดก็ได้) · สิทธิ์ผูกกับรายวิชาของรหัสตอน
 * ในแท็บ "LMS บุคลากร" คอลัมน์ username เก็บรหัสตอนคั่นด้วย , (เช่น 001-01, 004-02) — แก้ในชีตได้
 */
const LMS_TEACHER_DEFAULT_PASSWORD = 'P123';
const LMS_INSTRUCTOR_JW003 = 'รศ.ดร.ประยูร สุยะใจ / ดร.วริทธิ์ตา จารุจินดา / ดร.แม่ชีโมลี สุทฺธิโมลิโพธิ / อาจารย์พนิดา มาสกุล';
const LMS_TEACHERS = [
  { id: 'T-THAWORN', displayName: 'พระมหาถาวร ถาวโร, ดร.', codes: ['001-01', '004-02'] },
  { id: 'T-SOMPOCH', displayName: 'ผศ.ดร.สมโภช ศรีวิจิตรวรกุล', codes: ['001-02'] },
  { id: 'T-KITTIPONG', displayName: 'ผศ.ดร.กิตติพงษ์ เนียมรอด', codes: ['001-03'] },
  { id: 'T-PHUTTHABUT', displayName: 'พระพุทธบุตร ชวโน, ดร.', codes: ['002-01'] },
  { id: 'T-SUCHON', displayName: 'พระสุชน สุชโน, ดร.', codes: ['002-02'] },
  { id: 'T-MANASANAN', displayName: 'ดร.มนัสนันท์ ประภัสสรพิทยา', codes: ['002-03', '004-03'] },
  { id: 'T-PRAYOON', displayName: 'รศ.ดร.ประยูร สุยะใจ', codes: ['003-01'] },
  { id: 'T-WARITTA', displayName: 'ดร.วริทธิ์ตา จารุจินดา', codes: ['003-02'] },
  { id: 'T-MOLEE', displayName: 'ดร.แม่ชีโมลี สุทฺธิโมลิโพธิ', codes: ['003-03'] },
  { id: 'T-PANIDA', displayName: 'อาจารย์พนิดา มาสกุล', codes: ['003-04'] },
  { id: 'T-SUTHEP', displayName: 'พระมหาสุเทพ สุทธิญาโณ, ผศ.ดร.', codes: ['004-01'] },
  { id: 'T-BENJAPORN', displayName: 'ดร.เบญจพร เตชะปรีชาวงศ์', codes: ['004-04'] },
];

/** รหัสตอนของบัญชีอาจารย์ (จากคอลัมน์ username) เช่น ['001-01', '004-02'] */
function lmsTeacherCodes_(acc) {
  return String((acc && acc.username) || '').split(/[,\s]+/).map(c => lmsArabic_(c).trim()).filter(c => /^\d{3}-\d{2}$/.test(c));
}
/** รายวิชาที่อาจารย์รับผิดชอบ เช่น ['จว 001', 'จว 004'] */
function lmsTeacherSubjects_(acc) {
  const out = [];
  lmsTeacherCodes_(acc).forEach(c => { const s = 'จว ' + c.slice(0, 3); if (out.indexOf(s) < 0) out.push(s); });
  return out;
}
function lmsArabic_(t) { return String(t || '').replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d))); }
/** รายวิชาของคาบเรียน (อ่านจากชื่อคาบ เช่น "จว 003 ...") — '' = ไม่ใช่คาบรายวิชา (ปฐมนิเทศ/ปฏิบัติธรรม) */
function lmsSessionSubject_(ses) {
  const m = lmsArabic_((ses && ses.title) || '').match(/จว\s*(\d{3})/);
  return m ? 'จว ' + m[1] : '';
}
/** ผู้ใช้นี้จัดการรายวิชานี้ได้หรือไม่ (admin ได้ทุกวิชา · อาจารย์เฉพาะวิชาของตน) */
function lmsCanSubject_(s, subj) {
  if (s.role === 'admin') return true;
  if (s.role !== 'teacher') return false;
  return (s.subjects || []).indexOf(subj) >= 0;
}

/**
 * ★ รันครั้งเดียวหลังอัปเดตโค้ด: ตั้งบัญชีอาจารย์ใหม่ตามตารางรายวิชา/ตอน (รหัสผ่าน P123)
 * - สำรองแท็บ "LMS บุคลากร" เดิมเป็นแท็บซ่อนก่อน
 * - ปิดบัญชีอาจารย์เดิมที่ไม่อยู่ในตาราง (คะแนน/คำแนะนำที่บันทึกไว้แล้วยังอยู่ครบ)
 * - ไม่แตะบัญชี Admin / TA และข้อมูลนักศึกษา
 * - แก้การสะกด "ถารวโร" → "ถาวโร" ในตารางเรียน
 * - ตั้งรายชื่ออาจารย์ผู้สอน จว 003 ในตารางเรียนตามตารางรายวิชา/ตอน
 * (รันซ้ำได้ — บัญชีที่เปลี่ยนรหัสผ่านแล้วจะคงรหัสผ่านเดิม)
 */
function lmsMigrateTeachers() {
  return withLock_(() => {
    const ss = ss_();
    const stamp = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HHmm');
    const sh = ss.getSheetByName(LMS_COLL.staff.sheet);
    if (sh && sh.getLastRow() > 1) sh.copyTo(ss).setName(('สำรอง LMS ' + stamp + ' staff').slice(0, 99)).hideSheet();

    const cur = lmsRead_('staff').map;
    const writes = {};
    Object.keys(cur).forEach(k => {
      if (cur[k].role === 'teacher' && !LMS_TEACHERS.some(t => t.id === k)) writes[k] = null;
    });
    LMS_TEACHERS.forEach(t => {
      const old = cur[t.id];
      writes[t.id] = { id: t.id, role: 'teacher', username: t.codes.join(', '), displayName: t.displayName,
        password: old && old.role === 'teacher' ? String(old.password) : LMS_TEACHER_DEFAULT_PASSWORD };
    });
    lmsWriteMany_('staff', writes, 'migrate-teachers');

    const ses = lmsRead_('sessions').map, fix = {};
    Object.keys(ses).forEach(k => {
      const v = ses[k];
      let ins = String(v.instructor || '').replace(/ถารวโร/g, 'ถาวโร');
      if (lmsSessionSubject_(v) === 'จว 003') ins = LMS_INSTRUCTOR_JW003;
      if (ins !== String(v.instructor || '')) fix[k] = Object.assign({}, v, { instructor: ins });
    });
    if (Object.keys(fix).length) lmsWriteMany_('sessions', fix, 'migrate-teachers');
    // คลิปย้อนหลังเก็บชื่อผู้สอนไว้ด้วย — แก้ให้ตรงกับตารางเรียน
    const sesNow = lmsRead_('sessions').map, rep = lmsRead_('replays').map, fixRep = {};
    Object.keys(rep).forEach(k => {
      const r = rep[k], ses = sesNow[r.sessionId];
      if (ses && r.instructor !== undefined && r.instructor !== ses.instructor) fixRep[k] = Object.assign({}, r, { instructor: ses.instructor });
    });
    if (Object.keys(fixRep).length) lmsWriteMany_('replays', fixRep, 'migrate-teachers');

    Logger.log('ตั้งบัญชีอาจารย์ ' + LMS_TEACHERS.length + ' ท่าน (รหัสผ่านเริ่มต้น ' + LMS_TEACHER_DEFAULT_PASSWORD + ') · แก้ชื่อผู้สอนในตารางเรียน ' + Object.keys(fix).length + ' คาบ · คลิปย้อนหลัง ' + Object.keys(fixRep).length + ' รายการ');
    LMS_TEACHERS.forEach(t => Logger.log(t.codes.join(', ') + '  ' + t.displayName));
  });
}

const LMS_DEFAULT_COURSE_INFO = {
  name: 'ประกาศนียบัตรการปรึกษาเชิงจิตวิทยาแนววิปัสสนาภาวนา (ป.จว. รุ่น 1)',
  batch: 'รุ่นที่ 1 • ภาคเรียนที่ 1/2569',
  institution: 'ภาควิชาจิตวิทยา คณะมนุษยศาสตร์ มหาวิทยาลัยมหาจุฬาลงกรณราชวิทยาลัย',
  classroom: 'ห้องเรียน A 103 อาคารเรียนรวม โซน A อ.วังน้อย จ.พระนครศรีอยุธยา',
  zoomId: '954 258 8616',
  zoomPass: '2569',
  zoomUrl: 'https://zoom.us/j/9542588616?pwd=CpVo50mPf46diys3KUNcNOe2BLoCyZ.1&omn=94812007508',
  classHours: '18:00 - 21:00 น.'
};

/* ═════════════════════════ ติดตั้ง (เรียกจาก setup() ใน Code.gs) ═════════════════════════ */

function lmsSetup_() {
  Object.keys(LMS_COLL).forEach(name => lmsSheet_(name));
  const who = 'setup';
  const created = [];

  if (!Object.keys(lmsRead_('settings').map).length) {
    lmsWriteMany_('settings', { courseInfo: LMS_DEFAULT_COURSE_INFO, postAssessmentLocked: { value: true } }, who);
  }
  if (!Object.keys(lmsRead_('staff').map).length) {
    const staff = {};
    if (typeof INITIAL_ADMIN_PASSWORD === 'undefined' || !INITIAL_ADMIN_PASSWORD) throw new Error('ยังไม่ได้กำหนด INITIAL_ADMIN_PASSWORD ใน Seed.gs');
    staff.admin = { id: 'admin', role: 'admin', username: 'admin', password: INITIAL_ADMIN_PASSWORD, displayName: 'ผู้ดูแลระบบหลักสูตร ป.จว.' };
    LMS_TEACHERS.forEach(t => {
      staff[t.id] = { id: t.id, role: 'teacher', username: t.codes.join(', '), password: LMS_TEACHER_DEFAULT_PASSWORD, displayName: t.displayName };
      created.push('อาจารย์ ' + t.codes.join(', ') + ' / ' + LMS_TEACHER_DEFAULT_PASSWORD);
    });
    (typeof LMS_SEED_TAS !== 'undefined' ? LMS_SEED_TAS : []).forEach(t => {
      staff[t.id] = { id: t.id, role: 'ta', username: t.username, password: lmsRandomPass_(), displayName: t.displayName };
      created.push('TA ' + t.username + ' / ' + staff[t.id].password);
    });
    lmsWriteMany_('staff', staff, who);
  }
  if (!Object.keys(lmsRead_('students').map).length) lmsSeedStudents_(who);
  if (!Object.keys(lmsRead_('sessions').map).length) lmsSeedSessions_(who);

  Logger.log('LMS พร้อมใช้งาน · Admin: ชื่อผู้ใช้ admin + รหัสผ่านจาก INITIAL_ADMIN_PASSWORD');
  if (created.length) Logger.log('รหัสผ่านอาจารย์/TA ที่สุ่มให้ (ดู/เปลี่ยนได้ในหน้า Admin):\n' + created.join('\n'));
}

function lmsSeedStudents_(who) {
  if (typeof LMS_SEED_STUDENTS === 'undefined') return;
  const m = {};
  LMS_SEED_STUDENTS.forEach(s => { m[s.id] = Object.assign({}, s, { pin: String(s.pin || '1234') }); });
  lmsWriteMany_('students', m, who);
}

function lmsSeedSessions_(who) {
  if (typeof LMS_SEED_SESSIONS === 'undefined') return;
  const ses = {}, rep = {};
  LMS_SEED_SESSIONS.forEach(s => {
    ses[s.id] = Object.assign({}, s);
    rep['REP-' + s.id] = { id: 'REP-' + s.id, sessionId: s.id, date: s.date, title: s.title, instructor: s.instructor, url: '', notes: '' };
  });
  lmsWriteMany_('sessions', ses, who);
  if (!Object.keys(lmsRead_('replays').map).length) lmsWriteMany_('replays', rep, who);
}

function lmsRandomPass_() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

/* ═════════════════════════ ตัวจัดการคำขอ ═════════════════════════ */

function lmsHandle_(body) {
  switch (body.action) {
    case 'lmsPublic': return lmsPublic_();
    case 'lmsLogin': return lmsLogin_(body);
    case 'lmsForgotPassword': return withLock_(() => lmsForgotPassword_(body));
  }
  const user = lmsAuth_(body.token);
  switch (body.action) {
    case 'lmsLoad': return Object.assign({ ok: true, version: LMS_VERSION, session: lmsPublicSession_(user) }, lmsData_(user));
    case 'lmsSave': return withLock_(() => lmsSave_(user, body.changes || {}, body.restore === true));
    case 'lmsChangePassword': return withLock_(() => lmsChangePassword_(user, body.oldPassword, body.newPassword));
    case 'lmsSetEmail': return withLock_(() => lmsSetEmail_(user, body.email));
    case 'lmsSetStudentEmail': return withLock_(() => lmsSetStudentEmail_(user, body.studentId, body.email));
    case 'lmsLogout':
      CacheService.getScriptCache().remove('lms:' + body.token);
      return { ok: true };
    case 'lmsClearTrial': return withLock_(() => lmsClear_(user, body.adminPassword, false));
    case 'lmsReset': return withLock_(() => lmsClear_(user, body.adminPassword, true));
    case 'lmsUploadMaterial': return lmsUploadMaterial_(user, body);
    case 'lmsSanghaAttendance': return withLock_(() => lmsSanghaAttendance_(user, body));
    case 'lmsCounselSave': return withLock_(() => lmsCounselSave_(user, body));
    case 'lmsCounselDelete': return withLock_(() => lmsCounselDelete_(user, body));
    case 'lmsCounselUpload': return lmsCounselUpload_(user, body);
    case 'lmsProfileSave': return withLock_(() => lmsProfileSave_(user, body));
    case 'lmsPhotos': return lmsPhotos_(user, body);
    case 'lmsWishSend': return withLock_(() => lmsWishSend_(user, body));
    case 'lmsWishesSeen': return withLock_(() => lmsWishesSeen_(user));
    case 'lmsWishDelete': return withLock_(() => lmsWishDelete_(user, body));
    case 'lmsTeachingSave': return withLock_(() => lmsTeachingSave_(user, body));
    case 'lmsTeachingDelete': return withLock_(() => lmsTeachingDelete_(user, body));
    case 'lmsSetClassTimes': return withLock_(() => lmsSetClassTimes_(user, body));
    default: throw new Error('ไม่รู้จัก action: ' + body.action);
  }
}

/** ข้อมูลก่อนเข้าสู่ระบบ: ชื่อหลักสูตร + รายชื่อบัญชีอาจารย์/TA (ไม่มีรหัสผ่าน) สำหรับ dropdown */
/** เวอร์ชันของ Lms.gs — หน้าเว็บใช้ตรวจว่าอัปเดต Apps Script แล้วหรือยัง */
const LMS_VERSION = '2026-12-15c';

function lmsPublic_() {
  const staff = lmsValues_(lmsRead_('staff').map);
  const pick = r => staff.filter(s => s.role === r).map(s => ({ id: s.id, username: s.username, displayName: s.displayName }));
  // อาจารย์ Login ด้วยรหัสตอน · ส่งเฉพาะรหัสตอน + ชื่ออาจารย์ (ภาษาไทย) ให้หน้า Login แสดงชื่อเมื่อพิมพ์รหัส
  const teacherDirectory = staff.filter(s => s.role === 'teacher').map(s => ({ codes: lmsTeacherCodes_(s), displayName: s.displayName }));
  return { ok: true, version: LMS_VERSION, courseInfo: lmsSettings_().courseInfo, teacherAccounts: [], teacherDirectory: teacherDirectory, taAccounts: pick('ta') };
}

function lmsLogin_(body) {
  const role = String(body.role || 'student');
  const code = String(body.code || '').trim();
  const pin = String(body.pin || '').trim();
  if (!code || !pin) throw new Error('กรุณากรอกรหัสประจำตัวและรหัสผ่าน');

  const cache = CacheService.getScriptCache();
  const failKey = 'lmsfail:' + hash_(role + ':' + code.toLowerCase());
  if (Number(cache.get('lmsfail:all') || 0) >= 60) throw new Error('มีการใส่รหัสผิดจำนวนมาก ระบบปิดการเข้าสู่ระบบชั่วคราว 10 นาที');
  if (Number(cache.get(failKey) || 0) >= 5) throw new Error('ใส่รหัสผ่านผิดเกิน 5 ครั้ง กรุณารอ 15 นาที');
  const fail = msg => {
    cache.put(failKey, String(Number(cache.get(failKey) || 0) + 1), 900);
    cache.put('lmsfail:all', String(Number(cache.get('lmsfail:all') || 0) + 1), 600);
    return new Error(msg);
  };

  let session = null, mustChangePin = false;
  if (role === 'student') {
    const lc = code.toLowerCase();
    const st = lmsValues_(lmsRead_('students').map).find(s => String(s.code).toLowerCase() === lc || String(s.seq).toLowerCase() === lc);
    if (!st) throw fail('ไม่พบรหัสนักศึกษาในระบบ กรุณาตรวจสอบอีกครั้ง');
    if (String(st.pin || '1234') !== pin) throw fail('รหัสผ่านไม่ถูกต้อง');
    session = { role: 'student', userId: st.id, username: st.code, displayName: st.name, subtitle: 'รหัส ' + st.code + ' • ' + st.type, sangha: lmsIsSanghaRec_(st) };
    mustChangePin = String(st.pin || '1234') === '1234' || !!st.mustChange;
  } else if (role === 'teacher' || role === 'ta' || role === 'admin') {
    const lc = lmsArabic_(code).toLowerCase();
    const acc = lmsValues_(lmsRead_('staff').map).find(s => s.role === role &&
      (role === 'teacher' ? lmsTeacherCodes_(s).indexOf(lc) >= 0 : String(s.username).toLowerCase() === lc));
    const label = { teacher: 'อาจารย์ผู้สอน', ta: 'ผู้ช่วยสอน (TA)', admin: 'ผู้ดูแลระบบ' }[role];
    if (!acc) throw fail(role === 'teacher' ? 'ไม่พบรหัสอาจารย์ (รหัสตอน) นี้ในระบบ เช่น 003-01' : 'ไม่พบบัญชี' + label + 'ในระบบ');
    if (String(acc.password) !== pin) throw fail('รหัสผ่าน' + label + 'ไม่ถูกต้อง');
    const sub = { teacher: 'คณาจารย์ผู้สอน • รหัส ' + lmsTeacherCodes_(acc).join(', '), ta: 'ผู้ช่วยสอน TA (' + acc.username + ')', admin: 'ผู้ดูแลระบบหลักสูตร ป.จว.' }[role];
    session = { role: role, userId: acc.id, username: acc.username, displayName: acc.displayName, subtitle: sub };
    if (role === 'teacher') {
      session.subjects = lmsTeacherSubjects_(acc);
      mustChangePin = String(acc.password) === LMS_TEACHER_DEFAULT_PASSWORD;
    }
    if (acc.mustChange) mustChangePin = true;
  } else {
    throw new Error('บทบาทไม่ถูกต้อง');
  }
  cache.remove(failKey);
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  cache.put('lms:' + token, JSON.stringify(session), LMS_SESSION_SECONDS);
  log_({ role: session.role === 'admin' ? 'admin' : session.role, name: session.displayName }, 'LMS เข้าสู่ระบบ', session.username, '');
  return Object.assign({ ok: true, version: LMS_VERSION, token: token, session: session, mustChangePin: mustChangePin }, lmsData_(session));
}

function lmsAuth_(token) {
  const fail = msg => { const e = new Error(msg); e.auth = true; return e; };
  if (!token) throw fail('กรุณาเข้าสู่ระบบ');
  const raw = CacheService.getScriptCache().get('lms:' + token);
  if (!raw) throw fail('หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่');
  const s = JSON.parse(raw);
  const coll = s.role === 'student' ? 'students' : 'staff';
  const acc = lmsRead_(coll).map[s.userId];
  if (!acc) throw fail('บัญชีของคุณถูกยกเลิกแล้ว');
  if (s.role === 'teacher') s.subjects = lmsTeacherSubjects_(acc); // อ่านใหม่ทุกครั้ง เผื่อแก้รหัสตอนในชีต
  if (s.role === 'student') s.sangha = lmsIsSanghaRec_(acc); // หน้าที่สังฆมิตตา — Admin เปลี่ยนได้ทุกเมื่อ
  return s;
}

function lmsPublicSession_(s) {
  const o = { role: s.role, userId: s.userId, username: s.username, displayName: s.displayName, subtitle: s.subtitle };
  if (s.role === 'teacher') o.subjects = s.subjects || [];
  if (s.role === 'student') o.sangha = !!s.sangha;
  return o;
}

/* ═════════════════════════ ข้อมูลตามสิทธิ์ ═════════════════════════ */

function lmsData_(s) {
  const isAdmin = s.role === 'admin', isStaff = s.role !== 'student', uid = s.userId;
  const omit = (o, k) => { const c = Object.assign({}, o); delete c[k]; return c; };

  const students = lmsValues_(lmsRead_('students').map);
  const staff = lmsValues_(lmsRead_('staff').map);
  const settings = lmsSettings_();
  const att = lmsRead_('attendance').map;
  const assess = lmsRead_('selfAssessments').map;
  const practice = lmsRead_('practiceByUser').map;
  const refl = lmsRead_('courseReflections').map;
  const byDate = (a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.id).localeCompare(String(b.id));
  const logNum = l => Number(String(l.id || '').replace(/\D/g, '')) || 0;

  const staffOf = role => staff.filter(x => x.role === role)
    .map(x => isAdmin ? { id: x.id, username: x.username, password: x.password, displayName: x.displayName, email: x.email || '' }
      : { id: x.id, username: x.username, displayName: x.displayName });
  const adminRow = staff.find(x => x.role === 'admin') || {};
  const filterKeys = (m, keep) => Object.keys(m).filter(keep).reduce((o, k) => (o[k] = m[k], o), {});
  // บันทึกการปรึกษารายบุคคล: เฉพาะเจ้าของ และผู้ตรวจ (อาจารย์ TA Admin) — สังฆมิตตาเห็นเฉพาะสถานะการส่ง
  const seeLogs = LMS_COUNSEL_REVIEWERS.indexOf(s.role) >= 0;
  const logsMap = lmsRead_('logs').map;
  const counsel = lmsCounselData_(s, logsMap, students);

  return {
    data: {
      counselTopics: counsel.topics,
      counselConfig: counsel.config,
      counselProgress: counsel.progress,
      teachingLog: lmsTeachingData_(s),
      social: lmsSocial_(s, students, staff),
      courseInfo: settings.courseInfo,
      postAssessmentLocked: settings.postAssessmentLocked,
      practiceLinks: settings.practiceLinks,
      studentCount: students.length,
      students: lmsStudentsFor_(s, students),
      teacherAccounts: staffOf('teacher'),
      taAccounts: staffOf('ta'),
      myEmail: String(((s.role === 'student' ? students.find(x => x.id === uid) : staff.find(x => x.id === uid)) || {}).email || ''),
      adminAuth: isAdmin ? { username: adminRow.username, password: adminRow.password, displayName: adminRow.displayName }
        : { displayName: adminRow.displayName || 'ผู้ดูแลระบบหลักสูตร ป.จว.' },
      sessions: lmsValues_(lmsRead_('sessions').map).sort(byDate),
      replays: lmsValues_(lmsRead_('replays').map).sort(byDate),
      attendance: isStaff ? att : filterKeys(att, k => k.indexOf(uid + '_') === 0),
      logs: lmsValues_(logsMap).filter(l => seeLogs || l.studentId === uid).sort((a, b) => logNum(b) - logNum(a)),
      selfAssessments: isStaff ? assess : filterKeys(assess, k => k === uid),
      // บุคลากรเห็นบันทึกปฏิบัติธรรมของนักศึกษาทุกคน (เพื่อตรวจ) · นักศึกษาเห็นของตนเอง
      practiceByUser: isStaff ? practice : filterKeys(practice, k => k === uid),
      courseReflections: isStaff ? refl : {},
      assignments: lmsValues_(lmsRead_('assignments').map).sort((a, b) =>
        String(a.subject || '').localeCompare(String(b.subject || '')) || String(a.dueDate || '').localeCompare(String(b.dueDate || ''))),
      submissions: isStaff ? lmsRead_('submissions').map : filterKeys(lmsRead_('submissions').map, k => lmsSubStudent_(k) === uid),
      reviews: isStaff ? lmsRead_('reviews').map : filterKeys(lmsRead_('reviews').map, k => k.indexOf(uid + '_') === 0),
      // สังฆมิตตา: รายชื่อเพื่อน เวลาเข้า-ออก และสถานะการส่งการบ้าน (ไม่มีข้อมูลใบสมัคร เนื้อหางาน หรือคะแนน)
      sangha: lmsIsSangha_(s) ? Object.assign(lmsSanghaData_(students, att), { counsel: lmsCounselFollowUp_(logsMap, students) }) : null,
      // คลังเอกสาร: ทุกบทบาทเห็นทุกรายการ (ไม่ส่ง fileId ให้หน้าเว็บ)
      materials: lmsValues_(lmsRead_('materials').map).map(m => omit(m, 'fileId'))
        .sort((a, b) => String(a.subject || '').localeCompare(String(b.subject || '')) || String(b.addedAt || '').localeCompare(String(a.addedAt || ''))),
    }
  };
}

/**
 * ข้อมูลนักศึกษาตามสิทธิ์ (เอกสาร 5/12/2569)
 * - Admin: ทุกอย่าง (รวมสถานะลงทะเบียน/ยอดชำระใน registration)
 * - อาจารย์: ข้อมูลใบสมัคร (application) ของทุกคน — ไม่เห็น registration และ PIN
 * - TA: เฉพาะชื่อ รหัส ประเภท สถานะ อีเมล กลุ่มในชั้นเรียน และหน้าที่ (สังฆมิตตา) — ไม่เห็นข้อมูลใบสมัคร
 * - นักศึกษา: เฉพาะของตนเอง รวมข้อมูลใบสมัครและการลงทะเบียนของตน — ไม่เห็นหมายเหตุ Admin และ PIN
 */
function lmsStudentsFor_(s, students) {
  const strip = (x, keys) => { const c = Object.assign({}, x); keys.forEach(k => delete c[k]); return c; };
  if (s.role === 'admin') return students;
  if (s.role === 'teacher') return students.map(x => strip(x, ['pin', 'registration']));
  // TA เห็นกลุ่มในชั้นเรียนและทีมสังฆมิตตาด้วย (เอกสาร 11.12.69) — ยังไม่เห็นข้อมูลใบสมัคร
  // TA (เอกสาร 11.12.69 ครั้งที่ 3): ดูทะเบียนและกลุ่มต่าง ๆ — ส่งกลุ่มตามพื้นฐานที่คำนวณแล้ว ไม่ส่งข้อมูลใบสมัครและยอดชำระ
  if (s.role === 'ta') return students.map(x => ({ id: x.id, code: x.code, seq: x.seq, name: x.name, nickname: x.nickname, type: x.type, status: x.status, email: x.email || '',
    province: x.province || '', education: x.education || '', profession: x.profession || '',
    classGroup: x.classGroup || '', groupName: x.groupName || '', duties: Array.isArray(x.duties) ? x.duties : [], profileGroup: lmsProfileGroup_(x) }));
  // นักศึกษา: ข้อมูลของตนเอง รวมข้อมูลการลงทะเบียนของตน (ไม่รวมหมายเหตุของ Admin และ PIN)
  return students.filter(x => x.id === s.userId).map(x => {
    const c = strip(x, ['pin']);
    if (c.registration) { c.registration = Object.assign({}, c.registration); delete c.registration.note; }
    return c;
  });
}

/** กลุ่มตามพื้นฐาน 1–4 (ตรงกับ autoProfileGroup ในหน้าเว็บ) — ใช้ค่าที่ Admin กำหนดเองก่อน */
function lmsProfileGroup_(st) {
  const n = Number(st.profileGroup);
  if (n >= 1 && n <= 4) return n;
  const no = v => { const t = String(v || '').trim(); return !t || /^(-|–|ไม่|no\b|none|n\/a)/i.test(t); };
  const med0 = st.meditation || {}, cou = st.counseling || {};
  const yrs = Number((String(med0.years || '').match(/[\d.]+/) || [0])[0]) || 0;
  const med = yrs >= 10 || /สม่ำเสมอ|ต่อเนื่อง|เป็นประจำ/.test(String(med0.hasPracticed || ''));
  const psy = !no(cou.hasExperience) || (!cou.hasExperience && !no(cou.details));
  return med && psy ? 1 : med ? 2 : psy ? 3 : 4;
}

/** Admin / TA แก้อีเมลลืมรหัสผ่านของนักศึกษา (กรณีพิมพ์ผิดหรืออีเมลใช้ไม่ได้) */
function lmsSetStudentEmail_(s, studentId, email) {
  if (s.role !== 'admin' && s.role !== 'ta') throw new Error('เฉพาะผู้ดูแลระบบหรือผู้ช่วยสอน (TA)');
  const raw = String(email || '').trim();
  const norm = lmsEmailNorm_(raw);
  if (raw && !norm) throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
  const st = lmsRead_('students').map[String(studentId || '')];
  if (!st) throw new Error('ไม่พบนักศึกษา');
  lmsWriteMany_('students', { [st.id]: Object.assign({}, st, { email: norm }) }, s.username);
  return Object.assign({ ok: true }, lmsData_(s));
}

/**
 * ★ นำเข้ารายชื่อ + ข้อมูลใบสมัครจาก LmsRoster.gs (ประกาศรายชื่อ 5/12/2569 + ไฟล์ VOCP_admissions_codes)
 * - จับคู่ด้วยรหัส (เช่น 01-043): มีแล้ว = เติมข้อมูลใบสมัคร/ลงทะเบียน (ไม่แตะ PIN การเช็กชื่อ หรือบันทึกอื่น)
 * - ยังไม่มี = เพิ่มนักศึกษาใหม่ PIN 1234
 * - ไม่ลบใคร: คนที่อยู่ในระบบแต่ไม่อยู่ในรายชื่อใหม่ จะแสดงใน Execution log ให้ตรวจ
 * - อีเมลลืมรหัสผ่าน: ใช้อีเมลจากใบสมัคร เฉพาะคนที่ยังไม่มีอีเมลในระบบ
 * - สำรองแท็บ "LMS นักศึกษา" เป็นแท็บซ่อนก่อนทุกครั้ง · รันซ้ำได้
 */
function lmsImportRoster() {
  if (typeof LMS_ROSTER === 'undefined' || !LMS_ROSTER.length) throw new Error('ไม่พบ LMS_ROSTER ใน LmsRoster.gs');
  return withLock_(() => {
    const ss = ss_();
    const stamp = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HHmm');
    const sh = ss.getSheetByName(LMS_COLL.students.sheet);
    if (sh && sh.getLastRow() > 1) sh.copyTo(ss).setName(('สำรอง LMS ' + stamp + ' students').slice(0, 99)).hideSheet();
    const cur = lmsRead_('students').map;
    const byCode = {};
    Object.keys(cur).forEach(k => { byCode[String(cur[k].code || '').trim()] = cur[k]; });
    const writes = {}, added = [], updated = [];
    LMS_ROSTER.forEach(r => {
      const old = byCode[r.code];
      const app = r.application || {};
      const base = old ? Object.assign({}, old) : { id: 'ST-' + r.code, code: r.code, seq: r.seq, pin: '1234', status: 'กำลังศึกษา', notes: '' };
      const rec = Object.assign(base, {
        name: r.name || base.name, type: r.type || base.type, nickname: base.nickname || app.nickname || '',
        province: app.province || base.province || '', education: app.education || base.education || '',
        profession: app.profession || base.profession || '',
        application: app, registration: Object.assign({}, base.registration || {}, r.registration || {}),
      });
      if (!rec.email) rec.email = lmsEmailNorm_(app.email);
      writes[rec.id] = rec;
      (old ? updated : added).push(r.code + ' ' + rec.name);
    });
    lmsWriteMany_('students', writes, 'import-roster');
    const rosterCodes = LMS_ROSTER.map(r => r.code);
    const notInRoster = Object.keys(cur).map(k => cur[k]).filter(x => rosterCodes.indexOf(String(x.code || '').trim()) < 0);
    Logger.log('นำเข้ารายชื่อ: อัปเดต ' + updated.length + ' คน · เพิ่มใหม่ ' + added.length + ' คน · รวมในระบบ ' + Object.keys(lmsRead_('students').map).length + ' คน');
    if (added.length) Logger.log('เพิ่มใหม่ (PIN 1234):\n' + added.join('\n'));
    if (notInRoster.length) Logger.log('⚠️ อยู่ในระบบแต่ไม่อยู่ในรายชื่อใหม่ (ยังไม่ลบ — ให้ Admin ตรวจ):\n' + notInRoster.map(x => x.code + ' ' + x.name).join('\n'));
  });
}

/** key ของการส่งการบ้าน = "<assignmentId>_<studentId>" */
function lmsSubStudent_(key) { const i = String(key).indexOf('_'); return i < 0 ? '' : String(key).slice(i + 1); }
function lmsSubAssignment_(key) { const i = String(key).indexOf('_'); return i < 0 ? '' : String(key).slice(0, i); }

function lmsSettings_() {
  const m = lmsRead_('settings').map;
  return {
    courseInfo: Object.assign({}, LMS_DEFAULT_COURSE_INFO, m.courseInfo || {}),
    postAssessmentLocked: m.postAssessmentLocked ? !!m.postAssessmentLocked.value : true,
    practiceLinks: lmsPracticeLinks_(m.practiceLinks),
  };
}

/** ลิงก์เอกสารส่วนปฏิบัติธรรม (แบบฟอร์ม คู่มือ โปรแกรม 28 วัน) ที่ Admin ตั้งไว้ — เก็บเฉพาะลิงก์ http(s) */
function lmsPracticeLinks_(v) {
  const okUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim().slice(0, 600) : '';
  const item = x => ({ title: String((x && x.title) || '').slice(0, 200), url: okUrl(x && x.url) });
  const o = v || {};
  return {
    forms: (Array.isArray(o.forms) ? o.forms : []).map(item).filter(x => x.url).slice(0, 20),
    manual: item(o.manual),
    program28: item(o.program28),
  };
}

/* ═════════════════════════ บันทึกการเปลี่ยนแปลง (ตรวจสิทธิ์ทีละรายการ) ═════════════════════════ */

function lmsSave_(s, changes, restore) {
  const isAdmin = s.role === 'admin', uid = s.userId;
  const applied = [], skipped = [];
  const settingsNow = lmsSettings_();
  const writes = {}; // coll -> {key: obj|null}
  const put = (coll, key, val) => { (writes[coll] = writes[coll] || {})[key] = val; applied.push(coll + ':' + key); };
  const skip = (coll, key, why) => skipped.push(coll + ':' + key + (why ? ' (' + why + ')' : ''));
  const cache = {};
  const cur = coll => cache[coll] || (cache[coll] = lmsRead_(coll).map);

  Object.keys(changes).forEach(clientColl => {
    const items = changes[clientColl] || {};
    Object.keys(items).forEach(key => {
      const val = items[key];
      const isDel = val === null;
      try {
        switch (clientColl) {
          case 'students':
            if (!isAdmin) return skip(clientColl, key);
            if (isDel) return put('students', key, null);
            {
              const oldSt = cur('students')[key] || {};
              const pin = String(val.pin || oldSt.pin || '1234');
              const st = Object.assign({}, val, { id: key, pin: pin, email: lmsEmailNorm_(val.email !== undefined ? val.email : oldSt.email) });
              if (oldSt.mustChange && pin === String(oldSt.pin)) st.mustChange = true; else delete st.mustChange;
              return put('students', key, st);
            }

          case 'teacherAccounts':
          case 'taAccounts': {
            if (!isAdmin) return skip(clientColl, key);
            const role = clientColl === 'teacherAccounts' ? 'teacher' : 'ta';
            const old = cur('staff')[key];
            if (old && old.role === 'admin') return skip(clientColl, key, 'admin');
            if (isDel) return put('staff', key, null);
            const pass = String(val.password || (old || {}).password || (role === 'teacher' ? LMS_TEACHER_DEFAULT_PASSWORD : lmsRandomPass_()));
            const acc = { id: key, role: role, username: String(val.username || ''), password: pass, displayName: String(val.displayName || ''),
              email: lmsEmailNorm_(val.email !== undefined ? val.email : (old || {}).email) };
            if (old && old.mustChange && pass === String(old.password)) acc.mustChange = true;
            return put('staff', key, acc);
          }

          case 'sessions':
          case 'courseReflections':
            if (!isAdmin) return skip(clientColl, key);
            return put(clientColl, key, isDel ? null : Object.assign({}, val, clientColl === 'sessions' ? { id: key } : {}));

          case 'settings':
            if (!isAdmin) return skip(clientColl, key);
            if (key === 'courseInfo') return put('settings', 'courseInfo', val || {});
            if (key === 'postAssessmentLocked') return put('settings', 'postAssessmentLocked', { value: !!(val && val.value) });
            if (key === 'practiceLinks') return put('settings', 'practiceLinks', lmsPracticeLinks_(val));
            if (key === 'counselConfig') return put('settings', 'counselConfig', lmsCounselConfig_(val));
            return skip(clientColl, key);

          case 'replays': {
            // Admin ทุกอย่าง · TA และสังฆมิตตา (เอกสาร 11.12.69) ใส่/แก้ลิงก์คลิปและหมายเหตุได้ แต่ลบคาบไม่ได้
            if (!(isAdmin || s.role === 'ta' || lmsIsSangha_(s))) return skip(clientColl, key);
            if (isDel) return isAdmin ? put('replays', key, null) : skip(clientColl, key);
            const old = cur('replays')[key] || {};
            const merged = isAdmin ? Object.assign({}, val) : Object.assign({}, old, {
              url: val.url, notes: val.notes, uploadedFileName: val.uploadedFileName, uploadedFileSize: val.uploadedFileSize, uploadedBy: val.uploadedBy });
            if (/^blob:/i.test(String(merged.url || ''))) merged.url = ''; // คลิปที่เลือกจากเครื่องเปิดได้เฉพาะเครื่องนั้น
            merged.id = key;
            return put('replays', key, merged);
          }

          case 'attendance': {
            // เวลาเข้า-ออกที่บันทึกแทนใช้ lmsSetClassTimes_ · การบันทึกสถานะ/หมายเหตุจากหน้าที่เปิดค้างไว้ต้องไม่ทับหรือลบเวลาที่คนอื่นเพิ่งเช็ก
            if (isAdmin) {
              const old = cur('attendance')[key];
              if (isDel || restore || !old) return put('attendance', key, val);
              const next = Object.assign({}, val);
              [['checkInTime', 'proxyCheckInBy'], ['checkOutTime', 'proxyCheckOutBy']].forEach(([f, by]) => {
                if (!old[f]) return;
                next[f] = old[f];
                if (old[by]) next[by] = old[by]; else delete next[by];
              });
              return put('attendance', key, next);
            }
            if (isDel) return skip(clientColl, key);
            if (key.indexOf(uid + '_') === 0) {
              // บันทึกของตนเอง — คงผลที่อาจารย์บันทึกไว้ (สถานะ เวลาที่อาจารย์เช็กแทน และ comment)
              const old = cur('attendance')[key] || {};
              const mine = Object.assign({}, val);
              ['teacherStatus', 'teacherNote', 'markedBy', 'markedAt', 'proxyCheckInBy', 'proxyCheckOutBy',
                'reflectionComment', 'reflectionCommentBy', 'reflectionCommentAt'].forEach(f => { if (old[f] !== undefined) mine[f] = old[f]; else delete mine[f]; });
              [['checkInTime', 'proxyCheckInBy'], ['checkOutTime', 'proxyCheckOutBy']].forEach(([f, by]) => { if (old[f] && (!mine[f] || old[by])) mine[f] = old[f]; });
              return put('attendance', key, mine);
            }
            if (s.role === 'ta') {
              // TA: บันทึกเวลาเข้า/ออกแทนนักศึกษาได้ (รวมย้อนหลัง) เพื่อคำนวณชั่วโมงปฏิบัติธรรมในชั้นเรียน — ไม่แก้สถานะ/comment
              const old = cur('attendance')[key] || {};
              const next = Object.assign({}, old);
              const str = v => String(v == null ? '' : v);
              let changed = false;
              [['checkInTime', 'proxyCheckInBy'], ['checkOutTime', 'proxyCheckOutBy']].forEach(([f, by]) => {
                const v = str(val[f]);
                if (v && !old[f]) { next[f] = v; next[by] = s.displayName; changed = true; }
              });
              return changed ? put('attendance', key, next) : skip(clientColl, key, 'TA แก้ได้เฉพาะเวลาเข้า-ออก');
            }
            if (LMS_ATTENDANCE_ROLES.indexOf(s.role) >= 0) {
              // อาจารย์: เฉพาะคาบของรายวิชาที่ตนรับผิดชอบ
              const sesId = key.slice(key.indexOf('_') + 1);
              if (!lmsCanSubject_(s, lmsSessionSubject_(cur('sessions')[sesId]))) return skip(clientColl, key, 'ไม่ใช่รายวิชาของท่าน');
              const old = cur('attendance')[key] || {};
              const now = new Date().toISOString();
              const next = Object.assign({}, old);
              const str = v => String(v == null ? '' : v);
              // สถานะ มา/สาย/ลา/ขาด และหมายเหตุ
              if (str(val.teacherStatus) !== str(old.teacherStatus) || str(val.teacherNote) !== str(old.teacherNote)) {
                Object.assign(next, { teacherStatus: str(val.teacherStatus), teacherNote: str(val.teacherNote), markedBy: s.displayName, markedAt: now });
              }
              // เช็กชื่อเข้า/ออกแทนนักศึกษา (ลบได้เฉพาะเวลาที่อาจารย์เช็กแทนไว้)
              [['checkInTime', 'proxyCheckInBy'], ['checkOutTime', 'proxyCheckOutBy']].forEach(([f, by]) => {
                const v = str(val[f]);
                if (v && !old[f]) { next[f] = v; next[by] = s.displayName; }
              });
              // comment ต่อการสะท้อนการเรียนรู้ประจำคาบ
              if (str(val.reflectionComment) !== str(old.reflectionComment)) {
                Object.assign(next, { reflectionComment: str(val.reflectionComment), reflectionCommentBy: s.displayName, reflectionCommentAt: now });
              }
              return put('attendance', key, next);
            }
            return skip(clientColl, key);
          }

          case 'assignments': {
            if (lmsIsSangha_(s)) {
              // สังฆมิตตา: เพิ่ม/แก้ไขการบ้านได้ทุกรายวิชา · ลบไม่ได้ · เกณฑ์คะแนนคงตามเดิม
              if (isDel) return skip(clientColl, key, 'สังฆมิตตาลบการบ้านไม่ได้');
              const old = cur('assignments')[key];
              if (SUBJECTS_LMS_.indexOf(String(val.subject || '')) < 0) return skip(clientColl, key, 'รายวิชาไม่ถูกต้อง');
              const str = v => String(v == null ? '' : v).slice(0, 4000);
              return put('assignments', key, Object.assign({}, old || {}, {
                id: key, subject: String(val.subject), sessionId: str(val.sessionId), assignedDate: str(val.assignedDate),
                title: str(val.title).slice(0, 200), detail: str(val.detail), dueDate: str(val.dueDate),
                maxScore: old ? old.maxScore : String(Number(val.maxScore) || 3),
                createdBy: old ? old.createdBy : s.displayName + ' (สังฆมิตตา)',
                createdAt: old ? old.createdAt : new Date().toISOString(),
                editedBy: s.displayName + ' (สังฆมิตตา)', editedAt: new Date().toISOString() }));
            }
            if (LMS_GRADER_ROLES.indexOf(s.role) < 0) return skip(clientColl, key);
            const old = cur('assignments')[key] || {};
            if (cur('assignments')[key] && !lmsCanSubject_(s, old.subject)) return skip(clientColl, key, 'ไม่ใช่รายวิชาของท่าน');
            if (isDel) return put('assignments', key, null);
            if (!lmsCanSubject_(s, val.subject)) return skip(clientColl, key, 'ไม่ใช่รายวิชาของท่าน');
            return put('assignments', key, Object.assign({}, val, { id: key, createdBy: old.createdBy || s.displayName,
              maxScore: String(Number(val.maxScore) || 0) }));
          }

          case 'submissions': {
            const old = cur('submissions')[key];
            const sid = lmsSubStudent_(key), aid = lmsSubAssignment_(key);
            if (s.role === 'student') {
              if (sid !== uid || isDel) return skip(clientColl, key);
              if (!cur('assignments')[aid]) return skip(clientColl, key, 'ไม่มีการบ้านนี้');
              if (val.reactOnly) {
                // นักศึกษาส่ง Emoji ขอบคุณ/ให้กำลังใจกลับ — ไม่ถือเป็นการส่งงานใหม่
                if (!old) return skip(clientColl, key, 'ยังไม่ได้ส่งงาน');
                return put('submissions', key, Object.assign({}, old, { studentEmoji: lmsEmoji_(val.studentEmoji), studentEmojiAt: new Date().toISOString() }));
              }
              const keep = old ? { score: old.score, feedback: old.feedback, gradedBy: old.gradedBy, gradedAt: old.gradedAt,
                teacherEmoji: old.teacherEmoji, teacherEmojiBy: old.teacherEmojiBy, studentEmoji: old.studentEmoji, studentEmojiAt: old.studentEmojiAt } : {};
              return put('submissions', key, Object.assign({ assignmentId: aid, studentId: uid }, {
                text: String(val.text || ''), link: String(val.link || ''), submittedAt: new Date().toISOString() }, keep));
            }
            if (LMS_GRADER_ROLES.indexOf(s.role) < 0) return skip(clientColl, key);
            if (!lmsCanSubject_(s, (cur('assignments')[aid] || {}).subject)) return skip(clientColl, key, 'ไม่ใช่รายวิชาของท่าน');
            if (isDel) return isAdmin ? put('submissions', key, null) : skip(clientColl, key);
            if (val.reactOnly) {
              if (!old) return skip(clientColl, key, 'นักศึกษายังไม่ได้ส่งงาน');
              return put('submissions', key, Object.assign({}, old, { teacherEmoji: lmsEmoji_(val.teacherEmoji), teacherEmojiBy: s.displayName }));
            }
            return put('submissions', key, Object.assign({ assignmentId: aid, studentId: sid }, old || {}, {
              score: val.score === '' || val.score == null ? '' : String(Number(val.score) || 0),
              feedback: String(val.feedback || ''), gradedBy: s.displayName, gradedAt: new Date().toISOString() },
              val.teacherEmoji !== undefined ? { teacherEmoji: lmsEmoji_(val.teacherEmoji), teacherEmojiBy: s.displayName } : {}));
          }

          case 'reviews': {
            // TA บันทึกได้เฉพาะผลตรวจการบ้านฝึกให้การปรึกษา (_ct_) · ลบผลตรวจไม่ได้
            if (LMS_GRADER_ROLES.indexOf(s.role) < 0 && !(LMS_COUNSEL_REVIEWERS.indexOf(s.role) >= 0 && key.indexOf('_ct_') > 0 && !isDel)) return skip(clientColl, key);
            // คะแนนรายวิชา (key = <studentId>_จว 00x_<kind>) ผูกกับวิชาของอาจารย์
            const subjInKey = (lmsArabic_(key).match(/_(จว \d{3})_/) || [])[1];
            if (subjInKey && !lmsCanSubject_(s, subjInKey)) return skip(clientColl, key, 'ไม่ใช่รายวิชาของท่าน');
            if (isDel) return put('reviews', key, null);
            if (key.indexOf('_ct_') > 0) {
              // ผลตรวจการบ้านฝึกปรึกษารายชุด: ผ่าน / ขอให้ปรับปรุง
              if (['passed', 'revise'].indexOf(val.status) < 0) return skip(clientColl, key, 'สถานะไม่ถูกต้อง');
              const i = key.indexOf('_ct_'), rsid = key.slice(0, i), tid = key.slice(i + 4);
              if (!lmsValues_(cur('logs')).some(l => l.studentId === rsid && l.topicId === tid)) return skip(clientColl, key, 'ยังไม่มีบันทึกในชุดนี้');
              return put('reviews', key, { studentId: rsid, subject: '', kind: 'การบ้านฝึกปรึกษา', topicId: tid, status: val.status,
                score: /^[1-3]$/.test(String(val.score)) ? String(val.score) : '', maxScore: '3', comment: lmsCut_(val.comment, 4000), by: s.displayName, at: new Date().toISOString() });
            }
            return put('reviews', key, Object.assign({}, val, { by: s.displayName, at: new Date().toISOString() }));
          }

          case 'practiceByUser':
            if (!isAdmin && key !== uid) return skip(clientColl, key);
            return put('practiceByUser', key, isDel ? null : val);

          case 'selfAssessments': {
            if (isAdmin) return put('selfAssessments', key, val);
            if (s.role !== 'student' || key !== uid || isDel) return skip(clientColl, key);
            const old = cur('selfAssessments')[key] || {};
            const merged = Object.assign({}, val);
            if (settingsNow.postAssessmentLocked) { if (old.post) merged.post = old.post; else delete merged.post; }
            return put('selfAssessments', key, merged);
          }

          case 'logs': {
            if (isDel) return isAdmin ? put('logs', key, null) : skip(clientColl, key);
            const old = cur('logs')[key];
            // Admin เขียนทั้งรายการได้เฉพาะตอน Restore/เพิ่มใหม่ · ปกติบันทึกเฉพาะ comment/ผลประเมิน/Emoji เพื่อไม่ทับสิ่งที่นักศึกษาเพิ่งแก้
            if (isAdmin && (restore || !old)) return put('logs', key, Object.assign({}, val, { id: key }));
            if (s.role === 'student') {
              if (old && old.studentId !== uid) return skip(clientColl, key);
              // เนื้อหาบันทึกแก้ผ่าน lmsCounselSave_ เท่านั้น (ตรวจหัวข้อ เวลา และสิทธิ์) — ทางนี้ใช้ส่ง Emoji กลับ
              if (old) return put('logs', key, Object.assign({}, old, { studentEmoji: lmsEmoji_(val.studentEmoji) }));
              const me = cur('students')[uid] || {};
              const legacy = {};
              ['date', 'counselingDuration', 'counselingHours', 'counselingMinutes', 'counselingMode', 'conversationWith', 'selfObsBefore', 'selfObsDuring', 'selfObsAfter', 'strengthWell', 'areaImprove', 'counselingNote']
                .forEach(f => { if (val[f] !== undefined) legacy[f] = typeof val[f] === 'number' ? val[f] : lmsCut_(val[f], 6000); });
              return put('logs', key, Object.assign(legacy, { id: key, studentId: uid, studentCode: me.code || '', studentName: me.name || '', instructorFeedback: '', createdAt: new Date().toISOString() }));
            }
            // TA: เขียน Comment และส่ง Emoji ได้ · แก้คะแนนรายบันทึกที่นำไปรวมรายวิชาไม่ได้
            if (s.role === 'ta' && old) return put('logs', key, Object.assign({}, old,
              String(val.instructorFeedback || '') !== String(old.instructorFeedback || '') ? { instructorFeedback: lmsCut_(val.instructorFeedback, 4000), reviewedBy: s.displayName, reviewedAt: new Date().toISOString() } : {},
              String(val.teacherEmoji || '') !== String(old.teacherEmoji || '') ? { teacherEmoji: lmsEmoji_(val.teacherEmoji), teacherEmojiBy: s.displayName } : {}));
            if (LMS_GRADER_ROLES.indexOf(s.role) < 0) return skip(clientColl, key);
            if (!old) return put('logs', key, Object.assign({}, val, { id: key, instructorFeedback: s.role === 'teacher' ? (val.instructorFeedback || '') : '' }));
            if (LMS_GRADER_ROLES.indexOf(s.role) >= 0 && String(val.subject || old.subject || '') && !lmsCanSubject_(s, String(val.subject || old.subject)))
              return skip(clientColl, key, 'ไม่ใช่รายวิชาของท่าน');
            if (LMS_GRADER_ROLES.indexOf(s.role) >= 0) return put('logs', key, Object.assign({}, old, {
              instructorFeedback: String(val.instructorFeedback || ''), subject: String(val.subject || old.subject || ''),
              score: val.score === undefined ? (old.score === undefined ? '' : old.score)
                : (val.score === '' || val.score === null ? '' : String(Number(val.score) || 0)),
              maxScore: String(Number(val.maxScore) || Number(old.maxScore) || 10),
              reviewedBy: s.displayName, reviewedAt: new Date().toISOString() },
              String(val.teacherEmoji || '') !== String(old.teacherEmoji || '') ? { teacherEmoji: lmsEmoji_(val.teacherEmoji), teacherEmojiBy: s.displayName } : {}));
            return skip(clientColl, key);
          }

          case 'counselTopics': {
            if (!isAdmin) return skip(clientColl, key);
            const isDefault = LMS_COUNSEL_DEFAULT_TOPICS.some(t => t.id === key);
            if (isDel) {
              if (lmsValues_(cur('logs')).some(l => l.topicId === key)) return skip(clientColl, key, 'มีผู้บันทึกแล้ว ให้ปิดหรือเก็บเข้าคลังแทน');
              return put('counselTopics', key, isDefault ? { id: key, deleted: true } : null);
            }
            return put('counselTopics', key, lmsCounselTopicClean_(val, cur('counselTopics')[key] || LMS_COUNSEL_DEFAULT_TOPICS.find(t => t.id === key), key));
          }

          case 'teachingLog': // หน้าเว็บใช้ lmsTeachingSave · ช่องทางนี้ใช้ตอน Admin กู้คืนข้อมูลสำรองเท่านั้น
            if (!isAdmin || !restore) return skip(clientColl, key);
            return put('teachingLog', key, isDel ? null : Object.assign({}, val, { id: key }));

          case 'materials': {
            if (LMS_MATERIAL_ROLES.indexOf(s.role) < 0 && !lmsIsSangha_(s)) return skip(clientColl, key);
            const old = cur('materials')[key];
            if (old && !lmsCanMaterial_(s, old.subject)) return skip(clientColl, key, 'ไม่ใช่รายวิชาของท่าน');
            if (isDel && lmsIsSangha_(s) && (!old || old.addedById !== uid)) return skip(clientColl, key, 'สังฆมิตตาลบได้เฉพาะเอกสารที่ตนเพิ่ม');
            if (isDel) {
              if (old && old.fileId) { try { DriveApp.getFileById(old.fileId).setTrashed(true); } catch (e) { /* ไฟล์ถูกลบไปแล้ว */ } }
              return put('materials', key, null);
            }
            if (!lmsCanMaterial_(s, val.subject)) return skip(clientColl, key, 'ไม่ใช่รายวิชาของท่าน');
            if (old && old.kind === 'file') {
              // ไฟล์ที่อัปโหลดแล้ว: แก้ได้เฉพาะชื่อ คาบ และคำอธิบาย (ไฟล์และลิงก์คงเดิม)
              return put('materials', key, Object.assign({}, old, lmsMaterialText_(val), { subject: String(val.subject) }));
            }
            const url = lmsHttpsUrl_(val.url);
            if (!url) return skip(clientColl, key, 'ลิงก์ต้องขึ้นต้นด้วย https://');
            return put('materials', key, Object.assign({ id: key, kind: 'link', url: url, subject: String(val.subject),
              addedBy: (old && old.addedBy) || s.displayName, addedById: (old && old.addedById) || uid,
              addedAt: (old && old.addedAt) || new Date().toISOString() }, lmsMaterialText_(val)));
          }

          default:
            return skip(clientColl, key, 'unknown');
        }
      } catch (err) {
        skip(clientColl, key, String(err.message || err));
      }
    });
  });

  const who = s.username + ' (' + s.role + ')';
  Object.keys(writes).forEach(coll => lmsWriteMany_(coll, writes[coll], who));
  return { ok: true, applied: applied.length, skipped: skipped };
}

function lmsChangePassword_(s, oldPass, newPass) {
  oldPass = String(oldPass || '').trim(); newPass = String(newPass || '').trim();
  if (newPass.length < 4) throw new Error('รหัสผ่านใหม่ควรมีความยาวอย่างน้อย 4 ตัวอักษร');
  if (s.role === 'student') {
    const st = lmsRead_('students').map[s.userId];
    if (!st || String(st.pin || '1234') !== oldPass) throw new Error('รหัสผ่านเดิมไม่ถูกต้อง');
    const upd = Object.assign({}, st, { pin: newPass }); delete upd.mustChange;
    lmsWriteMany_('students', { [s.userId]: upd }, s.username);
  } else {
    const acc = lmsRead_('staff').map[s.userId];
    if (!acc || String(acc.password) !== oldPass) throw new Error('รหัสผ่านเดิมไม่ถูกต้อง');
    if (acc.role === 'teacher' && newPass === LMS_TEACHER_DEFAULT_PASSWORD) throw new Error('กรุณาตั้งรหัสผ่านใหม่ที่ไม่ใช่ค่าเริ่มต้น ' + LMS_TEACHER_DEFAULT_PASSWORD);
    const upd = Object.assign({}, acc, { password: newPass }); delete upd.mustChange;
    lmsWriteMany_('staff', { [s.userId]: upd }, s.username);
  }
  return Object.assign({ ok: true }, lmsData_(s));
}

/* ═════════════════════════ คลังเอกสารประกอบการสอน (เอกสาร 11/12/2569) ═════════════════════════ */

/**
 * ★ รันครั้งเดียวหลังวางโค้ดนี้: ให้ Google ขอสิทธิ์ "ดู แก้ไข สร้าง และลบไฟล์ Google ไดรฟ์" (ใช้เก็บไฟล์ที่อาจารย์อัปโหลด)
 * สร้างโฟลเดอร์ "LMS เอกสารประกอบการสอน ป.จว. รุ่นที่ 1" ในไดรฟ์ของเจ้าของ Apps Script และแสดงลิงก์ใน Execution log
 */
function lmsAuthorizeDrive() {
  const folder = lmsMaterialsFolder_();
  Logger.log('อนุญาต Google Drive แล้ว · โฟลเดอร์คลังเอกสาร: ' + folder.getUrl());
}

function lmsMaterialsFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('LMS_MATERIALS_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* สร้างใหม่ */ } }
  const folder = DriveApp.createFolder(LMS_MATERIAL_FOLDER_NAME);
  props.setProperty('LMS_MATERIALS_FOLDER_ID', folder.getId());
  return folder;
}

/** Admin ได้ทุกหมวด · อาจารย์เฉพาะรายวิชาของตน (ไม่รวมหมวดเอกสารปฏิบัติธรรม / อื่นๆ) */
function lmsCanMaterial_(s, subj) {
  if (LMS_MATERIAL_SUBJECTS.indexOf(String(subj || '')) < 0) return false;
  if (lmsIsSangha_(s)) return true;
  if (LMS_MATERIAL_ROLES.indexOf(s.role) < 0) return false;
  if (s.role === 'admin') return true;
  if (s.role === 'ta') return LMS_MATERIAL_EXTRA.indexOf(subj) < 0;
  return lmsCanSubject_(s, subj);
}

function lmsHttpsUrl_(u) {
  const t = String(u || '').trim();
  return /^https:\/\/\S+$/i.test(t) ? t.slice(0, 600) : '';
}

function lmsMaterialText_(v) {
  return {
    title: String((v && v.title) || '').trim().slice(0, 200) || 'เอกสารไม่มีชื่อ',
    session: String((v && v.session) || '').trim().slice(0, 20),
    note: String((v && v.note) || '').trim().slice(0, 300),
  };
}

/** บันทึกไฟล์ลง Google Drive (เปิดดูได้ด้วยลิงก์) */
function lmsDriveSave_(body) {
  const data = String(body.dataBase64 || '');
  if (!data) throw new Error('ไม่พบไฟล์');
  const bytes = Utilities.base64Decode(data);
  if (bytes.length > LMS_MATERIAL_MAX_BYTES) throw new Error('ไฟล์ใหญ่เกิน 15 MB กรุณาใช้ลิงก์ Google Drive แทน');
  const name = String(body.fileName || 'document').replace(/[\\/:*?"<>|]/g, '_').slice(0, 150);
  let file;
  try {
    file = lmsMaterialsFolder_().createFile(Utilities.newBlob(bytes, String(body.mimeType || 'application/octet-stream'), name));
  } catch (e) {
    throw new Error('Apps Script ยังไม่ได้รับสิทธิ์ Google Drive — ผู้ดูแลระบบต้องรันฟังก์ชัน lmsAuthorizeDrive ก่อน (' + e.message + ')');
  }
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
  catch (e) { try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e2) { /* ใช้สิทธิ์ของโฟลเดอร์ */ } }
  return { id: file.getId(), name: name, size: bytes.length };
}

/** อัปโหลดไฟล์ (base64) ลงโฟลเดอร์คลังเอกสาร ตั้งค่า "ทุกคนที่มีลิงก์ดูได้" แล้วบันทึกรายการ */
function lmsUploadMaterial_(s, body) {
  if (!lmsCanMaterial_(s, body.subject)) throw new Error('บัญชีนี้เพิ่มเอกสารในหมวด ' + (body.subject || '-') + ' ไม่ได้');
  const saved = lmsDriveSave_(body), name = saved.name, bytes = { length: saved.size };
  const id = 'MAT-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  const fid = saved.id;
  const item = Object.assign({ id: id, kind: 'file', subject: String(body.subject), fileId: fid, fileName: name,
    fileSize: (bytes.length / 1048576).toFixed(1) + ' MB',
    url: 'https://drive.google.com/file/d/' + fid + '/view',
    downloadUrl: 'https://drive.google.com/uc?export=download&id=' + fid,
    addedBy: s.displayName + (lmsIsSangha_(s) ? ' (สังฆมิตตา)' : ''), addedById: s.userId, addedAt: new Date().toISOString() }, lmsMaterialText_(body));
  withLock_(() => lmsWriteMany_('materials', { [id]: item }, s.username + ' (' + s.role + ')'));
  const pub = Object.assign({}, item); delete pub.fileId;
  return { ok: true, item: pub };
}

/* ═════════════════════════ สังฆมิตตา (เอกสาร 11/12/2569) ═════════════════════════ */

const SUBJECTS_LMS_ = ['จว 001', 'จว 002', 'จว 003', 'จว 004'];

/** ข้อมูลสำหรับหน้าที่สังฆมิตตา: รายชื่อ เวลาเข้า-ออก สถานะการส่งการบ้าน (เฉพาะเวลาที่ส่ง) */
function lmsSanghaData_(students, att) {
  const keepAtt = {};
  Object.keys(att || {}).forEach(k => {
    const r = att[k] || {};
    keepAtt[k] = { checkInTime: r.checkInTime || '', checkOutTime: r.checkOutTime || '', teacherStatus: r.teacherStatus || '',
      proxyCheckInBy: r.proxyCheckInBy || '', proxyCheckOutBy: r.proxyCheckOutBy || '' };
  });
  const submitted = {};
  const subs = lmsRead_('submissions').map;
  Object.keys(subs).forEach(k => { const x = subs[k] || {}; if (x.text || x.link) submitted[k] = x.submittedAt || 'ส่งแล้ว'; });
  return {
    students: students.map(x => ({ id: x.id, code: x.code, seq: x.seq, name: x.name, nickname: x.nickname || '', type: x.type,
      classGroup: x.classGroup || 0, groupName: x.groupName || '' })),
    attendance: keepAtt,
    submitted: submitted,
  };
}

/** สังฆมิตตาเช็กชื่อเข้า/ออกแทนเพื่อน (บันทึกชื่อผู้เช็ก) · ล้างได้เฉพาะเวลาที่สังฆมิตตาเช็กไว้ · ไม่แก้สถานะ/comment ของอาจารย์ */
function lmsSanghaAttendance_(s, body) {
  if (!lmsIsSangha_(s)) throw new Error('เฉพาะนักศึกษาที่ทำหน้าที่สังฆมิตตา');
  const sid = String(body.studentId || ''), sesId = String(body.sessionId || '');
  const field = body.field === 'checkOutTime' ? 'checkOutTime' : 'checkInTime';
  const byField = field === 'checkInTime' ? 'proxyCheckInBy' : 'proxyCheckOutBy';
  if (!lmsRead_('students').map[sid]) throw new Error('ไม่พบนักศึกษา');
  if (!lmsRead_('sessions').map[sesId]) throw new Error('ไม่พบคาบเรียน');
  const key = sid + '_' + sesId;
  const old = lmsRead_('attendance').map[key] || {};
  const next = Object.assign({}, old);
  const label = s.displayName + ' (สังฆมิตตา)';
  const value = String(body.value || '').slice(0, 40);
  if (value) { next[field] = value; next[byField] = label; }
  else {
    if (!old[field]) return { ok: true, record: lmsSanghaData_([], { [key]: old }).attendance[key] };
    if (String(old[byField] || '').indexOf('(สังฆมิตตา)') < 0) throw new Error('ล้างได้เฉพาะเวลาที่สังฆมิตตาเช็กแทนไว้');
    delete next[field]; delete next[byField];
  }
  lmsWriteMany_('attendance', { [key]: next }, s.username + ' (สังฆมิตตา)');
  return { ok: true, key: key, record: lmsSanghaData_([], { [key]: next }).attendance[key] };
}

/**
 * บันทึกเวลาเข้า/ออกเรียนแทนนักศึกษา ทีละคนหรือหลายคนพร้อมกัน (เอกสาร 13/12/2569)
 * ผู้ใช้ได้: สังฆมิตตา · TA · Admin (ทุกคาบ) · อาจารย์ (คาบของรายวิชาที่ตนรับผิดชอบ)
 * body: { sessionId, entries: [{ studentId, checkInTime?, checkOutTime? }], onlyEmpty }
 *   ไม่ส่งช่องใด = ไม่แตะช่องนั้น · ส่ง '' = ล้าง (Admin ล้างได้ทุกเวลา คนอื่นล้างได้เฉพาะเวลาที่บันทึกแทนไว้)
 *   onlyEmpty = ไม่เขียนทับเวลาที่มีอยู่แล้ว (ใช้ตอนบันทึกหลายคน)
 */
function lmsSetClassTimes_(s, body) {
  const sangha = lmsIsSangha_(s);
  if (!sangha && ['teacher', 'ta', 'admin'].indexOf(s.role) < 0) throw new Error('คุณไม่มีสิทธิ์เช็กชื่อแทนนักศึกษา');
  const sesId = String(body.sessionId || '');
  const ses = lmsRead_('sessions').map[sesId];
  if (!ses) throw new Error('ไม่พบคาบเรียน');
  if (s.role === 'teacher' && !lmsCanSubject_(s, lmsSessionSubject_(ses))) throw new Error('คาบนี้ไม่ใช่รายวิชาที่ท่านรับผิดชอบ');
  const entries = Array.isArray(body.entries) ? body.entries.slice(0, 300) : [];
  if (!entries.length) throw new Error('กรุณาเลือกนักศึกษา');
  const clock = v => {
    const t = lmsArabic_(v).trim();
    if (!t) return '';
    const m = t.match(/^(\d{1,2})[:.](\d{2})/);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error('รูปแบบเวลาไม่ถูกต้อง: ' + t.slice(0, 20));
    return ('0' + m[1]).slice(-2) + ':' + m[2] + ' น.';
  };
  const students = lmsRead_('students').map, att = lmsRead_('attendance').map;
  const label = s.displayName + (sangha ? ' (สังฆมิตตา)' : '');
  const now = new Date().toISOString();
  const writes = {}, records = {};
  let changed = 0, kept = 0, denied = 0;
  entries.forEach(e => {
    const sid = String((e && e.studentId) || '');
    if (!students[sid]) return;
    const key = sid + '_' + sesId;
    const old = writes[key] || att[key] || {};
    const next = Object.assign({}, old);
    let touched = false;
    [['checkInTime', 'proxyCheckInBy'], ['checkOutTime', 'proxyCheckOutBy']].forEach(([f, by]) => {
      if (e[f] === undefined || e[f] === null) return;
      const v = clock(e[f]);
      if (v === String(old[f] || '')) return;
      if (v) {
        if (old[f] && body.onlyEmpty) { kept++; return; }
        next[f] = v; next[by] = label; touched = true;
      } else {
        const may = s.role === 'admin' || (sangha ? String(old[by] || '').indexOf('(สังฆมิตตา)') >= 0 : !!old[by]);
        if (!may) { denied++; return; }
        delete next[f]; delete next[by]; touched = true;
      }
    });
    if (touched) {
      // อาจารย์/Admin เช็กเข้าแทน = ตั้งสถานะ "มา" ให้ ถ้ายังไม่ได้บันทึกสถานะ
      if (LMS_ATTENDANCE_ROLES.indexOf(s.role) >= 0 && next.checkInTime && !old.checkInTime && !next.teacherStatus) {
        Object.assign(next, { teacherStatus: 'มา', markedBy: s.displayName, markedAt: now });
      }
      writes[key] = next; changed++;
    }
    records[key] = next;
  });
  if (changed) lmsWriteMany_('attendance', writes, s.username + (sangha ? ' (สังฆมิตตา)' : ' (' + s.role + ')'));
  return { ok: true, changed: changed, kept: kept, denied: denied, records: sangha ? lmsSanghaData_([], records).attendance : records };
}

/* ═════════════════════════ โปรไฟล์ · คำอวยพรวันเกิด (เอกสาร 15/12/2569) ═════════════════════════
 * profiles: key = รหัสบัญชี เก็บเฉพาะวันและเดือนเกิด (ไม่มีปี) · ค่าเริ่มต้นไม่แสดงวันเกิดและไม่รับคำอวยพร
 * birthdayWishes: key = <ปี>_<ผู้รับ>_<ผู้ส่ง> (หนึ่งข้อความต่อผู้ส่งต่อปี แก้ไขได้ในวันเกิด) ส่งให้หน้าเว็บของผู้รับเท่านั้น
 */
const LMS_WISH_EMOJIS = ['🎁', '💐', '🪷', '🎂', '💛', '🙏', '🎉', '☕', '🍹'];
const LMS_PHOTO_MAX = 40000;
function lmsBangkokToday_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd'); }
/** วันนี้เป็นวันเกิดหรือไม่ (29 ก.พ. ฉลองวันที่ 28 ในปีที่ไม่มีวันที่ 29) */
function lmsIsBirthday_(p, today) {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)), d = Number(today.slice(8, 10));
  if (!p || !p.birthDay || Number(p.birthMonth) !== m) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return Number(p.birthDay) === d || (m === 2 && d === 28 && !leap && Number(p.birthDay) === 29);
}
/** โปรไฟล์อาจารย์ที่เจ้าตัวเลือกแสดง — ทุกบทบาทเห็นเหมือนกัน (ไม่มีวันเกิด อีเมล หรือชื่อเล่น) */
function lmsTeacherProfiles_(staff, prof) {
  return staff.filter(x => x.role === 'teacher' && prof[x.id] && prof[x.id].showTeacher === true).map(x => {
    const p = prof[x.id];
    return { id: x.id, name: x.displayName, subjects: lmsTeacherSubjects_(x), position: p.position || '', expertise: p.expertise || '', bio: p.bio || '', photoAt: p.photoAt || '' };
  }).sort((a, b) => String(a.subjects[0] || '').localeCompare(String(b.subjects[0] || '')));
}
function lmsPeople_(students, staff) {
  const m = {};
  (students || lmsValues_(lmsRead_('students').map)).forEach(x => { m[x.id] = { name: x.name, nickname: x.nickname || '', role: 'student' }; });
  (staff || lmsValues_(lmsRead_('staff').map)).forEach(x => { m[x.id] = { name: x.displayName, nickname: '', role: x.role }; });
  return m;
}
function lmsSocial_(s, students, staff) {
  staff = staff || lmsValues_(lmsRead_('staff').map);
  const uid = s.userId, people = lmsPeople_(students, staff), prof = lmsRead_('profiles').map, all = lmsRead_('birthdayWishes').map;
  const today = lmsBangkokToday_(), year = today.slice(0, 4), p = prof[uid] || {}, mine = people[uid] || { name: s.displayName, nickname: '' };
  const nick = id => (prof[id] ? prof[id].nickname : (people[id] || {}).nickname) || '';
  const photoAt = id => (prof[id] || {}).photoAt || '';
  const wishes = Object.keys(all).filter(k => all[k].to === uid).map(k => ({ id: k, fromId: all[k].from, fromName: (people[all[k].from] || {}).name || all[k].fromName,
    emojis: all[k].emojis || [], message: all[k].message || '', date: all[k].date, at: all[k].at, photoAt: people[all[k].from] ? photoAt(all[k].from) : '' }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return {
    me: { id: uid, name: mine.name, nickname: nick(uid), birthDay: Number(p.birthDay) || 0, birthMonth: Number(p.birthMonth) || 0, showBirthday: !!p.showBirthday,
      acceptWishes: !!p.acceptWishes, photoAt: photoAt(uid), saved: !!prof[uid], birthdayToday: lmsIsBirthday_(p, today),
      showTeacher: s.role === 'teacher' && p.showTeacher === true, position: p.position || '', expertise: p.expertise || '', bio: p.bio || '' },
    teachers: lmsTeacherProfiles_(staff, prof),
    birthdays: Object.keys(prof).filter(id => id !== uid && people[id] && prof[id].showBirthday && lmsIsBirthday_(prof[id], today)).map(id => {
      const w = all[year + '_' + id + '_' + uid];
      return { id: id, name: people[id].name, nickname: nick(id), role: people[id].role, day: Number(prof[id].birthDay), month: Number(prof[id].birthMonth),
        accept: !!prof[id].acceptWishes, photoAt: photoAt(id), sent: w ? { emojis: w.emojis || [], message: w.message || '' } : null };
    }).sort((a, b) => String(a.name).localeCompare(String(b.name))),
    wishes: wishes,
    hasNew: wishes.some(w => String(w.at) > String(p.wishesSeenAt || ''))
  };
}
function lmsProfileSave_(s, body) {
  const uid = s.userId, d = Number(body.birthDay) || 0, m = Number(body.birthMonth) || 0;
  if (!d !== !m || m < 0 || m > 12 || d < 0 || Math.floor(d) !== d || Math.floor(m) !== m || (m && d > [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1])) throw new Error('วันเกิดไม่ถูกต้อง');
  const show = body.showBirthday === true && !!d;
  const next = Object.assign({}, lmsRead_('profiles').map[uid] || {}, { id: uid, name: s.displayName, role: s.role, nickname: lmsCut_(body.nickname, 40),
    birthDay: d, birthMonth: m, showBirthday: show, acceptWishes: show && body.acceptWishes === true });
  if (s.role === 'teacher' && body.showTeacher !== undefined) Object.assign(next, { showTeacher: body.showTeacher === true,
    position: lmsCut_(body.position, 200), expertise: lmsCut_(body.expertise, 300), bio: lmsCut_(body.bio, 1000) });
  if (body.photo !== undefined && body.photo !== null) {
    const photo = String(body.photo);
    if (photo && (photo.length > LMS_PHOTO_MAX || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(photo))) throw new Error('รูปไม่ถูกต้องหรือมีขนาดใหญ่เกินไป');
    lmsWriteMany_('profilePhotos', { [uid]: photo ? { data: photo } : null }, s.username);
    next.photoAt = photo ? new Date().toISOString() : '';
  }
  lmsWriteMany_('profiles', { [uid]: next }, s.username);
  return { ok: true, social: lmsSocial_(s) };
}
/** รูป: ของตนเอง อาจารย์ที่เลือกแสดงโปรไฟล์ ผู้ที่เกิดวันนี้และเปิดให้แสดง และผู้ที่ส่งคำอวยพรมาให้ตนเท่านั้น · อ่านเฉพาะแถวที่ต้องใช้ */
function lmsPhotos_(s, body) {
  const soc = lmsSocial_(s), ok = {}, out = {};
  [soc.me.id].concat(soc.teachers.map(t => t.id), soc.birthdays.map(b => b.id), soc.wishes.map(w => w.fromId)).forEach(id => { ok[id] = true; });
  const want = (Array.isArray(body.ids) ? body.ids : []).map(String).filter(id => ok[id]);
  const sh = lmsSheet_('profilePhotos'), last = sh.getLastRow();
  if (!want.length || last < 2) return { ok: true, photos: out };
  sh.getRange(2, 1, last - 1, 1).getDisplayValues().forEach((r, i) => {
    const id = String(r[0]).trim();
    if (want.indexOf(id) < 0) return;
    try { out[id] = JSON.parse(sh.getRange(i + 2, 2).getDisplayValue()).data; } catch (e) { /* ไม่มีรูป */ }
  });
  return { ok: true, photos: out };
}
function lmsWishSend_(s, body) {
  const to = String(body.to || ''), from = s.userId, today = lmsBangkokToday_(), p = lmsRead_('profiles').map[to];
  if (to === from) throw new Error('ส่งคำอวยพรให้ตนเองไม่ได้');
  if (!p || !lmsPeople_()[to] || !p.showBirthday || !p.acceptWishes) throw new Error('ท่านนี้ไม่ได้เปิดรับคำอวยพร');
  if (!lmsIsBirthday_(p, today)) throw new Error('ส่งคำอวยพรได้เฉพาะในวันเกิด');
  const picked = Array.isArray(body.emojis) ? body.emojis : [], emojis = LMS_WISH_EMOJIS.filter(e => picked.indexOf(e) >= 0), message = lmsCut_(body.message, 500);
  if (!emojis.length && !message) throw new Error('กรุณาเลือกของขวัญหรือพิมพ์ข้อความ');
  const key = today.slice(0, 4) + '_' + to + '_' + from;
  lmsWriteMany_('birthdayWishes', { [key]: { id: key, to: to, from: from, fromName: s.displayName, emojis: emojis, message: message, date: today, at: new Date().toISOString() } }, s.username);
  return { ok: true, social: lmsSocial_(s) };
}
function lmsWishesSeen_(s) {
  const old = lmsRead_('profiles').map[s.userId];
  if (old) lmsWriteMany_('profiles', { [s.userId]: Object.assign({}, old, { wishesSeenAt: new Date().toISOString() }) }, s.username);
  return { ok: true, social: lmsSocial_(s) };
}
function lmsWishDelete_(s, body) {
  const id = String(body.id || ''), w = lmsRead_('birthdayWishes').map[id];
  if (w && w.to !== s.userId) throw new Error('ลบได้เฉพาะคำอวยพรที่ส่งถึงท่าน');
  if (w) lmsWriteMany_('birthdayWishes', { [id]: null }, s.username);
  return { ok: true, social: lmsSocial_(s) };
}

/* ═════════════════════════ ลงชื่อเข้าสอน และอาจารย์พิเศษรายคาบ (15/12/2569) ═════════════════════════
 * key = <sessionId>_<รหัสบัญชีอาจารย์> หรือ <sessionId>_G<เวลา> (อาจารย์พิเศษ) — หนึ่งแถวต่อผู้สอนหนึ่งคนต่อคาบ
 * อาจารย์: ลงเวลาได้เฉพาะของตนเอง และจัดการอาจารย์พิเศษได้ในคาบของรายวิชาที่ตนรับผิดชอบ · Admin: ทุกคาบทุกคน
 */
function lmsTeachingSession_(s, sesId) {
  const ses = lmsRead_('sessions').map[sesId];
  if (!ses) throw new Error('ไม่พบคาบเรียน');
  if (!lmsCanSubject_(s, lmsSessionSubject_(ses))) throw new Error('คาบนี้ไม่ใช่รายวิชาที่ท่านรับผิดชอบ');
  return ses;
}
function lmsTeachingSave_(s, body) {
  if (['teacher', 'admin'].indexOf(s.role) < 0) throw new Error('เฉพาะอาจารย์ผู้สอนและผู้ดูแลระบบ');
  const sesId = String(body.sessionId || ''), ses = lmsTeachingSession_(s, sesId), isAdmin = s.role === 'admin';
  const guest = body.kind === 'guest', map = lmsRead_('teachingLog').map;
  const today = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd'), date = String(ses.date || '');
  let key = String(body.id || ''), old = key ? map[key] : null;
  if (key && (!old || old.sessionId !== sesId || (old.kind === 'guest') !== guest)) throw new Error('ไม่พบบันทึกนี้ (อาจถูกลบไปแล้ว)');
  const next = Object.assign({}, old || { sessionId: sesId, kind: guest ? 'guest' : 'main' });
  if (guest) {
    if (!key) key = sesId + '_G' + Date.now() + Math.floor(Math.random() * 1000);
    next.name = lmsCut_(body.name, 200);
    next.org = lmsCut_(body.org, 200);
    if (!next.name) throw new Error('กรุณาใส่ชื่ออาจารย์พิเศษ');
    if (Object.keys(map).some(k => k !== key && map[k].sessionId === sesId && map[k].kind === 'guest' && map[k].name === next.name)) throw new Error('มีชื่ออาจารย์พิเศษท่านนี้ในคาบนี้แล้ว');
  } else {
    const staffId = old ? old.staffId : isAdmin ? String(body.staffId || '') : s.userId;
    if (!isAdmin && staffId !== s.userId) throw new Error('แก้ไขได้เฉพาะเวลาสอนของตนเอง');
    const acc = lmsRead_('staff').map[staffId];
    if (!old && (!acc || acc.role !== 'teacher')) throw new Error('กรุณาเลือกอาจารย์ผู้สอน');
    key = sesId + '_' + staffId;
    if (!old && map[key]) {
      if (isAdmin) throw new Error('อาจารย์ท่านนี้มีบันทึกในคาบนี้แล้ว กรุณากดแก้ไขรายการเดิม');
      old = map[key]; Object.assign(next, old);
    }
    next.staffId = staffId;
    if (acc) next.name = acc.displayName;
  }
  const clock = v => {
    const t = lmsArabic_(v).trim();
    if (!t) return '';
    const m = t.match(/^(\d{1,2})[:.](\d{2})$/);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error('รูปแบบเวลาไม่ถูกต้อง');
    return ('0' + m[1]).slice(-2) + ':' + m[2];
  };
  if (body.now === 'in' || body.now === 'out') {
    // ปุ่มลงชื่อ: ใช้เวลาของเซิร์ฟเวอร์ เฉพาะวันสอน และไม่ทับเวลาที่ลงไว้แล้ว
    if (date !== today) throw new Error('ลงชื่อด้วยปุ่มนี้ได้เฉพาะวันสอน');
    const f = body.now === 'in' ? 'checkInTime' : 'checkOutTime';
    if (body.now === 'out' && !next.checkInTime) throw new Error('กรุณาลงชื่อเข้าสอนก่อน');
    if (!next[f]) next[f] = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'HH:mm');
  } else {
    ['checkInTime', 'checkOutTime'].forEach(f => {
      if (body[f] === undefined || body[f] === null) return;
      const v = clock(body[f]);
      if (v === String(next[f] || '')) return;
      if (v && date > today) throw new Error('ยังไม่ถึงวันสอน จึงบันทึกเวลาไม่ได้');
      next[f] = v;
      if (v && date < today) next.backdated = true;
    });
    if (next.checkOutTime && !next.checkInTime) throw new Error('กรุณาใส่เวลาเข้าสอนด้วย');
    if (next.checkOutTime && next.checkOutTime <= next.checkInTime) throw new Error('เวลาออกต้องหลังเวลาเข้าสอน');
    if (body.topic !== undefined) next.topic = lmsCut_(body.topic, 300);
    if (body.note !== undefined) next.note = lmsCut_(body.note, 500);
  }
  Object.assign(next, { id: key, date: date, sessionTitle: String(ses.title || ''), recordedBy: s.displayName, recordedAt: new Date().toISOString() });
  lmsWriteMany_('teachingLog', { [key]: next }, s.username + ' (' + s.role + ')');
  return { ok: true, item: next };
}
function lmsTeachingDelete_(s, body) {
  if (['teacher', 'admin'].indexOf(s.role) < 0) throw new Error('เฉพาะอาจารย์ผู้สอนและผู้ดูแลระบบ');
  const id = String(body.id || ''), old = lmsRead_('teachingLog').map[id];
  if (!old) return { ok: true, removed: id };
  if (s.role !== 'admin') {
    lmsTeachingSession_(s, old.sessionId);
    if (old.kind !== 'guest' && old.staffId !== s.userId) throw new Error('ลบได้เฉพาะบันทึกของตนเองและอาจารย์พิเศษ');
  }
  lmsWriteMany_('teachingLog', { [id]: null }, s.username + ' (' + s.role + ')');
  log_({ role: s.role, name: s.displayName }, 'LMS ลบบันทึกการเข้าสอน', id, old.name || '');
  return { ok: true, removed: id };
}
/** อาจารย์เห็นเฉพาะคาบของรายวิชาตน · Admin เห็นทั้งหมด · นักศึกษาและ TA ไม่ได้รับข้อมูลนี้ */
function lmsTeachingData_(s) {
  if (['teacher', 'admin'].indexOf(s.role) < 0) return [];
  const ses = s.role === 'admin' ? null : lmsRead_('sessions').map;
  return lmsValues_(lmsRead_('teachingLog').map).filter(x => !ses || lmsCanSubject_(s, lmsSessionSubject_(ses[x.sessionId])));
}

/* ═════════════════════════ ฝึกให้การปรึกษา: ต้นไม้แห่งการรับฟัง (เอกสาร 14/12/2569) ═════════════════════════
 * หัวข้อ/การบ้าน  แท็บ "LMS หัวข้อฝึกปรึกษา" (Admin จัดการในหน้าเว็บ) — 3 ชุดแรกอยู่ใน LMS_COUNSEL_DEFAULT_TOPICS จนกว่า Admin จะแก้ไข
 * บันทึกการฝึก    แท็บ "LMS บันทึกการปรึกษา" เดิม (เพิ่มข้อมูลในคอลัมน์ json) — บันทึกเดิมที่ไม่มีหัวข้อยังอยู่ครบ
 * ความสำเร็จ      แท็บ "LMS ความก้าวหน้าปรึกษา" — เก็บเกณฑ์ ณ วันที่ผ่าน เพื่อไม่ให้ต้นไม้ถอยระดับหรือรางวัลหายเมื่อเพิ่มงาน/แก้เกณฑ์ภายหลัง
 * สิทธิ์          นักศึกษา: ของตนเอง · อาจารย์/Admin: ทุกคน · TA และสังฆมิตตา: ไม่เห็นบันทึกการปรึกษาของผู้อื่น
 */
const LMS_COUNSEL_MODES = ['แบบสังเกต (Observation)', 'การปรึกษาในชีวิตประจำวัน (Everyday Counseling)', 'การปรึกษาแบบมีรูปแบบ (Structured Counseling)'];
const LMS_COUNSEL_CORE = ['CT-1', 'CT-2', 'CT-3'];
const LMS_COUNSEL_DEFAULT_CONFIG = {
  stages: [
    { id: 'S1', name: 'สังเกตตนเอง', note: 'ช่วงเตรียมความพร้อม', color: 'green', icon: 'sprout', open: true },
    { id: 'S2', name: 'เป็นที่ว่าง', note: '', color: 'purple', icon: 'butterfly', open: true },
    { id: 'S3', name: 'เชื่อม', note: '', color: 'yellow', icon: 'heartbranch', open: true },
    { id: 'S4', name: 'น่าจะ', note: '', color: 'orange', icon: 'blossom', open: false },
    { id: 'S5', name: 'จริง', note: '', color: 'blue', icon: 'fruit', open: false },
    { id: 'S6', name: 'บูรณาการ', note: '', color: 'pink', icon: 'hearttree', open: false },
  ],
  hourGoal: 0,
  badges: [
    { id: 'B-FIRST', type: 'first', name: 'เมล็ดพันธุ์แห่งการรู้ตน', color: 'green', icon: 'seed', on: true },
    { id: 'B-CORE', type: 'topics', topics: LMS_COUNSEL_CORE, name: 'ต้นไม้แห่งการรับฟัง', color: 'mint', icon: 'hearttree', on: true },
    { id: 'B-H1', type: 'hours', hours: 10, name: 'ดอกไม้แห่งความเพียร', color: 'orange', icon: 'blossom', on: true },
    { id: 'B-H2', type: 'hours', hours: 25, name: 'ประกายแห่งการเรียนรู้', color: 'yellow', icon: 'star', on: true },
    { id: 'B-H3', type: 'hours', hours: 50, name: 'สายธารแห่งการฝึกฝน', color: 'blue', icon: 'drop', on: true },
  ],
};
const LMS_COUNSEL_DEFAULT_TOPICS = (() => {
  const long = (id, sec, label) => ({ id: id, sec: sec, type: 'long', label: label, required: true, options: [], other: false });
  const multi = (id, sec, label, options) => ({ id: id, sec: sec, type: 'multi', label: label, required: true, options: options, other: true });
  const base = { status: 'published', phase: 'ช่วงที่ 1', minHours: 0, countHours: true, notify: true, openDate: '', dueDate: '', docs: [], publishedAt: '2026-12-14T00:00:00.000Z' };
  return [
    Object.assign({}, base, { id: 'CT-1', order: 1, title: 'สังเกตตนเองในการสนทนา', stageId: 'S1', color: 'green', icon: 'sprout', mode: LMS_COUNSEL_MODES[0], minCount: 3, goalCount: 5,
      objective: 'รู้ทันกาย ความคิด และอารมณ์ของตนเองขณะสนทนา', description: 'เลือกบทสนทนาตามธรรมชาติ 3–5 สถานการณ์ ครบขั้นต่ำที่ 3', method: 'สังเกตตนเองก่อน ระหว่าง และหลังการสนทนาตามที่เป็นจริง',
      doneMsg: 'เมล็ดพันธุ์แห่งการรู้ตนเริ่มงอกงามแล้ว', badgeName: 'ผู้เริ่มต้นสังเกต', questions: [
        long('q1', 'before', 'กาย ความคิด อารมณ์ และความพร้อมในการรับฟังของฉันเป็นอย่างไร'),
        long('q2', 'during', 'ฉันสังเกตเห็นอะไรในลมหายใจ ร่างกาย ความคิด อารมณ์ และการตัดสินของตนเอง ฉันฟังและตอบสนองอย่างไร'),
        long('q3', 'after', 'ฉันรู้สึกอย่างไร ได้เรียนรู้อะไรเกี่ยวกับตนเอง และอยากปรับวิธีฟังหรือพูดอย่างไร')] }),
    Object.assign({}, base, { id: 'CT-2', order: 2, title: 'สังเกตความว่างและไม่ว่างขณะฟัง', stageId: 'S2', color: 'purple', icon: 'butterfly', mode: LMS_COUNSEL_MODES[0], minCount: 3, goalCount: 5,
      objective: 'เห็นสิ่งที่อยู่ในใจขณะรับฟัง และกลับมารับฟังได้อีกครั้ง', description: 'ฝึก 3–5 สถานการณ์ ครบขั้นต่ำที่ 3', method: 'สังเกตว่าขณะใดใจว่างหรือไม่ว่าง โดยไม่ตัดสินตนเอง',
      doneMsg: 'เมื่อเราเห็นสิ่งที่อยู่ในใจ เราก็เริ่มมีพื้นที่สำหรับรับฟังผู้อื่น', badgeName: 'พื้นที่แห่งการรับฟัง', questions: [
        long('q1', 'before', 'ฉันพร้อมทั้งกายและใจเพียงใด มีอะไรค้างอยู่ในใจหรือไม่'),
        long('q2', 'during', 'ขณะใดใจว่างหรือไม่ว่าง มีความคิด อารมณ์ หรือการตัดสินอะไรเกิดขึ้น'),
        multi('q3', 'during', 'ขณะรับฟัง ใจของฉันเป็นอย่างไร', ['พร้อมรับฟัง', 'ใจลอยไปเรื่องอื่น', 'กำลังคิดหาคำตอบ', 'อยากแนะนำหรือแก้ปัญหา', 'มีความคิดตัดสิน', 'นำประสบการณ์ตนเองมาเปรียบเทียบ', 'คาดหวังต่ออีกฝ่าย', 'มีอารมณ์ร่วมจนฟังได้ยาก', 'รู้ตัวและกลับมารับฟังได้']),
        long('q4', 'after', 'ฉันเรียนรู้อะไรเกี่ยวกับตนเอง อะไรช่วยให้กลับมารับฟังได้อีกครั้ง')] }),
    Object.assign({}, base, { id: 'CT-3', order: 3, title: 'ฝึกการเชื่อมสมานในการสนทนา', stageId: 'S3', color: 'yellow', icon: 'heartbranch', mode: LMS_COUNSEL_MODES[1], minCount: 3, goalCount: 3,
      objective: 'เปิดพื้นที่ในใจเพื่อรับฟังและเชื่อมกับผู้อื่น', description: 'ฝึก 3 บทสนทนาทั่วไปกับผู้ที่ยินยอมพูดคุย', method: 'เตรียมกายและใจ ตั้งเจตนารับฟัง และวางคำตอบของตนเองไว้ก่อน',
      doneMsg: 'ขอบคุณที่เปิดพื้นที่ในใจ เพื่อรับฟังและเข้าใจผู้อื่น', badgeName: 'ก้าวแรกแห่งการเชื่อมใจ', questions: [
        long('q1', 'before', 'ฉันเตรียมกายและใจ ตั้งเจตนารับฟัง และวางคำตอบของตนเองไว้อย่างไร'),
        long('q2', 'during', 'ฉันฟังคำพูดและความรู้สึกของอีกฝ่ายอย่างไร เห็นอะไรในใจตนเอง'),
        multi('q3', 'during', 'ทักษะที่ฝึก: การเตรียมใจและการฟัง', ['หยุดสังเกตกายและใจ', 'ตั้งเจตนารับฟัง', 'วางคำตอบไว้ก่อน', 'ฟังคำพูดและความรู้สึก', 'สังเกตใจตนเองขณะฟัง', 'ไม่รีบแนะนำ']),
        Object.assign(multi('q4', 'during', 'ทักษะที่ฝึก: การอยู่กับคู่สนทนา', ['แสดงความใส่ใจผ่านภาษากาย', 'ฟังโดยไม่พูดแทรก', 'เปิดโอกาสให้อีกฝ่ายพูด', 'อยู่กับความเงียบได้', 'ไม่รีบตัดสิน']), { required: false }),
        long('q5', 'after', 'ฉันรับรู้อะไรในใจ อะไรช่วยหรือขัดขวางการเชื่อม')] }),
  ];
})();

function lmsToday_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd'); }
function lmsCut_(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 300); }
function lmsDateStr_(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : ''; }
function lmsNum_(v, lo, hi) { const n = Number(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; }

/** หัวข้อทั้งหมด: ชุดเริ่มต้น + ที่ Admin แก้/เพิ่มในชีต (ชีตมาก่อน) */
function lmsCounselTopics_() {
  const saved = lmsRead_('counselTopics').map, out = {};
  LMS_COUNSEL_DEFAULT_TOPICS.forEach(t => { out[t.id] = t; });
  Object.keys(saved).forEach(k => { if (saved[k].deleted) delete out[k]; else out[k] = saved[k]; });
  return lmsValues_(out).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.id).localeCompare(String(b.id)));
}

function lmsCounselConfig_(v) {
  const d = LMS_COUNSEL_DEFAULT_CONFIG, o = v || {};
  const stages = (Array.isArray(o.stages) && o.stages.length ? o.stages : d.stages).slice(0, 20).map((x, i) => ({
    id: lmsCut_(x.id, 40).replace(/[^\w-]/g, '') || 'S' + (i + 1), name: lmsCut_(x.name, 80) || 'ขั้นที่ ' + (i + 1), note: lmsCut_(x.note, 200),
    color: lmsCut_(x.color, 20), icon: lmsCut_(x.icon, 600), open: !!x.open }));
  const badges = (Array.isArray(o.badges) ? o.badges : d.badges).slice(0, 40).map(x => ({
    id: lmsCut_(x.id, 40).replace(/[^\w-]/g, '') || 'B-' + Math.floor(Math.random() * 1e9), type: ['first', 'topics', 'hours'].indexOf(x.type) >= 0 ? x.type : 'hours',
    topics: (Array.isArray(x.topics) ? x.topics : []).map(t => lmsCut_(t, 60)).slice(0, 60), hours: lmsNum_(x.hours, 0, 10000),
    name: lmsCut_(x.name, 100), color: lmsCut_(x.color, 20), icon: lmsCut_(x.icon, 600), on: x.on !== false }));
  return { stages: stages, hourGoal: lmsNum_(o.hourGoal, 0, 10000), badges: badges };
}

function lmsCounselQuestion_(q, i) {
  const types = ['short', 'long', 'multi', 'single', 'select', 'scale', 'datetime', 'duration'];
  return { id: lmsCut_(q.id, 40).replace(/[^\w-]/g, '') || 'q' + (i + 1), sec: ['before', 'during', 'after', 'extra'].indexOf(q.sec) >= 0 ? q.sec : 'extra',
    type: types.indexOf(q.type) >= 0 ? q.type : 'long', label: lmsCut_(q.label, 600), required: !!q.required,
    options: (Array.isArray(q.options) ? q.options : []).map(x => lmsCut_(x, 200)).filter(String).slice(0, 40), other: !!q.other };
}

function lmsCounselTopicClean_(v, old, key) {
  const status = ['draft', 'published', 'closed', 'archived'].indexOf(v.status) >= 0 ? v.status : 'draft';
  const minCount = Math.round(lmsNum_(v.minCount, 1, 500));
  const questions = (Array.isArray(v.questions) ? v.questions : []).slice(0, 60).map(lmsCounselQuestion_).filter(q => q.label);
  const seen = {};
  questions.forEach((q, i) => { while (seen[q.id]) q.id += 'x' + i; seen[q.id] = true; });
  const t = { id: key, order: lmsNum_(v.order, 0, 9999), title: lmsCut_(v.title, 200), objective: lmsCut_(v.objective, 1500), description: lmsCut_(v.description, 3000), method: lmsCut_(v.method, 3000),
    stageId: lmsCut_(v.stageId, 40), phase: lmsCut_(v.phase, 80) || 'ช่วงที่ 1', mode: LMS_COUNSEL_MODES.indexOf(v.mode) >= 0 ? v.mode : LMS_COUNSEL_MODES[0],
    minCount: minCount, goalCount: Math.max(minCount, Math.round(lmsNum_(v.goalCount, 1, 500))), minHours: lmsNum_(v.minHours, 0, 1000), countHours: v.countHours !== false,
    color: lmsCut_(v.color, 20) || 'green', icon: lmsCut_(v.icon, 600) || 'sprout', doneMsg: lmsCut_(v.doneMsg, 500), badgeName: lmsCut_(v.badgeName, 100),
    openDate: lmsDateStr_(v.openDate), dueDate: lmsDateStr_(v.dueDate), status: status, notify: v.notify !== false,
    docs: (Array.isArray(v.docs) ? v.docs : []).map(d => ({ title: lmsCut_(d && d.title, 200) || 'เอกสาร', url: lmsHttpsUrl_(d && d.url) })).filter(d => d.url).slice(0, 20),
    questions: questions, createdAt: (old && old.createdAt) || new Date().toISOString(), updatedAt: new Date().toISOString() };
  if (!t.title) throw new Error('กรุณาใส่ชื่อการบ้าน');
  if (status === 'published' && !questions.length) throw new Error('ต้องมีคำถามอย่างน้อย 1 ข้อก่อนเผยแพร่');
  t.publishedAt = (old && old.publishedAt) || (status === 'published' ? new Date().toISOString() : '');
  return t;
}

/** นาทีของบันทึก (รองรับบันทึกเดิมที่พิมพ์เป็นข้อความ เช่น "30 นาที", "2 ชั่วโมง") — ตรงกับ logMinutes ในหน้าเว็บ */
function lmsLogMinutes_(l) {
  if (l.counselingHours != null || l.counselingMinutes != null) return (Number(l.counselingHours) || 0) * 60 + (Number(l.counselingMinutes) || 0);
  const t = lmsArabic_(l.counselingDuration), h = t.match(/(\d+(?:\.\d+)?)\s*(ชั่วโมง|ชม)/), n = t.match(/(\d+)\s*(นาที|น\.)/);
  return Math.round((h ? Number(h[1]) * 60 : 0) + (n ? Number(n[1]) : 0));
}

/**
 * ความก้าวหน้าของนักศึกษาหนึ่งคน คำนวณจากบันทึกจริงทุกครั้ง
 * stored = ผลที่เคยบันทึก: เมื่อผ่านแล้วใช้เกณฑ์ ณ วันที่ผ่าน จึงไม่หายไปเมื่อ Admin เพิ่มงานหรือเพิ่มเกณฑ์ (แต่คิดใหม่ถ้านักศึกษาลบบันทึก)
 */
function lmsCounselProgress_(logs, topics, cfg, stored, at) {
  const now = at || '', st = stored || {}, sc = st.completed || {}, ss = st.stages || {}, sb = st.badges || {};
  const by = {};
  let minutes = 0;
  logs.forEach(l => {
    const m = lmsLogMinutes_(l);
    if (!l.noHours) minutes += m;
    if (l.topicId) { const b = by[l.topicId] = by[l.topicId] || { n: 0, m: 0 }; b.n++; b.m += m; }
  });
  const completed = {}, tmap = {};
  topics.forEach(t => {
    tmap[t.id] = t;
    const b = by[t.id], old = sc[t.id];
    if (!b) return;
    const need = { min: Math.max(1, Number(t.minCount) || 1), mins: Math.round((Number(t.minHours) || 0) * 60) };
    if (old && b.n >= old.min && b.m >= (old.mins || 0)) completed[t.id] = old;
    else if (t.status !== 'draft' && b.n >= need.min && b.m >= need.mins) completed[t.id] = { at: now, min: need.min, mins: need.mins };
  });
  const stages = {};
  cfg.stages.forEach(g => {
    const old = ss[g.id];
    if (old && old.topics.length && old.topics.every(id => completed[id])) { stages[g.id] = old; return; }
    const ids = topics.filter(t => t.stageId === g.id && (t.status === 'published' || t.status === 'closed')).map(t => t.id);
    if (ids.length && ids.every(id => completed[id])) stages[g.id] = { at: now, topics: ids };
  });
  // ระดับต้นไม้: 0 เมล็ด · 1 เริ่มงอก · 2–4 ครบชุดที่ 1/2/3 ตามลำดับ · 5 ออกดอก · 6 ออกผล · 7 ต้นไม้ใหญ่รูปหัวใจ (ผ่านขั้นที่ 4/5/6)
  let level = logs.length ? 1 : 0;
  if (level) {
    let k = 0, skip = 0;
    for (let i = 0; i < LMS_COUNSEL_CORE.length; i++) {
      const id = LMS_COUNSEL_CORE[i];
      if (completed[id]) k++;
      else if (!tmap[id] || tmap[id].status === 'archived') skip++;
      else break;
    }
    if (k) level = 1 + k + skip;
    for (let i = 3; i < 6 && level === i + 1; i++) if (cfg.stages[i] && stages[cfg.stages[i].id]) level++;
  }
  const badges = {};
  const earn = (id, ok, name, need) => {
    const old = sb[id];
    if (old && old.need && minutes >= old.need) ok = true;
    if (ok) badges[id] = old ? Object.assign({}, old, { name: name || old.name }) : { at: now, name: name, need: need || 0 };
  };
  cfg.badges.forEach(b => {
    if (!b.on && !sb[b.id]) return;
    if (b.type === 'first') earn(b.id, logs.length > 0, b.name);
    else if (b.type === 'topics') earn(b.id, b.topics.length > 0 && b.topics.every(id => completed[id]), b.name);
    else if (b.hours > 0) earn(b.id, minutes >= b.hours * 60, b.name, b.hours * 60);
  });
  topics.forEach(t => { if (t.badgeName) earn('T-' + t.id, !!completed[t.id], t.badgeName); });
  return { level: level, records: logs.length, minutes: minutes, completed: completed, stages: stages, badges: badges };
}

/** ข้อมูลฝึกให้การปรึกษาตามสิทธิ์ — ใช้ใน lmsData_ */
function lmsCounselData_(s, logsMap, students) {
  const topics = lmsCounselTopics_(), cfg = lmsCounselConfig_((lmsRead_('settings').map || {}).counselConfig);
  const canAll = LMS_COUNSEL_REVIEWERS.indexOf(s.role) >= 0, out = {};
  if (canAll || s.role === 'student') {
    const stored = lmsRead_('counselProgress').map, by = {};
    lmsValues_(logsMap).forEach(l => { if (canAll || l.studentId === s.userId) (by[l.studentId] = by[l.studentId] || []).push(l); });
    (canAll ? students.map(x => x.id) : [s.userId]).forEach(id => { if (by[id] || !canAll) out[id] = lmsCounselProgress_(by[id] || [], topics, cfg, stored[id]); });
  }
  let visible = topics;
  if (s.role !== 'admin') {
    const today = lmsToday_(), used = {};
    lmsValues_(logsMap).forEach(l => { if (l.topicId && (canAll || l.studentId === s.userId)) used[l.topicId] = true; });
    visible = topics.filter(t => used[t.id] || ((t.status === 'published' || t.status === 'closed') && (canAll || !t.openDate || t.openDate <= today)));
  }
  return { topics: visible, config: cfg, progress: out };
}

/** ติดตามการส่งสำหรับสังฆมิตตา: ต่อชุดมีเพียงสถานะ done/doing ของแต่ละคน — ไม่มีเนื้อหา ชั่วโมง จำนวนครั้ง หรือผลตรวจ */
function lmsCounselFollowUp_(logsMap, students) {
  const topics = lmsCounselTopics_(), cfg = lmsCounselConfig_((lmsRead_('settings').map || {}).counselConfig), today = lmsToday_();
  const stored = lmsRead_('counselProgress').map, by = {};
  lmsValues_(logsMap).forEach(l => { (by[l.studentId] = by[l.studentId] || []).push(l); });
  const prog = {};
  students.forEach(x => { if (by[x.id]) prog[x.id] = lmsCounselProgress_(by[x.id], topics, cfg, stored[x.id]); });
  return topics.filter(t => {
    const stage = (cfg.stages || []).find(g => g.id === t.stageId);
    return (t.status === 'published' || t.status === 'closed') && (!t.openDate || t.openDate <= today) && (!stage || stage.open);
  }).map(t => {
    const status = {};
    Object.keys(prog).forEach(id => {
      if (prog[id].completed[t.id]) status[id] = 'done';
      else if (by[id].some(l => l.topicId === t.id)) status[id] = 'doing';
    });
    return { id: t.id, order: t.order || 0, title: t.title, dueDate: t.dueDate || '', status: status };
  });
}

function lmsCounselReviewKey_(sid, topicId) { return sid + '_ct_' + topicId; }

/** ใครแก้/ลบบันทึกนี้ได้: เจ้าของ · Admin · อาจารย์เฉพาะบันทึกที่ตนสร้างแทนนักศึกษา */
function lmsCounselMayEdit_(s, log) {
  return s.role === 'admin' || (s.role === 'student' && log.studentId === s.userId) || (s.role === 'teacher' && log.createdById === s.userId);
}
function lmsCounselLocked_(s, log, reviews) {
  if (s.role !== 'student' || !log.topicId) return false;
  const r = reviews[lmsCounselReviewKey_(log.studentId, log.topicId)];
  return !!(r && r.status === 'passed' && String(log.createdAt || '') <= String(r.at || ''));
}

function lmsCounselStore_(s, sid, logsMap) {
  const topics = lmsCounselTopics_(), cfg = lmsCounselConfig_((lmsRead_('settings').map || {}).counselConfig);
  const stored = lmsRead_('counselProgress').map[sid];
  const p = lmsCounselProgress_(lmsValues_(logsMap).filter(l => l.studentId === sid), topics, cfg, stored, new Date().toISOString());
  lmsWriteMany_('counselProgress', { [sid]: p }, s.username + ' (' + s.role + ')');
  const had = (stored && stored.badges) || {};
  return { progress: p, newBadges: Object.keys(p.badges).filter(k => !had[k]) };
}

/** เพิ่ม/แก้ไขบันทึกการฝึก 1 บทสนทนา (ตรวจสิทธิ์ หัวข้อ เวลา และคำถามบังคับที่เซิร์ฟเวอร์) */
function lmsCounselSave_(s, body) {
  if (s.role !== 'student' && LMS_GRADER_ROLES.indexOf(s.role) < 0) throw new Error('บัญชีนี้ไม่มีสิทธิ์บันทึกการฝึกให้การปรึกษา');
  const v = body.log || {};
  const id = String(v.id || '');
  if (!/^LOG-[\w-]{5,40}$/.test(id)) throw new Error('รหัสบันทึกไม่ถูกต้อง');
  const logsMap = lmsRead_('logs').map, old = logsMap[id];
  if (old && !lmsCounselMayEdit_(s, old)) throw new Error('ไม่มีสิทธิ์แก้ไขบันทึกนี้');
  if (old && lmsCounselLocked_(s, old, lmsRead_('reviews').map)) throw new Error('ชุดนี้อาจารย์ตรวจผ่านแล้ว จึงแก้ไขบันทึกเดิมไม่ได้ (เพิ่มบันทึกใหม่ได้)');
  const sid = old ? old.studentId : (s.role === 'student' ? s.userId : String(v.studentId || ''));
  const st = lmsRead_('students').map[sid];
  if (!st) throw new Error('ไม่พบนักศึกษา');
  const date = lmsDateStr_(v.date);
  if (!date) throw new Error('กรุณาใส่วันที่สนทนา');
  if (date > lmsToday_()) throw new Error('วันที่สนทนาต้องไม่เกินวันนี้');
  const mins = Math.round(lmsNum_(v.minutes, 0, 1440));
  if (mins < 1) throw new Error('กรุณาใส่ระยะเวลาสนทนา');
  if (LMS_COUNSEL_MODES.indexOf(v.counselingMode) < 0) throw new Error('กรุณาเลือกประเภทชั่วโมง');

  const topicId = String(v.topicId || ''), sameTopic = !!old && String(old.topicId || '') === topicId;
  const topic = topicId ? lmsCounselTopics_().find(t => t.id === topicId) : null;
  if (topicId && !topic && !sameTopic) throw new Error('ไม่พบหัวข้อการฝึก');
  if (topic && !sameTopic) {
    const cfg = lmsCounselConfig_((lmsRead_('settings').map || {}).counselConfig), stage = cfg.stages.find(g => g.id === topic.stageId);
    if (topic.status !== 'published' || (topic.openDate && topic.openDate > lmsToday_()) || (stage && !stage.open)) throw new Error('หัวข้อนี้ยังไม่เปิดหรือปิดรับบันทึกแล้ว');
  }
  if (topic && sameTopic && topic.status === 'archived' && s.role === 'student') throw new Error('การบ้านชุดนี้เก็บเข้าคลังแล้ว เปิดอ่านได้อย่างเดียว');
  // คำถาม: แก้ไขบันทึกเดิมใช้คำถามเดิมที่เก็บไว้ในบันทึก · บันทึกใหม่ใช้คำถามของหัวข้อในขณะนั้น
  const defs = sameTopic && Array.isArray(old.qa) && old.qa.length ? old.qa : (topic ? topic.questions : (Array.isArray(v.qa) ? v.qa.slice(0, 10).map(lmsCounselQuestion_) : []));
  const ans = {};
  (Array.isArray(v.qa) ? v.qa : []).forEach(a => { ans[String(a && a.id)] = a || {}; });
  const qa = defs.map(q => {
    const a = ans[q.id] || {}, d = lmsCounselQuestion_(q, 0);
    let val = q.type === 'multi' ? (Array.isArray(a.value) ? a.value : []).map(x => lmsCut_(x, 200)).filter(x => d.options.indexOf(x) >= 0) : lmsCut_(a.value, 6000);
    if ((q.type === 'single' || q.type === 'select') && val && d.options.indexOf(val) < 0) val = '';
    if (q.type === 'scale' && val && !/^[1-5]$/.test(val)) val = '';
    const other = d.other ? lmsCut_(a.otherText, 500) : '';
    if (d.required && !(Array.isArray(val) ? val.length : val) && !other) throw new Error('กรุณาตอบ: ' + d.label);
    return Object.assign(d, { value: val, otherText: other });
  });
  const now = new Date().toISOString();
  const rec = Object.assign({}, old || {}, {
    id: id, studentId: sid, studentCode: st.code, studentName: st.name, date: date, startTime: /^\d{2}:\d{2}$/.test(String(v.startTime || '')) ? v.startTime : '',
    counselingHours: Math.floor(mins / 60), counselingMinutes: mins % 60, counselingDuration: (mins >= 60 ? Math.floor(mins / 60) + ' ชม.' : '') + (mins % 60 ? (mins >= 60 ? ' ' : '') + (mins % 60) + ' นาที' : ''),
    counselingMode: v.counselingMode, relation: lmsCut_(v.relation, 300), atmosphere: lmsCut_(v.atmosphere, 1000), reflectMinutes: Math.round(lmsNum_(v.reflectMinutes, 0, 1440)),
    topicId: topicId, topicTitle: topic ? topic.title : (sameTopic ? old.topicTitle || '' : ''), qa: qa,
    noHours: sameTopic ? !!old.noHours : !!(topic && topic.countHours === false),
    createdAt: (old && old.createdAt) || now, updatedAt: now });
  if (!old && s.role !== 'student') { rec.createdById = s.userId; rec.createdBy = s.displayName; }
  if (!old) rec.instructorFeedback = '';
  lmsWriteMany_('logs', { [id]: rec }, s.username + ' (' + s.role + ')');
  logsMap[id] = rec;
  const before = old ? null : lmsValues_(logsMap).filter(l => l.studentId === sid && l.topicId === topicId).length;
  return Object.assign({ ok: true, log: rec, nth: before }, lmsCounselStore_(s, sid, logsMap));
}

function lmsCounselDelete_(s, body) {
  const id = String(body.id || ''), logsMap = lmsRead_('logs').map, old = logsMap[id];
  if (!old) throw new Error('ไม่พบบันทึกนี้ (อาจถูกลบไปแล้ว)');
  if (!lmsCounselMayEdit_(s, old)) throw new Error('ไม่มีสิทธิ์ลบบันทึกนี้');
  if (lmsCounselLocked_(s, old, lmsRead_('reviews').map)) throw new Error('ชุดนี้อาจารย์ตรวจผ่านแล้ว จึงลบบันทึกเดิมไม่ได้');
  lmsWriteMany_('logs', { [id]: null }, s.username + ' (' + s.role + ')');
  delete logsMap[id];
  log_({ role: s.role, name: s.displayName }, 'LMS ลบบันทึกการฝึกปรึกษา', id, old.studentCode || '');
  return Object.assign({ ok: true, id: id, studentId: old.studentId }, lmsCounselStore_(s, old.studentId, logsMap));
}

/** Admin แนบไฟล์ PDF/รูปภาพให้การบ้าน (เก็บใน Google Drive โฟลเดอร์เดียวกับคลังเอกสาร) */
function lmsCounselUpload_(s, body) {
  if (s.role !== 'admin') throw new Error('เฉพาะผู้ดูแลระบบ');
  if (!/^(application\/pdf|image\/(png|jpeg|webp|gif))$/.test(String(body.mimeType || ''))) throw new Error('รองรับเฉพาะไฟล์ PDF และรูปภาพ');
  const f = lmsDriveSave_(body);
  return { ok: true, doc: { title: lmsCut_(body.title, 200) || f.name, url: 'https://drive.google.com/file/d/' + f.id + '/view' } };
}

/** ★ สำรองแท็บข้อมูลสำคัญเป็นแท็บซ่อน (รันเองได้ทุกเมื่อจากหน้า Apps Script) */
function lmsSnapshotNow() {
  snapshotLms_();
  Logger.log('สำรองแท็บ LMS เป็นแท็บซ่อน "สำรอง LMS …" เรียบร้อยแล้ว');
}

/* ═════════════════════════ อีเมล + ลืมรหัสผ่าน (เอกสารแก้ไข 3/12/2569) ═════════════════════════ */

/**
 * ★ รันครั้งเดียวหลังวางโค้ดนี้: ให้ Google ขอสิทธิ์ "ส่งอีเมลในนามของคุณ" (ใช้ส่งรหัสผ่านชั่วคราวเมื่อผู้ใช้ลืมรหัสผ่าน)
 * ไม่ส่งอีเมลจริง — แค่แสดงโควตาอีเมลที่เหลือของวันนี้ใน Execution log
 */
function lmsAuthorizeMail() {
  Logger.log('อนุญาตการส่งอีเมลแล้ว · โควตาอีเมลที่เหลือวันนี้: ' + MailApp.getRemainingDailyQuota());
}

function lmsEmailNorm_(e) {
  const v = String(e == null ? '' : e).trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : '';
}
function lmsEmoji_(e) { return String(e == null ? '' : e).replace(/[<>&"'`]/g, '').slice(0, 24); }

/** ผู้ใช้ตั้ง/แก้อีเมลของตนเอง (ใช้รับรหัสชั่วคราวเมื่อลืมรหัสผ่าน) */
function lmsSetEmail_(s, email) {
  const raw = String(email || '').trim();
  const norm = lmsEmailNorm_(raw);
  if (raw && !norm) throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
  const coll = s.role === 'student' ? 'students' : 'staff';
  const rec = lmsRead_(coll).map[s.userId];
  if (!rec) throw new Error('ไม่พบบัญชีผู้ใช้');
  lmsWriteMany_(coll, { [s.userId]: Object.assign({}, rec, { email: norm }) }, s.username);
  return Object.assign({ ok: true, email: norm }, lmsData_(s));
}

/**
 * ลืมรหัสผ่าน: ถ้ารหัสผู้ใช้ + อีเมลตรงกับที่ลงทะเบียนไว้ ระบบตั้งรหัสชั่วคราวแล้วส่งไปที่อีเมลนั้น
 * (ตอบข้อความเดียวกันเสมอ ไม่บอกว่าบัญชี/อีเมลมีอยู่หรือไม่) · ต้องเข้าระบบด้วยรหัสชั่วคราวแล้วตั้งรหัสใหม่
 */
function lmsForgotPassword_(body) {
  const role = String(body.role || 'student');
  const code = lmsArabic_(String(body.code || '').trim());
  const email = lmsEmailNorm_(body.email);
  const generic = { ok: true, message: 'ถ้ารหัสผู้ใช้และอีเมลตรงกับที่ลงทะเบียนไว้ ระบบได้ส่งรหัสผ่านชั่วคราวไปที่อีเมลแล้ว กรุณาตรวจกล่องจดหมาย (รวมถึงจดหมายขยะ) · ถ้ายังไม่เคยลงทะเบียนอีเมล กรุณาติดต่อผู้ดูแลระบบ' };
  if (!code || !email) throw new Error('กรุณากรอกรหัสผู้ใช้และอีเมล');

  const cache = CacheService.getScriptCache();
  const key = 'lmsforgot:' + hash_(role + ':' + code.toLowerCase());
  if (Number(cache.get('lmsforgot:all') || 0) >= 40) throw new Error('มีคำขอรีเซ็ตรหัสผ่านจำนวนมาก กรุณาลองใหม่ภายหลัง');
  if (Number(cache.get(key) || 0) >= 3) throw new Error('ขอรหัสผ่านชั่วคราวเกิน 3 ครั้ง กรุณารอ 1 ชั่วโมง หรือติดต่อผู้ดูแลระบบ');
  cache.put(key, String(Number(cache.get(key) || 0) + 1), 3600);
  cache.put('lmsforgot:all', String(Number(cache.get('lmsforgot:all') || 0) + 1), 3600);

  const lc = code.toLowerCase();
  let coll, rec;
  if (role === 'student') {
    coll = 'students';
    rec = lmsValues_(lmsRead_('students').map).find(x => String(x.code).toLowerCase() === lc || String(x.seq).toLowerCase() === lc);
  } else if (role === 'teacher' || role === 'ta' || role === 'admin') {
    coll = 'staff';
    rec = lmsValues_(lmsRead_('staff').map).find(x => x.role === role &&
      (role === 'teacher' ? lmsTeacherCodes_(x).indexOf(lc) >= 0 : String(x.username).toLowerCase() === lc));
  } else throw new Error('บทบาทไม่ถูกต้อง');
  if (!rec || !rec.email || lmsEmailNorm_(rec.email) !== email) return generic;

  const temp = lmsRandomPass_();
  const upd = Object.assign({}, rec, role === 'student' ? { pin: temp } : { password: temp }, { mustChange: true });
  const site = 'https://vocp2026.github.io/vocp-groups/';
  MailApp.sendEmail({
    to: email,
    subject: 'รหัสผ่านชั่วคราว ระบบจัดการเรียนรู้ (LMS) ป.จว. รุ่นที่ 1',
    body: 'เรียน ' + (rec.displayName || rec.name || '') + '\n\n' +
      'ระบบได้รับคำขอรีเซ็ตรหัสผ่านของรหัสผู้ใช้ ' + code + '\n' +
      'รหัสผ่านชั่วคราวของท่านคือ: ' + temp + '\n\n' +
      'กรุณาเข้าสู่ระบบที่ ' + site + ' ด้วยรหัสผ่านชั่วคราวนี้ แล้วระบบจะให้ตั้งรหัสผ่านใหม่ทันที\n' +
      'ถ้าท่านไม่ได้ขอรีเซ็ตรหัสผ่าน กรุณาแจ้งผู้ดูแลระบบ\n\n' +
      'ระบบจัดการเรียนรู้ (LMS) หลักสูตรประกาศนียบัตรการปรึกษาเชิงจิตวิทยาแนววิปัสสนาภาวนา (ป.จว.)',
    name: 'LMS ป.จว.'
  });
  lmsWriteMany_(coll, { [rec.id]: upd }, 'forgot-password');
  cache.remove('lmsfail:' + hash_(role + ':' + lc));
  log_({ role: 'system', name: 'ลืมรหัสผ่าน' }, 'LMS ส่งรหัสผ่านชั่วคราว', code, role);
  return generic;
}

/** ล้างข้อมูลทดลอง (เช็กชื่อ บันทึกการปรึกษา แบบประเมิน บันทึกปฏิบัติธรรม) / รีเซ็ตตั้งต้น (เพิ่มรายชื่อ ตารางเรียน คลิป ตั้งค่า) */
function lmsClear_(s, adminPassword, fullReset) {
  if (s.role !== 'admin') throw new Error('เฉพาะผู้ดูแลระบบ');
  const acc = lmsRead_('staff').map[s.userId];
  if (!acc || String(acc.password) !== String(adminPassword || '')) throw new Error('รหัสผ่านผู้ดูแลระบบ (Admin) ไม่ถูกต้อง');
  snapshotLms_();
  ['attendance', 'logs', 'selfAssessments', 'practiceByUser', 'courseReflections', 'submissions', 'reviews', 'counselProgress', 'teachingLog'].forEach(lmsClearSheet_);
  if (fullReset) {
    ['students', 'sessions', 'replays', 'settings', 'assignments', 'counselTopics'].forEach(lmsClearSheet_);
    lmsWriteMany_('settings', { courseInfo: LMS_DEFAULT_COURSE_INFO, postAssessmentLocked: { value: true } }, s.username);
    lmsSeedStudents_(s.username);
    lmsSeedSessions_(s.username);
  }
  log_({ role: 'admin', name: s.displayName }, fullReset ? 'LMS รีเซ็ตข้อมูลตั้งต้น' : 'LMS ล้างข้อมูลทดลอง', '', '');
  return Object.assign({ ok: true }, lmsData_(s));
}

/** สำรองแท็บ LMS ทั้งหมดก่อนล้าง (ซ่อนไว้ ชื่อ "สำรอง LMS …") */
function snapshotLms_() {
  const ss = ss_();
  const stamp = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HHmm');
  ['attendance', 'logs', 'selfAssessments', 'practiceByUser', 'students', 'assignments', 'submissions', 'reviews', 'settings', 'counselTopics', 'counselProgress', 'teachingLog'].forEach(name => {
    const sh = ss.getSheetByName(LMS_COLL[name].sheet);
    if (sh && sh.getLastRow() > 1) sh.copyTo(ss).setName(('สำรอง LMS ' + stamp + ' ' + name).slice(0, 99)).hideSheet();
  });
}

/* ═════════════════════════ การอ่าน/เขียนแผ่นงาน ═════════════════════════ */

function lmsSheet_(name) {
  const def = LMS_COLL[name];
  const ss = ss_();
  let sh = ss.getSheetByName(def.sheet);
  if (!sh) {
    try { sh = ss.insertSheet(def.sheet); }
    catch (e) { sh = ss.getSheetByName(def.sheet); if (sh) return sh; throw e; } // อีกคำขอสร้างแท็บนี้ไปพร้อมกัน
    const head = ['key'].concat(def.cols, ['json', 'updatedAt', 'updatedBy']);
    sh.getRange(1, 1, 1, sh.getMaxColumns()).setNumberFormat('@');
    sh.getRange('A:' + colLetter_(head.length)).setNumberFormat('@'); // เก็บเป็นข้อความทั้งหมด กันวันที่/เลขถูกแปลง
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#1B5544').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setFrozenColumns(1);
  }
  return sh;
}

function lmsRead_(name) {
  const def = LMS_COLL[name];
  const sh = lmsSheet_(name);
  const map = {}, rows = {};
  const last = sh.getLastRow();
  if (last < 2) return { map: map, rows: rows, sheet: sh };
  const width = def.cols.length + 4;
  const vals = sh.getRange(2, 1, last - 1, width).getDisplayValues();
  const jsonIdx = 1 + def.cols.length;
  vals.forEach((r, i) => {
    const key = String(r[0]).trim();
    if (!key) return;
    let obj = {};
    try { obj = r[jsonIdx] ? JSON.parse(r[jsonIdx]) : {}; } catch (e) { obj = {}; }
    if (obj === null || typeof obj !== 'object') obj = { value: obj };
    def.sheetEditable.forEach(c => {
      const cell = r[1 + def.cols.indexOf(c)];
      if (cell !== '' && cell != null) obj[c] = String(cell);
    });
    if (['attendance', 'selfAssessments', 'practiceByUser', 'courseReflections', 'settings', 'submissions', 'reviews', 'counselProgress'].indexOf(name) < 0 && !obj.id) obj.id = key;
    map[key] = obj;
    rows[key] = i + 2;
  });
  return { map: map, rows: rows, sheet: sh };
}

function lmsValues_(map) { return Object.keys(map).map(k => map[k]); }

function lmsCell_(name, key, obj, col) {
  if (name === 'attendance' && (col === 'userId' || col === 'sessionId')) {
    const i = key.indexOf('_');
    return col === 'userId' ? key.slice(0, i) : key.slice(i + 1);
  }
  if (name === 'practiceByUser') {
    const d30 = Array.isArray(obj.daily30) ? obj.daily30 : [];
    const cls = Array.isArray(obj.classPractice) ? obj.classPractice : [];
    if (col === 'daily30Rounds') return String(d30.length);
    if (col === 'daily30Minutes') return String(d30.reduce((a, x) => a + (Number(x.durationMinutes) || 0), 0));
    if (col === 'classMinutes') return String(cls.reduce((a, x) => a + (Number(x.hours) || 0) * 60 + (Number(x.minutes) || 0), 0));
  }
  const v = obj[col];
  if (v == null) return '';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

/** เขียนหลายรายการ: {key: obj} = เพิ่ม/แทนที่, {key: null} = ลบ */
function lmsWriteMany_(name, items, who) {
  const def = LMS_COLL[name];
  const cur = lmsRead_(name);
  const sh = cur.sheet;
  const now = new Date().toISOString();
  const appends = [], deletes = [];
  Object.keys(items).forEach(key => {
    const obj = items[key];
    if (obj === null) { if (cur.rows[key]) deletes.push(cur.rows[key]); return; }
    const json = JSON.stringify(obj);
    if (json.length > LMS_MAX_JSON) throw new Error('ข้อมูลของ ' + key + ' ยาวเกินกว่าที่ Sheet เก็บได้ในช่องเดียว');
    const row = [key].concat(def.cols.map(c => lmsCell_(name, key, obj, c)), [json, now, who || '']);
    if (cur.rows[key]) sh.getRange(cur.rows[key], 1, 1, row.length).setValues([row]);
    else appends.push(row);
  });
  if (appends.length) {
    const start = sh.getLastRow() + 1;
    sh.getRange(start, 1, appends.length, appends[0].length).setNumberFormat('@').setValues(appends);
  }
  // Sheets ไม่ยอมให้ลบแถวจนเหลือแต่แถวหัวที่ตรึงไว้ จึงล้างเนื้อหาแทนเมื่อเหลือแถวน้อย
  deletes.sort((a, b) => b - a).forEach(r => {
    if (sh.getMaxRows() > 2) sh.deleteRow(r);
    else sh.getRange(r, 1, 1, sh.getMaxColumns()).clearContent();
  });
}

function lmsClearSheet_(name) {
  const sh = lmsSheet_(name);
  if (sh.getMaxRows() > 1) sh.getRange(2, 1, sh.getMaxRows() - 1, sh.getMaxColumns()).clearContent();
}
