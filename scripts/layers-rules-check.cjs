// إسطبلي (المرحلة ٣): قواعد قاعدة البيانات لطبقات ما قبل الدخول. على محاكي Firestore المعزول فقط، وببيانات مصطنعة.
//   ١) ما يقرؤه العامة بلا تسجيل دخول: الصفحة العامة المعتمدة وصورها وسطر «عن إسطبلي» — ولا شيء غيرها، وبصفحات صغيرة.
//   ٢) الدعوات ورموزها، نسخ الصفحات المعلّقة، وكل سجلات المنصة: لا يقرؤها ولا يكتبها أي عميل (حتى حساب ببريد المشرف).
//   ٣) صور الإسطبل: الشعار لأعضائه، والغلاف (مسودة) لمديره، ولا شيء لعضو إسطبل آخر. وحالة الصفحة العامة للخادم وحده.
//   ٤) لا أحد يكتب في أي من هذه المسارات من التطبيق.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { createRequire } = require("node:module");
const qa = createRequire(path.resolve(process.env.QA_BACKEND_MODULES, "_qa.cjs"));
const { initializeTestEnvironment, assertSucceeds, assertFails } = qa("@firebase/rules-unit-testing");
const { doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, collection, collectionGroup, query, where, orderBy, limit, Bytes, setLogLevel } = qa("firebase/firestore");
setLogLevel("silent");
const { publicDocument, PUBLIC_STABLE_KEYS, emptyPage } = require("../functions/lib/layer-rules");

async function main() {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const env = await initializeTestEnvironment({ projectId: "demo-stables", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
  const counts = { denied: 0, allowed: 0, groups: {} };
  let group = "";
  const section = (name) => { group = name; counts.groups[name] = 0; };
  const deny = async (promise, label) => { try { await assertFails(promise); } catch (e) { throw new Error("كان يجب أن يُرفض: " + label); } counts.denied++; counts.groups[group]++; };
  const allow = async (promise, label) => { try { return await assertSucceeds(promise); } catch (e) { throw new Error("كان يجب أن يُقبل: " + label + " (" + e.message + ")"); } finally { counts.allowed++; counts.groups[group]++; } };
  try {
    await env.clearFirestore();
    const A = "stable_aaaa", B = "stable_bbbb", HIDDEN = "stable_cccc";
    const member = (uid, role, extra = {}) => ({ uid, email: uid + "@example.test", displayName: uid, role, disabled: false, membershipApproved: true, createdAt: "2026-11-10T12:00:00Z", ...extra });
    const members = {
      [A]: { adminA: member("adminA", "admin", { primary: true }), employeeA: member("employeeA", "employee"), ownerA: member("ownerA", "owner"), viewerA: member("viewerA", "viewer"), visitorA: member("visitorA", "visitor"),
        offA: member("offA", "admin", { disabled: true }) },
      [B]: { adminB: member("adminB", "admin", { primary: true }) },
    };
    const image = { contentType: "image/png", data: Bytes.fromUint8Array(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), version: 3 };
    const content = (name, city) => ({ name, city, district: "الحي", description: "وصف", whatsapp: "", website: "", logo: true, cover: true });
    const publicA = publicDocument(content("إسطبل الواحة", "الرياض"), 3, ["شريك التجربة"], [{ name: "ركوب", duration: 60, visitorPrice: 150 }], "2026-11-10T12:00:00Z");
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore(), writes = [];
      for (const sid of [A, B, HIDDEN]) {
        writes.push(setDoc(doc(db, `stables/${sid}`), { name: "إسطبل " + sid, city: "الرياض", district: "", createdBy: "x", createdAt: "2026-11-10T12:00:00Z", status: "active", logo: 3, page: { state: "draft", pending: false } }));
        for (const [uid, data] of Object.entries(members[sid] || {})) writes.push(setDoc(doc(db, `stables/${sid}/users/${uid}`), data));
        writes.push(setDoc(doc(db, `stables/${sid}/files/logo`), image), setDoc(doc(db, `stables/${sid}/files/cover`), image), setDoc(doc(db, `stables/${sid}/files/other`), image));
        writes.push(setDoc(doc(db, `stables/${sid}/page/state`), { ...emptyPage(), options: { description: "مسودة لم تُنشر", publishWhatsapp: false, website: "", cover: 0 } }));
      }
      // المنشور: «أ» و«ب». «ج» مسودة معلّقة فقط (ليست في النسخة العامة أصلاً).
      writes.push(setDoc(doc(db, `publicStables/${A}`), publicA), setDoc(doc(db, `publicStables/${B}`), publicDocument(content("مربط الصافنات", "جدة"), 1, [], [], "2026-11-10T12:00:00Z")));
      for (const sid of [A, B]) for (const kind of ["logo", "cover"]) writes.push(setDoc(doc(db, `publicStables/${sid}/images/${kind}`), image));
      writes.push(setDoc(doc(db, "platformPublic/about"), { transparency: "سطر الشفافية", updatedAt: "2026-11-10T12:00:00Z" }));
      writes.push(setDoc(doc(db, "invites/" + "a".repeat(64)), { stableId: A, role: "owner", status: "open", createdBy: "adminA", expiresAt: "2026-12-01T00:00:00Z" }));
      writes.push(setDoc(doc(db, `platformReviews/${HIDDEN}`), { stableId: HIDDEN, version: 1, content: content("إسطبل معلّق", "أبها"), submittedAt: "2026-11-10T12:00:00Z" }));
      writes.push(setDoc(doc(db, `platformReviews/${HIDDEN}/images/logo`), image));
      writes.push(setDoc(doc(db, "platformInbox/stable_" + A), { type: "stable", stableId: A, read: false, createdAt: "2026-11-10T12:00:00Z" }));
      writes.push(setDoc(doc(db, "platformReports/r1"), { uid: "ownerA", email: "ownerA@example.test", text: "بلاغ", status: "new", createdAt: "2026-11-10T12:00:00Z" }));
      writes.push(setDoc(doc(db, "platformReportUsage/ownerA_2026-11-10"), { count: 1 }));
      await Promise.all(writes);
    });
    const token = (uid, extra = {}) => ({ email: uid + "@example.test", email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "google.com" }, ...extra });
    const context = (uid, extra) => env.authenticatedContext(uid, token(uid, extra)).firestore();
    const uids = ["adminA", "employeeA", "ownerA", "viewerA", "visitorA", "offA", "adminB", "nobody"];
    const dbs = Object.fromEntries(uids.map((uid) => [uid, context(uid)]));
    // حساب ببريد مشرف المنصة: لا قراءة إضافية له من القواعد إطلاقاً (يعمل عبر وظيفة الخادم فقط).
    dbs.platform = env.authenticatedContext("platform", { email: "platform@demo.example", email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "google.com" }, admin: true, platformAdmin: true }).firestore();
    const anonymous = env.unauthenticatedContext().firestore();
    const everyone = [["بلا دخول", anonymous], ...Object.entries(dbs)];

    // ---- ١) النسخة العامة: يقرؤها الجميع بلا تسجيل، بصفحات صغيرة فقط ----
    section("ما يقرؤه العامة");
    for (const [who, db] of everyone) {
      const snap = await allow(getDoc(doc(db, `publicStables/${A}`)), `${who} يقرأ صفحة منشورة`);
      assert.deepEqual(Object.keys(snap.data()).sort(), [...PUBLIC_STABLE_KEYS].sort(), "النسخة العامة بحقولها المسموحة فقط");
      await allow(getDoc(doc(db, `publicStables/${A}/images/logo`)), `${who} يقرأ الشعار العام`);
      await allow(getDoc(doc(db, `publicStables/${A}/images/cover`)), `${who} يقرأ الغلاف العام`);
      await allow(getDoc(doc(db, "platformPublic/about")), `${who} يقرأ سطر الشفافية`);
      const page = await allow(getDocs(query(collection(db, "publicStables"), orderBy("cityKey"), orderBy("nameKey"), limit(13))), `${who} يستعرض الدليل بصفحة صغيرة`);
      assert.deepEqual(page.docs.map((d) => d.id), [A, B], "الدليل: المنشور فقط، بالمدينة ثم الاسم");
      const found = await allow(getDocs(query(collection(db, "publicStables"), where("keywords", "array-contains", "واحه"), orderBy("cityKey"), orderBy("nameKey"), limit(13))), `${who} يبحث في الدليل`);
      assert.deepEqual(found.docs.map((d) => d.id), [A]);
      for (const [cityKey, expected] of [[publicA.cityKey, [A]], ["جده", []]]) {
        const both = await allow(getDocs(query(collection(db, "publicStables"), where("cityKey", "==", cityKey), where("keywords", "array-contains", "واحه"), orderBy("cityKey"), orderBy("nameKey"), limit(13))), "المدينة وكلمة البحث معًا");
        assert.deepEqual(both.docs.map(d => d.id), expected);
      }
      await allow(getDocs(query(collection(db, "publicStables"), limit(20))), `${who} يستعرض بحد ٢٠`);
      // غير المنشور ليس في النسخة العامة: قراءته تعيد «غير موجود» لا بيانات.
      assert.equal((await allow(getDoc(doc(db, `publicStables/${HIDDEN}`)), `${who} يسأل عن صفحة غير منشورة`)).exists(), false);
      await deny(getDocs(collection(db, "publicStables")), `${who} يستعرض الدليل كله بلا حد`);
      await deny(getDocs(query(collection(db, "publicStables"), limit(21))), `${who} يستعرض بحد أكبر من ٢٠`);
      await deny(getDocs(collection(db, `publicStables/${A}/images`)), `${who} يستعرض الصور العامة`);
      await deny(getDocs(collection(db, "platformPublic")), `${who} يستعرض platformPublic`);
      await deny(getDocs(query(collectionGroup(db, "images"), limit(5))), `${who} يستعلم عن كل الصور`);
    }

    // ---- ٢) للخادم وحده: الدعوات، نسخ الصفحات المعلّقة، سجلات المنصة ----
    section("للخادم وحده: الدعوات وسجلات المنصة");
    const serverOnly = [["invites", "a".repeat(64)], ["platformReviews", HIDDEN], [`platformReviews/${HIDDEN}/images`, "logo"], ["platformInbox", "stable_" + A],
      ["platformReports", "r1"], ["platformReportUsage", "ownerA_2026-11-10"]];
    for (const [who, db] of everyone)
      for (const [col, id] of serverOnly) {
        await deny(getDoc(doc(db, `${col}/${id}`)), `${who} يقرأ ${col}`);
        await deny(getDocs(collection(db, col)), `${who} يستعرض ${col}`);
        await deny(getDocs(query(collection(db, col), limit(1))), `${who} يستعرض ${col} بحد ١`);
        await deny(getDocs(query(collection(db, col), where("stableId", "==", A))), `${who} يستعلم ${col} بإسطبله`);
        await deny(getDocs(query(collection(db, col), where("uid", "==", "ownerA"))), `${who} يستعلم ${col} بحسابه`);
        await deny(setDoc(doc(db, `${col}/forged`), { stableId: A, status: "open", role: "admin" }), `${who} يكتب في ${col}`);
        await deny(updateDoc(doc(db, `${col}/${id}`), { status: "used", read: true }), `${who} يعدّل ${col}`);
        await deny(deleteDoc(doc(db, `${col}/${id}`)), `${who} يحذف من ${col}`);
      }

    // ---- ٣) صور الإسطبل وحالة صفحته العامة ----
    section("صور الإسطبل وحالة الصفحة");
    const active = ["adminA", "employeeA", "ownerA", "viewerA", "visitorA"];
    for (const uid of active) await allow(getDoc(doc(dbs[uid], `stables/${A}/files/logo`)), `${uid} يقرأ شعار إسطبله`);
    await allow(getDoc(doc(dbs.adminA, `stables/${A}/files/cover`)), "مدير «أ» يقرأ مسودة الغلاف");
    for (const uid of active.filter((x) => x !== "adminA")) await deny(getDoc(doc(dbs[uid], `stables/${A}/files/cover`)), `${uid} يقرأ مسودة الغلاف`);
    for (const [who, db] of [["بلا دخول", anonymous], ["nobody", dbs.nobody], ["adminB", dbs.adminB], ["عضو معطل", dbs.offA], ["بريد المشرف", dbs.platform]])
      for (const kind of ["logo", "cover", "other"]) await deny(getDoc(doc(db, `stables/${A}/files/${kind}`)), `${who} يقرأ ${kind} «أ»`);
    for (const uid of active) await deny(getDoc(doc(dbs[uid], `stables/${B}/files/logo`)), `${uid} يقرأ شعار «ب»`);
    for (const [who, db] of everyone) {
      await deny(getDocs(collection(db, `stables/${A}/files`)), `${who} يستعرض صور «أ»`);
      await deny(getDoc(doc(db, `stables/${A}/files/other`)), `${who} يقرأ ملفاً غير الشعار والغلاف`);
      await deny(getDoc(doc(db, `stables/${A}/page/state`)), `${who} يقرأ حالة الصفحة العامة`);
      await deny(getDocs(collection(db, `stables/${A}/page`)), `${who} يستعرض حالة الصفحة`);
      await deny(getDocs(query(collectionGroup(db, "files"), limit(5))), `${who} يستعلم عن كل الصور الداخلية`);
      await deny(getDoc(doc(db, `stables/${HIDDEN}`)), `${who} يقرأ وثيقة إسطبل ليس عضواً فيه`);
    }
    // وثيقة الإسطبل (ومنها الحالة وملخص الصفحة) لأعضائه فقط.
    for (const uid of active) assert.equal((await allow(getDoc(doc(dbs[uid], `stables/${A}`)), `${uid} يقرأ وثيقة إسطبله`)).data().status, "active");

    // ---- ٤) لا كتابة من التطبيق في أي مسار من مسارات الطبقات ----
    section("لا كتابة من التطبيق");
    const forged = { ...publicA, name: "مزوّر" };
    for (const [who, db] of everyone) {
      const writes = [
        ["نشر صفحة", () => setDoc(doc(db, `publicStables/${HIDDEN}`), forged)],
        ["تعديل صفحة منشورة", () => updateDoc(doc(db, `publicStables/${A}`), { name: "مزوّر", badges: ["موثّق"] })],
        ["حذف صفحة منشورة", () => deleteDoc(doc(db, `publicStables/${A}`))],
        ["صورة عامة", () => setDoc(doc(db, `publicStables/${A}/images/logo`), image)],
        ["حذف صورة عامة", () => deleteDoc(doc(db, `publicStables/${A}/images/cover`))],
        ["سطر الشفافية", () => setDoc(doc(db, "platformPublic/about"), { transparency: "مزوّر" })],
        ["شعار داخلي", () => setDoc(doc(db, `stables/${A}/files/logo`), image)],
        ["حذف الشعار", () => deleteDoc(doc(db, `stables/${A}/files/logo`))],
        ["حالة الصفحة", () => setDoc(doc(db, `stables/${A}/page/state`), { live: { version: 9 } })],
        ["حالة الإسطبل", () => updateDoc(doc(db, `stables/${A}`), { status: "active", logo: 9, badges: ["موثّق"], page: { state: "published" } })],
      ];
      for (const [label, run] of writes) await deny(run(), `${who}: ${label}`);
    }
    // لم يتغير شيء بعد كل المحاولات.
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      assert.equal((await getDoc(doc(db, `publicStables/${A}`))).data().name, "إسطبل الواحة");
      assert.equal((await getDoc(doc(db, `publicStables/${HIDDEN}`))).exists(), false);
      assert.equal((await getDoc(doc(db, "platformPublic/about"))).data().transparency, "سطر الشفافية");
      assert.equal((await getDocs(collection(db, "invites"))).size, 1);
      assert.equal((await getDoc(doc(db, `stables/${A}`))).data().logo, 3);
    });
    for (const [name, n] of Object.entries(counts.groups)) console.log(`  ${String(n).padStart(4)} فحص · ${name}`);
    console.log(`PASS pre-entry layer rules: ${counts.denied} denied + ${counts.allowed} allowed assertions (public copy only is world-readable; invites and platform records are server-only)`);
  } finally { await env.clearFirestore().catch(() => {}); await env.cleanup(); }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
