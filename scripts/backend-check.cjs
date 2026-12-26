const {spawnSync}=require('node:child_process');
const failed=[];
// آخر فحصين: عزل الإسطبلات في القواعد (كل مجموعة بين إسطبلين) وفي وظائف الخادم الحقيقية (كل عملية).
for(const script of ['scripts/rules-check.cjs','scripts/feedback-backend-check.cjs','scripts/feed-batches-backend-check.cjs','scripts/services-rules-check.cjs',
  // إسطبلي (مراجعة الأمان ٥ ديسمبر): العزل بين ملاك الإسطبل الواحد (خيل، دفعات، نشاط، طلبات، وجبات، collectionGroup).
  'scripts/owner-isolation-rules-check.cjs',
  // إسطبلي (D-130): القراءة المباشرة تتبع مفاتيح «التحكم بالأعضاء».
  'scripts/switches-rules-check.cjs',
  // إسطبلي (M2، ٥ ديسمبر): الموظف لا يقرأ من العضويات إلا مالكي الخيل والزوار.
  'scripts/member-privacy-rules-check.cjs','scripts/isolation-rules-check.cjs','scripts/isolation-server-check.cjs',
  // إسطبلي (المرحلة ٣): طبقات ما قبل الدخول — القواعد (العام يقرأ النسخة العامة وحدها) ووظائف الخادم الحقيقية.
  'scripts/layers-rules-check.cjs','scripts/layers-server-check.cjs',
  // إسطبلي: معاينة رابط صفحة الإسطبل على وظيفة الخادم الحقيقية (منشور/غير منشور/موقوف، الترميز، الصور).
  'scripts/link-preview-check.cjs',
  // إسطبلي: إصلاحات مراجعتي الأمان والمنطق (الحدود، الصفة قبل القراءة، الدعوات، المغادرة، البيانات التجريبية).
  'scripts/abuse-server-check.cjs',
  // إسطبلي: شروط وأحكام الإسطبل (النسخ، بوابة الموافقة، سجل الموافقات) وبيانات التسجيل الجديدة.
  'scripts/terms-server-check.cjs','scripts/account-deletion-check.cjs']){
  const run=spawnSync(process.execPath,[script],{stdio:'inherit',env:process.env,timeout:15*60_000,killSignal:'SIGKILL'});
  // يكمل بعد الفشل ويطلع القائمة كاملة في الآخر (أمجد ٢٢ ديسمبر: «كمل كل شئ بعدين صلحها دفعه وحده»). وما تركه فحص فشل في المحاكي يُمسح.
  if(run.status!==0){
    failed.push(script);
    console.error(`\n✗ فشل: ${script}`);
    if(process.env.FIRESTORE_EMULATOR_HOST)spawnSync('curl',['-s','-X','DELETE',`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-stables/databases/(default)/documents`]);
  }
}
if(failed.length){console.error(`\n✗ فشل ${failed.length} من فحوص الخادم:\n`+failed.map((x)=>'  ✗ '+x).join('\n'));process.exit(1);}
